const test=require('node:test');
const assert=require('node:assert/strict');
const M=globalThis.CaesarCenters=require('../shared/member-marketing-model.js');
const map=new Map();
globalThis.localStorage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
require('../shared/customer-policy.js');
require('../shared/sales-member-checkout.js');
const E=globalThis.CustomerPolicy,S=globalThis.SalesMemberCheckout;
const fresh=()=>{map.clear();return M.load()};
const approve=(s,a)=>{while(a.status==='审批中')M.approve(s,a.id,'通过','原单与申请核对一致')};
test('按手机归档，注册不派店，实名一次，保留来源及昵称',()=>{
 const s=fresh(),u=M.profile(s,{phone:'13700003333',nickname:'小李'});
 assert.equal(u.store,'');assert.equal(u.member,false);
 const again=M.profile(s,{phone:u.phone,verified:true,name:'李明',source:'销售开单'});
 assert.equal(again.id,u.id);assert.equal(u.grade,'蓝卡');assert.equal(u.nickname,'小李');
 assert.equal(u.channel,'凯撒优选小程序');assert.equal(s.users.filter(x=>x.phone===u.phone).length,1);
});
test('指定组织、合作状态、姓名与手机号同时命中，企业可与多个经营主体合作',()=>{
 fresh();
 const q={group:'集团客户',channel:'大客户渠道',base:10000,name:'张建国',phone:'13800138001',org:'华北医疗集团',company:'亿步'};
 assert.equal(E.quote(q).sale,9700);assert.ok(E.quote({...q,phone:'13800000001'}).error);
 assert.ok(E.quote({...q,name:'张先生'}).error);assert.ok(E.quote({...q,company:'会展'}).error);
 const e=E.findOrg(q.org,q.company);
 E.save({...e,company:'会展',rate:95});assert.equal(E.quote({...q,company:'会展'}).sale,9500);
 E.save({...e,status:'暂停'});assert.ok(E.quote(q).error);
});
test('途牛结算和对客售价分开，指定团期固定价优先，重复匹配不能猜价',()=>{
 fresh();const q={group:'同业客户',channel:'同业渠道',base:10000,date:'2026-11-18',schedule:'T1'};
 const r=E.prices();assert.equal(E.quote(q,r).sale,10000);assert.equal(E.quote(q,r).cost,8800);
 r.exceptions=[{key:q.group+'/'+q.channel,values:[100,8400,'固定金额'],schedule:'T1',to:q.date}];
 assert.equal(E.quote(q,r).cost,8400);assert.equal(E.quote({...q,date:'2026-11-19'},r).cost,8800);
 r.exceptions.push(r.exceptions[0]);assert.match(E.quote(q,r).error,/多条/);
});
test('包船四个数量边界硬切、软切，舱型独立，缺价不回退',()=>{
 fresh();const q={group:'个人会员',channel:'门店零售',base:10000};
 for(const [i,rooms] of [49,50,100,101].entries()){
  for(const [cut,prices] of [['硬切',[4800,4500,4500,4100]],['软切',[5100,4850,4850,4500]]]){
   assert.equal(E.quote({...q,rooms,cut}).sale,prices[i]*rooms);
  }
 }
 const r=E.prices();r.cabins[1][1]=0;E.savePrices(r,'HC-A');
 assert.ok(E.quote({...q,rooms:50,cut:'硬切'},E.prices('HC-A')).error);
 assert.equal(E.quote({...q,rooms:50,cut:'硬切'},E.prices('HC-B')).unit,4500);
});
test('次日评估仅计前12个月实收，跨档、不重复、排除专场和未来订单',()=>{
 const s=fresh(),u=M.profile(s,{name:'测试',phone:'13999111222',verified:true});
 const order=(id,returned,paid,special=false)=>s.orders.push({id,uid:u.id,returned,paid,amount:500000,status:'已完成',special});
 order('过期','2025-11-01',500000);order('起日','2025-11-02',48000);order('新单','2026-11-01',2100);order('专场','2026-11-01',100000,true);order('未来','2026-11-02',50000);
 M.evaluateReturns(s,'2026-11-02');assert.equal(u.spend,50100);assert.equal(u.grade,'银卡');assert.equal(u.expires,'2027-11-02');
 assert.equal(M.evaluateReturns(s,'2026-11-02'),undefined);
 M.evaluateReturns(s,'2026-11-03');assert.equal(u.spend,52100);assert.equal(M.gradeFor(100000).name,'金卡');
 order('跨档','2026-11-03',150000);M.evaluateReturns(s,'2026-11-04');assert.equal(u.grade,'铂金卡');
});
test('审批重跑只修复已解决的失败项，人工降级保留审批记录',()=>{
 const s=fresh(),t=s.evaluations[0],u=s.users.find(x=>x.id===s.liveEvaluations.find(r=>r.status==='失败').uid);
 const rerun=()=>approve(s,M.request(s,'等级失败重跑',t.id,{mode:'仅失败项重跑'},'复核'));
 rerun();assert.equal(t.failed,1);u.status='正常';rerun();assert.equal(t.failed,0);
 assert.equal(s.liveEvaluations.length,t.total);assert.equal(t.total,t.upgrade+t.retain);
 u.grade='银卡';const a=M.request(s,'人工调级',u.id,{grade:'蓝卡',old:u.grade},'退单调级');approve(s,a);
 assert.equal(u.grade,'蓝卡');assert.equal(s.levelChanges[0].approval,a.id);
});
test('转赠冻结、驳回解冻、指定人审批后领取且不可重复',()=>{
 const s=fresh(),[a,b]=s.users,old=a.balance,other=b.balance,frozen=a.frozen;
 const x=M.gift(s,a.id,b.phone,100);assert.equal(a.frozen,frozen+100);
 M.approve(s,x.id,'驳回','需要核对');assert.equal(a.frozen,frozen);
 const y=M.gift(s,a.id,b.phone,100);
 assert.throws(()=>M.receiveGift(s,y.target,b.id),/审批/);approve(s,y);
 assert.throws(()=>M.receiveGift(s,y.target,a.id),/指定/);M.receiveGift(s,y.target,b.id);
 assert.equal(a.balance,old-100);assert.equal(b.balance,other+100);assert.equal(a.frozen,frozen);
 assert.throws(()=>M.receiveGift(s,y.target,b.id),/已领取/);
});
test('直客要求门店及主体同一订单，专场三种入口及每日、累计额度',()=>{
 const s=fresh(),u=s.users[0],a={id:'场次',eligibility:{mode:'conditions',stores:[]},delivery:{scene:'直客',limit:5}};
 s.activities.push(a);const d=a.delivery,check=invite=>M.checkActivityEligibility(s,a.id,u.id,invite);
 assert.throws(()=>check(),/门店/);s.orders.push({uid:u.id,store:'甲店',company:'会展'});a.eligibility.stores=['甲店'];check();
 a.eligibility.companies=['乙'];assert.throws(()=>check(),/门店/);
 Object.assign(d,{scene:'专场',entry:'企业名单',org:'华北医疗集团',orgCompany:'亿步'});check();
 assert.throws(()=>M.checkActivityEligibility(s,a.id,s.users[1].id),/员工/);
 Object.assign(d,{entry:'专属链接 / 二维码',token:'邀请'});assert.throws(()=>check(),/邀请/);check('邀请');
 Object.assign(d,{entry:'手机号名单',phones:[u.phone],period:'每日定时',from:'10:00',to:'11:00',quota:1,capacity:1});check();
 const valid=at=>M.checkDelivery(s,a.id,u.id,at);valid('2026-10-22T10:00');assert.throws(()=>valid('2026-10-22T11:00'),/开放时间/);
 s.wallet.push({activity:a.id,claimed:'2026-10-22 10:00',uid:u.id});assert.throws(()=>valid('2026-10-22T10:59'),/今日/);
 valid('2026-10-23T10:00');assert.throws(()=>M.checkDelivery(s,a.id,s.users[1].id,'2026-10-23T10:00'),/名额/);
 d.limit=1;assert.throws(()=>valid('2026-10-23T10:00'),/总量/);
});
test('闭环码未配置不发放，排除混淆字符且不能重复激活',()=>{
 const s=fresh(),t=s.templates.find(t=>t.type==='subsidy'),u=s.users.find(u=>!u.member&&u.status==='正常');
 t.allowRegular=true;t.tiers[0].perUser=5;
 const b=M.createPromotion(s,{name:'影城',channel:'',template:t.id,tier:t.tiers[0].id,kind:'codes',total:30,perUser:2,start:M.businessNow(),end:'2026-11-30T23:59'});
 const list=s.promotionCodes.filter(x=>x.batch===b.id).map(x=>x.id);assert.equal(new Set(list).size,30);assert.ok(list.every(x=>!/[01OI]/.test(x)));
 const claim=()=>M.claimPromotion(s,b.id,u.id,list[0]);assert.throws(claim);b.channel='星光影城';b.status='投放中';claim();assert.throws(claim,/激活/);
});
test('早鸟和多人报名条件',()=>{
 const t={...fresh().templates[3].tiers[0],threshold:0,amount:100,family:'早鸟',advance:30,pricing:{method:'fixed'}};
 const o={depart:'2026-11-21',created:'2026-10-22'};
 assert.throws(()=>M.calculatePrice(t,1000,1,{...o,depart:'2026-11-20'}),/早鸟/);
 M.calculatePrice(t,1000,1,o);t.family='多人报名';t.peopleRule='第三人';assert.throws(()=>M.calculatePrice(t,1000,2,o),/多人/);
 assert.equal(M.calculatePrice(t,1000,3,o),100);t.peopleRule='家庭';assert.throws(()=>M.calculatePrice(t,1000,3,o),/多人/);
 assert.equal(M.calculatePrice(t,1000,3,{adultPrices:[600],childPrices:[400]}),100);
});
test('销售只能核销本人已领券。待确认释放、转确认及特价审批',()=>{
 const s=fresh(),input={contact:'张建国',phone:'13800138001',retail:13600,group:'个人会员',channel:'门店零售',productName:'三亚亲子5日游',date:'2026-11-18',coupons:['KQS13800138001'],points:100};
 const u=s.users.find(x=>x.phone===input.phone),w=s.wallet.find(x=>x.uid===u.id),old=u.balance;
 w.status='已发放';M.save(s);assert.throws(()=>S.prepare(input),/已领取/);
 w.status='已领取';M.save(s);assert.throws(()=>S.prepare({...input,phone:'13900000001'}),/已领取/);
 const receipt=S.prepare(input);assert.equal(receipt.o.payable,13470);
 const state=()=>{const s=M.load(),p=s.users.find(x=>x.id===u.id);return [s.wallet.find(x=>x.id===w.id).status,p.balance,p.frozen]};
 S.save(receipt,'T1','待确认');assert.deepEqual(state(),['已锁定',old,100]);S.settle('T1',false);assert.deepEqual(state(),['已领取',old,0]);
 S.save(receipt,'T2','待确认');S.settle('T2',true);assert.deepEqual(state(),['已使用',old-100,0]);
 const v=M.load(),a=M.request(v,'特价产品关闭积分',input.productName,{retail:['门店零售']},'特价');approve(v,a);M.save(v);assert.throws(()=>S.prepare({...input,coupons:[]}),/积分/);
});
test('有损退款现金扣损一次，原路全额返还积分',()=>{
 const s=fresh(),o=s.orders.find(x=>x.id==='OD-HY-1022'),u=s.users.find(x=>x.id===o.uid),old=u.balance;
 assert.equal(M.refundPayment(s,o,600),8800);assert.equal(u.balance,old+1000);
 assert.throws(()=>M.refundPayment(s,o,600),/重复/);assert.equal(u.balance,old+1000);
});

test('券包部分失败只重发失败的面额',()=>{
 const s=fresh(),t=s.templates.find(x=>x.type==='subsidy'),u=s.users.find(x=>!x.member&&x.status==='正常');
 t.allowRegular=true;
 const task={id:'FQ0001',status:'待发放',template:t.id,tier:t.tiers[0].id,time:M.businessNow(),count:1,uids:[u.id],perRecipient:1,pack:[{template:t.id,tier:t.tiers[1].id,perRecipient:1}]};
 t.tiers[1].total=0;M.issue(s,task);assert.equal(task.status,'部分失败');assert.equal(task.failures[0].unit,1);
 t.tiers[1].total=3000;M.issue(s,task);assert.equal(task.status,'已完成');
 assert.deepEqual(s.wallet.filter(w=>w.task===task.id).map(w=>w.tier).sort(),[t.tiers[0].id,t.tiers[1].id].sort());
});
test('按跨店成交筛选，同一人只发一次，取消单不命中',()=>{
 const s=fresh(),u=s.users[0];
 const find=store=>M.taskAudience(s,{companyStores:{会展:[store]}});
 s.orders.push({store:'A店',company:'会展',uid:u.id},{store:'A店',company:'会展',uid:u.id},{store:'B店',company:'会展',uid:u.id,status:'已取消'});
 assert.deepEqual(find('A店'),[u.id]);assert.deepEqual(find('B店'),[]);
});
test('外采和自营独立选择，排除团期优先，切换品类不丢原选项',()=>{
 const s=fresh(),t={type:'standard'},trip=source=>s.schedules.find(x=>s.products.some(p=>p.id===x.product&&p.source===source)).id;
 const a=trip('自营'),b=trip('外采'),selection={sources:['外采'],selectedScheduleIds:[a,b]};
 assert.deepEqual(M.compileTemplateScope(s,t,selection).scheduleIds,[b]);
 selection.sources.push('自营');selection.excludedSchedules=[b];
 assert.deepEqual(M.compileTemplateScope(s,t,selection).scheduleIds,[a]);assert.deepEqual(selection.selectedScheduleIds,[a,b]);
});
test('券之间指定可叠加，之后还能抵积分，未指定券不可混用',()=>{
 const s=fresh(),w=s.wallet.find(x=>x.id==='KQS13800138001');
 const second={...M.clone(w),id:'second',template:'second-template'};
 s.wallet.push(second);w.useRules.stacking='selected';w.useRules.partners=['third-template'];M.save(s);
 const input={contact:'张建国',phone:'13800138001',retail:13600,group:'个人会员',channel:'门店零售',productName:'三亚亲子5日游',date:'2026-11-18',coupons:[w.id,second.id],points:100};
 assert.throws(()=>S.prepare(input),/叠加/);
 w.useRules.partners=[second.template];M.save(s);
 assert.equal(S.prepare(input).o.payable,13350);
});
