(function(){
'use strict';
const B=window.AirBusiness;if(!B)return;
const qs=new URLSearchParams(location.search);let root=document.getElementById('air-business-app');const sourcePage=!!document.getElementById('air-orders-app');const approvalPage=location.pathname.endsWith('/approvals.html');
if(approvalPage&&qs.get('business')!=='air'){const bar=document.querySelector('#approvalHeadPanel .list-page-head');if(bar){const a=document.createElement('a');a.className='btn btn-secondary';a.href='approvals.html?business=air';a.textContent='航服审批';bar.append(a);}return;}
if(approvalPage){document.querySelectorAll('#approvalHeadPanel,.approvals-list-surface').forEach(x=>x.hidden=true);root=document.createElement('main');root.id='air-business-app';root.dataset.page='review';document.querySelector('#approvalHeadPanel').after(root);}
if(!root&&!sourcePage)return;
if(root?.dataset.page==='settlement'&&qs.get('business')==='aircharter')return;
const mode=root?.dataset.page||'source';if(root)root.classList.add('ab-app');
let db=B.load(),role='superadmin';
let changeFilter='',selected=null,tab='结算总览',status='全部',keyword='',editing=null,dirty=false,dialogAction=null,sourceOrder=null,focusBefore=null;
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=(n,c='CNY')=>!B.number(n)?(mode==='settlement'?'待核':'待补'):(c==='CNY'?'¥':c+' ')+Number(n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const line=(s,weak=false)=>'<span class="ab-line'+(weak?' ab-muted':'')+'">'+E(s)+'</span>';
const btn=(text,a,id='',main=false)=>'<button type="button" class="btn '+(main?'btn-primary':'btn-secondary')+'" data-ab="'+a+'" data-id="'+E(id)+'">'+E(text)+'</button>';
const link=(text,a,id='')=>'<button type="button" class="ab-link" data-ab="'+a+'" data-id="'+E(id)+'">'+E(text)+'</button>';
const tag=s=>'<span class="tag '+(/已完成|已结算|成功|已批准/.test(s)?'tag-green':/失败|驳回|退回/.test(s)?'tag-red':/审核|审批|处理中|待/.test(s)?'tag-orange':'tag-gray')+'">'+E(s)+'</span>';
const options=(arr,value)=>arr.map(x=>{const [a,b]=Array.isArray(x)?x:[x,x];return '<option value="'+E(a)+'" '+(String(a)===String(value)?'selected':'')+'>'+E(b)+'</option>';}).join('');
const field=(name,k,value,type='text',opts=null,disabled=false)=>'<label class="ab-field"><span>'+E(name)+'</span>'+(opts?'<select name="'+k+'" '+(disabled?'disabled':'')+'>'+options(opts,value)+'</select>':'<input name="'+k+'" type="'+type+'" value="'+E(value??'')+'" '+(disabled?'readonly':'')+'>')+'</label>';
const section=(title,body)=>'<section class="ab-section"><h2>'+E(title)+'</h2>'+body+'</section>';
function orderRecord(id){
 const data=ledger?.data||window.AirOrders?.load();
 const order=data?.orders.find(x=>x.id===id)||db.orders.find(x=>x.id===id);
 const group=window.AirDemand?.group(order)||'—';
 return (data?.orders.some(x=>x.id===id)
   ?'<a class="ab-link" data-order-ref data-id="'+E(id)+'" href="'+E(orderUrl(id))+'">'+E(id)+'</a>'
   :link(id,'order-view',id))+line('内部团号 '+group,true);
}
const facts=rows=>'<dl class="ab-facts">'+rows.map(([k,v,ref])=>'<div><dt>'+E(k)+'</dt><dd>'+(ref?'<a class="ab-link" href="'+E(ref)+'">'+E(v)+'</a>':E(v??'—'))+'</dd></div>').join('')+'</dl>';
const orderUrl=id=>'../tour/air-order-detail.html?id='+encodeURIComponent(id);
const settlementUrl=id=>'../finance/air-settlement.html'+(id?'?id='+encodeURIComponent(id):'');
const changesUrl=id=>'../tour/air-changes.html'+(id?'?id='+encodeURIComponent(id):'');
function persist(){if(!B.save(db))throw Error('浏览器未允许保存，当前页面记录暂未保存');window.dispatchEvent(new CustomEvent('air-business-updated'));}
function history(o){return '<ul class="ab-history">'+(o.history||[]).map(h=>'<li>'+line(h.text)+line(h.time+' · '+h.who,true)+'</li>').join('')+'</ul>';}
function actorControl(){return '';}
function head(title,actions='',back=false){return '<header class="'+(back?'page-workbar':'list-page-head')+' ab-head"><div class="ab-title">'+(back?link('返回','back'):'')+'<h1>'+E(title)+'</h1></div><div class="ab-actions">'+actorControl()+actions+'</div></header>';}
const layer=document.createElement('div');layer.className='ab-layer';layer.innerHTML='<div id="ab-drawer" class="modal-overlay drawer-overlay" data-static="true" data-drawer-title-ready="true" aria-hidden="true"><div class="modal drawer-modal" role="dialog" aria-modal="true" aria-labelledby="ab-drawer-title"><div class="modal-header"><h2 id="ab-drawer-title" class="modal-title"></h2><button class="modal-close" data-layer-close-ready="true" data-ab="close" aria-label="关闭">×</button></div><div class="modal-body"><div id="ab-drawer-body"></div><div id="ab-drawer-error" class="ab-error" role="alert" hidden></div></div><div class="modal-footer" id="ab-drawer-footer"></div></div></div><div id="ab-confirm" class="modal-overlay" data-static="true" aria-hidden="true"><div class="modal modal-sm modal-confirm" role="dialog" aria-modal="true" aria-labelledby="ab-confirm-title"><div class="modal-header"><h2 id="ab-confirm-title">确认操作</h2></div><div class="modal-body" id="ab-confirm-text"></div><div class="modal-footer">'+btn('取消','confirm-cancel')+btn('确认','confirm-ok','',true)+'</div></div></div><div id="ab-toast" class="ab-toast" role="status" hidden></div>';document.body.append(layer);
const $=s=>layer.querySelector(s), current=()=>selected&&db.settlements.find(s=>s.id===selected);
function notify(t){$('#ab-toast').textContent=t;$('#ab-toast').hidden=false;setTimeout(()=>{$('#ab-toast').hidden=true;},3500);}
function failure(t){const e=$('#ab-drawer').classList.contains('show')?$('#ab-drawer-error'):root?.querySelector('#ab-page-error');if(e){e.textContent=t;e.hidden=false;e.scrollIntoView({block:'nearest'});}else notify(t);}
// 同一右侧抽屉承载结算、金额维护及原单反查。返回时保留原列表与筛选。
function open(title,body,foot=''){
 const d=$('#ab-drawer'),main=body.includes('data-as-main'),inSettlement=mode==='settlement'&&!!selected;
 if(!d.classList.contains('show'))focusBefore=document.activeElement;
 dirty=false;dialogAction=null;
 $('#ab-drawer-title').textContent=title;
 $('#ab-drawer-body').innerHTML=body;
 const cancel=main?btn('关闭','back'):btn(inSettlement?'返回结算':'取消','close');
 $('#ab-drawer-footer').innerHTML=cancel+foot;
 $('#ab-drawer-error').hidden=true;
 d.classList.toggle('as-sheet',inSettlement);
 d.classList.toggle('ab-change-layer',body.includes('ab-change-form')||body.includes('ab-business-form'));
 d.classList.toggle('ab-scope-layer',body.includes('ab-scope-table'));
 d.hidden=false;d.classList.remove('closing');d.classList.add('show');d.setAttribute('aria-hidden','false');
 window.caesarUI?.syncDrawerTitle(d,{title});d.querySelector('button').focus({preventScroll:true});
 if(mode==='settlement'||mode==='review'||mode==='changes'||body.includes('ab-change-form')||body.includes('ab-business-form'))d.querySelector('.modal-body').scrollTop=0;
}
function confirm(t,fn){
 dialogAction=fn;
 if(mode==='settlement'&&$('#ab-drawer').classList.contains('show')){
  const box=$('#ab-drawer-error');box.hidden=false;
  box.innerHTML='<div class="as-prompt"><span>'+E(t)+'</span>'+btn('取消','confirm-cancel')+btn('确认','confirm-ok','',true)+'</div>';
  box.scrollIntoView({block:'nearest'});return;
 }
 $('#ab-confirm-text').textContent=t;$('#ab-confirm').classList.add('show');$('#ab-confirm').setAttribute('aria-hidden','false');
}
function resolveConfirmation(yes){
 const fn=dialogAction;dialogAction=null;
 $('#ab-confirm').classList.remove('show');$('#ab-confirm').setAttribute('aria-hidden','true');
 if($('#ab-drawer-error .as-prompt'))$('#ab-drawer-error').hidden=true;
 if(yes)fn?.();
}
function close(force=false){
 if(dirty&&!force){confirm('放弃未保存的修改并返回？',()=>{dirty=false;close();});return;}
 const settlement=!force&&mode==='settlement'&&selected;
 if(settlement&&!$('[data-as-main]')){render();return;}
  if(mode==='changes')visibleChange='';
  dirty=false;$('#ab-drawer').classList.remove('show');$('#ab-drawer').setAttribute('aria-hidden','true');
 if(settlement){
  selected=null;detailFilters={};replaceView();
  const top=window.scrollY,left=root.querySelector('.as-list')?.parentElement.scrollLeft;
  const action=focusBefore?.dataset.ab,key=focusBefore?.dataset.id;
  render();
  if(left)root.querySelector('.as-list').parentElement.scrollLeft=left;
  if(action)focusBefore=root.querySelector('[data-ab="'+CSS.escape(action)+'"][data-id="'+CSS.escape(key||'')+'"]');
  window.scrollTo(0,top);
 }
 focusBefore?.focus({preventScroll:true});
}
function shell(body){root.innerHTML=window.AirList.html(body+'<div id="ab-page-error" class="ab-error" role="alert" hidden></div>');}
function visible(x){return (role==='superadmin'||x.company===B.roles[role].company);}
function filters(states){return '<div class="filter-card filter-card-compact ab-filter"><input id="ab-keyword" aria-label="单号、团号或客户" placeholder="单号 / 团号 / 客户" value="'+E(keyword)+'">'+btn('查询','search')+btn('重置','reset')+'</div><div class="tab-bar">'+states.map(s=>'<button class="tab-item '+(status===s?'active':'')+'" data-ab="status" data-id="'+s+'">'+s+'</button>').join('')+'</div>';}
function table(headers,rows,widths,cls=''){return '<div class="table-wrap ab-table-wrap" tabindex="0"><table class="ab-table '+cls+'"><colgroup>'+widths.map(w=>'<col'+(w?' width="'+w+'"':'')+'>').join('')+'</colgroup><thead><tr>'+headers.map((h,i)=>'<th'+(i===headers.length-1?' class="ab-sticky"':'')+'>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>'+(rows.length?'':'<div class="ab-empty">当前范围暂无记录</div>')+'</div>';}
const L=window.AirSettlementLedger;
const units=[['内部通行号','内部供票'],['外部委托团','外部团队'],['订单','散客订单']];
let lastDueUnit='';
if(mode==='settlement')try{lastDueUnit=sessionStorage.getItem('air-last-due-unit')||'';}catch(_){}
const unitFilter=qs.get('unit')??(qs.has('view')||qs.has('id')||qs.has('keyword')?'all':lastDueUnit);
let query={view:qs.get('view')==='records'?'records':'due',keyword:qs.get('keyword')||'',
 unit:unitFilter==='all'?'':units.some(([v])=>v===unitFilter)?unitFilter:undefined},ledger,results=[];
function readLedger(){
 if(!L||!['settlement','review'].includes(mode))return;
 if(mode==='settlement')L.examples(db);
 ledger=L.context(db);
}
function replaceView(){
 if(mode!=='settlement')return;
 const u=new URL(location.href);
 for(const k of ['teamOrder','order','id','view','keyword','unit','kind','result','find','state','currency','line','revise'])u.searchParams.delete(k);
 if(selected)u.searchParams.set('id',selected);
 if(query.view==='records')u.searchParams.set('view','records');
 if(query.keyword)u.searchParams.set('keyword',query.keyword);
 if(query.unit!==undefined)u.searchParams.set('unit',query.unit||'all');
 try{window.history.replaceState(null,'',u);}catch(_){}
}
function scopeName(k){return k.unit==='订单'?'散客订单':k.unit||'结算范围';}
function scopeRef(k){return k.ref||(k.internal?'通行号待核':'委托团号待核');}
let batchChoices=[],batchPreview=[];
const checkedScopes=new Set();
function batchChecks(){
 const all=root.querySelector('#as-check-all');
 if(!all)return;
 const boxes=[...root.querySelectorAll('[data-as-check]')];
 for(const box of boxes)box.checked=checkedScopes.has(batchChoices[box.dataset.asCheck].key);
 const n=boxes.filter(box=>box.checked).length;
 all.disabled=!boxes.length;all.indeterminate=n>0&&n<boxes.length;all.checked=n>0&&n===boxes.length;
 const button=root.querySelector('[data-ab=batch-preview]');
 button.disabled=!n;button.textContent=n?'批量提交（'+n+'）':'批量提交';
}
function bindBatch(){
 const all=root.querySelector('#as-check-all');
 all.onchange=()=>{
  checkedScopes.clear();
  if(all.checked)for(const item of batchChoices)if(item)checkedScopes.add(item.key);
  batchChecks();
 };
 for(const box of root.querySelectorAll('[data-as-check]'))box.onchange=()=>{
  const key=batchChoices[box.dataset.asCheck].key;
  if(box.checked)checkedScopes.add(key);else checkedScopes.delete(key);
  batchChecks();
 };
 batchChecks();
}
function batchGap(item){
 if(!item?.issues.length)return '';
 const issue=item.issues.join(' ');
 if(issue.includes('未生效退改'))return '退改处理中';
 if(issue.includes('出票结果未齐'))return '出票结果未齐';
 if(issue.includes('无效票号'))return '票号待核';
 if(issue.includes('遗漏订单'))return '同团订单未齐';
 if(issue.includes('暂估'))return '暂估单独核对';
 return '待核对';
}
function ledgerTabs(view,counts,total){
 const tabButton=(action,key,title,active,n)=>'<button type="button" data-ab="'+action+'" data-id="'+key+'" aria-pressed="'+active+'" class="tab-item'+(active?' active':'')+'">'+
  title+(n===undefined?'':'<span class="tab-count">'+n+'</span>')+'</button>';
 const tabs='<div class="tab-bar" aria-label="业务结算">'+
  tabButton('ledger-view','due','应结业务',view==='due')+
  tabButton('ledger-view','records','结算记录',view==='records')+'</div>';
 if(view!=='due')return tabs;
 return tabs+'<div class="as-scopes" role="group" aria-label="应结范围">'+
  tabButton('ledger-unit','','全部应结',!query.unit,total)+
  units.map(([key,label])=>tabButton('ledger-unit',key,label,query.unit===key,counts.get(key))).join('')+'</div>';
}
function listSettlements(){
 readLedger();
 const records=query.view==='records',states=['未提','草稿','审核中','退回补充','待结算推送','推送待查','已结后新增','已结算','已作废'];
 const select=(key,label,items)=>'<select aria-label="'+label+'" name="'+key+'">'+options([['',label],...items],query[key]||'')+'</select>';
 const filters=`<div class="filter-card filter-card-compact ab-filter" id="as-search">
  <input id="ab-keyword" name="keyword" aria-label="订单、结算、团号或客户" placeholder="订单 / 票号 / 结算单 / 团号 / 通行号 / 客户" value="${E(query.keyword)}">
  ${select('state','全部状态',states.filter(k=>records?!['未提','已结后新增'].includes(k):k!=='已作废').map(k=>k==='已结后新增'?[k,'待二次结算']:k))}
  ${records?select('unit','全部范围',units):''}
  ${select('reason','业务及缺口',[...(records?[]:['可批量提交','待核对']),'已出票','部分出票','待出票','已退票','部分退票','已废票','部分废票','有付款记录','未付','部分已付','已付清','待收回','取消定损','待结调整','退票调减','航司补收','补收','费用调减','履约退回','原单差额','成本待核','日报待核','缺采购依据','缺销售金额','缺通行号','缺委托团号','待定损'])}
  <select name="dateType" aria-label="日期口径">${options([['start','出发日期'],['end','回团日期'],['trade','交易日期']],query.dateType||'start')}</select>
  <input type="date" name="from" aria-label="开始日期" value="${E(query.from)}"><input type="date" name="to" aria-label="结束日期" value="${E(query.to)}">
  ${btn('搜索','ledger-search')+btn('重置','ledger-reset')}</div>`;
 const readiness=!records&&['可批量提交','待核对'].includes(query.reason);
 // 先按完整委托归集，再筛选。关键词命中团内一单时仍显示整团。
 const candidates=L.rows(ledger,{...query,unit:records?query.unit:'',reason:readiness?'':query.reason});
 const matching=candidates.map(row=>({row,item:records?null:L.batchItem(ledger,row,role)}))
  .filter(({item})=>!readiness||item&&Boolean(item.issues.length)===(query.reason==='待核对'));
 const counts=new Map(units.map(([unit])=>[unit,0]));
 for(const {row} of matching)counts.set(row.scope.unit,(counts.get(row.scope.unit)||0)+1);
 if(!records&&query.unit===undefined)query.unit='';
 const shown=matching.filter(({row})=>!query.unit||row.scope.unit===query.unit);
 results=shown.map(({row})=>row);
 batchChoices=records?[]:shown.map(({item})=>item);
 const visibleKeys=new Set(batchChoices.filter(Boolean).map(item=>item.key));
 for(const key of checkedScopes)if(!visibleKeys.has(key))checkedScopes.delete(key);
 const tabs=ledgerTabs(records?'records':'due',counts,matching.length);
 const title=({'内部通行号':'内部通行号 / 订单','外部委托团':'委托团号 / 订单','订单':'订单号 / 人数'})[query.unit]||'结算范围 / 订单';
 const columns=records?['结算单 / 归属','结算客户 / 期间','单据类型','应收 / 实收','应付 / 实付','预计 / 确认毛利','结算状态','操作']:['<input id="as-check-all" type="checkbox" aria-label="全选当前页可核对的业务">',title,query.unit==='订单'?'结算客户 / 票种':'结算客户 / 产品',query.unit==='订单'?'乘机日期':'出发 / 回团','核对结果','收入 / 已收','成本 / 已付','毛利','结算状态','操作'];
 const rows=results.map((row,index)=>{
  const {s,t,scope,ids,currency}=row,ordered=scope.unit==='订单',m=x=>B.number(x)?money(x,currency):'待核';
  const key=scopeRef(scope),status=row.state==='已结后新增'?'待二次结算':row.state==='已结算'&&s?.delivery?.state==='已退回'?'履约退回':row.state;
  const count=ordered?(row.orders[0].people?.length||0)+' 人':ids.length+' 笔订单';
  const extra=(query.unit?'':scopeName(scope)+' · ')+count+(s?.parent?' · 二次结算':'');
  const hint=row.terms&&row.terms!=='内部往来'?row.terms+' · ':'';
  const item=batchChoices[index],ready=item&&!item.issues.length;
  const gaps=ready?[]:row.reason.filter(x=>x!==row.paymentState&&/^(缺|待|未纳入|日报|成本|履约|新增|原单差额)/.test(x));
  const other=row.reason.filter(x=>!gaps.includes(x)&&x!==row.paymentState);
  if(item?.issues.length&&!gaps.length)gaps.push(batchGap(item));
  row.displayReasons=[...(ready?['可提交']:[]),...gaps,...other];
  const check=item?'<input type="checkbox" data-as-check="'+index+'" aria-label="'+E('选择 '+row.customer+' '+key)+'">':'';
  const business=records?[line(s.id)+line(s.group||ids[0],true),line(row.customer)+line(s.period+' · '+currency,true),line(s.parent?'二次结算':s.kind)+line(scopeName(scope),true)]:
   [check,line(key)+line(extra,true)+(s?line(s.id,true):''),line(row.customer)+line(hint+(row.product||row.orders[0].type||scopeName(scope)),true),
    query.dateType==='trade'?line(row.trade.join('、')||'待核'):line(row.start||'待核')+(row.end&&row.end!==row.start?line(row.end,true):''),
    (gaps.length?'<span class="as-gap">'+E(gaps.join(' · '))+'</span>':item?'可提交':'')+line(other.join(' · '),!!(item||gaps.length))];
  const amount=[line(m(t.sale))+line('已收 '+m(t.received),true),line(m(t.cost))+line('已付 '+m(t.paid),true)];
  if(!records&&!s?.parent){
   if(B.number(t.sale)&&t.received>t.sale)amount[0]+=line('待退客户 '+m(B.round(t.received-t.sale)),true);
   amount[1]+=line(row.paymentState==='待收回'?row.paymentState+' '+m(B.round(t.paid-t.cost)):row.paymentState,true);
  }
  if(records)amount.push(line(m(t.profit))+line('确认 '+m(t.confirmedProfit),true));
  else amount.push(line(m(t.profit))+(B.number(t.profit)&&t.confirmedProfit===null?line('预计',true):''));
  const action=s?link(['草稿','退回补充'].includes(s.state)?'结算':'详情','settlement',s.id):link('结算','ledger-start',String(index));
  return '<tr>'+[...business,...amount,tag(status)].map(v=>'<td>'+v+'</td>').join('')+'<td class="ab-sticky">'+action+'</td></tr>';
 });
 if(!records&&query.dateType==='trade')columns[3]='交易日期';
 const widths=records?[null,150,98,124,124,124,106,76]:[36,null,132,100,116,107,107,88,104,88];
 const actions=(records?'':btn('批量提交','batch-preview','',true))+btn('导出','export')+
  (window.caesarAirCharterEnabled?'<a class="btn btn-secondary" href="air-settlement.html?business=aircharter">包机结算</a>':'');
 shell(head('业务结算',actions)+'<div class="ab-surface">'+filters+tabs+table(columns,rows,widths,records?'as-list':'as-list as-due')+'<div class="ab-foot">共 '+rows.length+(records?' 张结算单':' 项应结业务')+'</div></div>');
 if(!records)bindBatch();
 root.querySelector('#ab-keyword').onkeydown=e=>{if(e.key==='Enter')root.querySelector('[data-ab="ledger-search"]').click();};
}
// 批量确认只送审预览中通过核对的范围。异常在原结算抽屉处理。
function batchReasons(row,issues){
 const ids=row.ids.slice().sort((a,b)=>b.length-a.length),reasons=new Map();
 for(const issue of issues){
  const id=ids.find(k=>issue.startsWith(k))||'';
  const text=issue.slice(id.length).trim();
  if(!reasons.has(id))reasons.set(id,[]);
  reasons.get(id).push(text);
 }
 return [...reasons].map(([id,list])=>{
  const items=list.filter(x=>x!=='采购成本未确认'||!list.includes('缺结算依据，请核采购凭据'));
  const label=items.map(x=>x==='销售或成本未齐'?(row.reason.includes('缺销售金额')?'缺销售金额':'缺成本金额'):x);
  return line((id&&row.scope.unit!=='订单'?id+'　':'')+label.join('，'));
 }).join('');
}
function batchTable(items,kind){
 const blocked=kind==='blocked',result=kind==='submitted';
 const rows=items.map(item=>{
  const {row,id,issues,period}=item,{scope,customer,ids,currency,t}=row;
  const label=line(customer)+line(scopeName(scope)+' · '+scopeRef(scope),true);
  const m=n=>E(money(n,currency));
  const source=scope.unit==='订单'?label:'<details><summary>'+label+'<span class="as-fold">'+ids.length+' 笔订单</span></summary>'+
   item.lines.map(l=>'<div class="as-part">'+line(l.orderId)+line('收入 '+money(l.sale,currency)+' / 成本 '+money(l.cost,currency),true)+'</div>').join('')+'</details>';
  const cells=blocked?'<td class="as-gap">'+batchReasons(row,issues)+'</td><td>'+
   link(item.changed?'查看业务':'办理结算','batch-check',String(batchPreview.indexOf(item)))+'</td>':
   '<td>'+E(period)+'</td><td>'+m(t.sale)+'</td><td>'+m(t.cost)+'</td><td>'+m(t.profit)+'</td><td>'+
   (result?link('查看结算','resume',id):line(scope.internal?'内部供票':row.terms||'外部供票')+line(row.s?'沿用草稿':'新建结算',true))+'</td>';
  const gaps=t.differences?.length?'<div class="as-gap">原单差额 '+t.differences.length+' 笔'+
   t.differences.map(l=>line(l.orderId+'　'+originalAmounts(l,currency))).join('')+'</div>':'';
  return '<tr><td>'+source+gaps+(result?line(id,true):'')+'</td>'+cells+'</tr>';
 });
 const headers=blocked?['结算客户 / 范围','待核对原因','操作']:['结算客户 / 范围','期间','收入','成本','毛利',result?'操作':'结算方式'];
 return '<div class="as-batch-wrap"><table class="as-batch-table '+(blocked?'as-blocked':'')+'"><thead><tr>'+
  headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
}
function showBatch(done,ready,blocked){
 const n=ready.length,orders=ready.reduce((sum,x)=>sum+x.row.ids.length,0);
 const label=done?'已提交':'本次送审';
 const summary='<div class="as-batch-summary"><span>已选 <b>'+(n+blocked.length)+'</b> 个结算范围</span>'+
  '<span>'+label+' <b>'+n+'</b> 张</span><span>待核对 <b>'+blocked.length+'</b> 个</span></div>';
 const totals=L.batchTotals(ready).map(x=>'<div class="as-batch-totals">'+
  facts([['币种 / 结算单',x.currency+' · '+x.count+' 张'],['收入',money(x.sale,x.currency)],['成本',money(x.cost,x.currency)],['毛利',money(x.profit,x.currency)]])+'</div>').join('');
 const amount=n?'<p class="as-batch-note">'+orders+' 笔订单'+(done?'已按范围分别送审，进度可在「结算记录」查看。':'将按范围生成或沿用 '+n+' 张结算单，分别送审。')+'</p>':'';
 const tabs=n&&blocked.length?'<div class="as-batch-tabs">'+
  '<button type="button" data-as-panel="ready" aria-pressed="true">'+label+'（'+n+'）</button>'+
  '<button type="button" data-as-panel="blocked" aria-pressed="false">留待核对（'+blocked.length+'）</button></div>':'';
 const attention=blocked.length?'<div data-as-view="blocked" '+(n?'hidden':'')+'><p class="as-batch-note">以下业务未计入本次提交金额，可逐笔核对。</p>'+batchTable(blocked,'blocked')+'</div>':'';
 const details=n?'<div data-as-view="ready">'+batchTable(ready,done?'submitted':'ready')+'</div>':'';
 open(done?'结算提交结果':'批量提交结算','<div class="as-batch">'+summary+amount+totals+tabs+attention+details+'</div>',
  !done&&n?btn('提交 '+n+' 张','batch-submit','',true):'');
 const drawer=$('.as-batch');
 for(const button of drawer.querySelectorAll('[data-as-panel]'))button.onclick=()=>{
  for(const toggle of drawer.querySelectorAll('[data-as-panel]'))toggle.setAttribute('aria-pressed',String(toggle===button));
  for(const panel of drawer.querySelectorAll('[data-as-view]'))panel.hidden=panel.dataset.asView!==button.dataset.asPanel;
 };
 if(done||!n)$('#ab-drawer-footer [data-ab=close]').textContent='返回列表';
}
function previewBatch(){
 batchPreview=batchChoices.filter(x=>x&&checkedScopes.has(x.key));
 if(!batchPreview.length)throw Error('请先选择要核对的业务');
 showBatch(false,batchPreview.filter(x=>!x.issues.length),batchPreview.filter(x=>x.issues.length));
}
function submitBatch(){
 if(!batchPreview.length)return;
 // 重读原订单和在办单据，保存失败时不改变页面上的审批状态。
 const fresh=B.load();L.examples(fresh);
 const {submitted,skipped}=L.submitBatch(L.context(fresh),batchPreview,role);
 if(submitted.length&&!B.save(fresh))throw Error('未能保存本次送审，原单仍可办理');
 const blocked=batchPreview.filter(x=>x.issues.length).concat(skipped);
 db=fresh;checkedScopes.clear();batchPreview=blocked;
 render();showBatch(true,submitted,blocked);
 if(submitted.length)window.dispatchEvent(new CustomEvent('air-business-updated'));
}
function checkBatchRow(index){
 const {row,changed}=batchPreview[index];
 close(true);
 if(changed){
  const orderId=row.ids[0],order=db.orders.find(o=>o.id===orderId);
  const original=order&&B.originals(db,order)[0];
  if(original){selected=original.id;tab='结算总览';}
  else query={view:'due',keyword:orderId};
  replaceView();render();return;
 }
 if(row.s){selected=row.s.id;tab='结算总览';replaceView();render();}
 else prepare(row.ids);
}
function enterOrders(ids){
 readLedger();
 if(ids.some(id=>!db.orders.some(o=>o.id===id)))throw Error('未找到所选原单，请核对订单归属');
 const targets=ids.map(id=>B.order(db,id));
 const types=new Set(targets.map(o=>B.scopeOf(o).unit));
 query.unit=types.size===1?[...types][0]:'';
 query.keyword=ids.length===1?ids[0]:'';
 const matched=[...new Set(targets.flatMap(o=>B.originals(db,o)))];
 if(matched.length===1&&targets.every(o=>B.originals(db,o).includes(matched[0]))){
  if(['已结算','已作废'].includes(matched[0].state))query.view='records';
  listSettlements();selected=matched[0].id;tab='结算总览';replaceView();render();return;
 }
 listSettlements();confirmOrderRange(ids);
}
function prepare(ids){
 readLedger();
 const s=B.beginSettlement(db,ids,role);
 L.updateCash(ledger,s);selected=s.id;tab='结算总览';replaceView();persist();close(true);render();
}
function confirmOrderRange(ids){
 readLedger();
 const wanted=new Set(ids.map(id=>B.scopeOf(B.order(db,id)).key)),groups=new Map();
 for(const o of db.orders){
  const k=B.scopeOf(o);
  if(!wanted.has(k.key))continue;
  if(!ids.includes(o.id)&&!B.eligibleOrder(o)&&!L.payment(ledger,o).paid)continue;
  const s=B.originals(db,o)[0],key=s?.id||k.key;
  if(!groups.has(key))groups.set(key,{k,s,orders:[]});
  groups.get(key).orders.push(o);
 }
 const choices=[...groups.values()].sort((a,b)=>Number(!!a.s)-Number(!!b.s));
 const direct=choices.length===1&&ids.length;
 const search=direct?'':'<input class="as-find" type="search" id="as-find" aria-label="筛选结算范围" placeholder="客户 / 通行号 / 委托团号 / 订单号 / 票号">';
 const body=choices.map(({k,s,orders})=>{
  const first=orders[0],m=n=>money(n,first.currency),lines=orders.map(o=>B.lineFrom(db,o)),t=B.total(lines);
  const keys=[first.customer,k.ref,s?.id,...orders.flatMap(o=>[o.id,...o.tickets.map(x=>x.ticket)])].join(' ');
  const ordersText=orders.map((o,i)=>'<div class="as-included" data-included="'+E(o.id)+'">'+line(o.id)+line([o.people.length+' 人',o.state,L.costGap(lines[i])].filter(Boolean).join(' · '),true)+line('销售 '+m(lines[i].sale))+line('成本 '+m(lines[i].cost))+'</div>').join('');
  return '<div class="as-group" data-keys="'+E(keys)+'"><label class="as-select">'+(s?'':'<input type="radio" name="ab-order" value="'+E(first.id)+'">')+
   '<span>'+line(first.customer+' · '+scopeName(k)+' '+scopeRef(k))+line([orders.length+' 单',first.currency,L.paymentTerms(first),s?.state].filter(Boolean).join(' · '),true)+'</span>'+
   (s?link(s.id,'resume',s.id):'<span>'+line('销售 '+m(t.sale))+line('成本 '+m(t.cost),true)+'</span>')+'</label><div class="as-inclusions">'+ordersText+'</div></div>';
 }).join('');
 open(direct?'核对本次结算范围':'选择结算范围',search+'<div id="as-choices">'+body+'<div class="ab-empty" hidden>没有符合条件的结算范围</div></div>',btn('生成草稿','create-settlement','',true));
 const choicesEl=$('#as-choices'),find=$('#as-find');
 function selectScope(){
  const term=find?.value.trim().toLowerCase()||'';
  for(const el of choicesEl.querySelectorAll('.as-group'))el.hidden=!el.dataset.keys.toLowerCase().includes(term);
  const chosen=choicesEl.querySelector('.as-group:not([hidden]) input');
  for(const box of choicesEl.querySelectorAll('input'))box.checked=box===chosen;
  choicesEl.querySelector('.ab-empty').hidden=!!choicesEl.querySelector('.as-group:not([hidden])');
  $('#ab-drawer-footer [data-ab="create-settlement"]').disabled=!chosen;
 }
 if(find)find.oninput=selectScope;
 selectScope();
}
function sendDrawer(s){
 const v=s.versions.at(-1),d=s.delivery,query=d.state==='结果待查',amount=B.familyTotals(db,s).totals.sale;
 const fields=[['接收公司',s.receiver],['内部通行号',s.group],['批准版本','第 '+v.version+' 版'],[s.parent?'本次供票增减':'供票金额',money(v.totals.sale,s.currency)],['供票公司',s.company],['原结算单',s.parent||s.id]];
 if(s.parent||amount!==v.totals.sale)fields.push(['累计供票金额',money(amount,s.currency)]);
 if(d.attempt)fields.push(['原推送编号',d.attempt]);
 const returned=d.state==='已退回',reason=returned&&s.history.find(x=>x.text.startsWith('履约退回 '))?.text;
 const review=returned?section('退回核对',line(reason||'履约已退回，请核对原单')+field('重送依据','sendNote','')):'';
 open(query?'查询推送回执':returned?'核对后重新推送':'推送团期成本',section('核对内部供票费用',facts(fields))+review+
  '<p class="ab-muted">'+(query?'只查询原推送编号，不重复推送。':'按批准的供票金额交给接收公司，航服采购成本仅供本方核算。送达后由接收方另行核对。')+'</p>',
  btn(query?'查询回执':returned?'确认重送':'确认推送','send-confirm',s.id,true));
}
function send(s){
 const note=$('[name=sendNote]')?.value.trim()||'',old=s.delivery;
 const latest=B.load(),target=latest.settlements.find(x=>x.id===s.id);
 if(!target||JSON.stringify(target.delivery)!==JSON.stringify(old))throw Error('推送状态已变化，请重新打开原结算');
 L.context(latest);
 // 原型正常回执为已送达。查询和异常重试仍由原请求状态决定。
 const reply=B.dispatch(latest,target,{query:old.state==='结果待查',group:s.group,receiver:s.receiver,amount:s.versions.at(-1).totals.sale,currency:s.currency,result:'已送达',note},role);
 db=latest;done(reply.state==='已送达'?'已送达，等待接收方核对':reply.state==='结果待查'?'请先查询原回执':'已确认未送达，可重新推送');
}
function sendButton(s){
 if(!s.internal||!s.delivery)return '';
 switch(s.delivery.state){
 case '待结算推送':return btn('推送团期成本','send',s.id,true);
 case '未送达':return btn('重新推送','send',s.id,true);
 case '已退回':return s.state==='已结算'&&!s.review?btn('核对重送','send',s.id,true):'';
 case '结果待查':return btn('查询回执','send',s.id,true);
 default:return '';
 }
}

function amountCheck(s,t){
 const m=n=>money(n,s.currency);
 const row=(income,a)=>{
  const [label,cash,due,credit]=income?['供票收入','实收','未收','多收待退']:['采购成本','实付','未付','多付待收回'];
  let delta=a.delta===null?(B.number(a.value)?'原单无金额':'结算待补'):a.delta===0?'一致':(a.delta>0?'+':'')+m(a.delta);
  if(a.delta===0&&a.changed)delta=a.changed+' 笔差额相抵';
  const balance=a.balance===null?'待核':a.balance===0?(a.expected===0?'无需收付':income?'已收清':'已付清'):(a.balance<0?credit:due)+' '+m(Math.abs(a.balance));
  const adjustment=t.pendingCount?'<td>'+E((a.pending>0?'+':'')+m(a.pending))+'</td>':'';
  return '<tr><td>'+label+'</td><td>'+E(m(a.base))+'</td><td><strong>'+E(m(a.value))+'</strong></td>'+adjustment+
   '<td class="'+(delta==='一致'?'ab-muted':'as-gap')+'">'+E(delta)+'</td><td>'+E(cash+' '+m(a.actual))+'</td><td>'+E(balance)+'</td></tr>';
 };
 const label=s.parent?'本次增减':t.adjustments?'累计结算':s.state==='已结算'?'已结金额':'结算金额';
 const matrix=table(['项目',s.parent?'变更单金额':'订单及退改',label,...(t.pendingCount?['待结增减']:[]),'与原单差额','财务收付','剩余款项'],
  [row(true,t.income),row(false,t.purchase)],t.pendingCount?[106,130,130,124,124,165,null]:[128,150,150,164,166,null],'ab-detail-table as-balance');
 const diff=t.differences;
 const notes=[];
 if(diff.length&&!s.parent){
  const base=B.total([{sale:t.income.base,cost:t.purchase.base}]);
  if(base.profit!==null)notes.push('原单毛利 '+m(base.profit)+(base.sale?'（'+(base.profit*100/base.sale).toFixed(2)+'%）':''));
 }
 if(t.pendingCount){
  const projected=B.number(t.income.expected)&&B.number(t.purchase.expected)?B.round(t.income.expected-t.purchase.expected):null;
  notes.push('剩余款项已计入 '+t.pendingCount+' 笔待结增减，结算后毛利 '+m(projected)+
   (t.income.expected&&projected!==null?'（'+(projected*100/t.income.expected).toFixed(2)+'%）':''));
 }
 if(t.adjustments)notes.push('含 '+t.adjustments+' 张已审二次结算单，原单金额见结算记录');
 if(diff.length)notes.push(diff.length+' 笔金额与原单不同');
 if(['草稿','退回补充'].includes(s.state)&&(t.income.balance||t.purchase.balance))
  notes.push(B.policies[s.policy].unpaid?'本单可先提交结算，余款由财务另行办理。':'本单须收付结清后提交。');
 const jump=(name,view,filter)=>'<button type="button" class="ab-link" data-as-view="'+view+'" data-filter="'+filter+'">'+E(name)+'</button>';
 const links=[];
 if(diff.length)links.push(jump('查看金额差异','业务明细','diff'));
 if(t.lines.some(l=>L.costGap(l)))links.push(jump('查看待核成本','业务明细','cost'));
 if(t.pendingCount)links.push(jump((s.state==='已结算'?'待二次结算':'待结调整')+' · '+t.pendingCount+' 笔','业务明细','late'));
 if(t.lines.some(l=>B.number(l.sale)&&B.number(l.cost)&&l.sale<l.cost))links.push(jump(s.parent?'查看毛利减少项':'查看负毛利订单','业务明细','loss'));
 return section('业务与财务核对',matrix+(notes.length?'<div class="as-check-note">'+E(notes.join('　'))+'</div>':'')+
  (links.length?'<div class="as-links">'+links.join('')+'</div>':''));
}
function balanceBlock(s,t){
 const m=n=>money(n,s.currency);

 const left=(a,positive,negative)=>[a.balance<0?negative:positive,a.balance===null?'待核':m(Math.abs(a.balance))];
 const totals=facts([['实收',m(t.income.actual)],left(t.income,'未收','多收待退'),['实付',m(t.purchase.actual)],left(t.purchase,'未付','多付待收回')]);
 const details=table([s.parent?'变更单 / 订单':'订单 / 供应商','应收 / 实收','未收 / 多收','应付 / 实付','未付 / 多付'],t.lines.map(l=>{
  const o=B.order(db,l.orderId);
  const side=(amount,pending,actual,note,income)=>{
   const expected=B.number(amount)?B.round(amount+pending):null;
   const remaining=left({balance:expected===null?null:B.round(expected-actual)},income?'未收':'未付',income?'多收':'多付');
   return '<td>'+line(m(expected))+line((income?'实收 ':'实付 ')+m(actual),true)+(note?line(note,true):'')+'</td><td>'+E(remaining.join(' '))+'</td>';
  };
  return '<tr><td>'+(s.parent?link(l.changeIds[0],'change',l.changeIds[0])+line(o.id,true):orderRecord(l.orderId)+line(o.supplier||'—',true))+'</td>'+
   side(l.sale,l.pendingSale,l.received,l.advance?'含预收核销 '+m(l.advance):'',true)+
   side(l.cost,l.pendingCost,l.paid,l.offset?'含平台抵用 '+m(l.offset):'',false)+'</tr>';
 }),[null,186,169,186,169],'ab-detail-table as-fees as-cash');
 const records=t.lines.map(l=>L.cashDetails(ledger,s,l));
 function breakdown(key,title,party){
  const rows=records.flatMap(r=>r[key]);
  return section(title,rows.length?table(['类型 / 日期',party+' / 订单','本单金额','单据 / 流水号','状态'],rows.map(x=>{
   const whole=B.number(x.whole)&&Math.abs(x.amount)!==x.whole?
    line((x.state==='非现金抵扣'||x.kind==='预付抵用'?'抵用 ':'整笔 ')+m(x.whole),true):'';
   return '<tr><td>'+line(x.kind)+line(x.date||'—',true)+'</td><td>'+line(x.party||'—')+line(x.orderId,true)+'</td><td>'+
    line(B.number(x.amount)?m(x.amount):'—')+whole+'</td><td>'+E(x.ref||'—')+'</td><td>'+E(x.state)+'</td></tr>';
  }),[145,205,175,null,142],'ab-detail-table as-fees as-'+key):line('暂无已入账记录',true));
 }

 const changed=db.changes.filter(c=>c.effective&&!c.repricing&&t.lines.some(l=>l.orderId===c.orderId&&(!s.parent||l.changeIds?.includes(c.id)))&&(c.saleDelta||c.costDelta));
 const tracking=changed.length?section('退改收付进度',table(['退改单 / 业务','客户退款或补款','供应商退回或补付','结算进度'],changed.map(c=>
  '<tr><td>'+link(c.id,'change',c.id)+line(B.changeType(c.type),true)+'</td><td>'+line(changeFundsText(c,true))+line(c.customer.ref||'',true)+'</td><td>'+
   line(changeFundsText(c,false))+line(c.supplier.ref||'',true)+'</td><td>'+E(B.settlementImpact(db,c).label)+'</td></tr>'),[180,null,230,132],'ab-detail-table as-fees')):'';
 return '<div class="as-cash-totals">'+totals+'</div>'+tracking+details+

  breakdown('receipts','收款与退款','往来单位或个人')+breakdown('payments','付款与预付','供应商');
}
function candidateOrders(){const M=window.AirOrders,data=M?.load(),own=data?.orders||[];return [...db.orders.map(o=>own.find(x=>x.id===o.id)||o),...own.filter(o=>!db.orders.some(x=>x.id===o.id))].filter(visible).map(o=>data?M.withDailyCosts(data,o):o);}
function dailyEvidence(l,currency){const d=l.dailyCost;if(!d)return '';return facts([['原预计成本',money(l.expectedCost,currency)],['日报归集成本',money(d.amount,currency)],['日报覆盖',d.complete?'本单客票已齐':d.missing+' 个人段未齐'],['日报差额',d.complete&&B.number(l.expectedCost)?money(d.amount-l.expectedCost,currency):'待完整核对']]);}
function summary(s){
 const t=B.total(B.visibleLines(s));
 const {family,totals}=B.familyTotals(db,s);
 const profit=family.filter(a=>a.versions.length).length>1?
   line('累计已审毛利 '+money(totals.profit,s.currency))+line((s.parent?'本次调整':'原结算')+'毛利 '+money(t.profit,s.currency),true):
   line('预计毛利 '+money(t.profit,s.currency))+line('确认毛利 '+(t.confirmedProfit===null?'待确认':money(t.confirmedProfit,s.currency)),true);
 return '<div class="ab-summary"><div><strong>'+E(s.id)+'</strong> '+tag(s.state)+line(s.customer+' · '+s.currency,true)+'</div><div>'+line(s.group||s.lines.map(l=>l.orderId).join('、'))+line((s.unit?scopeName(s):s.kind)+' · '+(s.period||'期间待核')+(s.parent?' · 原结算 '+s.parent:''),true)+'</div><div>'+line((s.parent?'销售增减 ':'供票收入 ')+money(t.sale,s.currency))+line((s.parent?'成本增减 ':'采购成本 ')+money(t.cost,s.currency),true)+'</div><div>'+profit+'</div></div>';
}
function internalReceiptSummary(s){const m=window.AirInternalCost;if(!m)return '';try{const src=m.source(db,s.parent||s.id),v=m.view(m.load(),src);return facts([['接收状态',v.state],['团期已接收成本',money(v.amount,s.currency)],['待核对增减',v.delta===null?'待航服确认':money(v.delta,s.currency)],['最近办理',v.history[0]?v.history[0].decision+' · '+v.history[0].by:'尚未办理']])+(v.rejected?'<div class="ab-notice">产品端拒绝原因：'+E(v.rejected.note)+'。请核对原结算及依据，确认调整后交回团期复核。</div>':'')+(v.history[0]?line(v.history[0].note,true):'');}catch(e){return '<div class="ab-notice">'+E(e.message)+'</div>';}}
function approvalPath(s){
 if(s.parent)return '执行项目审批 → 航服财务';return (B.policies[s.policy]?.nodes||[]).map(k=>({supervisor:'票务主管',finance:'航服财务'})[k]||B.roles[k].name).join(' → ');
}
function procurement(o){
 const ids=[...new Set([o.bookingAirlineNo,...o.tickets.map(t=>t.airlineNo)].filter(Boolean))];
 const channel=o.source||(o.type==='BSP散票'?'BSP':'');
 if(o.charterUse||o.type==='包机票')return ['包机项目',o.charterProjectId,o.charterFlightId].filter(Boolean).join(' · ');
 if(channel==='BSP')return 'BSP · '+new Set(o.tickets.map(t=>t.ticket).filter(Boolean)).size+' 张票'+(B.number(o.dailyCostInfo?.amount)?' · 出票日报':'');
 if(channel==='航司平台'||!channel&&ids.length)return '航司订单 '+(ids.join('、')||'待核');
 return [channel,o.supplier].filter(Boolean).join(' · ')||'来源待核';
}
function destination(s,orders){
 if(s.internal){
  if(s.delivery?.state==='供票价未变，无需推送')return '供票金额未变，无需推送';
  return orders.some(o=>o.retailSource)?'按通行号核对内部供票金额':'按供票收入推送团组成本';
 }
 const terms=[...new Set(orders.map(o=>L.paymentTerms(o)||'原约定'))];
 if(terms.length>1)return '逐单核对收款约定';
 if(terms[0]==='月结')return '月结 · 客户账单核收';
 if(terms[0]==='分次收款')return '按一押、二押及尾款核收';
 return terms[0]==='现结'?'现结 · 核对原单到账':'按原约定核对收款';
}
function checkPriority(l){return !!(L.costGap(l)||!B.number(l.sale));}
function pendingFirst(lines){
 return lines.map((l,i)=>({l,i})).sort((a,b)=>Number(checkPriority(b.l))-Number(checkPriority(a.l)));
}
function originalAmounts(l,currency){
 return [l.saleChanged?'原收入 '+money(l.basisSale,currency):'',l.costChanged?'原成本 '+money(l.basisCost,currency):''].filter(Boolean).join(' · ');
}
function orderBasis(s,l){
 const o=B.order(db,l.orderId),gap=L.costGap(l);
 const changes=(l.changeIds||[]).map(id=>link(id,'change',id)).join(' ');
 const item=s.parent?'':l.cancellation?'取消定损':l.changeIds?.length?'':'出票';
 const basis=s.parent?'二次结算':l.cancellation?'取消定损':o.priceBasis||'原订单';
 const profit=B.number(l.sale)&&B.number(l.cost)?B.round(l.sale-l.cost):null;
 const source=(changed,b,name)=>changed?'<div class="as-gap">'+E(name+' '+money(b,s.currency))+'</div>':'';
 return '<tr><td>'+orderRecord(l.orderId)+line([item,o.supplier,procurement(o)].filter(Boolean).join(' · '),true)+(changes?'<div>'+changes+'</div>':'')+'</td>'+
  '<td>'+line(money(l.sale,s.currency))+source(l.saleChanged,l.basisSale,'原收入')+line(basis,true)+'</td><td>'+line(money(l.cost,s.currency))+source(l.costChanged,l.basisCost,'原成本')+line(l.basis||'采购依据待补',true)+'</td>'+
  '<td>'+(gap?'<span class="as-gap">'+E(gap)+'</span>':'已确认')+(l.dailyReviewed?line('日报已核',true):'')+'</td><td'+(profit<0?' class="as-gap"':'')+'>'+E(money(profit,s.currency))+(gap&&profit!==null?line('预计',true):'')+'</td></tr>';
}
function checkNotice(s){
 const issues=['草稿','退回补充','审核中'].includes(s.state)?B.issues(db,s):[];
 const reason=s.state==='退回补充'&&s.history.find(h=>h.text.startsWith('退回'))?.text;
 const byOrder=new Map(),general=[];
 const orderIds=[...new Set(s.lines.map(l=>l.orderId))].sort((a,b)=>b.length-a.length);
 for(const message of issues){
  const item=message.replaceAll('刷新核单','更新结算明细').replace('缺结算依据，请核采购凭据','缺采购依据');
  const id=orderIds.find(k=>item.startsWith(k));
  if(!id){general.push(item);continue;}
  if(!byOrder.has(id))byOrder.set(id,[]);
  byOrder.get(id).push(item.slice(id.length).trim());
 }
 const list=[reason,...general].filter(Boolean);
 if(!list.length&&!byOrder.size)return '';
 const routes=new Map();
 for(const id of byOrder.keys()){
  const o=B.order(db,id);
  if(!ledger?.data.orders.some(x=>x.id===id))continue;
  const gap=byOrder.get(id).some(x=>/出票结果未齐|无效票号/.test(x));
  const scope=issues.some(x=>x.startsWith(id)&&/通行号|委托团号|结算归属/.test(x));
  if(!gap&&!scope)continue;
  const missed=gap?o.tickets.filter(t=>t.state!=='已出票'||!/^\d{13}$/.test(t.ticket)).map(t=>[o.people.find(x=>x.id===t.personId)?.name,o.legs.find(x=>x.id===t.legId)?.flight,t.state].filter(Boolean).join(' · ')):[];
  const target=orderUrl(id);
  routes.set(id,[...missed.slice(0,3),missed.length>3?'共 '+missed.length+' 人段未齐':''].filter(Boolean).map(E).join('　')+
   (gap?'　<button type="button" class="ab-link" data-as-view="客票明细" data-filter="missing">查看缺票明细</button>':'')+
   '　<a class="ab-link" href="'+E(target)+'">'+E(id)+'</a>');
 }
 const label=s.state==='审核中'?'审批前须复核':'提交前须核对';
 const rows=list.map(x=>line(x)).concat([...byOrder].map(([id,items])=>'<div>'+E(id+'　'+items.join('，'))+(routes.has(id)?'　'+routes.get(id):'')+'</div>'));
 return '<div class="as-review" role="status"><strong>'+label+'</strong>'+rows.slice(0,3).join('')+
  (rows.length>3?'<details><summary>其余 '+(rows.length-3)+' 项</summary>'+rows.slice(3).join('')+'</details>':'')+'</div>';
}
function settlementVersions(s){
 let content=adjustments(s)+section('结算版本',s.versions.map(v=>'<details class="ab-version" open><summary>第'+v.version+'版 · '+E(v.at)+' · '+E(v.by)+'</summary>'+facts([['销售金额',money(v.totals.sale,s.currency)],['采购成本',money(v.totals.cost,s.currency)],['审批时实收',money(v.totals.received,s.currency)],['审批时实付',money(v.totals.paid,s.currency)],['业务毛利',money(v.totals.profit,s.currency)],['期间',v.period],['核对说明',v.note||'—']])+'</details>').join('')||'<div class="ab-empty">尚未结算</div>')+section('期间与凭证',facts([['会计期间',s.closed?'已关账':'未关账'],['财务凭证',s.pushed?'已推送':'未推送']]));
 if(s.versions.length&&s.state==='已结算')content+=section('财务核算',facts([['业务结算','按本单已审批版本交接'],['凭证回执',window.AirClose?.load().vouchers.filter(v=>v.sourceKey==='settlement:'+s.id&&v.version===s.versions.at(-1).version&&v.state!=='已撤回').map(v=>v.state+' · '+(v.no||v.id)).join('、')||(s.pushed?'历史已推送':'本版未生成')],['核算处理','财务核对金额与期间']]));
 return content;
}
function settlementAmounts(s,lines){
 const t=B.total(lines),m=v=>money(v,s.currency);
 if(lines.some(l=>L.costGap(l)))t.confirmedProfit=null;
 const rate=t.sale&&t.profit!==null?(t.profit*100/t.sale).toFixed(2)+'%':'—';
 const prefix=s.state==='已结算'&&lines.some(l=>l.pendingCount)?'已结':'';
 const profit=(s.parent?'毛利增减':t.confirmedProfit===null?'预计毛利':'毛利');
 const numbers=[[s.parent?'收入增减':'供票收入',m(t.sale)],[s.parent?'成本增减':'采购成本',m(t.cost)],
  [profit,m(t.profit)],...(s.parent?[]:[[t.confirmedProfit===null?'预计毛利率':'毛利率',rate]])];
 return numbers.map(([label,value],i)=>'<div>'+line(prefix+label,true)+'<strong'+(i===2&&(t.profit<0||t.confirmedProfit===null)?' class="as-gap"':'')+'>'+E(value)+'</strong>'+
  (i===2&&t.confirmedProfit===null?line('金额或凭据待确认',true):'')+'</div>').join('');
}
function settlementHeading(s,lines){
 const o=B.order(db,lines[0].orderId);
 const unit=s.unit?scopeName(s):s.kind,ref=s.group||(s.unit==='订单'?o.id:scopeRef(B.scopeOf(o)));
 return '<div class="as-identity"><div><strong>'+E(s.customer)+'</strong> '+tag(s.state)+line(unit+' · '+ref+'　'+new Set(lines.map(l=>l.orderId)).size+' 笔订单',true)+'</div>'+
  '<div>'+line(s.id)+line([s.period,s.currency,s.parent?'原结算 '+s.parent:''].filter(Boolean).join(' · '),true)+'</div></div>'+
  '<div class="ab-summary" aria-live="polite">'+settlementAmounts(s,lines)+'</div>';
}
function settlementActions(s,editable,issues,pending){
 if(editable){
  const update=!s.ticketBatch&&!s.revision&&!s.parent&&(pending||issues.some(msg=>/遗漏订单|未纳入/.test(msg)));
  const submit=btn(s.state==='退回补充'?'重新提交':s.parent?'提交二次结算':'提交结算','submit-settlement',s.id,!issues.length);
  return '<div class="as-secondary">'+link(s.revision?'取消修订':'作废草稿','void-settlement',s.id)+'</div>'+
   (update?btn('更新结算明细','refresh-settlement',s.id):'')+
   btn(s.parent||s.ticketBatch?'维护结算依据':'维护收入与成本','edit-settlement',s.id,!!issues.length)+
   (issues.length?submit.replace('<button ','<button disabled title="请先处理结算明细中的缺项" '):submit);
 }
 if(s.state==='审核中')return btn('撤回','withdraw-settlement',s.id);
 const delivery=sendButton(s);
 if(delivery)return delivery;
 if(s.state==='已结算'&&!s.parent){
  const {active}=B.secondSettlementScope(db,s);
  if(active)return ['草稿','退回补充'].includes(active.state)?btn('继续二次结算','second-settlement',s.id,true):'';
  return btn('二次结算','second-settlement',s.id,true);
 }
 return '';
}
function openSecondSettlement(id){
 if(current()?.id!==id)throw Error('结算单已改变，请重新核对');
 db=B.load();readLedger();
 const original=current();
 if(!original||original.state!=='已结算')throw Error('结算状态已变化，请重新打开原单');
 const {active,changes}=B.secondSettlementScope(db,original);
 if(!active&&!changes.length){notify('暂无新增应收或应付，无需二次结算');return;}
 const next=B.startSecondSettlement(db,original,role);
 if(!active)persist();
 selected=next.id;tab='结算总览';replaceView();render();
}
function secondSettlementAmounts(s){
 const n=B.adjustmentTotals(db,s),m=value=>money(value,s.currency);
 const rows=[['供票收入','sale'],['采购成本','cost'],['业务毛利','profit']].map(([name,key])=>{
  const delta=n.delta[key];
  return '<tr><td>'+name+'</td><td>'+E(m(n.before[key]))+'</td><td><strong>'+E((delta>0?'+':'')+m(delta))+'</strong></td><td>'+E(m(n.after[key]))+'</td></tr>';
 });
 return section('二次结算金额',table(['项目','上次已结','本次增减','结算后累计'],rows,[null,160,160,160],'ab-detail-table as-second-amounts'));
}
function secondSettlementRecord(s){
 const {active}=B.secondSettlementScope(db,s);
 if(!active)return '';
 const amount=B.total(active.lines);
 const number=['草稿','退回补充'].includes(active.state)?line(active.id):link(active.id,'settlement',active.id);
 return section('二次结算进度',number+'　'+tag(active.state)+line('收入增减 '+money(amount.sale,s.currency)+' · 成本增减 '+money(amount.cost,s.currency),true));
}
// 同一张结算单内保留两个独立的查找条件，反查原单或维护金额回来仍可接着看。
let detailFilters={},visibleChange='';
if(mode==='settlement'&&qs.has('id')){
 tab=qs.get('detailTab')||tab;
 if(qs.has('detailFilter')||qs.has('detailQuery')){
   detailFilters={id:qs.get('id'),[tab]:{query:qs.get('detailQuery')||'',filter:qs.get('detailFilter')||''}};
 }
}
if(mode==='changes'){
 keyword=qs.get('keyword')||'';
 changeFilter=qs.get('changeType')||'';
 status=qs.get('changeState')||'全部';
}
window.addEventListener('caesar-air-save-view',({detail:url})=>{
 const params=url.searchParams;
 if(mode==='settlement'){
   for(const key of ['detailTab','detailQuery','detailFilter'])params.delete(key);
   if(selected){
     params.set('detailTab',tab);
     const search=detailFilters[tab];
     if(search?.query)params.set('detailQuery',search.query);
     if(search?.filter)params.set('detailFilter',search.filter);
   }
 }else if(mode==='changes'){
   for(const [key,value] of Object.entries({id:visibleChange,keyword,changeType:changeFilter,changeState:status})){
     if(value)params.set(key,value);else params.delete(key);
   }
 }
});
function detailSearch(hint,choices){
 const {query='',filter=''}=detailFilters[tab]||{};
 return '<div class="as-find"><input type="search" aria-label="'+hint+'" placeholder="'+hint+'" value="'+E(query)+'">'+
  '<select aria-label="'+tab+'筛选">'+options(choices,filter)+'</select><button type="button" class="ab-link" data-as-clear>重置</button>'+
  '<span class="ab-muted" aria-live="polite"></span></div><div class="as-results"></div>';
}
function bindSearch(results){
 const bar=$('.as-find');if(!bar)return;
 const input=bar.querySelector('input'),menu=bar.querySelector('select');
 function update(){
  detailFilters[tab]={query:input.value,filter:menu.value};
  const query=input.value.trim().toLowerCase();
  const result=results(fields=>!query||fields.filter(Boolean).join(' ').toLowerCase().includes(query),menu.value);
  bar.querySelector('span').textContent=result.count;
  $('.as-results').innerHTML=result.body||'<div class="ab-empty">没有符合条件的明细</div>';
 }
 input.oninput=menu.onchange=update;
 bar.querySelector('button').onclick=()=>{input.value=menu.value='';update();input.focus();};
 update();
}
function businessResults(s,ls,match,filter){
 const changes=db.changes.filter(c=>ls.some(l=>l.orderId===c.orderId&&(!s.parent||l.changeIds.includes(c.id))));
 const selected=pendingFirst(ls).map(x=>x.l).filter(l=>{
  const o=B.order(db,l.orderId);
  if(filter==='cost'&&!L.costGap(l)||filter==='diff'&&!l.saleChanged&&!l.costChanged||
     filter==='loss'&&!(B.number(l.sale)&&B.number(l.cost)&&l.sale<l.cost)||filter==='late'&&!l.pendingCount)return false;
  return match([l.orderId,o.supplier,procurement(o),l.basis,o.priceBasis,...changes.filter(c=>c.orderId===o.id).map(c=>c.id)]);
 });
 const count=selected.length+' / '+ls.length+(s.parent?' 笔增减':' 笔订单');
 if(!selected.length)return {count};
 const difference=s.parent?'增减':'';
 let body=table(['订单 / 采购来源',s.parent?'收入增减 / 依据':'供票收入 / 依据',s.parent?'成本增减 / 依据':'采购成本 / 依据','成本确认','毛利'+difference],
  selected.map(l=>orderBasis(s,l)),[null,183,206,114,146],'ab-detail-table as-fees as-orders');
 // 只将有多项费用的订单展开，避免普通单重复列示一次出票金额。
 const rows=selected.flatMap(l=>{
  const fees=L.fees(db,l,!!s.parent).slice(s.parent?1:0);
  return fees.length>1||fees[0]?.type!=='出票'?fees.map(x=>[l.orderId,x]):[];
 });
 const m=v=>money(v,s.currency);
 if(rows.length)body+=section('按费用项目拆分',table(['费用项目','来源订单','供票收入','采购成本','毛利','确认依据'],rows.map(([id,x])=>
  '<tr><td>'+E(x.type)+'</td><td>'+E(id)+'</td><td>'+m(x.sale)+'</td><td>'+m(x.cost)+'</td><td>'+m(B.total([x]).profit)+'</td><td>'+E(x.basis||'待核')+'</td></tr>'),
  [140,178,134,134,126,null],'ab-detail-table as-fees'));
 const related=changes.filter(c=>selected.some(l=>l.orderId===c.orderId&&(!s.parent||l.changeIds.includes(c.id))));
 if(related.length)body+=section('退改及费用调整',table(['变更单 / 订单','费用项目','收入增减','成本增减','结算情况','客户 / 供应商款项'],related.map(c=>{
  const included=selected.some(l=>l.changeIds?.includes(c.id));
  const state=!c.effective?c.state+' · 未计入':included?'已计入':c.saleDelta||c.costDelta?(s.state==='已结算'?'待二次结算':'待结调整'):'无金额变动';
  return '<tr><td>'+link(c.id,'change',c.id)+line(c.orderId,true)+'</td><td>'+E(c.feeItem||c.type)+'</td><td>'+m(c.saleDelta)+'</td><td>'+m(c.costDelta)+'</td>'+
   '<td class="'+(['待二次结算','待结调整'].includes(state)?'as-gap':'')+'">'+E(state)+'</td><td>'+line(c.customer.state+' / '+c.supplier.state)+(c.effective?'<button type="button" class="ab-link" data-as-view="收付明细">查收付</button>':'')+'</td></tr>';
 }),[212,150,125,125,126,null],'ab-detail-table as-fees as-changes'));
 return {body,count};
}
function ticketResults(orders,match,filter){
 const rows=[];
 let total=0;
 for(const o of orders){
  const changes=db.changes.filter(c=>c.orderId===o.id);
  for(const raw of o.tickets){
   total++;
   const t=B.currentTicket(db,o,raw),leg=o.legs.find(l=>l.id===t.legId)||{},person=o.people.find(p=>p.id===t.personId);
   const name=person&&B.currentPerson(db,o,person).name;
   const flight=t.changedFlight||leg.flight,from=t.changedFrom||leg.from,to=t.changedTo||leg.to,date=t.changedDate||leg.date;
   const airline=leg.airline||t.airline||flight?.match(/^[A-Z0-9]{2}/)?.[0];
   const key=B.pair(raw),related=changes.filter(c=>c.results?.some(r=>r.key===key)||c.type!=='加员'&&c.scope?.includes(key));
   const missing=!['已退票','已废票'].includes(t.state)&&(t.state!=='已出票'||!/^\d{13}$/.test(t.ticket));
   const changed=t.ticket!==raw.ticket||t.changedFlight||t.changedCabin;
   if(filter==='missing'&&!missing||filter==='changed'&&!changed||filter==='returned'&&!['已退票','已废票'].includes(t.state))continue;
   if(!match([name,person?.name,o.id,airline,flight,from,to,leg.flight,leg.from,leg.to,t.ticket,raw.ticket,t.airlineNo,t.pnr,...related.map(c=>c.id)]))continue;
   const original=changed&&[leg.flight!==flight&&leg.flight,leg.date!==date&&leg.date,leg.from!==from&&leg.from,leg.to!==to&&leg.to].filter(Boolean).join(' ');
   rows.push('<tr><td>'+line(name||'乘客待核')+orderRecord(o.id)+'</td><td>'+line([flight||'航班待核',date].filter(Boolean).join(' · '))+
    line([from,to].filter(Boolean).join(' → ')+(t.changedCabin?' · '+t.changedCabin:''),true)+(original?line('原 '+original,true):'')+'</td><td>'+
    line(t.ticket||'票号待补')+(t.ticket!==raw.ticket?line('原 '+raw.ticket,true):'')+'</td><td>'+line(airline||'—')+line(t.airlineNo||t.pnr||'—',true)+'</td>'+
    '<td class="'+(missing?'as-gap':'')+'">'+E(t.state||'待核')+(changed?line('已换开 / 变更',true):'')+'</td><td>'+
    (related.map(c=>link(c.type+' · '+c.id,'change',c.id)).join('<br>')||'—')+'</td></tr>');
  }
 }
 const empty=!total?'<div class="ab-empty">'+(orders.every(o=>o.state==='已取消')?'取消定损，无出票记录':'暂无出票记录')+'</div>':'';
 return {count:rows.length+' / '+total+' 人段',body:rows.length?table(['乘客 / 订单','航班 / 航程','票号','航司 / 订座信息','客票状态','关联退改'],rows,[180,197,160,146,115,null],'ab-detail-table as-fees as-tickets'):empty};
}
function deliveryBlock(s,brief=false){

 return section('内部供票交付',(brief?'':facts([['推送状态',s.delivery?.state||'待审批'],['推送编号',s.delivery?.attempt||'—'],['已送达版本',s.sentVersion?'第 '+s.sentVersion+' 版':'—'],['接收通行号',s.group||'待核']]))+internalReceiptSummary(s));
}
function settlementDetail(s){
 B.access(s,role);readLedger();
 const editable=['草稿','退回补充'].includes(s.state);
 if(editable)L.updateCash(ledger,s);
 const issues=editable?B.issues(db,s):[];
 const t=L.alignment(ledger,s),ls=t.lines,orders=[...new Set(ls.map(l=>l.orderId))].map(id=>B.order(db,id));
 const roll=L.rollup(ledger,orders,s),first=orders[0],single=s.unit==='订单';
 const trip=[...new Set(first.legs.map(l=>[l.from,l.to].filter(Boolean).join(' → ')).filter(Boolean))].join('、');
 const dateRange=[...new Set([roll.start,roll.end].filter(Boolean))].join(' 至 ');
 const contracts=[...new Set(orders.filter(o=>window.AirFunds.monthly(o)).map(o=>
  [o.clientTerms?.contract||o.contract||'合同待核',(s.parent?s.period:o.billingPeriod||s.period)||'账期待核'].join(' · ')))];
 const note=s.review?'当前审批 · '+B.roles[s.review.nodes[s.review.at]].name:'';
 const ticketOrders=orders.map(o=>B.ticketOrder(db,o));
 const people=ticketOrders.reduce((n,o)=>n+o.people.length,0);
 const ticketCount=new Set(ticketOrders.flatMap(o=>o.tickets.map(ticket=>B.currentTicket(db,o,ticket).ticket).filter(Boolean))).size;
 const info=[single?trip:roll.product,roll.department,dateRange,people?people+' 人':'',ticketCount?'客票 '+ticketCount+' 张':'',t.adjustments?'含已审二次结算 '+t.adjustments+' 张':'',t.pendingCount?'本单金额未含待结差额':''].filter(Boolean).join('　');
 let route=destination(s,orders);
 if(s.internal&&!s.parent&&B.number(t.sale)&&!orders.some(o=>o.retailSource)&&s.state!=='已作废'){
  const amount=money(t.sale,s.currency);
  route=s.state==='已结算'?(t.adjustments?'累计供票收入 '+amount:'本单团期机票成本 '+amount+' · '+(s.delivery?.state||'待推送')):'审批通过后，航服将供票收入 '+amount+' 按团号自动推送，计调确认后计入团成本';
 }
 const status='<div class="as-route">'+line(route)+(note?line(note,true):'')+'</div>';
 const tabs=['结算总览','业务明细','客票明细','收付明细'];
 if(detailFilters.id!==s.id)detailFilters={id:s.id};
 if(s.state!=='草稿'||s.versions.length||s.history?.some(h=>/审批|提交|撤回|退回/.test(h.text)))tabs.push('结算记录');
 if(!tabs.includes(tab))tab=tabs[0];
 let content='';
 if(tab==='结算总览'){
  content=checkNotice(s)+status+amountCheck(s,t)+(window.AirDemand?.settlementRecords(s)||'');
  if(s.parent)content+=secondSettlementAmounts(s);
  else if(s.state==='已结算')content+=secondSettlementRecord(s);
  if(!s.parent&&s.state!=='已作废'){
   const omitted=db.orders.filter(o=>B.eligibleOrder(o)&&!ls.some(l=>l.orderId===o.id)&&B.originals(db,o).includes(s));
   if(omitted.length)content+=section('同一范围尚未纳入的订单',line(editable&&!s.revision?'更新结算明细后核对合计。':'本次金额未含以下订单，请核对原订单归属和结算版本。',true)+omitted.map(o=>orderRecord(o.id)).join(' '));
  }
  if(s.internal&&s.versions.length)content+=deliveryBlock(s,true);
  if(contracts.length)content+=line('月结合同 / 账期　'+contracts.join('、'),true);
  if(s.note)content+=line('结算备注　'+s.note,true);

  content+='<details class="as-source"><summary>结算资料</summary>'+facts([['供票公司',s.company],[s.internal?'接收公司':'结算客户',s.receiver||s.customer],
   [single?'行程':'产品名称',single?trip||roll.product||'—':roll.product||'—'],[single?'乘客 / 客票':'产品部门',single?people+' 人 / '+ticketCount+' 张':roll.department||'—'],[single?'乘机日期':'出发 / 回团',dateRange||'待核'],['结算期间',s.period||'待核']])+
   (s.importBatch?section('导入来源',facts([['批次',s.importBatch],['文件',s.importFile],['原始行',s.importRows.map(x=>x.rows.join('、')).join('、')]])+'<a class="ab-link" href="../tour/air-import.html?batch='+encodeURIComponent(s.importBatch)+'">查看原导入批次</a>'):'')+'</details>';
 }else if(tab==='业务明细')content=detailSearch('订单号 / 供应商 / 依据 / 变更单号',[
  ['',s.parent?'全部增减':'全部订单'],['cost','成本待核'],['diff','金额差异'],['loss',s.parent?'毛利减少':'负毛利'],...(t.pendingCount?[['late',s.state==='已结算'?'待二次结算':'待结调整']]:[])]);
 else if(tab==='客票明细')content=detailSearch('乘客 / 票号 / 航班 / 出发地 / 订单号',[
  ['','全部客票'],['missing','出票未齐'],['changed','换开及变更'],['returned','退票及废票']]);
 else if(tab==='收付明细')content=balanceBlock(s,t);
 else{
  content=section('审批流程',facts([['审批顺序',approvalPath(s)],['当前节点',s.review?B.roles[s.review.nodes[s.review.at]].name:'无待审节点'],['未清款处理',B.policies[s.policy].unpaid?'可提交，余款另核':'款项须结清'],['暂估处理',B.policies[s.policy].estimated?'须说明原因及依据':'须确认成本']]))+section('审批及办理记录',history(s));
  if(s.versions.length)content+=settlementVersions(s);
  if(s.internal&&s.versions.length)content+=deliveryBlock(s);
 }
 if(tab==='客票明细'&&window.AirDemand){
  const D=window.AirDemand;
  content=ls.map(l=>{
   const o=db.orders.find(x=>x.id===l.orderId);if(!o)return '';
   const rows=D.batchTickets(o,l,db);
   return D.ticketTable(o,rows);
  }).join('')+content;
 }
 if(tab==='结算记录'&&s.voucherRef)content+=section('财务承接',facts([['结算凭证依据',s.voucherRef],['另列应付',money(s.payableDelta,s.currency)]]));
 const nav='<nav class="as-tabs" aria-label="结算详情">'+tabs.map(x=>'<button type="button" aria-pressed="'+(tab===x)+'" data-ab="tab" data-id="'+x+'">'+x+'</button>').join('')+'</nav>';
 open(s.parent?(editable?'二次结算':'二次结算详情'):(editable?'办理结算':'结算详情'),'<div class="as-settlement" data-as-main>'+settlementHeading(s,ls)+(info?'<div class="as-trip">'+E(info)+'</div>':'')+nav+'<div class="ab-track">'+content+'</div></div>',settlementActions(s,editable,issues,roll.pending.length));
 if(tab==='业务明细')bindSearch((match,filter)=>businessResults(s,ls,match,filter));
 if(tab==='客票明细')bindSearch((match,filter)=>ticketResults(ticketOrders,match,filter));
 $('[data-as-main]').onclick=e=>{
  const action=e.target.closest('[data-as-view]');if(!action)return;
  tab=action.dataset.asView;
  if(action.dataset.filter)detailFilters[tab]={filter:action.dataset.filter};
  render();
 };
}
function syncActualFunds(s){readLedger();if(ledger)L.updateCash(ledger,s);}
function editSettlement(s){
 syncActualFunds(s);editing=B.copy(s);
 const rev=!!s.revision,lines=pendingFirst(s.lines);
 // 只查到一笔时直接展开该订单，提交仍覆盖原结算全部明细。
 const hits=tab==='业务明细'?layer.querySelectorAll('.as-orders tbody [data-ab=order-view],.as-orders tbody [data-order-ref]'):[];
 const focus=hits.length===1?hits[0].dataset.id:'';
 if(focus)lines.sort((a,b)=>Number(b.l.orderId===focus)-Number(a.l.orderId===focus));
 const lineTitle=items=>{
  const pending=items.filter(checkPriority).length;
  return '订单金额与凭据 · '+items.length+' 笔'+(pending?'，待补 '+pending+' 笔':'');
 };
 const rows=lines.map(({l,i})=>{
  const o=B.order(db,l.orderId),locked=rev&&!s.unlock.scope.includes('cost'),gap=L.costGap(l);
  const raw=o.cancellation?facts([['取消定损',o.cancellation.state],['原团号',o.cancellation.group||'无团散票'],['取消依据',o.cancellation.basis||'待补']]):'';
  const fields=field(s.parent?'收入增减':'供票收入','sale',l.sale,'number',null,!!s.parent||!!s.ticketBatch||rev&&!s.unlock.scope.includes('sale'))+
   field(s.parent?'成本增减':'采购成本','cost',l.cost,'number',null,!!s.parent||!!s.ticketBatch||locked)+
   field('采购依据 / 附件编号','basis',l.basis,'text',null,locked)+
   field('采购成本确认','confirmed',l.confirmed?'1':'0','text',[['0','暂估 / 未确认'],['1','已确认']],locked)+
   (l.dailyCost?field('日报成本核对','dailyReviewed',l.dailyReviewed?'1':'0','text',[['0','待核对'],['1','已核对日报与整单成本']],locked):'');
  return '<details class="ab-edit-line" data-line="'+i+'" '+(checkPriority(l)||l.orderId===focus||rev||lines.length===1?'open':'')+'><summary>'+
   E(l.orderId)+'<span class="as-line-amount">'+E('收入 '+money(l.sale,s.currency)+' · 成本 '+money(l.cost,s.currency))+'</span><span class="as-line-state '+(gap?'as-gap':'ab-muted')+'">'+E(gap||'已确认')+'</span></summary>'+
   line([o.supplier,procurement(o),o.priceBasis?'销售依据 '+o.priceBasis:'',l.changeIds?.join('、')].filter(Boolean).join(' · '),true)+
   dailyEvidence(l,s.currency)+raw+'<div class="ab-grid">'+fields+'</div></details>';
 }).join('');
 const estimate=!s.ticketBatch&&!rev&&!s.parent&&s.policy!=='cleared';
 const exception=estimate?'<label class="ab-check" '+(s.lines.every(l=>l.confirmed)?'hidden':'')+'><input type="checkbox" name="estimate" '+(s.policy==='estimate'?'checked':'')+'>有依据的未确认成本按暂估提交</label>':'';
 const notes='<details id="as-notes" '+(s.note||s.policy==='estimate'?'open':'')+'><summary>补充说明或暂估原因</summary>'+field('结算备注，暂估时填写原因','note',s.note)+'</details>';
 open(s.parent||s.ticketBatch?'维护结算依据':'维护收入与成本','<div class="as-settlement">'+settlementHeading(s,s.lines)+
  '<form id="ab-settlement-form">'+field('结算期间','period',s.period||new Date().toLocaleDateString('sv-SE').slice(0,7),'month',null,rev)+
  section(lineTitle(s.lines),rows)+exception+notes+'</form></div>',
  btn('保存草稿','save-settlement',s.id)+btn('保存并提交','save-submit',s.id,true));
 const form=$('#ab-settlement-form'),checkbox=form.elements.estimate;
 form.onsubmit=e=>e.preventDefault();
 form.oninput=()=>{
  const next=editedLines(form,s);
  form.querySelector('.ab-section h2').textContent=lineTitle(next);
  if(checkbox){
   checkbox.parentElement.hidden=next.every(l=>l.confirmed);
   if(checkbox.parentElement.hidden)checkbox.checked=false;
  }
  $('.as-settlement .ab-summary').innerHTML=settlementAmounts(s,next);
  next.forEach((l,i)=>{
   const row=form.querySelector('[data-line="'+i+'"]'),gap=L.costGap(l);
   row.querySelector('.as-line-amount').textContent='收入 '+money(l.sale,s.currency)+' · 成本 '+money(l.cost,s.currency);
   const status=row.querySelector('.as-line-state');status.textContent=gap||'已确认';
   status.className='as-line-state '+(gap?'as-gap':'ab-muted');
  });
 };
 if(checkbox)checkbox.onchange=()=>{if(checkbox.checked)$('#as-notes').open=true;};
}
function editedLines(f,s){
 return s.lines.map((l,i)=>{
  const box=f.querySelector('[data-line="'+i+'"]'),val=k=>box.querySelector('[name="'+k+'"]').value;
  return {...l,sale:val('sale')===''?null:Number(val('sale')),cost:val('cost')===''?null:Number(val('cost')),confirmed:val('confirmed')==='1',
   basis:val('basis').trim(),dailyReviewed:l.dailyCost?val('dailyReviewed')==='1':l.dailyReviewed};
 });
}
function saveCheck(submit){
 const f=$('#ab-settlement-form'),v=formData(f),s=current(),draft=B.copy(s),lines=editedLines(f,s);
 const policy=f.elements.estimate?(v.estimate&&lines.some(l=>!l.confirmed)?'estimate':'normal'):s.policy;
 B.saveSettlement(db,draft,{lines,policy,period:v.period,note:v.note.trim()},role);
 if(submit){
  readLedger();
  if(JSON.stringify(s.lines)!==JSON.stringify(editing.lines))throw Error('原单金额或依据已变化，请重新核对');
  L.updateCash(ledger,draft);B.submitSettlement(db,draft,role);
 }
 Object.assign(s,draft);done(submit?'已提交审批':'结算草稿已保存');
}
function currentChangeOrigin(c){
 if(!c.origin&&!c.sourceDemand)return '';
 const v=c.origin;
 return section(v?'计调变更需求':'来源供票需求',facts(v?
  [['通行号',v.group],['来源结算',v.settlement+' · 第 '+v.version+' 版'],['旅客 / 航班',v.person+' · '+v.flight],['原票',v.ticket],['需求依据',v.reason],
   ['航服确认',c.confirmedSupply?c.confirmedSupply.by+' · 供票增减 '+money(c.confirmedSupply.sale,c.currency):'待核供票价及采购成本']]:
  [['需求编号',c.sourceDemand.id],['需求版本','第 '+c.sourceDemand.version+' 版'],['原单',c.orderId]]));
}
function impact(c){
 const o=B.ticketOrder(db,c.orderId),v=B.settlementImpact(db,c),amount=B.effect(db,o);

 const details=[];
 if(c.type==='废票'){
   details.push(['出票日',c.voidBasis?.day],['航司结果',c.state==='废票未获准'?'拒绝废票，原票有效':c.effective?'已废票，原票冲回':'待确认，原票保留']);
 }
 if(c.voidParent)details.push(['原废票申请',c.voidParent]);

 if(c.effective){
   details.push(['订单当前销售',money(amount.sale,c.currency)],['订单当前成本',money(amount.cost,c.currency)],['本次变更结算',v.label],['原结算单',v.original?.id||'未提',v.original&&settlementUrl(v.original.id)]);

   if(v.next?.parent)details.push(['二次结算单',v.next.id,settlementUrl(v.next.id)]);
   if(v.original?.closed||v.original?.pushed)details.push(['原凭证',v.original.pushed?'已推送，差额按二次结算核对':'已关账，原记录保留']);
 }
 return details.length?section('原票与结算影响',facts(details)):'';
}
function voidFields(c,o){
 const info=B.voidInfo(db,o,c.scope),f=$('#ab-change-form');
 if(!f)return;
 const message=$('#ab-void-info');
 message.innerHTML=facts([['原票',info.ticket],['出票日',info.day||'待核实'],['覆盖范围',(info.scope.length||0)+' 段'],['办理条件',info.reason||'当日整票，待航司确认']])+
  (info.reason?btn('改办退票','normal-refund'):'<p class="ab-muted">航司确认后冲回该票销售和成本，原票号、回执和退款依据继续保留。</p>');
 for(const k of ['sale','cost']){
  const input=f.elements[k+'Delta'];
  input.readOnly=B.number(info[k]);
  if(input.readOnly)input.value=-Number(info[k]);
  else if(message.dataset.ticket&&message.dataset.ticket!==info.ticket)input.value='';
  c[k+'Delta']=input.value;
 }
 if(!info.reason&&(!B.number(info.sale)||!B.number(info.cost)))message.innerHTML+='<p class="ab-muted">原单未单列该票金额，请按该票的销售及采购依据分别填写负数。</p>';
 message.dataset.ticket=info.ticket||'';
}
function changeAttempts(c){
 const rows=(c.results||[]).flatMap(t=>(t.attempts||[]).map(a=>[t,a]));
 const records=rows.map(([t,a])=>line([t.oldTicket||'整单费用',a.query?'查询原请求':'办理',a.state,a.ref].join(' · '))+line(a.request+' · '+a.at+' · '+a.by,true)).join('');
 return rows.length?section('办理与查证回执',rows.length===1?records:'<details class="ab-receipt-log"><summary>查看 '+rows.length+' 条办理与查证记录</summary>'+records+'</details>'):'';
}
function updateDemand(c){
 if(!c.sourceDemand||!c.effective)return;
 const m=window.AirOrders,data=m.load(),o=data.orders.find(o=>o.id===c.orderId);
 const d=o?.sourceDemands?.find(x=>x.id===c.sourceDemand.id&&x.version===c.sourceDemand.version);
 if(!d||d.state!=='待退改办理')return;
 const done=db.changes.filter(x=>x.orderId===o.id&&x.effective&&x.sourceDemand?.id===d.id&&x.sourceDemand?.version===d.version);
 const covered=new Set(done.flatMap(x=>x.scope));
 d.changeIds=done.map(x=>x.id);
 d.remainingKeys=c.sourceDemand.keys.filter(key=>!covered.has(key));
 if(!d.remainingKeys.length)d.state='退改已办理';
 d.history.push({text:'原票办理成功 · '+c.id,who:'票务',time:new Date().toLocaleString('zh-CN'),basis:c.evidence});
 if(!m.save(data))throw Error('来源需求未能保存');
}
function adjustments(s){
 const {family,totals}=B.familyTotals(db,s);
 if(family.length===1&&s.versions.length<2)return '';
 const heading=facts([['累计销售',money(totals.sale,s.currency)],['累计采购',money(totals.cost,s.currency)],['累计毛利',money(totals.profit,s.currency)]]);
 const versions=family.flatMap(item=>item.versions.map(v=>({item,v})));
 const lines=versions.sort((a,b)=>(a.v.sequence||0)-(b.v.sequence||0)).map(({item,v})=>{
   const a=v.adjustment,prior=item.versions.find(x=>x.version===v.version-1);
   const before=a?.before||prior?.totals||{sale:0,cost:0};
   const delta=a?.delta||{sale:v.totals.sale-before.sale,cost:v.totals.cost-before.cost};
   return '<tr><td><a class="ab-link" href="'+settlementUrl(item.id)+'">'+E(item.id)+'</a>'+line((item.parent?'二次结算':item.kind)+' · 第 '+v.version+' 版',true)+'</td><td>'+line(money(before.sale,s.currency))+line(money(before.cost,s.currency),true)+'</td><td>'+line(money(delta.sale,s.currency))+line(money(delta.cost,s.currency),true)+'</td><td>'+line(money((a?.after||v.totals).sale,s.currency))+line(money((a?.after||v.totals).cost,s.currency),true)+'</td><td>'+line(v.by)+line(v.at,true)+'</td><td>'+line(item.internal?(item.sentVersion===v.version?'已送达':v.supplyState||item.delivery?.state||'待核对'):'客户账单')+'</td></tr>';
 });
 return section('原结算与二次结算',heading+(tab==='结算记录'?table(['来源 / 版本','上次销售 / 采购','本次增减','确认后销售 / 采购','审批人 / 时间','后续处理'],lines,[null,154,142,160,185,152],'ab-detail-table as-adjustments'):''));
}

function changeFundsText(c,customer){
 const f=customer?c.customer:c.supplier;
 const change=Number(customer?c.saleDelta:c.costDelta),amount=Number(f.amount??change);
 if(!c.effective)return change?'待业务确认':'不涉及';
 if(!amount||f.state==='不涉及')return '无需收付';
 const actions=customer?(amount<0?['待退客户','已退客户']:['待收客户补款','已收客户补款']):
   (amount<0?['待向供应商收回','已从供应商收回']:['待补付供应商','已补付供应商']);
 const status=f.state==='失败'?'失败 · ':f.state==='结果待查'?'结果待查 · ':'';
 return status+actions[f.state==='成功'?1:0]+' '+money(Math.abs(amount),c.currency);
}
function changeFunds(c){
 const side=(customer)=>{
   const f=customer?c.customer:c.supplier,delta=Number(customer?c.saleDelta:c.costDelta);
   return [customer?'客户':'供应商',(delta<0?'调减 ':delta>0?'调增 ':'无调整')+(delta?money(Math.abs(delta),c.currency):''),changeFundsText(c,customer),f.ref||'—'];
 };
 return section('客户与供应商款项',table(['往来方','本次业务增减','实际收付进度','回单 / 依据'],[side(true),side(false)].map(r=>'<tr>'+r.map(x=>'<td>'+E(x)+'</td>').join('')+'</tr>'),[96,150,null,155],'ab-detail-table ab-fund-progress'));
}
function changeProgress(c){
 if(c.state==='待航服确认')return '计调变更 · 供票价待确认';
 if(c.state==='废票未获准')return '原票仍有效';
 if(c.effective&&c.state!=='已完成')return [changeFundsText(c,true),changeFundsText(c,false)].filter(v=>v!=='无需收付').join(' · ')||'无需收付';

 if(c.state==='草稿')return '申请尚未提交';
 if(c.state==='审批中')return (B.roles[c.review?.nodes[c.review.at]]?.name||'审批人')+'审核中';
 if(c.state==='已驳回')return (c.history||[]).find(h=>h.text.startsWith('退回：'))?.text||'申请已退回';
 if(c.state==='已取消')return '原票保留，申请未生效';
 if(c.state==='已完成')return c.type==='资料更正'?'资料更正已确认，无款项变动':'业务与款项均已完成';
 const pending=(c.results||[]).filter(r=>r.state!=='成功');
 if(B.orderFee(c)&&pending.length)return pending.some(r=>r.state==='结果待查')?'费用确认结果待查':pending.some(r=>r.state==='失败')?'费用确认失败':'费用尚未确认';
 if(pending.length){
  const failed=pending.filter(r=>r.state==='失败').length,unknown=pending.filter(r=>r.state==='结果待查').length;
  return ['已确认 '+(c.results.length-pending.length)+' / '+c.results.length+' 人段',unknown?'待查 '+unknown:'',failed?'失败 '+failed:''].filter(Boolean).join(' · ');
 }
 return '业务已确认，款项未完成';
}
function changeRows(){
 const word=keyword.trim().toUpperCase(),ticket=/^\d{13}$/.test(word.replace(/[ -]/g,''))?word.replace(/[ -]/g,''):'';
 return db.changes.filter(visible).filter(c=>status==='全部'||c.state===status).filter(c=>!changeFilter||B.changeType(c.type)===changeFilter).filter(c=>{
  if(!word)return true;
  const o=B.ticketOrder(db,c.orderId);
  const scoped=o.tickets.filter(t=>c.scope.includes(B.pair(t)));
  const numbers=[...scoped.flatMap(t=>[t.ticket,B.currentTicket(db,o,t).ticket]),...(c.results||[]).flatMap(t=>[t.oldTicket,t.state==='成功'?t.newTicket:'',t.basisTicket])];
  const text=[c.id,c.orderId,o.businessNo,o.airGroup,o.productName,o.group,o.externalGroup,c.customerName,B.changeType(c.type),c.type==='ADM'?c.notice:'',c.sourceDemand?.id,c.evidence,c.newName,
   ...scoped.map(t=>o.people.find(p=>p.id===t.personId)?.name),
   ...(c.results||[]).flatMap(t=>[t.ref,t.request,...(t.attempts||[]).flatMap(a=>[a.ref,a.request])])];
  return text.join(' ').toUpperCase().includes(word)||numbers.some(n=>n&&(ticket?n.replace(/[ -]/g,'')===ticket:n.includes(word)));
 });
}

function changeList(){const cc=changeRows(),menu='<span class="dropdown table-action-more"><button type="button" class="btn btn-primary table-more-toggle" data-row-more aria-expanded="false" aria-haspopup="true">新增申请</button><span class="dropdown-menu action-dropdown-menu">'+B.types.map(t=>'<button type="button" class="dropdown-item" data-ab="new-type" data-id="'+t+'">'+t+'</button>').join('')+'</span></span>';let search=filters(['全部','待航服确认','草稿','审批中','处理中','已完成','废票未获准','已驳回','已取消']).replace(btn('查询','search'),'<select id="ab-change-type" aria-label="变更类型">'+options([['','全部类型'],...B.types],changeFilter)+'</select>'+btn('查询','search')).replace('单号 / 团号 / 客户','单号 / 客户 / 乘客 / 票号 / 回执 / ADM');shell(head('退改处理',btn('导出','export-changes')+menu)+'<div class="ab-surface">'+search+table(['退改单 / 原订单','客户 / 办理范围','变更类型','客户金额增减','采购金额增减','处理进度','操作'],cc.map(c=>{const o=B.ticketOrder(db,c.orderId),people=[...new Set(c.scope.map(k=>o.people.find(p=>p.id===k.split('|')[0])?.name).filter(Boolean))];return '<tr><td>'+line(c.id)+line(c.orderId,true)+line('内部团号 '+(window.AirDemand?.group(o)||'—'),true)+'</td><td>'+line(c.customerName)+line(B.orderFee(c)?'整单费用':people.join('、')||'未选乘客',true)+'</td><td>'+line(B.changeType(c.type))+(c.type==='ADM'&&c.notice?line(c.notice,true):'')+'</td><td>'+money(c.saleDelta,c.currency)+'</td><td>'+money(c.costDelta,c.currency)+'</td><td>'+(status==='全部'?tag(c.state):'')+line(changeProgress(c),true)+'</td><td class="ab-sticky">'+link(['草稿','已驳回','处理中','审批中','待航服确认'].includes(c.state)?'处理':'详情','change',c.id)+'</td></tr>';}),[null,180,145,140,140,210,88])+'<div class="ab-foot">共 '+cc.length+' 单</div></div>');}
function exportChanges(){const rows=[['退改单号','原订单','客户','变更类型','客户金额增减','采购金额增减','币种','主状态','ADM单号'],...changeRows().map(c=>[c.id,c.orderId,c.customerName,B.changeType(c.type),c.saleDelta,c.costDelta,c.currency,c.state,c.type==='ADM'?c.notice||'':''])];const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='航服退改处理.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}

function changeOrder(c){const o=B.ticketOrder(db,c.orderId);open('原机票订单 · '+o.id,section('客户与供票',facts([['结算客户',o.customer],['团号',o.group||'无团散票'],['供应商',o.supplier],['销售金额',money(o.sale,o.currency)],['采购成本',money(o.cost,o.currency)]]))+section('原出票记录',o.tickets.map(t=>{const l=o.legs.find(l=>l.id===t.legId);return facts([['乘客',o.people.find(p=>p.id===t.personId)?.name],['原票号',t.ticket],['原行程',l.flight+' / '+l.date+' / '+l.from+' → '+l.to],['当前票号',B.currentTicket(db,o,t).ticket]]);}).join(''))+addedOrderRecords(o),btn('返回退改单','change',c.id,true));}

function availableTickets(o,c){return B.activeTickets(db,o,c);}
function changeScopeRows(o,c){
 const available=new Set(availableTickets(o,c).map(B.pair));
 return o.tickets.map(t=>{
  const now=B.currentTicket(db,o,t),p=B.currentPerson(db,o,o.people.find(p=>p.id===t.personId)),l=o.legs.find(l=>l.id===t.legId)||{},key=B.pair(t);
  let reason=now.state!=='已出票'?now.state:!available.has(key)?'退改处理中':'';
  if(c.origin&&!c.scope.includes(key)||c.sourceDemand&&!c.sourceDemand.keys.includes(key))reason='非本次需求';
  if(c.voidParent&&!db.changes.find(x=>x.id===c.voidParent)?.scope.includes(key))reason='非原废票';
  if(c.type==='资料更正'&&!reason){
   const same=o.tickets.filter(x=>x.personId===t.personId);
   if(same.some(x=>x.state==='结果待查'))reason='有待查航段';
   else if(same.some(x=>B.currentTicket(db,o,x).state==='已出票'&&!available.has(B.pair(x))))reason='有在途退改';
  }
  const occupied=reason&&db.changes.find(x=>x.id!==c.id&&x.orderId===o.id&&B.dealing(x)&&x.scope.includes(key));
  return {occupied,key,person:t.personId,leg:t.legId,p,flight:now.changedFlight||l.flight,date:now.changedDate||l.date,from:now.changedFrom||l.from,to:now.changedTo||l.to,ticket:now.ticket,cabin:now.changedCabin||t.cabin||'经济舱',reason};
 });
}
function changeScopeTable(o,c){
 const rows=changeScopeRows(o,c),single=c.type==='加员'||!!c.origin,identity=c.type==='资料更正';
 c.scope=c.scope.filter(k=>rows.some(r=>r.key===k&&!r.reason));
 if(single)c.scope=c.scope.slice(0,1);
 if(identity&&c.scope.length){const person=c.scope[0].split('|')[0];c.scope=rows.filter(r=>r.person===person&&!r.reason).map(r=>r.key);}
 const legs=[...new Map(rows.map(r=>{r.filterLeg=[r.flight,r.date,r.from,r.to].join('|');return [r.filterLeg,[r.filterLeg,r.flight+' · '+r.date+' · '+r.from+' → '+r.to]];})).values()];
 return '<div class="ab-scope" data-mode="'+(c.type==='废票'?'void':single?'single':identity?'person':'multiple')+'">'+
  [...new Set(rows.map(r=>r.occupied).filter(Boolean))].map(x=>'<p class="ab-scope-hint">'+E('在办退改单 '+x.id+' · '+B.changeType(x.type)+' · '+x.state+' · '+changeProgress(x))+'</p>').join('')+
  '<div class="ab-scope-tools"><input type="search" id="ab-scope-search" data-scope-filter placeholder="姓名 / 证件 / 票号" aria-label="搜索办理范围"><select id="ab-scope-leg" data-scope-filter aria-label="筛选办理航段">'+options([['','全部航段'],...legs],'')+'</select>'+(['退票','改签'].includes(c.type)&&!c.origin?'<button type="button" class="ab-link" data-flight-select>航班取消 · 选本班</button>':'')+'<label class="ab-scope-selected"><input type="checkbox" id="ab-scope-selected" data-scope-filter>仅看已选</label><button type="button" class="ab-link" data-scope-action="reset">重置</button></div>'+
  '<div class="ab-scope-wrap" tabindex="0" aria-label="办理范围客票表"><table class="ab-scope-table"><colgroup><col style="width:36px"><col><col style="width:174px"><col style="width:146px"><col style="width:98px"></colgroup><thead><tr><th scope="col">'+(!single&&!identity&&c.type!=='废票'?'<input type="checkbox" id="ab-scope-all" aria-label="全选当前筛选下可办理客票">':'<span class="ab-scope-select-title">选</span>')+'</th><th scope="col">乘客 / 证件</th><th scope="col">航班 / 航段</th><th scope="col">票号 / 舱位</th><th scope="col">办理状态</th></tr></thead><tbody>'+rows.map(r=>
   '<tr data-scope-row data-ticket="'+E(r.ticket)+'" data-person="'+E(r.person)+'" data-leg="'+E(r.filterLeg)+'" data-search="'+E([r.p.name,r.p.english,r.p.docNo,r.ticket].join(' ').toLowerCase())+'" class="'+(r.reason?'ab-scope-unavailable':'')+'"><td><input type="'+(single?'radio':'checkbox')+'" name="scope" value="'+E(r.key)+'" aria-label="选择 '+E(r.p.name+' '+r.flight+' '+r.date)+'" '+(c.scope.includes(r.key)?'checked ':'')+(r.reason?'disabled':'')+'></td><td><span class="ab-scope-name" title="'+E([r.p.name,r.p.english].filter(Boolean).join(' · '))+'">'+E(r.p.name||r.p.english||'未填写姓名')+'</span><span class="ab-scope-sub" title="'+E(r.p.docNo)+'">'+E(r.p.docNo||'证件未填写')+'</span></td><td><span>'+E(r.flight+' · '+r.date)+'</span><span class="ab-scope-sub">'+E(r.from+' → '+r.to)+'</span></td><td><span>'+E(r.ticket||'—')+'</span><span class="ab-scope-sub">'+E(r.cabin)+'</span></td><td><span class="ab-scope-state '+(r.reason?'':'is-available')+'">'+E(r.reason||'可办理')+'</span></td></tr>'
  ).join('')+'</tbody></table><div class="ab-scope-empty" hidden>没有匹配的客票 <button type="button" class="ab-link" data-scope-action="reset">重置筛选</button></div></div>'+
  '<div class="ab-scope-foot"><span id="ab-scope-total"></span><span class="ab-scope-count"><span id="ab-scope-count" role="status" aria-live="polite"></span><button type="button" class="ab-link" data-scope-action="clear">清空</button></span></div>'+
  (c.origin?'<p class="ab-scope-hint">计调指定的旅客与原票</p>':c.type==='废票'?'<p class="ab-scope-hint">选择一张原票，同时核对该票全部航段。</p>':single?'<p class="ab-scope-hint">选择 1 个原票航段作为采购依据。</p>':identity?'<p class="ab-scope-hint">一次办理 1 位乘客，自动选中其全部有效航段。</p>':'')+'</div>';
}
function filterChangeScope(resetScroll=false){
 const box=$('.ab-scope');if(!box)return;
 const query=$('#ab-scope-search').value.trim().toLowerCase(),leg=$('#ab-scope-leg').value,only=$('#ab-scope-selected').checked;
 const rows=[...box.querySelectorAll('[data-scope-row]')];
 rows.forEach(r=>{const checked=r.querySelector('[name="scope"]').checked;r.hidden=!!(query&&!r.dataset.search.includes(query)||leg&&r.dataset.leg!==leg||only&&!checked);r.classList.toggle('is-selected',checked);});
 const shown=rows.filter(r=>!r.hidden),picked=rows.filter(r=>r.querySelector('[name="scope"]').checked),eligible=shown.map(r=>r.querySelector('[name="scope"]')).filter(x=>!x.disabled),all=$('#ab-scope-all');
 if(all){all.checked=eligible.length>0&&eligible.every(x=>x.checked);all.indeterminate=eligible.some(x=>x.checked)&&!all.checked;all.disabled=!eligible.length;}
 $('#ab-scope-total').textContent='共 '+new Set(rows.map(r=>r.dataset.person)).size+' 人 · '+rows.length+' 段 · 可办 '+rows.filter(r=>!r.querySelector('[name=scope]').disabled).length+' 段'+(shown.length!==rows.length?'，当前 '+shown.length+' 段':'');
 const hidden=picked.filter(r=>r.hidden).length;
 $('#ab-scope-count').textContent='已选 '+new Set(picked.map(r=>r.dataset.person)).size+' 人 · '+picked.length+' 段'+(hidden?'（'+hidden+' 段未显示）':'');
 box.querySelector('[data-scope-action="clear"]').disabled=!picked.length;
 box.querySelector('.ab-scope-empty').hidden=shown.length>0;
 if(resetScroll)box.querySelector('.ab-scope-wrap').scrollTop=0;
}
function selectChangeScope(target){
 const box=$('.ab-scope');if(!box)return;
 const checks=[...box.querySelectorAll('[name="scope"]')];
 if(target.id==='ab-scope-all')checks.filter(x=>!x.disabled&&!x.closest('tr').hidden).forEach(x=>x.checked=target.checked);
 else if(box.dataset.mode==='void'){
  const no=target.closest('tr').dataset.ticket;
  checks.forEach(x=>x.checked=!x.disabled&&x.closest('tr').dataset.ticket===no);
 }
 else if(box.dataset.mode==='person'){
  const person=target.closest('tr').dataset.person,was=editing.scope[0]?.split('|')[0],selected=target.checked;
  checks.forEach(x=>x.checked=selected&&!x.disabled&&x.closest('tr').dataset.person===person);
  if(selected&&person!==was){const o=B.order(db,editing.orderId),p=B.currentPerson(db,o,o.people.find(p=>p.id===person));for(const k of Object.keys(B.identityFields))$('#ab-change-form').elements['identity-'+k].value=p[k]||'';}
 }
 editing.scope=checks.filter(x=>x.checked).map(x=>x.value);markChangeEdit(target);filterChangeScope();recheckQuote();
}
function demoChange(c,reset=false,fillScope=true){const o=B.ticketOrder(db,c.orderId),t=availableTickets(o,c)[0],l=o.legs.find(l=>l.id===t?.legId)||o.legs[0]||{};c.type=B.changeType(c.type);if(fillScope&&!c.scope.length&&t)c.scope=[B.pair(t)];const amounts=({'退票':[-500,-400],'减员':[-500,-400],'升舱':[1200,1000],'改签':[300,220],'联运差价':[600,450],'ADM':[0,200],'其他费用调整':[-100,-80],'资料更正':[0,0],'加员':[3000,2800]})[c.type]||[0,0];if(o.id==='HF12-T30'&&c.type==='升舱')amounts.splice(0,2,1500,1200);
 if(o.id==='HF12-T30'&&c.type==='退票')amounts.splice(0,2,-1000,-800);
 if(c.type==='废票'){
  if(c.scope.length)c.scope=B.voidInfo(db,o,c.scope).scope;
  amounts.splice(0,2,'','');
 }
 const defaults={saleDelta:amounts[0],costDelta:amounts[1],reason:({'废票':'出票当日申请整票作废','退票':'客户取消本次出行','升舱':'客户申请升至商务舱','改签':'客户调整出行日期','联运差价':'增加上海至北京联运费用','ADM':'核对航司补收费用','其他费用调整':'服务费用更正','资料更正':'护照英文姓名更正'})[c.type]||'客户提出人员调整',rule:'航司费用确认规则（演示）',evidence:'费用确认单 DEMO-1018',flight:l.flight||'CA1501',date:c.type==='改签'?'2026-11-22':l.date||'2026-11-21',from:l.from||'PEK',to:l.to||'SHA',newCabin:'商务舱',connection:'上海虹桥 SHA → 北京首都 PEK',notice:'ADM-DEMO-'+c.id.slice(-7),airline:o.supplier||'中国国际航空',admDate:window.AirOrders.businessDay(),admAmount:o.id==='HF12-T30'?400:200,admReason:'票价计算差异',handling:'航服自行承担',feeItem:'服务费',scopeMode:'指定乘客航段',newName:'陈晨',newDoc:'DEMO-ADD-1018'};for(const [k,v]of Object.entries(defaults))if(reset||c[k]===undefined||c[k]===null||c[k]==='')c[k]=v;if(c.type!=='ADM')delete c.notice;
 if(!c.origin&&!c.sourceDemand&&!c.repricing&&c.type!=='ADM'&&(reset||c.evidence==='费用确认单 DEMO-1018'))c.evidence='客户授权确认件 DEMO-1018';
 if(c.type==='资料更正'){const p=o.people.find(p=>p.id===c.scope[0]?.split('|')[0])||o.people[0];c.identity=c.identity||{...B.currentPerson(db,o,p),english:'CHEN/CHEN',docType:p.docType||'护照',docNo:p.docNo||'DEMO-1018'};}B.changeAmounts(c);return c;}
function readChange(){const f=$('#ab-change-form'),v=formData(f);const c={...editing,...v,scope:[...f.querySelectorAll('[name="scope"]:checked:not(:disabled)')].map(x=>x.value)};if(c.type==='资料更正')c.identity=Object.fromEntries(Object.keys(B.identityFields).map(k=>[k,v['identity-'+k]||'']));return B.changeAmounts(c);}
function newChange(type){
 const orders=candidateOrders().filter(o=>o.state!=='已取消'&&o.tickets?.some(t=>t.ticket));
 const fee=['ADM','其他费用调整'].includes(type);
 const source=B.changeSource(db,orders,root.querySelector('#ab-keyword')?.value);
 const current=o=>availableTickets(o,{id:'new'});
 const o=source?.order||(type==='废票'&&(orders.find(o=>o.id==='HF12-V01'&&current(o).length)||
  orders.find(o=>current(o).some(t=>!B.voidInfo(db,o,[B.pair(t)]).reason))))||orders.find(o=>fee||current(o).length);
 if(!o)throw Error('暂无可办理的机票订单');
 const rows=fee?[]:current(o).filter(t=>!source?.ticket||source.scope.includes(B.pair(t)));

 const c=B.createChange(db,o,role);c.type=type;
 if(type==='其他费用调整')c.scopeMode='整单费用';
 if(source?.ticket&&!fee){
  c.scope=rows.map(B.pair);
  // 一张旧票的航段可能已分开换开，废票仍按当前一张有效票办理。
  if(type==='废票')c.scope=c.scope.slice(0,1);
 }
 changeForm(c,!!source?.ticket&&!fee);
}
function amountFields(c,estimate){
 const deltas=field('客户金额增减','saleDelta',c.saleDelta,'number',null,c.type==='ADM')+
  field('采购金额增减','costDelta',c.costDelta,'number',null,c.type==='ADM');
 const basis=(c.type==='ADM'?'':field('费用承担','bearer',c.bearer,'text',['客户','航服','供应商']))+
  field('变更原因','reason',c.reason)+field('供应商确认依据','rule',c.rule)+
  field(c.type==='ADM'?'确认单 / 附件编号':'授权 / 确认件编号','evidence',c.evidence);
 return section(estimate?'费用试算':'金额核对','<div id="ab-amount-inputs"><div class="ab-grid">'+deltas+'</div>'+
  '<p class="ab-muted">填写本次合计，调减填负数，调增填正数。下方对比变更前后的订单累计金额。</p></div>'+
  '<div id="ab-change-preview" aria-live="polite"></div>')+
  section('办理依据','<div class="ab-grid">'+basis+'</div>');
}
function priceEffect(c,before){
 const amount=(value,delta,minus,plus)=>{
  if(!B.number(delta))return '待补金额';
  const n=Number(delta),change=n===0?'无变化':(n<0?minus:plus)+' '+money(Math.abs(n),c.currency);
  return change+(B.number(value)?' ｜ '+money(value,c.currency)+' → '+money(B.round(value+n),c.currency):'');
 };
 return facts([['客户金额',amount(before.sale,c.saleDelta,'应减','应增')],['采购金额',amount(before.cost,c.costDelta,'应减','应增')],
  ['业务毛利变化',B.number(c.saleDelta)&&B.number(c.costDelta)?money(B.round(c.saleDelta-c.costDelta),c.currency):'待补金额'],
  ['办理范围',B.orderFee(c)?'整单费用':c.type==='加员'?'新增 1 位乘客':new Set(c.scope.map(k=>k.split('|')[0])).size+' 人 · '+c.scope.length+' 个乘客航段']]);
}

function changeForm(original,keepScope=db.changes.some(x=>x.id===original.id)){const c=demoChange(B.copy(original),false,!keepScope);editing=c;const o=B.ticketOrder(db,c.orderId),isNew=!db.changes.some(x=>x.id===c.id),fee=B.orderFee(c);const selectable=candidateOrders().filter(x=>x.state!=='已取消'&&x.tickets?.some(t=>t.ticket));let specific='';
 if(['改签','加员'].includes(c.type))specific=field(c.type==='加员'?'新增乘客航班':'变更后航班','flight',c.flight)+field(c.type==='加员'?'新增乘客出发日期':'变更后出发日期','date',c.date,'date')+field('出发机场','from',c.from)+field('到达机场','to',c.to);
 if(c.type==='废票')specific='<div style="grid-column:1/-1" id="ab-void-info"></div>';
 if(c.type==='升舱')specific=field('升舱后舱位','newCabin',c.newCabin,'text',['商务舱','头等舱']);
 if(c.type==='联运差价')specific=field('联运行程','connection',c.connection);
 if(c.type==='ADM')specific=field('ADM单号','notice',c.notice)+field('开单航司','airline',c.airline)+field('通知日期','admDate',c.admDate,'date')+field('补收金额','admAmount',c.admAmount,'number')+field('补收原因','admReason',c.admReason,'text',['票价计算差异','税费差异','行李费用补收','退改规则差异','其他'])+field('处理方式','handling',c.handling,'text',['挂原订单成本','向客户追收','航服自行承担']);
 if(c.type==='其他费用调整')specific=c.repricing?facts([['费用项目','票价差额']]):field('费用项目','feeItem',c.feeItem,'text',['服务费','补收服务费','团组延时费','行李费','税费','票价差额','其他收入','其他成本','其他费用'])+
  field('数量','itemQty',c.itemQty||1,'number')+field('单位','itemUnit',c.itemUnit||'次','text',['次','人','张','组','段','小时'])+
  field('发生日期','itemDate',c.itemDate||window.AirOrders.businessDay(),'date')+
  (fee&&o.purchase?field('归属采购','itemBatch',c.itemBatch,'text',['整单',...(o.purchase.parts||[o.purchase]).map((p,i)=>'采购 '+(i+1)+' · '+p.supplier+' · '+p.flight)]):'')+
  field('项目说明','itemName',c.itemName||'');
 if(c.type==='资料更正')specific=Object.entries(B.identityFields).map(([k,label])=>field('更正后'+label,'identity-'+k,c.identity?.[k],['birth','expiry'].includes(k)?'date':'text',k==='docType'?['身份证','护照','港澳通行证','其他证件']:null)).join('');
 if(c.type==='加员')specific+=field('新增乘客','newName',c.newName)+field('新增乘客证件','newDoc',c.newDoc);
 const scope=fee?(c.type==='其他费用调整'&&!c.repricing?'':facts([['费用范围','整单费用'],['结算客户',o.customer]])):changeScopeTable(o,c);
 const estimate=isNew&&!c.origin&&!c.sourceDemand&&!c.voidParent&&!c.repricing&&['退票','改签','升舱','联运差价','减员','加员'].includes(c.type);
 const title=estimate?c.type+' · 核价与申请':(c.origin?'航服核价 · ':isNew?'新增':'修改')+(c.repricing?'票前调价':c.type)+'申请';
 open(title,'<form id="ab-change-form" novalidate data-estimate="'+estimate+'">'+currentChangeOrigin(c)+'<div class="ab-grid">'+(isNew&&!(sourceOrder&&document.getElementById('air-orders-app'))&&!c.repricing&&!c.sourceDemand&&!c.voidParent?field('原机票订单','changeOrder',o.id,'text',selectable.map(x=>[x.id,x.id+' · '+x.customer])):facts([['原机票订单',o.id],['客户',o.customer]]))+(c.repricing?facts([['当前应收',money(B.effect(db,o).sale,o.currency)],['当前采购成本',money(B.effect(db,o).cost,o.currency)]]):field('变更类型','type',c.type,'text',B.types,!!c.origin||!!c.voidParent))+'</div>'+section(c.type==='加员'?'原采购依据':'办理范围',(c.type==='其他费用调整'&&!c.repricing?field('费用范围','scopeMode',c.scopeMode,'text',(o.tickets.some(t=>t.ticket)?['指定乘客航段','整单费用']:['整单费用'])):'')+scope)+(specific?section(c.type==='ADM'?'航司补收通知':c.type==='其他费用调整'?'费用内容':'变更内容','<div class="ab-grid">'+specific+'</div>'):'')+(['退票','改签'].includes(c.type)?(window.AirDemand?.eventForm?.(c)||''):'')+amountFields(c,estimate)+(c.type==='退票'?'<div class="ad-form">'+(window.AirDemand?.refundForm?.(c,o)||'')+'</div>':'')+'</form>',(estimate?'<span class="ab-quote-note">仅试算可直接关闭，不生成退改单</span>':'')+btn('保存草稿','save-change')+btn(c.origin?'确认核价并提交':'提交申请','submit-change','',true));filterChangeScope();changeFields();
 window.AirDemand?.bindChange?.($('#ab-change-form'));
 if(c.type==='其他费用调整'&&!c.repricing){
  const f=$('#ab-change-form');
  f.elements.feeItem.onchange=()=>{
   const item=f.elements.feeItem.value;
   if(item==='其他成本')f.elements.saleDelta.value=0;
   if(['其他收入','补收服务费'].includes(item))f.elements.costDelta.value=0;
   if(['服务费用更正','团组延时'].includes(f.elements.reason.value))f.elements.reason.value=item;
  };
 }
 if(estimate)$('#ab-drawer-footer [data-ab="close"]').textContent='关闭';
}
function changeFields(){
 const f=$('#ab-change-form');if(!f)return;
 const c=readChange(),o=B.ticketOrder(db,c.orderId);
 if(c.type==='ADM'){f.elements.saleDelta.value=c.saleDelta;f.elements.costDelta.value=c.costDelta;}
 if(c.type==='废票')voidFields(c,o);
 const waiting=!B.orderFee(c)&&!c.scope.length;
 $('#ab-amount-inputs').hidden=waiting;
 const preview=$('#ab-change-preview');
 const canPick=!!f.querySelector('[name=scope]:not(:disabled)');
 for(const button of $('#ab-drawer-footer').querySelectorAll('[data-ab="save-change"],[data-ab="submit-change"]'))button.disabled=waiting;
 const reminder=f.dataset.reprice?'当前范围已变更，请重新核对本次合计。':'';
 preview.innerHTML=waiting?'<p class="ab-scope-hint" role="status">待选择 · '+(canPick?'请先选择本次办理的客票航段。':'本单暂无可办理的航段，请核对原票状态或更换订单。')+'</p>':
   (reminder?'<p class="ab-scope-hint">'+reminder+'</p>':'')+priceEffect(c,B.effect(db,o));
}
function recheckQuote(){
 const f=$('#ab-change-form');if(!f)return;
 f.dataset.reprice='1';changeFields();
}

function changeResultSection(c,o){
 if(c.type==='加员')return additionResult(c);
 const results=c.results?.length?c.results:c.scope.map(key=>({key,state:c.state==='已取消'?'申请已取消':'尚未提交'}));
 const lines=results.map(t=>{
  const [pid,lid]=t.key.split('|'),p=o.people.find(x=>x.id===pid),leg=o.legs.find(x=>x.id===lid);
  const source=o.tickets.find(x=>B.pair(x)===t.key),active=source&&B.currentTicket(db,o,source);
  const before=c.originals?.find(x=>x.key===t.key),success=t.state==='成功';
  const old=t.oldTicket||active?.ticket||'不涉及';
  const current=active?(active.state==='已出票'?active.ticket:active.state):'不涉及';
  const after=!success?'—':['退票','减员','废票'].includes(c.type)?'无有效票':t.newTicket||old;
  const flight=before?.changedFlight||leg?.flight,date=before?.changedDate||leg?.date;
  const cabin=c.type==='升舱'?(before?.changedCabin||before?.cabin||source?.cabin||'原票舱位')+' → '+c.newCabin:'';
  return {person:t.key==='order'?'整单费用':p?.name||'乘客',leg:[flight,date].filter(Boolean).join(' · '),old,after,current,cabin,
   type:success?(t.ticketMode||'不涉及换票'):'—',state:t.state,ref:t.ref||'—'};
 });
 const title=B.orderFee(c)?'费用确认结果':'原票与办理结果';
 if(lines.length<2)return section(title,lines.map(t=>facts([
  ['乘客 / 航段',[t.person,t.leg].filter(Boolean).join(' / ')],['原票号',t.old],['客票处理',t.type],['当前有效票',t.current],
  ['办理后票号',t.after],['结果',t.state],['回执 / 原因',t.ref]
 ])).join('')||'<div class="ab-empty">尚未提交</div>');
 const body=lines.map(t=>'<tr><td>'+line(t.person)+line(t.leg,true)+'</td><td>'+line(t.old)+(t.cabin?line(t.cabin,true):'')+'</td>'+
  '<td>'+line(t.after)+(t.type!=='—'?line(t.type,true):'')+'</td><td>'+line(t.current)+'</td><td>'+tag(t.state)+line(t.ref,true)+'</td></tr>').join('');
 return section(title+' · '+lines.length+' 段','<div class="ab-receipt-history" tabindex="0"><table><thead><tr>'+
  '<th>乘客 / 航段</th><th>原票号'+(c.type==='升舱'?' / 舱位':'')+'</th><th>办理后票号</th><th>当前有效票</th><th>结果 / 回执</th>'+
  '</tr></thead><tbody>'+body+'</tbody></table></div>');
}

function changeBody(c){const o=B.ticketOrder(db,c.orderId);const rows=window.AirDemand?.issued(o,db).filter(t=>t.keys.some(k=>c.scope.includes(k)))||[];
 return (rows.length?window.AirDemand.ticketTable(o,rows):'')+currentChangeOrigin(c)+(window.AirDemand?.refundInfo?.(c)||'')+section('申请内容',facts([['原订单',o.id,window.AirOrders?.load().orders.some(x=>x.id===o.id)&&orderUrl(o.id)],['内部团号',window.AirDemand?.group(o)||'—'],['结算客户',c.customerName],['类型',B.changeType(c.type)],...(c.flightReason?[['办理原因',c.flightReason],['航司通知',c.flightNotice||'—']]:[]),['费用承担',c.bearer],['客户金额增减',money(c.saleDelta,c.currency)],['采购金额增减',money(c.costDelta,c.currency)],['变更原因',c.reason],['供应商依据',c.rule],[c.type==='ADM'?'确认单 / 附件':'授权 / 确认件',c.evidence],...(['改签','加员'].includes(c.type)?[['变更后行程',c.flight+' / '+c.date+' / '+c.from+' → '+c.to]]:[]),...(c.type==='加员'?[['新增乘客',c.newName],['新增乘客证件',c.newDoc]]:[])]))+(c.type==='ADM'?section('航司补收通知',facts([['ADM单号',c.notice],['开单航司',c.airline],['通知日期',c.admDate],['补收金额',money(c.admAmount,c.currency)],['补收原因',c.admReason],['处理方式',c.handling],['范围','整单费用']])):B.changeType(c.type)==='联运差价'?section('联运费用',facts([['联运行程',c.connection||'历史申请未留存'],['客票处理','费用调整，保留原客票']])):B.changeType(c.type)==='其他费用调整'?section('费用内容',facts([['费用项目',c.feeItem||'其他费用'],['办理范围',B.orderFee(c)?c.itemBatch||'整单费用':'指定乘客航段'],...(c.itemDate?[['数量',c.itemQty+c.itemUnit],['发生日期',c.itemDate],['项目说明',c.itemName||'—']]:[])])):'')+(c.type==='资料更正'?section('资料更正前后',facts(B.identityDiff(c.originalIdentity||{},c.identity||{}).map(d=>[d.label,(d.before||'未填写')+' → '+(d.after||'未填写')]))+'<p class="ab-muted">'+(c.effective?'供应商已确认更正；原出票资料保留备查。':'尚未生效，原出票资料保持。')+'</p>'):c.type==='升舱'&&c.scope.length===1?section('舱位变更',facts((c.originals||[]).map(t=>['原票 '+t.ticket,(t.changedCabin||t.cabin||'原票舱位')+' → '+c.newCabin]))):'')+changeResultSection(c,o)+(c.repricing?section('原单金额',facts([['调价结果',c.effective?'已计入原单应收及采购成本，款项随原单核对':'未生效，原单金额未变']])):changeFunds(c))+impact(c)+changeAttempts(c)+section('办理记录',history(c));}
function changeView(c){B.access(c,role);if(mode==='changes')visibleChange=c.id;let acts='';if((role==='superadmin'||role==='ticket')){if(c.state==='待航服确认')acts=btn('核对供票价','edit-change',c.id,true)+btn('取消申请','cancel-change',c.id);
 if(c.state==='废票未获准'){
   const linked=db.changes.find(x=>x.voidParent===c.id&&x.state!=='已取消');
   acts=linked?btn('查看退票','change',linked.id):btn('转退票','refund-void',c.id,true);
 }
 if(['草稿','已驳回'].includes(c.state))acts=btn('修改','edit-change',c.id)+btn('取消申请','cancel-change',c.id);if(c.state==='审批中')acts=btn('撤回','withdraw-change',c.id);if(c.state==='处理中'&&!c.effective)acts=receiptActions(c);}if(c.state==='审批中')acts+=btn('审批','review','change|'+c.id,true);open('退改单 '+c.id+' · '+c.state,changeBody(c),btn('原订单','change-order',c.id)+acts);}
function additionResult(c){const o=B.ticketOrder(db,c.orderId),a=B.addedPassenger(c),t=c.results?.[0],basis=c.originals?.[0]||o.tickets.find(t=>B.pair(t)===c.scope[0]),pid=c.scope[0]?.split('|')[0],leg=o.legs.find(l=>l.id===basis?.legId);return section('原采购依据',facts([['依据乘客',o.people.find(p=>p.id===pid)?.name||'未选择'],['依据票号',basis?.ticket||'未选择'],['依据航段',leg?leg.flight+' / '+leg.date+' / '+leg.from+' → '+leg.to:'未选择']]))+section('新增乘客与出票结果',facts([['新增乘客',a.person.name],['证件号码',a.person.docNo],['新增行程',a.leg.flight+' / '+a.leg.date+' / '+a.leg.from+' → '+a.leg.to],['客票处理','新增出票'],['新增票号',t?.newTicket||'未出票'],['办理结果',t?.state||(c.state==='已取消'?'申请已取消':'尚未提交')],['回执 / 原因',t?.ref||'—']]));}
function addedOrderRecords(o){const rows=B.additionRecords(db,o);return rows.length?section('加员出票记录',rows.map(r=>facts([['新增乘客',r.person.name],['证件号码',r.person.docNo],['新增行程',r.leg.flight+' / '+r.leg.date+' / '+r.leg.from+' → '+r.leg.to],['新增票号',r.ticket||'未出票'],['办理结果',r.state],['退改单',r.changeId]])).join('')):'';}
function cashForChange(c){
 const F=window.AirFunds;
 if(!F||!L)return {};
 const o=B.order(db,c.orderId),funds=F.load();
 F.syncOrders(funds,[o],db);
 return L.payment({db,funds},o);
}
function receiptActions(c){
 const openRows=B.receiptRows(c).length,queries=B.receiptRows(c,true).length;
 const normal=openRows?btn(B.orderFee(c)?'确认费用':'登记回执','business',c.id,true):'';
 const verify=queries?btn('查证原请求',openRows?'query-business':'business',c.id,!openRows):'';
 return verify+normal;
}
function business(c,query=!B.receiptRows(c).length){
 const rows=B.receiptRows(c,query);
 if(!rows.length)throw Error('没有需要处理的客票，请核对原退改单');
 const o=B.ticketOrder(db,c.orderId),added=c.type==='加员'?B.addedPassenger(c):null;
 const multi=rows.length>1,exchange=['改签','升舱','加员'].includes(c.type);
 const states=c.type==='废票'?[['成功','航司确认废票'],'航司拒绝','结果待查']:['成功','失败','结果待查'];
 const defaultState=query?'结果待查':'成功';
 const defaultRef='DEMO-CONFIRM-'+c.id.slice(-7);
 const receipt=(state,ref)=>field(query?'查证结果':'本次结果','state',state,'text',states)+field('回执编号 / 异常原因','ref',ref);
 const header=facts([['退改单',c.id],['变更类型',B.changeType(c.type)],['客户增减合计',money(c.saleDelta,c.currency)],['采购增减合计',money(c.costDelta,c.currency)]])+
  (added?facts([['新增乘客',added.person.name],['证件号码',added.person.docNo],['新增航段',added.leg.flight+' / '+added.leg.date+' / '+added.leg.from+' → '+added.leg.to],['原采购依据票号',c.originals?.[0]?.ticket||'—']]):'');
 const group=multi?'<div class="ab-receipt-tools">'+
  field('登记方式','receiptStyle','共用回执','text',['共用回执','分别登记'])+
  '<div data-common>'+receipt(defaultState,defaultRef)+'</div></div>':'';
 const ticketSeed=Date.now();
 const details=rows.map((t,i)=>{
  const [pid,lid]=t.key.split('|'),p=added?.person||o.people.find(x=>x.id===pid),leg=added?.leg||o.legs.find(l=>l.id===lid);
  const original=c.originals?.find(x=>x.key===t.key);
  const who=t.key==='order'?'整单费用':[p?.name,original?.changedFlight||leg?.flight,original?.changedDate||leg?.date].filter(Boolean).join(' · ');
  const last=query?'原请求 '+(t.request||t.ref)+' · '+t.ref:t.state==='失败'?'上次失败 · '+t.ref:'';
  const ticketMode=added?'新增出票':t.ticketMode==='换开新票'?'换开新票':'保留原票号';
  const ticket=exchange?field('客票处理','ticketMode',ticketMode,'text',added?['新增出票']:['保留原票号','换开新票'])+
   field(added?'新增票号':'换开新票号','newTicket',t.newTicket&&t.newTicket!==t.oldTicket?t.newTicket:'999'+String(ticketSeed+i).slice(-10)):'';
  const pick=multi?'<input type="checkbox" data-receipt-pick aria-label="选择 '+E(who+' '+t.oldTicket)+'">':'';
  return '<div class="ab-receipt-line" data-result="'+E(t.key)+'" data-request="'+E(t.request||t.ref)+'">'+
   '<label class="ab-receipt-who">'+pick+'<span>'+line(who)+(t.oldTicket?line('原票 '+t.oldTicket,true):'')+(last?line(last,true):'')+'</span></label>'+
   '<div class="ab-grid ab-receipt-fields">'+
   '<div data-individual>'+receipt(defaultState,query?t.ref:defaultRef+'-'+(c.results.indexOf(t)+1))+'</div>'+ticket+'</div></div>';
 }).join('');
 const saved=c.results.filter(t=>t.state==='成功').length,other=B.receiptRows(c,!query).length;
 const hint=(query?'沿用原请求登记查证结果。':'')+(c.type==='废票'?'本次按整张票核对 '+c.results.length+' 个航段。':
  (saved?'已成功 '+saved+' 段。':'')+(other?(query?'另有 '+other+' 段待登记。':'另有 '+other+' 段待查证。'):'')+
  (c.results.length>1?'全部成功后整笔金额生效。':''));
 const pickAll=multi?'<div class="ab-receipt-selection"><label><input type="checkbox" data-receipt-all>全选 '+rows.length+' 段</label><span role="status" id="ab-receipt-count"></span></div>':'';
 const title=query?'查证原请求':B.orderFee(c)?'登记费用确认结果':'登记供应商办理结果';
 open(title,'<form id="ab-business-form" novalidate data-query="'+query+'">'+header+
  (c.type==='退票'?field('退票日期','refundDate',window.AirDemand?.day()||new Date().toLocaleDateString('sv-SE'),'date'):'')+
  (hint?'<p class="ab-muted">'+E(hint)+'</p>':'')+group+pickAll+'<div class="ab-receipt-rows">'+details+'</div></form>',
  btn(query?'保存查证结果':'保存结果','save-business',c.id,true));
 businessFields();
}
function businessFields(){
 const form=$('#ab-business-form');if(!form)return;
 const common=form.elements.receiptStyle?.value==='共用回执',all=form.querySelector('[data-receipt-all]');
 const rows=[...form.querySelectorAll('[data-result]')];
 let n=0;
 if(all)form.querySelector('[data-common]').hidden=!common;
 rows.forEach(row=>{
  const selected=!all||row.querySelector('[data-receipt-pick]').checked;
  if(selected)n++;
  row.classList.toggle('is-picked',!!all&&selected);
  row.querySelector('[data-individual]').hidden=common;
  const mode=row.querySelector('[name="ticketMode"]'),next=row.querySelector('[name="newTicket"]');
  if(mode){
   const success=(common?form.querySelector('[data-common]'):row).querySelector('[name="state"]').value==='成功';
   mode.closest('label').hidden=!success;
   next.disabled=!success||!['换开新票','新增出票'].includes(mode.value);
   next.closest('label').hidden=next.disabled;
  }
 });
 if(all){
  all.checked=n===rows.length;all.indeterminate=n>0&&n<rows.length;
  $('#ab-receipt-count').textContent='已选 '+n+' / '+rows.length+' 段，仅保存已选客票';
  const save=$('[data-ab="save-business"]');
  save.disabled=n===0;save.textContent=(form.dataset.query==='true'?'保存查证结果':'保存结果')+'（'+n+'）';
 }
}
function selectReceipts(e){
 const form=e.target.closest('#ab-business-form');if(!form)return;
 $('#ab-drawer-error').hidden=true;
 if(e.target.matches('[data-receipt-all]')){
  form.querySelectorAll('[data-receipt-pick]').forEach(x=>x.checked=e.target.checked);
 }else if(e.target.matches('select,input:not([type="checkbox"])')){
  const pick=e.target.closest('[data-result]')?.querySelector('[data-receipt-pick]');
  if(pick)pick.checked=true;
 }
 businessFields();
}
function saveBusiness(c){
 const form=$('#ab-business-form'),query=form.dataset.query==='true';
 const common=form.elements.receiptStyle?.value==='共用回执'?form.querySelector('[data-common]'):null;
 const updates=[...form.querySelectorAll('[data-result]')].filter(row=>row.querySelector('[data-receipt-pick]')?.checked!==false).map(row=>{
  const fields=common||row,state=fields.querySelector('[name="state"]').value;
  return {key:row.dataset.result,request:row.dataset.request,state,date:form.elements.refundDate?.value,ref:fields.querySelector('[name="ref"]').value.trim(),
   newTicket:state==='成功'?row.querySelector('[name="newTicket"]:enabled')?.value.trim()||'':'',
   ticketMode:row.querySelector('[name="ticketMode"]')?.value||''};
 });
 const apply=c.type==='废票'?c.results.map(t=>({...updates[0],key:t.key,request:t.request||t.ref})):updates;
 B.recordBusiness(db,c,apply,role,query,cashForChange(c));
 persist();updateDemand(c);dirty=false;render();changeView(c);
 notify(query?'已保存原请求查证结果':'已登记 '+updates.length+(B.orderFee(c)||c.type==='废票'?' 笔结果':' 个乘客航段'));
}


function funds(c){B.access(c,role);location.href='../finance/air-funds.html?change='+encodeURIComponent(c.id);}
function approvalItems(){return [...db.settlements.filter(s=>s.review).map(s=>({kind:'settlement',o:s,node:s.review.nodes[s.review.at]})),...db.changes.filter(c=>c.review).map(o=>({kind:'change',o,node:o.review.nodes[o.review.at]}))].filter(x=>visible(x.o));}
function reviewList(){
 const source=qs.get('kind')==='settlement'&&db.settlements.find(s=>s.id===qs.get('id'));
 const change=qs.get('kind')==='change'&&db.changes.find(c=>c.id===qs.get('id'));
 const back=change?'<a class="btn btn-secondary" href="'+changesUrl(change.id)+'">返回原退改</a>':source?'<a class="btn btn-secondary" href="../finance/air-settlement.html?id='+encodeURIComponent(source.id)+'">返回原结算</a>':'';
 const rr=approvalItems().filter(x=>[x.o.id,x.kind==='change'?x.o.customerName:x.o.customer].join(' ').includes(keyword));shell(head('航服审批',back+'<a class="btn btn-secondary" href="approvals.html">返回审批中心</a>')+'<div class="ab-surface">'+filters(['全部'])+table(['申请单 / 事项','结算客户','申请人','当前节点','操作'],rr.map(x=>'<tr><td>'+line(x.o.id)+line(x.kind==='change'?'票务退改':x.o.parent?'航服二次结算':'航服结算',true)+'</td><td>'+E(x.kind==='change'?x.o.customerName:x.o.customer)+'</td><td>孙丽 · 票务经办</td><td>'+E(B.roles[x.node].name)+'</td><td class="ab-sticky">'+link((role==='superadmin'||B.roles[role].kind===x.node)?'审批':'详情','review',x.kind+'|'+x.o.id)+'</td></tr>'),[null,220,170,190,88])+'<div class="ab-foot">共 '+rr.length+' 项</div></div>');}
function settlementReview(s){
 readLedger();
 const t=L.alignment(ledger,s),m=n=>money(n,s.currency),orders=s.lines.map(l=>B.order(db,l.orderId));
 const diff=(a,b)=>B.number(a)&&B.number(b)?m(B.round(a-b)):'待核';
 const tickets=window.AirDemand?s.lines.map((l,i)=>AirDemand.ticketTable(orders[i],AirDemand.batchTickets(orders[i],l,db))).join(''):'';
 return summary(s)+checkNotice(s)+(window.AirDemand?.settlementRecords(s)||'')+tickets+(s.parent?secondSettlementAmounts(s):'')+section('结算金额与依据',facts([['结算去向',destination(s,orders)],['审批顺序',approvalPath(s)]])+
  pendingFirst(t.lines).map(({l})=>{
   const o=B.order(db,l.orderId);
   return '<div class="ab-record">'+line(o.id+' · '+procurement(o))+(l.saleChanged||l.costChanged?line('与原单存在差额　'+originalAmounts(l,s.currency)):'')+facts([['供票收入',m(l.sale)],['采购成本',m(l.cost)],
    ['销售依据',s.parent?'费用调整':l.cancellation?'取消定损':o.priceBasis||'原订单'],['采购依据',l.basis||'待补'],
    ['成本确认',l.confirmed?'已确认':'暂估'],['关联退改',l.changeIds?.join('、')||'—']])+dailyEvidence(l,s.currency)+'</div>';
  }).join(''))+section('收付款核对',facts([['实收',m(t.received)],['应收减实收',diff(t.sale,t.received)],['实付',m(t.paid)],['应付减实付',diff(t.cost,t.paid)]])+
   (s.note?line('结算说明 · '+s.note):''))+section('办理记录',history(s));
}
function reviewView(kind,o){B.access(o,role);if(!['change','settlement'].includes(kind))return;const v=o.review;const allowed=v&&(role==='superadmin'||v.nodes[v.at]===B.roles[role].kind&&v.applicant!==B.roles[role].id);const body=kind==='change'?changeBody(o):settlementReview(o);open((kind==='settlement'&&o.parent?'二次结算审批 · ':'审批 · ')+o.id,body+(allowed?section('本次意见','<textarea id="ab-opinion" aria-label="审批意见" placeholder="退回时请说明需要补充的内容">'+(kind==='change'?'已核对原订单、变更内容及费用承担':kind==='settlement'?'':'已核对本次范围、金额和依据')+'</textarea>'):'<div class="ab-notice">当前岗位不是审批节点，或申请已处理。</div>'),(kind==='settlement'?'<a class="btn btn-secondary" href="'+settlementUrl(o.id)+'">查看原结算</a>':'')+(allowed?btn('退回补充','decision',kind+'|'+o.id+'|退回')+btn('通过','decision',kind+'|'+o.id+'|通过',true):''));}
function render(){if(!root)return;if(mode==='review')reviewList();else if(mode==='changes')changeList();else if(selected){if(!root.querySelector('.as-list'))listSettlements();settlementDetail(current());}else listSettlements();}
function exportRows(){
 const grid=[['结算单','客户','结算范围','通行号、委托团号或订单','订单明细','收款方式','业务及缺口','币种','状态','出发日期','回团日期','交易日期','应收','当前实收','应付','当前实付','预计毛利','确认毛利','内部推送'],...results.map(row=>{
 const {s,t}=row;return [s?.id||'',row.customer,scopeName(row.scope),row.scope.ref,row.ids.join('、'),row.terms,(row.displayReasons||row.reason).join('、'),row.currency,row.state,row.start,row.end,row.trade.join('、'),t.sale??'待核',t.received,t.cost??'待核',t.paid,t.profit??'待核',t.confirmedProfit??'待确认',s?.delivery?.state||''];
 })];const blob=new Blob(['\ufeff'+grid.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='航服结算.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
function findChange(id){const c=db.changes.find(c=>c.id===id);if(!c)throw Error('退改单不存在');B.access(c,role);return c;}
function formData(form){return Object.fromEntries(new FormData(form).entries());}
function done(msg){persist();if(mode!=='settlement'||!selected)close(true);render();notify(msg);}
document.addEventListener('click',e=>{const el=e.target.closest('[data-ab]');if(!el)return;e.preventDefault();e.stopPropagation();const a=el.dataset.ab,id=el.dataset.id||'';try{switch(a){case 'close':close();break;case 'confirm-cancel':resolveConfirmation(false);break;case 'confirm-ok':resolveConfirmation(true);break;case 'search':keyword=root.querySelector('#ab-keyword').value.trim();changeFilter=root.querySelector('#ab-change-type')?.value||'';render();break;case 'reset':keyword='';changeFilter='';status='全部';render();break;case 'status':status=id;render();break;case 'export':exportRows();break;case 'export-changes':exportChanges();break;case 'refund-void':changeForm(B.refundFromVoid(db,findChange(id),role),true);break;
case 'normal-refund':{const c=readChange();c.type='退票';changeForm(demoChange(c,true,false),true);break;}
case 'new-type':newChange(id);break;case 'ledger-search':{
 checkedScopes.clear();
 const values=Object.fromEntries([...root.querySelectorAll('#as-search [name]')].map(el=>[el.name,el.value.trim()]));
 const globalSearch=query.view==='due'&&values.keyword&&values.keyword!==query.keyword;
 query={view:query.view,unit:globalSearch?undefined:query.unit,...values};render();replaceView();break;
}
case 'ledger-unit':case 'ledger-view':{
 checkedScopes.clear();
 const view=a==='ledger-unit'?'due':id;
 if(a==='ledger-unit'){
   lastDueUnit=id;
   try{sessionStorage.setItem('air-last-due-unit',id);}catch(_){}
  }
  query={...(view===query.view?query:{keyword:query.keyword}),view,unit:view==='due'?lastDueUnit:''};
 replaceView();render();break;
}
case 'ledger-reset':checkedScopes.clear();query={view:query.view,unit:query.view==='due'?query.unit:''};replaceView();render();break;
case 'ledger-start':prepare(results[Number(id)].ids);break;
case 'batch-preview':previewBatch();break;
case 'batch-submit':submitBatch();break;
case 'batch-check':checkBatchRow(Number(id));break;
case 'send':sendDrawer(current());break;
case 'send-confirm':send(current());break;
case 'back':close();break;case 'tab':tab=id;render();break;case 'resume':close(true);case 'settlement':selected=id;tab='结算总览';replaceView();render();break;case 'order-view':{const o=B.order(db,id);sourceOrder=o;const payment=ledger&&L?L.payment(ledger,o):null;open('机票订单 · '+o.id,section('客户与供票',facts([['客户',o.customer],[scopeName(B.scopeOf(o)),scopeRef(B.scopeOf(o))],['原销售价',money(o.sale,o.currency)],['服务费',money(o.service||0,o.currency)],['销售依据',o.priceBasis||'待核'],['采购来源',procurement(o)],['原采购金额',money(o.cost,o.currency)],['采购依据',o.cancellation?.basis||o.importCostReview?.basis||o.costBasis||'待核']]))+(payment?section('采购付款',facts([['当前实付',money(payment.paid,o.currency)],['付款回单',payment.paymentRefs.join('、')||'暂无逐笔回单']])+(mode==='settlement'?'':'<a class="ab-link" href="../finance/air-funds.html?tab=付款办理&keyword='+encodeURIComponent(o.id)+'">查看付款依据</a>')):'')+section('原票明细',o.tickets.map(t=>facts([['乘客',o.people.find(p=>p.id===t.personId)?.name],['原票号',t.ticket],['当前票号',B.currentTicket(db,o,t).ticket],['当前结果',B.currentTicket(db,o,t).state]])).join('')),(role==='superadmin'||role==='ticket')?btn('发起退改','new-change',o.id,true):'');break;}case 'refresh-settlement':readLedger();B.refreshSettlement(db,current(),role);L.updateCash(ledger,current());done('已更新生效退改及实际款项');break;case 'create-settlement':{const group=$('[name="ab-order"]:checked')?.closest('.as-group');if(group)prepare([...group.querySelectorAll('[data-included]')].map(x=>x.dataset.included));break;}case 'edit-settlement':editSettlement(current());break;case 'save-settlement':case 'save-submit':saveCheck(a==='save-submit');break;
case 'submit-settlement':syncActualFunds(current());B.submitSettlement(db,current(),role);done('已提交审批');break;case 'withdraw-settlement':B.cancel(current(),role,true);done('已撤回');break;case 'void-settlement':confirm('作废此结算草稿？',()=>{B.cancel(current(),role);done('已作废');});break;
case 'second-settlement':openSecondSettlement(id);break;
case 'new-change':{const o=sourceOrder||B.order(db,id);B.ensureOrder(db,o);changeForm(B.createChange(db,o,role));break;}case 'source-settlement':location.href=sourceOrder?'../finance/air-settlement.html?order='+encodeURIComponent(sourceOrder.id):settlementUrl('');break;case 'change':changeView(findChange(id));break;case 'change-order':changeOrder(findChange(id));break;case 'edit-change':changeForm(findChange(id));break;case 'save-change':case 'submit-change':{editing=demoChange(readChange(),false,false); editing.financeOnly=editing.type==='退票';const c=B.saveChange(db,editing,role,a==='submit-change');persist();dirty=false;render();changeView(c);notify(a==='submit-change'?'退改已提交审批':'草稿已保存');break;}case 'withdraw-change':B.cancel(findChange(id),role,true);done('已撤回退改');break;case 'cancel-change':confirm('取消此退改申请？',()=>{B.cancel(findChange(id),role);done('申请已取消');});break;case 'business':business(findChange(id));break;
case 'query-business':business(findChange(id),true);break;
case 'save-business':saveBusiness(findChange(id));break;
case 'funds':funds(findChange(id));break;case 'review':{const [kind,cid]=id.split('|'),o=(kind==='change'?db.changes:db.settlements).find(x=>x.id===cid);reviewView(kind,o);break;}case 'decision':{const [kind,cid,decision]=id.split('|');if(kind==='settlement'&&decision==='通过'){readLedger();const source=db.settlements.find(s=>s.id===cid);if(ledger)L.updateCash(ledger,source);}
 const opinion=$('#ab-opinion').value.trim();
 if(kind==='settlement'&&decision==='退回'&&!opinion)throw Error('请填写退回原因');
 B.review(db,kind,cid,decision,opinion||(kind==='settlement'&&decision==='通过'?'同意本次结算':''),role);done(decision==='通过'?'审批结果已保存':'已退回申请人补充');break;}}}catch(err){failure(err.message);}},true);
layer.addEventListener('click',e=>{
 const action=e.target.closest('[data-scope-action]')?.dataset.scopeAction;if(!action)return;
 e.preventDefault();
 if(action==='reset'){$('#ab-scope-search').value='';$('#ab-scope-leg').value='';$('#ab-scope-selected').checked=false;filterChangeScope(true);}
 if(action==='clear'){$('.ab-scope').querySelectorAll('[name="scope"]').forEach(x=>x.checked=false);editing.scope=[];markChangeEdit(e.target);filterChangeScope();changeFields();}
});
// 试算时只动范围、航段和金额，不弹保存询问。已填办理依据或正在改正式单据时保留原提示。
function markChangeEdit(target){
 const estimating=$('#ab-change-form')?.dataset.estimate==='true';
 if(!estimating||['evidence','reason','rule','bearer','newName','newDoc'].includes(target.name))dirty=true;
}
layer.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[data-scope-filter]'))e.preventDefault();});
layer.addEventListener('input',e=>{
 if(e.target.closest('.as-find'))return;
 if(e.target.closest('#ab-business-form')){dirty=true;if(e.target.type==='text')selectReceipts(e);return;}
 if(e.target.closest('#as-choices')||e.target.id==='as-find')return;if(e.target.matches('[data-scope-filter]')){filterChangeScope(true);return;}if(e.target.name==='scope'||e.target.id==='ab-scope-all')return;markChangeEdit(e.target);if(['saleDelta','costDelta'].includes(e.target.name)&&e.target.form)delete e.target.form.dataset.reprice;changeFields();});layer.addEventListener('change',e=>{if(e.target.closest('.as-find'))return;if(e.target.closest('#as-choices')||e.target.id==='as-find')return;if(e.target.matches('[data-scope-filter]')){filterChangeScope(true);return;}if(e.target.name==='scope'||e.target.id==='ab-scope-all'){selectChangeScope(e.target);return;}markChangeEdit(e.target);const f=$('#ab-change-form');if(f){if(e.target.name==='type'){const c=readChange();c.identity=null;changeForm(demoChange(c,true,false),!B.orderFee(editing));recheckQuote();markChangeEdit(e.target);}else if(e.target.name==='changeOrder'){const o=candidateOrders().find(o=>o.id===e.target.value);B.ensureOrder(db,o);const c=B.createChange(db,o,role);c.type=f.elements.type.value;if(c.type==='其他费用调整')c.scopeMode='整单费用';changeForm(c);recheckQuote();markChangeEdit(e.target);}else if(e.target.name==='scopeMode'){const c=readChange();changeForm(c,!B.orderFee(editing));recheckQuote();dirty=true;}else {if(e.target.name==='bearer'&&f.elements.type.value==='其他费用调整'&&e.target.value==='航服')f.elements.saleDelta.value='0';changeFields();}}selectReceipts(e);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#ab-drawer').classList.contains('show')){e.preventDefault();if(dialogAction)resolveConfirmation(false);else close();}});
document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(dirty&&a){e.preventDefault();e.stopImmediatePropagation();confirm('当前内容未保存，确认离开吗？',()=>{dirty=false;location.href=a.href;});}},true);
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
window.AirBusinessViews={startRepricing(o){
 if(!o.supplierConfirmed||o.type!=='BSP散票'||o.state!=='待出票')throw Error('仅已确认且未出票的散客订单可申请调价');
 sourceOrder=o;db=B.load();B.ensureOrder(db,o);
 const c=B.createChange(db,o,role);
 Object.assign(c,{type:'其他费用调整',scopeMode:'整单费用',feeItem:'票价差额',repricing:true,reason:'客户确认调整票价',rule:'供应商更新报价（演示）',
   evidence:'调价确认记录 '+o.id,saleDelta:100,costDelta:80});
 changeForm(c,true);
},startOrderFee(o){
 sourceOrder=o;db=B.load();B.ensureOrder(db,o);
 const c=B.createChange(db,o,role);
 Object.assign(c,{type:'其他费用调整',scopeMode:'整单费用',feeItem:'团组延时费',reason:'团组延时',saleDelta:200,costDelta:0,rule:'客户确认的延时安排'});
 changeForm(c,true);
},startOrderChange(o){sourceOrder=o;db=B.load();B.ensureOrder(db,o);changeForm(B.createChange(db,o,role));},startChange(o,pid,type,demand){if((role!=='superadmin'&&role!=='ticket'))throw Error('仅票务可发起变更');sourceOrder=o;db=B.load();B.ensureOrder(db,o);const c=B.createChange(db,o,role);c.type=type;
const tickets=B.activeTickets(db,o).filter(t=>t.personId===pid&&(!demand||demand.legIds.includes(t.legId)));
if(!tickets.length)throw Error('本次原票已变更或正在办理，请先核对原退改');c.scope=(type==='升舱'?tickets.slice(0,1):tickets).map(B.pair);const p=o.people.find(p=>p.id===pid);c.identity=B.currentPerson(db,o,p);const l=o.legs.find(l=>l.id===tickets[0]?.legId);if(l)Object.assign(c,{flight:l.flight,date:l.date,from:l.from,to:l.to});if(demand){c.sourceDemand=demand.sourceDemand;c.reason=demand.reason;c.scope=c.scope.filter(pair=>demand.legIds.includes(pair.split('|')[1]));const selected=o.legs.find(l=>demand.legIds.includes(l.id));if(selected)Object.assign(c,{date:demand.dates[selected.id]||selected.date,flight:selected.flight,from:selected.from,to:selected.to});}changeForm(c);},orderSection(o,roleName,kind){sourceOrder=o;db=B.load();const allowed=(roleName==='superadmin'||roleName==='ticket');if(kind==='changes'){const cc=db.changes.filter(c=>c.orderId===o.id);return '<section class="ab-app">'+section('退改申请',allowed?((B.activeTickets(db,o).length?btn('发起退改','new-change',o.id,true):'<span class="ab-muted">本单暂无可办理退改的已出票记录</span>')+' <a class="btn btn-secondary" href="'+changesUrl('')+'">集中处理</a>'):'')+cc.map(c=>'<div class="ab-record">'+line(c.id+' · '+c.type+' · '+c.state)+line('客户增减 '+money(c.saleDelta,c.currency),true)+(allowed?link('详情','change',c.id):'')+'</div>').join('')+(cc.length?'':'<div class="ab-empty">暂无退改申请</div>')+'</section>';}const ss=db.settlements.filter(s=>s.lines.some(l=>l.orderId===o.id));return '<section class="ab-app">'+section('航服结算',ss.map(s=>'<div class="ab-record">'+line(s.id+' · '+s.state)+(allowed?'<a href="'+settlementUrl(s.id)+'">查看结算</a>':'')+'</div>').join('')||'<div class="ab-empty">尚未提交结算</div>')+(allowed?'<a class="btn btn-secondary" href="'+settlementUrl('')+'">结算办理</a>':'')+'</section>';}};
if(mode==='settlement'||mode==='changes')window.addEventListener('pageshow',e=>{
 if(!e.persisted||dirty)return;
 db=B.load();readLedger();render();
});
if(root){try{if(mode==='settlement'&&qs.get('id')){
 readLedger();selected=qs.get('id');if(!current())throw Error('未找到原结算，请核对单号');
 if(query.unit===undefined)query.unit=B.scopeOf(B.order(db,current().lines[0].orderId)).unit;
 if(!qs.has('view')&&['已结算','已作废'].includes(current().state))query.view='records';
}render();if(mode==='settlement'&&!selected&&(qs.has('teamOrder')||qs.has('order')))enterOrders([...qs.getAll('teamOrder'),...qs.getAll('order')]);if(qs.get('change'))funds(findChange(qs.get('change')));else if(mode==='changes'&&qs.get('id'))changeView(findChange(qs.get('id')));else if(mode==='review'&&qs.get('id')){const kind=qs.get('kind')||'settlement';const o=(kind==='change'?db.changes:db.settlements).find(x=>x.id===qs.get('id'));if(o)reviewView(kind,o);}}catch(e){selected=null;render();failure(e.message);}}
})();
