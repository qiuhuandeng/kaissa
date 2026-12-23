(function(){
 'use strict';
 const A=AirBills,F=AirFunds,C=AirCustomers,root=document.querySelector('#air-bills'),q=new URLSearchParams(location.search);
 const $=sel=>document.querySelector(sel),E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const u=encodeURIComponent;
 const money=(n,c='CNY')=>n==null?'待核':(n<0?'-':'')+(c==='CNY'?'¥':c+' ')+Math.abs(n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const line=(v,weak=false)=>'<span class="ab-line'+(weak?' ab-muted':'')+'">'+E(v)+'</span>';
 const tag=s=>'<span class="tag '+(s==='已收清'||s==='已确认'?'tag-green':s==='有争议'||s==='整单退回'?'tag-red':s==='待出账'?'tag-gray':'tag-orange')+'">'+E(s)+'</span>';
 const button=(title,act,id='',style='secondary')=>'<button type="button" class="'+(style==='link'?'ab-link':'btn btn-'+style)+'" data-bill="'+act+'" data-id="'+E(id)+'">'+E(title)+'</button>';
 const link=(title,path)=>'<a class="ab-link" href="'+E(path)+'">'+E(title)+'</a>';
 const options=(rows,value)=>rows.map(r=>{const [v,label]=Array.isArray(r)?r:[r,r];return '<option value="'+E(v)+'"'+(v===value?' selected':'')+'>'+E(label)+'</option>';}).join('');
 const pick=(name,label,choices,value)=>'<select name="'+name+'" aria-label="'+E(label)+'">'+options(choices,value)+'</select>';
 const field=(name,title,value,type='text')=>'<label class="ab-field"><span>'+title+'</span><input type="'+type+'" name="'+name+'" value="'+E(value)+'"></label>';
 const tabs=(names,active,act)=>'<div class="tab-bar">'+names.map(label=>'<button class="tab-item '+(label===active?'active':'')+'" data-bill="'+act+'" data-id="'+label+'">'+label+'</button>').join('')+'</div>';
 const head=(title,tools,back=false)=>'<header class="'+(back?'page-workbar':'list-page-head')+' ab-head"><div class="ab-title">'+(back?button('返回','back','','link'):'')+'<h1>'+E(title)+'</h1></div><div class="ab-actions">'+tools+'</div></header>';
 const blank=t=>'<div class="ab-empty">'+E(t)+'</div>';
 const section=(title,body)=>'<section class="ab-section"><h2>'+title+'</h2>'+body+'</section>';
 const notice=s=>'<div class="ab-notice">'+E(s)+'</div>';
 const dates=['全部账期','本期','历史未清'];
 let ctx,client,view,filtered=[],sheet=q.get('tab')||'账单明细',status=q.get('state')||'全部',draftVersion,opener,checking,showDisputes=false;
 const getOrder=id=>ctx.f.orders.find(o=>o.id===id);
 const orderLink=id=>ctx.data.orders.some(o=>o.id===id)?link(id,'../tour/air-order-detail.html?id='+u(id)+'&tab='+u('收付款')):E(id);
 const source=id=>link(id,'air-settlement.html?id='+u(id));
 const collection=p=>link(p.id,'air-funds.html?collection='+u(p.id)+'&record=1');
 const receipt=id=>link(id,'air-funds.html?receipt='+u(id));
 function table(cols,rows,widths,empty='暂无记录'){
  const sticky=(i)=>widths&&i===cols.length-1?' class="ab-sticky"':'';
  return '<div class="table-wrap ab-table-wrap" tabindex="0"><table class="ab-table '+(widths?'bill-list':'ab-detail-table bill-table')+'">'+
   (widths?'<colgroup>'+widths.map(w=>'<col'+(w?' width="'+w+'"':'')+'>').join('')+'</colgroup>':'')+
   '<thead><tr>'+cols.map((x,i)=>'<th'+sticky(i)+'>'+x+'</th>').join('')+'</tr></thead><tbody>'+
   rows.map(r=>'<tr>'+r.map((x,i)=>'<td'+sticky(i)+'>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(rows.length?'':blank(empty))+'</div>';
 }
 function set(k,v){if(v)q.set(k,v);else q.delete(k);}
 function save(){if(!F.save(ctx.f))throw Error('保存失败，请检查浏览器会话空间');}
 // 经办核对期间原结算或到账可能已更改。只对经办看到的范围和余额继续办理。
 function recheck(action){
  const fresh=A.load(),next=fresh.bills.find(b=>b.id===view.id);
  function scope(f,b){
   const v=A.view(f,b),version=b.versions.at(-1);
   const rows=action==='collect'?v.ready:v.pending;
   return JSON.stringify([b.allowPartial,version?.number,version?.state,
    rows.map(r=>[r.orderId,r.stamp,r.issue,r.confirmation.version,r.paid,r.remaining,r.available])]);
  }
  if(!next||scope(ctx.f,view)!==scope(fresh.f,next)){
   close();render();
   throw Error('账单版本、原结算或未收余额已有变化，已刷新明细，请核对后再办理。');
  }
  ctx=fresh;view=next;
 }
 function render(){
  ctx=A.load();
  client=C.load(ctx.f);
  const key=q.get('id');
  view=key&&ctx.bills.find(x=>x.id===key);
  if(view)detail(A.view(ctx.f,view));
  else if(key)root.innerHTML=head('客户账单','',true)+blank('未找到本期账单，请返回核对客户和账期');
  else list();
  window.history.replaceState(null,'',location.pathname+(q.size?'?'+q:''));
 }
 function list(){
  const term=q.get('keyword')||q.get('order')||'',period=q.get('period')||'',currency=q.get('currency')||'',range=q.get('range')||dates[0];
  const now=F.today().slice(0,7);
  const customer=q.get('customer')&&client.find(c=>c.id===q.get('customer'));
  const fits=o=>!q.has('customer')||customer&&C.matches(customer,o);
  const search=(...a)=>a.join(' ').toLowerCase().includes(term.trim().toLowerCase());
  const vals=ctx.bills.map(b=>A.view(ctx.f,b)).filter(v=>{
   const b=v.b;
   return fits(getOrder(v.rows[0]?.orderId)||b)&&(!currency||b.currency===currency)&&(!period||b.period===period)&&
    (range===dates[0]||range==='本期'&&b.period===now||range==='历史未清'&&b.period<now&&v.remaining>0)&&
    search(b.customer,b.contract,b.id,b.company,...v.settlements,...v.rows.flatMap(r=>[r.orderId,r.group,...r.passengers,...r.tickets]));
  }).sort((a,b)=>b.b.period.localeCompare(a.b.period)||b.rows.length-a.rows.length||a.b.id.localeCompare(b.b.id));
  filtered=vals.filter(v=>status==='全部'||v.state===status);
  const issues=ctx.gaps.filter(({o,settlement})=>fits(o)&&(!currency||o.currency===currency)&&(!period||o.billingPeriod===period)&&
   (range===dates[0]||range==='本期'&&o.billingPeriod===now||range==='历史未清'&&o.billingPeriod&&o.billingPeriod<now&&F.due(ctx.f,o)>0)&&
   search(o.id,o.customer,o.group,o.externalGroup,o.clientTerms?.contract||o.contract,o.company,settlement,...(o.tickets||[]).map(t=>t.ticket),...(o.people||[]).map(x=>x.name)));
  const filter='<div class="filter-card filter-card-compact ab-filter" id="bill-search"><input name="keyword" aria-label="搜索账单" placeholder="客户 / 合同 / 单号 / 团号 / 乘客 / 票号" value="'+E(term)+'">'+
    pick('range','账期范围',dates,range)+'<input type="month" name="period" aria-label="账期" value="'+E(period)+'">'+
    pick('currency','币种',[['','全部币种'],'CNY','USD','EUR'],currency)+button('搜索','search')+button('重置','reset')+'</div>';
  if(term&&!vals.length&&issues.length&&status==='全部'){
   status='待核对';filtered=[];set('state',status);
  }
  const groups=['全部','待出账','待确认','有争议','待请收','收款中','已收清','待核对'];
  const rows=filtered.map(v=>{
   const {b}=v,m=n=>money(n,b.currency);
   return [line(b.customer)+line([b.contract,b.contractVersion?'第 '+b.contractVersion+' 期':'',b.currency].filter(Boolean).join(' · '),true),line(b.period)+line(b.id,true),
    line(v.rows.length+' 单 / '+v.settlements.length+' 份')+line(b.versions.length?'第 '+b.versions.length+' 版':'尚未出账',true),
    line(m(v.total)),line(m(v.confirmedAmount)),line(m(v.paid))+(v.advance?line('含抵用 '+m(v.advance),true):''),
    line(m(v.remaining))+(v.remaining?line('可申请 '+m(v.collectible),true):''),
    v.disputed.length?line(m(v.disputedAmount))+line('争议 '+v.disputed.length+' 笔',true):v.open?line(m(versionAmount(b)))+line('待确认',true):'—',tag(v.state),
    button(v.state==='已收清'?'详情':'核对','open',b.id,'link')];
  });
  if(status==='待核对')for(const {o,issue,settlement} of issues)rows.push([line(o.customer)+line(o.clientTerms?.contract||o.contract||'合同待核',true),
   line(o.billingPeriod||'账期待核')+line(o.id,true),line(issue)+(settlement?source(settlement):''),money(F.sale(o),o.currency),'—',money(F.received(ctx.f,o),o.currency),
   money(F.due(ctx.f,o),o.currency),'—',tag('待核对'),ctx.data.orders.some(r=>r.id===o.id)?link('订单详情','../tour/air-order-detail.html?id='+u(o.id)):'—']);
  const tools=(customer?link(customer.name+' ×','air-bills.html'):'')+(filtered.length?button('导出清单','export-list'):'');
  const panel=filter+tabs(groups,status,'status')+table(['结算客户 / 合同','账期 / 账单号','订单 / 结算','本期应收','客户已确认','已收金额','未收 / 可申请','待确认 / 争议','账单状态','操作'],rows,[null,126,85,90,90,94,105,94,84,88],'当前条件下没有账单')+
    '<div class="ab-foot">共 '+filtered.length+' 份账单'+(issues.length?'　'+(status==='待核对'?issues.length+' 笔订单待核对':button('另有 '+issues.length+' 单待核对','status','待核对','link')):'')+'</div>';
  root.innerHTML=AirList.html(head('客户对账',tools)+'<div class="ab-surface">'+panel+'</div>');
  $('#bill-search input').onkeydown=e=>{if(e.key==='Enter')searchList();};
 }
 function searchList(){
  q.delete('order');
  for(const el of root.querySelectorAll('#bill-search [name]'))set(el.name,el.value.trim());
  render();
 }
 // 一张账单可同时有原票和二次结算。增、减分别按已结算明细合计，仅解释本期应收。
 function adjustments(v){
  const entries=v.rows.flatMap(r=>r.items.filter(i=>i.adjustment));
  const total=positive=>F.sum(entries.filter(i=>positive?i.amount>0:i.amount<0).map(i=>i.amount));
  return {added:total(true),reduced:total(false)};
 }
 function adjustmentText(v){
  const {added,reduced}=adjustments(v);
  return [added?'二次结算增加 '+money(added,v.b.currency):'',reduced?'二次结算减少 '+money(-reduced,v.b.currency):''].filter(Boolean).join('　');
 }
 const versionAmount=b=>F.sum(b.versions.at(-1).rows.map(r=>r.amount));
 function itinerary(r){
  const o=ctx.db.orders.find(o=>o.id===r.orderId)||getOrder(r.orderId);
  const legs=o?.legs||[];
  const trip=legs.map(l=>line([l.date,l.flight].filter(Boolean).join(' ')||'乘机日待核')+
    line([l.from,l.to].filter(Boolean).join(' → '),true)).join('');
  const tickets=r.tickets.filter(Boolean);
  const numbers=tickets.map(t=>line(t,true)).join('')||line('原票号待核',true);
  if(legs.length<2&&tickets.length<2)return (trip||line('行程待核'))+numbers;
  return '<details class="bill-trip"><summary>'+E((legs[0]?.date||'乘机日待核')+' · '+legs.length+' 段 / '+tickets.length+' 张票')+'</summary>'+trip+numbers+'</details>';
 }
 function changeEvidence(c){
  const original=ctx.db.changes.find(x=>x.id===c.id);
  const text=original?.type||c.type;
  const reason=original?[original.reason,original.evidence].filter(Boolean).join(' · '):'';
  return '<br>'+(original?link(text+' '+c.id,'../tour/air-changes.html?id='+u(c.id)):E(text+' '+c.id))+(reason?line(reason,true):'');
 }
 function lineDetail(v){
  const m=n=>money(n,v.b.currency);
  const partial=v.disputed.length>0&&v.disputed.length<v.rows.length;
  const toggle=partial?'<div class="bill-focus">'+line('争议 '+v.disputed.length+' 笔 · '+m(v.disputedAmount))+
   button(showDisputes?'查看全部明细':'只看争议订单','disputes','','link')+'</div>':'';
  const groups=new Map();
  for(const r of partial&&showDisputes?v.disputed:v.rows){
   const key=r.group||'';
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(r);
  }
  const row=r=>{
   const refs=r.items.map(i=>source(i.settlement)+line((i.adjustment?'二次结算':'原结算')+' · 第 '+i.version+' 版 · '+i.period,true)+
    (i.adjustment?line('本期增减 '+(i.amount>0?'+':'')+m(i.amount),true)+(i.original!==i.settlement?source(i.original):''):'')+
    i.changes.map(changeEvidence).join('')).join('<br>');
   return [orderLink(r.orderId)+line(r.passengers.join('、'),true),refs,
    itinerary(r),m(r.amount),line(m(r.paid))+(r.advance?line('预收抵用 '+m(r.advance),true):''),
    line(m(r.remaining))+(r.offset?line('跨期抵减 '+m(r.offset),true):'')+
     (r.confirmation.state==='已确认'&&r.remaining>0?line(r.available?'可申请 '+m(r.available):r.requests.some(A.active)?'已有收款申请':'待核余额',true):''),
    tag(r.confirmation.state)+(r.issue||r.confirmation.reason?line(r.issue||r.confirmation.reason,true):'')+
    (r.confirmation.version?line('第 '+r.confirmation.version+' 版',true):'')];
  };
  const details=[...groups].map(([key,items])=>'<details class="bill-group" open><summary>'+
   E((key?'委托团 '+key:'散客票')+' · '+items.length+' 单')+'<strong>'+m(F.sum(items.map(r=>r.amount)))+'</strong></summary>'+
   table(['订单 / 乘客','结算与退补依据','乘机日 / 行程 / 原票号','本期金额','已分配','未收金额','客户确认'],items.map(row),null)+'</details>').join('');
  return toggle+(v.stale?notice('原结算已变更，请重新出账后登记客户确认。'):'')+
   (details||blank('原结算已变化，请查历史版本并核对业务归属'))+
   (v.offset?notice('本期未收已扣除后续账期抵减 '+m(v.offset)+'。抵减金额不计入现金到账。'):'');
 }
 function records(v){
  const m=n=>money(n,v.b.currency);
  const refunds=ctx.f.refunds.filter(x=>v.rows.some(r=>r.orderId===x.orderId&&r.receipts.includes(x.receipt)));
  return section('收款申请',table(['收款申请','确认版本','申请金额','已认款','未收','进度'],v.requested.map(p=>[
    collection(p),E(p.billVersions.map(n=>'第 '+n+' 版').join('、')),m(F.sum(p.lines.map(l=>l.amount))),m(p.received),m(F.round(F.sum(p.lines.map(l=>l.amount))-p.received)),tag(p.state)
  ]),null,'尚未生成收款申请'))+section('到账分配',table(['原水单','订单 / 团号','认款单','分配金额','收款类型'],v.rows.flatMap(r=>r.allocations.map(a=>[
   receipt(a.receipt),orderLink(r.orderId)+line(r.group,true),E(a.id),m(a.amount),line(a.kind)+line(a.transfer,true)
  ])),null,'暂无已确认分配'))+
   (refunds.length?section('原款退款记录',table(['退款单','原水单','订单号','退款金额','退款进度'],
    refunds.map(x=>[E(x.id),receipt(x.receipt),orderLink(x.orderId),m(x.amount),tag(x.state)]),null)):'');
 }
 function versions(v){
  const b=v.b;
  return [...b.versions].reverse().map((x,i)=>{
   const versionState=!i&&v.stale?'原单已变更':x.state;
   const agreed=x.rows.filter(r=>r.decision==='已确认'),disputed=x.rows.filter(r=>r.decision==='有争议');
   const breakdown=[x.rows.length+' 笔',...[[x.rows,'出账'],[agreed,'确认'],[disputed,'争议']].filter(([rows])=>rows.length).map(([rows,title])=>title+' '+money(F.sum(rows.map(r=>r.amount)),b.currency))].join(' · ');
   return '<details class="ab-version" '+(i?'':'open')+'><summary>第 '+x.number+' 版　'+E(x.at)+'　'+tag(versionState)+button('导出本版','download',x.number,'link')+'</summary>'+line(breakdown)+
   (x.by?'<p class="bill-actions">'+E([x.by,x.date,x.proof].join('　·　'))+
    (x.attachment&&sessionStorage.getItem(x.attachment)?button('下载确认件','proof',x.number,'link'):x.filename?'（仅登记文件名）':'')+'</p>':'')+
   table(['订单号','出账金额','出账时已收','出账时未收','确认结果','争议依据'],x.rows.map(r=>[orderLink(r.orderId),...['amount','paid','remaining'].map(k=>money(r[k],b.currency)),E(r.decision||(versionState==='原单已变更'?versionState:'待确认')),E(r.reason||'—')]),null)+'</details>';}).join('')+
   (b.versions.length?'':'<div class="ab-empty">尚未出具客户账单</div>')+
   '<ul class="ab-history">'+b.history.map(h=>'<li>'+line(h.text)+line(h.at+' · '+h.by,true)+'</li>').join('')+'</ul>';
 }
 function detail(v){
  const {b}=v,m=n=>money(n,b.currency);
  const actions=[];
  const x=b.versions.at(-1),newIssue=!!x&&v.confirmed.length>0;
  if(!v.issue&&v.open){
   if(sheet!=='确认版本')actions.push(button('导出本版','download',x.number));
   actions.push(button('登记客户确认','confirm','','primary'));
  }
  if(!v.issue&&!v.open&&v.pending.length){
   actions.push(button(newIssue?'补出 '+v.pending.length+' 笔并导出':x?'重新出账并导出':'出账并导出','issue','',v.ready.length?'secondary':'primary'));
  }
  if(v.ready.length)actions.push(button('生成收款申请','prepare','',v.open?'secondary':'primary'));
  if(sheet!=='收款与分配'&&v.activeRequests.length)actions.push(button('查看 '+v.activeRequests.length+' 份收款申请','tab','收款与分配'));
  const info='<div class="bill-customer"><h2>'+E(b.customer)+'</h2>'+tag(v.state)+E(b.contract)+
   (b.contractVersion?' · 第 '+E(b.contractVersion)+' 期':'')+'<span>'+E(b.company)+'</span><span>'+E(b.currency)+'</span>'+
   '<span>'+contractRule(b)+'</span>'+
    '</div>';
  const outstanding=F.sum(v.activeRequests.map(p=>F.round(F.sum(p.lines.map(l=>l.amount))-p.received)));
  const waiting=v.open?['第 '+x.number+' 版待确认',versionAmount(b)]:v.disputed.length?['争议金额',v.disputedAmount]:
   v.pending.length&&!v.issue?[newIssue?'待补出账':'待出账',v.pendingAmount]:['争议金额',v.disputedAmount];
  const figures=[['本期应收',v.total],['客户已确认',v.confirmedAmount],waiting,['已申请未收',outstanding],['已收款',v.paid],['未收余额',v.remaining],['可申请收款',v.collectible]];
  const total='<div class="bill-figures">'+figures.map(([label,n])=>'<div>'+E(label)+'<strong>'+m(n)+'</strong></div>').join('')+'</div>';
  const scope=[adjustmentText(v)].filter(Boolean);
  if(!v.issue&&v.open)scope.push('第 '+x.number+' 版'+(newIssue?'仅补出':'待确认')+' '+x.rows.length+' 笔'+(newIssue?'，此前已确认的订单不重复出账':''));
  else if(!v.issue&&v.pending.length&&x)scope.push((newIssue?'待补出':'待重新出账')+' '+v.pending.length+' 笔，合计 '+m(v.pendingAmount));
  if(v.ready.length)scope.push('可申请 '+v.ready.length+' 笔');
  if(v.activeRequests.length)scope.push('办理中 '+v.activeRequests.length+' 份收款申请');
  const progress=scope.length?'<div class="bill-progress">'+E(scope.join('　·　'))+'</div>':'';
  root.innerHTML=head('客户账单　'+b.period+'　'+b.id,actions.join(''),true)+info+'<div class="bill-details">'+total+progress+tabs(['账单明细','确认版本','收款与分配'],sheet,'tab')+
   (sheet==='收款与分配'?records(v):sheet==='确认版本'?versions(v):lineDetail(v))+'</div>';
 }
 function drawer(title,body,submit,act){
  opener=document.activeElement;$('#ab-drawer-title').textContent=title;$('#ab-drawer-body').innerHTML=body;
  $('#ab-drawer-footer').innerHTML=button('取消','close')+button(submit,act,'','primary');
  $('#bill-error').hidden=true;
  $('#ab-drawer .modal-body').scrollTop=0;
  $('#ab-drawer').classList.add('show');$('#ab-drawer').setAttribute('aria-hidden','false');$('#ab-drawer .modal-close').focus();
 }
 function close(){
  $('#ab-drawer').classList.remove('show');$('#ab-drawer').setAttribute('aria-hidden','true');opener?.focus();
 }
 function contractRule(b){
  if(b.allowPartial)return '合同允许分行确认';
  if(b.lines.some(l=>getOrder(l.orderId)?.clientTerms?.allowPartial===false))return '合同按整单确认';
  return '分行确认未约定，按整单办理';
 }
 function billHeading(b){
  return '<div class="bill-heading">'+line(b.customer)+line(b.period+' · '+b.contract+' · '+b.currency,true)+'</div>';
 }
 function figures(items,b){
  return '<div class="bill-preview">'+items.map(([label,value])=>'<div>'+E(label)+'<strong>'+money(value,b.currency)+'</strong></div>').join('')+'</div>';
 }
 function confirmation(){
  const b=view,x=b.versions.at(-1),partial=b.allowPartial&&x.rows.length>1;
  draftVersion=x.number;checking=A.view(ctx.f,b);
  const choices=[['全部确认','全部确认'],...(partial?[['分行确认','部分有争议，仅勾选争议订单']]:[]),['整单退回','整版退回']];
  const rows=x.rows.map(l=>{
   const names=l.passengers.join('、'),tickets=l.tickets.join('、'),keys=[l.orderId,l.group,names,tickets].join(' ');
   return '<label class="bill-check-row" data-keys="'+E(keys)+'">'+
    '<input type="checkbox" name="disputed" aria-label="争议订单 '+E(l.orderId)+'" value="'+E(l.orderId)+'">'+
    '<span>'+line(l.orderId)+line(l.group||'散客票',true)+'</span><span>'+line(names)+line(tickets,true)+'</span>'+
    '<span>'+line(money(l.amount,b.currency))+line('出账时未收 '+money(l.remaining,b.currency),true)+'</span></label>';
  }).join('');
  const details='<details id="bill-lines"><summary>查看本版 '+x.rows.length+' 笔明细</summary>'+
   '<div id="bill-rows"><input type="search" id="bill-find" aria-label="筛选本版明细" placeholder="订单 / 团号 / 乘客 / 票号">'+
   '<div id="bill-options">'+rows+'<div id="bill-no-match" class="ab-empty" hidden>没有符合条件的明细</div></div></div></details>';
  const header=billHeading(b)+line('第 '+x.number+' 版 · 本次核对 '+x.rows.length+' 笔 · '+money(versionAmount(b),b.currency))+'<div id="bill-reply" aria-live="polite"></div>';
  const form='<div class="ab-grid"><label class="ab-field"><span>客户回复</span>'+pick('method','客户回复',choices,'全部确认')+'</label>'+
   field('date','确认日期',F.today(),'date')+'</div>';
  const proof=section('客户确认件','<div class="ab-grid">'+field('by','客户确认人','王经理（演示）')+
   field('proof','确认件名称或编号','客户回签-'+b.id+'-V'+x.number+'（演示）.pdf')+field('file','选择确认件','','file')+
   '</div>'+line('本次会话可下载 512 KB 以内的文件，更大的文件仅登记名称。',true));
  drawer('登记客户确认 · 第 '+x.number+' 版','<div id="bill-confirm">'+header+form+
   line(!b.allowPartial?contractRule(b)+'。':partial?'本合同允许分行确认。有异议的订单核实后再出账。':'本版仅一笔订单，按本版金额确认或退回。',true)+
   details+'<div id="bill-dispute" hidden>'+field('reason','争议原因','客户反馈票价与委托单不一致（演示）')+'</div>'+proof+'</div>','确认本版','save-confirm');
  updateConfirmation(true);
 }
 function filterLines(){
  const term=$('#bill-find').value.trim().toLowerCase();
  let visible=0;
  for(const row of document.querySelectorAll('#bill-options [data-keys]')){
   row.hidden=!row.dataset.keys.toLowerCase().includes(term);
   if(!row.hidden)visible++;
  }
  $('#bill-no-match').hidden=!!visible;
 }
 function selectedDisputes(){
  const method=$('#bill-confirm [name=method]').value;
  if(method==='整单退回')return view.versions.at(-1).rows.map(r=>r.orderId);
  if(method!=='分行确认')return [];
  // 搜索只控制显示，切到另一位乘客不能清掉前面已选的争议。
  return Array.from(document.querySelectorAll('#bill-options input:checked'),el=>el.value);
 }
 function updateConfirmation(changed){
  const method=$('#bill-confirm [name=method]').value,partial=method==='分行确认';
  const details=$('#bill-lines'),x=view.versions.at(-1);
  if(changed){
   details.classList.toggle('bill-pick',partial);
   details.open=partial;
   $('#bill-find').value='';filterLines();
   for(const el of details.querySelectorAll('[name=disputed]')){el.disabled=!partial;el.checked=false;}
  }
  const result=A.preview(checking,draftVersion,selectedDisputes());
  const count=result.disputed.length,empty=partial&&!count;
  $('#bill-reply').innerHTML=figures([['本版 '+x.rows.length+' 笔',result.total],[empty?'待选争议订单':'确认 '+result.agreed.length+' 笔',empty?null:result.confirmed],
   ['争议 '+count+' 笔',result.disputedAmount],['本版确认后可申请',empty?null:result.collectible]],view);
  $('#bill-lines summary').textContent=partial?'仅勾选争议订单，未勾选的将确认 · 已选 '+count+' / '+x.rows.length+' 笔':'查看本版 '+x.rows.length+' 笔明细';
  $('#bill-dispute').hidden=!count;
  const primary=$('#ab-drawer-footer [data-bill=save-confirm]');
  primary.textContent=empty?'请选择争议订单':result.state==='整单退回'?'保存整版退回':count?'确认 '+result.agreed.length+' 笔，退回 '+count+' 笔':'确认本版全部 '+x.rows.length+' 笔';
  primary.disabled=empty;
 }
 function prepare(){
  const v=A.view(ctx.f,view),b=v.b;
  const accounts=F.collectionAccounts().filter(a=>a.company===b.company&&a.currency===b.currency);
  const excluded=F.round(v.remaining-v.unconfirmedRemaining-v.collectible);
  const overview=figures([['本期未收',v.remaining],['未确认余额（含争议）',v.unconfirmedRemaining],['已申请或待核',excluded],['本次申请',v.collectible]],b);
  drawer('生成收款申请','<div id="bill-prepare">'+billHeading(b)+overview+
   section('合并为 1 份申请 · '+v.ready.length+' 笔明细',v.ready.map(l=>
    '<div class="bill-verify"><div>'+line(l.orderId)+line(l.group||'散客票',true)+'</div>'+line('第 '+l.confirmation.version+' 版确认',true)+
    '<span>'+line('已收 '+money(l.paid,b.currency),true)+(l.offset?line('跨期抵减 '+money(l.offset,b.currency),true):'')+'</span><strong>'+money(l.available,b.currency)+'</strong></div>').join(''))+
   '<label class="ab-field"><span>公账收款账户</span>'+pick('account','收款账户',accounts.map(a=>[a.id,a.bank+' · '+a.number]))+'</label></div>','生成收款申请','collect');
 }
 function download(file,rows){
  const csv=rows.map(r=>r.map(x=>'"'+String(x??'').replace(/^[=+@\t\r-]/,c=>typeof x==='string'?"'"+c:c).replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  a.download=file+'.csv';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 function exportVersion(x){
  const b=view;
  download(b.id+'-V'+x.number,[['收款公司','结算客户','合同','账期','账单号','版本','币种','团号','订单号','乘客','票号','业务结算','跨期增减明细','本期金额','已收','其中预收抵用','跨期抵减','未收'],
   ...x.rows.map(r=>[b.company,b.customer,b.contract,b.period,b.id,x.number,b.currency,r.group,r.orderId,r.passengers.join('、'),r.tickets.join('、'),[...new Set(r.items.map(i=>i.settlement))].join('、'),r.items.filter(i=>i.adjustment).map(i=>i.changes.map(c=>c.type).join('、')+' '+money(i.amount,b.currency)).join(' / '),r.amount,r.paid,r.advance,r.offset,r.remaining])]);
 }
 async function attachment(file){
  if(!file||file.size>512*1024)return '';
  const key=F.id('air1-confirmation-');
  try{
   const content=await new Promise((ok,fail)=>{
    const reader=new FileReader();
    reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=fail;reader.readAsDataURL(file);
   });
   sessionStorage.setItem(key,content);
   return key;
  }catch(_){return '';}
 }
 async function act(action,id){
  const val=k=>$('#ab-drawer [name="'+k+'"]')?.value;
  switch(action){
   case 'search':return searchList();
   case 'reset':for(const k of [...q.keys()])q.delete(k);status='全部';break;
   case 'status':status=id;set('state',status);break;
   case 'back':q.delete('id');q.delete('tab');break;
   case 'disputes':showDisputes=!showDisputes;break;
   case 'open':showDisputes=false;sheet='账单明细';set('id',id);break;
   case 'tab':sheet=id;set('tab',sheet);break;
   case 'close':return close();
   case 'issue':{recheck(action);showDisputes=false;const x=A.issue(ctx.f,view);save();exportVersion(x);break;}
   case 'download':return exportVersion(view.versions.find(v=>v.number===Number(id)));
   case 'export-list':return download('客户账单清单',[['账单号','收款公司','客户','合同','账期','币种','本期应收','客户已确认','已收','未收','可申请收款','争议笔数','状态','争议金额','二次结算增加','二次结算减少'],
    ...filtered.map(v=>{
     const {added,reduced}=adjustments(v);
     return [v.b.id,v.b.company,v.b.customer,v.b.contract,v.b.period,v.b.currency,v.total,v.confirmedAmount,v.paid,v.remaining,v.collectible,v.disputed.length,v.state,v.disputedAmount,added,-reduced];
    })]);
   case 'proof':{
    const v=view.versions.find(x=>x.number===Number(id)),a=document.createElement('a');
    a.href='data:application/octet-stream;base64,'+sessionStorage.getItem(v.attachment);a.download=v.filename;a.click();return;
   }
   case 'confirm':return confirmation();
   case 'prepare':return prepare();
   case 'save-confirm':{
    const rejected=selectedDisputes();
    const file=$('#bill-confirm [name=file]').files[0],version=draftVersion;
    const reply={rejected,filename:file?.name||'',by:val('by').trim()||'客户经办人（演示）',proof:val('proof').trim()||'客户回签件（演示）',
     reason:val('reason').trim()||'原单金额待核（演示）',date:val('date')};
    const form=$('#bill-confirm'),key=await attachment(file);
    if(!form.isConnected||!$('#ab-drawer.show')){if(key)sessionStorage.removeItem(key);return;}
    try{
     recheck(action);A.confirm(ctx.f,view,version,{...reply,attachment:key});save();
    }catch(error){if(key)sessionStorage.removeItem(key);throw error;}
    close();sheet='账单明细';set('tab',sheet);showDisputes=false;break;
   }
   case 'collect':recheck(action);A.collect(ctx.f,view,val('account'));save();close();sheet='收款与分配';set('tab',sheet);break;
  }
  render();
 }
 document.addEventListener('input',e=>{if(e.target.id==='bill-find')filterLines();});
 document.addEventListener('change',e=>{
  if(!e.target.closest('#bill-confirm'))return;
  if(e.target.name==='method'||e.target.name==='disputed')updateConfirmation(e.target.name==='method');
  if(e.target.name==='file'&&e.target.files[0])$('#bill-confirm [name=proof]').value=e.target.files[0].name;
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close();});
 document.addEventListener('click',async e=>{
  const el=e.target.closest('[data-bill]');if(!el)return;
  e.preventDefault();
  try{await act(el.dataset.bill,el.dataset.id);}catch(error){
   if($('#ab-drawer').classList.contains('show')){$('#bill-error').textContent=error.message;$('#bill-error').hidden=false;}
   else root.insertAdjacentHTML('afterbegin','<div class="ab-error" role="alert">'+E(error.message)+'</div>');
  }
 });
 window.addEventListener('pageshow',e=>{if(e.persisted){close();render();}});
 render();
})();
