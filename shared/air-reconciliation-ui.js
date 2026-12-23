(function(){
'use strict';
const R=window.AirReconciliation;if(!R)return;const q=new URLSearchParams(location.search),isApproval=location.pathname.endsWith('/approvals.html');let root=document.querySelector('#air-reconciliation-app');
if(isApproval&&window.AirDemand){
 if(q.get('business')==='airrecon')location.replace('approvals.html?business=air');
 return;
}
if(isApproval&&q.get('business')!=='airrecon'){const bar=document.querySelector('#approvalHeadPanel .list-page-head');if(bar){const a=document.createElement('a');a.className='btn btn-secondary';a.href='approvals.html?business=airrecon';a.textContent='航服对账审批';bar.append(a);}return;}
if(isApproval){document.querySelectorAll('#approvalHeadPanel,.approvals-list-surface').forEach(x=>x.hidden=true);root=document.createElement('main');root.id='air-reconciliation-app';document.querySelector('#approvalHeadPanel').after(root);}if(!root)return;
if(!isApproval&&window.AirDemand){
 root.className='ab-app ar-app';
 if(q.get('kind')==='内部供票')AirDemand.internal(root);else AirDemand.statement(root);
 return;
}
let db=R.load(),role='superadmin';let kind=q.get('kind')||'BSP账单',current=q.get('id')||'',filters={},lineFilters={},lineSearch={},dirty=false,context=null,previewRows=[],importName='手工核录',confirmFn=null;
const internal=!isApproval&&(db.sheets.find(s=>s.id===current)?.kind||kind)==='内部供票';
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),m=(n,c='CNY')=>n==null||n===''||!Number.isFinite(Number(n))?'—':(c==='CNY'?'¥':c+' ')+(Number(n)||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}),line=(s,weak=false)=>'<span class="ab-line'+(weak?' ab-muted':'')+'">'+E(s)+'</span>';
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
function visible(){return (internal?pendingInternal.concat(db.sheets):!isApproval&&kind==='BSP账单'?db.sheets.concat(R.pendingPeriods(db)):db.sheets).filter(s=>(role==='superadmin'||s.company===R.roles[role].company)&&(isApproval||s.kind===kind));}
function filtered(){const f=filters[kind]||{};return visible().filter(s=>(!f.keyword||[s.id,s.account,s.partner,s.period,s.group,...[...s.external,...s.system].flatMap(x=>[x.ref,x.original,x.airlineOrder,x.orderId,x.source,x.settlement])].join(' ').toUpperCase().includes(f.keyword.toUpperCase()))&&(!f.currency||s.currency===f.currency)&&(!f.state||s.state===f.state));}
function syncRoute(){
 if(isApproval)return;
 const u=new URL(location.href);
 if(internal){for(const k of ['view','unit','order','teamOrder'])u.searchParams.delete(k);}
  if(kind!=='供应商账单')for(const k of ['statement','statementNo','revision','supplier','start','end'])u.searchParams.delete(k);
  document.title=(internal?'内部对账':kind==='银行流水'?'银行对账':'采购对账')+' - 凯撒旅游';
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
 if(u.href!==location.href){
   const route=k=>['内部供票','银行流水'].includes(k)?k:'采购对账';
   const changed=route(new URL(location.href).searchParams.get('kind'))!==route(kind);
   window.history.replaceState(window.history.state,'',u);
   if(changed)window.caesarSyncAirRoute?.();
 }
}
const procurementKinds=['BSP账单','平台订单','供应商账单'];
const kindName=k=>k==='平台订单'?'航司平台':k==='内部供票'?'内部对账':k==='银行流水'?'银行对账':k;
const pageError='<div id="ar-page-error" class="ab-error" role="alert" hidden></div>';
function listTabs(){
  if(isApproval||kind==='银行流水')return '';
  if(internal)return '';
  return '<div class="tab-bar" aria-label="采购对账">'+procurementKinds.map(k=>
    '<button type="button" class="tab-item '+(kind===k?'active':'')+'" data-ar="tab" data-id="'+k+'">'+kindName(k)+'</button>').join('')+'</div>';
}
function listPage(actions,search,content,total){
  const title=isApproval?'航服对账审批':internal?'内部对账':kind==='银行流水'?'银行对账':'采购对账';
  return window.AirList.html(head(title,actions)+'<div class="ab-surface">'+listTabs()+
    '<div class="filter-card filter-card-compact ab-filter">'+search+'</div>'+content+
    '<div class="ab-foot">共 '+total+' 笔</div></div>'+pageError);
}
let supplierHost,refreshSuppliers,supplierExport;
function supplierFilters(f){
  const u=new URL(location.href);
  for(const k of ['keyword','supplier','state','start','end']){
    if(f[k])u.searchParams.set(k,f[k]);else u.searchParams.delete(k);
  }
  if(u.href!==location.href)window.history.replaceState(window.history.state,'',u);
}
function supplierList({rows,filters:f,vendors,workflowStates,tag,state,options,button,currentTotal,balances,statements}){
  supplierFilters(f);
  const search='<input id="recKeyword" type="search" aria-label="查找供应商账单" placeholder="供应商 / 协议 / 对账单 / 团号" value="'+E(f.keyword)+'">'+
   '<select id="recSupplier" aria-label="供应商">'+options(vendors,f.supplier,'全部供应商')+'</select>'+
   '<select id="recStatus" aria-label="对账状态">'+opts([['','全部状态'],...workflowStates.map(k=>[k,state({state:k})])],f.state)+'</select>'+
   '<input id="recStart" type="date" name="from" aria-label="账期开始" value="'+E(f.start)+'"><input id="recEnd" type="date" name="to" aria-label="账期结束" value="'+E(f.end)+'">'+
   button('search','搜索')+button('reset','重置');
  const coverage=s=>window.AirSupplierBillScope.inspect(s,statements);
  const scopeNote=(s,c)=>{
    if(!c)return s.purchaseBill?.sourceStatement?line('补充核对 · '+s.purchaseBill.sourceStatement,true):'';
    const items=[];
    if(c.pending.length)items.push('待核 '+(c.remaining==null?c.pending.length+' 笔':m(c.remaining,s.currency)));
    if(c.inFlight.length)items.push('补充中 '+c.inFlight.length+' 笔');
    if(c.partial&&!items.length)items.push('余项已单独确认');
    if(c.duplicates.length)items.push('剔重 '+c.duplicates.length+' 笔');
    return items.map(t=>line(t,true)).join('');
  };
  const content=table(['供应商 / 协议','对账单 / 账期','对账金额','预付冲抵','净实付','申请在途','剩余可申请','状态','操作'],rows.map(s=>{
    const v=balances(s),money=n=>m(n,s.currency);
    const action=({draft:'编辑',pending:'核对',disputed:'处理'})[s.state]||'详情';
    const available=!v?'依据待核':s.state==='void'?'—':!['confirmed','direct'].includes(s.state)?'待确账':v.available==null?'暂不可申请':money(v.available);
    const cells=[line(s.supplier)+line(s.agreement,true),line(s.number||s.id)+line(s.state==='direct'?s.start:s.start+' 至 '+s.end,true),
      line(money(currentTotal(s)))+scopeNote(s,coverage(s)),money(v?.applied),money(v?.paid),money(v?.occupied),available,tag(s)];
    return '<tr data-rec-id="'+E(s.id)+'">'+cells.map(x=>'<td>'+x+'</td>').join('')+
      '<td class="ar-sticky"><button type="button" class="ab-link" data-rec-open="'+E(s.id)+'">'+action+'</button></td></tr>';
  }),[null,153,124,95,105,93,106,113,88]);
  supplierExport=()=>download('供应商账单.csv',[['供应商','采购协议','对账单','起日','止日','币种','对账金额','预付冲抵','净实付','申请在途','剩余可申请','状态','原件合计','本版纳入原额','本版确认','待核','重复剔除','补充处理中','待核明细'],...rows.map(s=>{
    const v=balances(s),c=coverage(s);
    return [s.supplier,s.agreement,s.number||s.id,s.start,s.end,s.currency,currentTotal(s),v?.applied,v?.paid,v?.occupied,v?.available,state(s),c?.gross,c?.included,c?.confirmed,c?.remaining,c?.excluded,c?.processing,c?.pending.map(x=>[x.ref,x.amount??x.raw,x.reason,x.follow?.result,x.follow?.basis].filter(v=>v!=null).join(' ')).join(' / ')];
  })]);
  return listPage(btn('导出','export-suppliers')+button('air-sources','发起供应商对账',true),search,content,rows.length);
}
function calendarFor(s){
 return db.calendar.find(c=>c.company===s.company&&c.account===s.account&&c.period===s.period&&c.currency===s.currency&&c.from===s.from&&c.to===s.to);
}
function platformBalance(s,side){
 const original=side==='external'?s.statementOpening:s.opening;
 const opening=original==null||original===''||!Number.isFinite(Number(original))?null:Number(original);
 return X.balance(opening,s[side]);
}
let pendingInternal=[];
function loadInternal(){
  const B=window.AirBusiness,K=window.AirInternalCost;
  const b=B.load(),k=K.load();
  // 直接从菜单进入也沿用订单和业务结算页的原供票样本。
  if(!b.aftercareDemo&&window.AirAftercareExamples){
    const data=AirOrders.load(),f=AirFunds.load();
    if(window.AirAftercareExamples(data,b,f)){AirOrders.save(data);AirFunds.save(f);B.save(b);}
  }
  pendingInternal=X.internalQueue(db,b,k);
}
// 仅在本张对账单内合并唯一的同版记录供预览，保留双方原行和人工确认。
function internalRows(s){
  const rows=R.rows(s),merged=new Set(),out=[];
  for(const r of rows){
    if(merged.has(r.id))continue;
    const x=r.external||r.systems[0];
    if(r.resolution||r.external&&r.systems.length){out.push(r);continue;}
    const other=(r.external?s.system:s.external).filter(y=>y.ref===x.ref);
    const same=other.filter(y=>R.compatible(s,x,y));
    const own=(r.external?s.external:s.system).filter(y=>y.ref===x.ref);
    const returned=s.returnedRefs?.includes(x.ref);
    if(r.external&&same.length===1&&own.length===1&&other.length===1&&!returned){
      const y=same[0],id='sys:'+y.id;
      if(rows.some(line=>line.id===id&&!line.resolution)){
        const delta=R.round(x.amount-y.amount);
        out.push({...r,systems:[y],systemAmount:y.amount,delta,preview:true,issue:delta?'金额差异':'待确认对应'});
        merged.add(id);continue;
      }
    }
    const issue=returned?'履约退回':other.length>1||own.length>1?'多笔候选':
      other.length&&!same.length?'通行号或版本不符':!other.length?(r.external?'缺供票记录':'待接收'):r.issue;
    out.push({...r,issue});
  }
  const priority=r=>r.resolution||r.issue==='金额一致'?2:r.preview&&!r.delta?1:0;
  return out.sort((a,b)=>priority(a)-priority(b));
}
function visibleLines(s){return s.kind==='内部供票'?internalRows(s):R.rows(s);}
function internalType(x){return x.source&&x.ref!==x.source?'二次结算':'原结算';}
function internalTitle(s){
  const {sent,accepted,delta}=internalAmounts(s);
  return section('本期核对',facts([['通行号',s.group],['对账单',s.id],['法人关系',s.relation],['对账状态',s.state],
    ['供票公司',s.sellerLegal||s.company],['接收公司',s.partner],['接收法人公司',s.buyerLegal||s.partner],['币种',s.currency],
    ['航服已推',m(sent,s.currency)],['履约已接',accepted==null?internalReceipt(s,accepted):m(accepted,s.currency)],
    ['差额（已接减已推）',delta==null?'待双方同版核对':m(delta,s.currency)],['接收情况',internalReceipt(s,accepted)||'已接收']])+
    '<p class="ab-muted">'+(s.relation==='同法人'?'同法人内部管理结算':'跨法人，双方分别确认内部应收和应付')+'。按供票价核对，外部采购成本不计入差额。</p>');
}
function internalAmounts(s){
  const sent=s.system.length?R.sum(s.system.map(x=>x.amount)):null;
  const accepted=s.external.length?R.sum(s.external.map(x=>x.amount)):null;
  const comparable=s.system.length===s.external.length&&!s.returnedRefs?.length&&s.system.every(x=>
    s.system.filter(y=>y.ref===x.ref).length===1&&s.external.filter(y=>y.ref===x.ref&&y.version===x.version).length===1);
  const delta=sent==null||accepted==null||!comparable?null:R.round(accepted-sent);
  return {sent,accepted,delta};
}
function internalReceipt(s,accepted){
  if(s.returnedRefs?.length)return '履约退回';
  if(accepted==null)return '待接收';
  if(s.external.length<s.system.length)return '部分接收';
  if(s.system.length!==s.external.length||s.system.some(x=>s.system.filter(y=>x.ref===y.ref).length>1))return '多笔待核';
  return s.system.some(x=>!s.external.some(y=>y.ref===x.ref&&y.version===x.version))?'版本待核':'';
}
function internalTable(rs){
  return table(['通行号 / 账期','接收公司','业务结算 / 对账单','航服已推','履约已接','差额','币种','状态','操作'],rs.map(s=>{
    const {sent,accepted,delta}=internalAmounts(s);
    const refs=s.system.map(x=>x.ref),receipt=internalReceipt(s,accepted);
    const action=s.id?link('详情','detail',s.id):link('发起对账','internal-start',pendingInternal.indexOf(s));
    const cells=[line(s.group)+line(s.period,true),line(s.partner)+(s.relation?line(s.relation,true):''),
      line(refs.length>1?refs.length+' 份结算':refs[0]||'—')+(s.id?line(s.id,true):''),
      m(sent,s.currency),accepted==null?receipt:line(m(accepted,s.currency))+(receipt?line(receipt,true):''),m(delta,s.currency),E(s.currency),tag(s.state)];
    return '<tr>'+cells.map(x=>'<td>'+x+'</td>').join('')+'<td class="ar-sticky">'+action+'</td></tr>';
  }),[142,null,162,106,106,100,61,91,88]);
}
function startInternal(index){
  const s=pendingInternal[index],{sent,accepted,delta}=internalAmounts(s);
  const rows=s.system.map(x=>{
    const choices=s.external.filter(r=>r.ref===x.ref),y=choices.length===1?choices[0]:null;
    const returned=s.returnedRefs?.includes(x.ref);
    const receipt=returned?'履约退回':choices.length>1?'多笔候选':!y?'待接收':x.version===y.version?'已接收':'版本不符';
    return '<tr><td>'+line(x.ref)+line(internalType(x)+' · 第 '+x.version+' 版',true)+'</td><td>'+m(x.amount,s.currency)+'</td><td>'+
      (y?line(m(y.amount,s.currency))+line('第 '+y.version+' 版',true):'—')+'</td><td>'+E(receipt)+(returned?line(s.returnNotes?.[x.ref]||'原因待补',true):'')+'</td></tr>';
  });
  const body=facts([['通行号',s.group],['账期',s.period],['接收公司',s.partner],['航服已推',m(sent,s.currency)],
    ['履约已接',accepted==null?internalReceipt(s,accepted):m(accepted,s.currency)],['差额（已接减已推）',delta==null?'待双方同版核对':m(delta,s.currency)]])+
    section('已推送的供票结算',table(['结算单 / 版本','航服已推','履约已接','接收情况'],rows,[null,145,145,145],true))+
    section('结算关系',grid(field('法人关系','relation','','text',[['','请选择'],'同法人','跨法人'])+
      field('供票法人公司','sellerLegal',s.company)+field('接收法人公司','buyerLegal',s.partner)));
  open('发起内部对账',body,btn('确认发起','internal-create','',true),{scope:s});
}
function exportInternal(){
  const rows=filtered().map(s=>{
    const {sent,accepted,delta}=internalAmounts(s);
    return [s.group,s.period,s.partner,s.system.map(x=>x.ref).join('、'),s.id||'',s.relation||'',sent,accepted,delta,s.currency,s.state];
  });
  download('内部对账.csv',[['通行号','账期','接收公司','业务结算','对账单','法人关系','航服已推','履约已接','差额（已接减已推）','币种','状态'],...rows]);
}
function comparisonTable(rs){
 if(internal)return internalTable(rs);
 const platform=!isApproval&&kind==='平台订单',bsp=!isApproval&&kind==='BSP账单',purchase=platform||bsp;
 const columns=platform?['航司 / 平台账户','平台净票款','系统净票款']:bsp?['结算账户','账单金额','系统金额']:
   ['对账方 / 账户','对方金额','系统金额'];
 const header=['对账单 / 账期',...columns,'差额',...(purchase?['异常笔数',platform?'平台期末余额':'应缴日']:['币种']),'状态','操作'];
 return table(header,rs.map(s=>{
   if(s.state==='待导入')return '<tr><td>'+line(s.period)+line(s.from+' 至 '+s.to,true)+'</td><td>'+line(s.account)+line(s.currency,true)+'</td><td>—</td><td>—</td><td>—</td><td>—</td><td>'+E(s.due)+'</td><td>'+tag(s.state)+'</td><td class="ar-sticky">'+link('导入','import-bsp',s.calendarId)+'</td></tr>';
    const t=displayTotals(s),money=n=>m(n,s.currency);
   const party=bsp?line(s.account)+line(s.currency,true):line(s.partner)+line(platform?s.account+' · '+s.currency:s.account,true);
   const cells=[line(s.id)+line(s.period,true),party,money(t.external),money(t.system),money(t.delta)];
   if(purchase){
     const notice=s.pendingFile||s.partial?'账单待补':!s.external.length?'未导入':!s.system.length?'缺原单':'';
     cells.push(line(R.incomplete(s)?'—':t.exceptions+' 笔')+(notice?line(notice,true):'')+(t.missing?line('未提结算 '+t.missing+' 笔',true):'')+(t.funds?line('资金待核 '+t.funds+' 笔',true):'')+(t.period.different?line((bsp?'应缴差 ':'余额差 ')+money(t.period.delta||t.period.systemDelta)+(t.period.pending?' 待说明':' 保留'),true):platform&&t.period.missing?line('余额待补',true):''));
     cells.push(platform?(s.external.length?money(s.statementEnding):'—'):E(calendarFor(s)?.due||'待核'));
   }else cells.push(E(s.currency));
   cells.push(tag(s.state));
   return '<tr>'+cells.map(x=>'<td>'+x+'</td>').join('')+'<td class="ar-sticky">'+link(isApproval&&s.state==='审批中'?'复核':'详情','detail',s.id)+'</td></tr>';
 }),purchase?[null,129,110,110,103,121,platform?115:102,96,88]:[null,167,118,118,113,75,100,88]);
}
function render(){
 syncRoute();root.className='ab-app ar-app'+(!isApproval&&!internal&&procurementKinds.includes(kind)?' ar-purchase':internal||kind==='银行流水'?' ar-compare':'');
 try{
   if(kind==='供应商账单'){
     if(!supplierHost){
       supplierHost=document.createElement('div');
       supplierHost.dataset.reconciliationApp='merchant';
       root.replaceChildren(supplierHost);
       refreshSuppliers=window.mountAirSupplierBills(supplierHost,supplierList);
     }else{root.replaceChildren(supplierHost);refreshSuppliers();}
     return;
   }
   if(current){detail();return;}
   if(internal)loadInternal();
   const f=filters[kind]||{},rs=filtered();
   const actions=isApproval?a('返回审批中心','approvals.html'):(kind==='BSP账单'?btn('年度账期','calendar'):'')+btn('导出','export')+(internal?'':btn(kind==='BSP账单'?'导入BSP账单':kind==='平台订单'?'导入平台流水':'新建对账','new','',true));
   const placeholder=internal?'单号 / 接收公司 / 通行号 / 账期':kind==='银行流水'?'单号 / 对账方 / 流水 / 账期':'单号 / 票号 / 航司订单 / 账期';
   const search='<input id="ar-search" aria-label="单号、对账方或账期" placeholder="'+placeholder+'" value="'+E(f.keyword||'')+'">'+
    '<select id="ar-currency" aria-label="币种">'+opts([['','全部币种'],'CNY','USD','EUR'],f.currency)+'</select>'+
    '<select id="ar-state" aria-label="状态">'+opts([['','全部状态'],...(internal?['待发起']:kind==='BSP账单'?['待导入']:[]),'待核对','审批中','退回补充','已确认'],f.state)+'</select>'+btn('查询','search')+btn('重置','reset');
   root.innerHTML=listPage(actions,search,comparisonTable(rs),rs.length);
 }catch(e){
   if(current){current='';render();}else root.innerHTML=pageError;
   error(e.message);
 }
}
function platformFund(s,r){
  return s.kind==='平台订单'&&['充值','退回银行'].includes((r.external||r.systems[0]).kind);
}
function issueMatches(s,r,result){
  if(!result)return true;
  if(result==='待处理')return R.pending(r);
  if(result==='未提结算')return R.missingSettlement(s,r);
  if(result==='已核对')return r.issue!=='待补账单'&&!R.pending(r)&&!R.missingSettlement(s,r);
  if(result==='平台资金')return platformFund(s,r);
  if(R.purchase(s)&&['金额差异','系统缺记录','对方缺记录'].includes(result)){
    if(!R.pending(r)||platformFund(s,r))return false;
    if(result==='金额差异')return ['同号金额不同','金额差异','部分未达'].includes(r.issue);
    if(result==='对方缺记录')return ['平台缺记录','对方缺记录'].includes(r.issue);
  }
  return r.issue===result;
}
function lineRows(s,all=visibleLines(s)){
  const result=lineFilters[s.id],word=(lineSearch[s.id]||'').trim().toUpperCase();
  return all.filter(r=>issueMatches(s,r,result)&&(!word||[r.external,...r.systems,r.resolution].filter(Boolean).some(x=>
    [x.ref,x.original,x.airlineOrder,x.orderId,x.settlement,x.group,x.source,x.party,x.allocation].join(' ').toUpperCase().includes(word))));
}
function resultTabs(s,all,selected){
  const results=['','金额差异','系统缺记录','对方缺记录','未提结算','已核对'];
  return '<div class="tab-bar ar-results" aria-label="核对明细筛选">'+results.map(k=>{
    const n=all.filter(r=>issueMatches(s,r,k)).length;
    return '<button type="button" data-ar="result" data-id="'+k+'" aria-pressed="'+(selected===k)+'" class="tab-item'+(selected===k?' active':'')+'">'+(k||'全部明细')+'<span class="tab-count">'+n+'</span></button>';
  }).join('')+'</div>';
}
function settlementText(s,r){
  if(!R.purchase(s))return '';
  const x=r.external||r.systems[0];
  if(['充值','退回银行'].includes(x.kind))return '平台资金';
  if(r.resolution?.settlement)return '补提 '+r.resolution.settlement;
  if(R.missingSettlement(s,r))return r.issue.includes('未提结算')?'':'未提结算';
  return r.systems[0]?.settlement||'';
}
function issueName(s,issue){
  if(s.kind!=='内部供票')return issue;
  return ({'对方缺记录':'履约未接收','系统缺记录':'缺供票记录'})[issue]||issue;
}
function transactions(s){
  const all=visibleLines(s),purchase=R.purchase(s),rs=lineRows(s,all);
  const selected=lineFilters[s.id]||'',options=[['','全部结果']];
  if(purchase)options.push(['待处理','待处理（'+all.filter(R.pending).length+'）'],['未提结算','未提结算（'+all.filter(r=>R.missingSettlement(s,r)).length+'）']);
  if(s.kind==='内部供票')options.push(['待处理','待处理（'+all.filter(R.pending).length+'）']);
  if(s.kind==='平台订单')options.push(['平台资金','平台资金']);
  const issues=new Set(all.map(r=>r.issue));
  if(purchase)for(const key of ['金额差异','系统缺记录','对方缺记录','已核对'])issues.add(key);
  if(selected&&!options.some(([v])=>v===selected))issues.add(selected);
  const filters='<div class="ar-line-filter"><label>核对结果 <select id="ar-line-filter">'+opts([...options,...[...issues].map(key=>[key,issueName(s,key)])],selected)+'</select></label>'+
    (purchase||s.kind==='银行流水'?'<input id="ar-line-search" type="search" aria-label="查本期交易" placeholder="'+(purchase?'票号 / 原交易 / 订单 / 结算单':'流水号 / 对方 / 单号 / 分配')+'" value="'+E(lineSearch[s.id])+'">'+btn('查询','find-line')+btn('重置','reset-line')+'<span class="ab-muted">显示 '+rs.length+' / '+all.length+' 行</span>':'')+'</div>';
  return section('逐笔核对',(purchase?resultTabs(s,all,selected):'')+filters+table([s.kind==='内部供票'?'结算单 / 版本':'交易号 / 业务',s.kind==='内部供票'?'履约已接':s.kind==='银行流水'?'银行金额':'对方金额',s.kind==='内部供票'?'航服已推':'系统金额','差额',s.kind==='内部供票'?'核对结果':'原核对结果','处理依据','操作'],rs.map(r=>{
    const x=r.external||r.systems[0],y=r.systems[0],status=settlementText(s,r);
    const info=[s.kind==='内部供票'?internalType(x):x.kind,...(s.kind==='银行流水'?[x.date,x.party]:[]),x.version?'第 '+x.version+' 版':'',x.airlineOrder,x.original?'原 '+x.original:'',purchase&&y&&y.ref!==x.ref?'系统 '+y.ref:''].filter(Boolean);
    const result=r.resolution,reference=[result?.ref,result?.owner].filter(Boolean).join(' · ');
    const action=!can(s)||purchase&&!R.pending(r)?'查看':'核对';
    const impact=differenceImpact(s,r);
    const delta=impact!=null&&r.delta==null?line(m(impact,s.currency))+line('影响净额',true):m(r.delta,s.currency);
    return '<tr><td>'+line(x.ref)+line(info.join(' · '),true)+'</td><td>'+(s.kind==='内部供票'&&!r.external?(s.returnedRefs?.includes(x.ref)?'已退回':r.issue==='待接收'?'待接收':'—'):m(r.externalAmount,s.currency))+'</td><td>'+m(r.systemAmount,s.currency)+'</td><td>'+delta+'</td><td>'+tag(s.returnedRefs?.includes(x.ref)?'履约退回':issueName(s,r.issue))+(r.preview&&r.delta?line('待人工对应',true):s.returnNotes?.[x.ref]?line(s.returnNotes[x.ref],true):status?line(status,true):'')+'</td><td>'+line(result?.result||'—')+line(reference,true)+'</td><td class="ar-sticky">'+link(action,'line',r.id)+'</td></tr>';
  }),[null,130,130,116,154,180,88]));
}
function priorResults(s){
  if(!s.previousDecisions?.length)return '';
  return section('历次差异依据',s.previousDecisions.map(x=>line([x.transaction,x.issue,x.delta!=null?m(x.delta,s.currency):x.correction?m(x.correction.delta,s.currency):'',x.result,x.ref,x.owner,x.reason,x.time].filter(Boolean).join(' · '))).join(''));
}
function detail(){const s=sheet(),t=displayTotals(s);let actions=btn('导出明细','export-detail');if(!isApproval&&can(s))actions+=(!archived(s)?btn('核对原单','sources'):'')+(s.kind==='内部供票'?'':btn(s.kind==='平台订单'?'补导平台流水':s.kind==='BSP账单'?'补导BSP账单':'导入账单','import'))+btn(R.purchase(s)?'匹配一致项':'匹配同号','suggest')+btn('提交复核','submit','',true);if(s.state==='审批中'&&(role==='superadmin'||role==='finance'))actions+=btn('撤回','withdraw');if(isApproval&&s.state!=='审批中')actions+=a('返回本期对账',returnUrl(s));if(isApproval&&s.state==='审批中')actions+=btn('复核','review','',true);if(!isApproval&&s.state==='已确认'&&s.kind==='BSP账单'&&(role==='superadmin'||role==='finance'))actions+=btn(s.paymentSource?'查看清单':'付款清单','payment','',true);if(!isApproval&&s.state==='审批中'&&s.kind==='银行流水')actions+=a('进入复核','../approval/approvals.html?business=airrecon&id='+encodeURIComponent(s.id));
root.innerHTML=window.AirList.html(head(kindName(s.kind)+' · '+s.period,actions,true)+'<div class="ar-detail'+(s.kind==='内部供票'?' ar-internal':'')+'">'+(s.kind==='内部供票'?internalTitle(s):section('本期核对',facts([['对账单',s.id],[s.kind==='内部供票'?'接收公司':'对账方',s.partner],[s.kind==='内部供票'?'通行号':'账户',s.kind==='内部供票'?s.group:s.account],['日期',s.from+' 至 '+s.to],[s.kind==='平台订单'?'平台净票款':s.kind==='内部供票'?'履约已接':'对方金额',m(t.external,s.currency)],[s.kind==='平台订单'?'系统净票款':s.kind==='内部供票'?'航服已推':'系统金额',m(t.system,s.currency)],[s.kind==='内部供票'?'差额（已接减已推）':'差额（对方减系统）',m(t.delta,s.currency)],['对账状态',s.state],['资料依据',s.basis],...(R.purchase(s)?[['采购公司',s.company],['币种',s.currency],['建单人',s.createdBy||s.history.at(-1)?.who],['交易待核',R.incomplete(s)?'资料待补':t.unresolved+' 行'],[t.period.bsp?'应缴核对':'余额核对',periodStatus(t.period,s.currency)],['票款异常',R.incomplete(s)?'待核':t.exceptions+' 笔'],['未提结算',t.missing+' 笔'],...(s.kind==='平台订单'?[['资金待核',t.funds+' 笔']]:[])]:[])]))+extra(s))+transactions(s)+priorResults(s)+section('资料记录',s.imports.length?'<ul class="ab-history">'+s.imports.map(i=>'<li>'+line(i.name+' · '+(i.side==='external'?'对方':'系统')+' '+i.rows+'行')+line(i.time,true)+'</li>').join('')+'</ul>':'无')+section('办理记录',(s.batches||[]).map(b=>line([b.name,b.time,b.owner,'新增 '+b.added+' 笔','重复 '+b.duplicates+' 笔',b.partial?'资料待补':'',b.opening!=null?'期初 '+m(b.opening,s.currency):'',b.ending!=null?'期末 '+m(b.ending,s.currency):'',b.dueAmount!=null?'列示应缴 '+m(b.dueAmount,s.currency):'',b.note].filter(Boolean).join(' · '))).join('')+history(s))+'</div><div id="ar-page-error" class="ab-error" role="alert" hidden></div>');}
const X=window.AirReconSources;
// 平台用净票款比较采购金额，充值和提现单独复算余额。
function displayTotals(s){
  const all=R.rows(s),t=R.totals(s,all);
  t.period=R.periodCheck(s);
  t.missing=all.filter(r=>R.missingSettlement(s,r)).length;
  // 同号两侧尚待人工对应时只计一次。缺结算单和资金流水单列。
  t.exceptions=all.filter(r=>R.pending(r)&&!platformFund(s,r)&&!['已付未提结算','已出未提结算'].includes(r.issue)
    &&(r.external||r.issue!=='待匹配')).length;
  t.funds=all.filter(r=>R.pending(r)&&platformFund(s,r)).length;
  if(s.kind==='平台订单'){
    if(t.external!==null)t.external=t.ticketExternal;
    if(t.system!==null)t.system=t.ticketSystem;
    if(t.delta!==null)t.delta=R.round(t.external-t.system);
  }
  if(R.incomplete(s))t.delta=null;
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
// 仅保留可准确定位的单据。原票差异沿用原交易和更正记录，不在对账页修改票价。
function related(s,n,x,r){
  const row=r.systems[0]||s.system.find(t=>t.ref===x.ref&&R.compatible(s,x,t))||s.system.find(t=>t.ref===x.original)||x;
  const refs=[];
  const record=(id,path)=>'<a class="ab-link" href="'+path+'?id='+encodeURIComponent(id)+'">'+E(id)+'</a>';
  if(row.orderId&&AirOrders.load().orders.some(o=>o.id===row.orderId))refs.push(record(row.orderId,'../tour/air-order-detail.html'));
  const business=AirBusiness.load();
  if(row.source&&business.changes.some(c=>c.id===row.source))refs.push(record(row.source,'../tour/air-changes.html'));
  const settlement=s.kind==='内部供票'?row.settlement||row.source:currentSettlement(s,row)||row.settlement;
  if(settlement&&business.settlements.some(t=>t.id===settlement))refs.push(record(settlement,'air-settlement.html'));
  return refs.length?section('关联单据',refs.join('　')):'';
}
function correctionForm(s,r,last){
  const x=r.external||r.systems[0],ticket=x.original||x.ref;
  const originals=s.system.filter(t=>t.ref===ticket||t.original===ticket);
  return '<div class="ar-proof-note" hidden>'+section('原票复查',facts([
    ['原票号',ticket],['核对账期',s.period],['差异交易',x.ref+' · '+x.kind],
    ...originals.map(t=>[t.kind+' · '+t.ref,m(t.amount,s.currency)+' · '+(t.source||t.orderId||'原始记录')])
  ])+grid(field('经办人','proofOwner',last?.owner||'孙丽 · 票务')+
    field('原单 / 更正凭据','proofRef',last?.ref||'GZ-'+x.ref+'（演示）')+
    field('更正金额','proofDelta',last?.delta??lineDelta(r),'number')+
    field('核实内容','proofReason',last?.reason||'原票差异复查（演示）')))+'</div>';
}
function recordCorrection(s,r){
  const x=r.external||r.systems[0],ticket=x.original||x.ref;
  const owner=val('proofOwner').trim(),reason=val('proofReason').trim(),ref=val('proofRef').trim(),delta=Number(val('proofDelta'));
  R.must(owner&&reason&&ref&&val('proofDelta')!==''&&Number.isFinite(delta),'请核实更正依据及金额');
  R.must(delta===lineDelta(r),'更正金额与本笔差额不符，请核对原票');
  const orders=AirOrders.load(),reviews=orders.statementReviews||={},key=s.id+'|'+r.id,last=reviews[key];
  const review={owner,reason,ref,delta,ticket,time:new Date().toLocaleString('zh-CN'),original:s.system.find(t=>t.ref===ticket)?.source||s.id,
    prior:last?[...last.prior||[],last.ref]:[],history:last?[...last.history||[],{ref:last.ref,delta:last.delta,time:last.time,owner:last.owner,reason:last.reason}]:[]};
  reviews[key]=review;
  return {orders,review};
}
window.addEventListener('caesar-air-save-view',({detail:url})=>{
  if(current&&context?.line&&$('#ar-drawer').classList.contains('show')){
    url.searchParams.set('line',context.line);
    if(context.edit)url.searchParams.set('revise','1');
  }
});
function ticketGroups(s){
  const groups=new Map();
  for(const side of ['external','system'])for(const row of s[side]){
    const original=row.kind==='出票'?row.ref:row.original||row.ref;
    if(!groups.has(original))groups.set(original,{external:[],system:[]});
    groups.get(original)[side].push(row);
  }
  const rows=[...groups].filter(([,g])=>[...g.external,...g.system].some(x=>x.kind!=='出票')).map(([ref,g])=>{
    const net=side=>g[side].length?R.sum(g[side].map(x=>x.amount)):null;
    const amount=net('external'),system=net('system');
    const components=side=>g[side].map(x=>line(x.kind+' '+m(x.amount,s.currency)+(x.kind==='出票'?'':' · '+x.ref),true)).join('')||'—';
    return '<tr><td>'+line(ref)+'</td><td>'+components('external')+'</td><td>'+components('system')+'</td><td>'+m(amount,s.currency)+'</td><td>'+m(system,s.currency)+'</td><td>'+m(R.incomplete(s)||amount==null||system==null?null:R.round(amount-system),s.currency)+'</td></tr>';
  });
  return rows.length?'<details class="ar-group" open><summary>按原票核对退补 · '+rows.length+' 张</summary>'+table(['原票号','账单明细','系统明细','账单净额','系统净额','差额'],rows,[146,null,null,120,120,110])+'</details>':'';
}
function periodStatus(c,currency){
  if(!c.different)return c.status;
  const label=c.bsp?'应缴差额':c.delta?'余额差额':'平台与系统余额差';
  return label+(currency?' '+m(c.delta||c.systemDelta,currency)+' ':'')+(c.pending?'待说明':'保留');
}
function varianceFacts(s,c=R.periodCheck(s)){
  const fmt=v=>v==null?'待核':m(v,s.currency);
  return c.bsp?facts([['账单净额',fmt(c.calculated)],['账单应缴额',m(c.listed,s.currency)],['应缴额减账单净额',fmt(c.delta)]])
    :facts([['平台列示期末',m(c.listed,s.currency)],['列示减计算期末',fmt(c.delta)],['平台减系统期末',fmt(c.systemDelta)]]);
}
function periodResult(s,editable=false){
  const c=R.periodCheck(s);if(!c||c.partial)return '';
  const rec=c.record,review=s.periodReviews?.[0];
  const action=editable&&can(s)&&!isApproval?link(c.bsp?(c.listed==null?'补录应缴额':'核对应缴额'):'核对余额','period'):'';
  const intro=c.bsp&&c.different?'付款清单沿用账单净额试算，应缴差额不自动计入。实际付款依据待财务确认。':
    !c.bsp&&c.different?((editable&&can(s)&&!isApproval?'可补导遗漏流水、更正列示余额，或登记依据保留差异。':'')+'余额差不计入客票采购成本。'):'';
  const summary=rec?facts([['处理方式',rec.result],['核对依据',rec.ref],['原因及后续处理',rec.reason],['经办',rec.by+' · '+rec.time]]):'';
  const prior=editable&&(s.periodRecords?.length||s.periodReviews?.length)?'<details class="ar-group"><summary>账期差异与复核记录</summary>'+
    (s.periodRecords||[]).map(r=>line(r.time+' · '+r.by+' · '+r.result+' · '+r.ref)+line(
      (c.bsp?'应缴额 ':'期初 '+m(r.before.opening,s.currency)+' → '+m(r.after.opening,s.currency)+'，期末 ')+m(r.before.listed,s.currency)+' → '+m(r.after.listed,s.currency)+' · '+r.reason,true)).join('')+
    (s.periodReviews||[]).map(r=>line(r.time+' · '+r.by+' · '+(r.pass?'通过':'退回')+' · '+r.status+' · '+r.opinion)).join('')+'</details>':'';
  return '<div class="ar-period '+(c.different?'ar-period-gap':'')+'"><div class="ab-actions"><strong>'+E(periodStatus(c))+'</strong>'+action+'</div>'+
    (intro?line(intro,true):'')+summary+(review&&s.state==='已确认'?line('财务复核意见　'+review.opinion):'')+prior+'</div>';
}
function periodForm(s){
  const c=R.periodCheck(s),r=c.record;
  R.must(can(s)&&!isApproval&&c&&!c.partial,'本期账单暂不可更改');
  const title=c.bsp?'核对应缴额':'核对平台余额';
  const inputs=c.bsp?field('账单列示应缴额','dueAmount',c.listed??'','number'):
    field('平台列示期初','statementOpening',c.opening??'','number')+field('平台列示期末','statementEnding',c.listed??'','number');
  open(title,line(s.period+' · '+s.account+' · '+s.currency)+grid(inputs)+'<div id="ar-period-check"></div>'+
    grid(field('处理方式','periodResult',r?.result||(!c.different?(c.bsp?'账单更正':'余额更正'):'差异待查'),'text',R.periodOptions(s))+
      field('凭据或原件编号','periodRef',r?.ref||s.batches?.[0]?.name||s.basis))+
    field('原因及后续处理','periodReason',r?.reason||'','textarea')+
    line(c.bsp?'保留差异时，复核和付款清单同时列示应缴额与净额。':'缺少交易请在本期补导平台流水。更正余额时保留更正前的金额。',true),
    btn('保存核对','save-period','',true),{period:s.id});
  updatePeriodForm();
}
function amountFields(bsp){
  return fields(bsp?['dueAmount']:['statementOpening','statementEnding']);
}
function updatePeriodForm(){
  const s=sheet(),area=$('#ar-period-check');
  try{
    const trial={...s,...amountFields(s.kind==='BSP账单')},c=R.periodCheck(trial);
    area.innerHTML=(!c.bsp?facts([['平台计算期末',m(c.calculated,s.currency)],['系统计算期末',m(c.system,s.currency)]]):'')+
      varianceFacts(trial,c)+(c.different?line('差额保留，随本期提交复核。'):'');
  }catch(e){area.textContent=e.message;}
}
function periodPreview(s,valid,pending){
  if(val('coverage')==='分批补充'||pending||context.warnings?.length)return line('明细尚未齐全，补齐后再核整期差额。',true);
  try{
    const patch=Object.fromEntries(Object.entries(amountFields(s.kind==='BSP账单')).filter(([,v])=>v!==''));
    const trial={...s,...patch,external:[...s.external,...valid],partial:false,pendingFile:null};
    const c=R.periodCheck(trial);
    if(c.partial)return '';
    return facts([[c.bsp?'整期账单净额':'平台计算期末',m(c.calculated,s.currency)],
      [c.bsp?'列示应缴额':'列示期末',m(c.listed,s.currency)],[c.bsp?'应缴差额':'列示减计算期末',c.delta==null?'待核':m(c.delta,s.currency)]])+
      (c.different?line('账期差额需单独核对，交易匹配不抵销此差额。'):'');
  }catch(e){return line(e.message);}
}
function reviewSummary(s){
  const t=displayTotals(s),c=R.periodCheck(s);
  const summary=facts([['对账单',s.id],['对方金额',m(t.external,s.currency)],['系统金额',m(t.system,s.currency)],['原差额',m(t.delta,s.currency)],
    ['有依据的差异',R.rows(s).filter(r=>r.resolution).length+'笔'],...(c?[['未提结算',t.missing+' 行']]:[])]);
  if(!c)return summary;
  const items=R.rows(s).filter(r=>r.resolution).map(r=>line([r.external?.ref||r.systems[0]?.ref,r.resolution.result,r.resolution.ref,r.resolution.reason].filter(Boolean).join(' · ')));
  return section('交易核对',summary+(items.length?'<details><summary>逐笔处理依据</summary>'+items.join('')+'</details>':''))+
    section(c.bsp?'应缴额核对':'平台余额核对',(!c.bsp?facts([['平台计算期末',m(c.calculated,s.currency)],['系统计算期末',m(c.system,s.currency)]]):'')+varianceFacts(s,c)+periodResult(s));
}
function differenceImpact(s,r){
 if(!R.purchase(s)||platformFund(s,r)||R.incomplete(s))return null;
 if(r.delta!=null)return r.delta;
 if(['系统缺记录','对方缺记录','平台缺记录'].includes(r.issue))return r.externalAmount??-r.systemAmount;
 return null;
}
function impactSummary(s){
  if(R.incomplete(s))return '';
  const rows=R.rows(s).filter(r=>!platformFund(s,r));
  const parts=rows.map(r=>({r,v:differenceImpact(s,r)})).filter(x=>x.v);
  if(!parts.length)return '';
  const totals=displayTotals(s);
  const total=R.sum(parts.map(x=>x.v));
  const unallocated=totals.delta==null?null:R.round(totals.delta-total);
  const summary=parts.map(({r,v})=>'<li>'+line((r.external||r.systems[0]).ref+' · '+r.issue)+line((v>0?'+':'')+m(v,s.currency))+'</li>').join('');
  return '<details class="ar-group ar-impact" '+(parts.length<=5?'open':'')+'><summary>影响净票款差额的交易 · '+parts.length+' 笔</summary><ul>'+summary+'</ul>'+
   (unallocated?line('其他待对应差额 '+m(unallocated,s.currency),true):'')+'</details>';
}
function extra(s){
  let html='';
  if(R.purchase(s)&&R.incomplete(s))html+=section('资料待补',line(s.pendingFile?s.pendingFile.name+' · '+s.pendingFile.warnings.join('，'):'本期明细尚未齐全，补齐后再核对单边缺记录和整期差额。'));
  if(s.kind==='BSP账单'){
    const c=calendarFor(s);
    html+=section('年度账期',c?facts([['交易期间',c.from+' 至 '+c.to],['出账日',c.statement],['应缴日',c.due],['扣款日',c.debit||c.due]]):line('暂无对应日历，形成付款清单前须核实本期日期。'))+section('应缴额核对',varianceFacts(s)+periodResult(s,true))+ticketGroups(s);
  }
  if(s.kind==='平台订单'){
    const totals=['external','system'].map((side,i)=>{
      if(!s[side].length)return '<tr><td>'+(i?'系统流水':'航司账单')+'</td><td colspan="7">暂无明细</td></tr>';
      const b=platformBalance(s,side);
      const refund=-R.sum(s[side].filter(x=>x.kind==='退票').map(x=>x.amount));
      const values=[b.opening,b.charged,R.round(b.net+refund),refund,b.net,b.bank,b.ending];
      return '<tr><td>'+(i?'系统流水':'航司账单')+'</td>'+values.map((v,i)=>'<td>'+(i===0&&v===null?'待补':m(v,s.currency))+'</td>').join('')+'</tr>';
    });
    html+=section('平台余额核算',table(['依据','期初','充值','出票扣款','退回余额','净票款','退回银行','计算期末'],totals,[null,120,122,125,116,118,120,126],true).replace('ar-short','ar-balance')+varianceFacts(s)+periodResult(s,true))+impactSummary(s);
  }
  if(s.pendingFile&&!R.purchase(s))html+=section('待补账单',line(s.pendingFile.name+' · '+s.pendingFile.warnings.join('，')));
  if(s.priorRows?.length)html+=section('更新前原单',s.priorRows.map(x=>line(x.source+' · '+x.ref+' · '+m(x.amount,s.currency))).join(''));
  return html;
}
function intake(){
  const s=sheet(),data=X.collect(s);
  const rows=[...data.system.map(x=>[x,internal?'航服已推':'系统']),...(data.external||[]).map(x=>[x,'履约已接'])];
  const info=rows.length?table(['原单 / 交易号','来源','业务 / 依据','金额'],rows.map(([x,side])=>'<tr><td>'+line(x.ref)+line(x.orderId||x.source,true)+'</td><td>'+side+'</td><td>'+line(x.kind+(x.version?' · 第 '+x.version+' 版':''))+line(x.allocation||x.basis,true)+'</td><td>'+m(x.amount,s.currency)+'</td></tr>'),[190,90,null,135],true):line('本期没有符合账户、币种及期间的已核原单。');
  open('核对本期原单',facts([[internal?'通行号':'账户',internal?s.group:s.account],['交易期',s.from+' 至 '+s.to]])+info,btn('更新原单','sync','',true),{data});
}
function newSheet(){
  if(kind==='银行流水'){
    const month=AirFunds.today().slice(0,7),last=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10);
    open('新建银行流水',grid(field('对账方','partner','华远科技有限公司')+field('账户','account','AF-CNY-01')+field('币种','currency','CNY','text',['CNY','USD','EUR'])+field('账期','period',month)+field('起始日期','from',month+'-01','date')+field('结束日期','to',last,'date')+field('账单／来源依据','basis','本期银行流水（演示）')),btn('建立对账','create','',true));
    return;
  }
  purchaseForm();
}
function accountOwner(){return (window.caesarCurrentUser?.()||R.roles[role].name)+' · 航服对账会计';}
function purchaseForm(calendarId='',target=null,retry=null){
  db=R.load();
  const bsp=kind==='BSP账单',name=bsp?'导入BSP账单':'导入平台流水';
  const company=target?.company||R.company;
  const periods=db.calendar.filter(c=>c.company===company);
  const accounts=bsp?[]:X.funds().platforms.filter(a=>a.company===company);
  const first=target||retry?.scope||(!bsp&&AirImportFlow.suggestedScope(AirOrders.load().batches,accounts,db.sheets,company));
  const account=accounts.find(a=>a.id===(first?.account||'P10'))||accounts[0];
  const month=AirFunds.today().slice(0,7),last=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10);
  let scope='';
  if(!target){
    if(bsp){
      if(!periods.length)return calendar();
      const selected=calendarId||first?.calendarId||R.pendingPeriods(db).find(c=>c.company===company)?.calendarId||periods[0].id;
      scope=field('年度账期 / 结算账户','calendar',selected,'text',periods.map(c=>[c.id,c.period+' · '+c.account+' · '+c.currency]));
    }else{
      if(!account)return toast('当前采购公司暂无可核对的平台账户');
      const airlines=[...new Set(accounts.map(a=>a.supplier))];
      scope=grid(field('航空公司','partner',account.supplier,'text',airlines)+field('平台账户','account',account.id,'text',accounts.filter(a=>a.supplier===account.supplier).map(a=>[a.id,a.id+' · '+a.currency]))+
        field('交易起日','from',first?.from||month+'-01','date')+field('交易止日','to',first?.to||last,'date'));
    }
  }
  open(name,scope+'<div id="ar-scope"></div><div id="ar-batch"></div>','',{purchase:true,accounts,periods,target,retry});
  showScope();
}
function showScope(changed=''){
  const {target,accounts,periods}=context,bsp=kind==='BSP账单';
  const old=context.batch;
  let d;
  if(target)d=target;
  else if(bsp){
    const c=periods.find(x=>x.id===val('calendar'));
    d={kind,company:c.company,partner:'国际航协结算组织',account:c.account,currency:c.currency,period:c.period,from:c.from,to:c.to,calendarId:c.id};
  }else{
    if(changed==='partner')$('[name=account]').innerHTML=opts(accounts.filter(a=>a.supplier===val('partner')).map(a=>[a.id,a.id+' · '+a.currency]));
    const acct=accounts.find(a=>a.id===val('account')&&a.supplier===val('partner'));
    const from=val('from'),to=val('to');
    const monthly=from&&from.endsWith('-01')&&to===new Date(Date.UTC(+from.slice(0,4),+from.slice(5,7),0)).toISOString().slice(0,10);
    d={kind,company:acct.company,partner:acct.supplier,account:acct.id,currency:acct.currency,from,to,period:monthly?from.slice(0,7):from+' 至 '+to};
  }
  const scope=$('#ar-scope'),area=$('#ar-batch'),footer=$('#ar-footer');
  const saved=old&&old.custom?{text:val('csv'),name:importName,warnings:context.warnings,trades:old.trades,partial:val('coverage')==='分批补充',note:val('note')}:null;
  context.batch=null;area.innerHTML='';footer.innerHTML=btn('关闭','close');
  $('#ar-error').hidden=true;
  if(!d.from||!d.to||d.from>d.to){scope.innerHTML=line('请选择有效的交易期间');return;}
  const {sheet:s,existing,locked,overlap}=X.purchaseScope(db,d);
  if(overlap){
    scope.innerHTML=section('交易期间与已有账单重叠',overlap.map(x=>line(x.id+' · '+x.from+' 至 '+x.to+' · '+x.state)+link(can(x)?'补导原单':'查看原单','existing',x.id)).join(''));
    return;
  }
  const c=bsp?calendarFor(s):null;
  scope.innerHTML=facts([['采购公司',s.company],['账户 / 币种',s.account+' · '+s.currency],['经办人',accountOwner()],
   ...(bsp||target?[['交易期间',s.from+' 至 '+s.to]]:[]),...(bsp?[['出账日',c?.statement],['应缴日',c?.due]]:[])])+
   (existing?'<div class="ar-import-note">'+line(s.id+' · '+s.state+(locked?'，保留原账单和复核记录':'，补充导入到原单，重复交易自动跳过'))+'</div>':'');
  if(locked){footer.innerHTML+=btn('查看原单','existing',s.id,true);return;}
  const sources=bsp?[]:AirImportFlow.accountRows(AirOrders.load().batches,s);
  const fromTickets=sources.find(f=>f.rows.some(t=>!s.external.some(x=>x.ref===t.ref&&x.kind===t.kind&&x.airlineOrder===t.airlineOrder)));
  const previous=context.retry||saved||s.pendingFile||(fromTickets&&{
    name:fromTickets.name,text:X.csv(fromTickets.rows),partial:true,refillId:fromTickets.id,
    opening:fromTickets.opening,ending:fromTickets.ending
  });
  context.retry=null;
  context.batch={scope:d,sheet:s,existing,custom:!!previous&&!previous.refillId,reading:false,sources,refillId:previous?.refillId,trades:previous?.trades};
  context.warnings=previous?.warnings?.filter(w=>!w.includes('未识别')&&!w.includes('其他账期'))||[];
  importName=previous?.name||'默认演示资料';
  const demo=existing&&s.external.length?s.external:X.demo(s,true);
  const text=previous?.text||X.csv(demo);
  const sample= !previous&&!existing&&!bsp&&s.account==='P10'&&s.from<=AirFunds.today()&&s.to>=AirFunds.today();
  const general=field('资料范围','coverage',previous?.partial?'分批补充':'本期完整','text',['本期完整','分批补充'])+field('备注（选填）','note',previous?.note||'');
  const shared=sources.length?'<div class="ar-shared-file">'+field('从票号回填取用原始流水','refillId',previous?.refillId||'','text',[
    ...(!previous?.refillId?[['','当前预览资料']]:[]),...sources.map(f=>[f.id,f.name+' · '+f.rows.length+' 笔'])])+'</div>':'';
  area.innerHTML=shared+'<div class="ab-actions"><input id="ar-file" aria-label="选择账单文件" type="file" accept=".csv'+(bsp?',.pdf':',.xlsx')+'">'+btn('下载模板','template')+'</div>'+
    '<p id="ar-file-note" class="ab-muted">'+E(importName)+' · '+(bsp?'支持 CSV、航协 PDF':previous?.refillId?'无需重复上传，请核实本期流水是否齐全':'支持 CSV、XLSX，含回票资料时可供票务复用')+'</p>'+
    '<details id="ar-text"><summary>查看或粘贴明细</summary>'+field('原始表格','csv',text,'textarea')+btn('重新预览','preview')+'</details>'+
    grid((bsp?field('账单应缴额（如有）','dueAmount',previous?.dueAmount??s.dueAmount??'','number'):
      field('平台期初余额','statementOpening',previous?.opening??s.statementOpening??(sample?1000:''),'number')+
      field('平台期末余额','statementEnding',previous?.ending??s.statementEnding??(sample?5500:''),'number'))+general)+
    '<div id="ar-purchase-total"></div><div id="ar-preview"></div>';
  footer.innerHTML+=btn(existing?'确认补导':'确认导入并建单','apply-import','',true);
  preview();
}
function importSheet(){return context?.batch?.sheet||sheet();}
function batchSummary(){
  if(!context?.batch)return;
  const s=importSheet(),money=v=>m(v,s.currency),bsp=s.kind==='BSP账单';
  const valid=previewRows.filter(x=>!x.error).map(x=>x.row);
  const by=k=>R.sum(valid.filter(r=>r.kind===k).map(r=>r.amount));
  const b=X.balance(null,valid),pending=previewRows.filter(x=>x.error&&!x.error.startsWith('重复')).length;
  const net=R.sum(valid.map(x=>x.amount));
  $('#ar-purchase-total').innerHTML=section('本批汇总',facts([['可新增',valid.length+' 笔'],['重复 / 待补', (previewRows.length-valid.length-pending)+' / '+pending+' 笔'],
   [bsp?'账单净额':'净票款',money(bsp?net:b.net)],['出票',money(by('出票'))],['退票',money(-by('退票'))],
   ...(bsp?[['补收 / 调减',money(by('ADM补收'))+' / '+money(-by('ACM贷项'))]]:[['充值 / 退回银行',money(b.charged)+' / '+money(b.bank)]])])+periodPreview(s,valid,pending));
}
function applyPurchase(){
  const active=context.batch;
  if(!active||active.reading)return toast('文件正在读取，请稍候');
  const amount=k=>val(k)===''?null:R.money(val(k));
  const batch={name:importName,owner:accountOwner(),text:val('csv'),refillId:active.refillId,warnings:context.warnings,partial:val('coverage')==='分批补充',note:val('note').trim(),
    opening:amount('statementOpening'),ending:amount('statementEnding'),dueAmount:amount('dueAmount')};
  const latest=R.load();
  const out=X.importPurchase(latest,active.scope,batch,role),s=out.sheet,r=out.result;
  if(s&&active.trades)AirImportFlow.rememberTickets(s,active.trades,importName);
  const retry={...batch,scope:active.scope,trades:active.trades,warnings:r.warnings};
  if(s){db=latest;persist();render();}
  const tail=r.warnings.length?btn('返回修正','retry','',true):'';
  const outcome=s?(out.existing?'已补导至原单':'已建立对账单')+' · '+s.id:'资料待补，尚未建单';
  open('本批结果',line(outcome)+facts([['资料',importName],['纳入核对',r.added+' 笔'],['重复跳过',r.duplicates+' 笔'],['本批自动对应',r.matched+' 笔'],[s&&!R.totals(s).unresolved?'交易待核':'本期待处理',!s||R.incomplete(s)?'资料待补':R.totals(s).unresolved+' 行'],...(s?[[s.kind==='平台订单'?'余额核对':'应缴核对',periodStatus(R.periodCheck(s),s.currency)]]:[]),['待补资料',r.warnings.join('，')||(batch.partial?'剩余交易明细':'无')]]),
   tail+(s&&!current?btn('查看对账单','open-sheet',s.id,!tail):''),{retry,target:current?s:null});
}
function importForm(){
  const s=sheet(),batch=s.pendingFile;
  if(R.purchase(s))return purchaseForm('',s);
  importName=batch?.name||'默认演示资料';
  open('导入'+s.kind,'<div class="ab-actions"><input id="ar-file" type="file" accept=".csv'+(s.kind==='BSP账单'?',.pdf':'')+'">'+btn('下载模板','template')+'</div><p id="ar-file-note" class="ab-muted">'+E(importName)+' · 仅核对对方明细</p>'+
    '<details id="ar-text"><summary>查看或粘贴明细</summary>'+field('原始表格','csv',batch?.text||X.csv(X.demo(s)),'textarea')+btn('重新预览','preview')+'</details><div id="ar-preview"></div>',
    btn('确认本批','apply-import','',true),{warnings:batch?.warnings.filter(w=>!w.includes('未识别'))||[]});
  preview();
}
function preview(){
  const s=importSheet();
  previewRows=R.preview(s,val('csv'),'external');
  const warnings=context.warnings;
  batchSummary();
  if(context.batch)$('#ar-footer [data-ar=apply-import]').disabled=false;
  $('#ar-preview').innerHTML=section('逐行核对 · '+previewRows.length+' 行',warnings.map(w=>line(w)).join('')+table(['交易号 / 原号','业务 / 日期','金额','核对结果','操作'],previewRows.map(({row:x,error},i)=>'<tr><td>'+line(x.ref)+line(x.original||x.airlineOrder,true)+'</td><td>'+line(x.kind)+line(x.date,true)+'</td><td>'+E(x.amount)+'</td><td>'+line(x.kind==='未识别'?'未识别，请核原文':error||'可导入')+'</td><td class="ar-sticky">'+link('修正','amend',i)+'</td></tr>'),[175,120,98,null,68],true));
}
function amend(index){
  const s=importSheet(),x=previewRows[index].row;
  if(context.batch)$('#ar-footer [data-ar=apply-import]').disabled=true;
  const keys=X.columns.filter(k=>!['version','group','settlement'].includes(k)&&(s.kind==='平台订单'||!['carrier','airlineOrder'].includes(k)));
  $('#ar-preview').innerHTML=section('修正第 '+(index+1)+' 笔',grid(keys.map(k=>field(R.headers[X.columns.indexOf(k)],k,x[k]??'','text',k==='kind'?R.types[s.kind]:null)).join(''))+btn('返回批次','preview')+btn('保存修正','amended',index,true));
  context.keys=keys;
}
function selectRefill(id){
  const b=context.batch,file=b.sources.find(f=>f.id===id);
  if(!file)return;
  context.retry={name:file.name,refillId:id,text:X.csv(file.rows),opening:file.opening,ending:file.ending,partial:true,note:val('note')};
  showScope();
}
async function platformDocument(f){
  const grid=await AirOrdersExcel.readGrid(f);
  const {trades}=AirImportFlow.splitFile(grid);
  const combined=trades.some(t=>t.ticketRows.length);
  // 保留纯流水的文件行和错误提示。完整的回票明细则按原始交易号去重。
  const text=combined?X.csv(trades):grid.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\n');
  return {text,grid,trades:combined?trades:null,warnings:[]};
}
async function fileChanged(input){
  const f=input.files[0],batch=context;
  const target=batch.batch||batch;
  if(!f)return;
  target.reading=true;
  $('#ar-file-note').textContent='正在读取账单，请稍候…';
  try{
    R.must(f.size<=12*1024*1024,'文件超过 12 MB，请拆分核对');
    const result=batch.batch?.sheet.kind==='平台订单'?await platformDocument(f):/\.pdf$/i.test(f.name)?await X.readPDF(f):{text:await f.text(),warnings:[]};
    if(batch!==context||!input.isConnected||input.files[0]!==f)return;
    R.preview(importSheet(),result.text,'external');
    if(batch.batch){
      batch.batch.custom=true;
      batch.batch.trades=result.trades;
      batch.batch.refillId='';
      const ref=$('[name=refillId]');
      if(ref){if(!ref.querySelector('option[value=""]'))ref.add(new Option('当前选定文件',''),0);ref.value='';}
      const rows=result.grid||R.csvParse(result.text.replace(/^\uFEFF/,''));
      for(const [k,label] of [['statementOpening','期初余额'],['statementEnding','期末余额'],['dueAmount','应缴金额']]){
        const el=$('[name='+k+']');
        if(el){
          const values=rows.slice(1).map(r=>r[rows[0].indexOf(label)]).filter(v=>v?.trim());
          el.value=k==='statementEnding'?values.at(-1)??'':values[0]??'';
        }
      }
    }
    importName=f.name;
    batch.warnings=result.warnings;
    layer.querySelector('[name=csv]').value=result.text;
    $('#ar-file-note').textContent='已读取 '+f.name+(result.trades?' · 含回票资料，确认导入后可在票号回填选用':'，请核验明细及页码');
    preview();
  }catch(e){
    if(batch===context&&input.isConnected&&input.files[0]===f)$('#ar-file-note').textContent='未读入 '+f.name+'，保留 '+importName+'。'+e.message;
  }finally{if(input.files[0]===f)target.reading=false;}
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
  const matched=!!s.matches[n]?.length,editable=can(s)&&r.issue!=='待补账单',d=r.resolution;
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
  body+=related(s,n,x,r);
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
      const block=section('差异处理依据',form+(needsOriginal(s,r)?correctionForm(s,r,review):''));
      body+=cs.length?'<details id="ar-hold"><summary>暂不对应，保留差异</summary>'+block+'</details>':block;
      foot+=btn('保存依据','resolve',n,!cs.length);
    }
  }
  open(editable&&(!d||edit)&&r.issue!=='金额一致'?'核对交易':'交易详情',body,foot,{line:n,review,submitted,edit});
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
  if(note)note.hidden=!useProof;
  const hold=$('#ar-hold');
  const save=$('#ar-footer [data-ar=resolve]');
  save.hidden=!!hold&&!hold.open;
  save.textContent=useProof?'登记更正并保存依据':'保存依据';
  if(hold)$('#ar-footer [data-ar=match]').hidden=hold.open;
}
function bankEvidence(s,row,f){
  const receipt=f?.receipts?.find(a=>a.id===row.source);
  const request=f?.requests?.find(a=>a.id===row.source);
  const refund=f?.refunds?.find(a=>a.id===row.source);
  const type=receipt?'receipt':request?'request':refund?'refund':'';
  const tab=receipt?'到账认款':refund?'客户退款':'付款办理';
  const claims=receipt?f.claims.filter(c=>c.receipt===receipt.id&&c.state==='已确认'):[];
  const doc=type?'<a class="ab-link" href="air-funds.html?'+E(new URLSearchParams({[type]:row.source,tab}))+'">'+E(row.source)+'</a>':
    line(row.source||row.ref)+(row.source&&row.source!==row.ref?line(row.ref,true):'');
  const missing=type?'':line(row.kind==='收款'?'缺原水单凭据':'缺原收付凭据',true);
  const allocation=claims.length?claims.map(c=>line(c.id)+line(c.lines.map(l=>l.orderId+' '+m(l.amount,s.currency)).join('、'),true)).join(''):
    line(row.allocation||row.orderId||(row.kind==='收款'?'未见认款及分配':'未见分配依据'),true);
  return [doc+missing,allocation];
}
function bankLine(s,r,x,cs){
  const f=window.AirFunds?.load(),matched=r.systems.length>0;
  const same=cs.filter(y=>Math.abs(y.amount)===Math.abs(x.amount));
  const rows=matched?r.systems:cs;
  const choose=can(s)&&r.external&&!matched;
  const direction=x.amount>0?'入账':'出账';
  const account=x.account||s.account;
  const head=facts([[r.external?'银行流水号':'系统交易号',x.ref],['收付方向',direction+' · '+x.kind],['交易日期',x.date],
    ['对方户名',x.party],['银行账户',account],['原款流水号',x.original||'—'],[r.external?'银行金额':'系统金额',m(x.amount,s.currency)],['核对结果',r.issue]]);
  const hint=choose&&same.length>1?'<p class="ar-check-note">'+same.length+' 笔同额候选，请核对原水单和分配依据后选择。</p>':'';
  const body=rows.map(y=>{
    const [doc,allocation]=bankEvidence(s,y,f);
    const selected=s.matches[r.id]?.find(l=>l.id===y.id);
    const pick=choose?'<td><input type="checkbox" name="match" value="'+E(y.id)+'" aria-label="选择 '+E(y.ref)+'"></td>':'';
    const amount=choose?'<input class="ar-amount" aria-label="金额 '+E(y.ref)+'" type="number" min="0" step="0.01" data-allocation="'+E(y.id)+'" value="'+y.available+'">':m(selected?.amount??r.systemAmount,s.currency);
    return '<tr>'+pick+'<td>'+doc+'</td><td>'+line(y.date)+line(y.party,true)+line(y.account,true)+'</td><td>'+allocation+'</td><td>'+line(m(y.amount,s.currency))+
      (choose&&y.available===Math.abs(x.amount)?line('同额候选',true):'')+'</td><td>'+amount+'</td></tr>';
  });
  return head+section(matched?'系统原记录与分配':'核对原款与分配',hint+(body.length?
    table([...(choose?['选择']:[]),'系统单号 / 凭据','交易日 / 对方 / 账户',x.kind==='收款'?'认款单 / 分配':'原款 / 分配','系统金额','本次核对'],body,[...(choose?[62]:[]),145,160,null,110,118],true):
    '<p class="ab-muted">暂无同方向、同账户及同币种的对应凭据，请核对交易对方和原款流水号。</p>'));
}
function internalLine(s,r,x,cs){
  const sent=r.systems[0],received=r.external;
  const note=s.returnNotes?.[x.ref];
  const rows=s.system.filter(y=>y.ref===x.ref);
  const opposite=received?rows:s.external.filter(y=>y.ref===x.ref);
  const showOther=!r.preview&&!s.matches[r.id]?.length&&opposite.length;
  const title=facts([['通行号',s.group],['结算单号',x.ref],['结算类型',internalType(x)],['法人关系',s.relation],
    ['履约已接',received?m(r.externalAmount,s.currency)+' · 第 '+received.version+' 版':r.issue==='待接收'?'待接收':'—'],
    ['航服已推',sent?m(r.systemAmount,s.currency)+' · 第 '+sent.version+' 版':'—'],
    ['差额（已接减已推）',m(r.delta,s.currency)],['核对结果',r.issue],
    ...(note||s.returnedRefs?.includes(x.ref)?[['退回原因',note||'未提供退回原因']]:[])]);
  const choose=can(s)&&received&&!s.matches[r.id]?.length;
  const candidates=r.preview?cs:showOther?opposite:[];
  const options=candidates.map(y=>{
    const allowed=choose&&cs.some(z=>z.id===y.id);
    const pick=allowed?'<input type="radio" name="match" value="'+E(y.id)+'" aria-label="选择 '+E(y.ref)+'" '+(r.preview?'checked':'')+'>':'—';
    return '<tr><td>'+pick+'</td><td>'+line(y.ref)+line('第 '+y.version+' 版',true)+'</td><td>'+m(y.amount,s.currency)+'</td><td>'+line(y.basis||'—')+
      (!R.compatible(s,x,y)?line('通行号或版本不符',true):'')+'</td></tr>';
  });
  return title+(options.length?section(received?'航服推送记录':'履约接收记录',
    (r.preview?'<p class="ar-check-note">同单同版，待确认对应关系。'+(r.delta?'确认后继续登记差异依据。':'')+'</p>':'')+
    table(['选择','结算单 / 版本','金额','依据'],options,[65,175,140,null],true)):'');
}
function showLine(n){
 const s=sheet(),r=visibleLines(s).find(x=>x.id===n);
 if(!r)throw Error('核对明细不存在');
 if(R.purchase(s))return purchaseLine(s,r);
 const x=r.external||r.systems[0],bank=s.kind==='银行流水',matched=!!s.matches[n]?.length;
 const cs=r.external?R.candidates(s,r.external):[];
 let body=bank?bankLine(s,r,x,cs):internalLine(s,r,x,cs)+related(s,n,x,r),foot='';
 if(can(s)&&r.external){
   if(matched)foot+=btn('撤销对应','unmatch',r.id);
   else if(cs.length)foot+=btn('确认对应','match',n,true);
 }
 if(can(s)&&!r.preview&&r.issue!=='金额一致'){
 body+=section('差异处理依据',grid(field('责任人','owner',r.resolution?.owner||(s.kind==='银行流水'?'李梅 · 财务':'孙丽 · 票务'))+field('处理结果','result',r.resolution?.result||R.resolutionOptions(r)[0],'text',R.resolutionOptions(r))+field('原单／更正单／批准依据','ref',r.resolution?.ref||'')+field('差异原因','reason',r.resolution?.reason||'')));
 foot+=btn('保存依据','resolve',n);
}else if(r.resolution)body+=resolutionRecord(r.resolution);
open('核对 · '+x.ref,body,foot,{line:n});}
function calendar(){const cs=db.calendar.filter(c=>(role==='superadmin'||c.company===R.roles[role].company));open('年度账期',table(['账期 / 账户','所属年度','出票期间','出账 / 应缴 / 扣款','操作'],cs.map(c=>'<tr><td>'+line(c.period)+line(c.account,true)+'</td><td>'+c.year+'</td><td>'+line(c.from)+line(c.to,true)+'</td><td>'+line(c.statement)+line(c.due,true)+line(c.debit||c.due,true)+'</td><td class="ar-sticky">'+link('查看','calendar-edit',c.id)+'</td></tr>'),[null,80,130,130,88],true)+((role==='superadmin'||role==='finance')?section('维护日历',btn('新增账期','calendar-edit')):''));}
function calendarEdit(n){const c=db.calendar.find(c=>c.id===n);if((role!=='superadmin'&&role!=='finance'))return open('账期日历',facts([['账期',c.period],['应缴日',c.due],['依据',c.basis],['使用范围','演示，正式年度日历待核验']]));open(c?'账期日历':'新增账期',grid(field('年度','year',c?.year||'2026')+field('账期','period',c?.period||'BSP-2026-12')+field('账户','account',c?.account||'BSP结算账户')+field('币种','currency',c?.currency||'CNY','text',['CNY','USD','EUR'])+field('出票起日','from',c?.from||'2026-12-29','date')+field('出票止日','to',c?.to||'2027-01-02','date')+field('出账日期','statement',c?.statement||'2027-01-04','date')+field('应缴日期','due',c?.due||'2027-01-06','date')+field('扣款日期','debit',c?.debit||c?.due||'2027-01-06','date')+field('年度日历依据','basis',c?.basis||'跨年账期通知（演示）'))+(c?.revisions||[]).map(x=>line('调整前 '+x.from+' 至 '+x.to+' · 出账 '+x.statement+' · 应缴 '+x.due+' · 扣款 '+x.debit+' · '+x.basis,true)).join('')+'<p class="ab-muted">当前为演示日历，正式年度日历待核验；不按固定2—3天推算。</p>',btn('保存日历','calendar-save',n,true));}
function payment(){const s=sheet(),d=R.paymentSource(db,s,role),f=window.AirFunds.load(),existing=f.sources.find(x=>x.reconciliation===s.id)||f.sources.find(x=>x.company===d.company&&x.type==='BSP'&&x.agreement===d.agreement&&x.currency===d.currency),balance=existing?window.AirFunds.sourceBalance(f,existing):{paid:0,occupied:0,available:d.total};open('本期付款清单',facts([...(s.paymentSource?[['付款依据',s.paymentSource]]:[]),['账期',s.period],['收款账户',d.account],['本期账单',m(d.total,d.currency)],['账单列示应缴额',m(s.dueAmount,d.currency)],['已付净额',m(balance.paid,d.currency)],['在途申请',m(balance.occupied,d.currency)],['可申请',m(balance.available,d.currency)],['应缴日期',d.date],['扣款日期',d.debit],['原核对差额',m(R.totals(s).delta,d.currency)],['应缴额减账单净额',m(R.periodCheck(s).delta,d.currency)],['清单计算依据','账单交易净额'],['日历依据',db.calendar.find(c=>c.id===d.calendar).basis],...R.types[s.kind].filter(k=>s.external.some(x=>x.kind===k)).map(k=>[k,m(R.sum(s.external.filter(x=>x.kind===k).map(x=>x.amount)),s.currency)])])+periodResult(s),s.paymentSource?'':btn('确认清单','connect-payment','',true));}
function download(name,grid){const text='\uFEFF'+grid.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n'),url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),el=document.createElement('a');el.href=url;el.download=name;el.click();setTimeout(()=>URL.revokeObjectURL(url),4000);}
function act(action,n){switch(action){
case 'find-line':lineSearch[current]=root.querySelector('#ar-line-search').value.trim();render();break;
case 'reset-line':lineSearch[current]=lineFilters[current]='';render();break;
case 'result':lineFilters[current]=n;render();break;
case 'tab':if(!internal&&!isApproval&&kind!=='银行流水'&&procurementKinds.includes(n)){kind=n;current='';render();}break;case 'detail':current=n;render();break;case 'back':if(isApproval&&current){location.href=returnUrl(sheet());break;}current='';render();break;case 'search':filters[kind]={keyword:root.querySelector('#ar-search').value.trim(),currency:root.querySelector('#ar-currency').value,state:root.querySelector('#ar-state').value};render();break;case 'reset':filters[kind]={};render();break;
case 'close':close();break;case 'confirm-no':$('#ar-confirm').classList.remove('show');$('#ar-confirm').setAttribute('aria-hidden','true');break;case 'confirm-yes':$('#ar-confirm').classList.remove('show');$('#ar-confirm').setAttribute('aria-hidden','true');confirmFn?.();break;
case 'internal-start':startInternal(Number(n));break;
case 'internal-create':{
 const latest=R.load();
 const created=X.startInternal(latest,context.scope,fields(['relation','sellerLegal','buyerLegal']),role,AirBusiness.load(),AirInternalCost.load());
 db=latest;current=created.id;done('已按供票结算发起内部对账');break;
}
case 'import-bsp':purchaseForm(n);break;
case 'existing':{const original=R.get(db,n);if(can(original))purchaseForm('',original);else{close(true);current=n;render();}break;}
case 'open-sheet':close(true);current=n;render();break;
case 'retry':purchaseForm('',context.target,context.retry);break;
case 'new':newSheet();break;case 'create':{const s=R.create(db,{company:R.roles[role].company,kind,...fields(['partner','account','currency','period','from','to','basis','relation','group','sellerLegal','buyerLegal'])},role);try{X.sync(s,X.collect(s),role);}catch(e){db.sheets.shift();throw e;}current=s.id;done('对账单已建立');break;}
case 'line':showLine(n);break;case 'revise':purchaseLine(sheet(),R.rows(sheet()).find(x=>x.id===n),true);break;
case 'match':{
 const s=sheet(),ls=[...layer.querySelectorAll('[name="match"]:checked')].map(x=>({
   id:x.value,amount:s.kind!=='银行流水'?Math.abs(s.system.find(y=>y.id===x.value).amount):layer.querySelector('[data-allocation="'+x.value+'"]').value
 }));
 R.match(s,n,ls,role);
 const row=R.rows(s).find(x=>x.id===n);
 if((R.purchase(s)||s.kind==='内部供票')&&R.pending(row)){
   persist();render();showLine(n);
 }else done('对应关系已确认，原金额保留');
 break;
}
case 'unmatch':R.unmatch(sheet(),n,role);done('已撤销对应，双方原记录保留');break;
case 'resolve':{
  let correction;
  const d=fields(['owner','result','ref','reason','original','settlement']);
  const s=sheet(),r=R.rows(s).find(r=>r.id===n);
  if(needsOriginal(s,r)&&d.result==='原单调整已核实'){
    correction=recordCorrection(s,r);
    const {review}=correction;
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
  R.resolve(sheet(),n,d,role);
  if(correction&&!AirOrders.save(correction.orders)){db=R.load();throw Error('原票复查记录未保存，请重新核对');}}
done('差异依据已保存，待本期复核');break;
case 'sources':intake();break;
case 'sync':{const count=X.sync(sheet(),context.data,role);lineFilters[current]='';done('本次更新 '+count+' 笔原单');break;}
case 'amend':amend(Number(n));break;
case 'amended':{
 const rows=previewRows.map(r=>r.row);
 rows[n]={...rows[n],...Object.fromEntries(context.keys.map(k=>[k,$('#ar-preview [name="'+k+'"]').value]))};
 if(context.batch)context.batch.custom=true;
 layer.querySelector('[name=csv]').value=X.csv(rows);
 preview();break;
}
case 'suggest':{const count=R.suggest(sheet(),role);persist();render();toast('新增对应 '+count+' 笔，交易待核 '+visibleLines(sheet()).filter(R.pending).length+' 行'+(R.purchase(sheet())?' · '+periodStatus(R.periodCheck(sheet()),sheet().currency):''));break;}
case 'period':periodForm(sheet());break;
case 'save-period':{
  const s=sheet();
  R.must(context?.period===s.id,'请重新核对本期账单');
  R.recordPeriod(s,{...amountFields(s.kind==='BSP账单'),result:val('periodResult'),ref:val('periodRef'),reason:val('periodReason')},role);
  done(R.periodCheck(s).different?'已登记依据，差额保留待复核':'账期核对已保存');break;
}
case 'submit':if(R.periodCheck(sheet())?.pending){periodForm(sheet());break;}R.must(!sheet().pendingFile,'请先补齐待核账单');if(R.purchase(sheet())&&!archived(sheet()))X.checkSubmitted(sheet(),window.AirBusiness.load());R.submit(sheet(),role);done('已提交财务复核');break;case 'withdraw':confirm('撤回本期对账，继续核对资料？',()=>{R.withdraw(sheet(),role);done('已撤回');});break;
case 'review':open('财务复核',reviewSummary(sheet())+field('复核意见','reason','已核对原始账单、差额及处理依据（演示）'),btn('退回','reject')+btn('确认对账','approve','',true));break;
case 'approve':case 'reject':R.must(isApproval,'请进入审批中心复核');R.review(sheet(),action==='approve',val('reason'),role);done(action==='approve'?'对账已确认，原差额及依据保留':'已退回原对账单补充');break;
case 'import':importForm();break;case 'preview':preview();break;case 'apply-import':{
 if(context.batch){applyPurchase();break;}
 R.must(!context.reading,'文件读取中');
 const result=X.apply(sheet(),{name:importName,text:val('csv'),warnings:context.warnings},role);
 persist();render();
 open('本批结果',facts([['资料',importName],['纳入核对',result.added+' 笔'],['重复跳过',result.duplicates+' 笔'],...(R.purchase(sheet())?[['本批自动对应',result.matched+' 笔'],['本期待处理',R.totals(sheet()).unresolved+' 行']]:[]),['待补资料',result.warnings.join('，')||'无']]),result.warnings.length?btn('返回修正','import','',true):'');
 break;}
case 'template':download('航服对账-模板.csv',[!context?.batch?R.headers:R.headers.concat(kind==='平台订单'?['期初余额','期末余额',...AirImportFlow.refillHeaders.filter(h=>!R.headers.includes(h))]:['应缴金额'])]);break;
case 'calendar':calendar();break;case 'calendar-edit':calendarEdit(n);break;case 'calendar-save':R.calendarSave(db,{company:R.roles[role].company,id:n,...fields(['year','period','account','currency','from','to','statement','due','debit','basis'])},role);done('演示账期已保存');break;
case 'payment':payment();break;case 'connect-payment':{const f=window.AirFunds.load(),src=R.connectPayment(db,sheet(),f,role);if(!window.AirFunds.save(f))throw Error('付款清单未能保存');done('已确认付款清单 · '+src.id);break;}
case 'export-suppliers':supplierExport();break;
case 'export':if(internal){exportInternal();break;}download('航服对账-'+kindName(kind)+'.csv',[['对账单','类型','账期','对账方','账户','币种',kind==='平台订单'?'平台净票款':'对方金额',kind==='平台订单'?'系统净票款':'系统金额','原差额','状态','待处理行数','未提结算行数',...(['平台订单','BSP账单'].includes(kind)?['票款异常笔数',kind==='平台订单'?'平台期末余额':'应缴日','账期核对','列示金额','按本期计算','列示减计算','平台减系统期末','处理方式','依据','说明','复核意见']:[])],...filtered().map(s=>{const t=displayTotals(s);return[s.id,kindName(s.kind),s.period,s.partner,s.account,s.currency,t.external,t.system,t.delta,s.state,t.unresolved,R.purchase(s)?t.missing:'',
    ...(R.purchase(s)?[R.incomplete(s)?null:t.exceptions,s.kind==='平台订单'?(s.external.length?s.statementEnding:null):calendarFor(s)?.due,periodStatus(t.period),t.period.listed,t.period.calculated,t.period.delta,t.period.systemDelta,t.period.record?.result,t.period.record?.ref,t.period.record?.reason,s.periodReviews?.[0]?.opinion]:[])];})]);break;
case 'export-detail':{const s=sheet(),c=R.periodCheck(s);
 const header=c?['整期核对','整期列示额','整期计算额','列示减计算','列示减系统期末','整期处理','整期核对依据','整期说明','本期复核意见']:[];
 const amounts=c?[periodStatus(c),c.listed,c.calculated,c.delta,c.systemDelta,c.record?.result,c.record?.ref,c.record?.reason,s.periodReviews?.[0]?.opinion]:[];
 download('航服对账-'+s.id+'.csv',[['对账单',internal?'结算单':'交易号','业务','币种',internal?'履约已接':'对方金额',internal?'航服已推':'系统金额','差额','核对结果','处理结果','依据','责任人','原交易','航司订单号','版本','分配','系统交易号','业务订单','结算情况','核实内容',...header],...lineRows(s).map((r,i)=>[s.id,(r.external||r.systems[0]).ref,(r.external||r.systems[0]).kind,s.currency,r.externalAmount,r.systemAmount,r.delta,issueName(s,r.issue),r.resolution?.result||'',r.resolution?.ref||'',r.resolution?.owner||'',(r.external||r.systems[0]).original,(r.external||r.systems[0]).airlineOrder,(r.external||r.systems[0]).version,r.systems.map(x=>x.allocation).join(' / '),r.systems.map(x=>x.ref).join(' / '),r.systems.map(x=>x.orderId).join(' / '),settlementText(s,r)||r.resolution?.settlement||r.systems[0]?.settlement||'',r.resolution?.reason||'',...(i?header.map(()=>''):amounts)])]);break;}
}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-ar]');if(!b)return;e.preventDefault();e.stopPropagation();try{act(b.dataset.ar,b.dataset.id||'');}catch(e){error(e.message);}});
layer.addEventListener('input',e=>{
 dirty=true;
 if(['statementOpening','statementEnding','dueAmount'].includes(e.target.name)){
   if(context?.period)updatePeriodForm();
   if(context?.batch)batchSummary();
 }
 if(context?.batch&&e.target.name==='csv'){
   context.batch.custom=true;context.batch.trades=null;context.batch.refillId='';context.warnings=[];importName='手工核录';
   $('#ar-file-note').textContent='已编辑明细，请重新预览';
   $('#ar-footer [data-ar=apply-import]').disabled=true;
   for(const k of ['statementOpening','statementEnding','dueAmount'])if($('[name='+k+']'))$('[name='+k+']').value='';
 }
});layer.addEventListener('change',e=>{
 dirty=true;
 if(e.target.id==='ar-file')fileChanged(e.target);
 if(context?.batch&&e.target.name==='coverage')batchSummary();
 if(e.target.name==='refillId')selectRefill(e.target.value);
 if(e.target.name==='result')toggleReason();
 if(internal&&e.target.name==='relation'&&context?.scope){
   const buyer=$('[name=buyerLegal]');
   buyer.value=e.target.value==='同法人'?val('sellerLegal'):context.scope.partner;
 }
   if(context?.purchase&&!e.target.closest('#ar-preview')&&['calendar','partner','account','from','to'].includes(e.target.name))showScope(e.target.name);
});
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&['ar-search','ar-line-search'].includes(e.target.id)){e.preventDefault();act(e.target.id==='ar-search'?'search':'find-line');}
});
document.addEventListener('change',e=>{if(e.target.id==='ar-line-filter'){lineFilters[current]=e.target.value;render();}});
document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!dirty||!a)return;e.preventDefault();e.stopImmediatePropagation();confirm('当前内容未保存，确认离开吗？',()=>{dirty=false;location.href=a.href;});},true);window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
document.addEventListener('keydown',e=>{const d=$('#ar-confirm').classList.contains('show')?$('#ar-confirm'):$('#ar-drawer').classList.contains('show')?$('#ar-drawer'):null;if(!d)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(d.id==='ar-confirm')d.classList.remove('show');else close();}if(e.key==='Tab'){const a=[...d.querySelectorAll('button,input,select,textarea,a[href]')].filter(x=>!x.disabled&&x.offsetParent!==null);if(e.shiftKey&&document.activeElement===a[0]){e.preventDefault();a.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===a.at(-1)){e.preventDefault();a[0]?.focus();}}},true);
if(kind==='供应商账单'&&!isApproval)current='';
else if(current&&db.sheets.some(x=>x.id===current))kind=sheet().kind;
else if(current)current='';
if(kind==='航司平台')kind='平台订单';
if(!R.kinds.includes(kind)&&(kind!=='供应商账单'||isApproval))kind='BSP账单';
// 旧演示账单未经过导入。仅对尚未人工处理的原始样本做一次与新导入相同的匹配。
if(!isApproval&&!internal&&procurementKinds.includes(kind)){
 for(const s of db.sheets.filter(x=>archived(x)&&R.purchase(x)&&x.state==='待核对'&&!x.initialMatch)){
   if(!Object.keys(s.matches).length&&!Object.keys(s.resolutions).length&&!s.history.some(h=>h.text.includes('撤销对应')))R.suggest(s,role);
   s.initialMatch=true;
 }
}
filters[kind]=Object.fromEntries(['keyword','currency','state'].map(k=>[k,q.get(k)||'']));
lineFilters[current]=q.get('result')||'';lineSearch[current]=q.get('find')||'';
R.save(db);
render();
if(current&&q.get('line')){
 const row=R.rows(sheet()).find(r=>r.id===q.get('line'));
 if(row)q.get('revise')==='1'&&R.purchase(sheet())&&can(sheet())?purchaseLine(sheet(),row,true):showLine(row.id);
}
if(kind==='BSP账单'&&q.get('calendar')==='1'&&(role==='superadmin'||role==='finance'))calendar();
})();
