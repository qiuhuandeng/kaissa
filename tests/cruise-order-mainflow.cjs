const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const checks=[];function test(name,fn){fn();checks.push(name);}
function env(){const data=new Map(),inventory={serial:20,stocks:[{id:'V1|BA',total:1}],positions:[{stock:'V1|BA',order:'O1',status:'临时锁定',quantity:1,history:[]}],voyages:[{id:'V1',date:'2026-11-12',back:'2026-11-19'}]},w={localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},CaesarCruiseInventory:{read:()=>JSON.parse(JSON.stringify(inventory)),write:s=>Object.assign(inventory,s),count:(s,st)=>({available:st.total})}};w.window=w;vm.runInNewContext(fs.readFileSync('shared/cruise-order-mainflow.js','utf8'),w);const m=w.CruiseOrderMainflow;m.write({orderNo:'O1',orderType:'邮轮',customer:'客人甲',contactPhone:'13800000000',productName:'地中海邮轮',orderStatus:'待确认',amount:'¥20000',received:'¥0',sourceNo:'S1',cruiseBookingDetails:{supply:{voyage:'V1'},deposit:6000,depositDate:'2026-10-20',balanceDate:'2026-11-01',rooms:[{spec:'阳台 BA',rooms:[{people:[{name:'客人甲',passport:'E123',kind:'adult'}]}]}]}});m.ensure({orderNo:'O1',travelers:{rows:[['错误示例游客']]}},'上海凯撒');m.conditions('O1',{supply:'已确认',reference:'船方确认单',confirmationMode:'按本单订金',signingMode:'按付款节点'});return {m,inventory};}
const claim=m=>m.claim('O1',{node:'订金',amount:6000,method:'银行转账',currency:'CNY',reference:'流水1'});
test('待复核不计已收，也不能通过订金确认条件',()=>{const {m}=env();const r=claim(m);assert.equal(m.financial(m.get('O1')).pending,6000);assert.equal(m.financial(m.get('O1')).received,0);assert.throws(()=>m.confirm('O1'),/待复核不计入/);assert.equal(r.status,'待复核');});
test('认款不会确认订单，确认后保舱转占用且不能重复扣舱',()=>{const {m,inventory}=env();m.review(claim(m).id,'已确认','核对一致');assert.equal(m.get('O1').orderStatus,'待确认');m.confirm('O1');assert.equal(inventory.positions.length,1);assert.equal(inventory.positions[0].quantity,1);assert.equal(inventory.positions[0].status,'订单占用');assert.throws(()=>m.confirm('O1'),/不能重复/);});
test('过期释放后即使订金已收，也不自动恢复库存',()=>{const {m,inventory}=env();m.review(claim(m).id,'已确认','');inventory.positions[0].status='已释放';assert.throws(()=>m.confirm('O1'),/有效占用不足/);assert.equal(inventory.positions[0].status,'已释放');});
test('退回保留记录且不计实收；再次提交只计新确认款',()=>{const {m}=env();const r=claim(m);m.review(r.id,'已退回','凭据待补');assert.equal(m.financial(m.get('O1')).pending,0);m.review(claim(m).id,'已确认','重新核对');assert.equal(m.financial(m.get('O1')).received,6000);assert.equal(m.claims().length,2);assert.throws(()=>m.review(r.id,'已确认',''),/不重复/);});
test('重复来源、超额分配和跨币种不进入待复核',()=>{const {m}=env();claim(m);assert.throws(()=>claim(m),/来源已有/);assert.throws(()=>m.claim('O1',{amount:15000,currency:'CNY',reference:'2'}),/超过/);assert.throws(()=>m.claim('O1',{amount:1,currency:'USD',reference:'2'}),/币种/);});
test('订单已取消，原认款不能通过但可以退回',()=>{const {m}=env();const r=claim(m),o=m.get('O1');o.orderStatus='已取消';m.write(o);assert.throws(()=>m.review(r.id,'已确认',''),/状态已变化/);m.review(r.id,'已退回','取消订单核对');assert.equal(m.financial(m.get('O1')).received,0);});
test('订金已收尾款逾期，保留两个独立节点与未收金额',()=>{const {m}=env();m.review(claim(m).id,'已确认','');const f=m.financial(m.get('O1'),'2026-11-05');assert.equal(f.nodes[0].status,'已收齐');assert.equal(f.nodes[1].status,'已逾期');assert.equal(f.unreceived,14000);});
test('新订单合同引用本单客人而非订单页示例，未知资料不冒充齐备',()=>{const {m}=env(),o=m.contractOrder(m.get('O1'),{order:id=>({id})});assert.equal(o.people.length,1);assert.equal(o.people[0].name,'客人甲');assert.equal(o.people[0].ready,false);assert.equal(o.amount,20000);assert.equal(o.start,'2026-11-12');assert.equal(o.contractSourceConfirmed,false);});
test('原型历史款保留，未保存分期时不倒推订金',()=>{const {m}=env();const o=m.get('O1');o.cruiseBookingDetails=null;o.cruiseOrderFlow.baseReceived=5000;m.write(o);const f=m.financial(o);assert.equal(f.nodes.length,0);assert.equal(f.received,5000);});
test('订单金额变小后认款复核不超额',()=>{const {m}=env(),r=claim(m),o=m.get('O1');o.customerPayable=1000;m.write(o);assert.throws(()=>m.review(r.id,'已确认',''),/金额已变化/);});
test('已登记的待协调舱位补齐时才转为原订单占用',()=>{
  const {m,inventory}=env(),o=m.get('O1');
  o.cruisePendingCabins=1;
  m.write(o);
  m.review(claim(m).id,'已确认','');
  inventory.positions[0].status='待协调';
  inventory.stocks[0].total=0;
  assert.throws(()=>m.confirm('O1'),/有效占用不足/);
  assert.equal(inventory.positions[0].status,'待协调');
  inventory.stocks[0].total=1;
  m.confirm('O1');
  assert.equal(inventory.positions[0].status,'已协调');
  assert.equal(inventory.positions[1].status,'订单占用');
  assert.equal(inventory.positions[1].quantity,1);
  assert.equal(m.get('O1').cruisePendingCabins,0);
});
console.log(JSON.stringify({passed:checks.length,checks},null,2));
