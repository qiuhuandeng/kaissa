(function () {
  'use strict';
  const params=new URLSearchParams(location.search), legacyNo=params.get('contractNo')||'',kind=params.get('kind')||(legacyNo.startsWith('CRU')?'cruise':legacyNo.startsWith('TRN')?'train':'air');
  if(['cruise','train'].includes(kind))return;
  const M=window.AirInventory,Q=window.AirSeatRequests,C=window.AirSeatClaim,X=window.AirInventoryExcel;
  document.title='机位管理 - 凯撒旅游';
  const old=document.getElementById('traffic-procurement-legacy'),root=document.createElement('div');root.id='air-inventory';old.replaceWith(root);
  const charter=window.AirCharter;
  let orders=[];try{orders=JSON.parse(sessionStorage.getItem('caesar-air1-orders-v1'))?.orders||[];}catch(_){}
  const records=charter?M.withProjects(M.load(),charter.loadForEntry(),orders):M.load(),groups=records.flatMap(r=>r.groups||[]),selected=new Set();let tab='全部',role='超级管理员',page=1,drawerState=null,dirty=false,focusBefore=null,confirmAction=null;
  const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const $=s=>root.querySelector(s),$$=s=>Array.from(root.querySelectorAll(s));
  const money=n=>Number(n||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const option=(val,label,current)=>`<option value="${h(val)}" ${String(current)===String(val)?'selected':''}>${h(label)}</option>`;
  const options=(arr,current,blank='请选择')=>(blank===null?'':option('',blank,current))+arr.map(x=>typeof x==='string'?option(x,x,current):option(x.id,x.name,current)).join('');
  const btn=(text,action,id='',cls='btn btn-secondary',extra='')=>`<button type="button" class="${cls}" data-air="${action}" data-id="${h(id)}" ${extra}>${h(text)}</button>`;
  const link=(text,action,id='',extra='')=>btn(text,action,id,'air-link',extra);
  const can=()=>true;
  function checkRole(){}
  const find=id=>records.find(r=>r.id===id);
  function toast(text){const el=$('#air-toast');el.textContent=text;el.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.hidden=true,4500);}
  function error(e){const el=$('#air-error');if(el){el.textContent=e.message||e;el.hidden=false;el.scrollIntoView({block:'nearest'});}else toast(e.message||e);}
  const field=(label,key,value,type='text',extra='')=>`<label class="air-field"><span>${h(label)}</span><input name="${key}" data-field="${key}" type="${type}" value="${h(value)}" ${extra}></label>`;
  const select=(label,key,opts)=>`<label class="air-field"><span>${h(label)}</span><select name="${key}" data-field="${key}">${opts}</select></label>`;
  const section=(title,body,actions='')=>`<section class="air-section"><h3>${h(title)}${actions}</h3>${body}</section>`;
  const kv=(label,value)=>`<div><dt>${h(label)}</dt><dd>${h(value||'—')}</dd></div>`;
  const flight=id=>M.flights.find(f=>f.id===id);
  function flightSegments(r){
    const segments=Array.isArray(r.flightSegments)?M.clone(r.flightSegments):['out',...(r.back?['back']:[])].map(direction=>({direction,flight:r[direction]||''}));
    const seen=new Set();return segments.map(segment=>{
      if(!seen.has(segment.direction)&&r[segment.direction]!=null&&r[segment.direction]!==segment.flight)segment={direction:segment.direction,flight:r[segment.direction]};
      seen.add(segment.direction);const f=flight(segment.flight);return {...segment,from:segment.from??f?.from??'',to:segment.to??f?.to??''};
    });
  }
  const markupType=r=>r.markupType??'固定金额';
  const markupLabel=r=>markupType(r)==='比例'?'加价比例（%）':markupType(r)==='固定金额'?'加价金额（'+r.currency+'/席）':'加价值';
  const markupDisplay=r=>r.markup===''||r.markup==null?'待补':markupType(r)==='比例'?Number(r.markup)+'%':money(r.markup)+' '+r.currency+'/席';
  function markupFields(r,rowIndex){const row=rowIndex!=null,attrs=key=>row?`data-row="${rowIndex}" data-rowkey="${key}"`:`name="${key}" data-field="${key}"`;
    return `<div class="air-markup-fields${row?'':' air-markup-with-currency'}">${row?'':select('币种','currency',options(['CNY','USD','EUR'],r.currency,null))+field('采购单价（'+r.currency+'/席）','price',r.price,'number','id="air-generate-price" min="0" step="0.01"')}<label class="air-field"><span>加价方式</span><select ${attrs('markupType')}>${options(['固定金额','比例'],markupType(r),markupType(r)===''?'按航期分别填写':null)}</select></label><label class="air-field"><span>${h(markupLabel(r))}</span><input ${attrs('markup')} type="number" min="0" step="0.01" value="${h(r.markup)}" placeholder="${markupType(r)==='比例'?'请输入加价比例':'请输入加价金额'}"></label></div>`;
  }
  function identity(r){return `<div class="air-identity"><strong>${h(r.out||'未选航班')}${r.back?' / '+h(r.back):''} · ${h(flight(r.out)?.name||'航线待补')}</strong><span>${h(r.id)} · ${h(r.supplier||'供应商待选')} · ${h(r.cabin||'舱位待补')}</span></div>`;}
  root.innerHTML=window.AirList.html(`<section class="list-page-panel"><div class="list-page-head"><h1 class="page-title">机位管理</h1></div></section>
    <section class="air-surface"><div class="air-filter"><input id="air-keyword" type="search" aria-label="航班、采购编号、供应商、团号或需求部门" placeholder="航班 / 采购编号 / 供应商 / 团号 / 需求部门"><select id="air-type" aria-label="采购类型">${options(['系列位','单团位','包机位'],'','全部类型')}</select><label>出发日期 <input id="air-start" type="date" aria-label="出发开始日期"></label><span>至</span><input id="air-end" type="date" aria-label="出发结束日期"><select id="air-risk" aria-label="截止或异常筛选">${options(['7日内付款到期','付款已逾期','7日内退位截止','待退位确认','损耗待确认'],'','全部提醒')}</select>${btn('查询','search')}${btn('重置','reset')}<div class="air-filter-actions">${Q.load().length?btn('历史申请','history'):''}${btn('Excel导入','import')}${btn('新增采购','create','','btn btn-primary')}</div></div>
    <div class="air-toolbar"><div id="air-tabs" class="air-tabs" role="tablist"></div><div class="air-selection"><span id="air-selected">未选择</span>${btn('按机位建团','groups')}</div></div>
    <div class="air-table-scroll" id="air-list-scroll"><table class="air-table air-list"><colgroup><col class="air-check-col"><col class="air-flight-col"><col class="air-date-col"><col class="air-type-col"><col class="air-quantity-col"><col class="air-allocated-col"><col class="air-deadline-col"><col class="air-status-col"><col class="air-action-col"></colgroup><thead><tr><th><input type="checkbox" id="air-select-all" aria-label="选择当前页"></th><th>航线 / 航班</th><th>出行日期</th><th>采购类型</th><th>可用 / 有效机位</th><th>已分配 / 订单占用</th><th>最近截止日</th><th id="air-status-heading">采购状态</th><th class="air-actions">操作</th></tr></thead><tbody id="air-rows"></tbody></table></div>
    <div class="air-pagination"><span id="air-total"></span><div>${btn('上一页','prev')}<span id="air-page"></span>${btn('下一页','next')}</div></div></section>
    <p class="air-session-note">演示资料 · 本次会话内保留办理记录</p>
    <div id="air-overlay" class="air-overlay modal-overlay drawer-overlay" data-static="true" hidden><section class="air-drawer modal drawer-modal" role="dialog" aria-modal="true" aria-labelledby="air-drawer-title"><header><div><h2 id="air-drawer-title"></h2><span id="air-drawer-meta"></span></div>${btn('×','close','','air-close','aria-label="关闭抽屉"')}</header><div id="air-drawer-body" class="air-drawer-body"></div><footer id="air-drawer-footer"></footer></section></div>
    <div id="air-confirm-overlay" class="air-confirm-overlay modal-overlay" data-static="true" hidden><section class="air-confirm modal modal-sm modal-confirm" role="alertdialog" aria-modal="true" aria-labelledby="air-confirm-title"><h2 id="air-confirm-title"></h2><p id="air-confirm-text"></p><div>${btn('取消','confirm-cancel')}${btn('确认','confirm-yes','','btn btn-primary')}</div></section></div>
    <div id="air-toast" role="status" hidden></div>`);
  function filtered(){const keyword=$('#air-keyword').value.trim().toLowerCase(),type=$('#air-type').value,start=$('#air-start').value,end=$('#air-end').value,risk=$('#air-risk').value;
    const today=new Date().toLocaleDateString('en-CA'),until=M.addDays(today,7);
    return records.filter(r=>(tab==='全部'||r.status===tab)&&(!keyword||[r.id,r.out,r.back,...flightSegments(r).map(s=>s.flight),r.supplier,r.charter,r.charterProject,r.agreement,r.groupNo,r.requestId,r.evidence,r.requestDepartment,r.requestOwner,r.internalBasis,r.preDept,...r.allocations.map(a=>a.name)].join(' ').toLowerCase().includes(keyword))&&(!type||type===r.type)&&(!start||r.date>=start)&&(!end||r.date<=end)&&(!risk||(risk==='待退位确认'?M.stats(r).pendingReturn>0:risk==='损耗待确认'?r.returns.some(x=>x.status==='已确认'&&x.loss===null):risk==='付款已逾期'?r.status==='执行中'&&r.payments.some(p=>!p.paid&&p.date<today):risk==='7日内退位截止'?r.cutoff>=today&&r.cutoff<=until:r.payments.some(p=>!p.paid&&p.date>=today&&p.date<=until))));}
  function nextDeadline(r){const dates=[{date:r.rosterDue,name:'交名单截止'},{date:r.issueDue,name:'出票截止'},{date:r.cutoff,name:'退位截止'},...(r.payments||[]).filter((p,i)=>r.charterLink?paymentStatus(r,i).paid<p.amount:!p.paid).map(p=>({date:p.date,name:p.name}))].filter(x=>x.date).sort((a,b)=>a.date.localeCompare(b.date));return dates[0];}
  function rowActions(r){const view=link('详情','detail',r.id);if(r.charterLink||r.projectConflict)return view;if(r.status==='草稿')return (can('purchase')?link('编辑','edit',r.id)+link('提交','submit',r.id):'')+view;
    if(r.status==='待确认')return(can('purchase')?link('核对','review',r.id)+link('撤回','withdraw',r.id):'')+view;
    if(r.status==='执行中')return(can('allocation')&&!M.ended(r)?link('分配','allocate',r.id):'')+view+(can('purchase')?`<details class="air-more"><summary>更多</summary><div>${link('变更数量','change',r.id)}${link('退位','return',r.id)}${link('关闭采购','close-record',r.id)}</div></details>`:'');return view;}
  function renderList(){M.save(records);const all=filtered();page=Math.min(page,Math.max(1,Math.ceil(all.length/10)));const visible=all.slice((page-1)*10,page*10);
    $('#air-tabs').innerHTML=['全部','草稿','待确认','执行中','已关闭','已取消'].map(t=>`<button type="button" role="tab" aria-selected="${tab===t}" class="tab-item ${tab===t?'active':''}" data-air="tab" data-id="${t}">${t}<span class="tab-count">${t==='全部'?records.length:records.filter(r=>r.status===t).length}</span></button>`).join('');
    $('#air-status-heading').textContent=tab==='全部'?'采购状态':'经办人';
    $('#air-rows').innerHTML=visible.map(r=>{const s=M.stats(r),d=nextDeadline(r),past=M.ended(r),booked=`${s.allocated} / ${s.occupied} 席`;return `<tr data-record="${h(r.id)}"><td><input type="checkbox" data-select="${h(r.id)}" aria-label="选择${h(r.id)}" ${selected.has(r.id)?'checked':''}></td><td><div class="air-cell"><strong title="${h(flight(r.out)?.name||'航线待补')}">${h(flight(r.out)?.name||'航线待补')}</strong><span>${h(r.out)}${r.back?' / '+h(r.back):''} · ${h(r.cabin)}</span><small>${h(r.id)}</small></div></td><td><div class="air-cell"><span>${h(r.date||'待填写')}</span><small>${r.back?'回 '+h(r.returnDate||'待填写'):'单程'}</small></div></td><td>${h(r.type)}</td><td><div class="air-cell"><strong class="air-number">${r.status==='执行中'||r.status==='已关闭'?`${past||r.status==='已关闭'?0:s.available} / ${s.effective} 席`:'—'}</strong><small>${past?'航期已结束':s.returned?'已退回 '+s.returned+' 席':'采购 '+s.original+' 席'}</small></div></td><td><div class="air-cell"><span class="air-number">${booked}</span><small>认领 ${s.claimed} · 出票 ${s.issued} 席</small></div></td><td><div class="air-cell"><span>${h(d?.date||'—')}</span><small>${h((d?.name||'未设付款计划')+(d&&r.status==='执行中'?' · '+M.deadlineState(d.date,false,new Date().toLocaleDateString('en-CA')):''))}${s.pendingReturn?' · 待退 '+s.pendingReturn+' 席':''}</small></div></td><td>${tab==='全部'?`<span class="air-status air-status-${r.status==='执行中'?'blue':r.status==='待确认'?'orange':'gray'}">${h(r.status)}</span>`:'周伟'}</td><td class="air-actions"><div class="air-row-actions">${rowActions(r)}</div></td></tr>`;}).join('')||'<tr><td colspan="9" class="air-empty">没有符合条件的机位采购</td></tr>';
    $('#air-total').textContent=`共 ${all.length} 条`;$('#air-page').textContent=`${page} / ${Math.max(1,Math.ceil(all.length/10))}`;$('#air-selected').textContent=selected.size?`已选 ${selected.size} 条`:'未选择';$('#air-select-all').checked=visible.length>0&&visible.every(r=>selected.has(r.id));
    $('[data-air="create"]').disabled=!can('purchase');$('[data-air="import"]').disabled=!can('purchase');
  }
  function openDrawer(title,body,footer,meta=''){$('#air-overlay .air-drawer').classList.remove('air-inventory-import-drawer');focusBefore=document.activeElement;$('#air-drawer-title').textContent=title;$('#air-drawer-meta').textContent=meta;$('#air-drawer-body').innerHTML='<div id="air-error" class="air-error" role="alert" hidden></div>'+body;$('#air-drawer-footer').innerHTML=footer;$('#air-overlay').hidden=false;$('#air-overlay').classList.add('show');$('#air-overlay').setAttribute('aria-hidden','false');document.body.classList.add('air-layer-open');$('#air-drawer-body').scrollTop=0;requestAnimationFrame(()=>$('[data-air="close"]').focus());dirty=false;}
  function closeDrawer(force=false){if(dirty&&!force){ask('放弃未保存的修改？','本次尚未提交的内容将不保留。',()=>closeDrawer(true));return;}if(drawerState?.returnToDetail){const r=find(drawerState.id);dirty=false;detail(r,'机位分配');return;}$('#air-overlay').hidden=true;$('#air-overlay').classList.remove('show');$('#air-overlay').setAttribute('aria-hidden','true');drawerState=null;dirty=false;document.body.classList.remove('air-layer-open');if(focusBefore?.isConnected)focusBefore.focus();}
  function ask(title,text,fn){$('#air-confirm-title').textContent=title;$('#air-confirm-text').textContent=text;confirmAction=fn;$('#air-confirm-overlay').hidden=false;$('#air-confirm-overlay').classList.add('show');$('#air-confirm-overlay').setAttribute('aria-hidden','false');$('[data-air="confirm-cancel"]').focus();}
  function procurementDetails(r){
    const agreement=M.agreements.find(item=>item.id===r.agreement);
    const agreementName=agreement?agreement.name+'（'+agreement.id+'）':r.agreement;
    const isCharter=r.type==='包机位';
    const conditions=section('采购条件',`<dl class="air-kv air-kv-three">${kv('采购类型',r.type)}${kv('采购公司',r.company)}${kv('供应商',r.supplier)}${kv('采购协议',agreementName)}${kv('舱位',r.cabin)}${isCharter?kv('包机项目',r.charterProject||'未关联'):kv('退位截止日',r.cutoff)}${isCharter?kv('币种',r.currency):''}${kv('供应确认依据',r.evidence)}${r.groupNo?kv('来源团号',r.groupNo):''}${r.requestDepartment?kv('需求部门',r.requestDepartment):''}${r.requestOwner?kv('确认人',r.requestOwner):''}${r.internalBasis?kv('内部确认依据',r.internalBasis):''}${r.type==='包机位'||r.charter?kv('包机航次',r.charter||'待填写'):''}${kv('采购状态',r.status)}</dl>`);
    const segments=flightSegments(r);
    const flights=section('航班信息',segments.map((segment,i)=>{
      const airportName=code=>airports.find(a=>a.id===code)?.name||code;
      return `<dl class="air-kv air-flight-detail">${kv('第'+(i+1)+'段',segment.direction==='out'?'去程':'回程')}${kv('航班',segment.flight||'待填写')}${kv('出发地',airportName(segment.from))}${kv('目的地',airportName(segment.to))}</dl>`;
    }).join(''));
    const dates=section(isCharter?'航期与数量':'航期与价格',`<dl class="air-kv air-kv-three">${isCharter?'':kv('币种',r.currency)+kv('加价方式',markupType(r))+kv(markupLabel(r),markupDisplay(r))}${kv('出发日期',r.date)}${kv('回程日期',r.back?(r.returnDate||'待填写'):'单程')}${kv('采购数量',r.qty+' 席')}${isCharter?kv('计价方式',r.charterPricing||'按席单价')+kv('本航次采购总额',money(M.purchaseAmount(r))+' '+r.currency):''}${kv(isCharter&&r.charterPricing==='按航次总额'?'折合每席':'采购单价',r.price===''||r.price==null?'待填写':money(r.price)+' '+r.currency+'/席')}</dl>`);
    const hasPre=r.preDept||r.preProduct||r.preOwner||r.preQty;
    const pre=section('前置分配',hasPre?`<dl class="air-kv air-kv-three">${kv('分配部门',r.preDept||'暂不分配')}${kv('负责产品',M.products.find(p=>p.id===r.preProduct)?.name||r.preProduct||'暂不指定')}${kv('负责计调',r.preOwner||'暂不指定')}${kv('每期分配数量',r.preQty?r.preQty+' 席':'未填写')}</dl>`:'<p class="air-muted">未设置</p>');
    const terms=isCharter?section('退位约定',`<dl class="air-kv air-kv-three">${kv('是否允许退位',r.returnPolicy||'按原协议')}${r.returnPolicy!=='不可退位'?kv('退位截止日',r.cutoff):''}${kv('退位／取消条件',r.returnTerms||'按原协议')}</dl>`):section('履约与退位约定',`<dl class="air-kv air-kv-three">${kv('交名单截止',r.rosterDue)}${kv('出票截止',r.issueDue)}${kv('票损约定',r.returnTerms||'按原协议')}</dl>`);
    const source=r.requestId?section('历史申请',`${link(r.requestId,'history',r.requestId)} ${h(r.replyId||'')} · ${h(r.requestDepartment)} · 原保留 ${r.confirmedSeats??r.qty} 席 ${h(r.groupNo||'')}`):'';
    return source+conditions+flights+dates+terms+pre;
  }
  function paymentStatus(r,i){const F=window.AirFunds,f=F?.load();
    if(r.charterLink)return charter.paymentInfo(r.charterLink.p,r.payments[i],f,F);
    const s=f?.sources.find(s=>s.id==='INVENTORY:'+r.id+':'+i);return s?{...F.sourceBalance(f,s),slips:F.paymentSlips(f,s).map(e=>e.ref).join('、'),requestLinks:f.requests.filter(x=>x.source===s.id).map(x=>'<a class="air-link" href="../finance/air-funds.html?tab=付款办理&amp;request='+encodeURIComponent(x.id)+'">'+h(x.id)+'</a> · '+h(x.state)).join('、')}:{paid:r.payments[i].paid||0,requests:''};}
  const filterFields=['keyword','type','start','end','risk'];
  window.addEventListener('caesar-air-save-view',({detail:url})=>{
    for(const name of filterFields){
      const value=$('#air-'+name).value;
      if(value)url.searchParams.set('filter-'+name,value);else url.searchParams.delete('filter-'+name);
    }
    url.searchParams.set('filter-tab',tab);
    url.searchParams.set('filter-page',page);
    if(drawerState?.mode==='detail'&&$('#air-overlay').classList.contains('show')){
      url.searchParams.set('contractNo',drawerState.id);
      url.searchParams.set('view',({'机位分配':'allocation','变更记录':'changes','付款安排':'payments'})[drawerState.which]||'');
    }else for(const k of ['contractNo','view'])url.searchParams.delete(k);
  });
  function detail(r,which='采购资料',review=false){M.save(records);drawerState={mode:'detail',id:r.id,which};const s=M.stats(r);
    let content='';
    if(which==='采购资料')content=procurementDetails(r);
    const contract=r.charterLink;
    if(which==='机位分配'&&contract){
      const {p,f}=contract;
      const rows=p.allocations.filter(a=>a.flight===f.id).map(a=>`<tr><td>${h(a.customer)} · ${h(a.channel)}</td><td>${h(a.group||'—')}</td><td>${a.qty} 席</td><td>${charter.allocatedSold(p,a)} 席</td><td>${h(a.validUntil)}</td></tr>`);
      content=section('航次机位',`<dl class="air-kv air-kv-three">${kv('原合同',f.qty+' 席')}${kv('已退航司',s.returned+' 席')}${kv('有效机位',f.state==='已取消'?'航次已取消':s.effective+' 席')}${kv('公共余位',s.available+' 席')}${kv('已分配',s.allocated+' 席')}${kv('有效成交',s.occupied+' 席')}</dl>`)+
       section('分销份额',`<div class="air-table-scroll"><table class="air-table air-detail-table"><thead><tr><th>分销方 / 渠道</th><th>团号</th><th>分配</th><th>成交</th><th>可售截止</th></tr></thead><tbody>${rows.join('')||'<tr><td colspan="5">暂无分配</td></tr>'}</tbody></table></div>`);
    }else if(which==='机位分配'&&r.projectConflict)content='';else if(which==='机位分配')content=section('数量核对',`<div class="air-counts">${[['采购',s.original],['已退回',s.returned],['有效机位',s.effective],[M.ended(r)?'未分配余量':'公共余位',s.available],['已分配',s.allocated],['其中已认领',s.claimed],['订单占用',s.occupied],['其中已出票',s.issued]].map(([n,q])=>`<div><span>${n}</span><strong>${q}<small> 席</small></strong></div>`).join('')}</div><p class="air-muted">${M.ended(r)?'历史未分配':'公共余位'} ${s.available} ＋ 待退 ${s.pendingReturn} ＋ 已分配未订 ${s.unbooked} ＋ 订单占用 ${s.occupied} ＝ 有效机位 ${s.effective}。${s.pendingReturn?'待退位确认 '+s.pendingReturn+' 席，确认前不可分配。':''}</p>${M.ended(r)?'<p class="air-warning">航期已结束，余量不可再次分配。未占用 '+(s.effective-s.occupied)+' 席，按原协议核对退位和损失。</p>':r.cutoff&&r.cutoff<=M.addDays(new Date().toLocaleDateString('en-CA'),7)&&s.effective>s.occupied?'<p class="air-warning">退位截止 '+h(r.cutoff)+'，尚有 '+(s.effective-s.occupied)+' 席未订；请核对余位安排及协议退位条件。</p>':''}`)+allocationTable(r,r.status==='执行中')+claimDetails(r);
    if(which==='付款安排')content=section('付款计划',`${r.paymentReview?'<p class="air-warning">采购已变更，付款计划待财务复核；已申请与实付记录保留。</p>':''}<div class="air-table-scroll"><table class="air-table air-detail-table"><thead><tr><th>节点 / 截止日</th><th>计划金额</th><th>申请记录</th><th>实付金额</th></tr></thead><tbody>${r.payments.map((p,i)=>{const v=paymentStatus(r,i);return `<tr><td><div class="air-cell"><strong>${h(p.name)}</strong><span>${h(p.date)}</span><small>${h(M.deadlineState(p.date,v.paid>=p.amount,new Date().toLocaleDateString('en-CA')))}</small></div></td><td>${money(p.amount)} ${h(r.currency)}</td><td>${v.conflict||r.projectConflict?'待核对 · ':''}${v.requestLinks||h(v.requests||p.ref||p.request||'未申请')}${v.slips?'<br>'+h(v.slips):''}</td><td>${money(v.paid)} ${h(r.currency)}</td></tr>`}).join('')||'<tr><td colspan="4" class="air-empty">尚未设置付款计划</td></tr>'}</tbody></table></div><p class="air-muted">付款申请由财务审核、执行，实付以付款记录为准。</p>`);
    if(which==='变更记录')content=section('采购变更与供应商退位',recordChanges(r))+section('释放来源',`<div class="air-table-scroll"><table class="air-table air-detail-table"><thead><tr><th>释放记录</th><th>原团号／来源</th><th>数量</th><th>原因</th></tr></thead><tbody>${(r.releases||[]).map(x=>`<tr><td>${h(x.id)}</td><td>${h(x.group||x.name||'公共库存')}</td><td>${x.qty} 席</td><td>${h(x.reason)}</td></tr>`).join('')||'<tr><td colspan="4">暂无释放</td></tr>'}</tbody></table></div>`)+section('操作记录',`<ol class="air-history">${r.logs.map(l=>`<li><strong>${h(l.action)}</strong><span>${h(l.detail)}</span><small>${h(l.time)} · ${h(l.by)}</small></li>`).join('')}</ol>`);
    if(r.projectConflict)content=`<p class="air-warning">${h(r.projectConflict)}</p>`+content;
    if(window.caesarAirCharterEnabled&&contract)content=`<p><a class="air-link" href="air-charter-detail.html?id=${encodeURIComponent(contract.p.id)}&view=${which==='机位分配'?'sales':'flights'}">${h(contract.p.name)} · 查看项目</a></p>`+content;
    openDrawer(review?'核对采购':'机位详情',identity(r)+`<div class="air-tabs air-detail-tabs">${['采购资料','机位分配','付款安排','变更记录'].map(t=>btn(t,'detail-tab',t,which===t?'active':'')).join('')}</div>`+content,(!contract&&r.status==='草稿'&&can('purchase')?btn('取消采购','cancel-record',r.id):'')+(r.status==='待确认'&&can('purchase')?btn('退回草稿','withdraw',r.id)+btn('确认入库','confirm-stock',r.id,'btn btn-primary'):'')+btn('关闭','close'));
  }
  function claimDetails(r){
    const groups=Q.groupOptions(r);
    const items=groups.flatMap(g=>{
      const matches=r.allocations.filter(a=>a.qty&&Q.compatible(r,a,g,true));
      if(!matches.length&&!r.groups?.some(x=>x.no===g.no)&&g.no!==r.groupNo)return [];
      return (matches.length?matches:[null]).map(a=>{
        const used=a&&C.claimed(r,a,g),c=used?.claim;
        const proxy=r.status==='执行中'&&!M.ended(r)&&a&&!used&&C.limit(records,r,a,g)?link('代认领','proxy',a.id,`data-group="${h(g.no)}"`):'';
        return `<tr><td><a class="air-link" href="${h(Q.scheduleLink(g)+'&fromAir=1')}">${h(g.no)}</a><br>${h(g.plan)}</td>
          <td>${h(g.department)} · ${a?M.free(r,a.id)+' 席可用':'待分配'}</td><td>${g.capacity} / ${used?.qty||0} 席</td>
          <td>${c?h((c.proxy?'票务周伟代办':g.owner+'认领')+' · '+c.time):'尚未认领'}
          ${c?.proxy?'<br>'+h('授权人 '+c.authorizer+' · '+c.reason+' · '+c.attachment):''}</td>
          <td>${proxy||'—'}</td></tr>`;
      });
    });
    const history=r.allocations.filter(a=>a.claim&&a.qty!==a.claim.qty).map(a=>{
      const c=a.claim;return `<p class="air-muted">${h(a.name+' · '+c.time+' · 原认领 '+c.qty+' 席，现有 '+a.qty+' 席'+(c.proxy?' · 票务周伟代办 · '+c.authorizer+' · '+c.reason+' · '+c.attachment:''))}</p>`;
    }).join('');
    if(!items.length)return history;
    return section('团期与认领',`<div class="air-table-scroll"><table class="air-table air-detail-table"><thead><tr><th>团号 / 方案</th><th>部门额度</th><th>名额 / 已认领</th><th>办理记录</th><th>操作</th></tr></thead><tbody>${items.join('')}</tbody></table></div>${history}`);
  }
  function allocationTable(r,editable){return section('分配明细',`<div class="air-table-scroll"><table class="air-table air-detail-table"><thead><tr><th>部门 / 团期 / 分销客户</th><th>来源额度</th><th>分配 / 可释放</th><th>订单占用 / 出票</th><th>产品 / 计调</th>${editable?'<th>操作</th>':''}</tr></thead><tbody>${r.allocations.filter(a=>a.qty).map(a=>`<tr><td><div class="air-cell"><strong>${h(a.name)}</strong><small>${h(a.kind)}</small></div></td><td>${h(r.allocations.find(p=>p.id===a.parent)?.name||'公共余位')}</td><td>${a.qty} / ${M.free(r,a.id)} 席</td><td>${a.occupied} / ${a.issued} 席</td><td><div class="air-cell"><span>${h(M.products.find(p=>p.id===a.product)?.name||'—')}</span><small>${h(a.owner||'待分配')}</small></div></td>${editable?`<td>${M.free(r,a.id)>0?link('释放','release',a.id):'—'}</td>`:''}</tr>`).join('')||`<tr><td colspan="6" class="air-empty">尚未分配，可先分到部门，无需团号</td></tr>`}</tbody></table></div>`);}
  function recordChanges(r){return `<div class="air-table-scroll"><table class="air-table air-detail-table"><thead><tr><th>单号 / 类型</th><th>数量</th><th>原因 / 确认依据</th><th>状态</th><th>损耗金额</th><th>操作</th></tr></thead><tbody>${[...r.returns.map(x=>({...x,kind:'退位'})),...r.changes.map(x=>({...x,kind:'采购变更'}))].map(x=>`<tr><td><div class="air-cell"><strong>${h(x.id)}</strong><small>${x.kind}</small></div></td><td>${x.kind==='退位'?x.qty:x.before+' → '+x.after} 席</td><td><div class="air-cell"><span>${h(x.reason)}</span><small>${h(x.evidence||'确认依据待补')}</small>${x.kind==='退位'?`<small>原团：${h(x.group||'公共库存，责任归属待确认')}</small>`:''}</div></td><td>${h(x.status)}</td><td>${x.kind==='退位'&&!['已拒绝','已撤回'].includes(x.status)?(x.loss==null?'待确认':money(x.loss)+' '+r.currency):'—'}</td><td>${can('purchase')&&x.status==='待确认'?link('核对','review-change',x.id,`data-kind="${x.kind}"`):x.kind==='退位'&&x.status==='已确认'&&x.loss===null?link('核对损失','confirm-loss',x.id):'—'}</td></tr>`).join('')||'<tr><td colspan="6" class="air-empty">暂无变更记录</td></tr>'}</tbody></table></div>`;}
  function newBase(){return{company:M.company,type:'系列位',supplier:'中国国际航空',agreement:'CA-JP-2026-01',out:'CA927',back:'CA928',date:'2027-02-05',returnDate:'2027-02-11',qty:30,price:3200,markupType:'固定金额',markup:0,cabin:'经济舱G',currency:'CNY',cutoff:'2026-12-20',evidence:'国航机位采购确认资料（演示）',charter:'',payments:[],preDept:'',preQty:'',preProduct:'',preOwner:''};}
  const charterForm=()=>drawerState?.mode==='editor'&&drawerState.data.type==='包机位'&&!drawerState.importMode;
  function charterDefaults(){return {...newBase(),type:'包机位',supplier:'海南航空',agreement:'HU-CH-2026-01',out:'HU7995',back:'HU7996',date:'2026-12-19',returnDate:'2026-12-24',qty:160,price:4000,charterProject:'马累12月19日包机',charter:'12月19日往返航次',charterPricing:'按航次总额',charterTotal:640000,returnPolicy:'不可退位',returnTerms:'已确认包机款按协议承担；航司同意调整时另行确认。',cutoff:'',evidence:'海航包机确认书 HU-MLE-1219',payments:[{name:'首款',date:'2026-10-25',amount:128000},{name:'尾款',date:'2026-12-10',amount:512000}]};}
  function charterData(raw){const defaults=charterDefaults(),d={...defaults,...M.clone(raw)};
    ['charterProject','charter','charterPricing','returnPolicy','returnTerms','date','currency','supplier','agreement','evidence','cabin'].forEach(k=>{if(d[k]===''||d[k]==null)d[k]=defaults[k];});
    d.qty=Number(d.qty)>0?Number(d.qty):defaults.qty;d.price=Number(d.price)>0?Number(d.price):defaults.price;
    d.charterTotal=Number(d.charterTotal)>0?Number(d.charterTotal):d.qty*d.price;
    if(d.charterPricing==='按航次总额')d.price=d.charterTotal/d.qty;else d.charterTotal=d.qty*d.price;
    if(!d.back)d.returnDate='';else if(!d.returnDate)d.returnDate=defaults.returnDate;
    if(d.returnPolicy==='不可退位')d.cutoff='';
    return d;
  }
  function switchPurchaseType(type){if(drawerState.offsets)switchDates(false);const ds=drawerState,was=ds.editorType||ds.data.type,isCharter=type==='包机位';
    if((was==='包机位')===isCharter||ds.importMode){ds.data.type=type;ds.editorType=type;ds.rows.forEach(r=>{delete r.type;});renderEditor();dirty=true;return;}
    ds.typeDrafts=ds.typeDrafts||{};ds.typeDrafts[was==='包机位'?'charter':'regular']=M.clone({data:ds.data,rows:ds.rows,flightRows:ds.flightRows,filename:ds.filename});
    const saved=ds.typeDrafts[isCharter?'charter':'regular'];
    if(saved)Object.assign(ds,M.clone(saved));else{ds.data=isCharter?charterDefaults():newBase();ds.rows=[{selected:true}];ds.flightRows=null;ds.filename='';}
    ds.data.type=type;ds.editorType=type;ds.expanded=-1;renderEditor();dirty=true;
  }
  function charterFields(d){const total=d.charterPricing==='按航次总额';return section('航期与数量',`<div class="air-form-grid">${field('出发日期','date',d.date,'date')}${d.back?field('回程日期','returnDate',d.returnDate,'date'):''}${field('采购座位数','qty',d.qty,'number')}${select('计价方式','charterPricing',options(['按航次总额','按席单价'],d.charterPricing,null))}${total?field('本航次采购总额（'+d.currency+'）','charterTotal',d.charterTotal,'number','step="0.01"'):field('采购单价（'+d.currency+'/席）','price',d.price,'number','step="0.01"')}<div class="air-field"><span>${total?'折合每席（'+d.currency+'）':'本航次采购总额（'+d.currency+'）'}</span><input id="air-charter-amount" readonly value="${money(total?Number(d.charterTotal)/Number(d.qty||1):Number(d.qty)*Number(d.price))}"></div></div>`);}
  function linkedPurchase(source){
    const group=source.requestedGroup;
    const agreement=M.agreements.find(a=>a.flights.includes(source.out)&&a.flights.includes(source.back)&&a.types.includes(group?'单团位':'系列位'));
    if(!agreement)return toast('没有匹配的采购协议，请从机位管理核对航班');
    const data={...newBase(),type:group?'单团位':'系列位',supplier:agreement.supplier,agreement:agreement.id,
      out:source.out,back:source.back,date:source.date,returnDate:source.returnDate,cabin:source.cabin,
      qty:source.id?Q.totals(source).remaining:source.qty,cutoff:M.addDays(source.date,-21),
      rosterDue:M.addDays(source.date,-14),issueDue:M.addDays(source.date,-7),
      requestDepartment:source.department,requestOwner:source.owner,requestProduct:source.productId,
      internalBasis:source.memo||'产品保留确认单（演示）',evidence:agreement.supplier+'确认单（演示）'};
    if(group)Object.assign(data,{groupNo:group.no,requestedGroup:group,preDept:group.department,preProduct:group.productId,preOwner:group.owner});
    if(source.id)data.requestId=source.id;
    createEditor(null,false,data);
  }
  function fromGroup(no){
    const match=records.find(r=>r.groupNo===no&&r.status!=='已取消'&&r.status!=='已关闭');
    if(match)return match.status==='草稿'?createEditor(match):detail(match,match.status==='执行中'?'机位分配':'采购资料');
    const g=JSON.parse(sessionStorage.getItem('air1-request-source')||'null');
    if(g?.no===no&&Q.product(g.productId))return linkedPurchase(Q.defaults(g.productId,g));
    const old=Q.load().find(r=>r.group===no);
    if(old)return historyView.show(old.id);
    toast('未找到本团资料，可从团期交通查看机位或直接新增采购');
  }
  function createEditor(existing,importMode=false,initial=null){if(importMode)return startInventoryImport();checkRole('purchase');let data=existing?M.clone(existing):initial||newBase();if(data.type==='包机位')data=charterData({...data,charterProject:data.charterProject||data.charter?.replace(/第.*航次/,'')||'',charterPricing:data.charterPricing||'按席单价',returnPolicy:data.returnPolicy||'按协议退位',returnTerms:data.returnTerms||'按采购协议约定执行。'});drawerState={mode:'editor',editorType:data.type,editing:existing?.id,data,rows:[{date:data.date,returnDate:data.returnDate,qty:data.qty,price:data.price,selected:true}],importMode,expanded:-1};renderEditor();}
  // 公共日期按每期出发日倒推，逐期更正只覆盖当前日期，付款金额仍沿用公共安排。
  function mergedRows(){
    if(charterForm())return [charterData(drawerState.data)];
    const {data,rows,offsets}=drawerState;
    return rows.map(r=>{
      const row={...data,...r,company:M.company};
      if(row.groupNo&&row.preDept)row.preQty=row.qty;
      if(Array.isArray(row.flightSegments))row.flightSegments=flightSegments(row);
      const due=(key,date)=>!offsets?date:offsets[key]!==''&&offsets[key]!=null?M.addDays(row.date,-Number(offsets[key])):'';
      for(const key of ['rosterDue','issueDue'])row[key]=r[key]??due(key,data[key]);
      row.payments=(row.payments||[]).map((item,i)=>({...item,date:r.payDates?.[i]??due('pay'+i,item.date)}));
      delete row.payDates;
      return row;
    });
  }
  function deadlineInput(key,label,date){
    const offsets=drawerState.offsets;
    if(!offsets)return key.startsWith('pay')?
      '<label>截止日 <input type="date" data-payment="'+key.slice(3)+'" data-paykey="date" value="'+h(date)+'"></label>':field(label,key,date,'date');
    return '<label class="air-field"><span>'+label+'（出发前天数）</span><input type="number" min="0" step="1" data-offset="'+key+'" value="'+h(offsets[key]??'')+'"></label>';
  }
  function switchDates(relative){
    const ds=drawerState,d=ds.data,start=ds.rows[0]?.date;
    const offsets={};
    function convert(key,obj,prop){
      if(relative){
        offsets[key]=M.validDate(start)&&M.validDate(obj[prop])?String(Math.max(0,Math.round((Date.parse(start)-Date.parse(obj[prop]))/86400000))):'';
      }else if(ds.offsets?.[key]!=null){
        obj[prop]=ds.offsets[key]===''?'':M.addDays(start,-Number(ds.offsets[key]));
      }
    }
    convert('rosterDue',d,'rosterDue');convert('issueDue',d,'issueDue');
    d.payments.forEach((p,i)=>convert('pay'+i,p,'date'));
    ds.offsets=relative?offsets:null;
    const top=$('#air-drawer-body').scrollTop;
    renderEditor();$('#air-drawer-body').scrollTop=top;dirty=true;
  }
  function periodDates(r,i){
    const input=(key,label,value)=>'<label class="air-field"><span>'+h(label)+'</span><input type="date" data-period="'+i+'" data-due="'+key+'" value="'+h(value||'')+'"></label>';
    return input('rosterDue','交名单截止',r.rosterDue)+input('issueDue','出票截止',r.issueDue)+
      r.payments.map((p,j)=>input('pay'+j,p.name+'截止',p.date)).join('');
  }
  function deadlineSummary(r){
    return [...r.payments.map(p=>[p.name,p.date]),['交名单',r.rosterDue],['出票',r.issueDue]].filter(([,date])=>date).map(([name,date])=>name+' '+date).join('　');
  }
  const airports=Array.from(new Map(M.flights.flatMap(f=>[[f.from,{id:f.from,name:f.name.split(' → ')[0]}],[f.to,{id:f.to,name:f.name.split(' → ')[1]}]])).values());
  function initFlightRows(){const ds=drawerState;ds.flightRows=flightSegments(ds.data);if(!Array.isArray(ds.data.flightSegments)&&!ds.data.back&&ds.rows.some(r=>r.back))ds.flightRows.push({direction:'back',flight:'',from:'',to:''});}
  function setEditorFlight(direction,value,clearDates=false){const ds=drawerState;ds.data[direction]=value;ds.rows.forEach(r=>{delete r[direction];});if(direction==='back'){
    const duration=Number($('#air-generate-duration')?.value??6);
    if(charterForm()){if(clearDates)ds.data.returnDate='';else if(value&&!ds.data.returnDate)ds.data.returnDate=M.addDays(ds.data.date,duration);return;}
    ds.rows.forEach(r=>{if(clearDates)r.returnDate='';else if(value&&!r.returnDate&&M.validDate(r.date))r.returnDate=M.addDays(r.date,duration);});
    ds.data.returnDate=ds.rows[0]?.returnDate||'';
  }}
  function syncFlightRows(){const ds=drawerState;
    ds.flightRows.sort((a,b)=>(a.direction==='out'?0:1)-(b.direction==='out'?0:1));
    ['out','back'].forEach(direction=>{const rows=ds.flightRows.filter(r=>r.direction===direction);setEditorFlight(direction,rows[0]?.flight||'',!rows.length);});
    ds.data.flightSegments=M.clone(ds.flightRows);ds.rows.forEach(r=>{delete r.flightSegments;});
  }
  function renderFlightRows(){const ds=drawerState;if(!ds.flightRows)initFlightRows();
    $('#air-flight-editor').innerHTML=ds.flightRows.map((r,i)=>{
      const direction='第'+(i+1)+'段'+(r.direction==='out'?'去程':'回程');
      const control=(label,key,opts,required=false)=>`<label class="air-field air-flight-${key}"><span>${label}${required?' <em class="air-required">*</em>':''}</span><select data-flight-row="${i}" data-flight-key="${key}" aria-label="${direction}${label}" ${required?'aria-required="true"':''}>${opts}</select></label>`;
      return `<div class="air-flight-row">${control('第'+(i+1)+'段','direction',['out','back'].map(key=>`<option value="${key}" ${r.direction===key?'selected':''}>${key==='out'?'去程':'回程'}</option>`).join(''))}${control('航班','flight',options(M.flights.map(f=>({id:f.id,name:f.id+' · '+f.name})),r.flight,'请选择航班'),true)}${control('出发地','from',options(airports,r.from),true)}${control('目的地','to',options(airports,r.to),true)}${link('删除','remove-flight',i,`aria-label="删除${direction}航班"`)}</div>`;
    }).join('')||'<p class="air-muted">暂无航段，可点击“添加航段”填写。</p>';
    if(charterForm()&&$('#air-charter-dates'))$('#air-charter-dates').innerHTML=charterFields(ds.data);
    const duration=$('#air-generate-duration');if(duration){duration.disabled=!ds.flightRows.some(r=>r.direction==='back');duration.closest('label').hidden=duration.disabled;}
  }
  function renderEditor(){if(drawerState.importFlow)return renderInventoryImport();const d=drawerState.data,ds=drawerState,isCharter=charterForm();ds.editorType=d.type;
    const linked=d.groupNo||d.requestId;
    const demand=d.groupNo?field('需求部门','requestDepartment',d.requestDepartment,'text','readonly'):
      select('需求部门','requestDepartment',options(Q.departments,d.requestDepartment,'按需选择'));
    const typeField=linked?field('采购类型','type',d.type,'text','readonly'):select('采购类型','type',options(window.caesarAirCharterEnabled||isCharter?['系列位','单团位','包机位']:['系列位','单团位'],d.type,'按航期分别填写'));
    const common=section('采购条件',`<div class="air-form-grid">${typeField}${field('采购公司','company',M.company,'text','readonly')}${select('供应商','supplier',options([...new Set(M.agreements.filter(a=>!isCharter||a.types.includes('包机位')).map(a=>a.supplier))],d.supplier))}${select(isCharter?'包机／切位协议':'采购协议','agreement',options(M.agreements.filter(a=>!isCharter||a.types.includes('包机位')).map(a=>({id:a.id,name:a.id+' · '+a.name})),d.agreement,'明确选择供应协议'))}${field('舱位','cabin',d.cabin)}${isCharter?select('币种','currency',options(['CNY','USD','EUR'],d.currency,null)):field('退位截止日','cutoff',d.cutoff,'date')}${isCharter?field('包机项目','charterProject',d.charterProject)+field('包机航次','charter',d.charter):''}${field('供应确认依据','evidence',d.evidence)}${isCharter?'':demand+field('确认人','requestOwner',d.requestOwner)+field('内部确认依据','internalBasis',d.internalBasis,'text','placeholder="确认单号或文件名"')}${ds.importMode?field('包机航次（包机位填写）','charter',d.charter):''}</div>`);

    const days=Math.round((Date.parse(d.returnDate)-Date.parse(d.date))/86400000);
    const g=ds.generate||(ds.generate={start:d.date,gap:7,count:Math.max(1,ds.rows.length),duration:Number.isFinite(days)?days:6,qty:d.qty});
    const generateField=(label,key,unit='',type='number')=>`<label class="air-field"><span>${label}</span><span class="air-unit-input"><input id="air-generate-${key}" data-generator="${key}" type="${type}" value="${h(g[key])}" ${type==='number'?'min="'+(key==='duration'?0:1)+'"':''}>${unit?'<em>'+unit+'</em>':''}</span></label>`;
    const generate=!ds.editing&&!linked&&d.type!=='单团位'?`<div class="air-editor-group"><div class="air-group-heading"><strong>航期设置</strong></div><div class="air-generator">${generateField('开始日期','start','','date')}${generateField('航期间隔','gap','天')}${generateField('航期数','count','期')}${generateField('往返间隔','duration','天')}${generateField('每期席位','qty','席')}${btn('生成航期','generate')}</div></div>`:'';
    const importPanel=!ds.editing&&!linked?`<div id="air-import-panel" class="air-import-tools" ${ds.importOpen||ds.importMode?'':'hidden'}><label class="btn btn-secondary">选择文件<input id="air-file" type="file" accept=".xlsx,.csv" hidden></label>${link('下载模板','template')}<span id="air-import-filename">${h(ds.filename||'支持 Excel / CSV；未选择文件时保留当前资料')}</span></div>`:'';
    const dateRows=isCharter?'<div id="air-charter-dates">'+charterFields(d)+'</div>':section('航期与价格',`<div class="air-pricing-workspace">${importPanel}${generate}<div class="air-editor-group air-pricing-group"><div class="air-group-heading"><strong>统一价格</strong><span>下方可逐期调整</span></div><div id="air-markup-editor">${markupFields(d)}</div></div><div id="air-preview"></div></div>`,!ds.editing&&!linked?btn(ds.importOpen||ds.importMode?'收起导入':'导入航期','toggle-import','','btn btn-secondary',`aria-expanded="${!!(ds.importOpen||ds.importMode)}" aria-controls="air-import-panel"`):'');
    const dateMode=!isCharter&&!linked&&!ds.editing&&d.type==='系列位'?'<div class="air-payment-line"><label>付款、交名单与出票截止日 <select id="air-date-mode"><option value="fixed">各期同一日期</option><option value="offset" '+(ds.offsets?'selected':'')+'>按各期出发日倒推</option></select></label><span class="air-muted">单期例外可在航期明细中调整</span></div>':'';
    const payments=section(isCharter?'协议付款安排':'付款安排',dateMode+`<div id="air-payment-editor">${paymentEditor(d)}</div>${link('添加付款节点','add-payment')}<span class="air-muted"> 按确认的付款计划填写，金额不是实付。</span>`);
    const terms=isCharter?section('退位约定',`<div class="air-form-grid">${select('是否允许退位','returnPolicy',options(['不可退位','按协议退位'],d.returnPolicy,null))}${d.returnPolicy==='按协议退位'?field('退位截止日','cutoff',d.cutoff,'date'):''}${field('退位／取消条件','returnTerms',d.returnTerms)}</div>`):section('履约与退位约定',`<div class="air-form-grid">${deadlineInput('rosterDue','交名单截止',d.rosterDue)}${deadlineInput('issueDue','出票截止',d.issueDue)}${field('票损约定','returnTerms',d.returnTerms)}</div>`);
    const pre=d.groupNo?'':section('前置分配（选填）',`<div class="air-form-grid">${select('分配部门','preDept',options(Q.departments,d.preDept,'暂不分配'))}${select('负责产品','preProduct',options(M.products,d.preProduct,'暂不指定'))}${field('负责计调','preOwner',d.preOwner)}${field('每期分配数量','preQty',d.preQty,'number','min="1"')}</div>`);
    const flightInfo=d.groupNo?section('本团机位',`<div class="air-form-grid">
      ${field('来源团号','groupNo',d.groupNo,'text','readonly')}
      ${field('往返航班','route',d.out+' / '+d.back,'text','readonly')}
      ${field('确认采购量（席）','qty',d.qty,'number','min="1"')}
      </div><p class="air-muted">${h(d.date)} 至 ${h(d.returnDate)} · ${h(d.requestedGroup?.plan||Q.product(d.requestProduct)?.name)} · 团期名额 ${h(d.requestedGroup?.capacity||d.qty)} 人。入库后分给${h(d.preDept)}，由本团计调认领。</p>`):
      section('航班信息','<div id="air-flight-editor"></div>',btn('添加航段','add-flight'));
    const pricing=d.groupNo?section('采购价格',`<div id="air-markup-editor">${markupFields(d)}</div>`):dateRows;
    const body=d.groupNo?flightInfo+common+pricing:common+flightInfo+pricing;
    openDrawer(ds.editing?'编辑采购':ds.importMode?'导入机位采购':'新增机位采购',body+payments+terms+pre,
      btn('取消','close')+btn('保存草稿','save-draft')+btn(isCharter||ds.rows.length===1?'提交采购':'提交有效行','save-submit','','btn btn-primary'),'');
    if(!d.groupNo){renderFlightRows();renderPreview();}
  }
  function paymentEditor(d){return d.payments.map((p,i)=>`<div class="air-payment-line"><label>节点 <select data-payment="${i}" data-paykey="name">${options(d.type==='包机位'?[...new Set(['首款','进度款','尾款','全款',p.name])]:['一押','二押','尾款','全款'],p.name,null)}</select></label>${deadlineInput('pay'+i,p.name+'截止',p.date)}<label>每航期金额 <input type="number" min="0" step="0.01" data-payment="${i}" data-paykey="amount" value="${h(p.amount)}"></label>${link('删除','remove-payment',i)}</div>`).join('')||'<p class="air-muted">暂无付款节点，可先保存采购，再按协议维护。</p>';}
  function previewStatus(errors,index){return errors.length?link('待核对 · '+errors.length,'expand-row',index,`aria-label="查看第${index+1}期核对提示"`).replace('class="air-link"','class="air-link air-review-link"'):'<span class="air-ready">已就绪</span>';}
  function previewSummary(rows,errors){
    const selected=rows.map((r,i)=>i).filter(i=>drawerState.rows[i].selected!==false);
    const pending=selected.filter(i=>errors[i].length);
    return '已选 '+selected.length+' 期 · 可提交 '+(selected.length-pending.length)+' 期'+(pending.length?' · '+pending.length+' 期待核对（第 '+pending.slice(0,5).map(i=>i+1).join('、')+(pending.length>5?' 等':'')+' 期）':'');
  }
  function updatePeriods(rows){
    const list=$('#air-period-dates');
    if(!list)return;
    const lines=rows.map(deadlineSummary);
    list.hidden=!lines.some(Boolean);
    list.querySelector('div').innerHTML=rows.map((r,i)=>'<p>第 '+(i+1)+' 期 · '+h(r.date)+'　'+h(lines[i]||'未设截止日')+'</p>').join('');
    const current=rows[drawerState.expanded];
    if(current)for(const el of $$('#air-preview [data-due]')){
      const k=el.dataset.due;
      if(el!==document.activeElement)el.value=(k.startsWith('pay')?current.payments[Number(k.slice(3))]?.date:current[k])||'';
    }
  }
  function renderPreview(){if(charterForm()||drawerState.data.groupNo)return;const ds=drawerState,rows=mergedRows(),errs=M.batchValidate(rows,records),datesOpen=$('#air-period-dates')?.open;ds.errors=errs;
    $('#air-preview').innerHTML=`<div class="air-preview-head"><strong>航期明细 <span class="air-period-count">${rows.length}</span></strong><span id="air-preview-summary">${previewSummary(rows,errs)}</span>${ds.filename?link('导出待核对行','download-errors','',errs.some(e=>e.length)?'':'hidden'):''}</div><div class="air-table-scroll air-preview-scroll"><table class="air-table air-preview-table"><colgroup><col style="width:40px"><col style="width:48px"><col style="width:144px"><col style="width:144px"><col style="width:88px"><col><col style="width:116px"><col style="width:96px"></colgroup><thead><tr><th><input type="checkbox" id="air-preview-all" aria-label="选择全部航期" ${rows.length&&ds.rows.every(r=>r.selected!==false)?'checked':''}></th><th>${ds.filename?'文件行':'序号'}</th><th>出发日期</th><th>回程日期</th><th>席位</th><th>采购单价</th><th>核对</th><th class="air-preview-actions">操作</th></tr></thead><tbody>${rows.map((r,i)=>`<tr><td><input type="checkbox" data-preview-select="${i}" aria-label="选择航期${i+1}" ${ds.rows[i].selected!==false?'checked':''}></td><td class="air-row-number">${ds.filename?r.sourceRow||i+2:i+1}</td>${['date','returnDate','qty','price'].map(k=>`<td><input data-row="${i}" data-rowkey="${k}" aria-label="第${i+1}行${k}" type="${['qty','price'].includes(k)?'number':'date'}" value="${h(r[k])}" ${k==='returnDate'&&!r.back?'disabled':''} ${k==='price'?'step="0.01"':''}></td>`).join('')}<td>${previewStatus(errs[i],i)}</td><td class="air-preview-actions">${link(ds.expanded===i?'收起':'调整','expand-row',i)}${!ds.editing&&!ds.data.groupNo&&!ds.data.requestId?link('移除','remove-row',i):''}</td></tr>${ds.expanded===i?`<tr class="air-expanded-row"><td colspan="8"><div class="air-row-notes" ${errs[i].length?'':'hidden'}><strong>核对提示</strong><span>${errs[i].map(h).join('；')}</span></div><div class="air-row-editor air-form-grid">${['type','supplier','agreement','out','back','cabin','currency','cutoff','evidence','requestDepartment','requestOwner','internalBasis',...(r.type==='包机位'?['charter']:[])].map(k=>`<label class="air-field"><span>${h(X.headers[X.fields.indexOf(k)])}</span><input data-row="${i}" data-rowkey="${k}" value="${h(r[k])}"></label>`).join('')}${periodDates(r,i)}${markupFields(r,i)}</div></td></tr>`:''}`).join('')||'<tr><td colspan="8" class="air-empty">暂无航期，请生成或导入</td></tr>'}</tbody></table></div>`;
    $('#air-preview').insertAdjacentHTML('beforeend','<details id="air-period-dates" class="air-muted"'+(datesOpen?' open':'')+'><summary class="air-link">逐期查看付款、交名单及出票截止日</summary><div></div></details>');
    updatePeriods(rows);
    const submit=$('[data-air=save-submit]');if(submit)submit.textContent=rows.length>1?'提交有效行':'提交采购';
    const all=$('#air-preview-all');if(all)all.indeterminate=ds.rows.some(r=>r.selected!==false)&&ds.rows.some(r=>r.selected===false);
  }
  function validatePreview(){
    if(drawerState?.mode!=='editor'||charterForm())return;
    const rows=mergedRows(),errors=M.batchValidate(rows,records);drawerState.errors=errors;
    if(drawerState.data.groupNo){
      const hint=$('#air-error');
      if(!hint.hidden){hint.textContent=errors[0].join('，');hint.hidden=!errors[0].length;}
      return;
    }
    updatePeriods(rows);
    const summary=$('#air-preview-summary');if(summary)summary.textContent=previewSummary(rows,errors);
    const notes=$('.air-row-notes'),expanded=errors[drawerState.expanded]||[];if(notes){notes.hidden=!expanded.length;notes.querySelector('span').textContent=expanded.join('；');}
    const download=$('#air-preview [data-air="download-errors"]');if(download)download.hidden=!errors.some(e=>e.length);
    $$('#air-preview tbody tr').filter(tr=>tr.querySelector('[data-preview-select]')).forEach((tr,i)=>{tr.children[6].innerHTML=previewStatus(errors[i],i);});
  }
  function saveEditor(draft){checkRole('purchase');const ds=drawerState,rows=mergedRows(),errors=charterForm()?rows.map(()=>[]):M.batchValidate(rows,records);const chosen=rows.map((r,i)=>({r,i})).filter(x=>ds.rows[x.i].selected!==false&&(draft||!errors[x.i].length));if(!chosen.length){if(ds.data.groupNo)throw Error(errors[0].join('，'));renderPreview();throw Error(draft?'请至少选择一个航期':'所选行均未通过校验，请修正标红内容');}
    if(ds.data.requestId&&!ds.editing){
      const rows=Q.load(),origin=rows.find(x=>x.id===ds.data.requestId);
      if(!origin||!['待报送','待批复'].includes(Q.totals(origin).state)||chosen.length!==1)throw Error('请核对历史记录，避免重复建立采购');
      if(Number(chosen[0].r.qty)>Q.totals(origin).remaining)throw Error('采购数超过原记录剩余数量');
      const rec=M.make(chosen[0].r,draft?'草稿':'待确认');
      origin.closed=true;origin.waitClosed=true;origin.directPurchase=rec.id;
      origin.history.unshift({action:'转采购',text:rec.id+' · '+rec.qty+' 席',time:new Date().toLocaleString('zh-CN'),by:rec.requestOwner});
      Q.save(rows);records.unshift(rec);
    }else chosen.forEach(({r})=>{if(ds.editing){const original=find(ds.editing);if(original.status!=='草稿')throw Error('只能编辑草稿');Object.assign(original,r,{id:ds.editing,status:draft?'草稿':'待确认'});M.log(original,draft?'保存草稿':'提交采购',r.date);}else records.unshift(M.make(r,draft?'草稿':'待确认'));});
    const indexes=new Set(chosen.map(x=>x.i)),expanded=ds.rows[ds.expanded];ds.rows=ds.rows.filter((_,i)=>!indexes.has(i));ds.expanded=ds.rows.indexOf(expanded);dirty=ds.rows.length>0;renderList();if(ds.rows.length){renderPreview();toast(`${chosen.length} 行已${draft?'保存草稿':'提交核对'}；剩余 ${ds.rows.length} 行保留`);}else{closeDrawer(true);toast(`已${draft?'保存':'提交'} ${chosen.length} 个航期${draft?'草稿':'，核对确认后入库'}`);}
  }
  function startInventoryImport(){const d=newBase();drawerState={mode:'editor',importFlow:true,importMode:true,stage:'source',data:d,rows:Array.from({length:3},(_,i)=>({...d,date:M.addDays(d.date,i*7),returnDate:M.addDays(d.returnDate,i*7),sourceRow:i+2,selected:true})),filename:'机位采购演示资料',demo:true,expanded:-1};renderInventoryImport();}
  function inventoryImportSteps(){return '<ol class="air-import-steps">'+['选择资料','核对数据','导入结果'].map((s,i)=>'<li class="'+(i===['source','review','result'].indexOf(drawerState.stage)?'current':'')+'"><span>'+(i+1)+'</span>'+s+'</li>').join('')+'</ol>';}
  function renderInventoryImport(){const ds=drawerState;let body='',footer='';
    if(ds.stage==='source'){body=section('采购资料',`<label class="air-import-upload"><input id="air-file" type="file" accept=".xlsx,.csv" aria-label="选择机位采购文件"><strong>选择 Excel / CSV 文件</strong><span>可选；未选择时保留下方演示资料</span></label><p class="air-muted">${h(ds.filename)} · ${ds.rows.length} 个航期</p><div class="air-table-scroll"><table class="air-table"><thead><tr><th>航班</th><th>出发日期</th><th>席位</th><th>采购单价</th></tr></thead><tbody>${mergedRows().slice(0,5).map(r=>`<tr><td>${h(r.out)} / ${h(r.back)}</td><td>${h(r.date)}</td><td>${h(r.qty)}</td><td>${money(r.price)} ${h(r.currency)}</td></tr>`).join('')}</tbody></table></div>`);footer=btn('下载模板','template')+btn('下一步：核对数据','inventory-import-next','','btn btn-primary');}
    if(ds.stage==='review'){body=section('核对采购航期',`<p class="air-muted">${h(ds.filename)} · 可逐行调整，缺少资料的记录保留为草稿。</p><div id="air-preview"></div>`);footer=btn('上一步','inventory-import-source')+btn('确认导入','inventory-import-apply','','btn btn-primary');}
    if(ds.stage==='result'){body=section('导入结果',`<p>已提交 ${ds.result.filter(r=>r.state==='待确认').length} 条 · 草稿 ${ds.result.filter(r=>r.state==='草稿').length} 条 · 跳过 ${ds.result.filter(r=>r.state==='跳过').length} 条</p><div class="air-table-scroll"><table class="air-table"><thead><tr><th>来源行</th><th>采购编号 / 航期</th><th>结果</th><th>说明</th></tr></thead><tbody>${ds.result.map(r=>`<tr><td>${r.sourceRow}</td><td>${h(r.id||'—')}<br>${h(r.date)}</td><td>${h(r.state)}</td><td>${h(r.note)}</td></tr>`).join('')}</tbody></table></div>`);footer=btn('完成','inventory-import-finish','','btn btn-primary');}
    openDrawer('导入机位采购',inventoryImportSteps()+body,btn('关闭','close')+footer);$('#air-overlay .air-drawer').classList.add('air-inventory-import-drawer');if(ds.stage==='review')renderPreview();
  }
  function applyInventoryImport(){const ds=drawerState;if(ds.stage!=='review')return;ds.result=mergedRows().map((r,i)=>{const errors=M.validate(r,records),duplicate=errors.some(e=>e.includes('重复'));if(ds.rows[i].selected===false||duplicate)return{sourceRow:r.sourceRow||i+2,date:r.date,state:'跳过',note:duplicate?'已有相同采购，未重复建立':'本次未选择'};const record=M.make(r,errors.length?'草稿':'待确认');records.unshift(record);return{sourceRow:r.sourceRow||i+2,date:r.date,id:record.id,state:record.status,note:errors.length?errors.join('；'):'等待核对入库'};});ds.stage='result';dirty=false;renderList();renderInventoryImport();}
  function allocation(r){
    checkRole('allocation');
    const suggested=Q.product(r.requestProduct)||M.products.find(p=>p.out===r.out&&p.back===r.back);
    const name=(Q.departments.includes(r.requestDepartment)&&r.requestDepartment)||r.preDept||(suggested?Q.department(suggested.id):'包机经营部');
    drawerState={mode:'allocation',id:r.id,data:{kind:'部门额度',parent:'',company:M.company,name,product:r.requestProduct||r.preProduct||'',owner:r.preOwner||'',qty:M.free(r)||1}};
    renderAllocation();
  }
  function schedulesFor(r){
    const matches=Q.groupOptions(r).map(g=>({id:g.no,name:g.no,company:g.company,date:g.date,returnDate:g.returnDate,out:g.out,back:g.back,capacity:g.capacity,product:g.productId}));
    if(matches.length||r.requestId)return matches;
    const p=M.products.find(p=>p.out===r.out&&p.back===r.back);
    if(!p)return [];
    const match={id:'MATCH',name:p.id+'-'+r.date.replaceAll('-','')+'-002',company:M.company,date:r.date,returnDate:r.returnDate,out:r.out,back:r.back,capacity:30,product:p.id};
    return [match,{...match,id:'OTHERDATE',name:p.id+'-'+M.addDays(r.date,7).replaceAll('-','')+'-003（日期不同）',date:M.addDays(r.date,7),returnDate:M.addDays(r.returnDate,7)},
      {...match,id:'OTHERCOMPANY',name:p.id+'-'+r.date.replaceAll('-','')+'-004（福建凯撒）',company:'福建凯撒国际旅行社'}];
  }
  function renderAllocation(){const ds=drawerState,r=find(ds.id),d=ds.data,s=M.stats(r);const parentOptions=[{id:'',name:'公共余位 · '+s.available+'席'},...r.allocations.filter(a=>a.kind==='部门额度').map(a=>({id:a.id,name:a.name+' · 可下分 '+M.free(r,a.id)+'席'}))];
    openDrawer('机位分配',identity(r)+`<div class="air-allocation-bar"><span>有效 ${s.effective} 席 · 公共余位 ${s.available} 席 · 已分配 ${s.allocated} 席</span></div>`+section('新增分配',`<div class="air-form-grid">${select('分配方式','kind',options(r.groupNo?['部门额度','团期使用']:['部门额度','团期使用','外部分销'],d.kind,null))}${select('来源额度','parent',options(d.kind==='团期使用'?parentOptions.slice(0,1):parentOptions,d.parent,null))}${select('使用公司','company',options([M.company,'福建凯撒国际旅行社'],d.company,null))}${d.kind==='团期使用'?select('选择团期','schedule',options(schedulesFor(r),d.schedule)):select(d.kind==='部门额度'?'分配部门':'分销客户','name',options(d.kind==='部门额度'?(r.groupNo?[r.requestDepartment]:Q.departments):['北京远行旅行社','上海寰游旅行社'],d.name))}${select('负责产品','product',options(M.products,d.product,'暂不指定'))}${field('负责计调','owner',d.owner)}${field('分配数量','qty',d.qty,'number','min="1"')}</div>${d.kind==='团期使用'?'<p class="air-muted">直接分团使用公共余位。部门额度由团期交通认领，或在分配明细凭授权代办。</p>':''}`),btn('取消','close')+btn('确认分配','allocate-save','','btn btn-primary'));}
  let scheduleHost=null,scheduleContext=null,scheduleTimer=null,scheduleFocus=null;
  const scheduleMessageTarget=location.protocol==='file:'?'*':location.origin;
  function isScheduleOrigin(origin){return location.protocol==='file:'?['null','file://'].includes(origin):origin===location.origin;}
  function sendScheduleContext(){
    const frame=scheduleHost?.querySelector('iframe');if(!frame||!scheduleContext||scheduleContext.sent)return;
    scheduleContext.sent=true;frame.contentWindow.postMessage({type:'caesar:air-seats:prefill',detail:scheduleContext},scheduleMessageTarget);
  }
  function closeScheduleBuilder(){clearTimeout(scheduleTimer);scheduleHost?.remove();scheduleHost=null;scheduleContext=null;document.body.classList.remove('product-schedule-batch-drawer-open');if(scheduleFocus?.isConnected)scheduleFocus.focus();}
  function openScheduleBuilder(list,source){
    if(!list.length)throw Error('请先勾选需要建团的机位采购');
    if(list.some(item=>M.ended(item)))throw Error('所选航期已结束，请仅选择尚未结束的航期建团');
    if(list.some(r=>r.charterLink||r.projectConflict))throw Error('包机与切位不能在此分配到团');
    if(list.some(r=>r.status!=='执行中'||r.groupNo))throw Error('请选择已入库且未指定单团的机位采购');
    const r=list[0];
    const eligible=x=>x.allocations.filter(a=>a.kind==='部门额度'&&M.free(x,a.id)>0);
    const choices=[...new Set(eligible(r).map(a=>a.name))].filter(name=>list.every(x=>eligible(x).some(a=>a.name===name)));
    if(list.every(x=>M.free(x)>0))choices.unshift('公共余位');
    if(!choices.length)throw Error('所选机位没有共同的可用额度，请分批建团');
    if(!source&&choices.length>1){
      drawerState={mode:'group-source'};
      return openDrawer('按机位建团',section('选择建团参考额度',select('部门或公共余位','builder-source',options(choices,choices[0],null))+'<p class="air-muted">建团只关联航期，认领时扣减部门额度。</p>'),btn('取消','close')+btn('新建团期','group-start','','btn btn-primary'));
    }
    source=source||choices[0];
    const remaining=x=>source==='公共余位'?M.free(x):eligible(x).filter(a=>a.name===source).reduce((n,a)=>n+M.free(x,a.id),0);
    if(list.some(x=>!['company','agreement','type','out','back','cabin','currency'].every(k=>x[k]===r[k])))throw Error('请按相同公司、协议、航班及舱位分批建团');
    const related=[...list].sort((a,b)=>a.date.localeCompare(b.date));
    if(new Set(list.map(x=>x.date)).size!==list.length)throw Error('同一日期的多份采购请分别建团');
    const product=Q.product(r.requestProduct)||M.products.find(p=>p.out===r.out&&p.back===r.back);
    if(list.some(x=>x.requestProduct!==r.requestProduct))throw Error('不同需求产品请分批建团');
    const context={id:r.id,requestProduct:r.requestProduct,department:source==='公共余位'?'':source,existingGroups:records.flatMap(Q.groupOptions).map(g=>g.no),company:r.company,agreement:r.agreement,cabin:r.cabin,currency:r.currency,product:product?.name||'',route:product?.plan||'',flights:[{direction:'去程',...flight(r.out)},...(r.back?[{direction:'回程',...flight(r.back)}]:[])],dates:related.map(x=>({record:x.id,date:x.date,returnDate:x.returnDate,available:remaining(x)}))};
    closeScheduleBuilder();scheduleFocus=document.activeElement.closest('details')?.querySelector('summary')||document.activeElement;$$('details[open]').forEach(el=>el.open=false);scheduleContext={...context,sent:false,created:false};
    scheduleHost=document.createElement('div');scheduleHost.className='product-schedule-batch-drawer-host air-schedule-builder-host loading';
    scheduleHost.innerHTML='<iframe class="product-schedule-batch-drawer-frame" title="新建团期" src="../../tour/schedules.html?open=batch&amp;embed=batchDrawer&amp;source=airInventory&amp;v=20261216-air05"></iframe><div class="air-schedule-loading modal-overlay drawer-overlay show"><section class="modal drawer-modal" role="dialog" aria-modal="true" aria-labelledby="air-schedule-loading-title"><div class="modal-header"><h2 id="air-schedule-loading-title" class="modal-title">新建团期</h2><button type="button" class="modal-close" data-schedule-cancel aria-label="关闭新建团期">×</button></div><div class="modal-body" role="status">正在载入新建团期…</div><div class="modal-footer"><button type="button" class="btn btn-secondary" data-schedule-cancel>取消</button></div></section></div>';
    scheduleHost.querySelectorAll('[data-schedule-cancel]').forEach(button=>button.addEventListener('click',closeScheduleBuilder));
    scheduleHost.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();closeScheduleBuilder();}});
    document.body.append(scheduleHost);document.body.classList.add('product-schedule-batch-drawer-open');
    scheduleHost.querySelector('[data-schedule-cancel]').focus();
    scheduleTimer=setTimeout(()=>{if(scheduleHost?.classList.contains('loading')){closeScheduleBuilder();toast('新建团期暂未打开，请重试');}},15000);
  }
  window.addEventListener('message',event=>{
    const frame=scheduleHost?.querySelector('iframe');if(!frame||event.source!==frame.contentWindow||!isScheduleOrigin(event.origin))return;
    const message=event.data||{};
    if(message.type==='caesar:batch-drawer:ready')sendScheduleContext();
    if(message.type==='caesar:air-seats:prefilled'){clearTimeout(scheduleTimer);scheduleHost.querySelector('.air-schedule-loading')?.remove();scheduleHost.classList.remove('loading');scheduleHost.classList.add('show');document.body.classList.add('product-schedule-batch-drawer-open');}
    if(message.type==='caesar:batch-drawer:created'&&!scheduleContext.created){
      scheduleContext.created=true;
      (message.detail?.schedules||[]).forEach(g=>{
        const date=scheduleContext.dates.find(x=>x.date===g.depart),r=date&&find(date.record);
        const p=M.products.find(x=>x.name===g.product);
        if(!r||!p||M.ended(r)||r.groups?.some(x=>x.no===g.code))return;
        const item={no:g.code,record:r.id,company:r.company,date:g.depart,returnDate:g.back,qty:Number(g.stock),product:g.product,plan:g.route,productId:p.id,
          department:scheduleContext.department||r.requestDepartment||Q.department(p.id),owner:p.owner,status:'筹备中'};
        groups.push(item);(r.groups||=[]).push(item);M.log(r,'按机位建团',g.code+' · 筹备中，未认领');
      });
      M.save(records);
      toast('已创建 '+(message.detail?.schedules||[]).length+' 个筹备中团期');
    }
    if(message.type==='caesar:batch-drawer:close')closeScheduleBuilder();
  });
  function simple(mode,r,entry){checkRole(mode==='release'?'allocation':'purchase');drawerState={mode,id:r.id,entry,data:{qty:1,reason:'取消余位（演示）',evidence:'供应商确认资料（演示）',loss:'',releaseId:'',originRelease:''}};let body='',title='';
    if(mode==='return'||mode==='change'){
      const returning=mode==='return',s=M.stats(r),d=drawerState.data;
      title=returning?'供应商退位':'变更采购数量';
      Object.assign(d,{stage:'已确认',qty:returning?1:Number(r.qty)+1,reason:returning?d.reason:'供应商调整席数（演示）'});
      const status=select('供应商结果','stage',options(['已确认','待确认'],d.stage,null));
      const source=returning?select('退位来源','releaseId',options([{id:'',name:'公共库存'},...(r.releases||[]).filter(x=>!x.parent).map(x=>({id:x.id,name:(x.group||x.name)+' · '+x.id}))],'',null)):'';
      const note=returning?`公共余位 ${s.available} 席，待退 ${s.pendingReturn} 席。已分配的额度须先释放，已出票请从原订单退票。`:
        `当前采购 ${r.qty} 席，已退 ${s.returned} 席，已分配 ${s.allocated} 席。变更后由财务复核付款安排，保留已申请和实付金额。`;
      body=section('数量与依据',`<p class="air-muted">${note}</p><div class="air-form-grid">
        ${status}${field(returning?'退位数量':'变更后采购量','qty',d.qty,'number','min="1"')}${source}
        ${field(returning?'退位原因':'变更原因','reason',d.reason)}
        ${field('供应商确认依据','evidence',d.evidence)}
        ${returning?field('损耗金额（留空待定损）','loss','','number','min="0" step="0.01" placeholder="无损填 0"'):''}</div>
        <p id="air-wait-note" hidden class="air-muted">${returning?'只登记已正式提交的退位。待退席数暂停分配，确认后扣减，拒绝或撤回后恢复。':'供应商确认前采购数量不变。'}</p>`);
    }
    if(mode==='release'){const a=r.allocations.find(x=>x.id===entry);title='释放分配额度';body=section(a.name,`<p class="air-muted">可释放 ${M.free(r,entry)} 席；回到${a.parent?'上级部门额度':'公共余位'}，不会退回供应商。</p><div class="air-form-grid">${field('释放数量','qty',1,'number','min="1"')}${field('释放原因','reason',drawerState.data.reason)}${select('原团释放来源','originRelease',options([{id:'',name:a.kind==='团期使用'?a.name:'本分配额度'},...(r.releases||[]).filter(x=>x.parent===a.id).map(x=>({id:x.id,name:x.group+' · '+x.id}))],'',null))}</div>`);}
    if(mode==='confirm-loss'){title='确认原团退位损失';body=section('定损',field('确认损失（0元也需确认）','loss','','number','min="0" step="0.01" placeholder="无损填 0"')+field('定损依据','evidence',drawerState.data.evidence));}
    if(mode==='confirm-return'){const a=r.returns.find(x=>x.id===entry);title='核对供应商退位';body=section('供应商确认',`<p>申请退位 ${a.qty} 席 · ${h(a.reason)}</p><div class="air-form-grid">${select('处理结果','outcome',options(['已确认','已拒绝','已撤回'],'已确认',null))}${field('供应商确认依据','evidence',drawerState.data.evidence)}${field('确认损耗金额（可留空待确认）','loss','','number','min="0" step="0.01"')}</div><p class="air-muted">按协议和供应商确认填写损耗，不自动套用比例。确认退位后才扣减机位。</p>`);}
    if(mode==='confirm-change'){const a=r.changes.find(x=>x.id===entry);title='核对采购变更';body=section('供应商确认',`<p>${a.before} → ${a.after} 席 · ${h(a.reason)}</p>${select('处理结果','outcome',options(['已确认','已拒绝','已撤回'],'已确认',null))}${field('供应商确认依据','evidence',drawerState.data.evidence)}`);}
    openDrawer(title,identity(r)+body,btn('取消','close')+btn(mode.startsWith('confirm')?'确认生效':mode==='release'?'确认释放':mode==='return'?'确认退位':'确认变更','simple-save','','btn btn-primary'),r.id);
  }
  async function action(a,id,el){
    if(a.startsWith('history'))return historyView.action(a,id,el);
    if(a==='close')return closeDrawer();
    if(a==='confirm-cancel'){confirmAction=null;$('#air-confirm-overlay').hidden=true;$('#air-confirm-overlay').classList.remove('show');$('#air-confirm-overlay').setAttribute('aria-hidden','true');return;}
    if(a==='confirm-yes'){const fn=confirmAction;confirmAction=null;$('#air-confirm-overlay').hidden=true;$('#air-confirm-overlay').classList.remove('show');$('#air-confirm-overlay').setAttribute('aria-hidden','true');if(fn)fn();return;}
    if(a==='tab'){tab=id;page=1;renderList();return;}
    if(a==='search'){page=1;if($('#air-start').value&&$('#air-end').value&&$('#air-start').value>$('#air-end').value)throw Error('开始日期不能晚于结束日期');renderList();return;}
    if(a==='reset'){$('#air-keyword').value='';$('#air-type').value='';$('#air-start').value='';$('#air-end').value='';$('#air-risk').value='';page=1;renderList();return;}
    if(a==='prev'||a==='next'){page=Math.max(1,page+(a==='next'?1:-1));renderList();return;}
    if(a==='inventory-import-next'){drawerState.stage='review';return renderInventoryImport();}
    if(a==='inventory-import-source'){drawerState.stage='source';return renderInventoryImport();}
    if(a==='inventory-import-apply')return applyInventoryImport();
    if(a==='inventory-import-finish')return closeDrawer(true);
    if(a==='create'||a==='import')return createEditor(null,a==='import');
    if(a==='detail'||a==='review'){
      const r=find(id);
      if(!r)throw Error('本次会话没有对应的采购记录');
      return detail(r,'采购资料',a==='review');
    }
    if(a==='detail-tab')return detail(find(drawerState.id),id);
    if(a==='edit')return createEditor(find(id));
    if(a==='withdraw'){checkRole('purchase');return ask('撤回采购？','采购将回到草稿，可重新编辑。',()=>{find(id).status='草稿';M.log(find(id),'撤回采购','返回草稿');closeDrawer(true);renderList();});}
    if(a==='cancel-record'){checkRole('purchase');const r=find(id);if(r.status!=='草稿')throw Error('仅草稿采购可以取消');return ask('取消采购？','采购取消后保留记录，不再进入分配。',()=>{r.status='已取消';M.log(r,'取消采购','草稿取消');closeDrawer(true);renderList();});}
    if(a==='submit'){checkRole('purchase');const r=find(id),errors=r.charterPricing?[]:M.validate(r,records,r.id);if(errors.length){createEditor(r);throw Error(errors.join('；'));}r.status='待确认';M.log(r,'提交采购','等待核对');renderList();return toast('已提交核对');}
    if(a==='confirm-stock'){checkRole('purchase');const r=find(id);M.confirm(r,records,!!r.charterPricing);renderList();return detail(r);}
    if(a==='close-record'){checkRole('purchase');const r=find(id);if(r.returns.some(x=>x.status==='待确认')||r.changes.some(x=>x.status==='待确认'))throw Error('存在待确认变更，暂不能关闭');if(r.allocations.some(x=>x.occupied>x.issued))throw Error('仍有订单未出票，暂不能关闭');return ask('关闭采购？','关闭后停止新增分配，保留采购、分配与付款记录供核对。',()=>{r.status='已关闭';M.log(r,'关闭采购','停止分配');renderList();});}
    if(a==='add-flight'){const ds=drawerState,direction=!ds.flightRows.some(r=>r.direction==='out')?'out':!ds.flightRows.some(r=>r.direction==='back')?'back':'out';const opposite=flight(ds.data[direction==='out'?'back':'out']);const f=flight(ds.data[direction])||M.flights.find(f=>f.from===opposite?.to&&f.to===opposite?.from)||M.flights[0];const added={direction,flight:f.id,from:f.from,to:f.to};ds.flightRows.push(added);syncFlightRows();dirty=true;renderFlightRows();renderPreview();$(`[data-flight-row="${ds.flightRows.indexOf(added)}"][data-flight-key="flight"]`).focus();return;}
    if(a==='remove-flight'){drawerState.flightRows.splice(Number(id),1);syncFlightRows();dirty=true;renderFlightRows();renderPreview();return;}
    if(a==='toggle-import'){const panel=$('#air-import-panel'),open=panel.hidden;panel.hidden=!open;drawerState.importOpen=open;drawerState.importMode=false;el.textContent=open?'收起导入':'导入航期';el.setAttribute('aria-expanded',String(open));return;}
    if(a==='generate'){const ds=drawerState,integer=(value,fallback,min,max)=>Number.isInteger(Number(value))&&value!==''?Math.min(max,Math.max(min,Number(value))):fallback,start=M.validDate($('#air-generate-start').value)?$('#air-generate-start').value:ds.data.date,gap=integer($('#air-generate-gap').value,7,1,365),count=integer($('#air-generate-count').value,1,1,100),duration=integer($('#air-generate-duration').value,6,0,365),qty=integer($('#air-generate-qty').value,30,1,9999),price=ds.data.price;ds.generate={start,gap,count,duration,qty};Object.entries(ds.generate).forEach(([key,value])=>{$('#air-generate-'+key).value=value;});const run=()=>{ds.rows=Array.from({length:count},(_,i)=>({date:M.addDays(start,i*gap),returnDate:ds.data.back?M.addDays(start,i*gap+duration):'',qty,price,selected:true}));ds.expanded=-1;renderPreview();dirty=true;};if(ds.rows.length>1||ds.filename)return ask('替换当前航期预览？','当前预览尚未入库，生成后将替换。',run);run();return;}
    if(a==='expand-row'){drawerState.expanded=drawerState.expanded===Number(id)?-1:Number(id);return renderPreview();}
    if(a==='remove-row'){const ds=drawerState,expanded=ds.rows[ds.expanded];ds.rows.splice(Number(id),1);ds.expanded=ds.rows.indexOf(expanded);dirty=true;return renderPreview();}
    if(a==='add-payment'){const d=drawerState.data;if(d.type!=='包机位'&&d.payments.length>=3)throw Error('最多设置一押、二押与尾款三个节点');d.payments.push({name:d.type==='包机位'?'进度款':['一押','二押','尾款'][d.payments.length],date:'',amount:''});$('#air-payment-editor').innerHTML=paymentEditor(d);dirty=true;renderPreview();return;}
    if(a==='remove-payment'){
      const ds=drawerState;
      ds.data.payments.splice(Number(id),1);
      ds.rows.forEach(row=>{if(row.payDates){
        for(let i=Number(id);i<ds.data.payments.length;i++)row.payDates[i]=row.payDates[i+1];
        delete row.payDates[ds.data.payments.length];
      }});
      if(ds.offsets){
        for(let i=Number(id);i<ds.data.payments.length;i++)ds.offsets['pay'+i]=ds.offsets['pay'+(i+1)];
        delete ds.offsets['pay'+ds.data.payments.length];
      }$('#air-payment-editor').innerHTML=paymentEditor(drawerState.data);dirty=true;renderPreview();return;}
    if(a==='save-draft'||a==='save-submit')return saveEditor(a==='save-draft');
    if(a==='template'){await X.download('航服机位采购模板.xlsx',[]);return toast('字段模板已下载');}
    if(a==='download-errors'){const rows=mergedRows(),errors=M.batchValidate(rows,records),bad=rows.map((r,i)=>({r,e:errors[i]})).filter(x=>x.e.length);if(!bad.length)throw Error('暂无错误行');await X.download('机位采购错误行.xlsx',bad.map(x=>x.r),bad.map(x=>x.e));return;}
    if(a==='group-start'){
      const source=$('[name=builder-source]').value;closeDrawer(true);
      return openScheduleBuilder(records.filter(r=>selected.has(r.id)),source);
    }
    if(a==='proxy'){
      const r=find(drawerState.id),parent=r.allocations.find(x=>x.id===id),g=Q.groupOptions(r).find(x=>x.no===el.dataset.group);
      drawerState={mode:'proxy',id:r.id,parent,g,returnToDetail:true};
      return openDrawer('票务代认领',identity(r)+section(g.no+' · '+parent.name+'可用 '+M.free(r,parent.id)+' 席',`<form id="proxy-form">${C.proxyForm(records,r,parent,g)}</form>`),
        btn('返回分配明细','close')+btn('确认代认领','proxy-save','','btn btn-primary'));
    }
    if(a==='proxy-save'){
      const {id,parent,g}=drawerState,r=find(id),d=Object.fromEntries(new FormData($('#proxy-form')));
      M.claimSeats(records,r,parent.id,g,d.qty,{proxy:true,authorizer:d.authorizer,reason:d.reason,attachment:d.attachment});
      renderList();return detail(r,'机位分配');
    }
    if(a==='allocate'){if(M.ended(find(id)))throw Error('航期已结束，不能新增分配');return allocation(find(id));}
    if(a==='allocate-save'){checkRole('allocation');const ds=drawerState,r=find(ds.id);let d={...ds.data};if(d.kind==='团期使用'){const s=schedulesFor(r).find(x=>x.id===d.schedule);if(!s)throw Error('请选择团期');if(d.company!==s.company)throw Error('所选团期公司与使用公司不一致');d={...d,...s,id:undefined,qty:d.qty,parent:d.parent,kind:d.kind,owner:d.owner};}M.allocate(r,d);dirty=false;renderList();if(ds.returnToDetail)detail(r,'机位分配');else closeDrawer(true);return toast('分配已保存');}
    if(a==='groups')return openScheduleBuilder(records.filter(r=>selected.has(r.id)));
    if(['return','change'].includes(a))return simple(a,find(id));
    if(a==='release'){simple('release',find(drawerState.id),id);drawerState.returnToDetail=true;return;}
    if(a==='review-change')return simple(el.dataset.kind==='退位'?'confirm-return':'confirm-change',find(drawerState.id),id);
    if(a==='confirm-loss')return simple('confirm-loss',find(drawerState.id),id);
    if(a==='simple-save'){
      const ds=drawerState,r=find(ds.id),d=ds.data;
      checkRole(ds.mode==='release'?'allocation':'purchase');
      const result=d.stage==='已确认'?d:null;
      if(ds.mode==='return')M.requestReturn(r,d.qty,d.reason,'',d.releaseId,result);
      if(ds.mode==='change')M.requestChange(r,d.qty,d.reason,result);
      if(ds.mode==='release')M.release(r,ds.entry,d.qty,{reason:d.reason||'取消释放（演示）',originRelease:d.originRelease});
      if(ds.mode==='confirm-return'){
        if(d.outcome&&d.outcome!=='已确认')M.declineReturn(r,ds.entry,d.outcome,d.evidence);
        else M.confirmReturn(r,ds.entry,d.evidence,d.loss);
      }
      if(ds.mode==='confirm-loss')M.confirmLoss(r,ds.entry,d.evidence,d.loss);
      if(ds.mode==='confirm-change')M.confirmChange(r,ds.entry,d.evidence,d.outcome);
      dirty=false;renderList();if(ds.mode==='release')detail(r,'机位分配');else detail(r,'变更记录');return toast('处理已保存');}

  }
  root.addEventListener('click',e=>{const b=e.target.closest('[data-air]');if(!b)return;Promise.resolve().then(()=>action(b.dataset.air,b.dataset.id,b)).catch(error);});
  root.addEventListener('input',e=>{const t=e.target;if(t.dataset.generator&&drawerState?.mode==='editor'){drawerState.generate[t.dataset.generator]=t.value;dirty=true;return;}if(drawerState?.mode==='editor'&&t.dataset.field==='type')return;if(t.dataset.field&&drawerState?.data){drawerState.data[t.dataset.field]=t.value;if(drawerState.mode==='editor')drawerState.rows.forEach(r=>{delete r[t.dataset.field];});dirty=true;}if(t.dataset.row!=null&&drawerState?.mode==='editor'){drawerState.rows[Number(t.dataset.row)][t.dataset.rowkey]=t.value;dirty=true;}if(t.dataset.field==='price'&&drawerState?.mode==='editor'&&!charterForm())$$('[data-rowkey="price"]').forEach(el=>{el.value=t.value;});if(t.dataset.payment!=null){drawerState.data.payments[Number(t.dataset.payment)][t.dataset.paykey]=t.value;dirty=true;}if(charterForm()&&['qty','price','charterTotal'].includes(t.dataset.field)){const d=drawerState.data;$('#air-charter-amount').value=money(d.charterPricing==='按航次总额'?Number(d.charterTotal)/Number(d.qty||1):Number(d.qty)*Number(d.price));}if(t.dataset.groupIndex!=null){drawerState.rows[Number(t.dataset.groupIndex)][t.dataset.groupkey]=t.type==='checkbox'?t.checked:t.value;dirty=true;}});
  root.addEventListener('change',async e=>{try{const t=e.target;
    if(drawerState?.mode==='proxy'&&t.name==='proof')$('#proxy-form [name=attachment]').value=t.files[0]?.name||'计调授权记录（演示）.png';
    if(t.id==='air-date-mode')return switchDates(t.value==='offset');
    if(t.dataset.offset!=null||t.dataset.period!=null){
      const ds=drawerState;
      if(t.dataset.offset!=null){
        const days=t.value===''?'':Math.max(0,Math.trunc(Number(t.value)));
        ds.offsets[t.dataset.offset]=days;t.value=days;
      }else{
        const row=ds.rows[Number(t.dataset.period)],key=t.dataset.due;
        if(key.startsWith('pay'))(row.payDates||={})[Number(key.slice(3))]=t.value;
        else row[key]=t.value;
      }
      dirty=true;validatePreview();return;
    }
    if(t.dataset.field==='stage'){
      const pending=t.value==='待确认';
      $$('#air-drawer-body [name=evidence],#air-drawer-body [name=loss]').forEach(el=>el.closest('label').hidden=pending);
      $('#air-wait-note').hidden=!pending;
      $('[data-air=simple-save]').textContent=pending?'登记待确认':drawerState.mode==='return'?'确认退位':'确认变更';
    }
    if(t.dataset.field==='outcome'){
      const loss=$('[name=loss]');
      if(loss)loss.closest('label').hidden=t.value!=='已确认';
      $('[data-air=simple-save]').textContent=t.value==='已确认'?'确认生效':'保存结果';
    }
    if(drawerState?.mode==='allocation'&&t.dataset.field==='kind'){
      if(t.value==='团期使用')drawerState.data.parent='';
      if(t.value==='外部分销')drawerState.data.name='北京远行旅行社';
      if(t.value==='部门额度')drawerState.data.name=find(drawerState.id).requestDepartment||'日本产品部';
    }
    if(t.dataset.field==='type'&&drawerState?.mode==='editor')return switchPurchaseType(t.value);
    if(charterForm()&&['charterPricing','returnPolicy','currency'].includes(t.dataset.field)){const ds=drawerState,d=ds.data;d[t.dataset.field]=t.value;if(t.dataset.field==='charterPricing'){if(t.value==='按席单价')d.price=Number(d.charterTotal)/Number(d.qty||1);else d.charterTotal=Number(d.price)*Number(d.qty);}renderEditor();dirty=true;return;}
    if(t.dataset.field==='markupType'&&drawerState?.mode==='editor'){
      const ds=drawerState;ds.data.markupType=t.value;ds.data.markup=0;ds.rows.forEach(r=>{delete r.markupType;delete r.markup;});
      $('#air-markup-editor').innerHTML=markupFields(ds.data);$('#air-markup-editor input').focus();dirty=true;renderPreview();return;
    }
    if(t.dataset.field==='currency'&&drawerState?.mode==='editor'&&$('#air-markup-editor'))$('#air-markup-editor').innerHTML=markupFields(drawerState.data);
    if(t.dataset.row!=null&&t.dataset.rowkey==='markupType'&&drawerState?.mode==='editor'){drawerState.rows[Number(t.dataset.row)].markup=0;dirty=true;renderPreview();return;}
    if(t.dataset.row!=null&&t.dataset.rowkey==='currency'&&drawerState?.mode==='editor'){renderPreview();return;}
    if(t.dataset.flightRow!=null&&drawerState?.mode==='editor'){
      const ds=drawerState,r=ds.flightRows[Number(t.dataset.flightRow)],key=t.dataset.flightKey;
      if(key==='direction'){
        r.direction=t.value;
      }else if(key==='flight'){
        r.flight=t.value;const f=flight(r.flight);r.from=f?.from||'';r.to=f?.to||'';
      }else{
        r[key]=t.value;const f=flight(r.flight);if(f&&(f.from!==r.from||f.to!==r.to))r.flight='';
        const matches=M.flights.filter(f=>f.from===r.from&&f.to===r.to);if(matches.length===1)r.flight=matches[0].id;
      }
      syncFlightRows();dirty=true;renderFlightRows();renderPreview();return;
    }
    if(t.id==='air-role'){role='superadmin';renderList();return;}
    if(t.id==='air-select-all'){filtered().slice((page-1)*10,page*10).forEach(r=>t.checked?selected.add(r.id):selected.delete(r.id));renderList();return;}
    if(t.dataset.select){t.checked?selected.add(t.dataset.select):selected.delete(t.dataset.select);renderList();return;}
    if(t.id==='air-preview-all'){drawerState.rows.forEach(r=>{r.selected=t.checked;});renderPreview();return;}
    if(t.dataset.previewSelect!=null){drawerState.rows[Number(t.dataset.previewSelect)].selected=t.checked;const all=$('#air-preview-all');all.checked=drawerState.rows.every(r=>r.selected!==false);all.indeterminate=drawerState.rows.some(r=>r.selected!==false)&&drawerState.rows.some(r=>r.selected===false);validatePreview();return;}
    if(t.dataset.field&&drawerState?.data){drawerState.data[t.dataset.field]=t.value;if(drawerState.mode==='editor')drawerState.rows.forEach(r=>{delete r[t.dataset.field];});dirty=true;if(drawerState.mode==='allocation'&&['kind','parent'].includes(t.dataset.field)){const keepDirty=dirty;renderAllocation();dirty=keepDirty;}if(drawerState.mode==='editor')validatePreview();}
    if(t.dataset.row!=null||t.dataset.payment!=null)validatePreview();
    if(t.id==='air-file'&&t.files[0]){const ds=drawerState,file=t.files[0];let parsed;try{parsed=await X.read(file);}catch(_){toast('文件未读入，保留当前资料，可继续核对');return;}if(drawerState!==ds||!parsed.length)return;const apply=()=>{ds.rows=parsed.map(r=>({...r,selected:true}));ds.filename=file.name;ds.demo=false;ds.importOpen=true;ds.expanded=-1;delete ds.data.flightSegments;['type','supplier','agreement','out','back','cabin','currency','cutoff','evidence','requestDepartment','requestOwner','internalBasis','charter','price','markupType','markup'].forEach(k=>{ds.data[k]=parsed.every(r=>r[k]===parsed[0][k])?parsed[0][k]:'';});initFlightRows();renderEditor();dirty=true;toast('已读取 '+parsed.length+' 行，请核对');};if(!ds.demo&&(ds.rows.length>1||ds.filename))ask('替换当前导入预览？','当前预览尚未提交，新的文件将替换这些行。',apply);else apply();t.value='';}
  }catch(err){error(err);}});
  root.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='air-keyword'){page=1;renderList();}const layer=!$('#air-confirm-overlay').hidden?$('#air-confirm-overlay'):!$('#air-overlay').hidden?$('#air-overlay'):null;if(!layer)return;if(e.key==='Escape'){e.preventDefault();if(!$('#air-confirm-overlay').hidden){$('#air-confirm-overlay').hidden=true;$('#air-confirm-overlay').classList.remove('show');$('#air-confirm-overlay').setAttribute('aria-hidden','true');confirmAction=null;}else closeDrawer();}if(e.key==='Tab'){const f=Array.from(layer.querySelectorAll('button,input,select,textarea,[tabindex]')).filter(x=>!x.disabled&&x.offsetParent!==null);if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0]?.focus();}}});
  const historyView=window.AirPurchaseHistory({Q,records,btn,link,h,field,section,ask,detail,create:linkedPurchase,refresh:renderList,
    open(...args){drawerState={mode:'history'};openDrawer(...args);}});
  for(const name of filterFields)if(params.has('filter-'+name))$('#air-'+name).value=params.get('filter-'+name);
  if(params.has('filter-tab'))tab=params.get('filter-tab');
  page=Math.max(1,parseInt(params.get('filter-page'),10)||1);
  renderList();
  if(params.has('history')){
    if(Q.load().length||params.get('history')!=='all')historyView.show(params.get('history'));
  }else if(params.has('group'))fromGroup(params.get('group'));
  else if(params.has('product')&&Q.product(params.get('product')))linkedPurchase(Q.defaults(params.get('product')));
  else if(legacyNo){const match=find(legacyNo);if(match)detail(match,({payments:'付款安排',allocation:'机位分配',changes:'变更记录'})[params.get('view')]);else toast('未找到该采购编号，请从列表选择');}
  window.addEventListener('pageshow',event=>{
    if(!event.persisted)return;
    records.splice(0,records.length,...M.load());renderList();
    if(drawerState?.mode==='detail')detail(find(drawerState.id),drawerState.which);
  });
  window.AirInventoryPage={records,groups,get state(){return drawerState;},render:renderList};
})();
