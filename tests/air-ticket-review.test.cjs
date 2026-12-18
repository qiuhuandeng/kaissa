const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../shared/air-orders-model'),F=require('../shared/air-import-flow-model');
const Funds=require('../shared/air-funds-model'),B=require('../shared/air-business-model');
const D=require('../shared/air-documents-model'),P=require('../shared/air-import-settlement-model');

function row(o,i=0,patch={}){
 const t=o.tickets[i],p=o.people.find(x=>x.id===t.personId),l=o.legs.find(x=>x.id===t.legId);
 return {sourceRow:i+2,type:'出票',orderId:o.id,name:p.name,docNo:p.docNo,issuedDate:'2026-11-20',date:l.date,flight:l.flight,from:l.from,to:l.to,
  ticket:'9998899010001',pnr:'CHK120',airlineNo:'CA-TEST-120',currency:o.currency,customer:o.customer,sale:'1550',fare:'1200',tax:'180',cost:'1380',...patch};
}
const change=(t,state,patch={})=>({personId:t.personId,legId:t.legId,pnr:'ABC123',airlineNo:'CA001',state,reason:'航司回执',...patch});
test('现结实票及原单资金独立，未复核或未足额不能解除待核款，足额后无需重出',()=>{
 const d=M.seed(),o=d.orders[1],funds=Funds.seed(),r=row(o),before=M.copy(o);
 assert.throws(()=>M.record(o,[change(o.tickets[0],'已出票',{ticket:r.ticket})],'ticket'),/款项/);
 assert.equal(F.preview([r],d,'票号回填')[0].notice.remaining,1550);assert.deepEqual(o,before);
 const b=F.apply([r],d,'票号回填',{dailyDate:'2026-12-14'}),ctx=()=>M.reviewContext(d.orders,funds);
 const n=()=>F.review(b.results[0],b,d,ctx());
 assert.equal(b.dailyDate,undefined);assert.equal(n().label,'已出票待核款');assert.equal(n().remaining,1550);
 assert.deepEqual([o.state,o.tickets[0].ticket,o.cost,o.received],['已出票',r.ticket,before.cost,before.received]);
 assert.throws(()=>D.storeDocument({documents:[]},o,{refs:D.catalog(o).map(t=>t.key)},D.catalog(o)),/待核款/);
 const old=M.copy(o);delete old.tickets[0].external;
 assert.equal(M.ticketReview(old,ctx()).status,'已出票待核款');
 funds.claims.push({state:'待复核',lines:[{orderId:o.id,amount:1000}]});assert.equal(n().remaining,1550);
 funds.claims.at(-1).state='已确认';assert.equal(n().remaining,550);
 funds.claims.push({state:'已确认',lines:[{orderId:o.id,amount:550}]});assert.equal(n(),null);
 assert.equal(F.counts(b.results,b,d,ctx()).pending,0);assert.equal(o.tickets[0].ticket,r.ticket);
 assert.throws(()=>M.record(o,[change(o.tickets[0],'已出票',{ticket:r.ticket})],'ticket'),/状态/);
});
test('结果未知只查原请求，拒绝串单，确认失败可重办，成功客票不再开放',()=>{
 const d=M.seed(),o=d.orders[2],first=M.copy(o.tickets[0]),t=o.tickets[1];
 const act=(state,patch={},query=false)=>M.record(o,[change(t,state,patch)],'ticket',d.orders,query);
 act('结果待查');const req=o.tickets[1].requestNo;
 assert.throws(()=>act('已出票',{ticket:'9998899020001'}),/先查询/);
 assert.throws(()=>act('失败',{airlineNo:'CAOTHER'},true),/原订座/);
 for(const type of ['日报','票号回填'])assert.equal(F.apply([row(o,1,{pnr:'ABC123',airlineNo:'CA001'})],d,type).results[0].state,'未应用');
 act('结果待查',{},true);act('失败',{},true);act('已出票',{ticket:'9998899020001'});
 const after=o.tickets[1];assert.deepEqual(o.tickets[0],first);
 assert.deepEqual(after.requests.map(x=>x.action),['重办','查证','查证','重办']);
 assert.ok(after.requests.slice(0,3).every(x=>x.requestNo===req));assert.notEqual(after.requestNo,req);
 assert.equal(after.ticket,'9998899020001');
});
test('乱序同名按证件匹配，缺证件多候选留批，指定错误乘客无效',()=>{
 const d=M.seed(),o=d.orders[0];o.people[1].name=o.people[0].name;o.roster.pending=M.copy(o.people);
 const a=row(o,0),b=row(o,1,{ticket:'9998899010002'}),unknown={...a,docNo:''};
 assert.equal(F.preview([unknown],d,'票号回填')[0].state,'未应用');
 const wrong=JSON.stringify({order:o.id,person:o.people[1].id,leg:o.legs[0].id});
 for(const mode of ['日报','票号回填'])assert.equal(F.apply([{...a,match:wrong}],d,mode).results[0].state,'未应用');
 const batch=F.apply([b,a],d,'票号回填');assert.deepEqual(o.tickets.slice(0,2).map(t=>t.ticket),[a.ticket,b.ticket]);
 assert.equal(F.counts(batch.results,batch,d).pending,2);
 M.claim(o,'superadmin');M.accept(o,'superadmin');
 assert.equal(F.counts(batch.results,batch,d).pending,0);
});
test('错误回票不被同号日报或另一个人的后续批次清除，纠错引用原批及原行',()=>{
 const d=M.seed(),o=d.orders[1],a=row(o),bad={...a,name:'不符'};
 const b=F.apply([bad],d,'票号回填');const original=structuredClone(b);
 const daily=F.apply([a],d,'日报');assert.equal(daily.results[0].state,'已应用');
 assert.equal(F.pending(b.results[0],b,d),true);
 F.apply([a],d,'票号回填');assert.equal(F.pending(b.results[0],b,d),true);
 const fix=F.apply([a],d,'票号回填',{retryOf:b.id});assert.equal(fix.results[0].originalBatch,daily.id);
 assert.equal(F.later(b.results[0],b,d).id,fix.id);assert.deepEqual(b,original);
 assert.equal(d.transactions.length,1);assert.equal(F.review(daily.results[0],daily,d).remaining,1550);
});
test('日报缺少航司订单号时可用同票回执补齐，票价和日报采购不重复',()=>{
 const d=M.seed(),o=d.orders[1],r=row(o);
 F.apply([{...r,airlineNo:''}],d,'日报');assert.match(M.ticketReview(o).reasons.join(),/航司订单号/);
 const fill=F.apply([r],d,'票号回填');assert.equal(fill.results[0].state,'已应用');
 assert.equal(o.tickets[0].airlineNo,r.airlineNo);assert.equal(M.dailyCosts(d,o).amount,1380);
 assert.equal(F.apply([{...r,airlineNo:'OTHER'}],d,'票号回填').results[0].state,'未应用');
 assert.equal(F.apply([r],d,'票号回填').results[0].state,'重复跳过');assert.equal(M.ticketReview(o).remaining,1550);
});
test('同票往返按整票金额一次核单，跨批小数格式差异回到原交易，不重建订单',()=>{
 const d=M.seed(),db=B.seed(),n=d.orders.length;
 const first=row(d.orders[1],0,{orderId:'',name:'梁飞',docNo:'X000004',amountScope:'整票'}),second={...first,sourceRow:3,date:'2026-11-29',from:'SHA',to:'PEK',flight:'CA1502'};
 const b=F.apply([first,second],d,'日报'),o=d.orders[0];
 assert.equal(d.orders.length,n+1);assert.equal(o.tickets.length,2);
 const item=P.review(d,db,b.id).candidates[0];assert.deepEqual([item.daily.amount,item.sale,item.rows.length],[1380,1550,2]);
 const repeat=F.apply([second,{...first,cost:'1380.00',ticket:'999-8899010001'}],d,'日报');
 assert.ok(repeat.results.every(x=>x.originalBatch===b.id&&x.order===o.id&&x.state==='重复跳过'));
 assert.equal(P.review(d,db,repeat.id).candidates.length,0);assert.equal(d.transactions.length,2);
});
test('日报采购更正由当前批次核成本，已核版本失效后重核，现结差额独立保留',()=>{
 let d=M.seed();const db=B.seed(),o=d.orders[1],r=row(o),b=F.apply([r],d,'日报');
 for(const cost of [1580,1680]){
  const next=F.apply([{...r,cost,correct:true,changeReason:'航司补扣'}],d,'日报');
  const item=P.review(d,db,next.id).candidates[0];assert.equal(item.canReviewCost,true);assert.equal(item.eligible,false);
  assert.equal(F.review(b.results[0],b,d).cost,true);
  d=P.confirmCost(d,db,next.id,o.id,{signature:item.daily.signature,cost,basis:'核对日报'});
  const check=F.review(next.results[0],next,d);assert.equal(check.cost,false);assert.equal(check.remaining,1550);
  assert.equal(d.orders.find(x=>x.id===o.id).cost,1380);assert.equal(P.review(d,db,next.id).candidates[0].cost,cost);
 }
 assert.equal(d.transactions.length,1);assert.equal(d.transactions[0].versions.length,2);
});
test('原票不唯一、错人和缺售价分别保留，不按票面价补收入',()=>{
 const d=M.seed(),o=d.orders[6],r=row(o,0,{type:'退票',original:o.tickets[0].ticket}),copy=M.copy(o);
 copy.id='OTHER';d.orders.push(copy);assert.equal(F.apply([r],d,'日报').results[0].state,'未应用');d.orders.pop();
 assert.equal(F.apply([{...r,name:'不符'}],d,'日报').results[0].state,'未应用');assert.equal(d.transactions.length,0);
 const b=F.apply([r],d,'日报');assert.equal(F.review(b.results[0],b,d).label,'退改待办理');
 const missing=F.apply([{...r,original:'',type:'出票',orderId:'',ticket:'9998899010003',name:'李凡',docNo:'E89888',sale:''}],d,'日报');
 assert.equal(F.review(missing.results[0],missing,d).label,'草稿待补');assert.equal(d.orders[0].sale,'');
});
test('按来源旅客交付，换开沿用版本，不可用另一乘客或缺失航段替换',()=>{
 const o=M.seed().orders[0],db={documents:[]};
 o.people.forEach((p,i)=>p.sourceOrder='SO'+i);
 o.tickets.forEach((t,i)=>Object.assign(t,{state:'已出票',ticket:String(9998000011000+i)}));
 const refs=D.catalog(o),save=(keys,previous)=>D.storeDocument(db,o,{refs:keys,previous,files:[]},refs);
 const first=save([refs[0].key]);assert.throws(()=>save([refs[1].key],first.id),/乘客/);
 assert.throws(()=>save([refs[0].key,'NONE']),/客票已变化/);
 refs[0].ticket='9998000099999';const next=save([refs[0].key]);
 assert.equal(next.previous,first.id);assert.equal(first.replacedBy,next.id);
 assert.equal(next.version,2);assert.equal(D.forSource(db,'SO1').length,0);
 assert.equal(D.forSource(db,'SO0').length,2);assert.notEqual(first.refs[0].ticket,next.refs[0].ticket);
});
test('多来源团队每人都有对应销售单时可以办票，未归属旅客保留缺口',()=>{
 const o=M.seed().orders[0];o.sourceOrder='';o.sourceOrders=['SO1','SO2'];
 o.people.forEach((p,i)=>p.sourceOrder=o.sourceOrders[i]);
 assert.doesNotMatch(M.validate(o).join(),/来源销售订单/);
 o.people[1].sourceOrder='UNKNOWN';assert.match(M.validate(o).join(),/来源销售订单/);
});
test('先回票后日报只核采购额，待核款不消失，重复日报回原批次',()=>{
 const data=M.seed(),o=data.orders[1],r=row(o);
 const fill=F.apply([r],data,'票号回填');
 assert.equal(F.counts(fill.results,fill,data).refilled,1);assert.equal(M.dailyCosts(data,o).amount,null);
 const before=M.copy(o.tickets),[preview]=F.preview([r],data,'日报');
 assert.equal(preview.action,'核对采购额');assert.equal(M.dailyCosts(data,o).amount,null);
 const day=F.apply([r],data,'日报');
 assert.equal(day.results[0].action,'核对采购额');assert.equal(F.counts(day.results,day,data).refilled,0);
 assert.equal(F.review(day.results[0],day,data).remaining,1550);assert.equal(M.dailyCosts(data,o).amount,1380);
 const [again]=F.apply([r],data,'日报').results;
 assert.equal(again.state,'重复跳过');assert.equal(again.originalBatch,day.id);
 assert.equal(M.dailyCosts(data,o).amount,1380);assert.deepEqual(o.tickets,before);
});
test('日报先到时仍按回填票号计数，随后回票不再新增交易',()=>{
 const data=M.seed(),o=data.orders[1],r=row(o),day=F.apply([r],data,'日报');
 assert.equal(F.counts(day.results,day,data).refilled,1);assert.equal(day.results[0].action,'回填票号');
 const n=data.transactions.length,fill=F.apply([r],data,'票号回填');
 assert.equal(fill.results[0].state,'重复跳过');assert.equal(data.transactions.length,n);
 assert.equal(M.dailyCosts(data,o).amount,1380);
});
