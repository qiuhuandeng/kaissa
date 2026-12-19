const test=require('node:test');
const assert=require('node:assert/strict');
const storage=new Map();
globalThis.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
const M=globalThis.CaesarCenters=require('../shared/member-marketing-model.js');
const B=require('../shared/member-benefits-model.js');
require('../shared/customer-policy.js');
require('../shared/sales-member-checkout.js');
const E=CustomerPolicy,S=SalesMemberCheckout;
const fresh=()=>{storage.clear();return M.load();};
const task=u=>({id:'FQ-A',template:'QM20260003',tier:'domestic-1',uids:[u.id],count:1,status:'待发放',time:M.businessNow(),perRecipient:1,pack:[{template:'QM20260008',tier:'domestic-1',perRecipient:1}]});
const input={contact:'张建国',phone:'13820000000',org:'华北医疗集团',company:'亿步',group:'集团客户',channel:'大客户渠道',productName:'三亚亲子5日游',retail:12000,schedule:'nov18',date:'2026-11-18'};
test('同一集团的合作名单和协议独立生效，离职后立即失去报价与专场资格',()=>{
 const s=fresh(),e=E.findOrg(input.org,input.company);
 const a={id:'staff',delivery:{scene:'专场',entry:'企业名单',org:input.org,orgCompany:input.company}};s.activities.push(a);
 E.save({...e,company:'会展',employees:[],agreementFrom:'2026-10-23'});
 assert.equal(E.active(E.findOrg(e.name,'会展')),false);
 assert.equal(S.prepare(input).o.amount,11640);
 M.checkActivityEligibility(s,a.id,s.users[0].id);
 E.save({...e,agreementTo:'2026-10-21'});
 assert.throws(()=>S.prepare(input),/未匹配/);
 E.save({...e,agreementTo:'2026-10-22',employees:[]});
 assert.equal(E.findOrg(e.name,e.company).staffHistory[0].action,'移出');
 assert.throws(()=>M.checkActivityEligibility(s,a.id,s.users[0].id),/员工/);
 assert.throws(()=>S.prepare(input),/未匹配/);
});
test('分时可投数受总量和当日余量共同限制，确认领取不再次占用',()=>{
 const a={id:'A',delivery:{period:'每日定时',from:'10:00',to:'11:00',quota:2,limit:3}},s={activities:[a],wallet:[{uid:'1',activity:'A',issuedAt:'2026-10-21',claimed:M.NOW},{uid:'2',activity:'A',claimed:M.NOW}]};
 assert.equal(M.deliveryProgress(s,a).available,1);
 assert.throws(()=>M.checkDelivery(s,'A','3','2026-10-22T11:00'),/时间/);
 s.wallet.push({uid:'3',activity:'A',claimed:M.NOW});
 assert.equal(M.deliveryProgress(s,a).available,0);
 assert.throws(()=>M.checkDelivery(s,'A','4'),/总量/);
});
test('家庭人数、每组减免、封顶和老带新确认独立试算',()=>{
 const t={family:'多人报名',threshold:0,amount:200,peopleRule:'家庭',minAdults:2,minChildren:1,byGroup:true,maxGroups:2};
 const family={adultPrices:Array(6).fill(1000),childPrices:Array(3).fill(800)};
 assert.equal(M.quote(t,8400,9,family).amount,400);
 assert.throws(()=>M.quote(t,2000,2,{adultPrices:[1000],childPrices:[1000]}),/2 成人/);
 const invite={...t,peopleRule:'老带新',byGroup:false};
 assert.throws(()=>M.quote(invite,8400,9,family),/同行新客/);
 assert.equal(M.quote(invite,8400,9,{...family,hasNew:true}).amount,200);
});
test('按分核对渠道、门店和产品承担，待领取与专场隔离原因清晰',()=>{
 const s=fresh(),rows=M.splitCouponAmount(100.01,[{party:'channel',channel:'大客户渠道',percent:20},{party:'store',percent:40},{party:'product',percent:40}],{company:'会展',store:'东城店'});
 assert.deepEqual(rows.map(x=>x.subject),['大客户渠道','东城店','会展']);
 assert.equal(rows.reduce((n,r)=>n+Math.round(r.amount*100),0),10001);
 assert.match(S.unavailable(s,{status:'已发放'},input),/本人/);
 assert.match(S.unavailable(s,{status:'已领取',expires:'2026-11-10'},input),/不叠加/);
});
test('退款只在同笔审批及回单匹配后执行，超扣与重复退款均拒绝',()=>{
 const s=fresh(),o=s.orders.find(o=>o.id==='OD-HY-1022'),r=o.refundCase;
 const record={order:o.id,approval:r.approval,refundNo:r.number,status:'已完成',amount:'¥8,800',bankFlow:'WX0001'};
 assert.throws(()=>M.confirmMemberRefund(s,{...record,approval:''}),/审批/);
 assert.throws(()=>M.confirmMemberRefund(s,record),/回单/);
 assert.throws(()=>M.refundPayment(s,o,10000),/损失/);
 M.confirmMemberRefund(s,{...record,status:'待回单'});
 assert.equal(o.refund,0);M.confirmMemberRefund(s,record);
 assert.equal(o.refund,8800);assert.throws(()=>M.confirmMemberRefund(s,record),/已完成/);
 assert.equal(s.pointFlows.filter(x=>x.source===o.id&&x.type==='抵扣退回').length,1);
});
test('券包部分失败后逐张重试，已发成功的券不重复入账',()=>{
 const s=fresh(),t=task(s.users[0]);s.templates[7].status='停用';
 M.issue(s,t);assert.equal(t.status,'部分失败');assert.equal(t.failures[0].unit,1);
 s.templates[7].status='启用';M.issue(s,t);
 assert.equal(t.status,'已完成');assert.deepEqual(s.wallet.filter(w=>w.task===t.id).map(w=>w.taskUnit).sort(),[0,1]);
 assert.throws(()=>M.issue(s,t),/不可执行/);
});
test('转赠仅原持有人可撤回，审批后超过领取期只释放一次',()=>{
 const s=fresh(),[u,v]=s.users,base=u.balance,first=M.gift(s,u.id,v.phone,80);
 assert.throws(()=>M.closeGift(s,first.target,v.id),/无权/);
 M.closeGift(s,first.target,u.id);assert.equal(u.frozen,0);
 assert.throws(()=>M.approve(s,first.id,'通过','复核'),/待审批/);
 const second=M.gift(s,u.id,v.phone,100);
 M.approve(s,second.id,'通过','复核');
 M.expireGifts(s,second.expires);assert.equal(u.frozen,100);
 M.expireGifts(s,'2026-10-30');M.expireGifts(s,'2026-10-31');
 assert.equal(u.frozen,0);assert.equal(u.balance,base);
 assert.throws(()=>M.receiveGift(s,second.target,v.id),/已过期/);
});
test('异业转回失败不记入余额，原笔重试成功后不能再入账',()=>{
 const s=fresh(),u=s.users[0],base=u.balance,r=M.exchange(s,u.id,'银行','in',50);
 assert.equal(r.status,'失败');assert.equal(u.balance,base);
 M.exchange(s,u.id,'银行','out',50);M.exchange(s,u.id,null,null,null,r.id);
 assert.equal(r.status,'成功');assert.equal(u.balance,base);assert.equal(u.exchange.银行,0);
 assert.throws(()=>M.exchange(s,u.id,null,null,null,r.id),/不能重试/);
});
test('新增生效等级可核对权益、活动圈选和实际定向发券',()=>{
 let s=fresh();const levels=s.levelVersions.find(x=>x.status==='生效中').levels;
 const name='星耀卡';levels.at(-1).max=500000;levels.push({...levels.at(-1),id:'LV5',min:500000,max:null,name,annual:20});
 s.users[0].grade=name;M.save(s);s=M.load();
 const u=s.users[0],grades=[name];
 assert.ok(B.gradeRights(s).some(x=>x.kind==='points'&&x.grades.includes(name)));
 assert.equal(B.quota(s,u.id).total,20);
 s.activities.push({id:'grade',eligibility:{mode:'conditions',grades,memberType:'会员'}});
 M.checkActivityEligibility(s,'grade',u.id);
 assert.throws(()=>M.checkActivityEligibility(s,'grade',s.users[1].id),/参与资格/);
 const t=task(u);t.uids=M.taskAudience(s,{memberType:'会员',grades});assert.deepEqual(t.uids,[u.id]);M.issue(s,t);assert.equal(t.success,1);assert.equal(s.wallet.filter(w=>w.task===t.id).length,2);
 M.gradeNames.pop();
});
test('手机、电脑的同日团期匹配同一指定报价，历史及产品渠道约束可复核',()=>{
 const s=fresh(),r=E.prices();
 r.exceptions=[{key:'集团客户/大客户渠道',schedule:'XSTQ320261118',product:input.productName,values:[93,90]}];
 E.savePrices(r);assert.equal(E.prices().history.length,1);
 E.savePrices(E.prices());assert.equal(E.prices().history.length,1);
 for(const schedule of ['nov18','XSTQ320261118'])assert.equal(S.prepare({...input,schedule}).o.amount,11160);
 s.productPolicies={[input.productName]:{retail:['小程序'],points:true}};
 assert.throws(()=>S.calculate(s,{...input,group:'个人会员',channel:'门店零售'}),/尚未设置/);
});

test('券包首档停发时仍执行后续档位，补发后只生成一条整包通知',()=>{
 const s=fresh(),t=task(s.users[0]);
 t.offerSnapshot=M.resolveCouponOffer(s,t).offer;
 s.templates[2].status='停用';M.issue(s,t);
 assert.equal(t.failures[0].unit,0);
 assert.equal(s.wallet.find(w=>w.task===t.id).taskUnit,1);
 assert.equal(s.messages.filter(m=>m.task===t.id).length,0);
 s.templates[2].status='启用';M.issue(s,t);
 assert.equal(s.wallet.filter(w=>w.task===t.id).length,2);
 assert.equal(s.messages.filter(m=>m.task===t.id).length,1);
});
test('选券预览不核销或改写本人账户',()=>{
 const s=fresh(),saved=JSON.stringify(s);
 const html=S.controls(s,{...input,group:'个人会员',channel:'门店零售',phone:'13900000001',contact:'李梅'});
 assert.ok(html.includes('data-sale-coupon'));assert.equal(JSON.stringify(s),saved);
});
