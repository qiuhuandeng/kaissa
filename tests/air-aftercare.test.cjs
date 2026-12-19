const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../shared/air-business-model'),M=require('../shared/air-orders-model'),G=require('../shared/air-team-model');
const L=require('../shared/air-settlement-ledger'),K=require('../shared/air-internal-cost-model');
const R=require('../shared/air-reconciliation-model'),X=require('../shared/air-reconciliation-sources');
const A=require('../shared/air-bills-model'),F=require('../shared/air-funds-model');
const role='superadmin',today=M.businessDay();
function setup(){
 const db=B.seed(),o=db.orders[3],s=B.originals(db,o)[0];
 Object.assign(o.tickets[0],{issuedDate:today});
 return {db,o,s};
}
function draft({db,o},type='废票',fields={}){
 return Object.assign(B.createChange(db,o,role),{type,scope:o.tickets.map(B.pair),saleDelta:-o.sale,costDelta:-o.cost,
  reason:'旅客取消',rule:'航司确认',evidence:'AIR-012'},fields);
}
function approve(db,s,kind='change'){
 for(const note of ['票务主管核对','财务复核'])B.review(db,kind,s.id,'通过',note,role);
}
function submit(db,c){
 B.saveChange(db,c,role,true);approve(db,c);return c;
}
function execute(db,c,state='成功',query=false){
 B.recordBusiness(db,c,c.results.map(t=>({key:t.key,ref:'回执-'+state,state})),role,query);
}
function settle(db,s,send=true){
 B.submitSettlement(db,s,role);approve(db,s,'settlement');
 if(send&&s.state==='待结算推送')B.dispatch(db,s,{group:s.group,receiver:s.receiver,currency:s.currency,amount:s.versions.at(-1).totals.sale,result:'已送达'},role);
}
test('零日按真实出票日期核，不用订单交易日期补空，隔日退票',()=>{
 const x=setup(),{o,db}=x;o.tradeDate=today;const t=o.tickets[0];
 t.issuedDate='';assert.throws(()=>submit(db,draft(x)),/出票日待核/);
 t.issuedDate='2020-01-01';assert.throws(()=>submit(db,draft(x)),/跨出票日/);
 assert.equal(submit(db,draft(x,'退票')).state,'处理中');
});
test('同票往返一次冲回。未确认不减金额，查证成功后原票留存且不能再次办理',()=>{
 const x=setup(),{o,db}=x;
 o.legs.push({...o.legs[0],id:'L2'});o.tickets.push({...o.tickets[0],legId:'L2'});
 assert.throws(()=>submit(db,draft(x,'废票',{scope:[B.pair(o.tickets[0])]})),/全部航段/);
 assert.throws(()=>submit(db,draft(x,'废票',{costDelta:-1})),/全额/);
 const c=submit(db,draft(x));execute(db,c,'结果待查');
 assert.equal(B.effect(db,o).sale,o.sale);assert.equal(B.activeTickets(db,o).length,0);
 assert.throws(()=>execute(db,c),/先核对/);
 execute(db,c,'成功',true);
 assert.equal(c.results[0].attempts[1].request,c.results[0].attempts[0].request);
 for(const t of o.tickets){assert.equal(B.currentTicket(db,o,t).state,'已废票');assert.equal(t.state,'已出票');}
 const l=B.lineFrom(db,o);assert.deepEqual([l.sale,l.cost],[0,0]);
 assert.equal(L.fees(db,l)[0].type,'废票（不计金额）');
 assert.throws(()=>execute(db,c),/重复|审批/);
 assert.throws(()=>submit(db,draft(x,'退票')),/有效原票/);
});
test('一单多票仅冲回指定票，另一票保留有效金额和办理资格',()=>{
 const x=setup(),{o,db}=x;
 const t=o.tickets[0];Object.assign(t,{sale:2400,cost:2200});
 o.tickets.push({...t,personId:'P02',ticket:'9991216999992',sale:7600,cost:7200});
 o.people.push({...o.people[0],id:'P02',name:'赵阳'});
 const c=submit(db,draft(x,'废票',{scope:[B.pair(t)],saleDelta:-2400,costDelta:-2200}));execute(db,c);
 const line=B.lineFrom(db,o);assert.deepEqual([line.sale,line.cost],[7600,7200]);assert.equal(B.activeTickets(db,o)[0].personId,'P02');
});
test('航司拒绝不冲减，沿原申请转退票，已有申请不重复占票',()=>{
 const x=setup(),{db,o}=x,c=submit(db,draft(x));execute(db,c,'航司拒绝');
 assert.equal(c.state,'废票未获准');assert.equal(B.lineFrom(db,o).cost,o.cost);
 const refund=Object.assign(B.refundFromVoid(db,c,role),{saleDelta:-2000,costDelta:-1600,evidence:'退票凭据',rule:'退票政策'});
 submit(db,refund);
 assert.equal(B.refundFromVoid(db,c,role).id,refund.id);
 assert.throws(()=>submit(db,draft(x)),/在途/);
});
test('关账后整票废票保留原记录，重审只冲本次，外部客户在后续期核对原账',()=>{
 const x=setup(),{db,o,s}=x;s.closed=true;
 Object.assign(o,{contract:'HF12-MONTH',terms:'月结',billingPeriod:'2026-10'});
 const before=B.copy(s.versions);
 const c=submit(db,draft(x));execute(db,c);
 assert.equal(B.settlementImpact(db,c).label,'待二次结算');
 const n=B.createSupplement(db,s,[c.id],role);n.period='2026-11';settle(db,n);
 assert.deepEqual(s.versions,before);assert.equal(n.versions[0].adjustment.after.profit,0);
 assert.throws(()=>B.createSupplement(db,s,[c.id],role),/重复/);
 const bills=A.refresh(F.load(),db,M.seed()).bills.filter(b=>b.contract===o.contract).sort((a,b)=>a.period.localeCompare(b.period));
 assert.deepEqual(bills.map(b=>[b.period,b.lines[0].amount]),[['2026-10',10000],['2026-11',-10000]]);
 assert.equal(bills[1].lines[0].items[0].original,s.id);
});
test('确认废票后，已核日报的原票不再列当期出票或虚构贷项，原始日报仍在',()=>{
 const data=M.load(),db=B.load(),s=R.get(R.seed(),'HFDZ20261017001'),prior=X.bsp(s,data,db).system;
 assert.equal(prior.length,1);
 const t=prior[0];db.changes.push({id:'VOID12',type:'废票',company:s.company,currency:s.currency,orderId:t.orderId,tradeDate:t.date,
  results:[{state:'成功',oldTicket:t.ref}],costDelta:-t.amount,saleDelta:-1800,effective:true,customer:{},supplier:{}});
 assert.equal(X.bsp(s,data,db).system.length,0);assert.ok(data.transactions.some(i=>i.row.ticket===t.ref));
});
test('计调限已推本团原票，航服核价不换原票，审批后业务成功可在款项完成前再办',()=>{
 const db=B.seed(),s=db.settlements.find(s=>s.state==='草稿'),o=db.orders[0];
 const key=o.id+'|'+B.pair(o.tickets[0]),apply=k=>B.requestFromTour(db,s.id,k,'升舱','升舱需求');
 assert.throws(()=>apply(key),/已推送/);settle(db,s);
 assert.throws(()=>apply(db.orders[3].id+'|'+B.pair(db.orders[3].tickets[0])),/不属于本团/);
 const c=apply(key);assert.throws(()=>apply(key),/在途/);
 assert.throws(()=>submit(db,{...c,scope:[]}),/替换/);
 const verified=submit(db,{...c,rule:'核原票',evidence:'回函',saleDelta:1500,costDelta:1200});
 B.recordBusiness(db,verified,[{key:verified.scope[0],state:'成功',ref:'回执',newTicket:'9991216000999'}],role);
 assert.equal(verified.state,'处理中');assert.equal(apply(key).origin.ticket,'9991216000999');
});
test('自担补收和两次成本差额结算均不改变接收版本，累计延续历史且不重复推送',()=>{
 const db=B.seed(),s=db.settlements.find(s=>s.state==='草稿'),o=db.orders[0];settle(db,s);
 const prior=K.source(db,s.id);
 const c=submit(db,draft({db,o},'ADM',{airline:'国航',notice:'ADM12',admAmount:400,handling:'航服自行承担',admDate:today,admReason:'补收'}));
 execute(db,c);const n=B.createSupplement(db,s,[c.id],role);settle(db,n,false);
 assert.equal(n.state,'已结算');assert.throws(()=>B.dispatch(db,n,{},role));
 for(let i=0;i<2;i++){
  const extra=submit(db,draft({db,o},'ADM',{airline:'国航',notice:'ADM12-'+i,admAmount:100,handling:'航服自行承担',admDate:today,admReason:'再次补收'}));
  execute(db,extra);
  const next=B.startSecondSettlement(db,s,role);settle(db,next,false);
  assert.equal(next.state,'已结算');assert.equal(s.sentVersion,1);assert.equal(K.source(db,s.id).stamp,prior.stamp);
  assert.equal(next.versions[0].adjustment.before.cost,80400+i*100);
  assert.equal(next.versions[0].adjustment.after.cost,80500+i*100);
 }
 assert.equal(n.versions[0].adjustment.after.cost,80400);
 assert.equal(s.versions.length,1);assert.equal(s.versions[0].totals.cost,80000);
 assert.equal(B.familyTotals(db,s).totals.profit,400);
});
test('同一原票改签部分失败只补失败段，查证不能重复登记已成功段',()=>{
 const x=setup(),{o,db}=x;o.legs.push({...o.legs[0],id:'L2'});o.tickets.push({...o.tickets[0],legId:'L2'});
 const c=submit(db,draft(x,'改签',{flight:'CA931',date:'2027-02-12',from:'PEK',to:'FRA',saleDelta:100,costDelta:80}));
 const results=c.results.map((t,i)=>({key:t.key,state:i?'失败':'成功',ref:'确认回执'+i,ticketMode:'保留原票号'}));
 B.recordBusiness(db,c,results,role);assert.equal(c.effective,false);assert.equal(B.activeTickets(db,o).length,0);
 assert.throws(()=>B.recordBusiness(db,c,results,role),/重复/);
 B.recordBusiness(db,c,[{...results[1],state:'成功'}],role);
 assert.equal(c.results[1].attempts.length,2);assert.equal(B.effect(db,o).sale,10100);
});
test('团队未出票减人按旅客释放往返一席，已出票或待查均不能释放，定损后不再减一次',()=>{
 const o=M.seed().orders[0],a={id:'A12',claim:true};o.teamIntake={allocation:a.id,ids:o.people.map(p=>p.id)};o.state='待出票';
 const r=[{allocations:[a]}];G.syncSeats([o],r);assert.equal(a.occupied,2);
 const first=o.people[0].id,request={person:first,state:'待定损',basis:'团组减员'};
 const ticket=o.tickets.find(t=>t.personId===first);
 for(const state of ['已出票','结果待查']){ticket.state=state;assert.throws(()=>M.reduceBeforeIssue(o,request,role),/未出票/);}
 ticket.state='未出票';M.reduceBeforeIssue(o,request,role);G.syncSeats([o],r);assert.equal(a.occupied,1);
 M.reduceBeforeIssue(o,{state:'已确认',sale:3000,cost:2800,charge:100,loss:150,basis:'定损回函'},role);
 assert.deepEqual([o.sale,o.cost,o.people.length,o.reductions.length],[3100,2950,1,1]);
});

test('加员成功的新票可单独退票，原乘客票、名单和金额仍保留',()=>{
 const x=setup(),{db,o}=x,before=B.copy(o);
 const c=submit(db,draft(x,'加员',{flight:'CA931',date:'2027-02-12',from:'PEK',to:'FRA',newName:'周颖',newDoc:'E12312398',saleDelta:1800,costDelta:1600}));
 B.recordBusiness(db,c,[{key:c.results[0].key,state:'成功',ref:'加员回执',newTicket:'9991216000789'}],role);
 assert.equal(B.activeTickets(db,o).length,2);
 const n=submit(db,draft(x,'退票',{scope:[c.results[0].key],saleDelta:-1800,costDelta:-1600}));
 execute(db,n);assert.equal(n.originals[0].ticket,'9991216000789');
 assert.deepEqual(B.activeTickets(db,o),o.tickets);assert.equal(B.additionRecords(db,o)[0].state,'已退票');
 assert.deepEqual(o,before);assert.equal(B.effect(db,o).sale,before.sale);
});

test('按原票或换开票带出同一人段，查不到、重复票号和同号委托不默认带到另一单',()=>{
 const x=setup(),{db,o}=x;
 const source=q=>B.changeSource(db,db.orders,q);
 const old=o.tickets[0].ticket,changed='9994411000001';
 o.businessNo='WT-AFTER-07';
 assert.equal(source('wt-after-07').order.id,o.id);
 assert.equal(source('北京'),null);
 assert.throws(()=>source('9991234567777'),/没有找到/);
 const c=submit(db,draft(x,'升舱',{costDelta:500,saleDelta:600}));
 B.recordBusiness(db,c,[{key:c.scope[0],state:'成功',ticketMode:'换开新票',newTicket:changed,ref:'换开回执'}],role);
 for(const q of [old,changed,changed.slice(0,3)+'-'+changed.slice(3)]){
  const hit=source(q);assert.equal(hit.order.id,o.id);assert.deepEqual(hit.scope,c.scope);
  assert.equal(B.currentTicket(db,hit.order,o.tickets[0]).ticket,changed);
 }
 db.orders.push({...B.copy(o),id:'HF-DUPLICATE'});
 assert.throws(()=>source(old),/多笔订单/);assert.throws(()=>source(o.businessNo),/多笔订单/);
});
test('同一回执覆盖两人，只核选中范围，整单金额等回执齐后计一次',()=>{
 const x=setup(),{db,o}=x;
 for(let i=2;i<=4;i++){
  o.people.push({...o.people[0],id:'T'+i,name:'旅客'+i});
  o.tickets.push({...o.tickets[0],personId:'T'+i,ticket:'999440000000'+i});
 }
 const c=submit(db,draft(x,'退票',{saleDelta:-1200,costDelta:-950}));
 const row=(i,state,ref='CA-RF-777')=>({key:c.scope[i],state,ref});
 const record=(updates,query=false)=>B.recordBusiness(db,c,updates,role,query);
 assert.equal(B.receiptRows(c).length,4);
 record([row(0,'成功'),row(1,'成功')]);
 assert.equal(B.effect(db,o).sale,o.sale);assert.equal(c.effective,false);
 assert.deepEqual(c.results.map(r=>r.state),['成功','成功','未办理','未办理']);
 assert.equal(B.receiptRows(c).length,2);assert.equal(c.results[0].ref,c.results[1].ref);
 const before=B.copy(c);assert.throws(()=>record([row(2,'成功'),row(1,'成功')]),/成功人段/);assert.deepEqual(c,before);
 record([row(2,'失败','座位变更'),row(3,'结果待查','受理中')]);
 const request=c.results[3].request,failed=c.results[2].request;
 assert.deepEqual(B.receiptRows(c,true).map(r=>r.key),[c.scope[3]]);
 assert.deepEqual(B.receiptRows(c).map(r=>r.key),[c.scope[2]]);
 assert.throws(()=>record([row(3,'成功')]),/原请求/);
 assert.throws(()=>record([{...row(3,'成功'),request:failed}],true),/编号/);
 assert.throws(()=>record([row(3,'成功'),row(2,'成功')],true),/待查人段/);
 assert.equal(c.results[3].attempts.length,1);
 record([{...row(3,'成功'),request}],true);
 assert.equal(c.results[3].request,request);assert.equal(c.results[3].attempts[1].query,true);
 assert.equal(c.effective,false);record([row(2,'成功','重办成功')]);
 assert.equal(c.effective,true);assert.notEqual(c.results[2].request,failed);
 assert.deepEqual(c.results.map(r=>r.attempts.length),[1,1,2,2]);assert.deepEqual(B.receiptRows(c),[]);
 const effect=B.effect(db,o);assert.equal(effect.sale,o.sale-1200);assert.equal(effect.cost,o.cost-950);
 assert.equal(c.customer.amount,-1200);assert.equal(c.supplier.amount,-950);
});
test('结果不明确的换开不显示新票，查证前不能占用票号或更新有效客票',()=>{
 const x=setup(),{db,o}=x,c=submit(db,draft(x,'升舱',{saleDelta:300,costDelta:250}));
 const result={key:c.scope[0],ref:'航司请求',ticketMode:'换开新票',newTicket:'9991234000001'};
 B.recordBusiness(db,c,[{...result,state:'结果待查'}],role);
 assert.equal(c.results[0].newTicket,'');assert.equal(B.currentTicket(db,o,o.tickets[0]).ticket,o.tickets[0].ticket);
 B.recordBusiness(db,c,[{...result,state:'失败',request:c.results[0].request}],role,true);
 assert.equal(c.results[0].newTicket,'');assert.equal(B.receiptRows(c,true).length,0);
 B.recordBusiness(db,c,[{...result,state:'成功'}],role);
 assert.equal(B.currentTicket(db,o,o.tickets[0]).ticket,result.newTicket);
});
