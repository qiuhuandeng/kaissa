const assert=require('node:assert/strict');
const {test}=require('node:test');
const T=require('../shared/air-team-model'),M=require('../shared/air-orders-model'),A=require('../shared/air-customers-model');
const B=require('../shared/air-business-model'),F=require('../shared/air-funds-model'),D=require('../shared/air-source-demand-model');
const I=require('../shared/air-inventory-model'),C=require('../shared/air-close-model');
function setup(){
 const data=M.seed(),db=B.load(),f=F.load(),clients=A.load(f),inv=[],config=C.load();
 T.examples(data,clients);
 const all=()=>T.list(data,inv,db,f,config);
 const group=()=>all().find(x=>x.sources.length===2&&x.internal);
 const demo=()=>all().find(x=>x.orders.some(o=>o.id==='HF-TM-030'));
 // 旧名单历史续办。空委托不能再单独出现在团队列表中。
 const legacy={company:M.company,currency:'CNY',customerId:'WT-002',customer:'远行同业旅行社',customerType:'同行',
   externalGroup:'WT-1208',group:'',operator:'王芳',productName:'大阪商务团',start:I.addDays(M.businessDay(),23),
   end:I.addDays(M.businessDay(),29),route:'CA927',returnFlight:'CA928',sources:[]};
 data.teamRequests.push(legacy);
 data.orders.push({...M.blank(),id:'HF-OTHER',customer:'华远科技有限公司',type:'团队票',customerType:'企业',externalGroup:legacy.externalGroup});
 const ext=()=>all().find(x=>x.customerId==='WT-002')||{...legacy,key:T.key(legacy),no:legacy.externalGroup,requests:[legacy]};
 function build(g,ids=T.available(g).map(x=>x.key),allocation=''){
   const o=T.draft(g,ids,allocation,clients);o.id='ORD'+data.orders.length;
   T.checkSeats(o,data.orders,inv);M.submit(o,'superadmin');data.orders.push(o);return o;
 }
 return {data,db,f,clients,inv,config,all,group,demo,ext,build};
}
function accept(g){
 for(const s of g.sources){
   if(g.internal)T.handoff(s,'确认名单','计调核对');
   T.handoff(s,'接收名单','票务接收');
 }
}
test('双来源未建单即有四人，计调及票务须按版本交接',()=>{
 const {group,all,data,clients}=setup(),g=group(),s=g.sources[0],n=all().length;
 assert.equal(g.roster.length,4);assert.equal(g.orders.length,0);assert.equal(T.available(g).length,0);
 assert.throws(()=>T.handoff(s,'接收名单'),/已经处理/);
 T.handoff(s,'退回','证件待核');T.handoff(s,'重新提交','销售补齐');
 assert.equal(s.version,2);accept(g);assert.throws(()=>T.handoff(s,'接收名单'),/已经处理/);
 assert.equal(T.available(group()).length,4);T.examples(data,clients);assert.equal(all().length,n);
});
test('两来源合一单，分来源反查及证件变更只影响甲的一人',()=>{
 const {data,group,build}=setup();accept(group());
 const o=build(group()),[a,b]=o.sourceOrders;
 const check=no=>D.orders(data,{orderNo:no})[0];
 assert.deepEqual([check(a),check(b)].map(o=>[o.people.length,o.tickets.length]),[[2,4],[2,4]]);
 const other=M.copy(check(b).people),sale=D.salesSource(data,a);
 sale.people[0].docNo='E77238882';
 const req={orderId:o.id,group:o.group,legIds:['L1','L2'],dates:{L1:sale.start,L2:sale.end},peopleIds:sale.people.map(p=>p.id)};
 assert.throws(()=>D.proposal(o,{...req,group:'其他团'},{...sale,orderNo:a}),/改号或转团/);
 assert.throws(()=>D.proposal(o,{...req,dates:{...req.dates,L1:I.addDays(sale.start,1)}},{...sale,orderNo:a}),/共用/);
 D.submit(data,{...sale,orderNo:a},[req],'旅客更新护照','superadmin');
 const current=data.orders.find(x=>x.id===o.id);
 D.review(current,'superadmin','计调已核');D.accept(current,'superadmin','票务接收');
 assert.deepEqual(check(b).people,other);assert.equal(check(a).people[0].docNo,'E77238882');
 assert.equal(current.tickets.length,8);assert.equal(group().roster.length,4);assert.equal(group().total.sale,o.sale);
 assert.equal(current.sourceConditionsPending,undefined);
});
test('一来源分两单，已选旅客不能重复建单，按单分别计价',()=>{
 const {group,build,data}=setup();accept(group());let g=group();const a=g.sources[0].orderNo;
 const keys=g.roster.filter(x=>x.source===a).map(x=>x.key);const one=build(g,[keys[0]]);
 assert.throws(()=>build(group(),[keys[0]]),/尚未建单/);
 const two=build(group(),[keys[1]]);
 assert.equal(D.orders(data,{orderNo:a}).length,2);assert.equal(group().total.sale,one.sale+two.sale);
 assert.equal(T.available(group()).length,2);
 assert.throws(()=>T.checkSeats({...one,id:'重复'},data.orders,[]),/相同行程/);
});
test('30 人 32 人段，主段齐、联运尚缺一段，只补该段并保护原票',()=>{
 const {demo,data}=setup(),g=demo(),o=g.orders[0];
 assert.deepEqual([g.issued,g.missing,g.roster.length],[29,1,30]);
 const t=o.tickets.find(t=>t.state==='未出票'),issued=M.copy(o.tickets.filter(x=>x!==t));
 const update={...t,state:'已出票',ticket:'9990091777000',pnr:'PEK003',airlineNo:'CA-22'};
 M.record(o,[update],'superadmin',data.orders);
 assert.equal(demo().issued,30);assert.equal(demo().missing,0);
 assert.deepEqual(o.tickets.filter(x=>x.ticket!==update.ticket),issued);
 assert.throws(()=>M.record(o,[update],'superadmin'),/当前状态|重复办理/);
});
test('按 28 和 2 两组导出，跨承运人只包含自营行程，旧模板版本继续可选',()=>{
 const {demo,config}=setup();
 const files=T.files(demo(),{},config);
 assert.deepEqual(files.map(f=>[f.origin,f.people,f.rows.length]),[['PEK',28,28],['SHA',2,4]]);
 demo().orders[0].legs[0].carrier='中国东方航空';
 const mixed=T.files(demo(),{'中国东方航空':'2026.2'},config);
 assert.deepEqual(mixed.map(f=>[f.origin,f.people,f.rows.length,f.carrier]),[['PEK',28,28,'中国国际航空'],['SHA',2,2,'中国东方航空'],['SHA',2,2,'中国国际航空']]);
 assert.equal(mixed[1].version,'2026.2');assert.ok(!JSON.stringify(mixed[1].rows).includes('CA937'));
 assert.throws(()=>T.files(demo(),{'中国东方航空':'不存在'},config),/模板版本/);
});
test('不同客户同号不串团，外部导入重复及缺件逐行保留，不产生内部团号',()=>{
 const {ext,all,build}=setup(),g=ext(),p=T.examplePerson(1,'WT');
 const r=T.importList(g.requests[0],[p,p,{...p,docNo:''}],'名单.xlsx');
 assert.deepEqual([r.accepted,r.skipped.length],[1,2]);
 assert.equal(T.importList(g.requests[0],[p],'名单.xlsx').accepted,0);
 assert.equal(r.direct,true);assert.equal(ext().sources[0].state,'已接收');
 assert.throws(()=>T.handoff(ext().sources[0],'接收名单'),/已经处理/);
 const o=build(ext());
 assert.equal(o.group,'');assert.equal(o.externalGroup,'WT-1208');assert.equal(o.customerId,g.customerId);assert.equal(o.terms,'现结');
 assert.deepEqual(o.sourceOrders,[]);assert.equal(o.people.length,1);
 const other=all().find(x=>x.no===g.no&&x.key!==g.key);assert.equal(other.roster.length,0);assert.equal(other.total.sale,null);
 M.confirmOrder(o,'superadmin');assert.ok(M.blockers(o).some(s=>s.includes('票前款项')));
});
test('认领 30，往返使用同一席，重复同步不多占，超额不能提交',()=>{
 const {data,all,inv,build}=setup(),r=I.seed()[0];inv.push(r);
 r.date=I.addDays(M.businessDay(),30);r.returnDate=I.addDays(r.date,6);r.allocations[0].qty=80;
 const a=I.claimSeats(inv,r,'D1',{no:'JP-06',capacity:30,company:r.company,productId:'JP',department:'日本产品部',date:r.date,returnDate:r.returnDate,out:r.out,back:r.back},30);
 const g=()=>all().find(x=>x.no==='JP-06');assert.equal(g().claimed,30);T.receiveClaim(data,g(),30);accept(g());
 const o=build(g(),undefined,a.id);T.syncSeats(data.orders,inv);
 assert.equal(o.tickets.length,60);assert.equal(a.occupied,30);assert.equal(a.issued,0);
 assert.equal(T.syncSeats(data.orders,inv),false);
 o.tickets[0].state='已出票';T.syncSeats(data.orders,inv);assert.equal(a.issued,0);
 o.tickets[30].state='已出票';T.syncSeats(data.orders,inv);assert.equal(a.issued,1);
 a.qty=29;assert.throws(()=>T.checkSeats(o,data.orders,inv),/认领数量/);
});
test('改号不复制金额，转团分列转出转入并重核机位，已出票不可直接转走',()=>{
 const {data,all,group,build,demo,inv}=setup();
 accept(group());const o=build(group()),original=group().no;
 T.move(data,group(),inv,'EU-A','团号修订');
 assert.equal(group().no,'EU-A');assert.equal(group().total.sale,o.sale);
 assert.equal(group().history[0].oldNo,original);
 const moved=T.move(data,group(),inv,'EU-B','转入新团',o.id);
 const prev=all().find(x=>x.key===moved.from),next=all().find(x=>x.key===moved.to);
 assert.equal(prev.orders.length,0);assert.equal(prev.total.sale,null);assert.equal(next.orders.length,1);
 assert.equal(next.total.sale,null);assert.equal(next.drafts[0].sale,o.sale);assert.equal(next.orders[0].state,'草稿');assert.equal(D.salesSource(data,o.sourceOrders[0]).group,'EU-B');
 assert.equal(prev.history.at(-1),next.history[0]);
 assert.throws(()=>T.move(data,demo(),inv,'EU-C','已出票','HF-TM-030'),/原单/);
});
test('历史核单按一套明细计算，未收未付分开，归属未核的外部单各自保留',()=>{
 const {all,data}=setup(),g=all().find(x=>x.no==='EU20261014001');
 assert.deepEqual([g.total.sale,g.total.cost,g.total.profit,g.receivable,g.payable],[81000,80000,1000,31000,40000]);
 for(const id of ['U1','U2'])data.orders.push({...M.blank(),type:'团队票',customerType:'企业',customer:'A',id});
 assert.equal(all().filter(x=>x.status==='待核归属').length,2);
});


const refs=sources=>sources.map(({orderNo,state,version,receiver})=>({orderNo,state,version,receiver}));
test('按团一次确认一次接收，分别保留两笔来源、版本、日期、经办与旅客范围',()=>{
 const {group,build}=setup(),g=group(),s=g.sources;
 const handed=T.handoffBatch(g,refs(s),'确认名单',{basis:'按团核版',receiver:'王芳',who:'陈红'});
 const received=T.handoffBatch(g,refs(s),'接收名单',{basis:'确认接收',who:'王芳'});
 assert.notEqual(handed,received);
 for(const x of s){
   assert.deepEqual(x.log.slice(-2).map(h=>[h.who,h.version,h.batch]),[['陈红',1,handed],['王芳',1,received]]);
   assert.deepEqual(x.log.at(-1).peopleIds,x.people.map(p=>p.id));assert.ok(x.log.at(-1).time);
 }
 assert.throws(()=>T.handoffBatch(g,refs(s),'接收名单'),/已经处理/);
 const sub=T.available(g).slice(1,3);
 const o=build(g,sub.map(x=>x.key));assert.equal(o.people.length,2);
 assert.deepEqual(o.teamIntake.versions.map(v=>v.peopleIds),sub.map(x=>[x.p.id]));
});
test('只勾选一单，阶段、接收人和过时版本不能跨批混办，失败不改任何一笔',()=>{
 const {group}=setup(),g=group(),[a,b]=g.sources;
 const unchanged=(selected,action)=>{
   const previous=M.copy(g.sources);
   assert.throws(()=>T.handoffBatch(g,selected,action));
   assert.deepEqual(M.copy(g.sources),previous);
 };
 const prior=refs([a,b]);
 unchanged([prior[0],prior[0]],'确认名单');
 unchanged([{...prior[0],orderNo:'其他团'}],'确认名单');
 T.handoffBatch(g,[prior[0]],'确认名单',{receiver:'王芳'});
 assert.equal(b.state,'待计调核对');unchanged(prior,'确认名单');
 unchanged(refs([a,b]),'接收名单');
 T.handoffBatch(g,refs([b]),'确认名单',{receiver:'孙丽'});
 unchanged(refs([a,b]),'接收名单');
 T.handoffBatch(g,refs([a]),'接收名单',{who:'王芳'});
 assert.equal(T.available(g).length,2);assert.equal(b.state,'待票务接收');
});
test('名单行序及票务补录资料变化不重交，旧版核对不能覆盖新证件',()=>{
 const {group,data}=setup(),g=group(),[a,b]=g.sources;
 const s=D.source(a);s.people.reverse();const before=M.copy(b),prev=refs([a,b]);
 assert.ok(D.sameRoster(a,s));
 assert.throws(()=>D.queue(data,s,'已交'),/本版名单已提交/);
 s.people[1].docNo='E77001358';D.queue(data,s,'旅客换发护照','陈红');
 assert.equal(a.version,2);assert.equal(a.people[1].meal,'普通餐');
 assert.equal(a.previous[0].docNo,'E86112001');
 assert.equal(a.log.at(-1).who,'陈红');
 assert.throws(()=>T.handoffBatch(g,prev,'确认名单'),/版本/);
 assert.throws(()=>T.handoffBatch(g,refs([a,b]),'确认名单'),/分开/);
 T.handoffBatch(g,refs([a]),'确认名单',{receiver:'孙丽',who:'陈红'});
 assert.deepEqual(M.copy(b),before);
});
test('同批合格行即接收，重证可排除，缺件修正保留原行号，不混入其他客户',()=>{
 const {all,ext}=setup(),g=ext(),r=g.requests[0];
 const a=T.examplePerson(0,'A'),b={...T.examplePerson(1,'B'),expiry:'2020-10-10'};
 const result=T.importList(r,[a,a,b],'手工名单.xlsx');
 assert.equal(result.direct,true);assert.equal(T.available(ext()).length,1);
 assert.deepEqual(ext().pendingImports[0].rows.map(p=>p.sourceRow),[2,3]);assert.ok(ext().newRoster);
 T.skipDuplicates(r,result.importId);assert.equal(ext().pendingImports[0].rows[0].sourceRow,3);
 b.expiry='2036-01-01';b.sourceRow=3;
 T.importList(r,[b],'手工名单.xlsx',{pending:result.importId});
 assert.equal(T.available(ext()).length,2);assert.equal(ext().pendingImports.length,0);
 assert.equal(ext().sources[1].people[0].sourceRow,3);
 assert.equal(ext().sources[1].importId,result.importId);
 assert.throws(()=>T.importList(r,[b],'旧批次',{pending:result.importId}),/已处理/);
 assert.equal(all().find(x=>x.no===g.no&&x.key!==g.key).roster.length,0);
});
test('转交其他票务后仍须接收，退回后改证单独核对，拒绝同版重交',()=>{
 const {ext}=setup(),g=ext(),r=g.requests[0];
 T.importList(r,[T.examplePerson(1,'A')],'第一批',{receiver:'孙丽'});
 T.importList(r,[T.examplePerson(2,'A')],'第二批',{receiver:'孙丽'});
 assert.equal(T.available(ext()).length,0);
 const [a,b]=r.sources;T.handoffBatch(ext(),refs([a]),'退回',{basis:'护照需更正'});
 assert.throws(()=>T.reviseList(r,a.orderNo,a.people),/没有变化/);
 T.reviseList(r,a.orderNo,[{...a.people[0],docNo:'E77001568'}]);
 assert.equal(a.version,2);assert.equal(a.state,'待票务接收');
 assert.throws(()=>T.handoffBatch(ext(),refs([a,b]),'接收名单'),/分开/);
 T.handoffBatch(ext(),refs([b]),'接收名单',{who:'孙丽'});assert.equal(T.available(ext()).length,1);
});
test('已交名单合单后，原单未调整旅客、行程或日期时不替来源再建一版',()=>{
 const {data,group,build}=setup();accept(group());
 const o=build(group()),s=group().sources[0],req={orderId:o.id,group:o.group,
   peopleIds:s.people.map(p=>p.id),legIds:o.legs.map(l=>l.id),dates:Object.fromEntries(o.legs.map(l=>[l.id,l.date]))};
 const res=D.submit(data,D.source(s),[req],'同版','superadmin');
 assert.equal(res[0].unchanged,true);assert.equal(D.active(data.orders.find(x=>x.id===o.id)),null);
});
test('外部团队按订单导入，草稿可修正、续加，不重复计费或创建委托',()=>{
 const {data,clients,all}=setup(),n=data.teamRequests.length;
 assert.equal(all().some(g=>g.customerId==='WT-002'),false);
 const o=M.blank();M.teamSource.mode(o,'外部委托');
 Object.assign(o,{id:'HF-BATCH',type:'团队票',manualEntry:true,externalGroup:'WT-123',sale:3000,cost:2900,
   legs:[M.leg('L1','PEK','KIX','2027-03-01','CA927'),M.leg('L2','KIX','PEK','2027-03-07','CA928')]});
 A.bind(o,clients.find(x=>x.id==='WT-002'));
 const a=T.examplePerson(0,'P'),b=T.examplePerson(1,'P');
 const first=T.appendOrder(o,[a,{...a,docNo:a.docNo.toLowerCase()},{...b,name:''}],'名单.xlsx');
 assert.equal(first.added,1);assert.equal(first.batch.pending.length,2);
 data.orders.push(o);
 const team=()=>all().find(g=>g.no==='WT-123');
 assert.equal(team().repairs.length,1);assert.equal(team().total.sale,null);
 const saved=M.copy(o),batch=saved.rosterBatches[0];batch.pending[1].name=b.name;
 const next=T.appendOrder(saved,batch.pending,batch.file,batch.id,true);
 assert.deepEqual([next.added,next.batch.excluded,next.batch.pending.length],[1,1,0]);
 assert.throws(()=>T.appendOrder(saved,[a],batch.file,batch.id),/已处理/);
 Object.assign(o,saved);assert.equal(team().repairs.length,0);assert.equal(team().roster.length,2);
 const repeated=M.copy(o);repeated.id='OTHER-ORDER';
 assert.throws(()=>T.checkSeats(repeated,data.orders,[]),/相同行程/);
 o.state='待确认';M.syncTickets(o);assert.equal(team().total.sale,3000);
 const other=M.copy(o);other.id='HF-LEG';other.legs=[M.leg('L3','KIX','NRT','2027-03-03','NH010')];other.sale=500;other.cost=400;
 T.checkSeats(other,data.orders,[]);M.syncTickets(other);data.orders.push(other);
 assert.deepEqual([team().orders.length,team().roster.length,team().total.sale,team().total.cost],[2,2,3500,3300]);
 o.state='已出票';assert.throws(()=>T.appendOrder(o,[a],'新名单'),/可编辑/);
 assert.equal(data.teamRequests.length,n);assert.equal(o.type,'团队票');assert.equal(o.manualEntry,true);
 assert.equal(o.teamSourceMode,'外部委托');assert.equal(o.group,'');
 assert.deepEqual(o.legs.map(x=>x.flight),['CA927','CA928']);assert.equal(o.customerId,'WT-002');assert.equal(o.terms,'现结');
});
