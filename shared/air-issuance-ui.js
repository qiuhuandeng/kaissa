/* 订单内出票办理：名单按乘客及实际航段核对，成功和待查记录分别保护。 */
(function(){
'use strict';
window.createAirIssuanceViews=function(ctx){
 const {M,root,esc,line,tag,open,find,toast,persist}=ctx;
 const D=window.AirDemand;let work=null;const sessions=new Map();
 const key=t=>t.personId+'|'+t.legId;
 const btn=(s,a,primary=false)=>'<button type="button" class="btn '+(primary?'btn-primary':'btn-secondary')+'" data-ais="'+a+'">'+s+'</button>';
 const options=(values,v)=>values.map(x=>{const [a,b]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(a)+'"'+(a===v?' selected':'')+'>'+esc(b)+'</option>';}).join('');
 const input=(label,k,v,extra='')=>'<input data-issue-field="'+k+'" aria-label="'+esc(label)+'" value="'+esc(v||'')+'" '+extra+'>';
 const order=()=>find(work.id);
 const pending=t=>t.state==='结果待查';
 const unissued=t=>['未出票','失败'].includes(t.state);
 const eligible=t=>['待出票','出票中'].includes(order().state)&&(work.query?pending(t):unissued(t)&&!work.issues.length&&!work.gaps[t.personId]?.length);
 function prepare(o,query,resume){
  if(!resume)sessions.clear();
  const saved=sessions.get(o.id+'|'+query);
  work=saved||{id:o.id,query,q:'',leg:'',view:query?'结果待查':'可办理',drafts:{},pnr:'',airlineNo:'',edited:false};
  sessions.set(o.id+'|'+query,work);
  work.issues=query?[]:M.blockers(o);
  work.gaps=Object.fromEntries(o.people.map(p=>[p.id,query?[]:M.docGaps(p,o)]));
  o.tickets.forEach(t=>{
   if(!eligible(t))return;
   const k=key(t),l=o.legs.find(l=>l.id===t.legId);
   if(work.drafts[k]?.prior===t.state&&work.drafts[k].at===t.checkedAt)return;
   work.drafts[k]={method:o.source==='BSP'?'BSP':o.source==='航司平台'?'航司平台':'其他',
     region:M.geo([l])==='国内'?'国内':'国际',ticketKind:M.orderType(o),issuedDate:M.businessDay(),airline:l.carrier||o.carrier,...t,prior:t.state,at:t.checkedAt,selected:false,state:'',
     pnr:t.pnr&&t.pnr!=='UNKNOWN'?t.pnr:(!l.additional?o.bookingPnr:'')||'',
     airlineNo:t.airlineNo||(!l.additional?o.bookingAirlineNo:'')||'',ticket:t.ticket||'',
     reason:t.reason||'',error:''};
  });
 }
 function summary(o){
  const issued=o.people.filter(p=>{const ts=o.tickets.filter(t=>t.personId===p.id);return ts.length&&ts.every(t=>t.state==='已出票');}).length;
  return '<div class="ais-summary"><div><strong>'+esc(o.id)+'</strong>'+tag(ctx.result(o).state)+line(o.customer+' · '+D.kinds(o),true)+line('内部团号 '+D.group(o),true)+'</div>'+ctx.facts([['本单名单',o.people.length+' 人'],['全部航段已出票',issued+' 人'],['结果待查',o.tickets.filter(t=>t.state==='结果待查').length+' 人段']])+'</div>';
 }
 function teamContext(o){
  if(o.onDemand)return ctx.facts([['供应商',o.purchase?.supplier||o.supplier||'待登记'],['采购航班',o.purchase?.flight||'待登记'],
   ['旅客名单',o.people.length+' / '+(o.requestedCount||o.people.length)+' 人'],['最晚出票时间',o.issueBy?.replace('T',' ')||o.ticketDeadline||'—']]);
  const s=M.seats.find(s=>s.id===o.seat),v=o.roster;
  return '<section class="ao-section ais-team"><div class="drawer-section-head ais-section-head"><h3 class="drawer-section-title">团队出票核对</h3><span class="ao-muted">'+(o.supplierConfirmed?'供应已确认':'供应待确认')+'</span></div>'+ctx.facts([['使用机位',s?.name||o.seatRequest||'未提供'],['名单版本','第'+v.sourceVersion+'版 · '+(v.accepted>=v.sourceVersion&&!v.pending?'已接收':v.claimed>=v.sourceVersion&&!v.pending?'待票务接收':'待核对')],['交名单期限',o.rosterDeadline||'协议未提供'],['出票期限',o.ticketDeadline||'协议未提供']])+'<div class="ais-team-actions">'+''+'</div></section>';
 }
 function row(t){
  const o=order(),p=o.people.find(p=>p.id===t.personId),l=o.legs.find(l=>l.id===t.legId),can=eligible(t),d=can?work.drafts[key(t)]:t;
  const gaps=unissued(t)?work.gaps[p.id]||[]:[];
  const control=(label,k,extra='')=>can?input(p.name+' '+l.flight+' '+label,k,d[k],work.query&&['pnr','airlineNo'].includes(k)&&t[k]&&t[k]!=='UNKNOWN'?'readonly':extra):line(d[k]||'—');
  const choose=(label,k,items)=>can?'<select aria-label="'+label+'" data-issue-field="'+k+'">'+options(items,d[k])+'</select>':line(d[k]||'—');
  return '<tr data-issue-key="'+esc(key(t))+'" data-current-state="'+esc(t.state)+'">'+
   '<td>'+(can?'<input type="checkbox" data-issue-select aria-label="选择 '+esc(p.name+' '+p.docNo+' '+l.flight)+'"'+(d.selected?' checked':'')+'>':'')+'</td>'+
   '<td>'+line(p.name+(p.english?' · '+p.english:''))+line(p.docNo||'证件待补',true)+'</td>'+
   '<td>'+line(l.flight+' · '+l.from+' → '+l.to)+line(l.date,true)+choose('票种','ticketKind',['散客票','团队票'])+choose('国内 / 国际 *','region',['国内','国际'])+'</td>'+
   '<td>'+control('订座编号','pnr')+'<span class="ao-muted">订座舱位</span>'+control('订座舱位代码','bookingCode','placeholder="如 Y / K"')+'</td><td>'+choose('出票方式','method',['BSP','航司平台','其他'])+control('航空公司','airline')+(d.method==='航司平台'?control('航空公司订单号 *','airlineNo','required placeholder="航空公司订单号 *"'):'')+(t.requestNo?line('原请求 '+t.requestNo,true):'')+'</td><td>'+control('票号','ticket','inputmode="numeric"')+control('出票日期','issuedDate','type="date"')+'</td>'+
   '<td>'+(can?'<select data-issue-field="state" aria-label="'+esc(p.name+' '+l.flight+' 本次结果')+'">'+options([['','选择实际结果'],'已出票','失败','结果待查'],d.state)+'</select>'+(t.state!=='未出票'?line('原结果：'+t.state,true):'')+'<div data-issue-reason'+(!d.state||d.state==='已出票'?' hidden':'')+'>'+input(p.name+' '+l.flight+' 失败或待查原因','reason',d.reason,'placeholder="失败 / 待查原因"')+'</div>'+(d.error?'<span class="ais-row-error">'+esc(d.error)+'</span>':''):tag(t.state)+gaps.map(g=>line(g,true)).join('')+(t.reason?line(t.reason,true):''))+'</td></tr>';
 }
 function visible(t){
  const o=order(),p=o.people.find(p=>p.id===t.personId),d=work.drafts[key(t)]||t;
  return (!work.leg||t.legId===work.leg)&&(!work.q||[p.name,p.english,p.docNo,t.ticket,d.ticket].join(' ').toLowerCase().includes(work.q.toLowerCase()))&&(work.view==='全部'||work.view==='可办理'&&eligible(t)||work.view===t.state);
 }
 function selection(){return order().tickets.filter(t=>visible(t)&&eligible(t)&&work.drafts[key(t)]?.selected);}
 function syncCount(){
  const ts=order().tickets,vis=ts.filter(visible),selected=selection(),all=root.querySelector('#ais-all'),count=root.querySelector('#ais-count');
  if(count)count.textContent='显示 '+vis.length+' 人段 · 已选 '+selected.length+' 人段';
  if(all){const can=vis.filter(eligible);all.disabled=!can.length;all.checked=!!can.length&&can.every(t=>work.drafts[key(t)].selected);all.indeterminate=can.some(t=>work.drafts[key(t)].selected)&&!all.checked;}
  const save=root.querySelector('[data-ais="save"]');if(save){save.disabled=!selected.length||selected.some(t=>!work.drafts[key(t)].state);save.textContent=(work.query?'保存查证结果':'保存出票结果')+(selected.length?'（'+selected.length+'）':'');}
 }
 function filterRows(){
  const ts=order().tickets;root.querySelectorAll('[data-issue-key]').forEach(r=>{r.hidden=!visible(ts.find(t=>key(t)===r.dataset.issueKey));});
  const empty=root.querySelector('#ais-empty');if(empty)empty.hidden=ts.some(visible);syncCount();
 }
 function candidates(o){
  const used=new Set(D.orders().flatMap(r=>r.tickets.map(t=>t.ticket)));
  return [...new Map(D.dailyRows().filter(r=>!used.has(r[4])&&(!r[0]||r[0]===o.id)&&(!r[1]||r[1]==='—'||r[1]===D.group(o))).map(r=>[r[4],r])).values()];
 }
 function bookingGroups(o){
  const available=o.tickets.filter(t=>eligible(t)&&!work.drafts[key(t)]?.ticket);
  const groups=new Map();
  for(const r of candidates(o).filter(r=>r[10]&&!Object.values(work.drafts).some(d=>d.ticket===r[4]))){
   const k=[r[10],r[11]].filter(Boolean).join(' · ');
   if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);
  }
  if(!available.length)return '';
  const pick=available.map(t=>[key(t),[o.people.find(p=>p.id===t.personId)?.name,o.legs.find(l=>l.id===t.legId)?.flight].join(' · ')]);
  return [...groups].map(([name,rows])=>'<details class="ac-panel ac-booking"><summary>按订座编号带入　'+esc(name)+'　'+rows.length+' 张</summary>'+
   '<div class="ac-head"><label><input type="checkbox" data-bsp-all> 全选已匹配旅客</label><span data-bsp-count></span></div>'+
   D.table(['选择','票号 / 国内国际','对应旅客及航班','票面价','税费','代理费 / 费率'],rows.map(r=>{
    const matched=available.filter(t=>o.people.find(p=>p.id===t.personId)?.name===r[8]&&o.legs.find(l=>l.id===t.legId)?.flight===r[9]);
    const match=matched.length===1?key(matched[0]):'';
    return ['<input type="checkbox" aria-label="选择票号 '+esc(r[4])+'" data-bsp-ticket="'+esc(r[4])+'" '+(match?'checked':'')+'>',
     esc(r[4])+'<small>'+esc([r[7],r[8]].filter(Boolean).join(' · '))+'</small>',
     '<select aria-label="对应旅客 '+esc(r[4])+'" data-bsp-target>'+options([['','选择旅客和航班'],...pick],match)+'</select>',D.fmt(r[12]),D.fmt(r[13]),esc([r[14],r[15]].filter(v=>v!=='').join(' / '))];
   }))+btn('带入所选客票','pick-group')+'</details>').join('');
 }
 function bookingCount(group){
  const boxes=[...group.querySelectorAll('[data-bsp-ticket]')],checked=boxes.filter(x=>x.checked);
  const all=group.querySelector('[data-bsp-all]'),n=boxes.filter(x=>x.closest('tr').querySelector('select').value).length;
  all.checked=!!n&&checked.length===n;all.indeterminate=!!checked.length&&checked.length<n;
  group.querySelector('[data-bsp-count]').textContent='已选 '+checked.length+' 张 · 待匹配 '+(boxes.length-n)+' 张';
  group.querySelector('[data-ais=pick-group]').disabled=!checked.length;
 }
 function applyDaily(t,r){
  const d=work.drafts[key(t)];
  Object.assign(d,{method:'BSP',airlineNo:'',ticket:r[4],issuedDate:r[5]||d.issuedDate,airline:r[6]||d.airline,region:r[7]||d.region,
   state:'已出票',selected:true,pnr:r[10]||d.pnr,daily:{ticket:r[4],route:r[11],fare:r[12],tax:r[13],agency:r[14],rate:r[15]}});
 }
 function dailyPicker(o){
  return '<div class="ad-strip"><label for="ais-daily">BSP 日报</label><input list="ais-choices" id="ais-daily" placeholder="票号 / 姓名 / 航班 / 航司"><datalist id="ais-choices">'+candidates(o).map(r=>'<option value="'+esc(r.slice(4).join(' · '))+'"></option>').join('')+'</datalist>'+btn('带入客票','pick')+btn('手工录入','manual')+'</div>'+bookingGroups(o);
 }
 function draw(){
  const o=order(),can=o.tickets.some(eligible),team=o.type==='团队票';
  const issues=work.issues.slice();
  const incomplete=new Set(o.tickets.filter(t=>unissued(t)&&work.gaps[t.personId]?.length).map(t=>t.personId));
  if(incomplete.size)issues.push(incomplete.size+' 名乘客证件资料不全，请在「乘客名单」补齐。');
  const views=[...((work.query?o.tickets.some(unissued):can)?['可办理']:[]),...(o.tickets.some(pending)?['结果待查']:[]),
   ...(o.tickets.some(t=>t.state==='失败')?['失败']:[]),...(o.tickets.some(t=>t.state==='已出票')?['已出票']:[]),'全部'];
  if(!views.includes(work.view)||work.view==='可办理'&&!can)work.view='全部';
  const tools='<div class="ais-filters"><input id="ais-search" aria-label="查找乘客或票号" placeholder="姓名 / 证件 / 票号" value="'+esc(work.q)+'"><select id="ais-leg" aria-label="筛选航段">'+options([['','全部航段'],...o.legs.map(l=>[l.id,l.flight+' · '+l.date])],work.leg)+'</select><select id="ais-view" aria-label="筛选出票记录">'+options(views,work.view)+'</select>'+btn('重置','reset')+'<span id="ais-count" class="ao-muted" aria-live="polite"></span></div>';
  const bulk=can&&!work.query?'<details class="ais-bulk"><summary>批量填写订座信息</summary><div><label>订座编号<input id="ais-pnr" value="'+esc(work.pnr)+'" placeholder="本批订座编号"></label><label>航司订单号<input id="ais-airline" value="'+esc(work.airlineNo)+'" placeholder="本批航司订单号"></label>'+btn('应用到已选','bulk')+'</div></details>':'';
  const table='<div class="table-wrap ais-table-wrap" tabindex="0" aria-label="出票结果表"><table class="ais-table"><colgroup><col class="ais-col-select"><col><col class="ais-col-flight"><col class="ais-col-pnr"><col class="ais-col-airline"><col class="ais-col-ticket"><col class="ais-col-result"></colgroup><thead><tr><th><input id="ais-all" type="checkbox" aria-label="选择当前筛选可办理记录"></th><th>乘客 / 证件</th><th>航班 / 票种 / 国内国际 *</th><th>订座编号</th><th>出票方式 / 航司</th><th>票号 / 出票日期</th><th>本次结果</th></tr></thead><tbody>'+o.tickets.map(row).join('')+'</tbody></table><div id="ais-empty" class="ao-empty" hidden>当前范围没有可办理记录</div></div>';
  const actionable=o.tickets.filter(eligible).length;
  const status=work.query?'仅查证原请求，未确认失败前请勿重复出票。':work.issues.length?'暂不能新出票':actionable?'可登记 '+actionable+' 人段':'暂无可登记的客票';
  const help=work.query||issues.length||!actionable?'<div class="ao-warning ais-conditions">'+line(status)+issues.map(s=>line(s)).join('')+'</div>':'';
  const result=ctx.result(o);
  const documents=result.valid&&window.AirDocumentUI?window.AirDocumentUI.orderSection(o):'';
  open(work.query?'查证出票结果':result.state==='出票中'?'出票处理':'办理出票',summary(o)+(o.onDemand?'<div class="ad-strip">出票前应付 '+D.fmt(o.purchase?.beforeIssue)+'　已付 '+D.fmt(o.paid||0)+'</div>':ctx.retailCheck?.(o)||'')+
    (team?teamContext(o):'')+help+'<section class="ais-results"><div class="drawer-section-head ais-section-head"><h3 class="drawer-section-title">'+
    (work.query?'待查客票':'客票结果')+'</h3><span class="ao-muted">'+(work.query?'按航司回执登记':can?'选择本次乘客和航段':'仅供核对')+'</span></div>'+
    (can&&!work.query?dailyPicker(o):'')+tools+bulk+table+'</section>'+documents,can?btn(work.query?'保存查证结果':'保存出票结果','save',true):'');
  root.querySelector('#ao-layer .drawer-modal').classList.add('ais-drawer','ad-wide');
  root.querySelector('#ao-layer-footer [data-ao="close"]').textContent='关闭';
  root.querySelectorAll('.ac-booking').forEach(bookingCount);
  ctx.layerDirty([...sessions.values()].some(x=>x.edited));filterRows();
 }
 function show(o,query=false,resume=false){
  query=o.tickets.some(pending)&&(query||!o.tickets.some(unissued));
  prepare(o,query,resume);draw();
 }
 function resume(){const o=order();show(o,work.query,true);}
 function changeView(v){
  const filter={q:work.q,leg:work.leg};
  const query=v==='结果待查';
  if(work.query!==query){prepare(order(),query,true);Object.assign(work,filter);work.view=v;draw();}
  else{work.view=v;filterRows();}
 }
 function save(){
  const o=order(),chosen=selection();let saved=0;
  for(const t of chosen){const d=work.drafts[key(t)],u={method:d.method,region:d.region,ticketKind:d.ticketKind,airline:d.airline,issuedDate:d.issuedDate,personId:t.personId,legId:t.legId,state:d.state,pnr:d.pnr,airlineNo:d.airlineNo,ticket:d.ticket,bookingCode:d.bookingCode||'',reason:d.state==='已出票'?'':d.reason||(d.state==='失败'?'供应商返回出票失败':'供应商回执尚未明确')};
   if(!u.state)continue;
   try{M.record(o,[u],'superadmin',ctx.getData().orders,work.query);if(d.daily&&d.daily.ticket===u.ticket&&u.method==='BSP')o.tickets.find(v=>key(v)===key(t)).daily=d.daily;d.selected=false;d.error='';saved++;}catch(e){d.error=e.message;}
  }
  if(saved){
   persist();
   // 原结算的金额和票号留档不变，退改及后续未提交批次读取最新出票记录。
   const B=window.AirBusiness,b=B.load(),source=b.orders.find(r=>r.id===o.id);
   if(source){
    source.tickets=B.copy(o.tickets);source.state=o.state;source.legs=B.copy(o.legs);source.people=B.copy(o.people);
    B.save(b);
   }
  }
  work.edited=chosen.length>saved;if(!o.tickets.some(eligible))work.view='全部';ctx.refresh();resume();
  toast('已保存 '+saved+' 人段'+(chosen.length>saved?' · 待核对 '+(chosen.length-saved)+' 人段':''));
 }
 root.addEventListener('click',e=>{const b=e.target.closest('[data-ais]');if(!b)return;e.preventDefault();try{
  switch(b.dataset.ais){
   case 'manual':root.querySelector('#ais-daily').value='';root.querySelector('[data-issue-key]:not([hidden]) [data-issue-field=ticket]')?.focus();break;
   case 'pick-group':{
    const o=order(),list=candidates(o),seen=new Set();
    const chosen=[...b.closest('details').querySelectorAll('[data-bsp-ticket]:checked')].map(x=>{
     const id=x.closest('tr').querySelector('select').value,t=o.tickets.find(v=>key(v)===id);
     if(!t||seen.has(id))throw Error('请为选中的票分别指定对应旅客和航段');
     seen.add(id);return [t,list.find(r=>r[4]===x.dataset.bspTicket)];
    });
    if(!chosen.length)throw Error('请先勾选本次出票范围');
    chosen.forEach(([t,r])=>applyDaily(t,r));work.q='';work.leg='';work.view='可办理';work.edited=true;draw();break;
   }
   case 'pick':{
    const o=order(),q=root.querySelector('#ais-daily').value.trim().toLowerCase();
    const rows=candidates(o).filter(r=>q&&r.slice(4).join(' · ').toLowerCase().includes(q));
    if(rows.length!==1)throw Error('请选择一条本单日报记录');
    const r=rows[0],sel=selection(),matches=o.tickets.filter(t=>eligible(t)&&o.people.some(p=>p.id===t.personId&&p.name===r[8])&&o.legs.some(l=>l.id===t.legId&&l.flight===r[9]));
    const t=sel.length===1?sel[0]:matches.length===1?matches[0]:null;
    if(!t)throw Error('请勾选本次对应的一位乘客和航段');
    applyDaily(t,r);
    work.edited=true;draw();break;
   }
   case 'save':save();break;
   case 'import':ctx.import(order(),resume);break;
   case 'reset':work.q='';work.leg='';work.view=work.query?'结果待查':'可办理';draw();break;
   case 'bulk':{const pnr=work.pnr.trim(),airlineNo=work.airlineNo.trim();if(!pnr&&!airlineNo){toast('填写本批订座编号或航司订单号');break;}selection().forEach(t=>Object.assign(work.drafts[key(t)],pnr?{pnr}:{},airlineNo?{airlineNo}:{}));work.edited=true;draw();toast('已更新 '+selection().length+' 人段的订座信息');break;}
  }
 }catch(err){ctx.error(err.message);}});
 root.addEventListener('input',e=>{const x=e.target;if(!work||!x.closest('.ais-drawer'))return;
  if(x.id==='ais-search'){work.q=x.value;filterRows();ctx.layerDirty([...sessions.values()].some(x=>x.edited));return;}
  if(x.id==='ais-pnr'){work.pnr=x.value;work.edited=true;}if(x.id==='ais-airline'){work.airlineNo=x.value;work.edited=true;}
  if(x.dataset.issueField){const d=work.drafts[x.closest('[data-issue-key]').dataset.issueKey];d[x.dataset.issueField]=x.value;d.error='';work.edited=true;}
  ctx.layerDirty([...sessions.values()].some(x=>x.edited));
 });
 root.addEventListener('change',e=>{const x=e.target;if(!work||!x.closest('.ais-drawer'))return;
  const group=x.closest('.ac-booking');
  if(group){
   if(x.hasAttribute('data-bsp-all'))group.querySelectorAll('[data-bsp-ticket]').forEach(el=>el.checked=!!el.closest('tr').querySelector('select').value&&x.checked);
   if(x.hasAttribute('data-bsp-target'))x.closest('tr').querySelector('input').checked=!!x.value;
   bookingCount(group);return;
  }
  if(x.id==='ais-leg'){work.leg=x.value;filterRows();}if(x.id==='ais-view'){changeView(x.value);return;}
  if(x.id==='ais-all'){order().tickets.filter(t=>visible(t)&&eligible(t)).forEach(t=>{work.drafts[key(t)].selected=x.checked;const tr=[...root.querySelectorAll('[data-issue-key]')].find(r=>r.dataset.issueKey===key(t));tr.querySelector('[data-issue-select]').checked=x.checked;});syncCount();}
  if(x.hasAttribute('data-issue-select')){work.drafts[x.closest('[data-issue-key]').dataset.issueKey].selected=x.checked;syncCount();}
  if(x.dataset.issueField){const d=work.drafts[x.closest('[data-issue-key]').dataset.issueKey];d[x.dataset.issueField]=x.value;if(x.dataset.issueField==='method'){draw();return;}}
  if(x.dataset.issueField==='state'){const d=work.drafts[x.closest('[data-issue-key]').dataset.issueKey];d.state=x.value;work.edited=true;d.selected=!!x.value;x.closest('tr').querySelector('[data-issue-select]').checked=d.selected;x.closest('td').querySelector('[data-issue-reason]').hidden=!x.value||x.value==='已出票';syncCount();}
  ctx.layerDirty([...sessions.values()].some(x=>x.edited));
 });
 return {show};
};
})();
