const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let passed=0;
function fresh(){const storage=new Map(),w={localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}};w.window=w;for(const file of ['cruise-resource-catalog','cruise-purchase-model','cruise-inventory-model','cruise-sales-supply','cruise-sales-rules'])vm.runInNewContext(fs.readFileSync('shared/'+file+'.js','utf8'),w);return {P:w.CaesarCruisePurchase,M:w.CaesarCruiseInventory,A:w.CaesarCruiseSalesSupply,R:w.CaesarCruiseSalesRules,storage:w.localStorage};}
function run(name,fn){fn(fresh());console.log('PASS '+name);passed++;}
// Rehydrate a legacy order already recorded before agent contracts were retired.
function receive(P,qty,order='KS202610240077'){
  const state=P.read();
  const contract={...P.freshContract(),id:'HT-YL-006',scope:P.scopes[2],status:'已签订',type:'散位代理',ship:'venice'};
  const o={id:'PO-ARCHIVED',contractId:contract.id,status:'草稿',
    voyage:{date:'2027-02-04',back:'2027-02-11',port:'barcelona',endPort:'rome'},
    lines:[{...contract.lines[0],quantity:qty}],salesOrder:order,history:[]};
  state.contracts.push(contract);
  state.orders.push(o);
  P.write(state);
  const submitted=P.submit('orders',o.id);
  P.decide(submitted.approvalNo,'通过');
  return submitted;
}
function accept(P,o,qty){const r=P.read().receipts.find(r=>r.sourceId===o.id&&r.status==='待入库'),a=P.receive(r.id,[{received:qty,receivedCode:'BA'}],'船方确认','分批交付');P.decide(a.approvalNo,'通过');return r;}
run('指定订单采购分两次接收，保护全部舱位且不重复占用',({P,M})=>{const o=receive(P,2);accept(P,o,1);accept(P,o,1);let s=M.read(),st=s.stocks.find(st=>st.id==='HC-VENICE-20270204|BA');assert.equal(M.count(s,st).available,0);assert.equal(M.count(s,st).booked,2);assert.equal(s.positions.filter(p=>p.order===o.salesOrder).length,2);assert.equal(M.read().positions.filter(p=>p.order===o.salesOrder).length,2);assert.throws(()=>M.reserve({stock:st.id,quantity:1,kind:'临时锁位',product:'BJ',origin:'北京',channel:'B2C'}),/超过可售/);assert.equal(P.inventory().length,0);});
run('缺少销售订单仍保留舱位待关联，不释放为公共库存',({P,M})=>{const o=receive(P,1,'');accept(P,o,1);const s=M.read(),st=s.stocks.find(st=>st.id==='HC-VENICE-20270204|BA');assert.equal(M.count(s,st).available,0);const p=s.positions.find(p=>p.stock===st.id);assert.match(p.reason,/待关联/);assert.throws(()=>M.release(p.id,'核验'),/订单占用/);});
run('按单采购与公共切舱合用一航次时，只公共舱位可再次申请',({P,M})=>{const o=receive(P,2);accept(P,o,2);let purchase=P.read();const c=purchase.contracts.find(c=>c.id==='HT-YL-006');purchase.contracts.push({...P.clone(c),id:'PUBLIC',type:'切舱',archivedAgency:false});purchase.receipts.push({id:'PUBLIC-RK',contractId:'PUBLIC',status:'已入库',voyage:o.voyage,lines:[{code:'BA',accepted:3}]});P.write(purchase);const s=M.read(),st=s.stocks.find(st=>st.id==='HC-VENICE-20270204|BA');assert.equal(st.total,5);assert.equal(M.count(s,st).available,3);assert.equal(M.count(s,st).booked,2);});
run('京沪按舱型共用同一航次余量',({A})=>{const bj=A.context({date:'2026-11-12',product:'BJ'}),sh=A.context({date:'2026-11-12',product:'SH'});assert.equal(A.allowance(bj,'BA').physical,15);assert.equal(A.allowance(sh,'BA').physical,15);assert.equal(A.allowance(bj,'BA').available,15);assert.equal(A.allowance(sh,'BA').available,15);});
run('门店、分销取统一外卖价，第三四人及税费按生效价计算',({M,A,R})=>{let c=A.context({date:'2026-11-12'}),st=c.stocks[0],original=A.rates(c,'BA');const r=M.submitPriceDetail(st.id,'B2C零售价',{...st.prices['B2C零售价'],second:20000,fourth:10000,port:1000},'核验');assert.equal(A.rates(A.context({date:'2026-11-12'}),'BA').second,original.second);M.decide(r.approvalNo,'通过');c=A.context({date:'2026-11-12'});const rates=A.rates(c,'BA');assert.equal(rates.second,20000);assert.equal(rates.fourth,10000);const q=R.quoteRoom({people:Array(4).fill({kind:'adult'})},rates,'已含');assert.equal(q.total,28800+20000+20800+10000+4*1600);assert.equal(A.rates(A.context({date:'2026-11-12',channel:'分销'}),'BA').first,28800);});
run('未批准价格的新舱型不生成可承诺售价，批准后各渠道共用',({P,M,A})=>{const o=receive(P,1);accept(P,o,1);let c=A.context({voyage:'HC-VENICE-20270204'});assert.equal(A.rates(c,'BA'),null);const st=c.stocks[0],r=M.submitPriceDetail(st.id,'B2C零售价',{...st.prices['B2C零售价'],first:12000},'定价');M.decide(r.approvalNo,'通过');assert.equal(A.rates(A.context({voyage:c.v.id}),'BA').first,12000);assert.equal(A.rates(A.context({voyage:c.v.id,channel:'分销'}),'BA').first,12000);});
run('待确认先占共享舱位，跨产品超额整单拒绝，其他舱型可继续销售',({M,A})=>{
  const bj=A.context({date:'2026-11-12',product:'BJ'}), sh=A.context({date:'2026-11-12',product:'SH'});
  const end=new Date(Date.now()+15*60000).toISOString(),rows=[{spec:'阳台 BA',cabinCount:1}];
  assert.equal(A.record(bj,rows,'KS202610240087','张建国',end,'draft').positions.length,0);
  assert.equal(A.record(bj,rows,'KS202610240088','张建国',end,'pending').positions[0].status,'订单占用');
  assert.throws(()=>A.hold(bj,rows,'KS202610240088','重复',end),/已有占用/);
  const shRows=[{spec:'阳台 BA',cabinCount:8},{spec:'BA',cabinCount:7}];
  assert.throws(()=>A.record(sh,shRows,'KS202610240089','另一人',end,'hold'),/共享舱位余量不足.*14 间/);
  assert.ok(!M.read().positions.some(row=>row.order==='KS202610240089'));
  assert.equal(A.record(sh,[{spec:'BA',cabinCount:14}], 'KS202610240089','另一人',end,'hold').locked,14);
  assert.equal(A.record(sh,[{spec:'BC',cabinCount:1}], 'KS202610240090','同航次另一舱型',end,'pending').locked,1);
  const state=M.read(),stock=state.stocks[0];
  assert.equal(M.count(state,stock).used,20);
  assert.equal(M.count(state,stock).pending,0);
  assert.equal(M.count(state,stock).available,0);
  assert.equal(M.count(state,stock).over,0);
});
run('报名和机票按产品人数控制，两产品共用相同舱型余量',({A,storage})=>{
  const identity={date:'2026-11-12'}, bj=A.context({...identity,product:'BJ'});
  A.savePassengerLimits(bj.v.id,'BJ',{registration:20,flights:18});
  A.savePassengerLimits(bj.v.id,'SH',{registration:10,flights:''});
  const live=A.context({...identity,product:'BJ'}), sh=A.context({...identity,product:'SH'});
  assert.equal(A.passengerIssues(live,18).length,0);
  assert.match(A.passengerIssues(live,19)[0],/机票人数/);
  assert.match(A.passengerIssues(sh,11)[0],/报名上限/);
  assert.equal(A.allowance(live,'BA').available,A.allowance(sh,'BA').available);
  const voyage=bj.v.id;
  const order=(product,status,people)=>({orderStatus:status,
    cruiseBookingDetails:{supply:{voyage,product}},salesSnapshot:{peopleCount:people}});
  storage.setItem('caesarOrderFinanceEvents',JSON.stringify({orders:{
    first:order('BJ','待确认',5),second:order('BJ','已退订',4),third:order('SH','占位',3)
  }}));
  assert.equal(A.passengerLimits(live).registered,5);
  assert.equal(A.passengerLimits(sh).registered,3);
  assert.match(A.passengerIssues(live,14)[0],/机票人数/);
  assert.equal(A.passengerIssues(sh,7).length,0);
});
run('错误航次和未关联产品不可保舱，不落到默认航次',({A})=>{const bad=A.context({voyage:'HC-MISSING',date:'2026-11-12'});assert.equal(bad.v,undefined);assert.equal(A.allowance(bad,'BA').available,0);const c=A.context({date:'2026-11-12',product:'GZ'});assert.match(A.allowance(c,'BA').reason,/未关联/);});
console.log(JSON.stringify({passed}));
