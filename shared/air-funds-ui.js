(function(){
'use strict';
const F=window.AirFunds;if(!F)return;const q=new URLSearchParams(location.search),approval=location.pathname.endsWith('/approvals.html'),source=!!document.querySelector('#air-orders-app');let root=document.querySelector('#air-funds-app');
if(approval&&q.get('business')!=='airfunds'){const bar=document.querySelector('#approvalHeadPanel .list-page-head');if(bar){const a=document.createElement('a');a.className='btn btn-secondary';a.href='approvals.html?business=airfunds';a.textContent='航服资金审批';bar.append(a);}return;}
if(approval){document.querySelectorAll('#approvalHeadPanel,.approvals-list-surface').forEach(x=>x.hidden=true);root=document.createElement('main');root.id='air-funds-app';document.querySelector('#approvalHeadPanel').after(root);}if(!root&&!source)return;
let db=F.load(),bdb=window.AirBusiness?.load();F.syncSettlementOrders(db,window.AirOrders?.load().orders||[],bdb);if(window.AirChangeFunds&&bdb){window.AirChangeFunds.examples(db,bdb);F.save(db);window.AirBusiness.save(bdb);}let role='superadmin';let tab=(q.get('tab')==='收款认领'?'到账认款':q.get('tab'))||'收款申请',filters={},dirty=false,current=null,confirmFn=null,payment=q.get('pay')||'',sourceOrder=null,exportData=[],accountResume=null,receivableFilter={keyword:q.get('settlement')||q.get('keyword')||'',status:q.has('settlement')?'':'未收齐'},receivableSelected=new Set(),receivableRows=[];
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),m=(n,c='CNY')=>n===null||!Number.isFinite(Number(n))?'待确认':(c==='CNY'?'¥':c+' ')+Number(n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}),ln=(s,weak=false)=>'<span class="ab-line'+(weak?' ab-muted':'')+'">'+E(s)+'</span>';
const opts=(a,v)=>a.map(x=>{const [k,t]=Array.isArray(x)?x:[x,x];return '<option value="'+E(k)+'" '+(String(v)===String(k)?'selected':'')+'>'+E(t)+'</option>';}).join('');
const btn=(t,a,n='',p=false)=>'<button type="button" class="btn '+(p?'btn-primary':'btn-secondary')+'" data-af="'+a+'" data-id="'+E(n)+'">'+E(t)+'</button>',link=(t,a,n='')=>'<button type="button" class="ab-link" data-af="'+a+'" data-id="'+E(n)+'">'+E(t)+'</button>';
const field=(t,n,v='',type='text',options=null,readonly=false)=>'<label class="ab-field"><span>'+E(t)+'</span>'+(options?'<select name="'+n+'" '+(readonly?'disabled':'')+'>'+opts(options,v)+'</select>':'<input name="'+n+'" type="'+type+'" value="'+E(v)+'" '+(readonly?'readonly':'')+(type==='number'?' step="0.01" min="0"':'')+'>')+'</label>';
const grid=s=>'<div class="ab-grid">'+s+'</div>',section=(t,s)=>'<section class="ab-section"><h2>'+E(t)+'</h2>'+s+'</section>',facts=a=>'<dl class="ab-facts">'+a.map(([k,v])=>'<div><dt>'+E(k)+'</dt><dd>'+E(v??'—')+'</dd></div>').join('')+'</dl>',tag=s=>'<span class="tag '+(/完成|已确认|收齐|正常|批准|已分配|已结清/.test(s)?'tag-green':/失败|退回|失效|过期/.test(s)?'tag-red':'tag-orange')+'">'+E(s)+'</span>';
const see=x=>(role==='superadmin'||x.company===F.roles[role].company),orders=()=>db.orders.filter(see),find=(type,id)=>{const x=F.get(db,type,id);F.access(x,role);return x;};
const path=(params='')=>'../finance/air-funds.html'+(params?'?'+params:''),reviewPath=(type,id)=>'../approval/approvals.html?business=airfunds&type='+type+'&id='+encodeURIComponent(id);
const a=(t,url)=>'<a class="btn btn-secondary" href="'+E(url)+'">'+E(t)+'</a>';
function monthlyLink(){
 return '按合同汇款';
}
function history(x){return '<ul class="ab-history">'+(x.history||[]).map(h=>'<li>'+ln(h.text)+ln(h.time+' · '+h.who,true)+'</li>').join('')+'</ul>';}
function persist(){if(window.AirChangeFunds&&bdb){window.AirChangeFunds.refresh(db,bdb);if(!window.AirBusiness.save(bdb))throw Error('退改结果未能保存');}if(!F.save(db))throw Error('当前浏览器未允许保存，请保留本页');window.dispatchEvent(new CustomEvent('air-funds-updated'));}
const layer=document.createElement('div');layer.className='ab-layer af-layer';layer.innerHTML='<div id="af-drawer" class="modal-overlay drawer-overlay" data-static="true" data-drawer-title-ready="true" aria-hidden="true"><div class="modal drawer-modal" role="dialog" aria-modal="true" aria-labelledby="af-title"><div class="modal-header"><h2 id="af-title" class="modal-title"></h2><button class="modal-close" data-layer-close-ready="true" data-af="close" aria-label="关闭">×</button></div><div class="modal-body"><div id="af-body"></div><div id="af-error" class="ab-error" role="alert" hidden></div></div><div class="modal-footer" id="af-footer"></div></div></div><div id="af-confirm" class="modal-overlay" data-static="true" data-drawer-title-ready="true"><div class="modal modal-sm modal-confirm" role="dialog" aria-modal="true" aria-labelledby="af-confirm-title"><div class="modal-header"><h2 id="af-confirm-title">确认操作</h2></div><div class="modal-body" id="af-confirm-text"></div><div class="modal-footer">'+btn('取消','confirm-cancel')+btn('确认','confirm-yes','',true)+'</div></div></div><div class="ab-toast" id="af-toast" role="status" hidden></div>';document.body.append(layer);const $=s=>layer.querySelector(s),val=n=>layer.querySelector('[name="'+n+'"]')?.value||'';
function notify(s){$('#af-toast').textContent=s;$('#af-toast').hidden=false;setTimeout(()=>$('#af-toast').hidden=true,4000);}
function fail(e){const el=$('#af-drawer').classList.contains('show')?$('#af-error'):root?.querySelector('#af-page-error');if(el){el.textContent=e;el.hidden=false;el.scrollIntoView({block:'nearest'});}else notify(e);}
function open(t,body,foot='',context=null){$('#af-drawer .drawer-modal').classList.remove('af-payment-drawer','af-income-drawer','af-collection-drawer','af-advance-drawer','af-due-drawer');const dueOrigin=t!=='待收订单'&&(context?.dueOrigin||current?.dueOrigin);current=context;if(['payable','new-request','account','payment-record','payment-review','payment-execution'].includes(context?.kind))$('#af-drawer .drawer-modal').classList.add('af-payment-drawer');if(dueOrigin){current=current||{};current.dueOrigin=true;foot=btn('返回待收订单','due-back')+foot;}dirty=false;$('#af-title').textContent=t;$('#af-body').innerHTML=body;$('#af-drawer .modal-body').scrollTop=0;$('#af-footer').innerHTML=btn('关闭','close')+foot;$('#af-error').hidden=true;const d=$('#af-drawer');d.classList.add('show');d.setAttribute('aria-hidden','false');window.caesarUI?.syncDrawerTitle(d,{title:t});d.querySelector('.modal-close').focus();}
function confirm(text,fn){confirmFn=fn;$('#af-confirm-text').textContent=text;$('#af-confirm').classList.add('show');$('#af-confirm').setAttribute('aria-hidden','false');$('#af-confirm [data-af=confirm-cancel]').focus();}
function close(force=false){if(dirty&&!force)return confirm('当前内容未保存，确认离开吗？',()=>close(true));dirty=false;$('#af-drawer').classList.remove('show');$('#af-drawer').setAttribute('aria-hidden','true');current=null;}
function done(t){persist();close(true);render();notify(t);}
function table(headers,rows,widths,detail=false){const detailOps=detail&&headers.at(-1)==='操作';return '<div class="table-wrap ab-table-wrap" tabindex="0"><table class="ab-table '+(detail?'af-detail-table'+(detailOps?' af-detail-ops':''):'af-table')+'"><colgroup>'+widths.map(w=>'<col'+(w?' width="'+w+'"':'')+'>').join('')+'</colgroup><thead><tr>'+headers.map((h,i)=>'<th'+(!detail&&i===headers.length-1?' class="af-sticky"':'')+'>'+E(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>'+(rows.length?'':'<div class="ab-empty">当前范围暂无记录</div>')+'</div>';}
const fundTabs=['收款申请','到账认款','客户预收','客户退款','付款办理','平台预付'];
if(root&&!approval){
 if(!fundTabs.includes(tab))tab=fundTabs[0];
 if(q.has('purchase')||q.has('request')||q.has('source'))tab='付款办理';
 else if(q.has('platform'))tab='平台预付';
 else if(q.has('advance'))tab='客户预收';
 else if(q.has('receipt'))tab='到账认款';
 else if(q.has('refund')||q.has('change'))tab='客户退款';
 if(tab!=='付款办理'||q.get('view')==='requests')filters[tab]=Object.fromEntries(['keyword','currency','status','method','account','from','to','balance','schedule'].map(k=>[k,q.get(k)||'']));
}
function syncRoute(changed=false){
 if(!root||approval||source||payment)return;
 const u=new URL(location.href);
 if(changed)for(const key of ['advanceOrder','payOrder','part','lossOrder','receipt','purchase','source','request','refund','advance','collection','collect','change','order','due','credits','platform','view','settlement'])u.searchParams.delete(key);
 if(tab!==fundTabs[0]||u.searchParams.has('tab'))u.searchParams.set('tab',tab);
 const payable=tab==='付款办理'&&AP;
 if(changed&&payable&&AP.mode()==='requests')u.searchParams.set('view','requests');
 const selected=payable&&AP.mode()==='due'?AP.params():filters[tab];
 if(changed)for(const key of ['keyword','currency','status','method','account','from','to','balance','schedule','company','kind','state','due']){
  const value=selected?.[key];value?u.searchParams.set(key,value):u.searchParams.delete(key);
 }
 document.title=(['付款办理','平台预付'].includes(tab)?'付款与预付':'收款与退款')+' - 凯撒旅游';
 if(u.href!==location.href){window.history.replaceState(window.history.state,'',u);window.caesarSyncAirRoute?.();}
}
function filter(rows){const f=filters[tab]||{};return rows.filter(x=>{
 const refs=tab==='收款申请'?F.collectionReceipts(db,x).flatMap(r=>[r.id,r.ref]):
  tab==='到账认款'?db.claims.filter(c=>c.receipt===x.id).flatMap(c=>[c.id,c.collectionId,...c.lines.map(l=>l.orderId)]):
  tab==='客户预收'?x.receipts.flatMap(({receipt:r})=>[r.id,r.ref,r.sourceOrderId,r.airGroup,r.internalGroup,r.externalGroup]):[];
 for(const id of [x.orderId,x.sourceOrderId,...(x.lines||[]).map(l=>l.orderId),...refs].filter(Boolean)){
   const o=db.orders.find(t=>t.id===id);
   if(o)refs.push(o.airGroup,o.group,o.externalGroup,o.productName);
 }
 const orig=x.receipt&&db.receipts.find(r=>r.id===x.receipt);
 if(orig)refs.push(orig.sourceOrderId,orig.airGroup,orig.internalGroup,orig.externalGroup);
 const text=[...refs,x.collectionId,x.receipt,x.originalRef,x.agreement,x.node,x.group,x.account,...(x.executions||[]).map(e=>e.ref),x.id,x.company,x.customer,x.payer,x.supplier,x.name,x.orderId,x.billId,x.source,x.ref,x.summary,...(x.lines||[]).map(l=>l.orderId)].join(' '),day=x.date||x.createdDate||'';
 return (!f.keyword||text.toLowerCase().includes(f.keyword.toLowerCase()))&&(!f.currency||x.currency===f.currency)&&(!f.status||x.state===f.status)&&(!f.balance||(f.balance==='有可用余额'?x.available>0:f.balance==='有处理中款项'?x.claimPending+x.refundPending>0:x.available===0))&&(!f.method||x.method===f.method)&&(!f.account||x.collectionAccount?.id===f.account)&&(!f.from||day>=f.from)&&(!f.to||day<=f.to);
});}
function filterBar(states){if(tab==='客户预收'){const f=filters[tab]||{};return '<div class="filter-card filter-card-compact ab-filter"><input id="af-search" aria-label="客户或收款公司" placeholder="客户 / 团号 / 订单 / 银行流水" value="'+E(f.keyword||'')+'"><select id="af-currency" aria-label="币种">'+opts([['','全部币种'],'CNY','USD','EUR'],f.currency)+'</select><select id="af-balance" aria-label="余额范围">'+opts([['','全部余额'],'有可用余额','有处理中款项','无可用余额'],f.balance)+'</select>'+btn('查询','search')+btn('重置','reset')+'</div>';}if(tab==='收款申请')states=db.links.filter(see).map(p=>F.collectionProgress(db,p).status);if(tab==='到账认款')states=db.receipts.filter(see).map(r=>F.receiptStatus(db,r));const f=filters[tab]||{},income=['收款申请','到账认款'].includes(tab);return '<div class="filter-card filter-card-compact ab-filter"><input id="af-search" aria-label="单号、客户或流水号" placeholder="单号 / 客户 / 流水号" value="'+E(f.keyword||'')+'"><select id="af-currency" aria-label="币种">'+opts([['','全部币种'],'CNY','USD','EUR'],f.currency)+'</select><select id="af-status" aria-label="状态">'+opts([['','全部状态'],...new Set([...states,...(f.status?[f.status]:[])])],f.status)+'</select>'+
 (tab==='客户退款'?'<select id="af-schedule" aria-label="退款安排">'+opts([['','全部退款安排'],'未到期','到期待办','部分完成','已退清'],f.schedule)+'</select>':'')+
 (tab==='收款申请'?'<select id="af-method"  aria-label="收款方式">'+opts([['','全部收款方式'],'公账转账'],f.method)+'</select>':'')+
 (tab==='到账认款'?'<select id="af-account" aria-label="收款账户">'+opts([['','全部收款账户'],...F.collectionAccounts().map(a=>[a.id,a.bank+' · '+a.number])],f.account)+'</select>':'')+
 (income?'<input type="date" name="from" id="af-from" aria-label="'+(tab==='收款申请'?'申请':'到账')+'开始日期" value="'+E(f.from||'')+'"><span>至</span><input type="date" name="to" id="af-to" aria-label="结束日期" value="'+E(f.to||'')+'">':'')+btn('查询','search')+btn('重置','reset')+'</div>';}
function head(t,actions='',back=false){return '<header class="'+(back?'page-workbar':'list-page-head')+' ab-head"><div class="ab-title">'+(back?link('返回','back'):'')+'<h1>'+E(t)+'</h1></div><div class="ab-actions">'+actions+'</div></header>';}
function shell(s){if(root){root.classList.add('ab-app','af-app');root.innerHTML=window.AirList.html(s+'<div id="af-page-error" class="ab-error" role="alert" hidden></div>');}}
function render(){if(!root)return;if(payment)return paymentPage(payment);if(approval)return approvalList();F.invalidateLinks(db);let actions=(['付款办理','平台预付'].includes(tab)?'':btn('客户条款','credits'))+btn('导出','export'),body='',rows=[];

if(tab==='收款申请'){
 actions+=btn('待收订单','due-list')+btn('申请收款','new-link','',true);
 rows=filter(db.links.filter(see).map(p=>{const progress=F.collectionProgress(db,p);return {...p,progress,state:progress.status,amount:F.sum(p.lines.map(l=>l.amount)),createdDate:p.createdDate||''};}));
 body=table(['申请单 / 客户','关联订单 / 节点','申请金额','已认款 / 尚缺来款','收款方式','申请日 / 有效期','币种','状态','操作'],rows.map(r=>'<tr><td>'+ln(r.id)+ln(r.customer,true)+'</td><td>'+ln(r.lines.length===1?r.lines[0].orderId:r.lines.length+' 笔订单')+ln(r.billId||r.node||'票款',true)+'</td><td>'+m(r.amount,r.currency)+'</td><td>'+ln(m(r.received,r.currency))+ln((['已关闭','已过期','已失效'].includes(r.state)?'未认 ':'尚缺 ')+m(r.progress.missing,r.currency),true)+
 (r.progress.pending+r.progress.free?ln('待认 '+m(r.progress.pending+r.progress.free,r.currency),true):'')+'</td><td>'+E(r.method||'支付链接')+'</td><td>'+ln(r.createdDate||'历史未留存')+ln(r.until?new Date(r.until).toLocaleString('zh-CN',{hour12:false}):'公账转账无链接有效期',true)+'</td><td>'+E(r.currency)+'</td><td>'+tag(r.state)+'</td><td class="af-sticky">'+link('详情','pay',r.id)+'</td></tr>'),[null,180,130,155,105,185,75,105,88]);
}
if(tab==='到账认款'){
 actions+=btn('登记到账','new-receipt','',true);
 rows=filter(db.receipts.filter(see).map(r=>({...r,parts:F.receiptBreakdown(db,r),state:F.receiptStatus(db,r)})));
 body=table(['到账单 / 银行流水','付款方 / 结算客户','收款账户','到账 / 已认款','可处理余额','到账日期','币种','状态','操作'],rows.map(r=>'<tr><td>'+ln(r.id)+ln(r.ref,true)+(r.sourceOrderId?originalOrder(r.sourceOrderId):'')+'</td><td>'+ln(r.payer)+ln(r.customer||'客户待确认',true)+'</td><td>'+ln(r.collectionAccount?.bank||'历史未留存')+ln(r.collectionAccount?.number||'—',true)+'</td><td>'+ln(m(r.amount,r.currency))+ln('已认 '+m(r.parts.applied,r.currency),true)+'</td><td>'+ln(m(r.parts.available,r.currency))+(r.parts.claimPending?ln('待复核 '+m(r.parts.claimPending,r.currency),true):'')+'</td><td>'+E(r.date)+'</td><td>'+E(r.currency)+'</td><td>'+tag(r.state)+'</td><td class="af-sticky">'+link('详情','receipt',r.id)+'</td></tr>'),[null,190,165,135,135,110,75,108,88]);
}
if(tab==='客户预收'){actions+=btn('登记预收','new-advance','',true);rows=filter(F.advanceAccounts(db).filter(see));body=table(['结算客户 / 收款公司','币种','可用预收','认领中','退款处理中','最近到账','操作'],rows.map(r=>'<tr><td>'+ln(r.customer)+ln(r.company,true)+'</td><td>'+E(r.currency)+'</td><td>'+m(r.available,r.currency)+'</td><td>'+m(r.claimPending,r.currency)+'</td><td>'+m(r.refundPending,r.currency)+'</td><td>'+E(r.date)+'</td><td class="af-sticky">'+link('详情','advance',r.id)+'</td></tr>'),[null,75,140,140,140,115,88]);}
let dueView;
if(tab==='平台预付'&&AP)AP.init();
if(tab==='付款办理'&&AP){
 AP.init();
 actions=btn('订单采购付款','order-pay','',true)+AP.vendor()+btn('导出','export');
 if(AP.mode()==='due')dueView=AP.due();
}
if(tab==='付款办理'&&!dueView){
 actions+=btn('申请付款','new-request','',true);
 rows=filter(db.requests.filter(see).map(r=>{
  const s=find('sources',r.source);
  return {...r,supplier:r.supplier||s.supplier,agreement:r.agreement||s.agreement,node:r.node||s.node,group:s.group||s.inventoryId,paid:F.executed(r),
   uncleared:(r.executions||[]).filter(x=>!x.cleared).length};
 }));
 body=table(['申请单 / 付款依据','供应商 / 团号或采购','节点 / 期望付款日','申请金额','实际已付','币种','状态','操作'],rows.map(r=>{
  const pending=r.pendingExecution?.amount;
  return '<tr><td>'+ln(r.id)+ln(r.agreement,true)+'</td><td>'+ln(r.supplier)+ln(r.group||'—',true)+'</td><td>'+ln(r.node)+ln(r.date,true)+'</td><td>'+m(r.amount,r.currency)+'</td><td>'+ln(m(r.paid,r.currency))+(r.uncleared?ln('待核销 '+r.uncleared+' 笔',true):'')+'</td><td>'+E(r.currency)+'</td><td>'+tag(r.state)+(pending?ln('待查 '+m(pending,r.currency),true):'')+'</td><td class="af-sticky">'+link(['待执行','执行失败','结果待查'].includes(r.state)?'办理':'详情','request',r.id)+'</td></tr>';
 }),[null,186,155,126,140,70,128,88]);
}
if(tab==='客户退款'){actions+=((role==='superadmin'||['ticket','finance'].includes(role))?btn('申请退款','new-refund','',true):'');rows=filter([...db.refunds.filter(see).map(x=>({...x,kind:'refund',originalRef:find('receipts',x.receipt).ref,actual:F.executed(x)})),...(bdb?.changes||[]).filter(c=>see(c)&&!c.repricing&&c.customer&&c.saleDelta<0).map(c=>({...c,customer:c.customerName,kind:'legacy',actual:Math.abs(c.customer.settled??(c.customer.state==='成功'?(c.customer.amount??c.saleDelta):0)),amount:Math.abs(c.customer.amount??c.saleDelta),state:c.customer.state,orderId:c.orderId,schedule:c.type==='退票'?window.AirDemand?.refundState?.(c,'customer'):null}))]).filter(r=>!filters[tab]?.schedule||r.schedule?.status===filters[tab].schedule);body=table(['退款申请 / 原订单','结算客户 / 原流水','申请 / 已退','退款依据','币种','状态','操作'],rows.map(r=>'<tr><td>'+ln(r.id)+ln(r.orderId||'未认领预收款',true)+'</td><td>'+ln(r.customer||r.payee||'客户待确认')+ln(r.originalRef||r.changeId||'退改退款',true)+'</td><td>'+ln(m(r.amount,r.currency))+ln('已退 '+m(r.actual,r.currency),true)+'</td><td>'+E(r.basis||r.reason||r.type)+(r.schedule?ln(r.schedule.text,true):'')+'</td><td>'+r.currency+'</td><td>'+tag(r.state)+'</td><td class="af-sticky">'+link('详情',r.kind,r.id)+'</td></tr>'),[null,190,150,190,75,108,88]);}
if(tab==='平台预付'){rows=filter(db.platforms.filter(see));body=table(['平台账户','航司','账面余额','可用余额','最近核对差额','币种','状态','操作'],rows.map(r=>'<tr><td>'+ln(r.name)+ln(r.id,true)+'</td><td>'+E(r.supplier)+'</td><td>'+m(F.platformBalance(db,r),r.currency)+'</td><td>'+m(F.platformBalance(db,r)-r.frozen,r.currency)+'</td><td>'+E(r.reconciliation?m(r.reconciliation.difference,r.currency):'尚未核对')+'</td><td>'+r.currency+'</td><td>'+tag(r.state)+'</td><td class="af-sticky">'+link('明细','platform',r.id)+'</td></tr>'),[null,170,150,150,150,75,108,88]);}
exportData=rows;shell(head('航服资金',actions)+'<div class="ab-surface"><div class="tab-bar">'+['收款申请','到账认款','客户预收','客户退款','付款办理','平台预付'].map(t=>'<button class="tab-item '+(tab===t?'active':'')+'" data-af="tab" data-id="'+t+'">'+t+'</button>').join('')+'</div>'+(tab==='付款办理'&&AP?AP.switcher():'')+(dueView?.filter||filterBar([...new Set(rows.map(x=>x.state))]))+(dueView?.body||body)+'<div class="ab-foot">共 '+(dueView?.count??rows.length)+' 笔</div></div>');}

function dueList(){
 const settlements=(bdb?.settlements||[]).filter(s=>s.kind!=='调整'&&s.state!=='已作废');
 const all=F.receivables(db).filter(see).map(r=>({...r,settlements:settlements.filter(s=>s.company===r.company&&s.currency===r.currency&&s.lines.some(l=>l.orderId===r.orderId)).map(s=>s.id)})),f=receivableFilter,day=F.today();
 receivableRows=all.filter(r=>(!f.keyword||[r.orderId,r.customer,r.group,r.company,...r.settlements].join(' ').includes(f.keyword))&&(!f.currency||r.currency===f.currency)&&(!f.category||r.category===f.category)&&(!f.node||r.node===f.node)&&(!f.period||(f.period==='待确认'?!r.period:r.period===f.period))&&(!f.from||r.date>=f.from)&&(!f.to||!!r.date&&r.date<=f.to)&&(!f.deadline||(f.deadline==='已到期'?!!r.date&&r.date<=day:f.deadline==='未到期'?r.date>day:!r.date))&&(!f.status||(f.status==='未收齐'?r.state!=='已收齐':r.state===f.status))).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.orderId.localeCompare(b.orderId));
 receivableSelected=new Set([...receivableSelected].filter(id=>receivableRows.some(r=>r.id===id&&r.selectable)));if(!receivableSelected.size&&f.keyword===q.get('settlement')){
  for(const r of receivableRows)if(r.selectable&&r.settlements.includes(f.keyword))receivableSelected.add(r.id);
 }else if(!receivableSelected.size){const first=receivableRows.find(r=>r.selectable);if(first)receivableSelected.add(first.id);}
 const filter=grid(field('订单 / 通行号 / 客户 / 结算单','dueKeyword',f.keyword||'')+field('币种','dueCurrency',f.currency||'','text',[['','全部币种'],'CNY','USD','EUR'])+field('收款安排','dueCategory',f.category||'','text',[['','全部安排'],'分次收款','月结客户','一次收款'])+field('收款节点','dueNode',f.node||'','text',[['','全部节点'],...new Set(all.map(r=>r.node))])+field('客户账期','duePeriod',f.period||'','text',[['','全部账期'],...new Set(all.filter(r=>r.period).map(r=>r.period)),'待确认'])+field('到期范围','dueDeadline',f.deadline||'','text',[['','全部到期范围'],'已到期','未到期','日期待确认'])+field('到期开始','dueFrom',f.from||'','date')+field('到期结束','dueTo',f.to||'','date')+field('收款状态','dueStatus',f.status||'','text',[['','全部状态'],'未收齐','未收款','部分收款','已收齐','待核归属','计划待核']))+'<div class="ab-actions af-due-filter-actions">'+btn('搜索','due-search')+btn('重置','due-reset')+btn('导出','due-export')+'</div>';
 open('待收订单',filter+'<div id="af-due-results">'+table(['订单 / 客户','收款节点 / 到期日','安排 / 账期','本节点应收','已收 / 认领中','未收金额','申请中','状态','操作'],receivableRows.map(r=>'<tr><td><label class="af-order-choice"><input type="checkbox" data-due-select="'+E(r.id)+'" '+(receivableSelected.has(r.id)?'checked':'')+' '+(!r.selectable?'disabled':'')+' aria-label="选择 '+E(r.orderId+' '+r.node)+'"><span>'+ln(r.orderId)+ln(r.customer,true)+(r.settlements.length?ln(r.settlements.join('、'),true):'')+'</span></label></td><td>'+ln(r.node)+ln(r.date||'到期日待确认',true)+'</td><td>'+ln(r.category)+ln(r.category==='月结客户'?(r.period||'账期待确认'):r.group||'—',true)+'</td><td>'+m(r.amount,r.currency)+'</td><td>'+ln(m(r.paid,r.currency))+ln('认领中 '+m(r.pending,r.currency),true)+'</td><td>'+m(r.remaining,r.currency)+'</td><td>'+ln(m(r.inFlight,r.currency))+(!r.inFlight&&r.orderHasRequest?ln('本单已有收款申请',true):'')+'</td><td>'+tag(r.state)+'</td><td>'+(F.monthly(find('orders',r.orderId))?monthlyLink(find('orders',r.orderId),r.billId)+'<br>':'')+link('详情','due-order',r.orderId)+'</td></tr>'),[null,140,140,125,145,125,125,100,88],true)+'</div><p id="af-due-selection" class="ab-muted"></p>',(receivableRows.some(r=>r.selectable)?btn('合并申请','due-collect','',true):''),{kind:'receivables'});
 $('#af-drawer .drawer-modal').classList.add('af-due-drawer');updateDueSelection();
}
function updateDueSelection(){const rows=receivableRows.filter(r=>receivableSelected.has(r.id)),first=rows[0];$('#af-due-selection').textContent='共 '+receivableRows.length+' 个收款节点 · 已选 '+rows.length+' 笔订单'+(first?' · '+first.customer+' · '+m(F.sum(rows.map(r=>r.available)),first.currency):'');}
function dueOrder(id){
 const o=find('orders',id),p=F.receivablePlan(db,o),claims=db.claims.filter(c=>c.lines.some(l=>l.orderId===id)),links=db.links.filter(x=>x.lines.some(l=>l.orderId===id));
 open('订单收款明细 · '+id,originalOrder(id,'返回原单核对出票')+section('订单款项',facts([['客户',o.customer],['收款公司',o.company],['币种',o.currency],['订单应收',m(p.total,o.currency)],['已收净额',m(p.paid,o.currency)],['未收金额',m(p.remaining,o.currency)],['结算方式',F.credit(db,o).terms],['客户账期',o.billingPeriod||'待确认'],['未对应节点的收款／退款',m(p.unassigned,o.currency)]]))+
 (!p.valid?'<p class="ab-error">收款计划合计与当前订单金额不一致，请回原订单核对计划。</p>':p.unassigned?'<p class="ab-muted">已有收款或退款尚未对应具体节点，请核对下方原认款记录；本单未收仍按订单净额展示。</p>':'')+
 section('收款节点',table(['节点 / 到期日','应收金额','已收 / 认领中','未收 / 可申请','状态','操作'],F.planRows(db,p).map(r=>'<tr><td>'+ln(r.node)+ln(r.date||'到期日待确认',true)+'</td><td>'+m(r.amount,o.currency)+'</td><td>'+ln(m(r.paid,o.currency))+ln('认领中 '+m(r.pending,o.currency),true)+'</td><td>'+ln(m(r.remaining,o.currency))+ln('可申请 '+m(r.available,o.currency),true)+'</td><td>'+E(r.state)+'</td><td>'+(F.monthly(o)?monthlyLink(o,r.billId):r.selectable?link('申请收款','due-collect-one',r.id):'—')+'</td></tr>'),[null,140,155,155,100,88],true))+
 section('收款申请',links.length?links.map(x=>'<div class="af-record">'+ln(x.id+' · '+x.state)+ln((x.lines.find(l=>l.orderId===id).nodeName||x.node||'票款')+' · '+m(x.lines.find(l=>l.orderId===id).amount,o.currency),true)+link('查看申请','pay',x.id)+'</div>').join(''):'<p class="ab-muted">本单尚未申请收款。</p>')+
 section('认款记录',claims.length?table(['认款单 / 原流水','收款节点','本单认款','状态','操作'],claims.flatMap(c=>c.lines.filter(l=>l.orderId===id).map(l=>{const r=F.get(db,'receipts',c.receipt),nodeKey=l.nodeKey||db.links.find(x=>x.id===(Object.hasOwn(c,'collectionId')?c.collectionId:r.collectionId))?.lines.find(x=>x.orderId===id)?.nodeKey;return '<tr><td>'+ln(c.id)+ln(r.ref,true)+'</td><td>'+E(p.rows.find(n=>n.nodeKey===nodeKey)?.node||(p.rows.length===1?p.rows[0].node:'节点待核'))+'</td><td>'+m(l.amount,o.currency)+'</td><td>'+E(c.state)+'</td><td>'+link('原款','receipt',r.id)+'</td></tr>';})),[null,130,140,100,88],true):'<p class="ab-muted">本单尚无认款记录。</p>'),((!p.valid||p.unassigned)&&F.due(db,o)>0?btn('按订单余额申请','new-link-order',id):''),{kind:'due-order',dueOrigin:true});
 $('#af-drawer .drawer-modal').classList.add('af-due-drawer');
}
function collectDue(rows){if(!rows.length)throw Error('当前范围暂无可申请的待收订单');F.scope(rows.map(r=>find('orders',r.orderId)));if(rows.some(r=>!r.selectable))throw Error('所选节点已有申请或金额待核，请查看原记录');current.dueOrigin=true;requestCollection(rows.map(r=>find('orders',r.orderId)),false,rows);}
function exportDue(){const headers=['订单号','客户','收款公司','币种','收款安排','客户账期','收款节点','到期日','节点应收','节点已收','认领中','节点未收','申请中','状态'];const rows=receivableRows.map(r=>[r.orderId,r.customer,r.company,r.currency,r.category,r.period,r.node,r.date,r.amount,r.paid,r.pending,r.remaining,r.inFlight,r.state]);downloadCSV('航服待收订单.csv',headers,rows);}
function advanceTrail(key){if(!key)return;current=current||{};current.advanceKey=key;if(!$('#af-footer [data-af=advance-back]'))$('#af-footer').insertAdjacentHTML('afterbegin',btn('返回客户预收','advance-back',key));}
function advance(key){
 const a=F.advanceAccount(db,key),ids=new Set(a.receipts.map(t=>t.receipt.id)),claims=db.claims.filter(c=>ids.has(c.receipt)),refunds=db.refunds.filter(f=>ids.has(f.receipt));
 open('客户预收 · '+a.customer,
 section('客户余额',facts([['结算客户',a.customer],['收款公司',a.company],['币种',a.currency],['累计到账',m(a.incoming,a.currency)],['已用于订单',m(a.applied,a.currency)],['认领中',m(a.claimPending,a.currency)],['已退余额',m(a.refunded,a.currency)],['退款处理中',m(a.refundPending,a.currency)],['可用预收',m(a.available,a.currency)]])+'<p class="ab-muted">可用预收已扣除订单用款、认领中款项及余额退款。订单售后退款单独保留原核销记录，不转回可用预收。</p>')+
 section('逐笔来款',table(['到账单 / 流水','付款方 / 到账日','到账金额','订单用款 / 认领中','已退余额 / 退款中','可用余额','操作'],a.receipts.map(t=>{const r=t.receipt;return '<tr><td>'+ln(r.id)+ln(r.ref,true)+(r.sourceOrderId?originalOrder(r.sourceOrderId):'')+'</td><td>'+ln(r.payer)+ln(r.date,true)+'</td><td>'+m(t.incoming,a.currency)+'</td><td>'+ln(m(t.applied,a.currency))+ln('认领中 '+m(t.claimPending,a.currency),true)+'</td><td>'+ln(m(t.refunded,a.currency))+ln('退款中 '+m(t.refundPending,a.currency),true)+'</td><td>'+m(t.available,a.currency)+'</td><td>'+link('查看','advance-receipt',r.id)+'</td></tr>';}),[null,160,125,145,145,125,72],true))+
 section('订单核销记录',table(['认款单 / 核销批次','原到账单','订单 / 团期','金额','状态','操作'],claims.flatMap(c=>c.lines.map(l=>'<tr><td>'+ln(c.id)+ln(c.advanceBatch||'到账认款',true)+'</td><td>'+E(c.receipt)+'</td><td>'+ln(l.orderId)+ln(l.group||'无团散票',true)+'</td><td>'+m(l.amount,a.currency)+'</td><td>'+E(c.state)+'</td><td>'+link('订单','advance-order',l.orderId)+'</td></tr>')),[null,190,180,125,90,72],true))+
 section('退款记录',table(['退款单 / 原到账','退回内容','金额','退款状态','操作'],refunds.map(f=>'<tr><td>'+ln(f.id)+ln(f.receipt,true)+'</td><td>'+ln(f.fromAdvance?'未使用预收余额':'订单退款 · '+f.orderId)+ln(f.payee,true)+'</td><td>'+m(f.amount,a.currency)+'</td><td>'+E(f.state)+'</td><td>'+link('查看','advance-refund-detail',f.id)+'</td></tr>'),[null,240,140,110,72],true)),
 (a.available>0?btn('退回余额','advance-return',key)+btn('预收转实收','advance-allocate',key,true):''),{kind:'advance',advanceKey:key});
 $('#af-drawer .drawer-modal').classList.add('af-advance-drawer');
}
function advanceAllocate(key){
 const a=F.advanceAccount(db,key),sources=a.receipts.filter(t=>t.available>0),os=orders().filter(o=>F.advanceKey(o)===key&&F.collectible(o)&&F.due(db,o)>0);
 open('预收转实收',facts([['客户',a.customer],['收款公司',a.company],['币种',a.currency],['可用预收',m(a.available,a.currency)]])+
 section('选择原到账款',table(['原到账单 / 付款方','到账日期','可用余额'],sources.map(t=>'<tr><td><label class="af-order-choice"><input type="checkbox" data-advance-source="'+E(t.receipt.id)+'" checked aria-label="选择 '+E(t.receipt.id)+'"><span>'+ln(t.receipt.id)+(t.receipt.airGroup?ln(t.receipt.airGroup,true):'')+ln(t.receipt.payer+' · '+t.receipt.ref,true)+'</span></label></td><td>'+E(t.receipt.date)+'</td><td>'+m(t.available,a.currency)+'</td></tr>'),[null,120,150],true))+
 section('用于订单',table(['订单 / 团号','收款节点','可核销金额','本次核销'],os.map(o=>{
  const nodes=F.receivablePlan(db,o).rows.filter(x=>x.available>0),node=nodes[0];
  return '<tr><td>'+ln(o.id)+(o.airGroup?ln('航服 '+o.airGroup,true):'')+ln(o.passNo||o.externalGroup||o.group||'内部团号 —',true)+'</td><td>'+nodeControl(nodes)+'</td><td class="af-limit">'+m(node?.available||0,a.currency)+'</td><td><input type="number" min="0" step="0.01" data-advance-order="'+E(o.id)+'" data-node="'+E(node?.nodeKey)+'" data-cap="'+(node?.available||0)+'" value="0" aria-label="'+E(o.id)+' 本次核销"></td></tr>';
 }),[null,120,140,142],true))+
 section('本次分配明细','<div id="af-advance-plan"></div>')+
 grid(field('核销说明','advanceBasis','客户已确认本次票款分配（演示）')+'<div id="af-advance-proof">'+field('付款关系依据','advanceThirdProof','客户委托付款及原流水已核对（演示）')+'</div>'),
 btn('返回客户预收','advance-back',key)+(os.length&&sources.length?btn('确认转实收','advance-use',key,true):''),{kind:'advance-allocate',advanceKey:key});
 $('#af-drawer .drawer-modal').classList.add('af-advance-drawer');updateAdvancePlan(true);
}
function selectedAdvanceSources(){return [...layer.querySelectorAll('[data-advance-source]:checked')].map(x=>x.dataset.advanceSource);}
function selectedAdvancePlan(){
 return F.advancePlan(db,current.advanceKey,selectedAdvanceSources(),[...layer.querySelectorAll('[data-advance-order]')].map(allocationLine));
}
function updateAdvancePlan(recalculate=false){
 const a=F.advanceAccount(db,current.advanceKey),ids=selectedAdvanceSources(),selected=a.receipts.filter(t=>ids.includes(t.receipt.id));
 const total=F.sum(selected.map(t=>t.available)),inputs=[...layer.querySelectorAll('[data-advance-order]')];
 if(recalculate){
  let budget=Math.max(0,F.round(total-F.sum(inputs.filter(x=>x.dataset.edited).map(x=>x.value))));
  for(const input of inputs){
   if(input.dataset.edited)continue;
   input.value=Math.min(budget,Number(input.dataset.cap));budget=F.round(budget-input.value);
  }
 }
 $('#af-advance-proof').hidden=!selected.some(t=>t.receipt.payer!==t.receipt.customer);
 const preview=$('#af-advance-plan');
 try{
  const plan=selectedAdvancePlan(),used=F.sum(plan.map(l=>l.amount));
  preview.innerHTML=table(['原到账单','用于订单 / 节点','核销金额'],plan.map(l=>'<tr><td>'+E(l.receipt)+'</td><td>'+ln(l.orderId)+ln(nodeLabel(l),true)+'</td><td>'+m(l.amount,a.currency)+'</td></tr>'),[null,210,150],true)+
   '<p class="af-request-total">所选原款 '+m(total,a.currency)+' · 本次核销 '+m(used,a.currency)+' · 核销后可用预收 '+m(F.round(a.available-used),a.currency)+'</p>';
 }catch(e){preview.innerHTML='<p class="ab-muted">'+E(e.message)+'</p>';}
}
function advanceReturn(key,receiptId=''){
 const a=F.advanceAccount(db,key),sources=a.receipts.filter(t=>t.available>0),t=sources.find(t=>t.receipt.id===receiptId)||sources[0];if(!t)throw Error('本客户没有可退预收余额');const r=t.receipt;
 open('退回客户预收余额',facts([['结算客户',a.customer],['收款公司',a.company],['币种',a.currency]])+grid(field('原到账款','advanceReturnSource',r.id,'text',sources.map(t=>[t.receipt.id,t.receipt.id+' · '+t.receipt.payer]))+field('退回原付款方','advancePayee',r.payer,'text',null,true)+field('退款金额','advanceRefundAmount',t.available,'number')+field('原路账户','advanceRefundAccount','原付款账户尾号 5566（演示）')+field('退款依据','advanceRefundBasis','未使用预收余额退回原付款方（演示）'))+'<p class="ab-muted">原流水 '+E(r.ref)+' · 本笔可退 '+m(t.available,a.currency)+'。本次只退所选原款；其他原款分别保留。</p>',btn('返回客户预收','advance-back',key)+btn('提交退款','advance-refund-save',key,true),{kind:'advance-return',advanceKey:key});
}
function originalOrder(id,label=id){
 const source=window.AirOrders?.load().orders.find(o=>o.id===id);
 if(!source)return label===id?ln(id):'';
 const group=window.AirDemand?.group(source);
 return '<a class="ab-link" title="返回原单核对出票" data-original-order="'+E(id)+'" href="../tour/air-order-detail.html?id='+encodeURIComponent(id)+'&amp;tab='+encodeURIComponent('名单出票')+'">'+E(label)+'</a>'+(source.airGroup?ln('航服团号 '+source.airGroup,true):'')+(group?ln('内部团号 '+group,true):'');
}
function originalFunds(ids){
 const links=db.links.filter(p=>p.lines.some(l=>ids.includes(l.orderId)));
 if(!links.length)return '';
 return section('核对原收款',links.map(p=>{
  const rs=F.collectionReceipts(db,p);
  return '<div class="af-record">'+ln(p.id+' · '+p.method+' · '+F.collectionProgress(db,p).status)+
   p.lines.filter(l=>ids.includes(l.orderId)).map(l=>ln(l.orderId+'　已认款 '+m(F.collectionReceived(db,p,l.orderId),p.currency),true)).join('')+
   (rs.length?rs.map(r=>ln('原流水 '+r.ref+'　到账 '+m(r.amount,r.currency)+'　未分配 '+m(F.receiptAvailable(db,r),r.currency),true)+
    a('核对到账',path('receipt='+encodeURIComponent(r.id)))).join(''):ln('未查到关联到账',true))+a('查看原申请',path('collection='+encodeURIComponent(p.id)))+'</div>';
 }).join(''));
}
function requestCollection(orderRows=[],choose=false,nodeRows=[]){
 Object.assign(db,F.load());if(bdb)Object.assign(bdb,window.AirBusiness.load());F.syncSettlementOrders(db,window.AirOrders?.load().orders||[],bdb);
 if(orderRows.length)F.syncOrders(db,orderRows,bdb);
 const inUse=new Set(db.links.filter(p=>['待支付','部分到账','支付失败','结果待查'].includes(p.state)).flatMap(p=>p.lines.map(l=>l.orderId)));
 const eligible=orders().filter(o=>F.collectible(o)&&F.due(db,o)>0&&!inUse.has(o.id));
 if(!orderRows.length){orderRows=eligible.slice(0,1);choose=true;}
 if(!orderRows.length)return open('申请收款','<div class="ab-empty">当前没有待收订单</div>');
 F.scope(orderRows);const os=orderRows.map(o=>F.get(db,'orders',o.id)),first=os[0];
 if(!choose){const existing=db.links.find(p=>['待支付','部分到账','支付失败','结果待查'].includes(p.state)&&p.lines.some(l=>os.some(o=>o.id===l.orderId)));if(existing){collectionView(existing.id,false);notify('已有有效收款申请，请核对原申请');return;}}
 if(os.some(o=>!F.collectible(o)||F.due(db,o)===null||F.due(db,o)<=0))throw Error('所选订单当前无可申请款项');
 const scopes=[...new Map(eligible.map(o=>[F.advanceKey(o),o])).values()],scopeIndex=scopes.findIndex(o=>F.advanceKey(o)===F.advanceKey(first));
 const fromOrder=source&&!choose&&os.length===1&&!nodeRows.length;
 if(fromOrder)choose=true;
 const scopeRows=choose?eligible.filter(o=>F.advanceKey(o)===F.advanceKey(first)):os,accounts=F.collectionAccounts().filter(a=>a.company===first.company&&a.currency===first.currency);
 const info=(choose&&!fromOrder?grid(field('结算客户 / 币种','collectionScope',scopeIndex,'text',scopes.map((o,i)=>[i,o.customer+(o.clientUnit?' · '+o.clientUnit:'')+' · '+o.currency]))):'')+facts([['结算客户',first.customer],['收款公司',first.company],['币种',first.currency]]);
 const fixedNodes=!!nodeRows.length,defaultNode=!fixedNodes&&os.length===1?F.receivablePlan(db,first).rows.find(n=>n.available>0)?.nodeKey:'票款';
 open('申请收款',section('收款对象',info)+'<div id="af-original-funds"></div>'+section('本次收款',table(['订单 / 收款节点','可申请金额','本次申请金额'],scopeRows.map(o=>{const n=nodeRows.find(n=>n.orderId===o.id),cap=n?.available??F.due(db,o);return '<tr><td>'+(choose?'<label class="af-order-choice"><input type="checkbox" data-request-selected="'+E(o.id)+'" '+(os.some(x=>x.id===o.id)?(fromOrder?'checked disabled':'checked'):'')+' aria-label="选择 '+E(o.id)+'"><span>':'')+ln(o.id)+(window.AirDemand?ln('内部团号 '+AirDemand.group(o),true):'')+'<span data-request-caption="'+E(o.id)+'">'+ln(n?n.node+' · '+(n.date||'到期日待确认')+(n.period?' · '+n.period+'账期':''):(o.legs||[]).map(l=>l.flight+' '+l.date).join(' / ')||o.externalGroup||o.group||'无团散票',true)+'</span>'+(choose?'</span></label>':'')+'</td><td data-request-cap="'+E(o.id)+'">'+m(cap,o.currency)+'</td><td><input type="number" step="0.01" min="0" data-request-order="'+E(o.id)+'" data-request-node="'+E(n?.nodeKey||'')+'" data-default="'+cap+'" aria-label="'+E(o.id)+' 申请金额" value="'+cap+'"></td></tr>';}),[null,145,160],true)+grid((fixedNodes?field('收款节点','collectionNode',nodeRows.length===1?nodeRows[0].node:'按逐单节点','text',null,true):field('收款节点','collectionNode',defaultNode||'票款','text',collectionNodeOptions(os.length===1?first:null)))+field('收款方式','collectionMethod','公账转账','text',['公账转账'])+field('收款账户','collectionAccount',accounts[0]?.id,'text',accounts.map(a=>[a.id,a.name+' · '+a.number]))+'<div id="af-collection-expiry">'+field('链接有效期','collectionHours','24','text',[[2,'2小时'],[12,'12小时'],[24,'24小时'],[48,'48小时'],[72,'72小时']])+'</div>'+field('备注','collectionRemark','机票票款（演示）'))+'<div class="af-request-total" id="af-request-total"></div>'),btn('提交申请','collection-submit','',true),{kind:'collection',ids:os.map(o=>o.id),choose,scopes,fixedNodes,singleOrder:first.id});
 $('#af-drawer .drawer-modal').classList.add('af-collection-drawer');if(!fixedNodes)applyCollectionNode();updateCollection();
}
function collectionNodeOptions(o){return [['票款','订单全部待收'],...(o?F.receivablePlan(db,o).rows.filter(n=>n.available>0).map(n=>[n.nodeKey,n.node+' · '+(n.date||'到期日待确认')]):[]),['自定义金额','自定义金额']];}
function selectedCollectionIds(){return current.choose?[...layer.querySelectorAll('[data-request-selected]:checked')].map(x=>x.dataset.requestSelected):current.ids;}
function applyCollectionNode(resetOptions=false){if(current.fixedNodes)return;const ids=selectedCollectionIds(),o=ids.length===1?F.get(db,'orders',ids[0]):null,select=layer.querySelector('[name=collectionNode]');if(resetOptions){const old=current.singleOrder===o?.id?select.value:'票款';select.innerHTML=opts(collectionNodeOptions(o),old);current.singleOrder=o?.id||'';}
 const node=o&&F.receivablePlan(db,o).rows.find(n=>n.nodeKey===select.value);
 layer.querySelectorAll('[data-request-order]').forEach(input=>{const order=F.get(db,'orders',input.dataset.requestOrder),n=order.id===o?.id?node:null,cap=n?.available??F.due(db,order);input.dataset.requestNode=n?.nodeKey||'';input.dataset.default=cap;input.value=cap;layer.querySelector('[data-request-cap="'+order.id+'"]').textContent=m(cap,order.currency);layer.querySelector('[data-request-caption="'+order.id+'"]').innerHTML=ln(n?n.node+' · '+(n.date||'到期日待确认')+(n.period?' · '+n.period+'账期':''):order.group||'订单全部待收',true);});
}
function collectionLabel(){const el=layer.querySelector('[name=collectionNode]');return el?.tagName==='SELECT'?el.selectedOptions[0]?.textContent||'票款':el?.value||'票款';}
function updateCollection(){const ids=selectedCollectionIds(),online=val('collectionMethod')!=='公账转账';$('#af-collection-expiry').hidden=!online;
 const prior=$('#af-original-funds');
 if(prior&&prior.dataset.ids!==ids.join(',')){prior.dataset.ids=ids.join(',');prior.innerHTML=originalFunds(ids);}
 const inputs=[...layer.querySelectorAll('[data-request-order]')];inputs.forEach(x=>{x.disabled=!ids.includes(x.dataset.requestOrder);});
 $('#af-request-total').textContent='已选 '+ids.length+' 笔订单 · 本次申请合计 '+m(F.sum(inputs.filter(x=>!x.disabled).map(x=>Number(x.value===''?x.dataset.default:x.value))),F.get(db,'orders',current.ids[0]).currency);
}
function collectionUrl(id){return new URL(path('pay='+encodeURIComponent(id)),location.href).href;}
function collectionView(id,readonly=true){
 Object.assign(db,F.load());if(bdb)Object.assign(bdb,window.AirBusiness.load());F.syncSettlementOrders(db,window.AirOrders?.load().orders||[],bdb);const p=find('links',id),account=p.collectionAccount,online=p.method!=='公账转账',rs=F.collectionReceipts(db,p),progress=F.collectionProgress(db,p),active=['待支付','部分到账','支付失败','结果待查'].includes(p.state),canReceive=active&&progress.status!=='余额待核';
 const body=(p.billId?section('客户账单',facts([['账单号',p.billId],['账期',p.billPeriod],['合同',p.billContract],['确认版本',p.billVersions.map(n=>'第 '+n+' 版').join('、')]])+a('返回客户账单','../finance/air-bills.html?id='+encodeURIComponent(p.billId)+'&tab='+encodeURIComponent('收款与分配'))):'')+section('收款申请',facts([['申请单号',p.id],['状态',progress.status],['结算客户',p.customer],['申请金额',m(F.sum(p.lines.map(l=>l.amount)),p.currency)],...(progress.changed?[['原单可收额减少',m(progress.changed,p.currency)]]:[]),['已到账认款',m(p.received,p.currency)],...(online?[['未认款',m(progress.remaining,p.currency)],...(p.pendingPayment?[['待查金额',m(p.pendingPayment.amount,p.currency)]]:[])]:[['到账待分',m(progress.free,p.currency)],...(progress.pending?[['认款待复核',m(progress.pending,p.currency)]]:[]),['尚缺来款',m(progress.missing,p.currency)]]),['收款方式',p.method||'支付链接'],['收款节点',p.node||'票款'],['开户银行',account?.bank||'历史未留存'],['收款账户',account?.number||'历史未留存'],...(online?[['有效期',new Date(p.until).toLocaleString('zh-CN',{hour12:false})]]:[])]))+
 (progress.status==='余额待核'?ln('原单待收金额已变化。请先核对原款，关闭原申请后可按剩余金额重新申请。',true):'')+
 section('关联订单',table(['订单 / 收款节点','申请金额','已认款','未认款'],p.lines.map(l=>'<tr><td>'+originalOrder(l.orderId)+ln(l.nodeName?(l.nodeName+' · '+(l.dueDate||'到期日待确认')+(l.billingPeriod?' · '+l.billingPeriod+'账期':'')):'票款',true)+'</td><td>'+m(l.amount,p.currency)+'</td><td>'+m(F.collectionReceived(db,p,l.orderId),p.currency)+'</td><td>'+m(F.collectionRemaining(db,p,l.orderId),p.currency)+'</td></tr>'),[null,140,140,140],true))+
 section('到账与认款记录',rs.length?table(['到账单 / 原流水','到账金额','本申请已认款','处理情况','操作'],rs.map(r=>'<tr><td>'+ln(r.id)+ln(r.ref,true)+'</td><td>'+m(r.amount,r.currency)+'</td><td>'+m(F.collectionReceived(db,p,undefined,r.id),r.currency)+'</td><td>'+E(F.receiptStatus(db,r))+'</td><td>'+(source?a('查看',path('receipt='+encodeURIComponent(r.id))):link(active&&F.receiptAvailable(db,r)>0?'认款':'查看','receipt',r.id))+'</td></tr>'),[null,115,125,110,70],true):'<p class="ab-muted">暂无到账记录</p>')+
 section('申请记录',history(p))+ln(p.remark||'',true);
 const foot=source?(location.pathname.endsWith('/air-order-detail.html')?'':a(active?'办理收款':'查看收款结果',path('collection='+encodeURIComponent(id)))):!readonly&&active?(p.state==='结果待查'?btn('查询结果','pay-result',p.id,true):(!canReceive?'':online?btn('登记演示结果','pay-result',p.id,true):
  (progress.missing>0?btn('登记到账','receipt-for-collection',p.id,!progress.free):''))+
  (progress.pending?'':btn('关闭申请','collection-close',p.id))):'';
 open('收款申请详情',body,foot,{kind:'collection-record',id,readonly});$('#af-drawer .drawer-modal').classList.add('af-collection-drawer','af-income-drawer');
}
function chooseAdvance(){
 const list=(window.AirDemand?.orders()||orders()).filter(o=>o.company===F.company&&o.customerType!=='内部'&&o.type!=='包机票'&&!o.charterVersion&&o.customer&&!['已取消','已作废'].includes(o.state));
 open('登记预收',grid(field('查找机票订单','findOrder','','search'))+
   table(['订单号 / 航服团号','客户','产品名称','币种','操作'],list.map(o=>'<tr><td>'+ln(o.id)+ln(o.airGroup||'—',true)+'</td><td>'+E(o.customer)+'</td><td>'+E(o.productName||'—')+'</td><td>'+E(o.currency)+'</td><td>'+link('选择','order-advance',o.id)+'</td></tr>'),[null,154,160,75,75],true)+
   '<p id="af-no-order" hidden>没有匹配的机票订单</p>',btn('无关联订单','unassigned-advance'),{kind:'pick-order'});
 const input=layer.querySelector('[name=findOrder]');
 input.placeholder='团号、订单号、产品或客户';
 input.oninput=()=>{
   const rows=[...layer.querySelectorAll('tbody tr')];
   rows.forEach((tr,i)=>tr.hidden=![tr.textContent,list[i]?.externalGroup].join(' ').toUpperCase().includes(input.value.trim().toUpperCase()));
   $('#af-no-order').hidden=rows.some(tr=>!tr.hidden);
 };
}
function newReceipt(collectionId='',orderId='',advanceOnly=false){
 const o=orderId?find('orders',orderId):null,isAdvance=!!o||advanceOnly;
 if(o&&(o.customerType==='内部'||o.state==='已取消'||o.type==='包机票'||o.charterVersion))throw Error('请核对预收款所属订单');
 const origin=o?section('关联机票订单',facts([['航服订单号',o.id],['航服团号',o.airGroup||'—'],['内部团号',window.AirDemand?.group(o)||'—'],['委托团号',o.externalGroup||'—'],['产品名称',o.productName||'—'],['出团 / 回团',[o.departOn,o.returnOn].filter(Boolean).join(' / ')||'—']])):'';

 const p=collectionId?find('links',collectionId):null,currency=o?.currency||p?.currency||'CNY',accounts=F.collectionAccounts().filter(a=>a.currency===currency),customer=o?.customer||p?.customer||orders().find(o=>o.currency===currency)?.customer||'华远科技有限公司';
 open(isAdvance?'登记客户预收':'登记到账',origin+grid(field('收款公司','company',F.company,'text',null,true)+field('币种','currency',currency,'text',['CNY','USD','EUR'],!!p||!!o)+field('收款账户','accountId',p?.collectionAccount?.id||accounts[0]?.id,'text',accounts.map(a=>[a.id,a.bank+' · '+a.number]),!!p)+field('客户确认情况','customerStatus','已确认客户','text',p||isAdvance?['已确认客户']:['已确认客户','客户待确认'])+'<div id="af-customer-field">'+field('结算客户','customer',customer,'text',null,!!p||!!o)+'</div>'+field('实际付款方','payer',customer)+field('到账金额','amount',p?F.collectionProgress(db,p).missing:3200,'number')+field('到账日期','date',F.today(),'date')+field('银行流水号','ref','DEMO-BANK-'+Date.now())+field('银行摘要','summary',p?p.id:isAdvance?'客户预收 '+(o?.airGroup||o?.id||''):'机票票款（演示）')+field('到账依据 / 回单名称','proof','到账回单（演示）'))+(p?section('关联收款申请',facts([['申请单号',p.id],['已认款',m(p.received,p.currency)],['尚缺来款',m(F.collectionProgress(db,p).missing,p.currency)]])):''),btn(isAdvance?'确认到账并留作预收':'登记并核对','register','',true),{kind:'new-receipt',collectionId,customer,isAdvance,orderId});
}
function nodeLabel(l){
 const o=db.orders.find(o=>o.id===l.orderId);
 return o&&l.nodeKey?F.receivablePlan(db,o).rows.find(n=>n.nodeKey===l.nodeKey)?.node||'':'';
}
function nodeControl(nodes){
 if(!nodes.length)return ln('节点待核',true);
 if(nodes.length===1)return E(nodes[0].node);
 return '<select class="af-node" aria-label="收款节点">'+nodes.map(n=>'<option value="'+E(n.nodeKey)+'" data-limit="'+n.available+'">'+E(n.node)+'</option>').join('')+'</select>';
}
function allocationLine(input){
 const nodeKey=input.closest('tr').querySelector('.af-node')?.value||input.dataset.node;
 return {orderId:input.dataset.allocate||input.dataset.advanceOrder,amount:input.value||0,...(nodeKey?{nodeKey}:{})};
}
function allocations(){return [...layer.querySelectorAll('[data-allocate]')].map(allocationLine).filter(l=>Number(l.amount)!==0);}
function receiptAllocation(r,customer,selected=''){
 if(!customer)return ln('客户待确认，来款保留在原流水。',true);
 const p=db.links.find(x=>x.id===(r.collectionId||selected));
 if(p&&!['待支付','部分到账'].includes(p.state))return ln('原申请'+p.state+'，余款可保留为客户预收或按原款退回。',true);
 const rows=F.receiptAllocationPlan(db,r,customer,selected);
 if(!rows.length)return ln('当前客户暂无可认领订单，可保留客户预收。',true);
 return (p?.billId?ln('客户账单 '+p.billId+' · '+p.billContract,true):'')+
 table(['订单 / 团号','收款节点','可认领','本次分配'],rows.map(({order:o,nodes,amount})=>{
  const node=nodes[0];
  return '<tr><td>'+ln(o.id)+(o.airGroup?ln('航服 '+o.airGroup,true):'')+ln(o.passNo||o.externalGroup||o.group||'内部团号 —',true)+'</td><td>'+nodeControl(nodes)+'</td><td class="af-limit">'+m(node.available,r.currency)+'</td><td><div class="af-allocation-entry"><input aria-label="分配 '+E(o.id)+'" type="number" min="0" step="0.01" data-allocate="'+E(o.id)+'" data-node="'+E(node.nodeKey)+'" data-cap="'+node.available+'" value="'+amount+'">'+link('分配','fill-allocation',o.id)+'</div></td></tr>';
 }),[null,120,122,172],true);
}
function fillAllocation(id){
 const inputs=[...layer.querySelectorAll('[data-allocate]')],input=inputs.find(x=>x.dataset.allocate===id);
 const other=F.sum(inputs.filter(x=>x!==input).map(x=>x.value));
 input.value=Math.max(0,Math.min(Number(input.dataset.cap),F.round(F.receiptAvailable(db,find('receipts',current.id))-other)));
 dirty=true;updateReceiptSummary();
}
function receiptCollectionOptions(r,customer){return [['','暂不关联收款申请'],...db.links.filter(p=>p.id===r.collectionId||p.method==='公账转账'&&p.company===r.company&&p.customer===customer&&p.currency===r.currency&&(!r.customerId||F.advanceKey(p)===F.advanceKey(r))&&p.collectionAccount?.id===r.accountId&&['待支付','部分到账'].includes(p.state)).map(p=>[p.id,p.id+' · '+p.node])];}
function canTransfer(r){
 const {sources,targets}=F.transferChoices(db,r);
 return sources.some(x=>targets.some(y=>y.orderId!==x.orderId));
}
function transfer(n,sourceKey){
 const r=find('receipts',n),{sources,targets}=F.transferChoices(db,r);
 const choices=sources.filter(x=>targets.some(y=>x.orderId!==y.orderId));
 const from=choices.find(x=>x.key===sourceKey)||choices[0];
 if(!from)throw Error('原款当前没有可转入的未收订单');
 const dest=targets.filter(x=>x.orderId!==from.orderId);
 const options=rows=>rows.map(x=>[x.key,[x.orderId,x.group,x.node,x.collectionId,m(x.amount,r.currency)].filter(Boolean).join(' · ')]);
 open('收款转团',section('原到账',facts([['到账单号',r.id],['结算客户',r.customer],['银行流水',r.ref],['原款金额',m(r.amount,r.currency)]]))+
  section('调整款项归属',field('转出订单 / 可转金额','transferFrom',from.key,'text',options(choices))+field('转入订单 / 可收金额','transferTo',dest[0].key,'text',options(dest))+
  grid(field('转团金额','transferAmount',Math.min(from.amount,dest[0].amount),'number')+field('核对依据','transferBasis','客户确认调整原款归属（演示）')))+
  '<p class="ab-muted">按同一笔水单登记转出和转入，原到账金额保持不变。</p>',btn('返回原款','receipt',n)+btn('确认转团','transfer-confirm',n,true),{kind:'transfer',id:n});
}
function accountingTrace(r){
 if(!window.AirClose||!(r.executions?.length||r.state==='已到账'||r.state==='已完成'&&r.ref&&r.date))return '';
 const rows=window.AirClose.load().vouchers.filter(v=>v.preparation&&v.source===r.id&&v.ref);
 return section('收付凭证',rows.map(v=>ln(v.ref+' · '+v.state+' · '+(v.no||v.id))).join('')+
   a('按回单核对凭证','../finance/finance-nc.html?business=airclose&scope=funds&keyword='+encodeURIComponent(r.id)));
}
function receipt(n){
 const r=find('receipts',n),available=F.receiptAvailable(db,r),cs=db.claims.filter(c=>c.receipt===n),returns=db.refunds.filter(f=>f.receipt===n),customers=[...new Set([r.customer,...(window.AirCustomers?.load(db)||[]).filter(c=>c.company===r.company&&c.currency===r.currency).map(c=>c.name),...orders().filter(o=>o.company===r.company&&o.currency===r.currency).map(o=>o.customer)].filter(Boolean))],customer=r.customer||'',parts=F.receiptBreakdown(db,r),locked=!!r.sourceOrderId||cs.some(c=>['待复核','已确认'].includes(c.state))||!!r.collectionId||returns.some(f=>!['退回补充','已撤回'].includes(f.state));
 open('到账认款详情',section('原始到账',facts([['到账单号',r.id],...(r.sourceOrderId?[['航服订单号',r.sourceOrderId],['航服团号',r.airGroup||'—'],['内部团号',r.internalGroup||'—'],['外部团号',r.externalGroup||'—']]:[]),['状态',F.receiptStatus(db,r)],['实际付款方',r.payer],['结算客户',r.customer||'待确认'],['到账金额',m(r.amount,r.currency)],['可处理余额',m(available,r.currency)],['已认款',m(parts.applied,r.currency)],['待复核',m(parts.claimPending,r.currency)],['预收已退 / 退款占用',m(parts.refunded,r.currency)+' / '+m(parts.refundPending,r.currency)],['收款银行',r.collectionAccount?.bank||'历史未留存'],['收款账号',r.collectionAccount?.number||'历史未留存'],['银行流水号',r.ref],['到账日期',r.date],['银行摘要',r.summary||'—'],['到账依据',r.proof||'—']]))+
 (available>0?section('本次处理',grid(field('结算客户','receiptCustomer',customer,'text',[['','客户待确认'],...customers],locked)+field('关联收款申请','receiptCollection',r.collectionId||'','text',receiptCollectionOptions(r,customer),!!r.collectionId)+field('处理方式','receiptMode','认领订单','text',['认领订单','保留客户预收'])+'<div id="af-payer-proof">'+field('付款关系核对依据','thirdProof','客户委托付款及订单资料已核对（演示）')+'</div>'+field('备注（选填）','receiptBasis',''))+'<div id="af-receipt-allocation">'+receiptAllocation(r,customer)+'</div><p id="af-allocation-summary" class="ab-muted"></p>'):'')+
 section('认款记录',cs.length?cs.map(c=>'<div class="af-record">'+ln(c.id)+' '+tag(c.state)+(c.transfer?ln(c.kind+' · '+c.transfer,true):'')+(c.thirdProof?ln('代付依据 · '+c.thirdProof,true):'')+c.lines.map(l=>'<p>'+originalOrder(l.orderId)+'　'+E(nodeLabel(l))+'　'+m(l.amount,r.currency)+'</p>').join('')+(c.state==='待复核'?grid(field('核对说明','claimReason-'+c.id,'到账、客户及订单金额已核对（演示）'))+btn('退回认领','claim-no',c.id)+btn('确认认款','claim-yes',c.id,true):'')+history(c)+'</div>').join(''):'<p class="ab-muted">尚未分配到订单</p>')+
 (returns.length?section('关联退款',returns.map(f=>'<div class="af-record">'+ln(f.id+' · '+m(f.amount,r.currency)+' · '+f.state)+link('查看退款','refund',f.id)+'</div>').join('')):'')+accountingTrace(r)+section('处理记录',history(r)),(r.collectionId?btn('查看收款申请','pay',r.collectionId):'')+(canTransfer(r)?btn('收款转团','transfer',n):'')+(F.refundChoices(db,r).length?btn('申请退款','receipt-return',n):'')+(available>0?btn('确认认款','receipt-handle',n,true):''),{kind:'receipt',id:n});
 $('#af-drawer .drawer-modal').classList.add('af-income-drawer');
 if(available>0)updateReceiptSummary();
}
function updateReceiptSummary(){
 const r=find('receipts',current.id),customer=val('receiptCustomer'),hold=val('receiptMode')==='保留客户预收';
 const area=$('#af-receipt-allocation');if(!area)return;
 area.hidden=hold;
 $('#af-payer-proof').hidden=hold||!customer||customer===r.payer;
 const allocated=hold?0:F.sum(allocations().map(l=>l.amount)),left=F.round(F.receiptAvailable(db,r)-allocated);
 const button=$('#af-footer [data-af=receipt-handle]');
 button.hidden=!customer||(!hold&&!allocated)||(hold&&r.purpose==='客户预收');
 button.textContent=hold?'留作预收':'确认认款';
 const summary=$('#af-allocation-summary');
 summary.classList.toggle('af-over',left<0);
 summary.textContent=!customer?'':hold?'留作客户预收 '+m(left,r.currency):'本次认领 '+m(allocated,r.currency)+' · '+(left<0?'超出到账 ':'原款剩余 ')+m(Math.abs(left),r.currency);
}
function newLink(ids=[]){requestCollection(ids.map(id=>F.get(db,'orders',id)),!ids.length);}
function paymentPage(n){let p;try{p=find('links',n);}catch(e){shell(head('演示收款单','',true)+'<div class="ab-empty">'+E(e.message)+'</div>');return;}F.invalidateLinks(db);const progress=F.collectionProgress(db,p);shell(head('演示收款单','',true)+'<div class="ab-track">'+section('收款信息',facts([['支付请求',p.id],['状态',progress.status],['收款公司',p.company],['客户',p.customer],['请求金额',m(F.sum(p.lines.map(l=>l.amount)),p.currency)],['已到账',m(p.received,p.currency)],['有效期',p.until.replace('T',' ')],['用途','HTML原型演示，不产生真实支付']]))+section('订单分配',table(['订单','本次请求'],p.lines.map(l=>'<tr><td>'+ln(l.orderId)+ln(l.nodeName?(l.nodeName+' · '+(l.dueDate||'到期日待确认')+(l.billingPeriod?' · '+l.billingPeriod+'账期':'')):'票款',true)+'</td><td>'+m(l.amount,p.currency)+'</td></tr>'),[null,180],true))+section('结果与记录',(progress.status==='余额待核'?ln('原单可收金额有变，请核对原申请。',true):['待支付','部分到账','支付失败','结果待查'].includes(p.state)?((role==='superadmin'||role==='finance')?btn(p.state==='结果待查'?'查询演示结果':'登记演示结果','pay-result',p.id,true):'')+(p.state!=='结果待查'&&(role==='superadmin'||['ticket','finance'].includes(role))?btn('关闭请求','close-link',p.id):''):'')+history(p))+'</div>');}
function paymentDrawer(n){collectionView(n,false);}
function payResult(n){
 const p=find('links',n),pending=p.pendingPayment;
 const rows=p.lines.map(l=>{
  const cap=F.collectionRemaining(db,p,l.orderId);
  const value=pending?pending.lines.find(x=>x.orderId===l.orderId)?.amount||0:cap;
  return '<tr><td>'+ln(l.orderId)+ln(l.nodeName||p.node,true)+'</td><td>'+m(cap,p.currency)+'</td><td><input class="af-amount-input" aria-label="分配 '+E(l.orderId)+'" type="number" min="0" step="0.01" data-allocate="'+E(l.orderId)+'" data-cap="'+cap+'" value="'+value+'" '+(pending?'readonly':'')+'></td></tr>';
 });
 open(p.state==='结果待查'?'查询支付结果':'登记演示支付结果',
 facts([['收款申请',p.id],['客户',p.customer],['收款方式',p.method],...(pending?[['原查询凭据',pending.ref]]:[])])+
 grid(field('结果','result','成功','text',['成功','失败','结果待查'])+field('本次到账合计','amount',0,'number',null,true)+field('回执编号 / 失败原因','ref','DEMO-PAY-'+Date.now()))+
 section('逐单到账',table(['订单 / 节点','申请未认','本次金额'],rows,[null,140,150],true)),btn('确认结果','save-pay',n,true),{kind:'pay',id:n,query:p.state==='结果待查'});updatePayTotal();
}
function updatePayTotal(){
 const input=layer.querySelector('[name="amount"]'),rows=[...layer.querySelectorAll('[data-allocate]')];
 if(input)input.value=F.sum(rows.every(x=>x.value==='')?rows.map(x=>x.defaultValue):allocations().map(l=>l.amount));
}
function paymentSource(s){
 if(s.type==='BSP')return section('清算账期',facts([['清算账户',s.clearingAccount||s.account],['账期',s.agreement],['扣款日',s.date],['账单',s.reconciliation||'待核验']])+a('查看 BSP 大账单','air-reconciliation.html?kind=BSP账单'+(s.reconciliation?'&id='+encodeURIComponent(s.reconciliation):'')));
 if(s.platform)return section('平台充值',facts([['平台账户',s.platform],['航司',s.supplier]])+btn('平台明细','platform',s.platform));
 if(s.settlement)return section('原团采购确认',facts([['原团号',s.group],['结算单',s.settlement],['原订单',s.confirmations.flatMap(c=>c.orderIds).join('、')]])+a('查看业务结算','air-settlement.html?id='+encodeURIComponent(s.settlement)));
 return s.charter?section('项目付款依据',facts([['项目编号',s.charter],...(s.inventoryId?[['原机位采购',s.inventoryId]]:[]),['合同节点',s.node],['原付款回单',s.receipt||'—']])+(window.caesarAirCharterEnabled?a('查看包机项目','../tour/air-charter-detail.html?id='+encodeURIComponent(s.charter)):'')+(s.inventoryId?a('查看原机位采购','../tour/resource-procurement-inventory.html?kind=air&contractNo='+encodeURIComponent(s.inventoryId)):'') ):s.confirmations?section('供应商确认单',table(['确认单','原订单','采购金额'],s.confirmations.map(c=>'<tr><td>'+a('查看 '+c.number,'../tour/air-import.html?tab='+encodeURIComponent('供应商确认单')+'&confirmation='+encodeURIComponent(c.id))+'</td><td>'+E(c.orderIds.join('、'))+'</td><td>'+m(c.total,s.currency)+'</td></tr>'),[210,null,140],true)):s.inventoryId?section('机位采购来源',facts([['采购编号',s.inventoryId],['往返日期',[s.inventoryDate,s.inventoryReturn].filter(Boolean).join(' / ')],['采购航班',s.inventoryFlights],['协议节点',s.node]])+a('查看原机位采购','../tour/resource-procurement-inventory.html?kind=air&contractNo='+encodeURIComponent(s.inventoryId))):s.changeId?section('原退改依据',facts([['退改单',s.changeId],['原订单',s.orderId],['原团号',s.group||'无团散票']])+btn('查看退改款项','legacy',s.changeId)):'';}
function confirmationInputs(s,r,draft){if(!s.confirmations)return '';const rows=F.confirmationBalance(db,s,r?.id||''),saved=draft?.confirmationAllocations||r?.confirmationAllocations;return section('本次付款分配',table([s.type==='BSP'?'票号':'确认单','已付 / 在途','可申请','本次金额'],rows.map(c=>'<tr><td>'+E(c.number)+'</td><td>'+m(c.paid,s.currency)+' / '+m(c.occupied,s.currency)+'</td><td>'+m(c.available,s.currency)+'</td><td><input type="number" min="0" step="0.01" data-confirmation-allocation="'+E(c.id)+'" aria-label="'+E(c.number)+'本次付款" value="'+(saved?(saved.find(l=>l.id===c.id)?.amount||0):c.available)+'"></td></tr>'),[null,180,140,150],true));}
document.addEventListener('input',e=>{if(e.target.matches('[data-confirmation-allocation]'))updateConfirmationTotal();});
function confirmationValues(){return [...layer.querySelectorAll('[data-confirmation-allocation]')].map(x=>({id:x.dataset.confirmationAllocation,amount:Number(x.value||0)}));}
function updateConfirmationTotal(){const x=layer.querySelector('[name="amount"]');if(x&&layer.querySelector('[data-confirmation-allocation]')){x.value=F.sum(confirmationValues().map(l=>l.amount));x.readOnly=true;}}
function refreshPayment(){
 // 重新进入、提交、审批和执行都核当前原单，避免用已打开的旧表单覆盖刚办完的记录。
 Object.assign(db,F.load({readOnly:true}));
 if(bdb)Object.assign(bdb,window.AirBusiness.load());
 window.AirDocuments?.syncSources(window.AirDocuments.load(),db);
 F.syncInvoiceConditions(db,window.AirClose?.load());
 if(window.AirPayables&&window.AirInventory&&window.AirCharter){
  window.AirPayables.historical(db,bdb);
  window.AirPayables.plans(db);
 }
}
function paymentBasis(s){
 const items=s.confirmations?.map(c=>c.number).filter(Boolean)||[];
 return [...new Set([s.agreement,s.node,s.reconciliation,...items,s.group||s.inventoryId||s.orderId].filter(Boolean))].join(' · ');
}
function paymentAmounts(s,r){
 const cash=n=>m(n,s.currency),v=F.sourceBalance(db,s),held=F.advanceApplied(db,s,'待确认');
 const fields=[['节点金额',cash(s.total)],['实付净额',cash(v.paid)],['已抵用',cash(F.advanceApplied(db,s))],
  ['付款在途',cash(F.round(v.occupied-held))],['待确认抵用',cash(held)],[r?'可新增申请':'可申请',cash(v.available)]];
 if(r&&F.paying(r))fields[3][0]='付款在途（含本单未付）';
 return facts(fields);
}
function paymentIdentity(s,r){
 return facts([['供应商',r?.supplier||s.supplier],['付款公司',s.company],['币种',s.currency],
  ['协议 / 账期',r?.agreement||s.agreement],['付款节点',r?.node||s.node],['到期日',r?.dueDate||s.date],
  [s.platform?'充值账户':'供应商收款账户',r?.account||s.account],['付款方式',F.recommend(s)],
  ['团号 / 项目 / 采购',s.group||s.charter||s.inventoryId||s.orderId||s.id]]);
}
function paymentIssue(issue){return issue?'<p class="ab-error" role="alert">'+E(issue)+'</p>':'';}
function newRequest(n='',sourceId='',draft=null,choose=!n&&!sourceId){
 F.syncInvoiceConditions(db,window.AirClose?.load());
 const r=n?find('requests',n):null;
 const candidates=db.sources.filter(see).filter(x=>!x.paymentHold&&x.checked&&F.sourceBalance(db,x).available>0&&(!x.invoiceRequired||x.invoice==='已核验'));
 const s=r?find('sources',r.source):sourceId?find('sources',sourceId):candidates[0];
 if(!s)return open('申请付款',ln('暂无可请款的付款依据',true));
 const t=F.sourceBalance(db,s),ready=F.accountReady(db,s),issue=F.paymentCheck(db,s),recheck=!s.platform&&!ready;
 const selector=choose?grid(field('协议 / 费用','source',s.id,'text',candidates.map(x=>[x.id,x.supplier+' · '+x.agreement+' · '+x.node+' · '+(x.group||x.id)]))):'<input type="hidden" name="source" value="'+E(s.id)+'">';
 const condition=s.platform?'':facts([['账户审核',ready?'财务已核':'待核对'],...(s.type==='BSP'?[]:[['成本凭证',s.invoiceRequired?s.invoice+' · 付款前须核验':s.invoice||'待收票']]),['账单核验',s.checked?'已核验':'待核验']]);
 const accountAction=s.platform?'':btn('核对收款账户','account',s.id,recheck);
 const basis=draft?.basis??r?.basis??paymentBasis(s);
 const amount=Math.min(r?.amount??t.available,t.available);
 const prepay=AP&&s.allowAdvance?AP.advanceLinks(window.AirPayables.view(db,s)):'';
 open(n?'重提付款申请':'申请付款',selector+
  section('付款依据',paymentIdentity(s)+condition+paymentIssue(issue)+accountAction)+
  section('本次可申请',paymentAmounts(s)+prepay)+
  confirmationInputs(s,r,draft)+section('申请信息',grid(field('申请金额','amount',draft?.amount??amount,'number')+
   field('期望付款日期','date',draft?.date??r?.date??s.date,'date')+field('申请依据','basis',basis)))+
  paymentSource(s),!issue&&t.available>0?btn('提交申请','save-request',n,true):'',
  {kind:'new-request',id:n,source:s.id,choose,account:s.account,accountBasis:s.accountBasis,origin:paymentBasis(s),supplier:s.supplier,due:s.date,total:s.total,limit:t.available});
 updateConfirmationTotal();if(draft)dirty=true;
}
function account(n,keep=false){const s=find('sources',n);if(!keep)accountResume={id:current?.id||'',source:n,role,choose:current?.choose,draft:{...fields(['amount','date','basis']),confirmationAllocations:confirmationValues()}};const rows=F.accountCandidates(db,n,role);open('供应商收款账户',facts([['供应商',s.supplier],['付款公司',s.company],['币种',s.currency],['原协议节点',s.agreement+' / '+s.node]])+section('财务账户档案',table(['开户名称 / 银行','收款账户','审核状态','核对依据'],rows.map(x=>'<tr><td>'+ln(x.name)+ln(x.bank,true)+'</td><td>'+E(x.account)+'</td><td>'+E(x.state)+'</td><td>'+E(x.basis)+'</td></tr>'),[null,150,130,210],true))+(rows.some(x=>x.state==='财务已审核')?'':'<p class="ab-error">本供应商暂无匹配的已审账户，请财务完成账户资料审核后再办理。</p>')+section('本节点账户核对记录',history(s))+((role==='superadmin'||role==='finance')?grid(field('本次引用已审账户','accountId',s.accountId||rows.find(x=>x.state==='财务已审核')?.id||'','text',[['','请选择已审核账户'],...rows.filter(x=>x.state==='财务已审核').map(x=>[x.id,x.account+' · '+x.name])])+field('本次核对依据','basis','核对本供应商财务已审账户（演示）')):'<p class="ab-muted">票务可查看账户资料，由收付会计核对后引用。本页不会将待审账户改为已审。</p>'),btn('返回申请','account-back')+((role==='superadmin'||role==='finance')?(rows.some(x=>x.state==='财务已审核')?btn('引用并返回','select-account',n,true):''):btn('切换财务核对','account-finance',n,true)),{kind:'account',source:n});}
function resumeAccount(){const saved=accountResume;if(!saved)throw Error('原申请上下文已失效，请重新打开付款申请');role=saved.role;render();newRequest(saved.id,saved.source,saved.draft,saved.choose);}
function purchase(n){
 if(!db.sources.some(x=>x.id===n)&&window.AirPayables){
  const plan=window.AirPayables.plans(db).find(x=>x.id===n);
  if(plan&&!plan.deposit&&!plan.platform){db.sources.push(plan);persist();}
 }
 const s=find('sources',n),A=window.AirClose;if(!A)throw Error('票据工作区尚未载入');const invoices=A.load(),r=role,v=A.procurementView(invoices,db,n,F,r);if(!A.save(invoices))throw Error('当前浏览器未能保存采购收票对应，请保留本页');open('采购款票 · '+s.agreement,paymentSource(s)+(AP?AP.summary(s,false)+AP.slips(s):'')+section('采购与款票',facts([['供应商',s.supplier],['采购协议 / 节点',s.agreement+' / '+s.node],['公司 / 币种',s.company+' / '+s.currency],['采购金额',m(s.total,s.currency)],['已付净额',m(v.funds.paid,s.currency)],['在途申请',m(v.funds.occupied,s.currency)],['已核收票',m(v.balance.issued,s.currency)],['未收票金额',m(v.balance.available,s.currency)],['收票条件',s.invoiceRequired?'协议要求付款前核验':'协议允许后补，收票与付款分别办理']]))+section('本采购付款',table(['付款申请 / 回执','申请金额','实际退回','状态','操作'],v.payments.map(x=>'<tr><td>'+ln(x.id)+ln(x.ref||'尚未执行',true)+'</td><td>'+m(x.amount,s.currency)+'</td><td>'+m(F.sum((x.returns||[]).map(x=>x.amount)),s.currency)+'</td><td>'+E(x.state)+'</td><td>'+link('详情','request',x.id)+'</td></tr>'),[null,140,140,100,88],true)+'<p class="ab-muted">期初已付 '+E(m(s.paid,s.currency))+'；原付款及退回流水分别保留。</p>')+section('本采购成本凭证',table(['成本凭证','本采购分配金额','状态'],v.invoices.map(i=>'<tr><td>'+ln(i.no)+ln(i.id,true)+'</td><td>'+m(i.items.filter(x=>x.source===v.source.id).reduce((n,x)=>n+x.amount,0),s.currency)+'</td><td>'+E(i.state)+'</td></tr>'),[null,190,130],true))+a('办理成本收票','finance-invoice.html?business=airclose&purchase='+encodeURIComponent(n)+'&actor='+((role==='superadmin'||['ticket','finance'].includes(role))?role:'finance')),(role==='superadmin'||['ticket','finance'].includes(role))&&v.funds.available>0&&!s.paymentHold&&!F.uncheckedReturn(db,s)&&s.checked&&(!s.invoiceRequired||s.invoice==='已核验')?btn('继续申请付款','purchase-pay',n,true):'');}
function operation(type,r){const canApplicant=(role==='superadmin'||['ticket','finance'].includes(role))&&(role==='superadmin'||r.applicant===F.roles[role].id);let foot='';if(r.state==='审批中')foot=a('审批记录',reviewPath(type,r.id))+(canApplicant?btn('撤回','withdraw',type+'|'+r.id):'');if(['退回补充','已撤回'].includes(r.state)&&canApplicant)foot=btn('修改重提',type==='requests'?'new-request':'new-refund',r.id,true);if(['待执行','执行失败','结果待查'].includes(r.state)&&(role==='superadmin'||role==='cashier')){
 const issue=type==='requests'&&F.paymentCheck(db,find('sources',r.source),r);
 foot=issue&&r.state!=='结果待查'?a('核对原审批',reviewPath(type,r.id)):btn(r.state==='结果待查'?'查询结果':r.state==='执行失败'?'重新执行':'执行','execute',type+'|'+r.id,true);
}return foot;}
function confirmationRecord(r){return r.confirmationAllocations?section('确认单分配',table(['确认单','申请分配','实际已付'],r.confirmationAllocations.map((c,i)=>{const paid=F.paymentParts(r).find(l=>l.id===c.id)?.amount||0;return '<tr><td>'+E(c.number)+'</td><td>'+m(c.amount,r.currency)+'</td><td>'+m(paid,r.currency)+'</td></tr>'; }),[null,160,160],true)):'';}
function request(n){
 const r=find('requests',n),s=find('sources',r.source),cash=x=>m(x,r.currency);
 const returned=F.sum((r.returns||[]).map(x=>x.amount)),issue=['审批中','待执行','执行失败','结果待查'].includes(r.state)?F.paymentCheck(db,s,r):'';
 const active=F.paying(r)||r.state==='执行失败',left=F.round(r.amount-F.executed(r));
 const summary=section('付款申请',facts([['申请单号',r.id],['状态',r.state],['期望付款日期',r.date],
  ['申请金额',cash(r.amount)],['实际已付',cash(F.executed(r))],[active?'本单未付':'未执行金额',cash(left)],
  ['申请依据',r.basis],['原付款退回',cash(returned)],['原单实付净额',cash(F.netPayment(r))],
  ...(r.pendingExecution?[['本次待查',cash(r.pendingExecution.amount)],['原查询凭据',r.pendingExecution.ref||r.ref]]:[]),
  ...(r.state==='执行失败'?[['失败原因',r.ref]]:[])])+paymentIssue(issue));
 const origin=section('原付款依据',paymentIdentity(s,r)+paymentAmounts(s,r));
 const traces=(AP?.slips(s,r)||'')+(r.returns?.length?section('实际退回',r.returns.map(t=>facts([['到账日',t.date],['退回流水',t.ref],['金额',cash(t.amount)],['退回依据',t.basis]])).join('')):'');
 const related=s.platform||s.deposit?'':section('采购款票',a('查看本采购款票',path('tab='+encodeURIComponent('付款办理')+'&purchase='+encodeURIComponent(s.id)+'&actor='+role)));
 const actions=operation('requests',r)+(s.confirmations&&r.returns?.some(t=>!t.reviewed)?btn('核对退回','ap-return-check',n):'')+
  (['已完成','余款已终止'].includes(r.state)&&!s.platform&&!s.deposit&&F.netPayment(r)>0?btn('登记退回','payment-return',n):'');
 open('付款申请详情',summary+traces+confirmationRecord(r)+origin+paymentSource(s)+(AP?.summary(s)||'')+related+
  (s.history?.length?section('账户核对记录',history(s)):'')+accountingTrace(r)+section('办理记录',history(r)),actions,{kind:'payment-record',requestId:n});
}
function excess(o){
 const pending=db.refunds.filter(f=>f.orderId===o.id&&!['退回补充','已撤回','已完成'].includes(f.state));
 return Math.max(0,F.round(F.received(db,o)-F.sale(o)-F.sum(pending.map(f=>f.amount))));
}
function excessPanel(o){
 if(!bdb?.changes.some(c=>c.orderId===o.id&&c.repricing&&c.effective)||F.sale(o)===null||!excess(o))return '';
 const sources=db.receipts.filter(r=>F.refundAvailable(db,r,o.id)>0);
 return section('调价后多收款项',ln('扣除已申请退款后，多收 '+m(excess(o),o.currency))+
   sources.map(r=>'<div class="af-record">'+ln(r.ref)+' '+ln('本笔可退 '+m(Math.min(excess(o),F.refundAvailable(db,r,o.id)),o.currency),true)+
     link('申请退款','price-refund',o.id+'|'+r.id)+'</div>').join(''));
}
function newRefund(n='',receiptId='',adjusted=null){
 const retry=n?find('refunds',n):null,locked=retry?.receipt||receiptId;
 const originals=db.receipts.filter(x=>see(x)&&(locked?x.id===locked:F.refundChoices(db,x).length));
 if(!originals.length){open('申请客户退款',ln('暂无可退原款。',true));return;}
 const original=originals.find(x=>F.receiptAvailable(db,x)>0)||originals[0];
 open(n?'重提退款申请':'申请客户退款',
 grid(field('原到账款','receipt',original.id,'text',originals.map(x=>[x.id,x.ref+' · '+(x.customer||x.payer)+' · '+m(x.amount,x.currency)]),!!locked)+
 field('退款来源','orderId','','text',[],!!(adjusted||retry)))+
 '<div id="af-refund-available"></div>'+
 section('原路退款',grid(field('退款金额','amount','','number')+field('原付款方 / 收款人','payee',original.payer,'text',null,true)+field('原路收款账户','account',retry?.account||'原付款账户尾号 5566（演示）')+field('退款依据','basis'))),
 btn('提交退款','save-refund',n,true),{kind:'new-refund',id:n,fromReceipt:receiptId,adjusted:adjusted?.id});
 updateRefund(true);
}
function updateRefund(reset){
 const original=find('receipts',val('receipt')),retry=current.id?find('refunds',current.id):null;
 const choices=F.refundChoices(db,original,current.id),fixed=current.adjusted||retry?.orderId||'';
 const order=layer.querySelector('[name=orderId]');
 if(reset){
  const ids=retry||current.adjusted?[fixed]:choices.map(x=>x.orderId);
  order.innerHTML=opts(ids.map(id=>[id,id?'订单实收 · '+id:'未认领余款 / 客户预收']),ids[0]);
  layer.querySelector('[name=payee]').value=original.payer;
  layer.querySelector('[name=account]').value=retry?.account||'原付款账户尾号 5566（演示）';
 }
 const split=F.refundBreakdown(db,original,order.value,current.id);
 const cap=current.adjusted?Math.min(excess(find('orders',current.adjusted)),split.available):split.available;
 const amount=layer.querySelector('[name=amount]');
 amount.value=Math.min(cap,retry?.amount??cap);amount.max=cap;
 layer.querySelector('[name=basis]').value=retry?.basis||(current.adjusted?'票前调价，多收款原路退回（演示）':order.value?'原订单已核准退款（演示）':'未使用余款退回原付款方（演示）');
 $('#af-refund-available').innerHTML=refundFacts(original,split,cap);
 $('#af-footer [data-af=save-refund]').hidden=cap<=0;
}
function refundFacts(original,split,cap,label='本次可退'){
 const money=n=>m(n,original.currency);
 return facts([['原流水',original.ref],['原到账单',original.id],['原款金额',money(original.amount)],
  [split.orderId?'本流水分给该单':'已认款及待复核',money(split.orderId?split.assigned:F.round(original.amount-split.available-split.held-split.paid))],
  [label==='本次可退'?'该来源已退 / 占用':'其他申请已退 / 占用',money(split.paid)+' / '+money(split.held)],[label,money(cap)]]);
}
function refundEvidence(r){
 const original=find('receipts',r.receipt),split=F.refundBreakdown(db,original,r.orderId,r.id);
 return section('退款来源',facts([['原付款方',original.payer],['退回账户',r.account],['原订单',r.orderId||'未用余款']])+refundFacts(original,split,split.available,'扣除其他申请后可退')+
  (F.executed(r)?facts([['本单已退',m(F.executed(r),r.currency)],['本单剩余',m(F.round(r.amount-F.executed(r)),r.currency)]]):''));
}
function refund(n){const r=find('refunds',n),original=F.get(db,'receipts',r.receipt);open('客户退款',section('原款与退款',facts([['退款申请',r.id],['状态',r.state],['客户',r.customer],['原流水',original.ref],['原订单',r.orderId||'未认领预收款'],['申请金额',m(r.amount,r.currency)],['实际已退',m(F.executed(r),r.currency)],['原退改单',r.changeId||'普通退款'],['收款人',r.payee],['原路账户',r.account],['申请依据',r.basis],['执行回执',r.ref||'未执行']]))+section('逐次执行',table(['实际日期','实际金额','我方付款账户','银行回执'],(r.executions||[]).map(x=>'<tr><td>'+E(x.date)+'</td><td>'+m(x.amount,r.currency)+'</td><td>'+E(x.account)+'</td><td>'+E(x.ref)+'</td></tr>'),[130,130,null,180],true))+accountingTrace(r)+history(r),btn('查看原款','receipt',r.receipt)+operation('refunds',r));}
function execute(type,n){
 const r=find(type,n),query=r.state==='结果待查',pay=type==='requests',s=pay?find('sources',r.source):null;
 const left=F.round(r.amount-F.executed(r)),account=r.pendingExecution?.account||r.executions?.at(-1)?.account||'航服'+(r.currency==='CNY'?'人民币':r.currency)+'付款户（演示）';
 const evidence=pay?paymentIdentity(s,r)+paymentIssue(query&&F.paymentCheck(db,s,r)?'付款条件有变，仅核对原银行请求，不再发起付款':F.paymentCheck(db,s,r))+confirmationRecord(r):refundEvidence(r);
 const amount=r.pendingExecution?.amount??left;
 open(query?'查询原执行结果':'登记执行结果',
  section('本次执行',facts([['单据',r.id],['状态',r.state],['批准金额',m(r.amount,r.currency)],[pay?'已付':'已退',m(F.executed(r),r.currency)],['剩余未执行',m(left,r.currency)],
    ...(query?[['原查询凭据',r.pendingExecution?.ref||r.ref]]:[])])+evidence)+
  section('银行结果',grid(field('执行结果','result','成功','text',['成功','失败','结果待查'])+
   field('本次执行金额','executeAmount',amount,'number',null,query)+field('实际执行日期','executeDate',F.today(),'date')+
   field('我方付款账户','executeAccount',account,'text',null,query)+field('银行回执 / 查询凭据 / 失败原因','ref','DEMO-FUND-'+Date.now()))),
  btn('确认结果','save-execute',type+'|'+n,true),{kind:pay?'payment-execution':'execute',query,requestId:n,amount});
}
function paymentReturn(n){const r=find('requests',n);open('登记付款退回',facts([['原付款',r.id],['可退上限',m(F.netPayment(r),r.currency)]])+grid(field('实际退回金额','amount',Math.min(500,F.netPayment(r)),'number')+field('到账日期','date',F.today(),'date')+field('退回流水号','ref','BANK-RETURN-'+Date.now())+field('退回原因及凭据','basis','原采购款退回到账（演示）')),btn('确认到账','save-return',n,true));}
function platformOverview(p){
 if(!window.AirPayables)return '';
 const v=AirPayables.platform(db,p);
 return section('平台收支',facts([['充值',m(v.charged,p.currency)],['出票扣款',m(v.deducted,p.currency)],['退票返余额',m(v.refund,p.currency)],['退回银行',m(v.bank,p.currency)],['净票款',m(v.net,p.currency)],['期末余额',m(v.ending,p.currency)]]));
}
function platform(n){const p=find('platforms',n),ms=db.movements.filter(x=>x.account===n);open('平台预付 · '+p.name,platformOverview(p)+section('账户余额',facts([['账面余额',m(F.platformBalance(db,p),p.currency)],['可用余额',m(F.platformBalance(db,p)-p.frozen,p.currency)],['期初余额',m(p.opening,p.currency)],['冻结金额',m(p.frozen,p.currency)],['平台余额',p.reconciliation?m(p.reconciliation.balance,p.currency):'尚未核对'],['核对差额',p.reconciliation?m(p.reconciliation.difference,p.currency):'尚未核对'],['核对日期',p.reconciliation?.date||'尚未核对'],['核对依据',p.reconciliation?.proof||'尚未核对']]))+section('逐笔变动',table(['日期 / 交易号','业务','关联订单 / 原交易','金额'],ms.map(x=>'<tr><td>'+ln(x.date)+ln(x.ref,true)+'</td><td>'+E(x.kind)+'</td><td>'+ln(x.orderId||x.original||'—')+ln(x.airlineOrder||'',true)+(x.original?ln('原扣款 '+db.movements.find(y=>y.id===x.original)?.ref,true):'')+(x.bankRefund?ln('含退票款 '+m(x.bankRefund.amount,p.currency)+' · '+x.bankRefund.ref,true)+ln('原扣款 '+x.bankRefund.debit+' · '+x.bankRefund.order,true):'')+ln(x.basis,true)+(x.paymentId?btn('原付款','request',x.paymentId):'')+(x.orderId?btn('订单收付','order',x.orderId):'')+(bdb?.settlements||[]).filter(s=>s.lines.some(l=>l.orderId===x.orderId)).map(s=>a('结算 '+s.id,'air-settlement.html?id='+encodeURIComponent(s.id))).join('')+'</td><td>'+m(x.amount,p.currency)+'</td></tr>'),[null,115,225,150],true))+history(p),((role==='superadmin'||['ticket','finance'].includes(role))?btn('申请充值','platform-topup',n):'')+((role==='superadmin'||role==='finance')?btn('登记变动','movement',n,true)+btn('余额核对','reconcile',n):''));}
function movement(n){
 const p=find('platforms',n),os=orders().filter(o=>o.company===p.company&&o.currency===p.currency&&o.source==='航司平台'&&(!o.platformAccount||o.platformAccount===n)&&(!o.carrier||o.carrier===p.supplier));
 const debits=db.movements.filter(x=>x.account===n&&x.kind==='扣款'&&x.amount>F.sum(db.movements.filter(y=>y.original===x.id).map(y=>y.amount))).reverse();
 const credits=db.movements.filter(x=>x.account===n&&x.kind==='退款回余额'&&x.amount>F.sum(db.movements.filter(y=>y.bankRefund?.credit===x.id).map(y=>y.bankRefund.amount)));
 open('登记平台变动',facts([['账户',p.name],['可用余额',m(F.platformBalance(db,p)-p.frozen,p.currency)]])+grid(field('变动类型','kind','扣款','text',['扣款','退款回余额','退回银行'])+field('金额','amount',100,'number')+field('平台交易号','ref','PT-'+Date.now())+field('变动依据 / 银行到账回单','basis','平台变动凭据（演示）')+field('退回银行款项来源','refundId','','text',[['','平台备款'],...credits.map(x=>[x.id,'含退票款 '+x.ref+' · '+x.airlineOrder])])+field('关联订单','orderId',os[0]?.id,'text',os.map(o=>[o.id,o.id+' · '+o.customer]))+field('航司订单号','airlineOrder','CA-'+Date.now())+field('原扣款','original',debits[0]?.id,'text',debits.map(x=>[x.id,x.ref+' · '+x.airlineOrder+' · '+m(x.amount,p.currency)]))),btn('确认变动','save-movement',n,true),{kind:'platform-movement'});
 movementFields();
}
function movementFields(){
 for(const k of ['orderId','airlineOrder','original','refundId'])layer.querySelector('[name="'+k+'"]').closest('label').hidden=val('kind')!==(k==='original'?'退款回余额':k==='refundId'?'退回银行':'扣款');
}
function credits(){
 const source=new URLSearchParams(location.search);
 source.delete('credits');
 location.href='../tour/air-customers.html?'+new URLSearchParams({from:'funds',returnQuery:source.toString()});
}
function orderPayments(n){
 const sources=db.sources.filter(s=>s.orderId===n||s.confirmations?.some(c=>c.orderIds.includes(n)));
 const movements=db.movements.filter(x=>x.orderId===n);
 return sources.map(s=>section('采购付款 · '+s.agreement,btn('查看采购','purchase',s.id)+(AP?.slips(s)||''))).join('')+
  (movements.length?section('平台净抵用',facts([['净票款',m(F.sum(movements.map(x=>x.kind==='扣款'?x.amount:-x.amount)),movements[0].currency)],['平台交易',movements.map(x=>x.ref).join('、')]])):'');
}
function order(n){const o=find('orders',n),c=F.creditCheck(db,o);open('订单收付 · '+n,originalOrder(n,'返回原单核对出票')+excessPanel(o)+originalFunds([n])+orderPayments(n)+section('客户款项',facts([['客户',o.customer],['关联团期',o.externalGroup||o.group||'无团散票'],['应收',m(F.sale(F.get(db,'orders',o.id)),o.currency)],['已认领',m(F.received(db,o),o.currency)],['尚可认领',m(F.due(db,o),o.currency)],['结算方式',c.terms],['资金校验',c.allowed?(c.exception?'例外已批准':'满足演示条款'):c.reasons.join('；')],['有效期',c.credit.until||'无信用授权']]))+section('客户收款节点',(o.installments||[]).length?facts(o.installments.map((x,i)=>[['一押','二押','尾款'][i]||'第'+(i+1)+'次',x.date+' · '+m(x.amount,o.currency)])):'<p class="ab-muted">本单一次收款</p>')+'<p class="ab-muted">客户收款节点与供应商协议押款分别办理；信用授权不等于已收款。</p>'+section('本单例外',db.exceptions.filter(x=>x.orderId===n).map(x=>'<div class="af-record">'+tag(x.state)+' '+E(x.basis)+a('审批记录',reviewPath('exceptions',x.id))+'</div>').join('')||'<p class="ab-muted">无例外记录</p>'),(role==='superadmin'||['ticket','finance'].includes(role))?(F.monthly(o)?monthlyLink(o):F.collectible(o)&&F.due(db,o)>0&&!o.retailSource?btn('收款安排','new-link-order',n,true):'')+((role==='superadmin'||role==='ticket')&&!c.allowed&&!o.retailSource?btn('申请例外','exception',n):''):'');}
function approvalList(){const rows=[...db.requests.map(x=>({...x,type:'requests',customer:F.get(db,'sources',x.source).supplier})),...db.refunds.map(x=>({...x,type:'refunds'})),...db.exceptions.map(x=>({...x,type:'exceptions'}))].filter(see);shell(head('航服资金审批',a('返回审批中心','approvals.html'))+'<div class="ab-surface">'+table(['申请单','业务','客户 / 供应商','金额','申请依据','状态','操作'],rows.map(r=>'<tr><td>'+E(r.id)+'</td><td>'+E(r.kind)+'</td><td>'+E(r.customer||r.payee||'客户待确认')+'</td><td>'+m(r.amount,r.currency)+'</td><td>'+E(r.basis)+'</td><td>'+tag(r.state)+'</td><td class="af-sticky">'+link(r.state==='审批中'&&(role==='superadmin'||role==='supervisor')?'审批':'详情','review',r.type+'|'+r.id)+'</td></tr>'),[null,105,190,150,200,108,88])+'</div>');}
function review(type,n){
 if(type==='requests'){
  refreshPayment();
  const r=find(type,n),s=find('sources',r.source),issue=F.paymentCheck(db,s,r);
  const waiting=r.state==='审批中',canReturn=issue&&['待执行','执行失败'].includes(r.state);
  const note=issue?'退回原因':'审批意见';
  const decision=waiting||canReturn?grid(field(note,'reason',issue||'已核对原单、账户及本次金额（演示）')):'';
  const actions=waiting?btn('退回','review-no',type+'|'+n)+(issue?'':btn('批准','review-yes',type+'|'+n,true)):
   a('原付款申请',path('tab=付款办理&request='+encodeURIComponent(n)))+(canReturn?btn(F.executed(r)?'终止未付余款':'退回重提','return-payment',n,true):'');
  open('付款审批',section('申请信息',facts([['申请单号',n],['状态',r.state],['申请金额',m(r.amount,r.currency)],['期望付款日期',r.date],['申请依据',r.basis],['本单已付',m(F.executed(r),r.currency)]])+
   ((waiting||canReturn||r.state==='结果待查')?paymentIssue(issue):''))+
   section('付款依据',paymentIdentity(s,r)+paymentAmounts(s,r))+confirmationRecord(r)+decision+section('办理记录',history(r)),actions,{kind:'payment-review',requestId:n});
  return;
 }
 const r=find(type,n);open(type==='refunds'?'退款审批':'资金审批 · '+r.id,facts([...(type==='refunds'?[['退款申请',r.id],['结算客户',r.customer||'客户待确认']]:[['业务',r.kind]]),['申请金额',m(r.amount,r.currency)],['依据',r.basis],['状态',r.state]])+(type==='refunds'?refundEvidence(r):'')+(r.source?facts([['供应商',F.get(db,'sources',r.source).supplier],['协议 / 节点',F.get(db,'sources',r.source).agreement+' / '+F.get(db,'sources',r.source).node],['付款账户',r.account||F.get(db,'sources',r.source).account]]):'')+history(r)+(r.state==='审批中'&&(role==='superadmin'||role==='supervisor')?grid(field('审批意见','reason','已核对原单、原款及本次金额（演示）')):''),r.state==='审批中'&&(role==='superadmin'||role==='supervisor')?btn('退回','review-no',type+'|'+n)+btn('批准','review-yes',type+'|'+n,true):type==='requests'?a('原付款申请',path('tab=付款办理&request='+encodeURIComponent(n))):type==='refunds'?a('原退款申请',path('tab=客户退款&refund='+encodeURIComponent(n))):'');}
function legacy(n){const c=bdb?.changes.find(c=>c.id===n);if(c?.repricing)return order(c.orderId);if(!CFV)throw Error('退改原款视图尚未载入');CFV.show(n);}
function exportRows(){const headers=tab==='客户预收'?['结算客户','收款公司','币种','累计到账','已用于订单','认领中','已退余额','退款处理中','可用预收','最近到账']:tab==='收款申请'?['申请单','客户','收款方式','收款账户','币种','申请金额','已到账认款','未认款','到账待分','认款待复核','原单可收额减少','尚缺来款','状态']:tab==='到账认款'?['到账单','付款方','客户','收款账户','银行流水','摘要','到账日','币种','到账金额','已认款','认款待复核','预收已退','退款占用','可处理余额','关联申请','状态']:tab==='付款办理'?['申请单','供应商','协议节点','币种','申请金额','实际已付','未核销笔数','执行状态','回执']:tab==='客户退款'?['申请单','客户','原订单','币种','退款金额','实际已退','原流水','状态','依据']:['平台账户','航司','账户名称','币种','账面余额','可用余额','状态'];const rows=exportData.map(r=>tab==='客户预收'?[r.customer,r.company,r.currency,r.incoming,r.applied,r.claimPending,r.refunded,r.refundPending,r.available,r.date]:tab==='收款申请'?[r.id,r.customer,r.method,r.collectionAccount?.name||'',r.currency,r.amount,r.received,r.progress.remaining,r.progress.free,r.progress.pending,r.progress.changed,r.progress.missing,r.state]:tab==='到账认款'?[r.id,r.payer,r.customer||'待确认',r.collectionAccount?.name||'',r.ref,r.summary||'',r.date,r.currency,r.amount,r.parts.applied,r.parts.claimPending,r.parts.refunded,r.parts.refundPending,r.parts.available,r.collectionId,r.state]:tab==='付款办理'?[r.id,r.supplier,r.agreement+' / '+r.node,r.currency,r.amount,r.paid,r.uncleared,r.state,(r.executions||[]).map(x=>x.ref).join('、')||r.ref||'']:tab==='客户退款'?[r.id,r.customer,r.orderId||'未认领预收',r.currency,r.amount,r.actual,r.originalRef,r.state,r.basis||r.reason||'']:[r.id,r.supplier,r.name,r.currency,F.platformBalance(db,r),F.platformBalance(db,r)-r.frozen,r.state]);const csv='\uFEFF'+[headers,...rows].map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const x=document.createElement('a');x.href=url;x.download='航服资金-'+tab+'.csv';x.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}

function fields(names){return Object.fromEntries(names.map(n=>[n,val(n)]));}
function downloadCSV(name,headers,rows){const csv='\uFEFF'+[headers,...rows].map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const AP=window.AirPayableView?.({db,bdb,q,syncRoute,E,ln,m,tag,btn,link,a,opts,table,facts,section,open,render,persist,find,request,newRequest,downloadCSV,paymentSource,confirm,context:()=>current});
const CFV=window.createAirChangeFundsViews?.({getFunds:()=>db,getBusiness:()=>bdb,open,section,facts,grid,field,btn,link,table,ln,m,E,val,persist,render,notify,newRequest,refund,collectionView,request});
function act(action,n){
 if(action==='order-pay')return AirDemand.purchaseList({refresh(){db=F.load();F.syncSettlementOrders(db,AirOrders.load().orders,bdb);render();}});
 if(AP?.handle(action,n))return;if(CFV?.handle(action,n,current))return;F.syncInvoiceConditions(db,window.AirClose?.load());switch(action){
case 'tab':tab=n;syncRoute(true);render();break;case 'search':filters[tab]=Object.fromEntries(['keyword','currency','status','method','account','from','to','balance','schedule'].map(k=>[k,root.querySelector(k==='keyword'?'#af-search':'#af-'+k)?.value.trim()||'']));syncRoute(true);render();break;case 'reset':filters[tab]={};syncRoute(true);render();break;case 'back':location.href=path();break;
case 'close':close();break;case 'confirm-cancel':$('#af-confirm').classList.remove('show');$('#af-confirm').setAttribute('aria-hidden','true');break;case 'confirm-yes':$('#af-confirm').classList.remove('show');$('#af-confirm').setAttribute('aria-hidden','true');confirmFn?.();break;
case 'due-list':dueList();break;
case 'due-back':if(dirty)confirm('本次填写尚未保存，确认返回待收订单？',()=>dueList());else dueList();break;
case 'due-search':receivableFilter=Object.fromEntries(['keyword','currency','category','node','period','deadline','from','to','status'].map(k=>[k,val('due'+k[0].toUpperCase()+k.slice(1)).trim()]));dueList();break;
case 'due-reset':receivableFilter={status:'未收齐'};receivableSelected.clear();dueList();break;
case 'due-order':dueOrder(n);break;
case 'due-collect':collectDue(F.receivables(db).filter(r=>receivableSelected.has(r.id)));break;
case 'due-collect-one':collectDue(F.receivables(db).filter(r=>r.id===n));break;
case 'due-export':exportDue();break;
case 'advance':advance(n);break;
case 'advance-back':if(dirty)confirm('本次填写尚未保存，确认返回客户预收？',()=>advance(n));else advance(n);break;
case 'advance-allocate':advanceAllocate(n);break;
case 'advance-use':{const plan=selectedAdvancePlan();F.advanceUse(db,n,plan,val('advanceBasis')||'客户预收核销确认（演示）',val('advanceThirdProof')||'客户委托付款资料核对（演示）',role);persist();render();advance(n);notify('预收已用于所选订单，未增加新到账');break;}
case 'advance-return':advanceReturn(n);break;
case 'advance-refund-save':{const r=find('receipts',val('advanceReturnSource'));F.refund(db,{receipt:r.id,amount:val('advanceRefundAmount')||F.receiptAvailable(db,r),payee:r.payer,account:val('advanceRefundAccount')||'原付款账户尾号 5566（演示）',basis:val('advanceRefundBasis')||'未使用预收余额退回（演示）'},role);persist();render();advance(n);notify('退款申请已保留，金额计入退款处理中');break;}
case 'advance-receipt':case 'advance-order':case 'advance-refund-detail':{const key=current.advanceKey;if(action==='advance-receipt')receipt(n);else if(action==='advance-order')order(n);else refund(n);advanceTrail(key);break;}
case 'collection-view':collectionView(n,true);break;
case 'collection-submit':{let ids=selectedCollectionIds();if(!ids.length)ids=current.ids.slice(0,1);const existing=db.links.find(p=>['待支付','部分到账','支付失败','结果待查'].includes(p.state)&&p.lines.some(l=>ids.includes(l.orderId)));if(existing){collectionView(existing.id,false);notify('已有收款申请，请先查看原申请');break;}
 const p=F.createLink(db,ids,new Date(Date.now()+Number(val('collectionHours')||24)*3600000).toISOString(),role,{method:val('collectionMethod'),accountId:val('collectionAccount'),node:collectionLabel(),remark:val('collectionRemark'),lines:[...layer.querySelectorAll('[data-request-order]')].filter(x=>ids.includes(x.dataset.requestOrder)).map(x=>({orderId:x.dataset.requestOrder,nodeKey:x.dataset.requestNode||'',amount:x.value===''?x.dataset.default:x.value}))});dirty=false;persist();render();collectionView(p.id,false);notify('收款申请已生成，实际收款金额未变');break;}
case 'collection-close':confirm('关闭此申请的未收部分？已到账款项保留。',()=>{F.closeLink(db,n,role);dirty=false;persist();collectionView(n,false);});break;
case 'collection-copy':navigator.clipboard.writeText(collectionUrl(n)).then(()=>notify('演示链接已复制')).catch(()=>notify('复制未成功，请选中链接复制'));break;
case 'new-advance':chooseAdvance();break;
case 'order-advance':newReceipt('',n);break;
case 'unassigned-advance':newReceipt('','',true);break;
case 'new-receipt':newReceipt();break;case 'receipt-for-collection':newReceipt(n);break;
case 'register':{
 const o=current.orderId&&find('orders',current.orderId);
 const origin=o?{sourceOrderId:o.id,airGroup:o.airGroup||'',internalGroup:window.AirDemand?.group(o),externalGroup:o.externalGroup||'',customerId:o.customerId,originalBuyer:o.originalBuyer}:{};
 const currency=val('currency')||'CNY',account=F.collectionAccounts().find(a=>a.id===val('accountId'))||F.collectionAccounts().find(a=>a.currency===currency),customer=val('customerStatus')==='客户待确认'?'':val('customer')||current.customer;const draft=F.copy(db);
 if(o&&(o.customer!==customer||o.currency!==currency||o.company!==F.company))throw Error('请核对来源订单的客户、公司和币种');
 const r=F.register(draft,{...origin,company:F.company,currency,accountId:account.id,customer,payer:val('payer')||customer||'演示付款方',amount:val('amount')||layer.querySelector('[name=amount]').defaultValue,date:val('date')||F.today(),ref:val('ref')||'DEMO-BANK-'+Date.now(),proof:val('proof')||'到账回单（演示）',summary:val('summary'),collectionId:current.collectionId||''},role);
 if(current.isAdvance){
   F.handleReceipt(draft,r.id,{customer,mode:'保留客户预收',basis:r.proof},role);
   Object.assign(db,draft);persist();tab='客户预收';render();advance(F.advanceKey(r));notify('已确认到账，款项保留为客户预收');break;
 }
 Object.assign(db,draft);persist();tab='到账认款';render();receipt(r.id);notify('到账已登记，可继续核对款项归属');break;}
case 'receipt':{const key=current?.advanceKey;receipt(n);advanceTrail(key);break;}
case 'transfer':transfer(n);break;
case 'transfer-confirm':{
 const transferId=F.transferReceipt(db,n,{from:val('transferFrom'),to:val('transferTo'),amount:val('transferAmount'),basis:val('transferBasis')},role);
 persist();render();receipt(n);notify('已完成转团 '+transferId);break;
}
case 'fill-allocation':fillAllocation(n);break;
case 'receipt-handle':{const key=current?.advanceKey,ls=allocations(),mode=val('receiptMode');F.handleReceipt(db,n,{customer:val('receiptCustomer'),collectionId:val('receiptCollection'),mode,lines:ls,thirdProof:$('#af-payer-proof').hidden?'':val('thirdProof')||'客户委托付款资料核对（演示）',basis:val('receiptBasis')||'核对来款归属（演示）'},role);persist();render();receipt(n);advanceTrail(key);notify(mode==='认领订单'?'已确认认款，余额保留在原到账款':'余额已保留为客户预收');break;}
case 'receipt-return':{const key=current?.advanceKey;newRefund('',n);advanceTrail(key);break;}
case 'claim':F.claim(db,n,{lines:allocations(),thirdProof:val('thirdProof')},role);persist();receipt(n);render();notify('认领已提交财务复核');break;
case 'claim-yes':case 'claim-no':{const key=current?.advanceKey;F.reviewClaim(db,n,action==='claim-yes',val('claimReason-'+n)||'原型认款核对',role);persist();receipt(current.id);advanceTrail(key);render();break;}
case 'new-link':newLink();break;case 'new-link-order':newLink([n]);break;
case 'pay':paymentDrawer(n);break;case 'pay-result':payResult(n);break;case 'save-pay':{const inputs=[...layer.querySelectorAll('[data-allocate]')];if(inputs.every(x=>x.value===''))inputs.forEach(x=>x.value=x.defaultValue);const lines=allocations();if(val('result')!=='失败'&&!lines.length)throw Error('本次分配合计为零，没有新增到账');F.payResult(db,n,{result:val('result'),amount:F.sum(lines.map(l=>l.amount)),ref:val('ref')||'DEMO-PAY-'+Date.now(),lines,query:current.query},role);persist();render();collectionView(n,false);notify('演示结果已记录，可查看逐笔到账');break;}case 'close-link':confirm('关闭当前未收余款请求？已到账款项保留。',()=>{F.closeLink(db,n,role);done('支付请求已关闭');});break;
case 'purchase':purchase(n);break;case 'purchase-pay':newRequest('',n);break;case 'account':account(n);break;case 'account-finance':role='superadmin';render();account(n,true);break;case 'account-back':resumeAccount();break;case 'select-account':F.selectAccount(db,n,val('accountId'),val('basis')||'已审核账户核对（演示）',role);persist();resumeAccount();notify('已引用财务已审账户，请继续原付款申请');break;case 'new-request':newRequest(n);break;case 'save-request':{
 refreshPayment();
 const s=find('sources',current.source),d={...fields(['amount','date','basis']),source:s.id};
 if(s.account!==current.account||s.accountBasis!==current.accountBasis||paymentBasis(s)!==current.origin||s.date!==current.due||s.total!==current.total||s.supplier!==current.supplier)throw Error('收款账户或协议已变化，请关闭后重新核对');
 d.amount=d.amount||current.limit;d.date=d.date||s.date||F.today();d.basis=d.basis||paymentBasis(s);if(s.confirmations)d.confirmationAllocations=confirmationValues();const r=F.request(db,d,role,n);done('申请已提交，批准前不计实付');request(r.id);break;}case 'request':request(n);break;
case 'price-refund':{const [orderId,receiptId]=n.split('|');newRefund('',receiptId,find('orders',orderId));break;}case 'new-refund':newRefund(n);break;case 'save-refund':{const key=current?.advanceKey,data=fields(['receipt','orderId','amount','payee','account','basis']),original=find('receipts',data.receipt);if(current.adjusted){
 const o=find('orders',current.adjusted);data.orderId=o.id;
 const cap=Math.min(excess(o),F.refundAvailable(db,original,o.id));data.amount=data.amount||cap;
 if(Number(data.amount)>cap)throw Error('申请退款超过本笔可退的多收金额');
}else data.amount=data.amount||F.refundBreakdown(db,original,data.orderId,n).available;data.payee=data.payee||original.payer;data.account=data.account||'原付款账户尾号 5566（演示）';data.basis=data.basis||(data.orderId?'原订单已核准退款（演示）':'未使用余款退回（演示）');const r=F.refund(db,data,role,n);persist();render();refund(r.id);advanceTrail(key);notify('退款申请已保留，可在客户退款查看');break;}case 'refund':{const key=current?.advanceKey;refund(n);advanceTrail(key);break;}
case 'withdraw':{const [type,id]=n.split('|'),key=current?.advanceKey;F.withdraw(db,type,id,role);if(key){persist();render();advance(key);notify('已撤回并释放占用');}else done('已撤回并释放占用');break;}
case 'execute':{const [type,id]=n.split('|'),key=current?.advanceKey;execute(type,id);advanceTrail(key);break;}case 'save-execute':{const [type,id]=n.split('|'),key=current?.advanceKey;if(type==='requests')refreshPayment();F.execute(db,type,id,{result:val('result'),ref:val('ref')||'DEMO-RETURN-'+Date.now(),query:current.query,amount:val('executeAmount')||current.amount,date:val('executeDate')||F.today(),account:val('executeAccount')},role);if(key){persist();render();advance(key);notify('执行结果已记录');}else done('执行结果已记录');break;}
case 'payment-return':paymentReturn(n);break;case 'save-return':F.paymentReturn(db,n,fields(['amount','date','ref','basis']),role);done('已登记实际退回，原付款保留');request(n);break;
case 'platform':platform(n);break;case 'platform-topup':CFV.topup(n);break;case 'movement':movement(n);break;case 'save-movement':F.movement(db,n,fields(['kind','amount','ref','basis',...(val('kind')==='扣款'?['orderId','airlineOrder']:val('kind')==='退款回余额'?['original']:['refundId'])]),role);persist();render();platform(n);break;
case 'reconcile':open('核对平台余额',grid(field('平台实际余额','balance',F.platformBalance(db,find('platforms',n)),'number')+field('核对日期及依据','proof',F.today()+' 平台余额单（演示）')),btn('确认核对','save-reconcile',n,true));break;case 'save-reconcile':F.reconcile(db,n,val('balance'),val('proof'),role);persist();platform(n);render();break;
case 'credits':credits();break;
case 'order':order(n);break;case 'exception':open('申请本单资金例外',grid(field('例外理由及依据','basis')+field('有效期','until',F.today(),'date')),btn('提交例外','save-exception',n,true));break;case 'save-exception':F.exception(db,find('orders',n),fields(['basis','until']),role);done('例外已提交审批，不增加实际收款');break;
case 'return-payment':{
 const reason=val('reason')||'原单付款条件有变化';
 confirm('确认释放未付金额？已成功的付款和回单保留。',()=>{
  refreshPayment();F.returnPayment(db,n,reason,role);done('已退回未付金额');review('requests',n);
 });break;
}
case 'review':{const [t,id]=n.split('|');review(t,id);break;}case 'review-yes':case 'review-no':{const [t,id]=n.split('|');if(t==='requests')refreshPayment();F.review(db,t,id,action==='review-yes',val('reason')||'核对申请资料（演示）',role);done('审批结果已保存');if(t==='requests'||t==='refunds')review(t,id);break;}
case 'legacy':legacy(n);break;case 'legacy-result':{const [id,side]=n.split('|');CFV.start(id,side);break;}
case 'save-legacy':throw Error('请从原款办理退款或冲减，原直接结果登记已停用');
case 'export':if(tab==='付款办理'&&AP?.mode()==='due')AP.exportDue();else exportRows();break;}}
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[data-ap-filter]'))act('ap-search','');});
document.addEventListener('click',e=>{const b=e.target.closest('[data-af]');if(!b)return;e.preventDefault();e.stopPropagation();try{act(b.dataset.af,b.dataset.id||'');}catch(e){fail(e.message);}});
layer.addEventListener('input',e=>{
 if(e.target.matches('[data-advance-order]'))e.target.dataset.edited='1';
 if(e.target.matches('[data-advance-source],.af-node'))return;
 if(current?.kind==='receivables')return;dirty=true;if(current?.kind==='collection')updateCollection();if(current?.kind==='receipt')updateReceiptSummary();if(current?.kind==='pay')updatePayTotal();if(current?.kind==='advance-allocate')updateAdvancePlan();});layer.addEventListener('change',e=>{if(current?.kind==='platform-movement'&&e.target.name==='kind')movementFields();if(current?.kind==='change-action'&&e.target.name==='original'&&!current.retry){CFV.start(current.id,current.side,current.method,'',e.target.value);return;}if(current?.kind==='change-action'&&e.target.name==='cfKind'){CFV.start(current.id,current.side,e.target.value);return;}if(current?.kind==='receivables'){if(e.target.matches('[data-due-select]')){const id=e.target.dataset.dueSelect,r=receivableRows.find(r=>r.id===id);if(e.target.checked){for(const selected of [...receivableSelected]){const old=receivableRows.find(x=>x.id===selected);if(old.orderId===r.orderId||F.advanceKey(old)!==F.advanceKey(r))receivableSelected.delete(selected);}receivableSelected.add(id);}else receivableSelected.delete(id);layer.querySelectorAll('[data-due-select]').forEach(x=>{x.checked=receivableSelected.has(x.dataset.dueSelect);});updateDueSelection();}return;}dirty=true;if(current?.kind==='collection'&&e.target.name==='collectionScope'){const next=current.scopes[Number(e.target.value)];requestCollection([next],true);return;}
if(current?.kind==='transfer'){
 if(e.target.name==='transferFrom')transfer(current.id,e.target.value);
 if(e.target.name==='transferTo'){
  const choices=F.transferChoices(db,find('receipts',current.id));
  $('[name=transferAmount]').value=Math.min(choices.sources.find(x=>x.key===val('transferFrom')).amount,choices.targets.find(x=>x.key===val('transferTo')).amount);
 }
}
if(e.target.matches('.af-node')){
 const row=e.target.closest('tr'),input=row.querySelector('input'),limit=e.target.selectedOptions[0].dataset.limit;
 input.dataset.cap=limit;
 row.querySelector('.af-limit').textContent=m(limit,current.kind==='receipt'?find('receipts',current.id).currency:F.advanceAccount(db,current.advanceKey).currency);
 if(input.dataset.edited||current.kind==='receipt')input.value=Math.min(Number(input.value),Number(limit));
}
if(current?.kind==='advance-allocate')updateAdvancePlan(e.target.matches('[data-advance-source],.af-node'));
if(current?.kind==='advance-return'&&e.target.name==='advanceReturnSource'){advanceReturn(current.advanceKey,e.target.value);return;}
if(current?.kind==='new-receipt'){if(e.target.name==='customerStatus'){
 const unknown=val('customerStatus')==='客户待确认',payer=layer.querySelector('[name=payer]');
 $('#af-customer-field').hidden=unknown;
 if(payer.value===payer.defaultValue||payer.value==='来款人（演示）')payer.value=unknown?'来款人（演示）':payer.defaultValue;
}if(e.target.name==='currency'){const rows=F.collectionAccounts().filter(a=>a.currency===val('currency'));layer.querySelector('[name="accountId"]').innerHTML=opts(rows.map(a=>[a.id,a.bank+' · '+a.number]),rows[0]?.id);}}
if(current?.kind==='receipt'){if(e.target.name==='receiptCustomer'){const r=find('receipts',current.id);layer.querySelector('[name=receiptCollection]').innerHTML=opts(receiptCollectionOptions(r,val('receiptCustomer')),r.collectionId||'');}if(['receiptCustomer','receiptCollection'].includes(e.target.name))$('#af-receipt-allocation').innerHTML=receiptAllocation(find('receipts',current.id),val('receiptCustomer'),val('receiptCollection'));updateReceiptSummary();}
if(current?.kind==='pay')updatePayTotal();
if(current?.kind==='collection'){if(e.target.name==='collectionNode')applyCollectionNode();if(e.target.matches('[data-request-selected]'))applyCollectionNode(true);updateCollection();}if(current?.kind==='new-refund'&&['receipt','orderId'].includes(e.target.name))updateRefund(e.target.name==='receipt');if(e.target.name==='source'&&current?.kind==='new-request'&&!current.id){const sourceId=e.target.value;newRequest('',sourceId,null,true);}});
document.addEventListener('click',e=>{const x=e.target.closest('a[href]');if(!dirty||!x||x.getAttribute('href').startsWith('#'))return;e.preventDefault();e.stopImmediatePropagation();confirm('当前内容未保存，确认离开吗？',()=>{dirty=false;location.href=x.href;});},true);window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});document.addEventListener('keydown',e=>{const dialog=$('#af-confirm').classList.contains('show')?$('#af-confirm'):$('#af-drawer').classList.contains('show')?$('#af-drawer'):null;if(!dialog)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(dialog.id==='af-confirm'){dialog.classList.remove('show');dialog.setAttribute('aria-hidden','true');}else close();}if(e.key==='Tab'){const all=[...dialog.querySelectorAll('button,input,select,a[href],textarea')].filter(x=>!x.disabled&&x.offsetParent!==null);if(e.shiftKey&&document.activeElement===all[0]){e.preventDefault();all.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===all.at(-1)){e.preventDefault();all[0]?.focus();}}},true);
window.AirFundsViews={requestCollection,collectionView,orderSection(o,orderRole){F.syncOrders(db,[o],bdb);sourceOrder=o;const r=F.get(db,'orders',o.id),c=F.creditCheck(db,r),write=orderRole==='superadmin'||orderRole==='ticket';return section('客户款项',facts([['应收',m(F.sale(F.get(db,'orders',o.id)),o.currency)],['已认领',m(F.received(db,r),o.currency)],['待收',m(F.due(db,r),o.currency)],['结算方式',c.terms],['资金条件',c.allowed?(c.exception?'例外已批准':'满足演示条款'):c.reasons.join('；')]]))+(write?'<div class="ab-actions">'+a('办理收付',path('order='+encodeURIComponent(o.id)))+'</div>':'')+section('客户收款节点',(o.installments||[]).length?facts(o.installments.map((x,i)=>['第'+(i+1)+'次',x.date+' · '+m(x.amount,o.currency)])):'<p class="ab-muted">本单未安排分次收款</p>');}};
syncRoute();render();try{if(q.get('lossOrder'))AirDemand.receiveLoss(q.get('lossOrder'),{refresh:render});if(q.get('refund'))refund(q.get('refund'));if(q.get('request'))request(q.get('request'));if(q.get('platform'))platform(q.get('platform'));if(q.get('credits')==='1')location.replace('../tour/air-customers.html?from=funds');if(q.get('due')==='1')dueList();if(q.get('advance')){tab='客户预收';render();advance(q.get('advance'));}if(q.get('receipt'))receipt(q.get('receipt'));if(q.get('collection'))collectionView(q.get('collection'),q.get('record')==='1');if(q.get('collect'))newLink(q.get('collect').split(','));if(q.get('order')&&!source)order(q.get('order'));if(q.get('change')){tab='客户退款';render();legacy(q.get('change'));}if(approval&&q.get('type')&&q.get('id'))review(q.get('type'),q.get('id'));}catch(e){fail(e.message);}
if(root&&!approval&&q.get('advanceOrder')){
 try{newReceipt('',q.get('advanceOrder'));syncRoute(true);}catch(e){fail(e.message);}
}
if(root&&!approval&&q.get('payOrder')&&window.AirDemand){
 const o=AirDemand.orders().find(x=>x.id===q.get('payOrder'));
 if(o?.purchase&&o.paid<o.cost)AirDemand.purchase(o,{fromOrder:true,refresh:render,toast:notify},true,null,q.has('part')?Number(q.get('part')):undefined);
 else if(o?.purchase)AirDemand.drawer(null,'采购付款记录',AirDemand.heading(o)+AirDemand.purchaseInfo(o),'',{});
}
if(root&&!approval&&q.get('purchase'))try{purchase(q.get('purchase'));}catch(e){fail(e.message);}
if(root&&!approval&&q.get('source')){try{find('sources',q.get('source'));newRequest('',q.get('source'));}catch(e){fail(e.message);}}
})();
