const test=require('node:test');
const assert=require('node:assert/strict');
const storage=new Map();
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
const M=globalThis.CaesarCenters=require('../shared/member-marketing-model.js');
require('../shared/cruise-inventory-model.js');
require('../shared/customer-policy.js');
require('../shared/sales-member-checkout.js');
const I=CaesarCruiseInventory,E=CustomerPolicy,S=SalesMemberCheckout;
const stock='HC-IDEAL-20261112|BA',other='HC-IDEAL-20261112|BC';
const reset=()=>{storage.clear();I.write(I.seed())};
const request=(options={},id=stock)=>I.submitCharterPrice(id,{
 start:I.charterDay,end:'',reason:'签约包船硬切调价',
 cabins:[[1,4800,5100],[50,4400,4850],[101,4100,4500]],fallback:{cabins:E.prices().cabins},...options
});
const direct={contact:'顾晴',phone:'13987651234',retail:13600,group:'个人会员',channel:'门店零售',productName:'三亚亲子5日游',date:'2026-11-18',store:'通州店',salesCompany:'亿步'};
const charter={...direct,stock,rooms:50,cut:'硬切',productName:'理想号地中海邮轮',date:'2026-11-12'};
test('同一数量按整批和分段分别计价，硬切和软切均按分算',()=>{
 reset();
 for(const [n,hard,soft] of [[49,[235200,235200],[249900,249900]],[50,[225000,239700],[242500,254750]],[100,[450000,464700],[485000,497250]],[101,[414100,468800],[454500,501750]]]){
  for(const [cut,expected] of [['硬切',hard],['软切',soft]]){
   const r=E.charterAmounts(E.prices().cabins,n,cut);
   assert.deepEqual([r.total,r.segmented],expected);assert.equal(r.difference,expected[0]-expected[1]);
  }
 }
 const tiers=[[1,100.12,200],[3,95.11,190]];
 assert.equal(E.charterAmounts(tiers,3,'硬切').segmented,295.35);
 assert.equal(E.charterAmounts(tiers,3,'硬切').total,285.33);
 assert.equal(E.charterAmounts(tiers,2,'硬切').range,'1–2 间');
});
test('无效间数、无舱价、档位重复、不可调价的航次不出错价',()=>{
 reset();
 for(const rooms of [0,-1,0.5,NaN])assert.throws(()=>S.prepare({...charter,rooms}),/舱房/);
 assert.throws(()=>request({cabins:[[1,100,0]]}),/单价/);
 assert.throws(()=>request({cabins:[[1,100,200],[1,120,180]]}),/阶梯/);
 assert.throws(()=>request({start:'2026-11-13'}),/开航/);
 assert.throws(()=>request({},'HC-IDEAL-20261008|BA'),/调价/);
 assert.throws(()=>E.savePrices(E.prices(),stock),/审批/);
});
test('由航次调价审批控制价格，拒绝后可重提，审批前不改价，原单保留原档',()=>{
 reset();
 const prior=S.prepare(charter);S.save(prior,'KEEP','已确认');assert.equal(prior.o.amount,225000);
 const rejected=request();assert.throws(()=>request(),/待审批/);
 I.decide(rejected.approvalNo,'驳回','重新核对');assert.equal(S.prepare(charter).o.amount,225000);
 const next=request(),pending=S.prepare(charter);
 assert.equal(pending.o.amount,225000);
 assert.match(I.approvalHtml({no:next.approvalNo}),/4,400/);
 I.decide(next.approvalNo,'通过','同意');assert.throws(()=>I.decide(next.approvalNo,'通过','重复'),/已处理/);
 const q=S.prepare(charter);assert.equal(q.o.amount,220000);assert.equal(q.o.charterRequest,next.id);
 assert.equal(S.prepare({...charter,stock:other}).o.amount,225000);
 assert.equal(S.prepare({...charter,stock:'HC-IDEAL-20261126|BA'}).o.amount,225000);
 assert.equal(S.prepare({...charter,cut:'软切'}).o.amount,242500);
 assert.equal(S.prepare(direct).o.amount,13600);
 assert.throws(()=>S.save(pending,'STALE'),/重新核对/);
 assert.equal(M.load().orders.find(o=>o.id==='KEEP').amount,225000);
 assert.equal(M.load().orders.find(o=>o.id==='KEEP').charterRange,'50–100 间');
});
test('有效期首尾均适用，未来价未到期不覆盖当日，截止后恢复原有效价',()=>{
 reset();const current=request();I.decide(current.approvalNo,'通过','核准');
 const future=request({previousRequest:current.id,start:'2026-11-01',end:'2026-11-04',cabins:[[1,5100,6000]]});
 I.decide(future.approvalNo,'通过','核准');
 assert.equal(E.prices(stock).charterRequest,current.id);
 assert.equal(E.prices(stock,'2026-11-01').charterRequest,future.id);
 assert.equal(E.prices(stock,'2026-11-04').charterRequest,future.id);
 assert.equal(E.prices(stock,'2026-11-05').charterRequest,current.id);
});
test('全新联系人先开待确认订单，同号授权沿用原档，不因重新报价丢失关联',()=>{
 reset();const q=S.prepare(direct);S.save(q,'P1','待确认');
 const s=M.load(),o=s.orders.find(x=>x.id==='P1'),u=s.users.find(x=>x.phone===direct.phone);
 assert.equal(o.uid,u.id);assert.equal(q.o.uid,u.id);assert.equal(u.count,1);
 const second=M.profile(s,{phone:direct.phone,nickname:'晴天'});assert.equal(second.id,u.id);
 M.save(s);S.save(S.prepare({...direct,store:'朝阳店'}),'P2');
 const saved=M.load();assert.equal(saved.users.filter(x=>x.phone===direct.phone).length,1);
 assert.equal(saved.orders.filter(x=>x.uid===u.id).length,2);
});
test('会奖企业买单不归个人积分，集团客户员工专属报价排除个人抵扣',()=>{
 reset();
 const corp={...direct,group:'会奖客户',org:'北京某科技有限公司',company:'会展'};
 S.save(S.prepare(corp),'MICE1');const s=M.load();
 assert.equal(s.orders[0].uid,'');assert.ok(!s.users.some(u=>u.phone===direct.phone));
 Object.assign(s.orders[0],{status:'已完成',returned:'2026-11-21',paid:13600});
 assert.equal(M.evaluateReturns(s,'2026-11-22').total,0);
 const employee={...direct,group:'集团客户',org:'华北医疗集团',company:'亿步',channel:'大客户渠道',contact:'张建国',phone:'13800138001'};
 assert.equal(S.prepare(employee).o.amount,13192);
 assert.throws(()=>S.prepare({...employee,points:100}),/积分/);
 assert.throws(()=>S.prepare({...employee,coupons:['KQS13800138001']}),/已领取/);
});
