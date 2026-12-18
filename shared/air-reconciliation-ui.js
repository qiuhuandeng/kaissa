(function(){
'use strict';
const R=window.AirReconciliation;if(!R)return;const q=new URLSearchParams(location.search),isApproval=location.pathname.endsWith('/approvals.html');let root=document.querySelector('#air-reconciliation-app');
if(isApproval&&q.get('business')!=='airrecon'){const bar=document.querySelector('#approvalHeadPanel .list-page-head');if(bar){const a=document.createElement('a');a.className='btn btn-secondary';a.href='approvals.html?business=airrecon';a.textContent='航服对账审批';bar.append(a);}return;}
if(isApproval){document.querySelectorAll('#approvalHeadPanel,.approvals-list-surface').forEach(x=>x.hidden=true);root=document.createElement('main');root.id='air-reconciliation-app';document.querySelector('#approvalHeadPanel').after(root);}if(!root)return;
let db=R.load(),role='superadmin';let kind=q.get('kind')||'BSP账单',current=q.get('id')||'',filters={},lineFilters={},lineSearch={},dirty=false,context=null,previewRows=[],importName='手工核录',confirmFn=null;
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),m=(n,c='CNY')=>n===null?'—':(c==='CNY'?'¥':c+' ')+Number(n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}),line=(s,weak=false)=>'<span class="ab-line'+(weak?' ab-muted':'')+'">'+E(s)+'</span>';
const opts=(a,v)=>a.map(x=>{const[k,t]=Array.isArray(x)?x:[x,x];return '<option value="'+E(k)+'" '+(String(v)===String(k)?'selected':'')+'>'+E(t)+'</option>';}).join('');
const btn=(t,a,n='',primary=false)=>'<button type="button" class="btn '+(primary?'btn-primary':'btn-secondary')+'" data-ar="'+a+'" data-id="'+E(n)+'">'+E(t)+'</button>',link=(t,a,n='')=>'<button type="button" class="ab-link" data-ar="'+a+'" data-id="'+E(n)+'">'+E(t)+'</button>',a=(t,url)=>'<a class="btn btn-secondary" href="'+E(url)+'">'+E(t)+'</a>';
const field=(t,n,v='',type='text',options=null)=>'<label class="ab-field"><span>'+E(t)+'</span>'+(options?'<select name="'+n+'">'+opts(options,v)+'</select>':type==='textarea'?'<textarea name="'+n+'" rows="8">'+E(v)+'</textarea>':'<input name="'+n+'" type="'+type+'" value="'+E(v)+'"'+(type==='number'?' step="0.01"':'')+'>')+'</label>',grid=s=>'<div class="ab-grid">'+s+'</div>',facts=arr=>'<dl class="ab-facts">'+arr.map(([k,v])=>'<div><dt>'+E(k)+'</dt><dd>'+E(v??'—')+'</dd></div>').join('')+'</dl>',section=(t,s)=>'<section class="ab-section"><h2>'+E(t)+'</h2>'+s+'</section>',tag=t=>'<span class="tag '+(/已确认|金额一致/.test(t)?'tag-green':/退回|差异|缺|不明|重复/.test(t)?'tag-red':'tag-orange')+'">'+E(t)+'</span>';
function table(head,rows,widths,small=false){return '<div class="table-wrap ab-table-wrap" tabindex="0"><table class="ab-table ar-table '+(small?'ar-short':'')+'"><colgroup>'+widths.map(w=>'<col'+(w?' width="'+w+'"':'')+'>').join('')+'</colgroup><thead><tr>'+head.map((h,i)=>'<th'+(h==='操作'?' class="ar-sticky"':'')+'>'+E(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>'+(rows.length?'':'<div class="ab-empty">当前范围暂无记录</div>')+'</div>';}
const layer=document.createElement('div');layer.className='ab-layer ar-layer';layer.innerHTML='<div id="ar-drawer" class="modal-overlay drawer-overlay" data-static="true" data-drawer-title-ready="true" aria-hidden="true"><div class="modal drawer-modal" role="dialog" aria-modal="true" aria-labelledby="ar-title"><div class="modal-header"><h2 id="ar-title" class="modal-title"></h2><button class="modal-close" data-layer-close-ready="true" data-ar="close" aria-label="关闭">×</button></div><div class="modal-body"><div id="ar-body"></div><div id="ar-error" class="ab-error" role="alert" hidden></div></div><div class="modal-footer" id="ar-footer"></div></div></div><div id="ar-confirm" class="modal-overlay" data-static="true" data-drawer-title-ready="true"><div class="modal modal-sm modal-confirm" role="dialog" aria-modal="true" aria-labelledby="ar-confirm-title"><div class="modal-header"><h2 id="ar-confirm-title">确认操作</h2></div><div class="modal-body" id="ar-confirm-text"></div><div class="modal-footer">'+btn('取消','confirm-no')+btn('确认','confirm-yes','',true)+'</div></div></div><div id="ar-toast" class="ab-toast" role="status" hidden></div>';document.body.append(layer);const $=s=>layer.querySelector(s),val=n=>layer.querySelector('[name="'+n+'"]')?.value||'',fields=names=>Object.fromEntries(names.map(n=>[n,val(n)]));
const sheet=()=>{const s=R.get(db,current);R.access(s,role);return s;},can=s=>(role==='superadmin'||role==='finance')&&['待核对','退回补充'].includes(s.state),persist=()=>{if(!R.save(db))throw Error('当前浏览器未允许保存，请保留本页');};
function toast(t){$('#ar-toast').textContent=t;$('#ar-toast').hidden=false;setTimeout(()=>$('#ar-toast').hidden=true,4500);}
function error(t){const el=$('#ar-drawer').classList.contains('show')?$('#ar-error'):root.querySelector('#ar-page-error');el.textContent=t;el.hidden=false;el.scrollIntoView({block:'nearest'});}
function open(t,body,foot='',ctx=null){dirty=false;context=ctx;$('#ar-title').textContent=t;$('#ar-body').innerHTML=body;$('#ar-body').scrollTop=0;$('#ar-footer').innerHTML=btn('关闭','close')+foot;$('#ar-error').hidden=true;$('#ar-drawer').classList.add('show');$('#ar-drawer').setAttribute('aria-hidden','false');window.caesarUI?.syncDrawerTitle($('#ar-drawer'),{title:t});$('#ar-drawer .modal-close').focus();}
function confirm(t,fn){confirmFn=fn;$('#ar-confirm-text').textContent=t;$('#ar-confirm').classList.add('show');$('#ar-confirm').setAttribute('aria-hidden','false');$('#ar-confirm [data-ar="confirm-no"]').focus();}
function close(force=false){if(dirty&&!force)return confirm('当前内容未保存，确认离开吗？',()=>close(true));dirty=false;$('#ar-drawer').classList.remove('show');$('#ar-drawer').setAttribute('aria-hidden','true');}
function done(t){persist();close(true);render();toast(t);}
function history(s){return '<ul class="ab-history">'+s.history.map(h=>'<li>'+line(h.text)+line(h.time+' · '+h.who,true)+'</li>').join('')+'</ul>';}
function head(title,actions,back=false){return '<header class="'+(back?'page-workbar':'list-page-head')+' ab-head"><div class="ab-title">'+(back?link('返回','back'):'')+'<h1>'+E(title)+'</h1></div><div class="ab-actions">'+actions+'</div></header>';}
function visible(){return db.sheets.filter(s=>(role==='superadmin'||s.company===R.roles[role].company)&&(isApproval||s.kind===kind));}
function filtered(){const f=filters[kind]||{};return visible().filter(s=>(!f.keyword||[s.id,s.account,s.partner,s.period,s.group,...[...s.external,...s.system].flatMap(x=>[x.ref,x.original,x.airlineOrder,x.orderId,x.source,x.settlement])].join(' ').toUpperCase().includes(f.keyword.toUpperCase()))&&(!f.currency||s.currency===f.currency)&&(!f.state||s.state===f.state));}
function syncRoute(){
 if(isApproval)return;
 const u=new URL(location.href);
 document.title=(kind==='银行流水'?'银行对账':'采购对账')+' - 凯撒旅游';
 if(kind!=='BSP账单'||u.searchParams.has('kind'))u.searchParams.set('kind',kind);
 current?u.searchParams.set('id',current):u.searchParams.delete('id');
 u.searchParams.delete('line');u.searchParams.delete('revise');
 u.searchParams.delete('calendar');
 for(const [key,value] of [['result',lineFilters[current]],['find',lineSearch[current]]]){
   if(current&&value)u.searchParams.set(key,value);else u.searchParams.delete(key);
 }
 for(const k of ['keyword','state','currency']){
  const value=filters[kind]?.[k];value?u.searchParams.set(k,value):u.searchParams.delete(k);
 }
 if(u.href!==location.href){window.history.replaceState(window.history.state,'',u);window.caesarSyncAirRoute?.();}
}
function render(){syncRoute();root.className='ab-app ar-app';root.innerHTML=window.AirList.html('<div id="ar-page-error" class="ab-error" role="alert" hidden></div>');try{if(current){detail();return;}const f=filters[kind]||{},rs=filtered();root.innerHTML=window.AirList.html(head(isApproval?'航服对账审批':'航服对账',(isApproval?a('返回审批中心','approvals.html'):(kind!=='银行流水'?a('外采对账','../tour/supplier-reconciliation.html?air=1'):'')+btn('导出','export')+(kind==='BSP账单'?btn('年度账期','calendar'):'')+((role==='superadmin'||role==='finance')?btn('新建对账','new','',true):'')))+'<div class="ab-surface">'+(isApproval?'':'<div class="tab-bar">'+R.kinds.map(k=>'<button class="tab-item '+(kind===k?'active':'')+'" data-ar="tab" data-id="'+k+'">'+k+'</button>').join('')+'</div>')+'<div class="filter-card filter-card-compact ab-filter"><input id="ar-search" aria-label="单号、对账方或账期" placeholder="单号 / 票号 / 航司订单 / 流水 / 账期" value="'+E(f.keyword||'')+'"><select id="ar-currency" aria-label="币种">'+opts([['','全部币种'],'CNY','USD','EUR'],f.currency)+'</select><select id="ar-state" aria-label="状态">'+opts([['','全部状态'],'待核对','审批中','退回补充','已确认'],f.state)+'</select>'+btn('查询','search')+btn('重置','reset')+'</div>'+table(['对账单 / 账期','对账方 / 账户',kind==='平台订单'?'平台净票款':'对方金额',kind==='平台订单'?'系统净票款':'系统金额','差额','币种','状态','操作'],rs.map(s=>{const t=displayTotals(s);return '<tr><td>'+line(s.id)+line(s.period,true)+'</td><td>'+line(s.partner)+line(s.account,true)+'</td><td>'+m(t.external,s.currency)+'</td><td>'+m(t.system,s.currency)+'</td><td>'+progress(s,t)+'</td><td>'+s.currency+'</td><td>'+tag(s.state)+'</td><td class="ar-sticky">'+link(isApproval&&s.state==='审批中'?'复核':'详情','detail',s.id)+'</td></tr>';}),[null,210,140,140,130,75,108,88])+'<div class="ab-foot">共 '+rs.length+' 笔</div></div><div id="ar-page-error" class="ab-error" role="alert" hidden></div>');}catch(e){current='';render();error(e.message);}}
function lineRows(s,all=R.rows(s)){
  const result=lineFilters[s.id],word=(lineSearch[s.id]||'').trim().toUpperCase();
  return all.filter(r=>{
    if(result==='待处理'){if(!R.pending(r))return false;}
    else if(result==='未提结算'){if(!R.missingSettlement(s,r))return false;}
    else if(result&&r.issue!==result)return false;
    return !word||[r.external,...r.systems,r.resolution].filter(Boolean).some(x=>
      [x.ref,x.original,x.airlineOrder,x.orderId,x.settlement,x.group,x.source].join(' ').toUpperCase().includes(word));
  });
}
function progress(s,t){
  const amount=m(t.delta,s.currency);
  if(!R.purchase(s))return amount;
  const status=[s.pendingFile?'账单待补':'',!s.external.length?'未导入':!s.system.length?'缺原单':t.unresolved?'待处理 '+t.unresolved+' 行':'',t.missing?'未提结算 '+t.missing+' 行':''].filter(Boolean);
  return line(amount)+(status.length?line(status.join(' · '),true):'');
}
function settlementText(s,r){
  if(!R.purchase(s))return '';
  const x=r.external||r.systems[0];
  if(['充值','退回银行'].includes(x.kind))return '平台资金';
  if(r.resolution?.settlement)return '补提 '+r.resolution.settlement;
  if(R.missingSettlement(s,r))return r.issue.includes('未提结算')?'':'未提结算';
  return r.systems[0]?.settlement||'';
}
function transactions(s){
  const all=R.rows(s),purchase=R.purchase(s),rs=lineRows(s,all);
  const selected=lineFilters[s.id]||'',options=[['','全部结果']];
  if(purchase)options.push(['待处理','待处理（'+all.filter(R.pending).length+'）'],['未提结算','未提结算（'+all.filter(r=>R.missingSettlement(s,r)).length+'）']);
  const issues=new Set(all.map(r=>r.issue));
  if(selected&&!options.some(([v])=>v===selected))issues.add(selected);
  const filters='<div class="ar-line-filter"><label>核对结果 <select id="ar-line-filter">'+opts([...options,...issues],selected)+'</select></label>'+
    (purchase?'<input id="ar-line-search" type="search" aria-label="查本期交易" placeholder="票号 / 原交易 / 订单 / 结算单" value="'+E(lineSearch[s.id])+'">'+btn('查询','find-line')+btn('重置','reset-line')+'<span class="ab-muted">显示 '+rs.length+' / '+all.length+' 行</span>':'')+'</div>';
  return section('逐笔核对',filters+table(['交易号 / 业务','对方金额','系统金额','差额','原核对结果','处理依据','操作'],rs.map(r=>{
    const x=r.external||r.systems[0],y=r.systems[0],status=settlementText(s,r);
    const info=[x.kind,x.version?'第 '+x.version+' 版':'',x.airlineOrder,x.original?'原 '+x.original:'',purchase&&y&&y.ref!==x.ref?'系统 '+y.ref:''].filter(Boolean);
    const result=r.resolution,reference=[result?.ref,result?.owner].filter(Boolean).join(' · ');
    const action=!can(s)||purchase&&!R.pending(r)?'查看':'核对';
    return '<tr><td>'+line(x.ref)+line(info.join(' · '),true)+'</td><td>'+m(r.externalAmount,s.currency)+'</td><td>'+m(r.systemAmount,s.currency)+'</td><td>'+m(r.delta,s.currency)+'</td><td>'+tag(r.issue)+(status?line(status,true):'')+'</td><td>'+line(result?.result||'—')+line(reference,true)+'</td><td class="ar-sticky">'+link(action,'line',r.id)+'</td></tr>';
  }),[null,130,130,116,154,180,88]));
}
function priorResults(s){
  if(!s.previousDecisions?.length)return '';
  return section('历次差异依据',s.previousDecisions.map(x=>line([x.transaction,x.issue,x.delta!=null?m(x.delta,s.currency):x.correction?m(x.correction.delta,s.currency):'',x.result,x.ref,x.owner,x.reason,x.time].filter(Boolean).join(' · '))).join(''));
}
function detail(){const s=sheet(),t=displayTotals(s);let actions=btn('导出明细','export-detail');if(!isApproval&&can(s))actions+=(!archived(s)?btn('核对原单','sources'):'')+(s.kind==='内部供票'?'':btn('导入账单','import'))+btn(R.purchase(s)?'匹配一致项':'匹配同号','suggest')+btn('提交复核','submit','',true);if(s.state==='审批中'&&(role==='superadmin'||role==='finance'))actions+=btn('撤回','withdraw');if(isApproval&&s.state!=='审批中')actions+=a('返回本期对账',returnUrl(s));if(isApproval&&s.state==='审批中')actions+=btn('复核','review','',true);if(!isApproval&&s.state==='已确认'&&s.kind==='BSP账单'&&(role==='superadmin'||role==='finance'))actions+=btn(s.paymentSource?'查看清单':'付款清单','payment','',true);if(!isApproval&&s.state==='审批中')actions+=a('进入复核','../approval/approvals.html?business=airrecon&id='+encodeURIComponent(s.id));
root.innerHTML=window.AirList.html(head(s.kind+' · '+s.period,actions,true)+'<div class="ar-detail">'+section('本期核对',facts([['对账单',s.id],['对账方',s.partner],['账户',s.account],['日期',s.from+' 至 '+s.to],[s.kind==='平台订单'?'平台净票款':'对方金额',m(t.external,s.currency)],[s.kind==='平台订单'?'系统净票款':'系统金额',m(t.system,s.currency)],['差额（对方减系统）',m(t.delta,s.currency)],['对账状态',s.state],['资料依据',s.basis],...(R.purchase(s)?[['待处理',t.unresolved+' 行'],['未提结算',t.missing+' 行']]:[])]))+extra(s)+(s.kind==='内部供票'?section('双方结算','<p class="ab-muted">按通行号与版本核对已推、已接金额。正式法人关系待确认。</p>'+a('查看团期接收费用','../tour/fulfillment-cost.html?tab=internal-air&group='+encodeURIComponent(s.group))+facts([['法人关系',s.relation],['供票公司',s.sellerLegal||s.company],['接收公司',s.buyerLegal||s.partner],['团号',s.group],['供票确认额',m(t.system,s.currency)],['产品端机票费用',m(t.external,s.currency)],['航服外部采购成本',m(s.externalCost??null,s.currency)],['确认后承接',s.relation==='同法人'?'内部管理结算；不生成公司间应收应付':'航服内部应收与产品公司内部应付分别确认']])):'')+transactions(s)+priorResults(s)+section('资料记录',s.imports.length?'<ul class="ab-history">'+s.imports.map(i=>'<li>'+line(i.name+' · '+(i.side==='external'?'对方':'系统')+' '+i.rows+'行')+line(i.time,true)+'</li>').join('')+'</ul>':'无')+section('办理记录',history(s))+'</div><div id="ar-page-error" class="ab-error" role="alert" hidden></div>');}
const X=window.AirReconSources;
// 平台用净票款比较采购金额，充值和提现单独复算余额。
function displayTotals(s){
  const all=R.rows(s),t=R.totals(s,all);
  t.missing=all.filter(r=>R.missingSettlement(s,r)).length;
  if(s.kind==='平台订单'){
    if(t.external!==null)t.external=t.ticketExternal;
    if(t.system!==null)t.system=t.ticketSystem;
    if(t.delta!==null)t.delta=R.round(t.external-t.system);
  }
  return t;
}
const archived=s=>/^HFDZ2026101700[1-5]$/.test(s.id);
function returnUrl(s,n=''){
  const p=new URLSearchParams({kind:s.kind,id:s.id,line:n,result:lineFilters[s.id]||'',find:lineSearch[s.id]||'',...(filters[s.kind]||{})});
  return '../finance/air-reconciliation.html?'+p;
}
function needsOriginal(s,r){return s.kind==='BSP账单'&&R.resolutionOptions(r).includes('原单调整已核实');}
function lineDelta(r){return R.round((r.externalAmount||0)-(r.systemAmount||0));}
function reviewOf(s,n){
  return window.AirOrders.load().statementReviews?.[s.id+'|'+n];
}
function currentSettlement(s,row){
  if(!row?.orderId||!window.AirBusiness)return '';
  return X.settlement(window.AirBusiness.load(),row.orderId,s);
}
function related(s,n,x,r,edit=false){
  const row=r.systems[0]||s.system.find(t=>t.ref===x.ref&&R.compatible(s,x,t))||s.system.find(t=>t.ref===x.original)||x;
  const p=new URLSearchParams({recon:s.id,reconKind:s.kind,reconLine:n,keyword:row.orderId||s.group||row.ref,result:lineFilters[s.id]||'',find:lineSearch[s.id]||'',search:filters[s.kind]?.keyword||'',state:filters[s.kind]?.state||'',currency:filters[s.kind]?.currency||''});
  if(edit)p.set('revise','1');
  const funds=tab=>'../finance/air-funds.html?tab='+encodeURIComponent(tab)+'&'+p;
  if(s.kind==='银行流水'){
    if(row.source?.startsWith('HFSK'))p.set('receipt',row.source);
    if(row.source?.startsWith('HFFK'))p.set('request',row.source);
    return a('核原款与分配',funds(['付款','付款退回'].includes(x.kind)?'付款办理':x.kind==='客户退款'?'客户退款':'到账认款'));
  }
  const settlement=()=>{
    const id=currentSettlement(s,row);
    if(id)p.set('id',id);
    else if(row.orderId&&!archived(s)&&!isApproval)p.set('order',row.orderId);
    return a(id?'查看业务结算':'核对应结业务','air-settlement.html?'+p);
  };
  if(s.kind==='平台订单')return a('查平台流水',funds('平台预付')+'&platform='+encodeURIComponent(s.account))+
    (['出票','退票'].includes(x.kind)?settlement():'');
  if(s.kind==='内部供票'&&row.source)p.set('id',row.source);
  if(s.kind==='内部供票')return a('航服结算','../finance/air-settlement.html?'+p)+a('接收费用','../tour/fulfillment-cost.html?tab=internal-air&group='+encodeURIComponent(s.group)+'&'+p)+(s.relation==='跨法人'?a('公司间对账','../finance/finance-intercompany-reconciliation.html'):'');
  return a('核对原票','../tour/air-import.html?'+p)+a('退改处理','../tour/air-changes.html?'+p+(row.source?.startsWith('HFTG')?'&id='+encodeURIComponent(row.source):''))+(row.orderId?a('机票订单','../tour/air-order-detail.html?id='+encodeURIComponent(row.orderId)):'')+(R.missingSettlement(s,r)||row.settlement?settlement():'');
}
function extra(s){
  let html='';
  if(s.kind==='BSP账单'){
    const c=db.calendar.find(c=>c.company===s.company&&c.account===s.account&&c.period===s.period&&c.currency===s.currency&&c.from===s.from&&c.to===s.to);
    html+=section('年度账期',c?facts([['交易期间',c.from+' 至 '+c.to],['出账日',c.statement],['应缴日',c.due],['扣款日',c.debit||c.due]]):line('暂无对应日历，形成付款清单前须核实本期日期。'));
  }
  if(s.kind==='平台订单'){
    const totals=['external','system'].map((side,i)=>{
      if(!s[side].length)return '<tr><td>'+(i?'系统流水':'航司账单')+'</td><td colspan="7">暂无明细</td></tr>';
      const b=X.balance(s.opening,s[side]);
      const refund=-R.sum(s[side].filter(x=>x.kind==='退票').map(x=>x.amount));
      const values=[b.opening,b.charged,R.round(b.net+refund),refund,b.net,b.bank,b.ending];
      return '<tr><td>'+(i?'系统流水':'航司账单')+'</td>'+values.map(v=>'<td>'+m(v,s.currency)+'</td>').join('')+'</tr>';
    });
    html+=section('平台余额核算',table(['依据','期初','充值','出票扣款','退回余额','净票款','退回银行','计算期末'],totals,[null,120,122,125,116,118,120,126],true).replace('ar-short','ar-balance'));
  }
  if(s.pendingFile)html+=section('待补账单',line(s.pendingFile.name+' · '+s.pendingFile.warnings.join('，')));
  if(s.priorRows?.length)html+=section('更新前原单',s.priorRows.map(x=>line(x.source+' · '+x.ref+' · '+m(x.amount,s.currency))).join(''));
  return html;
}
function intake(){
  const s=sheet(),data=X.collect(s);
  const rows=[...data.system.map(x=>[x,'系统']),...(data.external||[]).map(x=>[x,'旅游接收'])];
  const info=rows.length?table(['原单 / 交易号','来源','业务 / 依据','金额'],rows.map(([x,side])=>'<tr><td>'+line(x.ref)+line(x.orderId||x.source,true)+'</td><td>'+side+'</td><td>'+line(x.kind+(x.version?' · 第 '+x.version+' 版':''))+line(x.allocation||x.basis,true)+'</td><td>'+m(x.amount,s.currency)+'</td></tr>'),[190,90,null,135],true):line('本期没有符合账户、币种及期间的已核原单。');
  open('核对本期原单',facts([['账户',s.account],['交易期',s.from+' 至 '+s.to]])+info,btn('更新原单','sync','',true),{data});
}
function newSheet(){
  const today=window.AirFunds.today(),month=today.slice(0,7),last=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10);
  const defaults={
    'BSP账单':['国际航协结算组织','BSP结算账户','2026-10','2026-10-17','2026-10-17'],
    '平台订单':['中国国际航空','P10',month,month+'-01',last],
    '银行流水':['华远科技有限公司','AF-CNY-01',month,month+'-01',last],
    '内部供票':['北京凯撒国际旅行社','内部结算','2026-10','2026-10-01','2026-10-31']
  };
  const [party,account,period,from,to]=defaults[kind];
  const dates=kind==='BSP账单'?field('年度账期','calendar','','text',[['','自行填写'],...db.calendar.map(c=>[c.id,c.period+' · '+c.account])]):'';
  open('新建'+kind,grid(dates+field('对账方','partner',party)+field('账户','account',account)+field('币种','currency','CNY','text',['CNY','USD','EUR'])+field('账期','period',period)+field('起始日期','from',from,'date')+field('结束日期','to',to,'date')+field('账单／来源依据','basis','本期'+kind+'（演示）'))+(kind==='内部供票'?grid(field('法人关系','relation','跨法人','text',['同法人','跨法人'])+field('通行号','group','EU20261014001')+field('供票法人公司','sellerLegal',R.company)+field('接收法人公司','buyerLegal',party)):''),btn('建立对账','create','',true));
}
function importForm(){
  const s=sheet(),batch=s.pendingFile;
  importName=batch?.name||'默认演示资料';
  open('导入'+s.kind,'<div class="ab-actions"><input id="ar-file" type="file" accept=".csv'+(s.kind==='BSP账单'?',.pdf':'')+'">'+btn('下载模板','template')+'</div><p id="ar-file-note" class="ab-muted">'+E(importName)+' · 仅核对对方明细</p>'+
    '<details id="ar-text"><summary>查看或粘贴明细</summary>'+field('原始表格','csv',batch?.text||X.csv(X.demo(s)),'textarea')+btn('重新预览','preview')+'</details><div id="ar-preview"></div>',
    btn('确认本批','apply-import','',true),{warnings:batch?.warnings.filter(w=>!w.includes('未识别'))||[]});
  preview();
}
function preview(){
  const s=sheet();
  previewRows=R.preview(s,val('csv'),'external');
  const warnings=context.warnings;
  $('#ar-preview').innerHTML=section('逐行核对 · '+previewRows.length+' 行',warnings.map(w=>line(w)).join('')+table(['交易号 / 原号','业务 / 日期','金额','核对结果','操作'],previewRows.map(({row:x,error},i)=>'<tr><td>'+line(x.ref)+line(x.original||x.airlineOrder,true)+'</td><td>'+line(x.kind)+line(x.date,true)+'</td><td>'+E(x.amount)+'</td><td>'+line(x.kind==='未识别'?'未识别，请核原文':error||'可导入')+'</td><td class="ar-sticky">'+link('修正','amend',i)+'</td></tr>'),[175,120,98,null,68],true));
}
function amend(index){
  const s=sheet(),x=previewRows[index].row;
  const keys=X.columns.filter(k=>!['version','group','settlement'].includes(k)&&(s.kind==='平台订单'||!['carrier','airlineOrder'].includes(k)));
  $('#ar-preview').innerHTML=section('修正第 '+(index+1)+' 笔',grid(keys.map(k=>field(R.headers[X.columns.indexOf(k)],k,x[k]??'','text',k==='kind'?R.types[s.kind]:null)).join(''))+btn('返回批次','preview')+btn('保存修正','amended',index,true));
  context.keys=keys;
}
async function fileChanged(input){
  const f=input.files[0],batch=context;
  if(!f)return;
  batch.reading=true;
  try{
    R.must(f.size<=12*1024*1024,'文件超过 12 MB，请拆分核对');
    const result=/\.pdf$/i.test(f.name)?await X.readPDF(f):{text:await f.text(),warnings:[]};
    if(batch!==context||!input.isConnected||input.files[0]!==f)return;
    R.preview(sheet(),result.text,'external');
    importName=f.name;
    batch.warnings=result.warnings;
    layer.querySelector('[name=csv]').value=result.text;
    $('#ar-file-note').textContent='已读取 '+f.name+'，请核验明细及页码';
    preview();
  }catch(e){
    if(batch===context&&input.isConnected&&input.files[0]===f)$('#ar-file-note').textContent='未读入 '+f.name+'，保留 '+importName+'。'+e.message;
  }finally{if(input.files[0]===f)batch.reading=false;}
}

function resolutionRecord(d){
  const fields={owner:'责任人',result:'结果',reason:'原因',ref:'依据',original:'核实原票',settlement:'结算单'};
  return section('差异处理',facts(Object.keys(fields).filter(k=>d[k]).map(k=>[fields[k],d[k]])));
}
function purchaseLine(s,r,edit=false){
  const x=r.external||r.systems[0],y=r.systems[0],n=r.id,platform=s.kind==='平台订单';
  const settled=['已出未提结算','已付未提结算'].includes(r.issue);
  const lookup=!!y?.orderId&&!!y.source&&!archived(s);
  const submitted=lookup&&can(s)&&currentSettlement(s,y);
  const matched=!!s.matches[n]?.length,editable=can(s),d=r.resolution;
  const cs=editable&&r.external&&!matched?R.candidates(s,x):[];
  const review=(!edit&&d?.correction)||reviewOf(s,n);
  const both=r.external&&y,one=cs.length===1?cs[0]:null;
  let body='<div class="ar-line-summary"><strong>'+E(x.ref)+' · '+E(x.kind)+'</strong>'+tag(r.issue)+
    line([s.partner,s.account,s.period].join(' / '),true)+facts([
      ['对方金额',m(r.externalAmount,s.currency)],['系统金额',m(r.systemAmount,s.currency)],
      [both?'差额（对方减系统）':'单边金额',m(both?r.delta:x.amount,s.currency)]
    ])+'</div>';
  body+=section('核对依据',facts([
    ['交易日',x.date],...(y&&y.date!==x.date?[['系统交易日',y.date]]:[]),...(x.airlineOrder?[['航司订单号',x.airlineOrder]]:[]),
    ...(x.original?[[platform?'原扣款':'原票号',x.original]]:[]),
    ...(x.originalDate?[['原交易日',x.originalDate]]:[]),
    ...(y?[['系统交易号',y.ref],['原始依据',y.basis||y.source]]:[]),
    ...(y?.orderId?[['业务订单',y.orderId]]:[]),
    ...(y?.settlement?[['业务结算',y.settlement]]:R.missingSettlement(s,r)?[['核对时结算情况','未提结算']]:[]),
    ...(platform&&x.kind==='退票'?[['返款去向','退回平台余额']]:[])
  ]));
  const other=!matched&&r.external&&r.issue.endsWith('不符')&&s.system.find(t=>t.kind===x.kind&&(t.ref===x.ref||x.airlineOrder&&x.airlineOrder===t.airlineOrder));
  if(other)body+=section('同号记录不符',facts([['系统交易号',other.ref],['原交易',other.original||'—'],['航司订单',other.airlineOrder||'—'],['系统金额',m(other.amount,s.currency)]]));
  let foot=editable&&matched?btn('撤销对应','unmatch',n):'';
  if(cs.length&&(!d||edit)){
    body+=section(one?'对应候选':'选择系统交易',table(['系统交易号 / 原订单','交易日','系统金额','差额'],cs.map(y=>
      '<tr><td><label class="ar-candidate"><input type="radio" name="match" value="'+E(y.id)+'" '+(one?'checked':'')+' aria-label="选择 '+E(y.ref)+'"><span>'+line(y.ref)+line(y.orderId||y.airlineOrder,true)+'</span></label></td><td>'+E(y.date)+'</td><td>'+m(y.amount,s.currency)+'</td><td>'+m(R.round(x.amount-y.amount),s.currency)+'</td></tr>'),[null,122,132,128],true));
    foot+=btn('确认对应','match',n,true);
  }
  if(review)body+=section('原票复查结果',facts([['经办人',review.owner],['更正凭据',review.ref],['核实内容',review.reason],['更正金额',m(review.delta,s.currency)],['核实时间',review.time]]));
  body+=section('关联办理','<div class="ab-actions">'+related(s,n,x,r,edit)+'</div>');
  if(d&&!edit){
    body+=resolutionRecord(d);
    if(editable)foot+=btn('修订依据','revise',n);
  }else if(editable&&r.issue!=='金额一致'){
    const owner=d?.owner||'孙丽 · 票务';
    if(settled){
      const basis=lookup?(submitted?facts([['责任人',owner],['已提交结算单号',submitted]]):line('尚无已提交的业务结算单')):grid(field('责任人','owner',owner)+field('已提交结算单号','settlement',d?.settlement||'HFJS-'+x.ref+'（演示）'));
      body+=section('补提结算依据',basis);
      if(!lookup||submitted)foot+=btn('登记补提依据','resolve',n,true);
    }else{
      const results=R.resolutionOptions(r);
      const form=grid(field('处理结果','result',d?.result||results[0],'text',results)+
        (r.issue==='原票不明'?field('核实原票号','original',d?.original||''):'')+
        '<div class="ar-manual">'+field('责任人','owner',owner)+field('原单／更正单／批准依据','ref',d?.ref||'')+field('差异原因','reason',d?.reason||'')+'</div>');
      const block=section('差异处理依据',form+'<p class="ar-proof-note" hidden>缺原票更正凭据，请先核对原票。</p>');
      body+=cs.length?'<details id="ar-hold"><summary>暂不对应，保留差异</summary>'+block+'</details>':block;
      foot+=btn('保存依据','resolve',n,!cs.length);
    }
  }
  open(editable&&(!d||edit)&&r.issue!=='金额一致'?'核对交易':'交易详情',body,foot,{line:n,review,submitted});
  const hold=$('#ar-hold');
  if(hold)hold.ontoggle=toggleReason;
  toggleReason();
}
function toggleReason(){
  const input=$('#ar-body [name=result]'),manual=$('#ar-body .ar-manual');
  if(!input||!manual)return;
  const s=sheet(),r=R.rows(s).find(x=>x.id===context.line);
  const useProof=needsOriginal(s,r)&&input.value==='原单调整已核实';
  manual.hidden=useProof;
  const note=$('#ar-body .ar-proof-note');
  note.hidden=!useProof||!!context.review;
  const hold=$('#ar-hold');
  $('#ar-footer [data-ar=resolve]').hidden=!note.hidden||!!hold&&!hold.open;
  if(hold)$('#ar-footer [data-ar=match]').hidden=hold.open;
}
function showLine(n){const s=sheet(),r=R.rows(s).find(x=>x.id===n);if(!r)throw Error('核对明细不存在');if(R.purchase(s))return purchaseLine(s,r);const x=r.external||r.systems[0],cs=r.external?R.candidates(s,r.external):[];let body=facts([['交易号',x.ref],['业务',x.kind],['对方名称',x.party],['原交易',x.original||'—'],['对方金额',m(r.externalAmount,s.currency)],['系统金额',m(r.systemAmount,s.currency)],['差额',m(r.delta,s.currency)],['原核对结果',r.issue],['所属账期',x.period],['交易日',x.date],...(x.airlineOrder?[['航司订单号',x.airlineOrder]]:[]),...(x.originalDate?[['原交易日期',x.originalDate]]:[]),...(x.version?[['通行号',x.group],['版本',x.version]]:[])])+section('系统原记录',r.systems.length?facts(r.systems.map(y=>[y.ref,m(y.amount,s.currency)+' · '+[y.orderId,y.allocation,y.source,y.basis].filter(Boolean).join(' / ')+(s.kind==='平台订单'?' · '+(y.settlement||'尚无结算单'):'')])):'<p class="ab-muted">尚未确定对应系统记录</p>');let foot='';if(can(s)&&r.external&&(cs.length||s.matches[r.id]?.length)){if(s.matches[r.id]?.length)foot+=btn('撤销对应','unmatch',r.id);body+=section('选择系统记录',cs.length?table(['选择','系统单号 / 业务','未核对金额','本次核对'],cs.map(y=>'<tr><td><input type="checkbox" name="match" value="'+E(y.id)+'" aria-label="选择 '+E(y.ref)+'"></td><td>'+line(y.ref)+line(y.kind+' · '+y.party+(y.allocation?' · '+y.allocation:''),true)+'</td><td>'+m(y.available,s.currency)+'</td><td><input class="ar-amount" aria-label="金额 '+E(y.ref)+'" type="number" step="0.01" data-allocation="'+E(y.id)+'" value="'+y.available+'"></td></tr>'),[42,null,150,150],true):'<p class="ab-muted">无符合公司、账户、币种及业务方向的候选</p>');if(cs.length)foot+=btn('确认对应','match',n,true);}
body+=section('关联办理','<div class="ab-actions">'+related(s,n,x,r)+'</div>');
const other=s.system.find(y=>y.ref===x.ref&&y.kind===x.kind&&!R.compatible(s,x,y));
if(other)body+=section('同号记录不符',facts([['原交易',other.original],['航司订单',other.airlineOrder],['版本',other.version],['系统金额',m(other.amount,s.currency)]]));
if(can(s)&&r.issue!=='金额一致'){
 body+=section('差异处理依据',grid(field('责任人','owner',r.resolution?.owner||(s.kind==='银行流水'?'李梅 · 财务':'孙丽 · 票务'))+field('处理结果','result',r.resolution?.result||R.resolutionOptions(r)[0],'text',R.resolutionOptions(r))+field('原单／更正单／批准依据','ref',r.resolution?.ref||'')+field('差异原因','reason',r.resolution?.reason||'')));
 foot+=btn('保存依据','resolve',n);
}else if(r.resolution)body+=resolutionRecord(r.resolution);
open('核对 · '+x.ref,body,foot,{line:n});}
function calendar(){const cs=db.calendar.filter(c=>(role==='superadmin'||c.company===R.roles[role].company));open('年度账期',table(['账期 / 账户','所属年度','出票期间','出账 / 应缴 / 扣款','操作'],cs.map(c=>'<tr><td>'+line(c.period)+line(c.account,true)+'</td><td>'+c.year+'</td><td>'+line(c.from)+line(c.to,true)+'</td><td>'+line(c.statement)+line(c.due,true)+line(c.debit||c.due,true)+'</td><td class="ar-sticky">'+link('查看','calendar-edit',c.id)+'</td></tr>'),[null,80,130,130,88],true)+((role==='superadmin'||role==='finance')?section('维护日历',btn('新增账期','calendar-edit')):''));}
function calendarEdit(n){const c=db.calendar.find(c=>c.id===n);if((role!=='superadmin'&&role!=='finance'))return open('账期日历',facts([['账期',c.period],['应缴日',c.due],['依据',c.basis],['使用范围','演示，正式年度日历待核验']]));open(c?'账期日历':'新增账期',grid(field('年度','year',c?.year||'2026')+field('账期','period',c?.period||'BSP-2026-12')+field('账户','account',c?.account||'BSP结算账户')+field('币种','currency',c?.currency||'CNY','text',['CNY','USD','EUR'])+field('出票起日','from',c?.from||'2026-12-29','date')+field('出票止日','to',c?.to||'2027-01-02','date')+field('出账日期','statement',c?.statement||'2027-01-04','date')+field('应缴日期','due',c?.due||'2027-01-06','date')+field('扣款日期','debit',c?.debit||c?.due||'2027-01-06','date')+field('年度日历依据','basis',c?.basis||'跨年账期通知（演示）'))+(c?.revisions||[]).map(x=>line('调整前 '+x.from+' 至 '+x.to+' · 出账 '+x.statement+' · 应缴 '+x.due+' · 扣款 '+x.debit+' · '+x.basis,true)).join('')+'<p class="ab-muted">当前为演示日历，正式年度日历待核验；不按固定2—3天推算。</p>',btn('保存日历','calendar-save',n,true));}
function payment(){const s=sheet(),d=R.paymentSource(db,s,role),f=window.AirFunds.load(),existing=f.sources.find(x=>x.reconciliation===s.id)||f.sources.find(x=>x.company===d.company&&x.type==='BSP'&&x.agreement===d.agreement&&x.currency===d.currency),balance=existing?window.AirFunds.sourceBalance(f,existing):{paid:0,occupied:0,available:d.total};open('本期付款清单',facts([['账期',s.period],['收款账户',d.account],['本期账单',m(d.total,d.currency)],['已付净额',m(balance.paid,d.currency)],['在途申请',m(balance.occupied,d.currency)],['可申请',m(balance.available,d.currency)],['应缴日期',d.date],['扣款日期',d.debit],['原核对差额',m(R.totals(s).delta,d.currency)],['日历依据',db.calendar.find(c=>c.id===d.calendar).basis],...R.types[s.kind].filter(k=>s.external.some(x=>x.kind===k)).map(k=>[k,m(R.sum(s.external.filter(x=>x.kind===k).map(x=>x.amount)),s.currency)])]),s.paymentSource?a('查看付款依据','../finance/air-funds.html?tab=付款办理&keyword='+encodeURIComponent(s.paymentSource)):btn('确认清单并办理','connect-payment','',true));}
function download(name,grid){const text='\uFEFF'+grid.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n'),url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),el=document.createElement('a');el.href=url;el.download=name;el.click();setTimeout(()=>URL.revokeObjectURL(url),4000);}
function act(action,n){switch(action){
case 'find-line':lineSearch[current]=root.querySelector('#ar-line-search').value.trim();render();break;
case 'reset-line':lineSearch[current]=lineFilters[current]='';render();break;
case 'tab':kind=n;current='';render();break;case 'detail':current=n;render();break;case 'back':if(isApproval&&current){location.href=returnUrl(sheet());break;}current='';render();break;case 'search':filters[kind]={keyword:root.querySelector('#ar-search').value.trim(),currency:root.querySelector('#ar-currency').value,state:root.querySelector('#ar-state').value};render();break;case 'reset':filters[kind]={};render();break;
case 'close':close();break;case 'confirm-no':$('#ar-confirm').classList.remove('show');$('#ar-confirm').setAttribute('aria-hidden','true');break;case 'confirm-yes':$('#ar-confirm').classList.remove('show');$('#ar-confirm').setAttribute('aria-hidden','true');confirmFn?.();break;
case 'new':newSheet();break;case 'create':{const s=R.create(db,{company:R.roles[role].company,kind,...fields(['partner','account','currency','period','from','to','basis','relation','group','sellerLegal','buyerLegal'])},role);try{X.sync(s,X.collect(s),role);}catch(e){db.sheets.shift();throw e;}current=s.id;done('对账单已建立');break;}
case 'line':showLine(n);break;case 'revise':purchaseLine(sheet(),R.rows(sheet()).find(x=>x.id===n),true);break;
case 'match':{
 const s=sheet(),ls=[...layer.querySelectorAll('[name="match"]:checked')].map(x=>({
   id:x.value,amount:R.purchase(s)?Math.abs(s.system.find(y=>y.id===x.value).amount):layer.querySelector('[data-allocation="'+x.value+'"]').value
 }));
 R.match(s,n,ls,role);
 const row=R.rows(s).find(x=>x.id===n);
 if(R.purchase(s)&&R.pending(row)){
   persist();render();showLine(n);
 }else done('对应关系已确认，原金额保留');
 break;
}
case 'unmatch':R.unmatch(sheet(),n,role);done('已撤销对应，双方原记录保留');break;
case 'resolve':{
  const d=fields(['owner','result','ref','reason','original','settlement']);
  const s=sheet(),r=R.rows(s).find(r=>r.id===n);
  if(needsOriginal(s,r)&&d.result==='原单调整已核实'){
    const review=reviewOf(s,n);
    R.must(review,'请先核对原票并登记更正凭据');
    R.must(review.delta===lineDelta(r)&&review.ticket===((r.external||r.systems[0]).original||(r.external||r.systems[0]).ref),'原单更正金额或原票与本笔差额不符，请回原票核实');
    Object.assign(d,{owner:review.owner,ref:review.ref,reason:review.reason,correction:review});
  }
  if(['已出未提结算','已付未提结算'].includes(r.issue)){
    const row=r.systems[0];
    if(row?.orderId&&row.source&&!archived(s)){
      const id=currentSettlement(s,row);
      R.must(id&&context.submitted===id,'结算单已变化，请重新核对本期原单');
      d.settlement=id;d.owner='孙丽 · 票务';
    }
    Object.assign(d,{result:'结算资料已补',ref:d.settlement.trim(),reason:r.issue+'，已补提结算'});
  }
  R.must(d.owner.trim(),'请登记差异责任人');
  R.resolve(sheet(),n,d,role);}
done('差异依据已保存，待本期复核');break;
case 'sources':intake();break;
case 'sync':{const count=X.sync(sheet(),context.data,role);lineFilters[current]='';done('本次更新 '+count+' 笔原单');break;}
case 'amend':amend(Number(n));break;
case 'amended':{
 const rows=previewRows.map(r=>r.row);
 rows[n]={...rows[n],...fields(context.keys)};
 layer.querySelector('[name=csv]').value=X.csv(rows);
 preview();break;
}
case 'suggest':{const count=R.suggest(sheet(),role);persist();render();toast('新增对应 '+count+' 笔，本期待处理 '+R.totals(sheet()).unresolved+' 行');break;}
case 'submit':R.must(!sheet().pendingFile,'请先补齐待核账单');if(R.purchase(sheet())&&!archived(sheet()))X.checkSubmitted(sheet(),window.AirBusiness.load());R.submit(sheet(),role);done('已提交财务复核');break;case 'withdraw':confirm('撤回本期对账，继续核对资料？',()=>{R.withdraw(sheet(),role);done('已撤回');});break;
case 'review':open('财务复核',facts([['对账单',sheet().id],['对方金额',m(displayTotals(sheet()).external,sheet().currency)],['系统金额',m(displayTotals(sheet()).system,sheet().currency)],['原差额',m(displayTotals(sheet()).delta,sheet().currency)],['有依据的差异',R.rows(sheet()).filter(r=>r.resolution).length+'笔'],...(R.purchase(sheet())?[['未提结算',displayTotals(sheet()).missing+' 行']]:[])])+field('复核意见','reason','已核对原始账单、差额及处理依据（演示）'),btn('退回','reject')+btn('确认对账','approve','',true));break;
case 'approve':case 'reject':R.must(isApproval,'请进入审批中心复核');R.review(sheet(),action==='approve',val('reason'),role);done(action==='approve'?'对账已确认，原差额及依据保留':'已退回原对账单补充');break;
case 'import':importForm();break;case 'preview':preview();break;case 'apply-import':{
 R.must(!context.reading,'文件读取中');
 const result=X.apply(sheet(),{name:importName,text:val('csv'),warnings:context.warnings},role);
 persist();render();
 open('本批结果',facts([['资料',importName],['纳入核对',result.added+' 笔'],['重复跳过',result.duplicates+' 笔'],...(R.purchase(sheet())?[['本批自动对应',result.matched+' 笔'],['本期待处理',R.totals(sheet()).unresolved+' 行']]:[]),['待补资料',result.warnings.join('，')||'无']]),result.warnings.length?btn('返回修正','import','',true):'');
 break;}
case 'template':download('航服对账-模板.csv',[R.headers]);break;
case 'calendar':calendar();break;case 'calendar-edit':calendarEdit(n);break;case 'calendar-save':R.calendarSave(db,{company:R.roles[role].company,id:n,...fields(['year','period','account','currency','from','to','statement','due','debit','basis'])},role);done('演示账期已保存');break;
case 'payment':payment();break;case 'connect-payment':{const f=window.AirFunds.load(),src=R.connectPayment(db,sheet(),f,role);if(!window.AirFunds.save(f))throw Error('付款清单未能保存');persist();dirty=false;location.href='../finance/air-funds.html?tab='+encodeURIComponent('付款办理')+'&keyword='+encodeURIComponent(src.id)+'&source='+encodeURIComponent(src.id)+'&actor=finance';break;}
case 'export':download('航服对账-'+kind+'.csv',[['对账单','类型','账期','对账方','账户','币种',kind==='平台订单'?'平台净票款':'对方金额',kind==='平台订单'?'系统净票款':'系统金额','原差额','状态','待处理行数','未提结算行数'],...filtered().map(s=>{const t=displayTotals(s);return[s.id,s.kind,s.period,s.partner,s.account,s.currency,t.external,t.system,t.delta,s.state,t.unresolved,R.purchase(s)?t.missing:''];})]);break;
case 'export-detail':{const s=sheet();download('航服对账-'+s.id+'.csv',[['对账单','交易号','业务','币种','对方金额','系统金额','差额','核对结果','处理结果','依据','责任人','原交易','航司订单号','版本','分配','系统交易号','业务订单','结算情况','核实内容'],...lineRows(s).map(r=>[s.id,(r.external||r.systems[0]).ref,(r.external||r.systems[0]).kind,s.currency,r.externalAmount,r.systemAmount,r.delta,r.issue,r.resolution?.result||'',r.resolution?.ref||'',r.resolution?.owner||'',(r.external||r.systems[0]).original,(r.external||r.systems[0]).airlineOrder,(r.external||r.systems[0]).version,r.systems.map(x=>x.allocation).join(' / '),r.systems.map(x=>x.ref).join(' / '),r.systems.map(x=>x.orderId).join(' / '),settlementText(s,r)||r.resolution?.settlement||r.systems[0]?.settlement||'',r.resolution?.reason||''])]);break;}
}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-ar]');if(!b)return;e.preventDefault();e.stopPropagation();try{act(b.dataset.ar,b.dataset.id||'');}catch(e){error(e.message);}});
layer.addEventListener('input',()=>dirty=true);layer.addEventListener('change',e=>{
 dirty=true;
 if(e.target.id==='ar-file')fileChanged(e.target);
 if(e.target.name==='result')toggleReason();
 if(e.target.name==='calendar'){
   const c=db.calendar.find(x=>x.id===e.target.value);
   if(c)for(const key of ['period','account','currency','from','to'])layer.querySelector('[name='+key+']').value=c[key];
 }
});
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&['ar-search','ar-line-search'].includes(e.target.id)){e.preventDefault();act(e.target.id==='ar-search'?'search':'find-line');}
});
document.addEventListener('change',e=>{if(e.target.id==='ar-line-filter'){lineFilters[current]=e.target.value;render();}});
document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!dirty||!a)return;e.preventDefault();e.stopImmediatePropagation();confirm('当前内容未保存，确认离开吗？',()=>{dirty=false;location.href=a.href;});},true);window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
document.addEventListener('keydown',e=>{const d=$('#ar-confirm').classList.contains('show')?$('#ar-confirm'):$('#ar-drawer').classList.contains('show')?$('#ar-drawer'):null;if(!d)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(d.id==='ar-confirm')d.classList.remove('show');else close();}if(e.key==='Tab'){const a=[...d.querySelectorAll('button,input,select,textarea,a[href]')].filter(x=>!x.disabled&&x.offsetParent!==null);if(e.shiftKey&&document.activeElement===a[0]){e.preventDefault();a.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===a.at(-1)){e.preventDefault();a[0]?.focus();}}},true);
if(current&&db.sheets.some(x=>x.id===current))kind=sheet().kind;
if(!R.kinds.includes(kind))kind='BSP账单';
filters[kind]=Object.fromEntries(['keyword','currency','state'].map(k=>[k,q.get(k)||'']));
lineFilters[current]=q.get('result')||'';lineSearch[current]=q.get('find')||'';
R.save(db);
render();
if(current&&q.get('line')){
 const row=R.rows(sheet()).find(r=>r.id===q.get('line'));
 if(row)q.get('revise')==='1'&&R.purchase(sheet())&&can(sheet())?purchaseLine(sheet(),row,true):showLine(row.id);
}
if(q.get('calendar')==='1'&&(role==='superadmin'||role==='finance'))calendar();
})();
