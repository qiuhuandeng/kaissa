const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../shared/air-bills-model'),B=require('../shared/air-business-model'),M=require('../shared/air-orders-model');
const F=require('../shared/air-funds-model'),C=require('../shared/air-customers-model');
const role='superadmin',proof={by:'王经理',proof:'客户回签.pdf'};
const ids=['HFZD09-T01','HFZD09-T02','HFZD09-P01'];
function setup(){
 const db=B.seed(),f=F.load(),data=M.seed();
 A.examples(f,db,data);
 const refresh=()=>A.refresh(f,db,data);
 const {bills}=refresh(),b=bills.find(b=>b.contract==='JH-HF-09'),old=bills.find(b=>b.contract==='YH-MONTH-01');
 const history=bills.filter(b=>b.contract==='BC-09').sort((x,y)=>x.period.localeCompare(y.period));
 return {db,f,data,b,old,history,refresh,view:(x=b)=>A.view(f,x)};
}
function confirmed(f,b,d={}){
 const v=A.issue(f,b);return A.confirm(f,b,v.number,{...proof,...d});
}
function register(f,p,amount,payer=p.customer){
 return F.register(f,{customer:p.customer,payer,company:p.company,currency:p.currency,collectionId:p.id,accountId:p.collectionAccount.id,
  amount,date:F.today(),ref:'BANK-09-'+f.receipts.length,proof:'到账证明'},role);
}
function allocate(f,r,lines,thirdProof){
 const c=F.claim(f,r.id,{lines:lines.map(([orderId,amount])=>({orderId,amount})),thirdProof},role);
 return F.reviewClaim(f,c.id,true,'实收核对',role);
}
test('同一收款公司、客户、合同、币种、期间合账，版本再读不重复计算订单收入',()=>{
 const {f,db,data,b,view,refresh}=setup();
 const v=view();assert.deepEqual(v.rows.map(l=>l.orderId),ids);
 assert.equal(v.settlements.length,2);assert.equal(v.total,12000);assert.equal(v.state,'待出账');
 const before=[db.settlements.length,data.orders.length,f.orders.length];
 A.examples(f,db,data);refresh();refresh();
 assert.deepEqual([db.settlements.length,data.orders.length,f.orders.length],before);
 assert.equal(view().total,12000);
 for(const key of ids)assert.equal(F.billFor(f,key)[0],b);
 assert.ok(v.rows.every(l=>l.tickets.length===1));
});
test('原月结两笔在客户确认前不能从待收、申请、手工认领绕过，原分次节点照常办理',()=>{
 const {f,old,b}=setup(),keys=old.lines.map(x=>x.orderId);
 assert.deepEqual(A.view(f,old).rows.map(r=>r.remaining),[5000,6000]);
 assert.ok(F.receivables(f).filter(x=>keys.includes(x.orderId)).every(x=>!x.selectable));
 assert.ok(F.receivables(f).some(r=>r.orderId==='HFYSDEMO-STAGE'&&r.selectable));
 assert.throws(()=>F.createLink(f,keys,'2099-01-01',role),/客户账单/);
 A.issue(f,old);assert.throws(()=>A.collect(f,old),/暂无/);
 const r=F.register(f,{company:b.company,customer:b.customer,payer:b.customer,currency:'CNY',amount:1000,date:F.today(),ref:'C9',proof:'回单'},role);
 assert.throws(()=>F.claim(f,r.id,{lines:[{orderId:ids[0],amount:1000}]},role),/须关联/);
 assert.equal(F.receiptAvailable(f,r),1000);
});
test('三笔合一请收，7,000 分两单再补收 5,000，客户、账单和订单同额，重复确认不再请收',()=>{
 const {f,b,view,refresh}=setup(),client=C.load(f).find(x=>x.name===b.customer);
 const x=A.issue(f,b);assert.equal(A.issue(f,b),x);assert.equal(b.versions.length,1);
 A.confirm(f,b,x.number,proof);const p=A.collect(f,b);assert.deepEqual(p.lines.map(l=>l.amount),[6000,4000,2000]);
 assert.equal(A.collect(f,b),p);assert.throws(()=>A.confirm(f,b,x.number,proof),/已处理/);
 const r=register(f,p,7000);
 assert.equal(view().paid,0);allocate(f,r,[[ids[0],6000],[ids[2],1000]]);
 refresh();assert.deepEqual(view().rows.map(x=>x.remaining),[0,4000,1000]);
 assert.equal(C.summary(f,client).remaining,5000);assert.equal(view().state,'收款中');
 assert.equal(A.collect(f,b),p);assert.equal(p.received,7000);
 allocate(f,register(f,p,5000),[[ids[1],4000],[ids[2],1000]]);
 assert.equal(view().remaining,0);assert.equal(view().state,'已收清');assert.equal(p.state,'已收齐');
 assert.equal(C.summary(f,client).paid,12000);assert.equal(C.summary(f,client).remaining,0);
 assert.equal(A.collect(f,b),p);assert.equal(f.links.filter(x=>x.billId===b.id).length,1);
 assert.equal(b.versions[0].rows[0].paid,0);assert.equal(F.collectionReceipts(f,p).length,2);
});
test('分行确认只请收无争议部分，补出账只含争议行，两个版本与原确认件可追溯',()=>{
 const {f,b,view}=setup();
 confirmed(f,b,{rejected:[ids[2]],reason:'散客票号需核对'});
 const p=A.collect(f,b);assert.deepEqual(p.lines.map(l=>l.amount),[6000,4000]);
 assert.equal(view().state,'有争议');assert.equal(view().confirmedAmount,10000);
 const second=A.issue(f,b);assert.equal(second.rows.length,1);assert.equal(second.rows[0].orderId,ids[2]);
 assert.equal(A.collect(f,b),p);A.confirm(f,b,2,{...proof,proof:'复核件.pdf'});
 const extra=A.collect(f,b);assert.deepEqual(extra.lines.map(l=>l.amount),[2000]);
 assert.equal(b.versions[0].proof,'客户回签.pdf');assert.equal(b.versions[0].rows[2].reason,'散客票号需核对');
 assert.equal(view().confirmedAmount,12000);assert.throws(()=>A.issue(f,b),/已全部确认/);
});
test('整账合同不允许只认一行，退回后不能生成申请，重新出账仍保留原预收',()=>{
 const {f,old}=setup();const v=A.issue(f,old);
 assert.throws(()=>A.confirm(f,old,1,{...proof,rejected:[v.rows[0].orderId],reason:'有异议'}),/整单/);
 A.confirm(f,old,1,{...proof,rejected:v.rows.map(l=>l.orderId),reason:'核对原单'});
 assert.throws(()=>A.collect(f,old),/暂无/);assert.equal(v.state,'整单退回');
 confirmed(f,old);assert.equal(old.versions.length,2);
 assert.deepEqual(A.collect(f,old).lines.map(l=>l.amount),[5000,6000]);
});
test('第三方水单需代付依据，待复核不计实收，部分未分配留在原款',()=>{
 const {f,b,view}=setup();confirmed(f,b);const p=A.collect(f,b),r=register(f,p,8000,'委托付款单位');
 const lines=[{orderId:ids[0],amount:6000},{orderId:ids[2],amount:1000}];
 assert.throws(()=>F.claim(f,r.id,{lines},role),/第三方/);
 const c=F.claim(f,r.id,{lines,thirdProof:'代付委托书'},role);assert.equal(view().paid,0);
 F.reviewClaim(f,c.id,true,'已复核付款关系',role);
 assert.equal(view().paid,7000);assert.equal(F.receiptAvailable(f,r),1000);assert.equal(p.received,7000);
 assert.throws(()=>allocate(f,r,[[ids[1],1001]],'代付委托书'),/可用余额/);
});
test('转团在原款生成成对分配，收款总额、现金和可用预收不变，不能超转或转给其他客户',()=>{
 const {f,b,view}=setup();confirmed(f,b);const p=A.collect(f,b),r=register(f,p,7000);
 allocate(f,r,[[ids[0],6000],[ids[2],1000]]);
 const opts=F.transferChoices(f,r),from=opts.sources.find(x=>x.orderId===ids[0]),to=opts.targets.find(x=>x.orderId===ids[1]);
 assert.ok(opts.targets.every(x=>ids.includes(x.orderId)));
 const d={from:from.key,to:to.key,amount:4001,basis:'原水单更正'};
 const count=f.receipts.length;
 assert.throws(()=>F.transferReceipt(f,r.id,d,role),/可转金额/);
 const key=F.transferReceipt(f,r.id,{...d,amount:4000},role);
 assert.equal(f.receipts.length,count);assert.equal(F.receiptAvailable(f,r),0);
 assert.deepEqual(f.claims.filter(c=>c.transfer===key).map(c=>c.lines[0].amount).sort((a,b)=>a-b),[-4000,4000]);
 assert.equal(view().paid,7000);assert.equal(p.received,7000);assert.deepEqual(view().rows.map(l=>l.remaining),[4000,0,1000]);
 assert.throws(()=>F.transferReceipt(f,r.id,d,role),/可转金额/);
});
test('跨期补差和减免保留原票，上期预收只抵一次，新一期未到期不计入逾期',()=>{
 const {f,history:[last,now],view}=setup();
 const c=C.load(f).find(x=>x.name===last.customer);
 assert.equal(view(last).advance,1200);assert.equal(view(last).remaining,3600);
 assert.equal(view(now).total,300);assert.equal(view(now).advance,0);
 assert.deepEqual(view(now).rows[0].items.map(i=>i.amount),[500,-200]);
 assert.deepEqual(view(now).rows[0].tickets,view(last).rows[0].tickets);
 const totals=C.summary(f,c,now.period+'-16');
 assert.equal(totals.remaining,3900);assert.equal(totals.overdue,3600);assert.equal(totals.rows.length,2);
 confirmed(f,last);confirmed(f,now);
 const p1=A.collect(f,last),p2=A.collect(f,now);
 assert.equal(p1.lines[0].amount,3600);assert.equal(p2.lines[0].amount,300);
 allocate(f,register(f,p2,300),[[p2.lines[0].orderId,300]]);
 assert.equal(view(now).remaining,0);assert.equal(view(last).remaining,3600);
 assert.equal(C.summary(f,c).remaining,3600);
});
test('同名客户、签约版本、币种及期间独立归集，审批中的原结算不进入应出账',()=>{
 for(const change of [{customerId:'OTHER'},{currency:'USD'},{billingPeriod:'2025-01'},{clientTerms:{contract:'NEW',terms:'月结'}},{clientTerms:{contract:'JH-HF-09',version:2,terms:'月结'}}]){
  const {data,db,b,refresh}=setup(),o=data.orders.find(o=>o.id===ids[2]),s=B.originals(db,o)[0];
  Object.assign(o,change);Object.assign(s,{customerId:o.customerId,currency:o.currency,scopeKey:B.scopeOf(o).key});
  const c=refresh();assert.equal(b.lines.length,2);assert.ok(c.bills.some(x=>x!==b&&x.lines.some(l=>l.orderId===ids[2])));
  s.state='审核中';assert.ok(refresh().gaps.some(g=>g.o.id===ids[2]));
 }
});
test('账单出具后原结算版本变化须重出，原申请失效，关闭后只能重新申请剩余金额',()=>{
 const {db,f,b,view,refresh}=setup();const orig=db.settlements.find(x=>x.id==='HFJS09-P01');
 A.issue(f,b);orig.versions.push({...B.copy(orig.versions[0]),version:2});refresh();
 assert.throws(()=>A.confirm(f,b,1,proof),/已变化/);assert.equal(view().stale,true);
 confirmed(f,b);const p=A.collect(f,b);allocate(f,register(f,p,3000),[[ids[0],3000]]);
 F.closeLink(f,p.id,role);const second=A.collect(f,b);assert.deepEqual(second.lines.map(l=>l.amount),[3000,4000,2000]);
 orig.versions.push({...B.copy(orig.versions[0]),version:3});refresh();
 assert.equal(second.state,'已失效');assert.equal(view().state,'待出账');
 assert.equal(view().paid,3000);
});
test('整单确认后有一笔结算改版，直接回原收款页也停止请收，需按全部未收重新确认',()=>{
 const {db,f,data,old,refresh,view}=setup();
 confirmed(f,old);const original=A.collect(f,old),s=db.settlements.find(x=>x.id===old.lines[1].items[0].settlement);
 s.versions.push({...B.copy(s.versions.at(-1)),version:2});
 F.syncSettlementOrders(f,data.orders,db);
 assert.equal(original.state,'已失效');
 refresh();assert.equal(view(old).ready.length,0);
 assert.equal(A.issue(f,old).rows.length,2);
 A.confirm(f,old,2,proof);assert.deepEqual(A.collect(f,old).lines.map(l=>l.amount),[5000,6000]);
});
test('历史月结申请无账单或确认依据时停止使用，原先已经核清的记录不改',()=>{
 const {f,old}=setup();confirmed(f,old);const p=A.collect(f,old);
 delete p.billId;
 const historic={...F.copy(p),id:'原已核清记录',state:'已收齐'};
 f.links.push(historic);
 F.invalidateLinks(f);
 assert.equal(p.state,'已失效');assert.equal(historic.state,'已收齐');
});

test('回签前只预览本版，勾第一单与第三单只确认中间一笔，取消选择恢复全额',()=>{
 const {f,b,view}=setup(),x=A.issue(f,b),saved=JSON.stringify(x);
 const r=A.preview(view(),x.number,[ids[0],ids[2]]);
 assert.deepEqual(r.disputed.map(l=>l.orderId),[ids[0],ids[2]]);
 assert.deepEqual([r.total,r.confirmed,r.disputedAmount,r.collectible,r.state],[12000,4000,8000,4000,'部分确认']);
 assert.equal(A.preview(view(),1).confirmed,12000);assert.equal(JSON.stringify(x),saved);
 assert.equal(view().collectible,0);assert.equal(view().state,'待确认');
 assert.throws(()=>A.preview(view(),1,['非本版订单']),/超出/);
});
test('首次只申请确认的两笔，补出时只核原争议单，第二笔申请与第一笔在途款分别保留',()=>{
 const {f,b,view}=setup();
 confirmed(f,b,{rejected:[ids[2]],reason:'差旅费待核'});
 assert.deepEqual([view().remaining,view().unconfirmedRemaining,view().collectible,view().disputedAmount],[12000,2000,10000,2000]);
 const first=A.collect(f,b);assert.equal(view().collectible,0);
 const next=A.issue(f,b),r=A.preview(view(),2);
 assert.deepEqual([r.total,r.confirmed,r.collectible,view().confirmedAmount],[2000,2000,2000,10000]);
 assert.throws(()=>A.preview(view(),2,[ids[0]]),/超出/);
 A.confirm(f,b,next.number,proof);
 assert.equal(view().collectible,2000);assert.equal(view().unconfirmedRemaining,0);
 const extra=A.collect(f,b);assert.deepEqual(extra.lines.map(l=>l.orderId),[ids[2]]);
 assert.equal(view().collectible,0);assert.deepEqual(new Set(view().activeRequests),new Set([first,extra]));
});
test('只允许整单的客户按 14,000 确认，扣已收 3,000 后申请 11,000，退回不能请收',()=>{
 const {f,old,view}=setup(),x=A.issue(f,old);
 const all=A.preview(view(old),1),orders=x.rows.map(l=>l.orderId);
 assert.deepEqual([all.total,all.confirmed,all.collectible],[14000,14000,11000]);
 assert.equal(A.preview(view(old),1,orders).collectible,0);
 assert.throws(()=>A.preview(view(old),1,orders.slice(0,1)),/整单/);
 A.confirm(f,old,1,{...proof,rejected:orders,reason:'回签单整版退回'});
 assert.deepEqual([view(old).unconfirmedRemaining,view(old).collectible],[11000,0]);
 assert.throws(()=>A.preview(view(old),1),/本版已处理/);
});
test('原单改版后预览与正式确认均改用新版，不覆盖旧版金额或原争议依据',()=>{
 const {db,b,f,refresh,view}=setup(),v1=A.issue(f,b);
 const s=db.settlements.find(x=>x.id==='HFJS09-T01');
 s.versions.push({...B.copy(s.versions[0]),version:2});refresh();
 assert.throws(()=>A.preview(view(),1),/原订单或结算已变化/);
 assert.throws(()=>A.confirm(f,b,1,proof),/原订单或结算已变化/);
 const v2=A.issue(f,b);
 assert.equal(v1.state,'原单已变更');assert.equal(v1.rows[0].items[0].version,1);
 assert.equal(v2.rows[0].items[0].version,2);assert.equal(A.preview(view(),2).total,12000);
});
test('跨期预收抵用只算在原期，本期补差按净额确认并申请',()=>{
 const {f,history:[prior,current],view}=setup();
 A.issue(f,prior);A.issue(f,current);
 const prev=A.preview(view(prior),1),now=A.preview(view(current),1);
 assert.deepEqual([prev.total,prev.collectible,now.total,now.collectible],[4800,3600,300,300]);
});
