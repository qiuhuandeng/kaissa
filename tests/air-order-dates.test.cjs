const {test}=require('node:test');
const assert=require('node:assert/strict');

// 模块加载时生成该月的新建候选。每个日期从空会话重新打开，后续提交仍按操作日检查。
function open(t,day){
 if(day)t.mock.timers.enable({apis:['Date'],now:new Date(day+'T12:00:00').getTime()});
 for(const file of ['air-orders-model','air-charter-order-model','air-charter-model']){
  delete require.cache[require.resolve('../shared/'+file+'.js')];
 }
 const M=require('../shared/air-orders-model.js'),C=require('../shared/air-charter-order-model.js');
 return {M,C,A:require('../shared/air-charter-model.js')};
}

for(const day of ['2026-11-19','2026-11-20','2026-11-21','2026-12-10','2026-12-11','2026-12-15','2026-12-19','2026-12-20','2027-01-11','2028-02-29',null]){
 test((day||'执行当日')+' 历史不变，团期、航次和份额分别按期限办理',t=>{
  const {M,C,A}=open(t,day),now=day||M.businessDay(),o=C.demo();
  assert.equal(M.businessDay(),now);
  assert.equal(o.charterProjectId,'CH20261219001');
  assert.deepEqual(o.legs.map(l=>l.date),['2026-12-19','2026-12-24']);
  assert.deepEqual([o.bookedSeats,o.people.length,o.sale,o.charterSupply.validUntil],[20,12,110000,'2026-12-10']);
  const before=M.copy(o),quotas=C.quotaOptions(o);
  assert.deepEqual(quotas.map(q=>q.available),now<='2026-12-10'?[20,30]:now<='2026-12-19'?[30]:[]);
  if(now>'2026-12-10'){
   assert.throws(()=>C.selectQuota(o,'allocation:1'),/过可售截止/);
   assert.throws(()=>M.submit(o,'superadmin'),/过可售截止/);
   assert.deepEqual(o,before);
  }
  if(now>'2026-12-19')assert.throws(()=>C.selectProject(o,'CH20261219001'),/可用范围/);
  const team=M.blank();team.type='团队票';M.teamSource.mode(team,'按团期');
  M.teamSource.selectGroup(team,'EU20261120001');
  assert.equal(M.teamSource.seatOptions(team).length,now<='2026-11-20'?1:0);
  if(now>'2026-11-20')assert.throws(()=>M.teamSource.selectSeat(team,'AIR-EU-20261120'),/可用范围/);
  const group=M.teamSource.availableGroups().find(g=>g.allocated>g.occupied);
  M.teamSource.selectGroup(team,group.id);
  M.teamSource.selectSeat(team,group.seat);
  assert.equal(team.people.length,4);
  assert.ok(team.legs[0].date>=now&&team.legs[1].date>team.legs[0].date);
  const db=A.loadForEntry(),p=db.projects.find(p=>p.id==='CH20261212001');
  assert.equal(A.flightStats(p,p.flights[0]).sold,131);
  for(const use of C.uses){
   const n=M.blank();n.type='包机票';C.init(n,use);
   if(use==='内部团队供票'){
    const g=C.availableGroups(n).find(g=>g.id!=='MD20261212001');
    C.selectGroup(n,g.id);
    assert.equal(n.people.length,4);
   }else{
    n.customer=use==='余位散卖'?'张建国':'环游同行旅行社';
    const project=C.activeProjects(n).find(p=>now>'2026-12-10'?p.entrySample:p.id==='CH20261219001');
    C.selectProject(n,project.id);
    C.selectFlight(n,project.flights[0].id);
    C.selectQuota(n,use==='余位散卖'?'public':'allocation:1');
    n.bookedSeats=2;n.people=C.sampleRows(2);
   }
   assert.ok(n.legs[0].date>=now&&n.charterSupply.validUntil>=now);
   n.priceBasis='原协议';n.unitPrice=5000;C.quote(n);M.submit(n,'superadmin');
   assert.equal(n.state,'待确认');
  }
  assert.ok(A.load().projects.every(p=>!p.entrySample),'查可售不会修改原项目或财务数据');
 });
}

test('截止日建草稿，次日既不能提交也不能把原客户份额改成公共余位',t=>{
 const {M,C}=open(t,'2026-12-10');
 const draft=C.demo(),submitted=C.demo();
 M.submit(submitted,'superadmin');
 t.mock.timers.tick(86400000);
 assert.throws(()=>M.submit(draft,'superadmin'),/过可售截止/);
 assert.throws(()=>M.confirmOrder(submitted,'superadmin'),/过可售截止/);
 assert.equal(submitted.state,'待确认');
 assert.deepEqual(C.quotaOptions(draft).map(q=>q.key),['public']);
 assert.equal(draft.charterQuota,'allocation:1');
});

test('历史包机不依赖当前项目及其余量，旧版订单只还原原航段及金额',t=>{
 const {M,A,C}=open(t,'2026-12-20');
 const old=M.seed().orders.find(o=>o.id==='HF20261017004');
 C.upgrade(old);
 assert.equal(old.charterFlightId,'CH1212');
 assert.equal(old.charterSupply,null);
 assert.deepEqual([old.sale,old.received,old.cost,old.people.length,old.legs.length],[9600,10000,9000,1,2]);
 assert.throws(()=>M.submit(old,'superadmin'),/过可售截止/);
 t.mock.method(A,'loadForEntry',()=>{throw Error('历史资料不应调用当日选额');});
 assert.deepEqual(C.uses.map(use=>C.demo(use).charterSupply.available),[40,20,30]);
});

test('同团多来源、个人散客、月结和包机保留跨步骤核对用的期初数据',()=>{
 const B=require('../shared/air-business-model.js'),F=require('../shared/air-funds-model.js'),M=require('../shared/air-orders-model.js');
 const b=B.seed(),s=b.settlements.find(s=>s.id==='HFJS20261017001');
 assert.deepEqual(s.lines.map(l=>l.orderId),['HF20261017S01','HF20261017S02']);
 const group=b.orders.filter(o=>o.group==='EU20261014001');
 assert.deepEqual(['sale','cost','received','paid'].map(k=>group.reduce((n,o)=>n+o[k],0)),[81000,80000,50000,40000]);
 const personal=M.seed().orders.find(o=>o.id==='HF20261017003');
 assert.deepEqual([personal.group,personal.people.length,personal.sale+personal.service,personal.cost,personal.received],['',2,3100,1380,3100]);
 const funds=F.seed();F.receivableExamples(funds);
 const accounts=funds.orders.filter(o=>o.id.startsWith('HFYSDEMO-MONTH'));
 assert.deepEqual(accounts.map(o=>o.sale-F.received(funds,o)),[5000,6000]);
});

test('新航次的同行份额于 10 日截止，公共余位单独保留到 19 日',t=>{
 const {C}=open(t,'2027-01-10');
 const o=C.demo();C.selectProject(o,'CH-DEMO-20270119');C.selectFlight(o,'CH-20270119');
 assert.deepEqual(C.quotaOptions(o).map(q=>q.available),[50,30]);
 t.mock.timers.tick(86400000);
 assert.deepEqual(C.quotaOptions(o).map(q=>q.key),['public']);
 assert.throws(()=>C.selectQuota(o,'allocation:1'),/可售截止/);
 C.selectQuota(o,'public');
 assert.equal(o.charterSupply.validUntil,'2027-01-19');
 t.mock.timers.tick(8*86400000);
 assert.equal(C.quotaOptions(o).length,1);
 t.mock.timers.tick(86400000);
 assert.deepEqual(C.quotaOptions(o),[]);
});

test('办理别的项目不保存未动的当期样例，已改份额不会在刷新时还原',t=>{
 const {A}=open(t,'2026-12-15');
 const values=new Map();
 const storage=global.sessionStorage;
 global.sessionStorage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
 t.after(()=>{if(storage)global.sessionStorage=storage;else delete global.sessionStorage;});
 const db=A.loadForEntry(),next=db.projects.find(p=>p.entrySample);
 assert.equal(A.save(db),true);
 assert.equal(A.load().projects.length,db.projects.length-1);
 next.allocations[0].qty=77;
 assert.equal(A.save(db),true);
 assert.deepEqual(A.loadForEntry().projects.filter(p=>p.id===next.id).map(p=>p.allocations[0].qty),[77]);
});
