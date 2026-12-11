const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const checks=[];
function setup(){const data=new Map(),w={sessionStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)}};w.window=w;const c=vm.createContext(w);for(const f of ['cruise-purchase-model','cruise-finance-model','cruise-closeout-model','cruise-payment-reminders'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../shared/'+f+'.js'),'utf8'),c);return w;}
function check(name,fn){fn();checks.push(name);}
const k='contracts|HT-YL-003|2026-11-12';
check('采购56万元与原成本80万元不自动合并，未核齐不出毛利',()=>{const {CruiseCloseout:m}=setup(),v=m.report()[0];assert.equal(v.estimate,560000);assert.equal(v.cost,800000);assert.equal(v.profit,null);assert.ok(v.gaps.some(x=>x.includes('240000')));});
check('船方另列24万元后总额80万元，已含12万元未售成本不重复增加',()=>{const {CruiseCloseout:m}=setup(),r=m.get(k);r.other=240000;r.loss=120000;r.lossMode='已含船费';r.reason='船方其他费用24万元，未售12万元已含';const saved=m.save(k,r,true);assert.equal(m.total(saved),800000);assert.equal(m.facts(m.context(k),saved).unassigned,0);assert.equal(m.report()[0].profit,null);assert.throws(()=>m.save(k,saved,true),/已确认/);});
check('团期确认只计本团承担，收入不取实收，待生效2万元不加成本',()=>{const w=setup(),m=w.CruiseCloseout,r=m.get(k);r.other=240000;m.save(k,r,true);m.capture({id:'CZ20261112001',actual:480000,estimated:500000,items:[['船费','','',480000,480000,'已确认','账单']],settlement:{status:'待提交'}});const v=m.report()[0];assert.equal(v.income,1150000);assert.equal(v.cost,800000);assert.equal(v.profit,350000);assert.equal(v.pendingAdjustment,20000);});
check('未核采购及分配差额不能确认本团成本；本团数不符保留原值',()=>{const w=setup(),m=w.CruiseCloseout;m.save(k,m.get(k));assert.throws(()=>m.checkGroup({id:'CZ20261112001'},480000),/尚未核齐/);const r=m.get(k);r.other=240000;m.save(k,r,true);assert.throws(()=>m.checkGroup({id:'CZ20261112001'},470000),/不一致/);m.checkGroup({id:'CZ20261112001'},480000);});
check('保底范围不明与打包待结清不能按单航次确认补差',()=>{const {CruiseCloseout:m}=setup(),k2='contracts|HT-YL-002|2026-11-12',r=m.get(k2);assert.throws(()=>m.save(k2,r,true),/保底核对范围/);r.guaranteeScope='打包累计／待结清';assert.throws(()=>m.save(k2,r,true),/尚未结清/);r.guaranteeScope='本航次／间';r.guaranteeCount=12;r.recognized=10;r.guaranteeAmount=24000;r.guaranteeMode='已含船费';const a=m.save(k2,r,true);assert.equal(m.facts(m.context(k2),a).shortfall,2);assert.equal(m.total(a),330000);});
check('保底另计与已含分开；达标不自动增加费用，销售不超过采购',()=>{const {CruiseCloseout:m}=setup(),c=m.context('contracts|HT-YL-002|2026-11-12'),r=m.defaults(c);r.guaranteeScope='本航次／间';r.guaranteeCount=12;r.recognized=12;assert.equal(m.facts(c,r).shortfall,0);r.guaranteeAmount=24000;r.guaranteeMode='另计费用';assert.equal(m.total(r),354000);r.recognized=16;assert.throws(()=>m.save(c.key,r),/超过采购量/);});
check('争议金额单列，确认不把待核费用当实际成本',()=>{const {CruiseCloseout:m}=setup(),r=m.get(k);r.pending=20000;m.save(k,r);assert.equal(m.report()[0].pending,20000);assert.throws(()=>m.save(k,r,true),/仍有/);});
check('跨公司、币种不合计收入成本或毛利',()=>{const {CruiseCloseout:m}=setup(),r=m.get(k);r.company='北京凯撒';r.other=240000;m.save(k,r,true);const v=m.report()[0];assert.equal(v.income,null);assert.equal(v.cost,null);assert.equal(v.profit,null);assert.throws(()=>m.checkGroup({id:'CZ20261112001',providingCompany:'上海凯撒'},480000),/公司或币种不一致/);});
check('付款按合同节点承接，10航次打包不重复10份',()=>{const {CruiseCloseout:m}=setup(),groups=[],requests=[];m.mountPayments(groups,requests);assert.equal(groups.filter(g=>g.cruiseContract==='HT-YL-002').length,2);m.mountPayments(groups,requests);assert.equal(groups.filter(g=>g.cruiseContract==='HT-YL-002').length,2);assert.equal(groups.filter(g=>g.cruiseContract==='HT-YL-004').length,0);});
check('付款申请保留原节点及申请号，申请不等于已付且不改变毛利',()=>{const {CruiseCloseout:m}=setup(),groups=[],requests=[];m.mountPayments(groups,requests);const g=groups.find(g=>g.id==='cruise-plan-HT-YL-003-0');g.status='审批中';g.items[0].applied=66000;requests.push({id:'PAY-TEST',groupId:g.id,groupIds:[g.id],status:'审批中',paymentStatus:'未进入',items:[{groupId:g.id,requestAmount:66000}]});m.capturePayments(groups,requests);const row=m.paymentRows('HT-YL-003')[0];assert.equal(row.requested,66000);assert.equal(row.paymentStatus,'未进入');assert.equal(m.report()[0].cost,800000);const gs=[],rs=[];m.mountPayments(gs,rs);assert.equal(gs.find(x=>x.id===g.id).items[0].applied,66000);assert.equal(rs.length,1);});
check('付款按稳定节点引用保存币种，补充协议调整节点顺序时保留原申请',()=>{
  const {CruiseCloseout:model,CaesarCruisePurchase:purchase}=setup();
  const groups=[],requests=[];
  model.mountPayments(groups,requests);
  const group=groups.find(g=>g.id==='cruise-plan-HT-YL-002-0');
  assert.equal(group.entity,'福建凯撒');
  assert.equal(group.currency,'');
  group.status='审批中';
  requests.push({id:'PAY-USD',groupId:group.id,currency:'USD',status:'审批中',items:[{groupId:group.id,requestAmount:1725.25}]});
  model.capturePayments(groups,requests);
  const state=purchase.read();
  state.contracts.find(c=>c.id==='HT-YL-002').payments.reverse();
  purchase.write(state);
  const [first,second]=model.paymentRows('HT-YL-002');
  assert.equal(first.requestNo,'');
  assert.equal(second.requestNo,'PAY-USD');
  assert.equal(second.currency,'USD');
  assert.equal(second.requested,1725.25);
});
check('提前五天给创建人和额外负责人逐一发送，重复读取不重复通知且已付节点跳过',()=>{
  const {CruisePaymentReminders:{collect}}=setup();
  const contract={id:'HT-001',creator:'小王',reminderRecipients:['小李','小周','小王'],reminderDays:5,status:'已签订',payments:[
    {id:'deposit',name:'首款',due:'2026-12-06',amount:10000},
    {id:'balance',name:'尾款',due:'2026-12-06',amount:12000}
  ]};
  const state={contracts:[contract],cruisePaymentHandoffs:{requests:[{groupId:'cruise-plan-HT-001-balance',paymentStatus:'已付款'}]}};
  assert.equal(collect(state,'2026-11-30').length,0);
  const messages=collect(state,'2026-12-01');
  assert.equal(messages.length,3);
  assert.deepEqual(Array.from(messages,message=>message.recipient),['小王','小李','小周']);
  assert.ok(messages.every(message=>message.groupId==='cruise-plan-HT-001-deposit'));
  assert.equal(collect(state,'2026-12-02',messages).length,3);
  assert.equal(collect(state,'2026-12-07',messages).length,3);
});
check('包价合同的航次费用按船方账单核对，合同金额不重复计入各采购单',()=>{
  const {CruiseCloseout:model,CaesarCruisePurchase:purchase}=setup();
  const state=purchase.read(),contract=state.contracts.find(c=>c.id==='HT-YL-004');
  contract.status='已签订';
  state.orders.push({id:'PO-PACKAGE',contractId:contract.id,voyage:contract.voyages[0],lines:purchase.orderLines(contract),status:'待执行'});
  purchase.write(state);
  const [context]=model.contexts(purchase.read(),'contracts',contract.id);
  assert.equal(context.packageTotal,19000000);
  assert.equal(context.estimate,null);
  assert.equal(model.facts(context,model.get(context.key)).difference,null);
});
console.log(JSON.stringify({passed:checks.length,checks},null,2));
