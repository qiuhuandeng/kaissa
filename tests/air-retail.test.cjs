const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../shared/air-orders-model.js');
const F=require('../shared/air-funds-model.js');
const B=require('../shared/air-business-model.js');
const R=require('../shared/air-retail-model.js');
const admin='superadmin',day=M.businessDay();
const line=(o,amount)=>({orderId:o.id,amount});
const future=()=>new Date(Date.now()+3600000).toISOString();
function retail(id,sale=2000){
  const o=M.blank();
  Object.assign(o,{id,customerType:'同行',customer:'散客票采购单位',customerId:'CLIENT-03',fare:1500,tax:50,
    priceBasis:'报价回函',costBasis:'航司询价',cost:1550,sale:sale-50,service:50,legs:[M.leg('L1','PEK','SHA','2030-12-29','CA1501')],
    people:[{...M.person('P1','李晓'),docType:'身份证',docNo:'110101198805200011'}]});
  R.prepare(o);o.quoteUntil=o.issueBy.slice(0,10);
  M.syncTickets(o);o.roster.claimed=o.roster.accepted=o.roster.sourceVersion;M.submit(o,admin);
  return o;
}
function fixture(){
  const db=F.seed(),a=retail('HF-A'),b=retail('HF-B',3000);
  for(const o of [a,b])M.confirmOrder(o,admin,'微信确认');
  F.syncOrders(db,[a,b]);
  return {db,a,b};
}
function request(db,os,method='二维码'){
  return F.createLink(db,os.map(x=>x.id),future(),admin,{method,accountId:'AF-CNY-01'});
}
function ready(db,o,business={}){
  const f=R.financial(o,db);
  return R.readiness(o,business,day,f.credit).ready;
}
function register(db,o,amount,ref='BANK-03',extra={}){
  return F.register(db,{company:o.company,currency:o.currency,payer:o.customer,customer:o.customer,customerId:o.customerId,
    date:F.today(),ref,proof:'付款回单',amount,accountId:'AF-CNY-01',...extra},admin);
}
test('价格缺失、报价草稿、报价失效各自可识别，失效报价不可确认',()=>{
  const o=M.blank();assert.equal(R.quoteState(o),'待补价格');
  R.prepare(o);o.sale=100;assert.equal(R.quoteState(o),'报价草稿');
  const pending=retail('HF-C');pending.quoteUntil='2020-01-01';
  assert.equal(R.quoteState(pending),'报价已失效');
  assert.throws(()=>M.confirmOrder(pending,admin),/已失效/);
  assert.equal(pending.state,'待确认');assert.ok(!pending.quoteAccepted);
});
test('客户接受时固定服务费、成本及报价，订座过期单独重新核时限',()=>{
  const {a}=fixture();
  assert.deepEqual([a.quoteAccepted.total,a.quoteAccepted.proof,a.quoteAccepted.costBasis,a.quoteAccepted.service],[2000,'微信确认','航司询价',50]);
  assert.throws(()=>M.submit(a,admin),/调价/);
  assert.throws(()=>M.confirmOrder(a,admin),/仅待办理的订单可以确认/);
  const initial=M.copy(a.quoteAccepted);a.issueBy='2000-01-01T18:00';
  assert.ok(M.blockers(a).some(x=>x.includes('最晚出票时间')));
  R.extend(a,initial.issueBy,'航司确认');assert.deepEqual(a.quoteAccepted,initial);
  assert.throws(()=>R.extend(a,initial.issueBy,''),/无需/);
});
test('同一订单可按旅客、委托、订座、航司号和多次成功换开的新旧票号反查',()=>{
  const o=M.seed().orders.find(o=>o.id==='HF20261017003');
  o.businessNo='WT-123';o.sourceOrder='MD-998';
  const business={changes:[{orderId:o.id,results:[{state:'成功',oldTicket:'9991234567890',newTicket:'9993333444455'},
    {state:'成功',oldTicket:'9993333444455',newTicket:'9991111111111'},{state:'失败',newTicket:'9992222222222'}]}]};
  for(const q of [o.customer,o.people[0].name,'WT-123','MD-998','ab12cd','CA1017001','999-1234567890','9993333444455','9991111111111'])assert.ok(R.search(o,q,business),q);
  assert.ok(!R.search(o,'9992222222222',business));
});
test('内部散客不造团号，通行号变更可追溯，归属错误无法用信用例外跳过',()=>{
  const db=F.seed(),o=M.blank();R.useSale(o,'MD-SK-001');o.id='MD03';
  assert.equal(o.group,'');assert.notEqual(o.retailSource.sale,M.totals(o).sale);
  M.submit(o,admin);M.confirmOrder(o,admin);F.syncOrders(db,[o]);
  assert.equal(ready(db,o),0);assert.throws(()=>F.exception(db,o,{},admin),/内部委托/);
  R.setPass(o,'TX001','来源销售单');R.setPass(o,'TX002','更正');
  assert.ok(R.search(o,'TX001'));assert.equal(o.passNo,'TX002');
  F.syncOrders(db,[o]);assert.equal(ready(db,o),1);
  o.receiver='其他单位';F.syncOrders(db,[o]);assert.equal(ready(db,o),0);
});
test('企业月结按当单有效期、额度及归属逐项核，未收金额保留',()=>{
  const {db,a}=fixture();
  a.terms='账期';a.customerType='企业';
  a.clientTerms={customerId:a.customerId,company:a.company,currency:'CNY',terms:'月结',valid:true,from:'2025-01-01',until:'2099-12-31',limit:2000,used:0};
  F.syncOrders(db,[a]);assert.equal(ready(db,a),1);
  const f=R.financial(a,db);assert.deepEqual([f.before,f.paid,f.remaining],[0,0,2000]);
  for(const change of [{limit:1999},{valid:false},{until:'2025-12-01'},{currency:'USD'},{customerId:'其他'}]){
    F.syncOrders(db,[{...a,clientTerms:{...a.clientTerms,...change}}]);assert.equal(ready(db,a),0);
  }
});
for(const method of ['二维码','支付链接'])test(method+'对同一客户逐笔分配，合收 5000 到账 2000 只放行首单，重复回执不增加实收',()=>{
  const {db,a,b}=fixture(),p=request(db,[a,b],method);
  F.payResult(db,p.id,{result:'成功',ref:'PAY-A',amount:2000,lines:[line(a,2000)]},admin);
  assert.deepEqual([p.state,ready(db,a),ready(db,b),R.financial(b,db).paid],['部分到账',1,0,0]);
  assert.throws(()=>F.payResult(db,p.id,{result:'成功',ref:'PAY-A',amount:3000,lines:[line(b,3000)]},admin),/已存在/);
  assert.equal(ready(db,b),0);
  F.payResult(db,p.id,{result:'成功',ref:'PAY-B',amount:3000,lines:[line(b,3000)]},admin);
  assert.equal(ready(db,b),1);assert.equal(p.state,'已收齐');
});
test('公账多付、未分配和待审核均不放行，确认后仅首单放行，原款余额保留',()=>{
  const {db,a,b}=fixture(),p=request(db,[a,b],'公账转账');
  const r=register(db,a,5200,'BT-3',{collectionId:p.id});
  assert.equal(ready(db,a),0);
  const c=F.claim(db,r.id,{lines:[line(a,2000),line(b,900)]},admin);
  assert.equal(ready(db,a),0);assert.equal(F.receiptAvailable(db,r),2300);
  F.reviewClaim(db,c.id,true,'核对通过',admin);
  assert.deepEqual([ready(db,a),ready(db,b),R.financial(b,db).paid],[1,0,900]);
  assert.throws(()=>F.reviewClaim(db,c.id,true,'重复',admin),/待复核/);
  assert.throws(()=>register(db,a,5200,'BT-3'),/重复/);
  F.handleReceipt(db,r.id,{customer:a.customer,collectionId:p.id,mode:'认领订单',lines:[line(b,2100)]},admin);
  assert.equal(ready(db,b),1);assert.equal(F.advanceAccount(db,F.advanceKey(a)).available,200);
});
test('同名异户不可合收，也不能把已归属的银行来款转挂另一户同名申请',()=>{
  const {db,a,b}=fixture();b.customerId='CLIENT-04';F.syncOrders(db,[b]);
  assert.throws(()=>request(db,[a,b]),/同一/);
  const p=request(db,[a],'公账转账'),r=register(db,b,500);
  assert.throws(()=>F.handleReceipt(db,r.id,{customer:b.customer,collectionId:p.id,mode:'保留客户预收'},admin),/不符/);
  assert.equal(F.receiptAvailable(db,r),500);
});
test('结果未知先查原请求，部分到账过期后只按未收金额重办',()=>{
  const {db,a}=fixture(),p=request(db,[a]);
  F.payResult(db,p.id,{result:'结果待查',ref:'未回执'},admin);
  assert.throws(()=>request(db,[a]),/已有有效/);
  assert.throws(()=>F.payResult(db,p.id,{result:'成功',ref:'第二笔'},admin),/先查询/);
  F.payResult(db,p.id,{result:'成功',ref:'已查证',query:true,amount:1000,lines:[line(a,1000)]},admin);
  F.invalidateLinks(db,Date.parse(p.until)+1);
  assert.equal(p.state,'已过期');assert.equal(request(db,[a]).lines[0].amount,1000);assert.equal(ready(db,a),0);
});
test('报价调整不可重复申请，退回保留原价，两次通过仍须确认结果，调价生效使原请求失效',()=>{
  const {db,a}=fixture(),p=request(db,[a]),business=B.seed();
  const create=()=>Object.assign(B.createChange(business,a,admin),{repricing:true,type:'其他费用调整',feeItem:'票价差额',scopeMode:'整单费用',
    reason:'客户重新确认',rule:'新票价',evidence:'确认函',saleDelta:100,costDelta:80});
  const c=B.saveChange(business,create(),admin,true);
  assert.equal(R.pendingChange(business,a).id,c.id);assert.throws(()=>B.saveChange(business,create(),admin,true),/已有待办调价/);
  const review=decision=>B.review(business,'change',c.id,decision,'复核意见',admin);
  review('退回');assert.ok(!R.pendingChange(business,a));assert.equal(B.effect(business,a).sale,2000);
  B.saveChange(business,c,admin,true);review('通过');review('通过');
  assert.equal(B.effect(business,a).sale,2000);assert.ok(R.pendingChange(business,a));
  B.recordBusiness(business,c,[{key:'order',state:'成功',ref:'调价确认'}],admin);
  F.syncOrders(db,[a],business);
  const CF=require('../shared/air-change-funds-model.js');
  assert.equal(c.state,'已完成');assert.equal(R.financial(a,db).paid,0);
  assert.equal(CF.view(db,business,c.id).customer.remaining,0);
  assert.throws(()=>CF.collect(db,business,c.id,{amount:100}),/原订单/);
  assert.throws(()=>CF.supplement(db,business,c.id),/原订单/);
  assert.deepEqual([a.quoteAccepted.total,R.financial(a,db).total,B.effect(business,a).cost,p.state],[2000,2100,1630,'已失效']);
});

test('无团散客仍按实际机场判断国内、国际、港澳台、混合及待核',()=>{
  const legs=['SHA','NRT','HKG','XXX'].map(to=>({from:'PEK',to}));
  assert.deepEqual(legs.map(l=>M.geo([l])),['国内','国际','港澳台','待核机场']);
  assert.equal(M.geo(legs.slice(0,2)),'混合');
});

test('谈妥的委托只确认一次，沿用含服务费总额、确认件和当时的经办信息',()=>{
  const o=retail('AC-RETAIL-1',6000);
  o.sale=5900;o.service=100;o.cost=5600;o.priceBasis='委托函 QR01';
  M.confirmOrder(o,admin,'  客户签收 QR01  ',' 李明 ');
  const q=o.quoteAccepted;
  assert.deepEqual([q.sale,q.service,q.total,q.cost,q.acceptedBy,q.operator,q.basis,q.proof],
    [5900,100,6000,5600,'李明',o.operator,'委托函 QR01','客户签收 QR01']);
  assert.equal(q.issueBy,o.issueBy);
  assert.equal(o.history[0].basis,q.proof);
  assert.equal(o.state,'待出票');
  assert.ok(M.blockers(o).some(msg=>msg.includes('票前款项')));
  assert.throws(()=>M.confirmOrder(o,admin,'第二份'),/仅待办理的订单可以确认/);
  assert.throws(()=>M.submit(o,admin),/调价/);
  assert.equal(o.history.filter(x=>x.text==='确认订单').length,1);
});
test('客户确认件只作客户依据，不能替代缺失的采购依据或客户确认人',()=>{
  const o=retail('AC-RETAIL-2');
  o.costBasis='';o.priceBasis='含税确认单';
  M.confirmOrder(o,admin);
  assert.deepEqual([o.quoteAccepted.proof,o.quoteAccepted.costBasis,o.quoteAccepted.acceptedBy],['含税确认单','','']);
});
test('报价、最晚出票时限和来源供票条件分别核对，未确认不改原价与状态',()=>{
  for(const [change,error] of [[{quoteUntil:'2000-01-01'},/报价已失效/],
    [{issueBy:'2000-01-01T17:00'},/最晚出票时间已过/],[{sourceConditionsPending:true},/供票需求/],
    [{priceBasis:'   '},/依据/]]){
    const o=Object.assign(retail('AC-RETAIL-3'),change),before=M.copy(o);
    assert.throws(()=>M.confirmOrder(o,admin,'确认件','李明'),error);
    assert.deepEqual(M.copy(o),before);
  }
});
test('直接接单复用原提交检查，取消核对不会修改草稿及其历史',()=>{
  const original=retail('AC-RETAIL-4');
  original.state='草稿';original.history=[];
  const staged=M.copy(original);M.submit(staged,admin,true);
  assert.equal(staged.history.length,0);
  M.confirmOrder(staged,admin,'报价回函','赵华');
  assert.equal(staged.history.length,1);
  assert.equal(original.state,'草稿');assert.equal(original.quoteAccepted,undefined);
  assert.equal(original.history.length,0);
  const invalid=M.copy(original);invalid.people=[];
  assert.throws(()=>M.submit(invalid,admin,true),/乘客/);
});
