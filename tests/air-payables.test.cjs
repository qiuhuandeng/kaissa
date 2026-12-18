const test=require('node:test'),assert=require('node:assert/strict');
const A=require('../shared/air-payables-model'),F=require('../shared/air-funds-model'),B=require('../shared/air-business-model');
const L=require('../shared/air-settlement-ledger'),I=require('../shared/air-inventory-model'),C=require('../shared/air-charter-model'),R=require('../shared/air-reconciliation-model');
const role='superadmin';
function setup(){
 const f=F.load(),db=B.seed();F.syncSettlementOrders(f,[],db);A.historical(f,db);A.examples(f);
 const s=F.get(f,'sources','HFCA10-01'),first=F.get(f,'sources','HF10-AP01'),other=F.get(f,'sources','HF10-AP02'),a=f.vendorAdvances[0];
 const invoice=values=>F.request(f,{source:s.id,basis:'航司确认',date:F.today(),amount:F.sum(values),
  confirmationAllocations:values.map((amount,i)=>({id:s.confirmations[i].id,amount}))},role);
 const run=(r,amount,ref,result='成功',query=false)=>F.execute(f,'requests',r.id,{amount,ref,result,query},role);
 const approve=r=>F.review(f,'requests',r.id,true,'已核对',role);
 const adjust=(kind,opts)=>A.advance(f,a.id,{kind,...opts});
 const balance=()=>A.balance(f,a);
 return {f,db,s,first,other,a,invoice,approve,run,adjust,balance};
}
test('两张原确认单保留历史四万，分次执行跨行，核销仅登记一次，原审批金额不变',()=>{
 const {f,db,s,invoice,approve,run}=setup(),r=invoice([20000,20000]),settlement=db.settlements.find(x=>x.id===s.settlement);
 const before=F.copy(settlement.lines),paid=()=>s.confirmations.map(c=>L.payment({funds:f,db},B.order(db,c.id)).paid);
 approve(r);assert.deepEqual(paid(),[20000,20000]);
 run(r,25000,'ONE');assert.deepEqual(paid(),[40000,25000]);
 assert.deepEqual(F.clearPayment(f,r.id,'ONE',role).parts.map(x=>x.amount),[20000,5000]);
 assert.throws(()=>F.clearPayment(f,r.id,'ONE',role),/尚未核销/);
 run(r,15000,'TWO');assert.deepEqual(paid(),[40000,40000]);assert.equal(A.view(f,s).state,'待核销');
 F.clearPayment(f,r.id,'TWO',role);
 assert.deepEqual(F.sourceBalance(f,s),{paid:80000,available:0,occupied:0});assert.equal(A.view(f,s).state,'已结清');
 assert.deepEqual(settlement.lines,before);assert.equal(L.current({funds:f,db},settlement).paid,80000);
 assert.throws(()=>invoice([1,0]),/超过/);
});
test('结果待查不能重付，明确失败释放额度，改由另一张申请占用后原单不可重试',()=>{
 const {f,s,invoice,approve,run}=setup(),r=invoice([20000,0]);approve(r);
 run(r,10000,'查银行','结果待查');assert.equal(F.sourceBalance(f,s).occupied,20000);
 assert.throws(()=>run(r,10000,'重复'),/先查询/);assert.throws(()=>run(r,5000,'错误','成功',true),/原待查/);
 run(r,10000,'未扣款','失败',true);assert.equal(F.sourceBalance(f,s).available,40000);
 invoice([20000,0]);assert.throws(()=>run(r,10000,'旧单'),/确认单/);assert.equal(F.executed(r),0);
});
test('按原确认单退回需先核对退回流水，原回单和分配保留，可申请额只恢复一次',()=>{
 const {f,s,invoice,approve,run}=setup(),r=invoice([20000,20000]);approve(r);run(r,40000,'PAY');
 const data={amount:1200,date:F.today(),ref:'BACK',basis:'原票代退回'};
 F.paymentReturn(f,r.id,data,role);assert.throws(()=>F.paymentReturn(f,r.id,data,role),/已登记/);
 assert.equal(A.view(f,s).available,0);assert.equal(A.view(f,s).hold,'付款退回待核对');
 F.confirmPaymentReturn(f,r.id,role);assert.throws(()=>F.confirmPaymentReturn(f,r.id,role),/没有/);
 assert.deepEqual(F.confirmationBalance(f,s).map(c=>c.available),[0,1200]);
 assert.equal(F.paymentSlips(f,s)[0].amount,40000);assert.equal(A.view(f,s).paid,78800);invoice([0,1200]);
});
test('原订单、协议或确认范围变动后不再沿用旧付款依据，重复读取不生成第二笔',()=>{
 const {db,f,s,invoice}=setup();A.historical(f,db);A.examples(f);assert.equal(f.sources.filter(x=>x.id===s.id).length,1);
 db.orders.find(x=>x.id===s.confirmations[0].id).group='其他团号';A.historical(f,db);
 assert.equal(A.view(f,s).state,'待核对');assert.throws(()=>invoice([10,0]),/有变化/);
});
test('一万元扣原抵用三千和在途两千，还可请款五千，未抵用部分不重复扣减',()=>{
 const {f,first,a,balance}=setup(),v=A.view(f,first);
 assert.deepEqual([v.paid,v.applied,v.occupied,v.available,v.usable],[0,3000,2000,5000,2000]);
 assert.equal(balance().remaining,7000);
 assert.throws(()=>F.request(f,{source:first.id,amount:5000.01,date:F.today(),basis:'超付'},role),/超过/);
 F.request(f,{source:first.id,amount:5000,date:F.today(),basis:'票代尾款'},role);
 assert.equal(A.view(f,first).available,0);
 assert.throws(()=>A.advance(f,a.id,{kind:'冲抵',amount:100,to:first.id}),/超过/);
});
test('预付待确认先占用，退回修改可释放，确认不二次占款，重复确认被拒',()=>{
 const {f,first,a,adjust}=setup(),due=()=>A.view(f,first).available;
 adjust('冲抵',{amount:2000,to:first.id});assert.equal(due(),3000);
 adjust('退回修改',{use:a.uses.at(-1).id});assert.equal(due(),5000);
 adjust('冲抵',{amount:900,to:first.id});const use=a.uses.at(-1).id;
 assert.equal(due(),4100);adjust('确认抵用',{use});assert.equal(due(),4100);
 assert.throws(()=>adjust('确认抵用',{use}),/已处理/);
 assert.equal(A.view(f,first).cleared,3900);
});
test('转团同号一出一进，分摊和退回只动未用原款，不能从普通付款重复登记退回',()=>{
 const {a,f,first,other,adjust,balance}=setup(),before=f.requests.length;
 adjust('分摊',{to:first.id,amount:500});adjust('转团',{from:first.id,to:other.id,amount:1000});
 const [out,into]=a.entries.slice(-2);assert.equal(out.id,into.id);assert.equal(out.amount+into.amount,0);
 assert.equal(balance().remaining,7000);assert.equal(f.requests.length,before);
 assert.throws(()=>adjust('转团',{from:first.id,to:other.id,amount:1501}),/可用额/);
 assert.throws(()=>adjust('退回',{amount:2501,ref:'RET'}),/超过/);
 adjust('退回',{amount:500,ref:'RET'});assert.equal(balance().remaining,6500);
 assert.throws(()=>adjust('退回',{amount:500,ref:'RET'}),/重复/);
 adjust('退回',{from:first.id,amount:500,ref:'RET2'});
 assert.equal(balance().remaining,6000);assert.equal(balance().unassigned,2000);
 assert.throws(()=>F.paymentReturn(f,a.request,{amount:500},role),/供应商预付/);
});
test('分团限制为同采购公司、供应商、币种和协议，超范围不产生分摊记录',()=>{
 const {f,a,first,adjust}=setup();
 for(const k of ['company','currency','supplier','agreement']){
  f.sources.push({...first,id:k,[k]:'其他'});
  assert.throws(()=>adjust('分摊',{to:k,amount:1}),/范围/);
 }
 assert.equal(a.entries.length,2);
});
test('平台充值、退银行不计票款，关联的退票部分可查原扣款，账户余额和净消耗分别复算',()=>{
 const {f,db}=setup(),p=F.get(f,'platforms','P10'),o=F.get(f,'orders','HFPT10-01');
 assert.deepEqual(A.platform(f,p),{charged:10000,deducted:4000,refund:500,bank:2000,net:3500,ending:5500});
 const bank=f.movements.find(x=>x.ref==='BANK-RETURN-10');
 assert.deepEqual([bank.bankRefund.debit,bank.bankRefund.ref,bank.bankRefund.amount],['CA-PAY-10','CA-RF-10',500]);
 assert.equal(L.payment({funds:f,db},o).paid,3500);
 assert.throws(()=>F.movement(f,p.id,{kind:'退回银行',amount:100,basis:'重复',ref:'RET2',refundId:bank.bankRefund.credit},role),/原退款/);
});
test('退票不能错用航司订单号、其他原单或异账户扣款，超额及重复交易保留原余额',()=>{
 const {f}=setup(),p=F.get(f,'platforms','P10'),debit=f.movements.find(x=>x.ref==='CA-PAY-10');
 for(const more of [{airlineOrder:'其他'},{orderId:'其他'},{original:'HFPT20261017DEMO01'},{amount:3500.01},{ref:'CA-PAY-10'}]){
  assert.throws(()=>F.movement(f,p.id,{original:debit.id,kind:'退款回余额',amount:100,ref:'RF',basis:'回单',...more},role),/原扣款|重复/);
 }
 assert.equal(A.platform(f,p).ending,5500);
});
test('机位和包机复用一个协议付款节点，暂未请款的计划可查，查看不自动发起',()=>{
 const {f}=setup(),i=I.load(),db=C.loadForEntry(),id='INVENTORY:AIR-204:1',count=f.requests.length;
 const plans=A.plans(f,i,db);assert.equal(plans.filter(s=>s.id===id).length,1);
 const s=plans.find(x=>x.id===id);assert.equal(s.charter,'CH20261212001');
 assert.equal(f.requests.length,count);assert.ok(!f.sources.some(x=>x.id===id));
 f.sources.push(s);assert.equal(A.plans(f,i,db).filter(x=>x.id===id).length,1);
 assert.equal(A.view(f,s).available,128000);
});
test('原清算账单未核不能申请，确认后沿用年度到期日，同一期付款依据不重复',()=>{
 const {f}=setup(),db=R.seed(),s=R.get(db,'HFDZ20261017001');
 assert.equal(A.view(f,F.get(f,'sources','SF05')).hold,'账单待核验');
 R.suggest(s,'finance');
 for(const row of R.rows(s).filter(x=>x.issue!=='金额一致')){
  R.resolve(s,row.id,{result:R.resolutionOptions(row)[0],reason:'核对原资料',ref:'核实'+row.id,original:'9997000000001',settlement:'HFJS-1017'},'finance');
 }
 R.submit(s,'finance');R.review(s,true,'核准','supervisor');
 const source=R.connectPayment(db,s,f,'finance');assert.equal(R.connectPayment(db,s,f,'finance'),source);
 assert.deepEqual([source.date,A.view(f,source).available,A.view(f,source).hold],['2026-10-23',92500,'']);
});

test('付款在途与待确认抵用分列，抵用确认只移动占用，不能二次扣款',()=>{
 const {f,first,a,adjust}=setup();
 const amounts=()=>{const v=A.view(f,first);return [v.paid,v.applied,v.cashPending,v.pending,v.available];};
 assert.deepEqual(amounts(),[0,3000,2000,0,5000]);
 adjust('冲抵',{to:first.id,amount:1600});assert.deepEqual(amounts(),[0,3000,2000,1600,3400]);
 adjust('确认抵用',{use:a.uses.at(-1).id});assert.deepEqual(amounts(),[0,4600,2000,0,3400]);
});
test('机位与包机协议冲突仅暂停关联节点，原单查回后恢复且不产生第二份依据',()=>{
 const {f,first}=setup(),rows=I.load(),projects=C.loadForEntry(),raw=rows.find(x=>x.id==='AIR-204'),id='INVENTORY:AIR-204:1';
 const plan=()=>A.plans(f,rows,projects).filter(x=>x.id===id);
 const [s]=plan(),old=raw.agreement;f.sources.push(s);
 assert.equal(s.inventoryId,'AIR-204');assert.equal(s.charter,'CH20261212001');
 raw.agreement='新签待核';assert.match(plan()[0].paymentHold,/不一致/);assert.equal(A.view(f,first).available,5000);
 raw.agreement=old;assert.equal(plan().length,1);assert(!s.paymentHold);
 raw.payments[1].amount+=5;assert.match(plan()[0].paymentHold,/付款安排/);
 raw.payments[1].amount-=5;assert(!plan()[0].paymentHold);
 projects.projects=projects.projects.filter(p=>p.id!==s.charter);rows.splice(rows.indexOf(raw),1);
 assert.match(plan()[0].paymentHold,/未找到/);
});
function withAccount(){
 const {f,approve}=setup(),s=F.get(f,'sources','SF06'),account='AIR-ACC-AG-CNY';
 const verify=()=>F.selectAccount(f,s.id,account,'供应商财务账户',role);verify();
 const change=()=>{F.accountRecords(f).find(x=>x.id===account).version++;};
 const apply=(amount,id)=>F.request(f,{source:s.id,amount,date:F.today(),basis:s.agreement},role,id);
 const r=apply(6000);approve(r);
 const bank=d=>F.execute(f,'requests',r.id,{result:'成功',account:'航服一户',...d},role);
 return {f,s,r,verify,change,apply,approve,bank};
}
test('批准后变更审核版本，未付可退回原单重提，未变化时不能随意退回',()=>{
 const {f,r,s,change,verify,apply,bank}=withAccount();
 assert.throws(()=>F.returnPayment(f,r.id,'无异常',role),/付款条件/);
 change();assert.throws(()=>bank({ref:'X'}),/复核不通过/);assert.throws(verify,/批准或待查/);
 F.returnPayment(f,r.id,'财务更正账户版本',role);assert.equal(r.state,'退回补充');
 assert.equal(F.sourceBalance(f,s).available,6000);verify();apply(6000,r.id);
 assert.equal(r.state,'审批中');assert.equal(f.requests.filter(x=>x.source===s.id).length,1);
});
test('查询只按原金额和原付款账户登记，资料变化仅确认原银行结果，余款退回后保留原回单',()=>{
 const {f,r,s,bank,change,verify,apply}=withAccount();
 bank({result:'结果待查',ref:'发起-12',amount:1800});change();
 assert.throws(()=>F.returnPayment(f,r.id,'变更账户',role),/先核对原执行/);
 assert.throws(verify,/批准或待查/);
 assert.throws(()=>bank({query:true,account:'另一个账户',ref:'新结果'}),/原付款账户/);
 assert.throws(()=>bank({query:true,amount:2000,ref:'新结果'}),/待查请求/);
 bank({query:true,ref:'回单-12'});assert.equal(r.executions[0].queryRef,'发起-12');assert.equal(F.executed(r),1800);
 assert.throws(()=>bank({ref:'下一笔'}),/复核不通过/);
 F.returnPayment(f,r.id,'止付余款，重新核对收款方',role);
 assert.equal(r.state,'余款已终止');assert.equal(F.executed(r),1800);
 F.clearPayment(f,r.id,'回单-12',role);
 assert.deepEqual(F.sourceBalance(f,s),{paid:1800,available:4200,occupied:0});
 verify();assert.throws(()=>apply(6000),/超过/);apply(4200);assert.equal(F.sourceBalance(f,s).available,0);
});
test('同供应商同金额更换节点或确认单号后，旧审批不能付到新节点',()=>{
 const {f,s,invoice,approve}=setup(),r=invoice([5000,4000]),node=s.node;
 s.node='补款';assert.throws(()=>approve(r),/节点/);s.node=node;
 s.confirmations[0].number='另一份原确认单';assert.throws(()=>approve(r),/确认单/);assert.equal(r.state,'审批中');
 assert.equal(F.executed(r),0);assert.equal(F.sourceBalance(f,s).occupied,9000);
});
test('平台同一账户在途充值从付款依据进入也不能重复发起，退回后恢复',()=>{
 const {f}=setup(),s=F.get(f,'sources','SF02'),d={source:s.id,basis:'原平台',amount:5000,date:F.today()};
 const r=F.request(f,d,role);
 assert.throws(()=>F.request(f,d,role),/在途充值/);
 assert.match(A.view(f,s).hold,/在途充值/);
 F.withdraw(f,'requests',r.id,role);assert.equal(A.view(f,s).hold,'');
 assert.equal(F.request(f,d,role).amount,5000);
});
test('多笔申请优先核结果待查的原申请，回执去除两端空格后不能重复入账',()=>{
 const {f,s,invoice,approve,run}=setup(),r=invoice([5000,0]);approve(r);
 run(r,1000,'第一笔查询','结果待查');
 const other=invoice([1000,1000]);assert.equal(A.view(f,s).current.id,r.id);
 run(r,1000,'第一笔回单','成功',true);approve(other);
 assert.throws(()=>run(other,1000,' 第一笔回单 '),/已存在/);assert.equal(F.executed(other),0);
});
