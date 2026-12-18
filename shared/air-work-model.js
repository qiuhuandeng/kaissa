/* 工作台与查询读取同一批业务资料，计算在副本中完成。 */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.AirWork=api;
})(globalThis,function(){
 'use strict';
 const num=x=>x!==''&&x!=null&&Number.isFinite(Number(x));
 const round=n=>Math.round(n*100)/100;
 const sum=a=>a.every(num)?round(a.reduce((s,v)=>s+Number(v),0)):null;
 const unique=a=>[...new Set(a.filter(Boolean))];
 const date=v=>{
  const part=String(v||'').split(/[ T]/)[0].replace(/^(\d{4})[\/-](\d\d?)[\/-](\d\d?)$/,(m,y,a,b)=>y+'-'+a.padStart(2,'0')+'-'+b.padStart(2,'0'));
  return /^\d{4}-\d{2}-\d{2}$/.test(part)&&Number.isFinite(Date.parse(part))&&new Date(part).toISOString().slice(0,10)===part?part:'';
 };
 const money=(n,c)=>num(n)?c+' '+Number(n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):'待核';
 const scope=(a,b)=>a.company===b.company&&a.currency===b.currency;
 function read(w=window){
  const ctx={A:w.AirClose,B:w.AirBusiness,F:w.AirFunds,R:w.AirReconciliation,C:w.AirCharter,I:w.AirInventory,M:w.AirOrders,
   S:w.AirSettlementLedger,P:w.AirPayables,K:w.AirInternalCost,T:w.AirTeams,customers:w.AirCustomers};
  for(const k of ['A','B','F','R','C','M','K'])ctx[k.toLowerCase()]=ctx[k].load({readOnly:true});
  ctx.inventory=ctx.I.load();
  const {B,F,S,P,b,f,m,c,inventory,T,A,a}=ctx;
  w.AirAftercareExamples?.(m,b,f);
  w.AirInvoiceExamples?.(m,b,f);
  S.examples(b);
  P.examples(f);
  T.syncSeats(m.orders,inventory);
  ctx.ledger=S.context(b,m,f);
  P.historical(f,b);
  f.sources=P.plans(f,inventory,c);
  A.refreshOrders(a,m.orders,b,f,B,F);
  A.refreshPurchases(a,f,F);
  F.syncInvoiceConditions(f,a);
  ctx.today=ctx.M.businessDay();
  ctx.lines=orders(ctx);
  return ctx;
 }
 function orders({B,b,m={},S,ledger}){
  const cancelled=(m.orders||[]).filter(o=>o.state==='已取消');
  const orders=new Map([...b.orders,...cancelled].map(o=>[[o.company,o.currency,o.id].join('|'),o]));
  return [...orders.values()].filter(o=>!['草稿','已作废'].includes(o.state)).map(o=>{
   const l={...B.lineFrom(b,o),...(ledger?S.payment(ledger,o):{})};
   const group=B.scopeOf(o).group||o.externalGroup||o.group||'';
   const team=m.teamRequests?.find(t=>B.scopeOf(t).key===B.scopeOf(o).key);
   const dates=B.dates(o),start=date(team?.start||dates.start),end=date(team?.end||dates.end);
   const times=unique([o.issuedDate,o.issueDate,...o.tickets.map(t=>t.issuedDate||t.issueDate||t.issuedAt),
    ...(m.transactions||[]).filter(t=>t.order===o.id&&t.row.type==='出票').map(t=>t.row.issuedDate)].map(date)).sort();
   const related=b.settlements.filter(s=>scope(o,s)&&s.lines.some(x=>x.orderId===o.id)&&s.state!=='已作废');
   const original=related.find(s=>!s.parent&&s.kind!=='调整');
   const approved=!!original?.versions?.length;
   const submitted=approved||original?.state==='已结算'||original?.state==='审核中';
   const changes=b.changes.filter(c=>c.effective&&c.orderId===o.id&&scope(o,c));
   const missing=changes.filter(c=>(c.costDelta||c.saleDelta)&&!related.some(s=>
    (s.state==='审核中'?s.lines:s.versions?.at(-1)?.lines||[]).some(y=>y.orderId===o.id&&y.changeIds?.includes(c.id))));
   const active=o.tickets.filter(t=>t.state==='已出票'&&B.currentTicket(b,o,t).state!=='已废票');
   const issued=active.length>0,paid=l.paid>0;
   const pendingLoss=o.state==='已取消'&&o.cancellation?.state!=='已确认'||o.reductions?.some(r=>r.state==='待定损');
   const reasons=[];
   if(pendingLoss)reasons.push(o.state==='已取消'?'取消待定损':'待定损');
   if(!submitted){
    if(issued)reasons.push('已出未提');
    if(paid)reasons.push('已付未提');
    if(o.state==='已取消'&&!pendingLoss)reasons.push('取消定损');
   }else if(approved&&missing.length)reasons.push('结后变更未提');
   const amount=k=>sum(missing.map(c=>c[k+'Delta']));
   const late=approved&&missing.length>0;
   const ids=unique(related.map(s=>s.id));
   const state=original?.state||'未提';
   const ar=num(l.sale)&&num(l.received)?round(l.sale-l.received):null,ap=num(l.cost)&&num(l.paid)?round(l.cost-l.paid):null;
   const marks=[state,approved&&ar>0?'已结未收':'',!approved&&l.received>0?'已收未结':'',...reasons].filter(Boolean);
   return {o,l,group,start,end,times,original,ids,approved,changes,missing,issued,paid,late,reasons,state,ar,ap,
    status:unique(marks).join(' · '),unsubmittedSale:late?amount('sale'):l.sale,unsubmittedCost:late?amount('cost'):l.cost,
    tickets:unique(o.tickets.map(t=>t.ticket)),names:unique(o.people.map(p=>p.name)),
    dates:{出团日:[start],回团日:[end],出票日:times,结算日:unique(related.map(s=>date(s.versions?.at(-1)?.at)))}};
  });
 }
 // 到期日只取订单收款约定和采购付款计划。原有演示账期仍按原单核对。
 function plans(ctx){
  const {f,F,P}=ctx,rows=[],historical={HF20261017F01:'2026-10-10',HF20261017F02:'2026-10-12'};
  for(const o of f.orders){
   if(!F.collectible(o)||o.state==='已作废')continue;
   const line=ctx.lines.find(x=>scope(x.o,o)&&x.o.id===o.id);
   const total=line?line.l.sale:F.sale(o);
   if(num(total)&&total<=0)continue;
   const plan=F.receivablePlan(f,o);
   const nodes=F.planRows(f,plan);
   for(const [i,x] of nodes.entries()){
    const pending=x.state==='计划待核'||x.state==='待核归属';
    const fallback=!x.date&&historical[o.id]&&!o.installments?.length?historical[o.id]:'';
    rows.push({id:o.id+'|'+i,order:o.id,company:o.company,currency:o.currency,partner:o.customer,group:line?.group||x.group,
     direction:'应收',date:date(x.date||fallback),amount:x.amount,paid:x.paid,balance:pending?null:x.remaining,
     basis:[x.billId,x.node,fallback?'演示应收计划':!x.date?'到期约定待补':'',pending?x.state:''].filter(Boolean).join(' · ')});
   }
  }
  for(const s of f.sources.filter(x=>!x.platform&&!x.deposit&&x.total>0)){
   const v=P?P.view(f,s):{cleared:F.sourceBalance(f,s).paid};
   rows.push({id:'AP|'+s.id,order:s.id,company:s.company,currency:s.currency,partner:s.supplier,group:s.group||'',
    direction:'应付',date:date(s.date),amount:s.total,paid:v.cleared,balance:Math.max(0,round(s.total-v.cleared)),
    basis:[s.agreement,s.node,v.applied?'含预付抵用 '+v.applied:'',v.hold].filter(Boolean).join(' · '),source:s,occupied:v.occupied});
  }
  return rows;
 }
 function seatRisk(ctx,item,asOf){
  const t=ctx.I.stats(item),active=item.status==='执行中';
  const remaining=Math.max(0,t.effective-t.occupied);
  const free=Math.min(remaining,t.available);
  const allowed=active&&item.returnPolicy!=='不可退位'&&item.cutoff&&asOf<=item.cutoff?free:0;
  const fixed=active&&item.returnPolicy!=='不可退位'&&(!item.cutoff||asOf<=item.cutoff)?0:Math.max(0,remaining-t.pendingReturn);
  const done=item.returns.filter(x=>x.status==='已确认');
  return {t,allowed,fixed,unresolved:Math.max(0,remaining-allowed-fixed),pending:done.filter(x=>!num(x.loss)).reduce((a,x)=>a+x.qty,0),
   loss:sum(done.filter(x=>num(x.loss)).map(x=>x.loss)),groups:unique(item.allocations.filter(x=>x.kind==='团期使用').map(x=>x.name))};
 }
 function internal(ctx){
  const {K,k,b}=ctx;
  return b.settlements.filter(K.eligible).map(s=>{
   try{const src=K.source(b,s.id);return {s,src,v:K.view(k,src)};}
   catch(e){return {s,src:{note:e.message},v:{state:'依据待核',delta:null}};}
  });
 }
 function tasks(ctx){
  const {m,b,f,c,r,C,T,inventory,today}=ctx,rows=[];
  function add(kind,id,who,due,detail,file,params,party='',operator=''){
   const url=new URLSearchParams({...params,fromAirWork:'1'});
   const person=operator||m.orders.find(o=>o.id===id)?.operator||b.orders.find(o=>o.id===id)?.operator||'';
   rows.push({kind,id,who,date:date(due),detail,party,person,url:file+'?'+url});
  }
  const teams=ctx.M.copy(m);
  T.examples(teams,ctx.customers.load(f));
  for(const g of T.list(teams,inventory,ctx.B.copy(b),ctx.B.copy(f),ctx.a)){
   const dates=[...g.requests.filter(T.pendingList).map(x=>x.deadline),
    ...g.claims.filter(()=>g.newRoster||!g.roster.length).map(x=>x.r.rosterDue)].map(date).filter(Boolean).sort();
   if(dates.length&&!['已取消','已退票','已废票','全程已出'].includes(g.status))add('名单截止',g.no||g.requests[0]?.id,'票务',dates[0],
    g.roster.length?'名单尚未接收完整':'尚无已接收名单','tour/air-teams.html',{team:g.key,view:'名单与出票'},g.customer,g.operator);
  }
  for(const item of inventory.filter(x=>x.status==='执行中'&&!ctx.I.linkedProject(x,c))){
   const risk=seatRisk(ctx,item,today);
   const params={kind:'air',contractNo:item.id,view:'allocation'};
   if(risk.allowed>0)add('退位期限',item.id,'采购',item.cutoff,'可退 '+risk.allowed+' 席','tour/resource-procurement-inventory.html',params,item.supplier);
   if(risk.pending)add('待定损',item.id,'采购',item.cutoff,'已退 '+risk.pending+' 席未确认损失','tour/resource-procurement-inventory.html',{...params,view:'changes'},item.supplier);
  }
  for(const p of c.projects)for(const fl of p.flights){
   const n=C.returnable(p,fl,today);
   if(n>0)add('退位期限',p.id,'采购',fl.returnBy,fl.out+' 可退 '+n+' 席','tour/air-charter-detail.html',{id:p.id},p.name,p.owner);
  }
  for(const o of m.orders.filter(x=>!['已作废','已取消','草稿'].includes(x.state))){
   const wait=o.tickets.filter(t=>t.state==='结果待查'||t.state==='已出票'&&!t.ticket);
   const failed=o.tickets.filter(t=>t.state==='失败');
   if(wait.length||failed.length)add('待核票号',o.id,'票务',o.issueBy,[wait.length?'待查 '+wait.length+' 段':'',failed.length?'失败 '+failed.length+' 段':''].filter(Boolean).join('，'),
    'tour/air-order-detail.html',{id:o.id,tab:'名单出票'},o.customer);
  }
  for(const x of ctx.lines.filter(x=>x.reasons.length)){
   const detail=[x.group,...x.reasons,x.paid?'已付 '+money(x.l.paid,x.o.currency):'收入 '+money(x.unsubmittedSale,x.o.currency),x.original?.state].filter(Boolean).join(' · ');
   add(x.reasons[0]==='取消待定损'?'待定损':x.reasons[0],x.o.id,'结算',x.start,detail,'finance/air-settlement.html',{keyword:x.o.id},x.o.customer);
  }
  for(const p of plans(ctx)){
   if(!p.date||!(p.balance>0))continue;
   const deposit=/一押|二押|定金|押金/.test(p.source?.node||'');
   if(!deposit&&p.date>=today)continue;
   const isPay=!!p.source;
   const exists=m.orders.some(o=>o.id===p.order);
   add(deposit?'押金到期':'逾期',p.order,isPay?'采购':'财务',p.date,(p.source?.node||p.basis)+' · 未清 '+money(p.balance,p.currency),
    isPay?'finance/air-funds.html':exists?'tour/air-order-detail.html':'finance/air-funds.html',
    isPay?{tab:'付款办理',keyword:p.order}:exists?{id:p.order,tab:'收付款'}:{tab:'收款申请',keyword:p.order,due:'1'},p.partner);
  }
  const back=(x,file,params,label)=>add('退回',x.id,'经办人','',label,file,params,x.customer||x.partner||x.supplier||'');
  for(const s of b.settlements)if(s.state==='退回补充'||s.delivery?.state==='已退回')back(s,'finance/air-settlement.html',{id:s.id},s.delivery?.state==='已退回'?'内部供票退回':'结算退回');
  for(const x of b.changes)if(x.state==='退回补充')back(x,'tour/air-changes.html',{id:x.id},'退改退回');
  for(const s of r.sheets)if(s.state==='退回补充')back(s,'finance/air-reconciliation.html',{id:s.id,kind:s.kind},'对账退回');
  for(const [type,list] of [['request',f.requests],['refund',f.refunds]])for(const x of list)if(x.state==='退回补充')back(x,'finance/air-funds.html',{tab:type==='request'?'付款办理':'客户退款',[type]:x.id},'收付申请退回');
  for(const x of ctx.a.invoices)if(x.state==='已退回'&&x.kind==='蓝字'||x.state==='待补正')back(x,'finance/finance-invoice.html',{business:'airclose',id:x.id},x.state==='待补正'?'成本票待补正':'开票申请退回');
  return rows.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.id.localeCompare(b.id));
 }
 return {read,orders,plans,seatRisk,internal,tasks,date,sum,unique,money};
});
