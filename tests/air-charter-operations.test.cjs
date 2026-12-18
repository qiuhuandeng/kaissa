'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const C=require('../shared/air-charter-model'),A=require('../shared/air-charter-order-model'),M=require('../shared/air-orders-model'),F=require('../shared/air-funds-model'),I=require('../shared/air-inventory-model');
const role='superadmin',winter=()=>C.load().projects.find(p=>p.id==='CH20261212001');
function active(){
 const db=C.loadForEntry(),p=db.projects.find(p=>p.entrySample);
 return {db,p,f:p.flights[0]};
}
function draft(p,key){
 const o=M.blank();o.type='包机票';o.id='X-'+key;
 A.fromProject(o,p.id,p.flights[0].id,p.allocations[key]?.id||'public',[p]);
 M.syncTickets(o);M.submit(o,role);return o;
}
function cut(policy='限期可退'){
 const p=winter(),f=p.flights[0];
 Object.assign(p,{kind:'切位',state:'筹备中',flights:[],allocations:[],deals:[],payments:[],history:[]});
 const db={projects:[p]},row=C.saveFlight(db,p,{...f,returnPolicy:policy,returnBy:'2026-12-04',returnLimit:25},role);
 C.addPayment(p,{name:'一押',date:'2026-11-01',amount:128000},role);
 C.submitStart(p,'批准切位',role,'2026-11-01');C.review(p,'通过','核对批准',role);
 return {db,p,f:row};
}
test('同一航次三种建单，草稿与提交不扣，确认后分开计价，补名单只更新原单',()=>{
 const {db,p,f}=active();
 const orders=[0,1,2].map(k=>draft(p,k));
 assert.deepEqual(orders.map(o=>[o.sale,o.people.length]),[[20000,4],[11000,1],[4800,1]]);
 assert.equal(C.flightStats(p,f).sold,0);
 for(const o of orders){M.confirmOrder(o,role);A.book(db,o);}
 const peer=orders[1];A.applyImport(peer,A.preview(peer,A.sampleRows(1,7)),'补名单.xlsx');
 assert.equal(peer.people.length,2);assert.throws(()=>A.book(db,peer),/已登记/);
 assert.deepEqual([C.totals(p).sale,C.flightStats(p,f).sold,C.flightStats(p,f).public,p.deals.length],[35800,7,29,3]);
 assert.throws(()=>draft(p,0),/已供票/);
});
test('最后确认前收回份额，超卖不影响其他客户，名单条款来自本份额',()=>{
 const {db,p,f}=active(),a=p.allocations[1];
 a.orderTerms={...f.orderTerms,partialRoster:false};
 const o=draft(p,1);assert.equal(o.people.length,2);assert.equal(o.charterSupply.terms.partialRoster,false);
 M.confirmOrder(o,role);C.release(p,a.id,49,'客户退回',role);
 assert.throws(()=>A.book(db,o),/不足/);assert.equal(C.flightStats(p,f).public,79);assert.equal(p.deals.length,0);
});
test('公共散卖取消仅回公共，客户取消回原份额，未定损、已出票不直接回收',()=>{
 const {db,p,f}=active();
 for(const k of [1,2]){
  const o=draft(p,k);M.confirmOrder(o,role);const d=A.book(db,o);
  const ticketed=M.copy(o);ticketed.tickets[0].state='已出票';
  assert.throws(()=>M.cancelOrder(ticketed,'取消',role),/原票/);
  M.cancelOrder(o,'客户取消',role);assert.equal(A.cancelBooking(db,o),false);assert.equal(C.saleQty(p,d),Number(o.bookedSeats));
  M.cancelOrder(o,'核实',role,{state:'已确认',basis:'取消确认',sale:0,cost:0});
  assert.equal(A.cancelBooking(db,o),true);assert.equal(A.cancelBooking(db,o),false);
 }
 assert.deepEqual([C.totals(p).sale,C.flightStats(p,f).sold,C.flightStats(p,f).public],[0,0,30]);
});
test('机位与原合同一押共同引用旧回单，普通采购不受影响，同协议跨项目不并单',()=>{
 const p=winter(),db=F.seed(),r=I.load().find(r=>r.id==='AIR-204');
 const n=p.payments[0],a=I.connectPayment(r,0,db),b=C.connectPayment(p,n.id,db,role);
 assert.equal(a,b);assert.equal(b.receipt,'演示银行回单 PAY-CH-01');
 assert.deepEqual(F.sourceBalance(db,b),{available:0,occupied:0,paid:128000});
 const due=C.load().projects.find(p=>p.id==='CH20261001001');
 assert.notEqual(C.connectPayment(due,due.payments[0].id,db,role).id,b.id);
 const plain=I.load().find(r=>r.type==='系列位'&&r.status==='执行中');assert.equal(I.connectPayment(plain,0,db).inventoryId,plain.id);
});
test('新合同一押在途占满后不能重复申请，原回执确认才计入已付',()=>{
 const {db,p,f}=cut(),funds=F.seed(),n=p.payments[0];
 const r=I.withProjects([],db).find(r=>r.id===f.stockId),s=I.connectPayment(r,0,funds);
 const account=F.accountCandidates(funds,s.id,role).find(a=>a.state==='财务已审核');F.selectAccount(funds,s.id,account.id,'核对',role);
 const data={source:s.id,amount:128000,date:n.date,basis:'合同一押'},x=F.request(funds,data,role);
 assert.equal(C.connectPayment(p,n.id,funds,role),s);assert.equal(C.totals(p,funds,F).paid,0);
 assert.throws(()=>F.request(funds,data,role),/在途/);assert.equal(C.paymentInfo(p,n,funds,F).occupied,128000);
 F.review(funds,'requests',x.id,true,'通过',role);F.execute(funds,'requests',x.id,{result:'成功',ref:'BANK-001'},role);
 assert.equal(C.totals(p,funds,F).paid,128000);assert.equal(C.paymentInfo(p,n,funds,F).available,0);
 assert.throws(()=>F.request(funds,data,role),/已付/);
});
test('旧项目付款依据沿用原号，重名或不一致的记录不能直接合并或重新申请',()=>{
 const p=winter(),funds=F.seed(),n=p.payments[0],legacy={...C.paymentSource(p,n.id,role),id:'CHAR-'+p.id+'-OLD'};
 funds.sources.push(legacy);assert.equal(C.connectPayment(p,n.id,funds,role),legacy);
 funds.sources.push(C.paymentSource(p,n.id,role));assert.throws(()=>C.connectPayment(p,n.id,funds,role),/核对/);
 funds.sources.pop();legacy.total++;assert.throws(()=>C.connectPayment(p,n.id,funds,role),/核对/);
});
test('共用航次余量和成交，退回未售后原机位跟随，机位不能另分配',()=>{
 const p=winter(),db={projects:[p]},r=I.load().find(r=>r.id==='AIR-204'),projected=()=>I.withProjects([r],db)[0];
 const a=projected();assert.deepEqual([I.stats(a).available,I.stats(a).occupied,I.stats(a).allocated],[15,131,145]);
 assert.throws(()=>I.allocate(a,{qty:1}),/项目/);
 C.release(p,p.allocations[1].id,10,'客户退回',role);assert.equal(I.stats(projected()).available,25);
 assert.equal(r.allocations.length,0);
});
test('限期切位按可退上限和公共余位取小，航司只减免确认金额，销控不重复扣量',()=>{
 const {p,f}=cut(),day='2026-12-04',d={qty:5,credit:18000,ref:'TW-001'};
 assert.equal(C.returnable(p,f,'2026-12-05'),0);
 assert.throws(()=>C.returnSeats(p,f.id,{...d,qty:26},role,day),/期限/);
 C.returnSeats(p,f.id,d,role,day);assert.throws(()=>C.returnSeats(p,f.id,d,role,day),/已登记/);
 const b=C.breakdown(p,f);assert.deepEqual([b.net,b.retained,b.included,C.totals(p).fixed,C.flightStats(p,f).public,C.returnable(p,f,day)],[622000,2000,null,622000,155,20]);
 C.allocate(p,{flight:f.id,channel:'纯票分销',customer:'同行',scope:'往返',qty:150,validUntil:f.date,condition:'未售可退',price:5000},role);
 assert.equal(C.returnable(p,f,day),5);
 assert.throws(()=>C.returnSeats(p,f.id,{...d,qty:6,ref:'TW-2'},role,day),/公共/);
 const other=cut('不可退位');assert.equal(C.returnable(other.p,other.f,day),0);
});
test('已售未乘与未售分开解释，按实飞确认后原合同仍只计一次',()=>{
 const p=C.load().projects.find(p=>p.id==='CH20261001001'),f=p.flights[0];
 assert.equal(C.breakdown(p,f).included,null);
 C.completeFlight(p,f.id,{date:f.returnDate,actual:129,proofType:'票号清单',proof:'HU-1006',owner:'航服与分销方',responsibility:'协议附件三'},role);
 const b=C.breakdown(p,f);assert.deepEqual([b.empty,b.unsold,b.noShow,b.included,b.owner,b.basis],[31,29,2,124000,'航服与分销方','协议附件三']);
 assert.equal(C.totals(p).cost,640000);assert.throws(()=>C.cost(p,{name:'未用席位成本',basis:'HU-1006',amount:124000,confirmed:true},role),/不重复/);
});
test('取消只关本航次，保留费用依据，不冲减有效合同成本或计空置',()=>{
 const p=C.load().projects.find(p=>p.state==='筹备中');C.submitStart(p,'启动',role,'2026-12-01');C.review(p,'通过','通过',role);
 const f=p.flights[0];C.cancelFlight(p,f.id,{reason:'取消',basis:'航司凭据'},role);
 assert.deepEqual([p.state,C.totals(p).qty,C.totals(p).fixed,C.breakdown(p,f).empty,f.cancelBasis],['执行中',80,640000,null,'航司凭据']);
 assert.throws(()=>C.allocate(p,{flight:f.id},role),/不能分配/);const w=winter();assert.throws(()=>C.cancelFlight(w,w.flights[0].id,{},role),/原订单/);
});


const planningProject=()=>{
 const db=C.seed(),p=db.projects.find(x=>x.id==='CH20270201001');
 return {db,p,f:p.flights[0],day:'2026-12-17'};
};
test('承诺只覆盖自己的航次，超额不填补另一班，不影响机位和营业收入',()=>{
 const {p,f,day}=planningProject(),before=C.totals(p);
 const extra=C.saveCommitment(p,{flight:f.id,customer:'甲旅行社',channel:'纯票分销',confirmed:25,
  validUntil:day,basis:'HY-002',responsibility:'按确认函分担',price:''},role);
 const s=C.coverage(p,day);
 assert.deepEqual([s.confirmed,s.covered,s.gap,s.excess],[155,140,20,15]);
 assert.deepEqual(s.flights.map(x=>x.gap),[0,20]);
 assert.deepEqual(C.totals(p),before);assert.equal(p.allocations.length,0);assert.equal(extra.price,null);
 assert.equal(C.coverage(p,'2026-12-18').covered,130);
 assert.throws(()=>C.saveCommitment(p,{...extra,basis:' hy-002 '},role),/已登记/);
 assert.equal(p.review,null);
});
test('旧口头意向、未分航次、无依据、过期及航次改变的记录均可追溯',()=>{
 const {db,p,f,day}=planningProject();
 p.intentions.push({customer:'只询价',qty:100,confirmed:0,validUntil:day},
  {customer:'原记录无航次',qty:35,confirmed:35,validUntil:day,basis:'原单'},
  {flight:f.id,customer:'无依据',confirmed:35,validUntil:day,responsibility:'按约承担'});
 assert.deepEqual(C.coverage(p,day).history.map(i=>i.state),['已过期','未承诺','资料不全','资料不全']);
 C.saveFlight(db,p,{...f,date:'2027-02-02'},role,f.id);
 assert.deepEqual(C.coverage(p,day).flights.map(x=>x.gap),[80,20]);
 const changed=C.coverage(p,day).history.find(i=>i.state==='航次已变');
 const row=C.saveCommitment(p,{...changed,confirmed:65,basis:'按新航期确认'},role,changed.id);
 assert.equal(C.coverage(p,day).covered,125);
 C.withdrawCommitment(p,row.id,role);
 assert.deepEqual(C.coverage(p,day).history.map(i=>i.state).filter(x=>['已撤销','已修订'].includes(x)),['已修订','已撤销']);
 assert.equal(C.coverage(p,day).covered,60);
 assert.throws(()=>C.withdrawCommitment(p,row.id,role));
});
test('签前可保存计划，不把未知合同款当作零；缺依据和责任不计承诺',()=>{
 const {db,p,f,day}=planningProject(),i=C.coverage(p,day).active[0];
 for(const patch of [{basis:''},{responsibility:''},{validUntil:'2027-02-02'},{flight:'无此航次'}]){
  assert.throws(()=>C.saveCommitment(p,{...i,...patch},role,i.id));
 }
 assert.equal(C.coverage(p,day).covered,130);
 C.saveFlight(db,p,{...f,fixedCost:'',basis:''},role,f.id);
 assert.equal(C.totals(p).fixed,null);assert.equal(C.breakdown(p,f).net,null);
 assert.throws(()=>C.submitStart(p,'风险核定',role,day),/航司确认依据/);
 assert.equal(p.review,null);
 C.saveFlight(db,p,{...f,fixedCost:320000,basis:'合同附件一'},role,f.id);
 C.submitStart(p,'按协议承担剩余风险',role,day);assert.throws(()=>C.withdrawCommitment(p,i.id,role));
 C.review(p,'通过','航司协议已核',role);assert.equal(C.totals(p).public,160);
});
test('签后引用一份承诺分批分配，过期、错班、超出承诺不挤占公共席位',()=>{
 const {p,day}=planningProject(),i=C.coverage(p,day).active[1];
 C.submitStart(p,'风险审批',role,day);C.review(p,'通过','同意',role);
 const share={...i,reference:i.id,qty:40,scope:'本航次',condition:'按约退回'};
 C.allocate(p,share,role,day);
 assert.throws(()=>C.allocate(p,{...share,qty:21},role,day),/超过该承诺/);
 assert.throws(()=>C.allocate(p,{...share,flight:p.flights[0].id},role,day),/不符/);
 assert.throws(()=>C.allocate(p,{...share,qty:10},role,'2027-01-21'),/失效/);
 C.allocate(p,{...share,qty:20},role,day);
 assert.deepEqual([C.totals(p).public,C.totals(p).sold,C.totals(p).sale],[100,0,0]);
});
test('系统外确认件补录须有依据，已有系统单、来源单以及同一分销方重复单号均不二次入账',()=>{
 const {db,p,f}=active(),share=p.allocations[1],o=draft(p,1);
 M.confirmOrder(o,role);A.book(db,o);
 const d={order:'FORM-90',allocation:share.id,qty:2,amount:11000,basis:'盖章确认件'};
 const before=C.totals(p),day=share.validUntil;
 for(const order of [o.id,' DRAFT-001 ','SOURCE-002']){
  assert.throws(()=>C.supplementSale(db,p,{...d,order},role,day,[{id:'draft-001',sourceOrders:['SOURCE-002']}]),/系统订单/);
 }
 assert.throws(()=>C.supplementSale(db,p,{...d,basis:''},role,day),/依据/);
 assert.deepEqual(C.totals(p),before);
 const row=C.supplementSale(db,p,d,role,day);
 assert.equal(row.external,true);assert.equal(C.flightStats(p,f).sold,4);
 const after=C.totals(p);assert.equal(after.sale-before.sale,11000);assert.equal(after.public,before.public);assert.equal(after.fixed,before.fixed);
 assert.throws(()=>C.supplementSale(db,p,{...d,order:' form-90 '},role,day),/已登记/);
 const other=C.copy(p);other.id='第二项目';other.deals=[];db.projects.push(other);
 assert.throws(()=>C.supplementSale(db,other,d,role,day),/已登记/);
 assert.equal(C.totals(other).sold,0);assert.deepEqual(C.totals(p),after);
});


const readyProject=()=>C.loadSettlement().projects.find(p=>p.id==='CHJS-DEMO-1120');
test('包机结算只读查询不落成交，原合同内含的空位不增加采购成本',()=>{
 const p=readyProject(),db=C.load();
 assert.equal(db.projects.some(a=>a.id===p.id),false);
 assert.equal(C.loadForEntry().projects.some(a=>a.id===p.id),false);
 assert.equal(C.settlementSummary(db.projects.find(a=>a.state==='筹备中')).included,false);
 const before=C.copy(p),v=C.settlementSummary(p),b=C.breakdown(p,p.flights[0]);
 assert.deepEqual([v.state,v.ready,v.actual,b.unsold,b.noShow,b.empty,b.included],['待结算',true,129,29,2,31,124000]);
 assert.deepEqual([v.t.sale,v.t.cost,v.t.profit,v.t.receivable,v.t.payable],[670000,640000,30000,40000,384000]);
 assert.equal(v.sales.reduce((n,d)=>n+d.net,0),v.t.sale);assert.deepEqual(p,before);
});
test('未确认承运不推算空位，客户退位只冲成交，供票收款不替代销售',()=>{
 const p=winter(),deal=p.deals[0],before=C.settlementSummary(p);
 C.recordReturn(p,{deal:deal.id,qty:2,saleDelta:-10000,costDelta:0,ref:'CR-1',basis:'退位确认件'},role);
 const v=C.settlementSummary(p);
 assert.deepEqual([v.state,v.actual,v.t.empty,v.ready],['待承运',null,null,false]);
 assert.deepEqual([v.sales[0].qty,v.sales[0].delta,v.t.sale,v.t.cost,v.t.received],[78,-10000,before.t.sale-10000,before.t.cost,before.t.received]);
});
test('航司退位减免只扣一次，外币零销售不计算毛利率，成本未核不当作零',()=>{
 const {p,f}=cut();p.currency='USD';
 C.returnSeats(p,f.id,{qty:5,credit:18000,ref:'CS-01'},role,'2026-12-04');
 const v=C.settlementSummary(p);assert.deepEqual([v.t.fixed,v.t.cost,v.rate],[622000,622000,null]);
 p.zeroCostBasis='';const uncertain=C.settlementSummary(p);
 assert.deepEqual([uncertain.t.cost,uncertain.t.profit,uncertain.t.payable,uncertain.ready],[null,null,null,false]);
});
test('同一项目只提交一次，审核通过后补差按已确认金额计入，不能覆盖原结算',()=>{
 const p=readyProject(),d={period:'2026-11',note:'承运与费用依据'};
 C.submitSettlement(p,d,role);assert.throws(()=>C.submitSettlement(p,d,role),/当前项目不能提交/);
 C.review(p,'通过','主管确认',role);C.review(p,'通过','财务确认',role);
 const original=C.copy(p.settlement.versions);
 C.adjustment(p,{saleDelta:-2500,costDelta:800,ref:'TZ-01',basis:'核定调整单'},role);
 const v=C.settlementSummary(p);assert.deepEqual([v.state,v.saleAdj,v.costAdj,v.t.profit],['调整审核中',0,0,30000]);
 C.review(p,'通过','确认调整',role);
 const after=C.settlementSummary(p);
 assert.deepEqual([after.state,after.t.sale,after.t.cost,after.t.profit,after.t.receivable,after.t.payable],['已确认',667500,640800,26700,37500,384800]);
 assert.deepEqual(p.settlement.versions,original);
});
