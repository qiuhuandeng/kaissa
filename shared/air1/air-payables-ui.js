/* 付款办理的到期依据和原申请共用原资金抽屉。 */
window.AirPayableView=function(h){
 'use strict';
 const {db,bdb,q,E,ln,m,tag,btn,link,a,opts,table,facts,section,open,render,persist,find,request,newRequest,downloadCSV}=h;
 const A=window.AirPayables,F=window.AirFunds;
 const textLink=(label,url)=>'<a class="ab-link" href="'+E(url)+'">'+E(label)+'</a>';
 const prepay=(key,s)=>'../../finance/finance-prepayment-offset.html?prepayNo='+encodeURIComponent(key)+(s?'&airSource='+encodeURIComponent(s.id):'');
 const vendor=()=>a('供应商预付','../../finance/finance-prepayment-offset.html?air=1');
 function advanceLinks(v){
  return v.advances.map(x=>{
   const group=A.balance(db,x).groups.find(t=>t.s.id===v.s.id);
   const label=x.id+' · '+x.ref+(group?' · 本团可用 '+m(group.free,x.currency):'');
   return '<div class="af-prepay-ref">'+textLink(label,prepay(x.id,v.s))+'</div>';
  }).join('');
 }
 const states=['全部到期日','今日到期','已到期未清','尚未到期','有款退回'];
 const id=encodeURIComponent;
 let mode=q.get('view')==='requests'?'requests':'due',params=q.get('view')==='requests'?{}:{
  ...Object.fromEntries(['company','kind','state','due','currency','from','to'].map(k=>[k,q.get('tab')==='付款办理'?q.get(k)||'':''])),
  keyword:q.get('tab')==='付款办理'&&q.get('keyword')||q.get('settlement')||''},rows=[],sources=[];
 function init(){
  A.examples(db);A.historical(db,bdb);
  window.AirDocuments?.syncSources(window.AirDocuments.load(),db);
  F.syncInvoiceConditions(db,window.AirClose?.load());
  sources=A.plans(db);
  persist();
 }
 function select(k,label,list){
  return '<select aria-label="'+label+'" data-ap-filter="'+k+'">'+opts([['',label],...new Set(list.filter(Boolean))],params[k])+'</select>';
 }
 function query(all){
  return '<div class="filter-card ab-filter"><input data-ap-filter="keyword" id="af-search" placeholder="团号 / 订单 / 合同 / 供应商 / 回单" aria-label="付款依据" value="'+E(params.keyword)+'">'+
   select('company','全部采购公司',all.map(v=>v.s.company))+select('currency','全部币种',all.map(v=>v.s.currency))+
   select('kind','全部款项',all.map(v=>v.kind))+select('state','全部状态',all.map(v=>v.state))+select('due',states[0],states.slice(1))+
   ['from','to'].map((k,i)=>'<input type="date" data-ap-filter="'+k+'" name="'+k+'" aria-label="'+(i?'截止到期日':'起始到期日')+'" value="'+E(params[k])+'">').join('<span>至</span>')+
   btn('搜索','ap-search')+btn('重置','ap-reset')+'</div>';
 }
 function matches(v){
  const {s,requests,slips,returns}=v,f=params;
  const tokens=[s.id,s.agreement,s.account,s.group,s.charter,s.inventoryId,s.company,s.node,s.supplier,s.orderId,s.settlement,s.platform,s.receipt,s.reconciliation,s.calendar,
   ...v.advances.flatMap(a=>[a.id,a.ref]),...requests.flatMap(r=>[r.id,r.ref,r.pendingExecution?.ref]),...slips.map(e=>e.ref),...returns.map(e=>e.ref),...(s.confirmations||[]).flatMap(c=>[c.number,...c.orderIds])];
  const day=F.today(),due=s.date||'';
  return (!f.keyword||tokens.join(' ').toLowerCase().includes(f.keyword.toLowerCase()))&&
   (!f.currency||f.currency===s.currency)&&(!f.company||s.company===f.company)&&(!f.kind||v.kind===f.kind)&&(!f.state||v.state===f.state)&&
   (!f.due||[false,due===day,due&&due<=day&&v.cleared<s.total,due>day,returns.length>0][states.indexOf(f.due)])&&
   (!f.from||due>=f.from)&&(!f.to||due&&due<=f.to);
 }
 function due(){
  const all=sources.map(s=>A.view(db,s));
  const rank=v=>v.state==='结果待查'?0:v.state==='待核销'?1:v.cleared>=v.s.total?5:v.s.date===F.today()?2:v.s.date<F.today()?3:4;
  rows=all.filter(matches).sort((x,y)=>rank(x)-rank(y)||String(x.s.date).localeCompare(y.s.date));
  const body=table(['供应商 / 付款依据','节点 / 到期日','应付总额','实付净额 / 抵用','本团预付','在途','可申请','状态','操作'],rows.map(v=>{
   const {s,requests}=v,c=n=>m(n,s.currency);
   const records=v.current;
   const primary=v.available&&!v.hold?link('请款','ap-apply',s.id):'';
   const action=records?link(['结果待查','待执行','执行失败'].includes(records.state)?'办理':'查看申请','request',records.id):'';
   const hint=v.returns.length?'退回 '+c(F.sum(v.returns.map(r=>r.amount))):v.hold||s.group||s.inventoryId||s.platform||s.id;
   return '<tr data-payable="'+E(s.id)+'"><td>'+ln(s.supplier)+ln(s.agreement,true)+'</td><td>'+ln(s.node)+ln(s.date||'日期待核',true)+'</td><td>'+c(s.total)+'</td><td>'+
    ln(c(v.paid))+(v.applied?ln('抵用 '+c(v.applied),true):'')+'</td><td>'+(!v.advances.length||s.deposit?'—':v.advances.length===1?textLink(c(v.usable),prepay(v.advances[0].id,s)):link(c(v.usable),'ap-detail',s.id))+'</td><td>'+
    ln(c(v.occupied))+(v.pending?ln('含待抵 '+c(v.pending),true):'')+'</td><td>'+ln(v.hold?'待核':c(v.available))+'</td><td>'+tag(v.state)+ln(hint,true)+'</td><td class="af-sticky">'+
    '<div class="af-pay-actions">'+link('详情','ap-detail',s.id)+primary+action+'</div></td></tr>';
  }),[null,118,114,118,103,104,117,143,143]);
  return {filter:query(all),body:body.replace('table-wrap ab-table-wrap','table-wrap ab-table-wrap af-due-table'),count:rows.length};
 }
 function switcher(){
  return '<div class="af-pay-views" role="group" aria-label="付款视图">'+[['due','到期依据'],['requests','付款申请']].map(([k,t])=>
   '<button class="ab-link" data-af="ap-view" aria-pressed="'+(mode===k)+'" data-id="'+k+'">'+t+'</button>').join('')+'</div>';
 }
 function costInvoice(s){
  const X=window.AirClose;
  if(!X||s.deposit||s.platform||!s.agreement||!s.total)return '';
  const close=X.load(),src=close.sources.find(x=>x.procurement===s.id);
  const b=src&&X.invoiceBalance(close,src.id);
  return section('成本收票',facts([['收票进度',src?X.progress(close,src,b):'待收票'],['已收票',m(b?.issued||0,s.currency)],
    ['待收票',m(b?.available??s.total,s.currency)]])+textLink('核对成本票','finance-invoice.html?business=airclose&purchase='+id(s.id)));
 }
 function summary(s,showInvoice=true){
  const v=A.view(db,s),cash=x=>m(x,s.currency);
  const records=advanceLinks(v);
  return (v.applied||records?section(s.deposit?'预付原款':'预付抵用',s.deposit?records:
   facts([['已抵应付',cash(v.applied)],['本团可用预付',cash(v.usable)],['待确认抵用',cash(v.pending)]])+records):'')+(showInvoice?costInvoice(s):'')+
   (v.hold?'<p class="ab-error">'+E(v.hold)+'</p>':'');
 }
 function slips(s,r){
  const rows=F.paymentSlips(db,s).filter(e=>!r||e.request===r.id);
  if(!rows.length)return '';
  return section('付款回单与核销',table(['付款日期 / 回单及付款户','付款金额','分配依据','核销'],rows.map(e=>{
   const parts=e.parts.map(l=>ln(l.number)+ln(m(l.amount,s.currency),true)).join('');
   return '<tr><td>'+ln(e.date)+ln(e.ref,true)+ln(e.account||'历史未留付款账户',true)+(e.queryRef?ln('原查询 '+e.queryRef,true):'')+'</td><td>'+m(e.amount,s.currency)+'</td><td>'+parts+'</td><td>'+
    (e.cleared?ln('已核销')+ln(e.cleared.id,true):r?link('核销','ap-clear',String(r.executions.findIndex(x=>x.ref===e.ref))):link('查看申请','request',e.request))+'</td></tr>';
  }),[null,117,156,134],true));
 }
 function detail(s){
  const v=A.view(db,s),cash=x=>m(x,s.currency);
  const info=section('付款依据',facts([['供应商',s.supplier],['采购公司',s.company],['付款依据',s.id],['币种',s.currency],['合同 / 清算依据',s.agreement],['到期日',s.date],['节点',s.node],['团号 / 项目',s.group||s.charter||'—'],['收款账户',s.account],['付款条件',v.hold||v.state]]))+
   section('本次可申请',facts([['应付',cash(s.total)],['期初已付',cash(s.paid)],['累计实付净额',cash(v.paid)],['其中已退回',cash(F.sum(v.returns.map(r=>r.amount)))],['已抵用',cash(v.applied)],['付款在途',cash(v.cashPending)],['待确认抵用',cash(v.pending)],['可申请',v.hold?'待核':cash(v.available)]]));
  open('到期付款依据',info+summary(s)+h.paymentSource(s)+section('付款申请',table(['申请单','金额','实际已付','状态','操作'],v.requests.map(r=>
   '<tr><td>'+E(r.id)+'</td><td>'+cash(r.amount)+'</td><td>'+cash(F.executed(r))+'</td><td>'+tag(r.state)+'</td><td>'+link('详情','request',r.id)+'</td></tr>'),[null,115,115,100,78],true))+
   slips(s)+(v.returns.length?section('原付款退回',v.returns.map(x=>facts([['到账流水',x.ref],['退回到账',cash(x.amount)],['依据',x.basis]])).join('')):'')+
   (s.platform||s.deposit?'':btn('采购款票','purchase',s.id)),
   v.available&&!v.hold?btn('申请付款','ap-apply',s.id,true):'',{kind:'payable',source:s.id});
 }
 function handle(action,n){
  if(!action.startsWith('ap-'))return false;
  if(action==='ap-view')mode=n;
  if(action==='ap-search')params=Object.fromEntries([...document.querySelectorAll('[data-ap-filter]')].map(el=>[el.dataset.apFilter,el.value.trim()]));
  if(action==='ap-reset')params={};
  if(action==='ap-detail'||action==='ap-apply'){
   const s=sources.find(s=>s.id===n);
   if(!s)throw Error('付款依据已变化，请重新核对原单');
   if(action==='ap-apply'&&!db.sources.some(x=>x.id===n)){db.sources.push(s);persist();}
   if(action==='ap-detail')detail(s);else newRequest('',n);
   return true;
  }
  if(action==='ap-return-check'){
   const r=find('requests',n);
   h.confirm('已核对退回流水和原确认单，按原分配顺序从最后一笔实付开始恢复可申请额？',()=>{
    F.confirmPaymentReturn(db,r.id,'superadmin');persist();render();request(n);
   });
   return true;
  }
  if(action==='ap-clear'){
   const r=find('requests',h.context().requestId),e=r.executions[Number(n)];
   h.confirm('确认按回单 '+e.ref+' 核销 '+m(e.amount,r.currency)+'？',()=>{
    F.clearPayment(db,r.id,e.ref,'superadmin');persist();render();request(r.id);
   });
   return true;
  }
  h.syncRoute(true);render();return true;
 }
 function exportDue(){
  downloadCSV('到期付款依据.csv',['采购公司','供应商','合同','节点','团号或项目','到期日','币种','应付','实付净额','已抵用','本团可用预付','付款在途','待确认抵用','可申请','状态','付款依据','申请单','付款回单','未核销回单','待核原因'],
   rows.map(v=>[v.s.company,v.s.supplier,v.s.agreement,v.s.node,v.s.group||v.s.charter,v.s.date,v.s.currency,v.s.total,v.paid,v.applied,v.usable,v.cashPending,v.pending,v.hold?'待核':v.available,v.state,v.s.id,v.requests.map(r=>r.id).join('、'),v.slips.map(e=>e.ref).join('、'),v.slips.filter(e=>!e.cleared).map(e=>e.ref).join('、'),v.hold]));
 }
 return {init,due,switcher,advanceLinks,summary,slips,handle,exportDue,vendor,mode:()=>mode,params:()=>params};
};
