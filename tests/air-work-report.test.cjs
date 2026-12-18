const {test}=require('node:test'),assert=require('node:assert/strict');
const W=require('../shared/air-work-model'),Q=require('../shared/air-reports-model');
function context(){
 const deps={AirSettlementLedger:require('../shared/air-settlement-ledger')};
 for(const [key,file] of Object.entries({Business:'business',Funds:'funds',Orders:'orders',Teams:'team',Inventory:'inventory',Reconciliation:'reconciliation',Charter:'charter',Close:'close',InternalCost:'internal-cost',Payables:'payables',Customers:'customers',ChangeFunds:'change-funds'}))
  deps['Air'+key]=require('../shared/air-'+file+'-model');
 return W.read(deps);
}
const query=(ctx,kind,filter={})=>Q.query(kind,Q.build(kind,ctx),filter,'superadmin');

test('十六个查询只读，明细及导出列数相符，不修改业务单',()=>{
 const c=context(),before=JSON.stringify(c);
 assert.equal(Object.keys(Q.catalog).length,16);
 for(const key of Object.keys(Q.catalog)){
  const r=query(c,key);
  assert.ok(r.rows.length||key==='transfer',key);
  for(const x of r.rows)assert.equal(x.cells.length+2,r.headers.length,key);
  assert.equal(Q.csv(r).split('\r\n').length,r.rows.length+3);
 }
 W.tasks(c);
 assert.equal(JSON.stringify(c),before);
});
test('同团两单只计原票，按团汇总应收与应付，独立资金记录不漏',()=>{
 const c=context(),group='EU20261014001';
 const overview=query(c,'overview',{group});
 assert.equal(overview.rows.length,2);
 assert.deepEqual(overview.rows[0].cells.slice(3,10),[40500,40000,500,25000,15500,20000,20000]);
 const r=query(c,'balances',{group,summary:'按团号'});
 assert.deepEqual(r.rows.map(x=>x.cells.slice(3,7)),[['应收',81000,50000,31000],['应付',80000,40000,40000]]);
 assert.equal(r.subtotals.length,2);
 assert.equal(query(c,'balances',{q:'HF20261017F03',direction:'应收'}).rows[0].cells[6],81000);
 assert.equal(query(c,'profit',{q:'HF20261017S02'}).rows[0].cells[5],1000);
});
test('同号不同客户分团，公司币种分开汇总，空结果无合计',()=>{
 const c=context();
 const r=query(c,'balances',{group:'委托-1216',summary:'按团号',direction:'应收'});
 assert.deepEqual(r.rows.map(x=>x.cells[4]),[9000,4500]);
 const one=Q.build('overview',c)[0];
 const all=Q.query('overview',[one,{...one,company:'上海凯撒旅游'},{...one,currency:'EUR'}],{},'superadmin');
 assert.equal(all.subtotals.length,3);
 const empty=query(c,'overview',{q:'不存在的票号'});
 assert.deepEqual(empty.subtotals,[]);assert.equal(Q.csv(empty).split('\r\n').length,3);
});
test('已付未提、取消定损及结后变更按有效差额列出，未知和零不同',()=>{
 const c=context(),r=query(c,'unsettled'),by=id=>r.rows.find(x=>x.id===id).cells;
 assert.match(by('HFS08-PAY')[6],/已付未提/);assert.equal(by('HFS08-PAY')[10],1200);
 assert.match(by('HFS08-CANCEL')[6],/取消定损/);
 assert.deepEqual(by('HF20261018F10').slice(4,6),[-100,-80]);
 assert.equal(by('HF20261017S05')[5],null);
 assert.ok(query(c,'changes').rows.some(x=>x.cells[5]===0&&x.cells[6]===0));
 assert.ok(query(c,'changes').rows.some(x=>x.cells[7]===3000&&x.cells[8]===2900&&x.cells[10]===2720));
});
test('出票多日期按命中日列原单一次，回团日和未提截止日各自筛选',()=>{
 const c=context(),q='HFS08-WT01';
 const x=c.lines.find(x=>x.o.id===q);
 x.o.tickets[0].issuedDate='2026-12-08';x.o.issueDate='2026-12-10';
 c.lines=W.orders(c);
 const by=(axis,day)=>query(c,'overview',{q,axis,from:day,to:day}).rows;
 assert.equal(by('出票日','2026-12-10').length,1);
 assert.equal(by('回团日','2026-12-22').length,1);
 assert.equal(by('出团日','2026-12-22').length,0);
 assert.equal(query(c,'unsettled',{q,axis:'出团日',asOf:'2026-12-15'}).rows.length,0);
 assert.equal(query(c,'unsettled',{q,axis:'出团日',asOf:'2026-12-16'}).rows.length,1);
});
test('审批中退出未提，退回回到原单，重新提交退出退回清单',()=>{
 const c=context(),{B,b}=c,id='HFJS20261017001',s=b.settlements.find(x=>x.id===id),group=s.group;
 const count=()=>{c.lines=W.orders(c);return query(c,'unsettled',{group}).rows.length;};
 assert.equal(count(),2);
 B.submitSettlement(b,s,'superadmin');assert.equal(count(),0);
 B.review(b,'settlement',id,'退回','补依据','superadmin');assert.equal(count(),2);
 assert.ok(W.tasks(c).some(x=>x.kind==='退回'&&x.url.includes(id)));
 B.submitSettlement(b,s,'superadmin');assert.equal(count(),0);
 assert.ok(!W.tasks(c).some(x=>x.kind==='退回'&&x.id===id));
});
test('内部只对最后推送及接收版本列差，接收前后分别为 81000 和 0',()=>{
 const c=context(),{B,b,K,k}=c,s=b.settlements.find(x=>x.id==='HFJS20261017001');
 const result=()=>query(c,'internal',{group:s.group}).rows[0].cells;
 B.submitSettlement(b,s,'superadmin');
 for(let i=0;i<2;i++)B.review(b,'settlement',s.id,'通过','已核对','superadmin');
 assert.equal(result()[5],null);
 B.dispatch(b,s,{group:s.group,receiver:s.receiver,currency:s.currency,amount:81000,result:'已送达',note:'已核对'},'superadmin');
 assert.deepEqual(result().slice(3,6),[81000,0,81000]);
 K.decide(k,b,s.id,K.source(b,s.id).stamp,'接收','已核对','superadmin');
 assert.deepEqual(result().slice(3,6),[81000,81000,0]);assert.notEqual(result()[9],'—');
});
test('按约定到期日算逾期，客户与供应商各按方向汇总，预付抵用只冲一次',()=>{
 const c=context(),q='HF10-AP01',asOf=c.today;
 const l=query(c,'overdue',{q,asOf,aging:'当日到期'}).rows[0];
 assert.deepEqual(l.cells.slice(3,7),[10000,3000,7000,0]);
 const summary=query(c,'overdue',{asOf,aging:'全部计划',summary:'按客户供应商'});
 for(const key of ['应付','应收']){
  const total=r=>r.subtotals.find(x=>x.key.includes(key)&&x.currency==='CNY').values[5].value;
  assert.equal(total(summary),total(query(c,'overdue',{asOf,aging:'全部计划'})));
 }
 assert.equal(query(c,'advances',{q:'PP-HF10-01'}).rows[0].cells[8],7000);
 assert.equal(query(c,'advances',{q:'P10'}).rows.find(x=>x.direction==='平台余额').cells[8],5500);
});
test('两类转团成对展示，任一团号可查，不增加银行收付，单边缺行待核',()=>{
 const c=context(),{F,f,P}=c,r=f.receipts.find(x=>x.ref==='DEMO-PARTIAL-1000'),before=query(c,'cash').subtotals;
 const d=F.transferChoices(f,r);
 const id=F.transferReceipt(f,r.id,{from:d.sources[0].key,to:d.targets[0].key,amount:100,basis:'原水单更正'},'superadmin');
 P.advance(f,'PP-HF10-01',{kind:'转团',from:'HF10-AP01',to:'HF10-AP02',amount:500});
 assert.deepEqual(query(c,'cash').subtotals,before);
 assert.equal(query(c,'transfer').rows.length,2);
 assert.deepEqual(query(c,'transfer',{q:id}).rows[0].cells.slice(8),[100,0]);
 for(const group of ['EU-HF10-01','EU-HF10-02'])assert.equal(query(c,'transfer',{group}).rows[0].cells[9],0);
 f.claims=f.claims.filter(x=>x.transfer!==id||x.kind!=='收款转出');
 assert.equal(query(c,'transfer',{q:id}).rows[0].cells[9],null);
 assert.equal(query(c,'cash',{q:'CA-PAY-10'}).rows.length,0);
});
test('包机原成交不重复算，草稿不计有效座位，退位截止、已退待定损及确认后退出',()=>{
 const c=context(),p=c.c.projects.find(p=>p.state==='执行中');
 const s=c.b.settlements.find(s=>s.id==='HFJS20261017001');
 p.deals.push({id:'D',ticketOrder:true,order:s.lines[0].orderId,amount:40500});
 assert.equal(query(c,'profit',{q:s.id}).rows[0].cells[3],40500);
 const r=c.inventory.find(x=>x.id==='AIR-202');c.today=r.cutoff;
 const task=k=>W.tasks(c).some(x=>x.id===r.id&&x.kind===k);
 assert.ok(task('退位期限'));
 const n=c.I.stats(r).available;
 r.returns.push({id:'RET',status:'待确认',qty:n,loss:null});
 assert.ok(!task('退位期限'));r.returns.at(-1).status='已确认';
 assert.ok(task('待定损'));r.returns.at(-1).loss=0;assert.ok(!task('待定损'));
 assert.equal(query(c,'seats',{q:'AIR-205'}).subtotals.length,0);
 assert.equal(query(c,'seats').rows.filter(x=>x.id==='AIR-204').length,0);
});
test('平台订单可核对账单缺行、原订单及未提结算，开票按实际开票日看分配',()=>{
 const c=context(),r=query(c,'platform',{q:'CA-ORD-CA-P1001'});
 assert.ok(r.rows.some(x=>x.cells[9]==='未提结算'));
 assert.ok(r.rows.some(x=>x.cells[9]==='缺系统行'&&x.cells[5]==null));
 const x=query(c,'allocation').rows[0];
 assert.equal(query(c,'allocation',{from:x.date,to:x.date,q:x.cells[2]}).rows[0].cells[7],x.cells[7]);
});
