const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../shared/air-inventory-model.js'),Q=require('../shared/air-seat-requests-model.js');
const request=()=>Q.create(Q.defaults());
function approved(){
  const r=request();Q.submit([r],'受理凭据');
  const x=Q.reply(r,Q.replyDefaults(r));return {r,x};
}
function purchase(){
  const {r,x}=approved(),records=[];
  Q.decide(r,x,60,'确认保留');
  const rec=Q.transfer(r,x,records,'第一批确认件');
  M.confirm(rec,records);
  const [a,b]=['欧洲一部','欧洲二部'].map((name,i)=>M.allocate(rec,{kind:'部门额度',name,qty:i?20:40,company:M.company,product:'EU'}));
  return {rec,records,a,b,groups:Q.groupOptions(rec)};
}
test('无团号的年度与半年度需求同航司汇总，跨航司分批，不能重复报送',()=>{
  const a=request(),b=Q.create({...Q.defaults(),period:'年度'}),c=Q.create(Q.defaults('JP'));
  assert.equal(a.group,'');assert.equal(Q.submit([a,b,c],'受理单').size,2);
  assert.equal(a.submission,b.submission);assert.notEqual(a.submission,c.submission);
  const other=request();assert.throws(()=>Q.submit([a,other],'重复'));assert.equal(other.submission,undefined);
  Q.stop(other);assert.throws(()=>Q.submit([other],'已撤回'));
});
test('批位 80 留 60，未确认不可转采购，确认后只转一次，付款节点不等于实付',()=>{
  const {r,x}=approved(),records=[];
  assert.equal(Q.totals(r).pending,80);assert.equal(Q.totals(r).waiting,20);
  assert.throws(()=>Q.transfer(r,x,records,'提前确认'));
  assert.throws(()=>Q.decide(r,x,81,'超额'));assert.equal(x.keep,null);
  Q.decide(r,x,60,'销售预计');assert.throws(()=>Q.decide(r,x,50,'重复'));
  const item=Q.transfer(r,x,records,'确认件');
  assert.deepEqual([item.qty,item.status,M.purchaseAmount(item)],[60,'待确认',192000]);
  assert.deepEqual(item.payments.map(p=>[p.amount,p.paid]),[[18000,0],[30000,0],[144000,0]]);
  assert.throws(()=>Q.transfer(r,x,records,'二次转入'));assert.equal(records.length,1);
  item.qty=80;assert.throws(()=>M.confirm(item,records),/保留量/);assert.equal(item.status,'待确认');
});
test('候补按实际航班再次批位，同批超量、重复依据和错误航线不能覆盖原批',()=>{
  const {r,x}=approved(),d=Q.replyDefaults(r);
  for(const changes of [{approved:21},{basis:x.basis},{out:'CA927',back:'CA928'},{first:3001},{rosterDue:r.date}]){
    assert.throws(()=>Q.reply(r,{...d,...changes}));
  }
  assert.equal(r.replies.length,1);
  const y=Q.reply(r,{...d,out:'CA965',back:'CA966',approved:12,waiting:0});
  Q.decide(r,x,0,'放弃');Q.decide(r,y,8,'接受');const records=[];
  assert.throws(()=>Q.transfer(r,x,records,'不能转'));
  assert.equal(Q.transfer(r,y,records,'确认件').out,'CA965');
  const t=Q.totals(r);assert.deepEqual([t.state,t.approved,t.refused,t.sent],['已办结',92,8,8]);
});
test('同一航期不同批复凭不同确认件分别入库，候补终止不冲减已批量',()=>{
  const {r,x}=approved(),records=[];
  Q.decide(r,x,60,'原批');const a=Q.transfer(r,x,records,'凭据甲');
  const y=Q.reply(r,{...Q.replyDefaults(r),approved:15,waiting:5});Q.decide(r,y,10,'第二批');
  assert.throws(()=>Q.transfer(r,y,records,'凭据甲'));assert.equal(y.purchase,undefined);
  const b=Q.transfer(r,y,records,'凭据乙');M.confirm(a,records);M.confirm(b,records);
  Q.stop(r);assert.equal(Q.totals(r).state,'已办结');assert.equal(Q.totals(r).sent,70);
  assert.throws(()=>Q.reply(r,Q.replyDefaults(r)));
});
test('单团询价沿用原航期、团号和部门，不分给其他团或客户',()=>{
  const d=Q.defaults(),g=Q.schedule('单团001','EU',d.date,d.returnDate,30),r=Q.create(Q.defaults('EU',g));
  Q.submit([r],'询价记录');assert.throws(()=>Q.reply(r,{...Q.replyDefaults(r),date:M.addDays(g.date,1)}));
  const x=Q.reply(r,Q.replyDefaults(r));Q.decide(r,x,25,'接受');
  const records=[],rec=Q.transfer(r,x,records,'单团确认件');M.confirm(rec,records);
  assert.equal(rec.type,'单团位');assert.deepEqual(Q.groupOptions(rec),[g]);
  assert.throws(()=>M.allocate(rec,{name:'欧洲二部',kind:'部门额度',qty:2,company:M.company}));
  assert.throws(()=>M.allocate(rec,{name:'同行',kind:'外部分销',qty:1,company:M.company}));
  const a=M.allocate(rec,{name:g.department,kind:'部门额度',qty:25,company:M.company});
  assert.throws(()=>M.claimSeats(records,rec,a.id,{...g,no:'其他团'},25));assert.equal(M.free(rec,a.id),25);
});
test('认领只扣部门可用量，建团、认领、订单占用、出票分别核对',()=>{
  const {records,rec,a,b,groups:[g]}=purchase();
  const initial=M.stats(rec);
  M.buildGroups(records,[{record:rec.id,parent:a.id,company:M.company,qty:30}],'EU');
  assert.deepEqual(M.stats(rec),initial);
  const claim=M.claimSeats(records,rec,a.id,g,30);
  assert.deepEqual([M.free(rec),M.free(rec,a.id),M.free(rec,b.id)],[0,10,20]);
  assert.deepEqual([M.stats(rec).claimed,M.stats(rec).occupied,M.stats(rec).issued],[30,0,0]);
  claim.occupied=22;claim.issued=18;
  assert.equal(M.stats(rec).unbooked,38);assert.equal(M.free(rec,claim.id),8);
  assert.throws(()=>M.release(rec,claim.id,9));M.release(rec,claim.id,8);
  assert.deepEqual([M.free(rec),M.free(rec,a.id),M.stats(rec).claimed],[0,18,22]);
});
test('跨部门、错航期、错航段、跨公司、超名额、重复认领均不改变原数量',()=>{
  const {records,rec,a,b,groups:[g]}=purchase();
  for(const edits of [{date:'2020-01-01'},{back:'CA938'},{company:'其他'},{capacity:12},{department:'欧洲二部'},{productId:'JP'}]){
    assert.throws(()=>M.claimSeats(records,rec,a.id,{...g,...edits},20));
  }
  assert.throws(()=>M.claimSeats(records,rec,b.id,g,20));
  M.claimSeats(records,rec,a.id,g,10);assert.throws(()=>M.claimSeats(records,rec,a.id,g,10),/已认领/);
  assert.equal(M.free(rec,a.id),30);
});
test('代办校验和保存授权资料，释放后还到原部门并留原记录',()=>{
  const {records,rec,b,groups:[,g]}=purchase();
  const auth={proxy:true,authorizer:'计调',reason:'境外',attachment:'授权.png'};
  for(const key of ['authorizer','reason','attachment'])assert.throws(()=>M.claimSeats(records,rec,b.id,g,15,{...auth,[key]:''}));
  const row=M.claimSeats(records,rec,b.id,g,15,auth);
  M.release(rec,row.id,15);assert.equal(M.free(rec,b.id),20);assert.equal(M.free(rec),0);
  assert.equal(row.claim.qty,15);assert.equal(row.claim.attachment,auth.attachment);
  assert.ok(row.claim.time);assert.equal(rec.releases.at(-1).group,g.no);
});
test('待退先保留，拒绝或撤回恢复可分，损失待定、零损失分开',()=>{
  const r=M.seed()[1],dept={name:'部门',kind:'部门额度',qty:1,company:M.company};
  for(const state of ['已拒绝','已撤回']){
    const x=M.requestReturn(r,40,'退回');assert.equal(M.free(r),0);assert.equal(M.stats(r).effective,40);
    assert.throws(()=>M.allocate(r,dept));assert.throws(()=>M.requestReturn(r,1,'重复'));
    M.declineReturn(r,x.id,state,'依据');assert.throws(()=>M.confirmReturn(r,x.id,'重复',0));assert.equal(M.free(r),40);
  }
  const a=M.requestReturn(r,25,'一批'),b=M.requestReturn(r,15,'二批');
  M.confirmReturn(r,a.id,'待核损失','');assert.equal(M.free(r),0);assert.equal(M.stats(r).effective,15);
  M.confirmReturn(r,b.id,'免损',0);assert.equal(M.stats(r).effective,0);assert.equal(a.loss,null);assert.equal(b.loss,0);
});

test('确认件在手只记一次退位，损失未知、无损、有损各自保留',()=>{
  for(const [loss,expected] of [['',null],['0',0],['125.50',125.5]]){
    const r=M.seed()[1],logs=r.logs.length;
    const x=M.requestReturn(r,5,'取消余位','','',{evidence:'回执005',loss});
    assert.deepEqual([x.status,x.loss,x.evidence],['已确认',expected,'回执005']);
    assert.deepEqual([M.stats(r).available,M.stats(r).effective,M.stats(r).pendingReturn],[35,35,0]);
    assert.equal(r.logs.length,logs+1);
    assert.throws(()=>M.confirmReturn(r,x.id,'重复',0));
    if(expected===null){
      assert.throws(()=>M.confirmLoss(r,x.id,'未定',''));
      M.confirmLoss(r,x.id,'无损确认',0);
      assert.equal(x.loss,0);
    }
  }
});
test('结果不完整时不留虚假待退和变更记录，也不改库存和已付款',()=>{
  const r=M.seed()[1],before=M.clone(r);
  for(const result of [{evidence:'',loss:0},{evidence:'回执',loss:-1}]){
    assert.throws(()=>M.requestReturn(r,5,'余位','','',result));assert.deepEqual(r,before);
  }
  assert.throws(()=>M.requestChange(r,44,'增位',{evidence:''}));assert.deepEqual(r,before);
  const x=M.requestChange(r,44,'增位',{evidence:'航司加位回执'});
  assert.deepEqual([r.qty,x.status,r.paymentReview],[44,'已确认',true]);
  assert.deepEqual(r.payments,before.payments);assert.equal(r.logs.length,before.logs.length+1);
  assert.throws(()=>M.confirmChange(r,x.id,x.evidence));
});
test('已登记待退或已分配的席位不能再次扣减，供应商拒绝变更后可以重新办理',t=>{t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-10-19T12:00:00+08:00')});
  const r=M.seed()[1];M.allocate(r,{kind:'部门额度',name:'日本产品部',company:r.company,qty:30});
  const pending=M.requestReturn(r,5,'待供应商处理');
  assert.throws(()=>M.requestReturn(r,6,'超出','','',{evidence:'回执'}));
  assert.throws(()=>M.requestChange(r,34,'缩减',{evidence:'回执'}));
  const x=M.requestChange(r,39,'减位');
  assert.throws(()=>M.requestChange(r,37,'重复',{evidence:'回执'}));
  M.confirmChange(r,x.id,'航司拒绝','已拒绝');
  assert.equal(r.qty,40);assert.ok(!r.paymentReview);
  M.declineReturn(r,pending.id,'已撤回','撤回确认');
  M.requestChange(r,39,'再次调整',{evidence:'供应商确认'});
  assert.equal(M.stats(r).available,9);
});
test('旧待回复事项可以直接结束，历史需求和记录仍可查',()=>{
  const r=request();Q.submit([r],'旧受理依据');Q.stop(r);
  assert.equal(Q.totals(r).remaining,0);assert.equal(r.qty,100);
  assert.ok(r.history.some(x=>x.action==='登记报送'));assert.throws(()=>Q.stop(r));
});

