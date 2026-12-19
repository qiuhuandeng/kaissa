const test=require('node:test');
const assert=require('node:assert/strict');
const storage=new Map();
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
const M=globalThis.CaesarCenters=require('../shared/member-marketing-model.js');
require('../shared/customer-policy.js');
require('../shared/sales-member-checkout.js');
const S=SalesMemberCheckout,E=CustomerPolicy;
const fresh=()=>{storage.clear();return M.load();};
const sale={phone:'13900000001',contact:'李梅',productName:'三亚亲子5日游',group:'个人会员',channel:'门店零售',date:'2026-11-18',adults:2,retail:12000};
test('到期当天不改级，到期次日按实收重评，会员赠送积分不计等级',()=>{
 const s=fresh(),u=s.users[0];
 Object.assign(u,{grade:'金卡',expires:M.TODAY});
 assert.ok(!M.expiryRows(s).some(x=>x.uid===u.id));
 const old=JSON.stringify(s),row=M.expiryRows(s,'2026-10-23','重评').find(x=>x.uid===u.id);
 assert.equal(row.type,'降级');assert.equal(row.expires,'2027-10-23');
 assert.equal(JSON.stringify(s),old);assert.throws(()=>M.runExpiry(s,'2026-10-23','重评'),/只可试算/);
 u.expires='2026-10-21';const balance=u.balance,keep=M.expiryRows(s,M.TODAY,'保级').find(x=>x.uid===u.id);
 assert.equal(keep.grade,'金卡');M.runExpiry(s,M.TODAY,'重置');
 assert.equal(u.grade,'蓝卡');assert.equal(u.balance,balance);
 assert.equal(s.levelChanges.find(x=>x.uid===u.id).originalExpiry,'2026-10-21');
 assert.throws(()=>M.runExpiry(s,M.TODAY,'保级'),/已登记/);
});
test('到期实收异常保留原档案，重跑只处理失败记录',()=>{
 const s=fresh(),u=s.users[0];u.expires='2026-10-18';
 const o={id:'bad',uid:u.id,returned:'2026-10-10',status:'已完成',paid:null};s.orders.push(o);
 const b=M.runExpiry(s,M.TODAY,'重评'),count=b.total;
 assert.ok(b.failed>0);assert.equal(u.expires,'2026-10-18');
 o.paid=500;M.runExpiry(s,M.TODAY,'重评',true);assert.equal(b.total,count);
 assert.equal(s.liveEvaluations.filter(r=>r.job===b.id&&r.uid===u.id).length,1);
 assert.equal(u.expires,'2027-10-22');
});
test('继承仅移动本人指定的积分，原券和等级不变，禁止重复领取',()=>{
 const s=fresh(),[a,b,c]=s.users,wallet=JSON.stringify(s.wallet),balance=a.balance,grade=b.grade;
 assert.throws(()=>M.gift(s,a.id,b.phone,100,{}),/关系/);
 const r=M.gift(s,a.id,b.phone,100,{relationship:'亲属',evidence:'材料供核对'});
 assert.throws(()=>M.receiveGift(s,r.target,b.id),/审批/);M.approve(s,r.id,'通过','已核对本人意愿');
 assert.throws(()=>M.receiveGift(s,r.target,c.id),/指定继承人/);
 M.receiveGift(s,r.target,b.id);assert.equal(a.balance,balance-100);
 assert.equal(a.frozen,0);assert.equal(b.grade,grade);assert.equal(JSON.stringify(s.wallet),wallet);
 assert.throws(()=>M.receiveGift(s,r.target,b.id),/已领取/);
});
test('继承审核驳回或撤回立即解冻，链接失效',()=>{
 const s=fresh(),[a,b]=s.users,request=()=>M.gift(s,a.id,b.phone,100,{relationship:'家人',evidence:'核对说明'});
 const first=request();M.approve(s,first.id,'驳回','材料不一致');assert.equal(a.frozen,0);
 const next=request();M.closeGift(s,next.target,a.id);assert.equal(a.frozen,0);
 assert.throws(()=>M.receiveGift(s,next.target,b.id),/已撤回/);
});
test('整十天、首尾不重叠、时段不跨日，活动累计限额优先',()=>{
 const a={start:'2026-10-22T00:00',end:'2026-10-31T23:59',delivery:{period:'每日定时',from:'10:00',to:'11:00',limit:5000,quota:100}};
 assert.equal(M.placement(a).gap,4000);
 a.start='2026-10-22T11:00';a.end='2026-10-31T10:00';assert.equal(M.placement(a).count,8);
 a.delivery.quota=1000;assert.equal(M.placement(a).planned,5000);
 a.end='2026-10-23T09:00';assert.equal(M.placement(a).count,0);
});
test('员工锁定后离职，确认时不可按原协议价成交，仍可释放',()=>{
 const s=fresh(),x=E.findOrg('华北医疗集团','亿步');
 x.employees.push([sale.contact,sale.phone]);E.save(x);M.save(s);
 const input={...sale,group:'集团客户',channel:'大客户渠道',org:x.name,company:x.company};
 S.save(S.prepare(input),'HELD','待确认');x.employees.pop();E.save(x);
 assert.throws(()=>S.settle('HELD',true),/资格已失效/);
 S.settle('HELD',false);assert.equal(M.load().orders.find(o=>o.id==='HELD').status,'已取消');
});
test('已领取企业专场券在核销时重查名单，邀请不能绕过企业名单',()=>{
 const s=fresh(),w=s.wallet.find(x=>x.uid===s.users[0].id&&x.status==='已领取'),x=E.findOrg('华北医疗集团','亿步');
 const a={id:'session',delivery:{scene:'专场',entry:'企业名单',org:x.name,orgCompany:x.company,token:'link'}};
 s.activities.push(a);w.activity=a.id;
 const o={uid:w.uid,id:'testOrder',status:'待支付',enterpriseName:x.name,enterpriseCompany:x.company};s.orders.push(o);
 x.employees=[];E.save(x);
 assert.throws(()=>M.checkActivityEligibility(s,a.id,w.uid,'link'),/非签约/);
 assert.throws(()=>M.consumeCoupon(s,w.id,o.id),/非签约/);assert.equal(w.status,'已领取');
});
test('部分退订不返整券，回单冲销仅对应已批份额，扣损只影响现金',()=>{
 const s=fresh(),o=s.orders.find(o=>o.id==='OD-HY-1024'),r=o.refundCase;
 const record={order:o.id,approval:r.approval,refundNo:r.number,status:'待回单',amount:'¥4,500',bankFlow:'WX0001'};
 M.confirmMemberRefund(s,record);const u=s.users.find(x=>x.id===o.uid),start=u.balance;
 assert.equal(o.refund,0);record.status='已完成';
 r.portion.points=1001;assert.throws(()=>M.confirmMemberRefund(s,record),/积分/);assert.equal(u.balance,start);
 r.portion.points=500;M.confirmMemberRefund(s,record);assert.equal(o.refund,4500);assert.equal(u.balance,start+500);
 const amount=s.couponFlows.filter(f=>f.order===o.id).flatMap(f=>M.flowAllocations(f)).reduce((n,x)=>n+x.amount,0);
 assert.equal(amount,150);assert.equal(o.partialRefund.remaining,1);assert.equal(s.wallet.find(w=>w.order===o.id).status,'已使用');
 assert.throws(()=>M.confirmMemberRefund(s,record),/已完成/);assert.throws(()=>M.refundPayment(s,o,0),/不可重复/);
});
test('旅游与独立零售单共用余额和明确允许通用的订单券，拒绝混合下单及二次用券',()=>{
 const s=fresh(),w=s.wallet.find(w=>w.id==='KQS'+sale.phone),u=s.users.find(u=>u.id===w.uid);
 const input={...sale,date:'',orderKind:'零售',productName:'旅行收纳包',adults:1,retail:600,coupons:[w.id],points:100};
 assert.throws(()=>S.calculate(M.clone(s),{...input,items:[{orderKind:'旅游'}]}),/分别下单/);
 assert.throws(()=>S.calculate(M.clone(s),input),/独立零售/);
 w.useRules.retailShared=true;
 const base=u.balance,result=S.calculate(s,input,'OD-RT-1');
 assert.equal(result.o.payable,470);assert.equal(u.balance,base-100);
 assert.throws(()=>S.calculate(M.clone(s),{...sale,coupons:[w.id]}),/已领取/);
 const travel=S.calculate(s,{...sale,points:100},'OD-TOUR-2');
 assert.equal(travel.o.uid,result.o.uid);assert.equal(u.balance,base-200);
});
