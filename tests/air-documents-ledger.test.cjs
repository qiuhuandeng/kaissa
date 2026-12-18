const {test}=require('node:test');
const assert=require('node:assert/strict');
const X=require('../shared/air-close-model'),M=require('../shared/air-accounting-model');
const B=require('../shared/air-business-model'),F=require('../shared/air-funds-model');
const role='superadmin',basis='原单核验（演示）',date='2026-10-17';
const first='ORDER-A',second='ORDER-B';
function pair(){
 const x=X.seed(),f=F.seed(),b=B.seed(),orders=[2000,3000].map((sale,i)=>({
  ...b.orders[2],id:i?'B':'A',customer:'企业甲',customerId:'C1',customerType:'企业',state:'已出票',
  sale,service:0,cost:1000,invoiceBasis:basis,received:sale,paid:0
 }));
 b.orders=orders;b.changes=[];
 function refresh(){X.refreshOrders(x,orders,b,f,B,F);}
 function refund(amount,id='R1'){
  b.changes.push({id,orderId:'B',effective:true,type:'退票',saleDelta:-amount,costDelta:-100,customer:{},supplier:{}});
  refresh();
 }
 refresh();
 const invoice=()=>X.requestInvoice(x,{items:[{source:first,amount:2000},{source:second,amount:3000}],title:'企业甲',taxNo:'C1',item:'机票',basis},role);
 const red=(source,amount)=>X.requestRed(x,x.invoices.find(i=>i.no==='BLUE').id,{reason:'业务退改',basis,items:[{source,amount}]},role);
 function issue(i,no){
  X.reviewInvoice(x,i.id,'通过',basis,role);X.beginInvoice(x,i.id,role);
  X.invoiceResult(x,i.id,{result:'成功',no,basis,date},role);
  return i;
 }
 return {x,orders,b,invoice,refresh,refund,issue,red};
}
test('合开仅冲受影响订单，第二次价格变动只取新增差额，原票分配不变',()=>{
 const {x,invoice,refund,issue,red}=pair(),blue=issue(invoice(),'BLUE');
 refund(500);
 assert.deepEqual(X.redLimits(x,blue).map(t=>t.maximum),[0,500]);
 assert.throws(()=>red(first,500),/差额/);
 assert.throws(()=>red(second,501),/差额/);
 assert.throws(()=>X.requestRed(x,blue.id,{reason:'业务退改',basis,amount:500},role),/受影响/);
 const r=red(second,500);
 assert.equal(X.invoiceBalance(x,second).correctable,0);assert.throws(()=>red(second,1),/差额/);
 issue(r,'RED1');
 assert.deepEqual([first,second].map(id=>X.invoiceBalance(x,id).issued),[2000,2500]);
 assert.equal(X.invoiceBalance(x,second).limit,2500);
 refund(200,'R2');issue(red(second,200),'RED2');
 assert.equal(X.invoiceBalance(x,second).issued,2300);
 assert.equal(X.invoiceBalance(x,second).available,0);
 assert.deepEqual(blue.items.map(y=>y.amount),[2000,3000]);
 assert.equal(X.invoiceMatches(x,blue,'R2'),true);
});
test('信息更正只冲原票剩余，释放两笔各自的有效开票金额',()=>{
 const {x,invoice,refund,issue,red}=pair(),blue=issue(invoice(),'BLUE');
 refund(500);issue(red(second,500),'RED1');
 const r=X.requestRed(x,blue.id,{reason:'信息更正',basis},role);assert.equal(r.amount,4500);
 issue(r,'RED2');
 assert.deepEqual([first,second].map(id=>X.invoiceBalance(x,id).available),[2000,2500]);
});
test('购方编号、抬头、币种、公司分别核对，审批前退票不可沿用原额',()=>{
 for(const key of ['customerId','title','currency','company']){
  const {x,invoice}=pair();x.sources.find(s=>s.id===second)[key]='不同';
  assert.throws(invoice);
 }
 const {x,invoice,refund}=pair(),i=invoice();refund(500);
 assert.throws(()=>X.reviewInvoice(x,i.id,'通过',basis,role),/超过/);
 X.reviewInvoice(x,i.id,'退回',basis,role);
 assert.equal(X.invoiceBalance(x,second).available,2500);
});
test('采购账单按同一节点、公司、协议和供应商找回，补正不影响净实付',()=>{
 const f=F.seed(),x=X.seed(),p=f.sources.find(t=>t.id==='SF01');
 X.refreshPurchases(x,f,F,[{id:'D1',lines:[p]},{id:'D2',lines:[{...p,id:'SF02'}]},{id:'D3',lines:[{...p,supplier:'其他'}]}]);
 const s=x.sources.find(t=>t.procurement===p.id);
 assert.deepEqual(s.statements.map(d=>d.id),['D1']);
 const receive=(no,amount,id)=>X.receiveInvoice(x,{no,date,items:[{source:s.id,amount}],basis,invoiceType:'税务发票'},role,id);
 const i=receive('A',8000);assert.equal(X.progress(x,s),'部分收回');
 assert.throws(()=>receive('A',12000),/重复/);receive('B',12000);
 assert.equal(X.progress(x,s),'已收齐');X.returnReceipt(x,i.id,basis,role);assert.equal(X.progress(x,s),'待补正');
 receive('A2',8000,i.id);assert.equal(X.progress(x,s),'已收齐');assert.equal(s.paid,5000);
});
function prep(s){
 const x=X.seed(),db={records:[]};
 const r=M.confirm(db,s,{sale:true,cost:true,basis,period:'2026-10'},x.periods,role);
 M.generate(db,r.id,s,x.periods,role);
 const create=(rule=M.ruleFor(s))=>M.createVoucher(db,x,r.id,s,rule,role);
 return {db,x,r,create};
}
const sources=b=>M.sources(b,{projects:[]});
const external=()=>sources(B.seed()).find(s=>s.id==='HFJS20261017002');
test('按已到账和实际成功的回单取数，部分付款、待查、退回互不冲抵及重复',()=>{
 const f=F.seed(),r=F.request(f,{source:'SF01',amount:5000,date,basis},'ticket');
 const slips=()=>M.fundsSources(f).filter(t=>t.id===r.id);
 F.review(f,'requests',r.id,true,basis,'supervisor');assert.equal(slips().length,0);
 const pay=d=>F.execute(f,'requests',r.id,{date,...d},'cashier');
 pay({amount:2000,result:'成功',ref:'PAY1'});pay({result:'结果待查',ref:'REQ'});
 assert.equal(slips().length,1);pay({query:true,result:'成功',ref:'PAY2'});
 F.paymentReturn(f,r.id,{amount:900,date,basis,ref:'RET'},'finance');
 assert.deepEqual(slips().map(x=>x.cashAmount),[2000,3000,900]);
 assert.equal(new Set(slips().map(x=>x.key)).size,3);
 const payVoucher=prep(slips()[0]).create(),back=prep(slips()[2]).create();
 assert.deepEqual([payVoucher.entries[1].account,back.entries[0].account],['银行存款','银行存款']);
 const receipt=f.receipts[0];
 f.claims.push({receipt:receipt.id,state:'已确认',lines:[{orderId:'A'},{orderId:'B'}]});
 const incoming=M.fundsSources(f).filter(s=>s.id===receipt.id);
 assert.equal(incoming.length,1);assert.ok(M.matches(incoming[0],'B'));
 assert.equal(prep(incoming[0]).create().entries[0].amount,receipt.amount);
});
test('客户退款只核实退，不能凭原款或退款申请金额生成',()=>{
 const f=F.seed();
 f.refunds=[{id:'RF1',company:X.company,currency:'CNY',receipt:'I1',orderId:'B',changeId:'R1',customer:'乙',amount:5000,
  state:'待执行',executions:[{date,ref:'RF-BANK',amount:500}]}];
 const s=M.fundsSources(f).find(x=>x.id==='RF1');
 assert.ok(M.matches(s,'R1'));assert.equal(s.type,'客户退款');assert.equal(prep(s).create().entries[0].amount,500);
});
test('旧样例不能替本单，来源变动或关账阻止生成，撤回后可重核',()=>{
 const s=external(),{x,r,db,create}=prep(s);
 assert.ok(x.vouchers.some(v=>v.source===s.id&&!v.preparation));
 assert.throws(()=>create(''),/规则/);assert.equal(r.state,'待配置');
 const p=x.periods.find(p=>p.period===r.period);p.state='已关账';assert.throws(()=>create(),/关闭/);p.state='开放';
 s.version++;assert.throws(()=>create(),/变化/);s.version--;
 const v=create();assert.throws(()=>create());assert.equal(v.preparation,r.id);
 assert.throws(()=>M.checkSource(v,{...s,cost:s.cost+1}),/变化/);
 assert.throws(()=>X.editVoucher(x,v.id,{...v,entries:v.entries.map(l=>({...l,amount:1}))},role),/金额/);
 M.revoke(db,x,r.id,role);assert.equal(v.state,'已撤回');assert.equal(M.active(db,s),undefined);
});
test('内部供票送达后仍须单独核对内部往来，回执不改变内部接收记录',()=>{
 const b=B.seed(),s=b.settlements.find(t=>t.internal);
 B.submitSettlement(b,s,'ticket');for(const by of ['supervisor','finance'])B.review(b,'settlement',s.id,'通过',basis,by);
 B.dispatch(b,s,{group:s.group,receiver:s.receiver,currency:s.currency,amount:s.versions.at(-1).totals.sale,result:'已送达'},'ticket');
 const before=JSON.stringify(s.delivery),{x,db,r,create}=prep(sources(b).find(t=>t.id===s.id)),v=create();
 assert.throws(()=>X.validateVoucher(x,v.id,role),/内部/);
 X.editVoucher(x,v.id,{...v,internal:'已核对'},role);
 const push=()=>{X.validateVoucher(x,v.id,role);X.beginVoucher(x,v.id,role);};
 push();X.voucherResult(x,v.id,{result:'失败',basis},role);push();
 X.voucherResult(x,v.id,{result:'待查',basis},role);
 assert.throws(()=>X.beginVoucher(x,v.id,role));assert.throws(()=>M.revoke(db,x,r.id,role));
 X.voucherResult(x,v.id,{result:'成功',no:'NC-1',basis},role,true);
 assert.equal(v.attempt,2);assert.throws(push);assert.throws(()=>M.revoke(db,x,r.id,role));assert.equal(JSON.stringify(s.delivery),before);
});
test('已确认的结算调整按原退改单查回，只对差额反向生成分录',()=>{
 const b=B.seed(),s=b.settlements[0];s.id='ADJ';s.parent='ORIGINAL';s.kind='调整';s.closed=s.pushed=false;
 s.versions=[{version:1,period:'2026-10',totals:{sale:-500,cost:-400},lines:[{orderId:'B',confirmed:true,sale:-500,cost:-400,changeIds:['R1']}]}];
 const a=sources(b).find(t=>t.id===s.id);assert.ok(M.matches(a,'R1'));
 const v=prep(a).create();assert.deepEqual(v.entries.map(e=>e.amount),[500,500,400,400]);
 assert.deepEqual(v.entries.map(e=>e.direction),['借','贷','借','贷']);assert.equal(v.entries[0].account,'客票业务收入');
});
test('审批后开具前发生退票，释放占用重新核对，已完成或在途不得退回',()=>{
 const {x,invoice,refund}=pair(),i=invoice();
 X.reviewInvoice(x,i.id,'通过',basis,role);
 assert.throws(()=>X.returnForReview(x,i.id,role),/仅可退回/);
 refund(500);
 assert.throws(()=>X.beginInvoice(x,i.id,role),/超过/);
 X.returnForReview(x,i.id,role);
 assert.equal(i.state,'已退回');
 assert.equal(X.invoiceBalance(x,second).available,2500);
 assert.throws(()=>X.returnForReview(x,i.id,role));
});
