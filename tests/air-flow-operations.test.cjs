'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../shared/air-orders-model'),T=require('../shared/air-team-model');
const I=require('../shared/air-inventory-model');
const S=M.teamSource;
function setup(){
 const data=M.seed();
 T.examples(data,[]);
 const group=()=>T.list(data).find(x=>x.internal&&x.sources.length===2);
 const g=group();
 for(const s of g.sources){
  T.handoff(s,'确认名单','计调已核对');
  T.handoff(s,'接收名单','票务已接收');
 }
 function select(orders=data.orders){
  const o={...M.blank(),type:'团队票'};
  S.mode(o,'按团期');S.selectGroup(o,g.no,undefined,orders);return o;
 }
 return {data,group,select};
}
test('同团分批建单，草稿保护已选范围，原单编辑和取消后可再选',()=>{
 const {data,group,select}=setup(),g=group(),stale=select();
 const o=T.draft(g,T.available(g).slice(0,2).map(x=>x.key),g.quota.id,[]);
 Object.assign(o,{id:'HF-A',state:'草稿'});data.orders.unshift(o);
 const next=select();
 assert.deepEqual(next.people.map(p=>p.name),['王强','赵敏']);
 assert.deepEqual(S.errors(next),[]);
 assert.equal(S.quota(next,data.orders).available,30);
 assert.throws(()=>T.checkSeats(stale,data.orders,[]),/HF-A/);
 assert.doesNotThrow(()=>T.checkSeats(o,data.orders,[]));
 assert.equal(group().planned,4);assert.equal(group().unassigned,2);
 const one={...M.blank(),type:'团队票'};
 S.mode(one,'按销售订单');S.selectOrder(one,o.sourceOrder,data.orders);
 assert.equal(one.people.length,0);
 assert.throws(()=>T.checkSeats(one,data.orders,[]),/已全部建单/);
 o.state='待出票';assert.equal(S.quota(next,data.orders).available,28);
 assert.equal(group().missing,4);assert.equal(group().planned,0);
 o.state='已取消';assert.equal(select().people.length,4);assert.equal(group().quota.available,30);
});
test('已建一人的去程，两个入口都只补该人回程，其余人仍可选往返',()=>{
 const {data,group,select}=setup(),o=select();
 o.id='HF-PART';o.state='草稿';o.legs=o.legs.slice(0,1);o.people=o.people.slice(0,1);
 M.syncTickets(o);data.orders.unshift(o);
 const next=select(),g=group();
 S.selectSeat(next,g.quota.id);M.syncTickets(next);
 assert.equal(next.tickets.length,7);
 assert.deepEqual(next.tickets.filter(t=>t.personId===o.people[0].id).map(t=>t.legId),['L2']);
 assert.doesNotThrow(()=>T.checkSeats(next,data.orders,[]));
 const row=T.available(g).find(r=>r.p.id===o.people[0].id);
 const back=T.draft(g,[row.key],g.quota.id,[]);
 assert.equal(back.tickets.length,1);assert.equal(back.legs[0].flight,g.quota.backFlight);
 assert.doesNotThrow(()=>T.checkSeats(back,data.orders,[]));
 back.id='HF-BACK';back.state='草稿';data.orders.unshift(back);
 assert.equal(select().people.length,3);
 const onward={...o,id:'HF-LINK',legs:[M.leg('L3','SHA','PEK',o.legs[0].date,'CA1502')]};
 assert.doesNotThrow(()=>T.checkSeats(onward,data.orders,[]));
});
test('按团新单只沿用同一来源且人员证件一致的已接收名单',()=>{
 const {data,select,group}=setup(),o=select();
 assert.equal(T.receivedRoster(o,data).accepted,1);
 o.people[0].docNo='E12345678';assert.equal(T.receivedRoster(o,data),null);
 const another=select();group().sources[1].state='待接收';
 assert.equal(T.receivedRoster(another,data),null);
});
test('只过退位截止仍可分配，往返以返程日结束，单程以出发日结束',t=>{
 const r=I.seed()[0];
 assert.equal(I.ended(r,r.returnDate),false);
 assert.equal(I.ended(r,I.addDays(r.returnDate,1)),true);
 assert.equal(I.ended({...r,back:''},I.addDays(r.date,1)),true);
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-11-15T12:00:00+08:00')});
 assert.ok(r.cutoff<M.businessDay()&&M.businessDay()<r.date);
 I.allocate(r,{kind:'部门额度',name:'日本二部',company:r.company,qty:2,product:'JP',owner:'陈红'});
 assert.equal(I.stats(r).available,18);
});
test('航期全部结束，分配及认领不能动历史数量和付款记录',t=>{
 t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-19T12:00:00+08:00')});
 const r=I.seed()[0],before=I.clone(r);
 assert.throws(()=>I.allocate(r,{kind:'部门额度',name:'日本二部',company:r.company,qty:2}),/航期已结束/);
 const g={no:'JP-R1',capacity:20,productId:'JP',company:r.company,department:'日本产品部',date:r.date,returnDate:r.returnDate,out:r.out,back:r.back};
 assert.throws(()=>I.claimSeats([r],r,'D1',g,2),/航期已结束/);
 assert.deepEqual(r,before);
});
