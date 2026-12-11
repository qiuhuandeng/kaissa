/* 在原订单、团期名单与出团准备中采用同一航次的办理结果。 */
(function(root){
'use strict';
const M=root.CaesarCruiseRooms,F=root.CaesarCruiseFulfillment,I=root.CaesarCruiseInventory,E=I.esc;
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search);
let scheduleConfig,rosterView='people',currentScope,currentOrderScope;
const text=(id,t)=>{if($(id))$(id).textContent=t;};
const sub=t=>'<span class="table-cell-sub">'+E(t)+'</span>';
const link=(url,t)=>'<a class="cf-action" href="'+E(url)+'">'+E(t)+'</a>';
const button=(action,id,t)=>'<button type="button" class="cf-action" data-cf-'+action+'="'+E(id)+'">'+E(t)+'</button>';
const table=(heads,rows)=>'<div class="table-wrap"><table><thead><tr>'+heads.map(h=>'<th>'+E(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function scheduleScope(c){return F.scope({voyage:params.get('voyage'),schedule:params.get('scheduleNo')||c.summary.code,product:params.get('cruiseProduct'),...(c.fulfillmentState||{})});}
function center(c,page,extra={}){const q=new URLSearchParams({voyage:c.voyage,returnTo:location.href,...(c.schedule?{scheduleNo:c.schedule}:{}),...(c.order?{orderNo:c.order}:{}),...extra});return '../cruise/'+page+'.html?'+q;}
function scheduleUrl(g,tab='roster'){return '../tour/schedules-detail.html?'+new URLSearchParams({type:'cruise',voyage:g.voyage,scheduleNo:g.schedule,tab});}
function orderUrl(g){return '../sales/orders-detail.html?'+new URLSearchParams({type:'cruise',orderNo:g.order,voyage:g.voyage,scheduleNo:g.schedule});}
function status(s,c){return F.readiness(s,c);}
function personFacts(s,c,p){const g=M.groupOf(s,c.voyage,p),t=F.travel(s,p.id),ms=M.manifestStatus(s,c.voyage,[p.id]);const sale=F.storedOrders().find(o=>o.orderNo===g.order);return [['订单',g.order],['邮轮团期',g.schedule],['船方航次',g.voyage],['姓名',p.name||'待补'],['客人编号',p.id],['英文姓名',[p.surname,p.given].filter(Boolean).join(' ')||'待补'],['出生日期',p.birth||'待补'],['国籍',p.nationality||'待补'],['护照',p.passport||'待补'],['有效期',p.expiry||'待补'],['资料缺口',M.missing(p,c.end).join('、')||'已齐'],['舱型／房号',g.cabin+' / '+(g.room||'待分房')],['同舱客人',g.members.map(id=>s.people.find(x=>x.id===id).name||'姓名待补').join('、')],['特殊需求',[p.preferences.join('、'),p.preferenceText,p.diet,p.allergy].filter(Boolean).join(' / ')],['下单备注',(sale?F.orderRemark(sale):g.orderRemark)||'—'],['船方名单',ms.text],['船票／值机',(t.ticket||'待回传')+' / '+t.checkin],['实际登船',t.boarding]];}
const facts=items=>'<div class="description-grid cf-facts">'+items.map(([k,v])=>'<div class="description-item"><div class="description-label">'+E(k)+'</div><div class="description-value">'+E(v)+'</div></div>').join('')+'</div>';
function canAssignRoom(c){return F.canEditTravel(c)&&!['完成','取消'].includes(c.state);}
function roomAction(c,g){return button(canAssignRoom(c)?'room':'room-view',g.id,canAssignRoom(c)?(g.room?'换房':'分房'):'分房记录');}
function roomSection(title,body){return '<section class="cf-room-section"><div class="drawer-section-head"><h3 class="drawer-section-title">'+title+'</h3></div>'+body+'</section>';}
function roomDrawer(id,viewOnly=false){
 const s=M.read(),c=scheduleScope(scheduleConfig),g=c?.groups.find(g=>g.id===id);if(!g)return;
 let drawer=$('cfRoomDrawer');
 if(!drawer){
  document.body.insertAdjacentHTML('beforeend','<div id="cfRoomDrawer" class="modal-overlay drawer-overlay" hidden aria-hidden="true"><section class="modal drawer-modal drawer-md cf-room-drawer" role="dialog" aria-modal="true" aria-labelledby="cfRoomTitle"><div class="modal-header"><h2 id="cfRoomTitle" class="modal-title"></h2><button class="modal-close" type="button" data-cf-room-close aria-label="关闭">×</button></div><div id="cfRoomBody" class="modal-body"></div><div class="modal-footer"><button class="btn btn-secondary" type="button" data-cf-room-close>关闭</button><button id="cfRoomSave" class="btn btn-primary" type="button">确认分房</button></div></section></div>');
  drawer=$('cfRoomDrawer');drawer.addEventListener('click',e=>{if(e.target===drawer)root.caesarUI.closeLayer(drawer);});
 }
 const editable=!viewOnly&&canAssignRoom(c),people=g.members.map(id=>s.people.find(p=>p.id===id));
 const title=editable?(g.room?'换房':'分房'):'同舱安排';drawer.querySelector('.drawer-modal').dataset.drawerTitleFixed=title;text('cfRoomTitle',title);
 const summary='<div class="readonly-summary cf-room-summary"><strong>'+E(people.map(p=>p.name||'姓名待补').join('、'))+'</strong><div>'+E(g.schedule)+' · '+E(g.order)+'</div><div class="cf-room-summary-values"><span>已订舱型 <b>'+E(g.cabin)+'</b></span><span>入住 <b>'+g.members.length+'</b> 人</span><span>当前房号 <b>'+E(g.room||'待分房')+'</b></span></div></div>';
 const preferences=people.map(p=>'<div class="cf-room-preference"><strong>'+E(p.name||'姓名待补')+'</strong><span>'+E([...p.preferences,p.preferenceText].filter(Boolean).join('、')||'无特殊偏好')+'</span></div>').join('');
 const rooms=s.rooms.filter(r=>r.voyage===c.voyage&&r.cabin===g.cabin);
 const suggested=g.room||(editable?M.suggest(s,c.voyage).find(r=>r.id===g.id)?.room:'')||'';
 const options='<option value="">暂不分房</option>'+rooms.map(r=>{const error=M.roomError(s,g,r.no);return '<option value="'+E(r.no)+'"'+(r.no===suggested?' selected':'')+(error?' disabled':'')+'>'+E(r.no+' · '+r.deck+'层 · 最多'+r.capacity+'人'+(r.accessible?' · 无障碍':'')+(r.quiet?' · 远离电梯':'')+(error?' · '+error:''))+'</option>';}).join('');
 const fields=editable?roomSection('舱房安排','<div id="cfRoomError" class="text-danger" role="alert" hidden></div><label class="form-group"><span class="form-label">船方房号</span><select id="cfRoomNumber" class="form-control">'+options+'</select></label><label class="form-group"><span class="form-label">分配／变更原因</span><input id="cfRoomReason" class="form-control" value="本团舱房安排"></label>'):'';
 const history=s.history.filter(h=>h.voyage===c.voyage&&h.object===g.label);
 $('cfRoomBody').innerHTML=summary+roomSection('客人偏好',preferences)+fields+roomSection('分房及换房记录',history.length?'<ol class="cf-room-history">'+history.map(h=>'<li><time>'+E(h.at)+'</time><span>'+E(h.text)+'</span></li>').join('')+'</ol>':'<p class="text-muted">暂无分房记录</p>');
 $('cfRoomSave').hidden=!editable;
 if(editable){
  const syncAction=()=>text('cfRoomSave',$('cfRoomNumber').value?(g.room?'确认换房':'确认分房'):'确认调整');syncAction();$('cfRoomNumber').onchange=syncAction;
  $('cfRoomSave').onclick=()=>{
   const latest=M.read(),scope=scheduleScope(scheduleConfig),group=scope?.groups.find(x=>x.id===id);
   try{
    if(!group)throw Error('同舱组不在当前团期，请重新核对名单');
    if(!canAssignRoom(scope))throw Error('航次或本团已结束，仅保留查看');
    const changed=M.assign(latest,id,$('cfRoomNumber').value,$('cfRoomReason').value.trim()||'本团舱房安排');
    if(changed)M.write(latest);
    renderRoster(scheduleConfig);renderPreparation(scheduleConfig);root.caesarUI.closeLayer(drawer);
    root.caesarUI.toast(changed?'本团房号安排已保存':'房号安排未变更');
   }catch(error){text('cfRoomError',error.message);$('cfRoomError').hidden=false;}
  };
 }
 root.caesarUI.openLayer(drawer);
}
function personDrawer(id,orderMode=false){const s=M.read(),c=orderMode?currentOrderScope:currentScope,p=s.people.find(p=>p.id===id);if(!c||!F.guests(s,c).some(x=>x.id===id))return;
 const drawer=$(orderMode?'travelerDrawer':'rosterHandleDrawer');if(!drawer)return;drawer.classList.add('cf-readonly');
 drawer.querySelector('.modal-title').textContent='游客资料 · '+(p.name||'姓名待补');
 const g=M.groupOf(s,c.voyage,p);
 drawer.querySelector('.modal-body').innerHTML=facts(personFacts(s,c,p))+'<div class="cf-related">'+link(center(c,'passenger-manifests',{person:id}),'维护航次资料')+(orderMode?link(center(c,'room-assignments',{group:g.id}),'查看同舱安排'):button('room-view',g.id,'查看同舱安排'))+link(scheduleUrl(g,'files'),'查看出团准备')+'</div>';
 drawer.querySelectorAll('.modal-footer button').forEach(b=>{if(!b.matches('[data-close-modal],[data-close-roster-handle]')&&b.id)b.hidden=true;});
 root.caesarUI.openLayer(drawer);
}
function renderRoster(config){if(config.typeKey!=='cruise')return false;const c=scheduleScope(config);if(!c)return false;scheduleConfig=config;currentScope=c;$('tab-roster').dataset.cfRoster='';const s=M.read(),ps=F.guests(s,c),r=status(s,c);
 const filter=$('rosterFilterSelect').value||'all';let select=$('cruiseRosterView');if(!select){select=document.createElement('select');select.id='cruiseRosterView';select.className='form-control schedule-roster-filter-select';select.setAttribute('aria-label','名单查看方式');select.innerHTML='<option value="people">按游客查看</option><option value="cabins">按舱房查看</option>';$('rosterFilterSelect').before(select);}select.value=rosterView;
 text('rosterTableTitle','本团邮轮名单');
 const summary=$('rosterTableHint');summary.classList.add('cf-roster-summary');
 summary.innerHTML='<span>'+E(c.schedule)+' · '+r.people+'人 / '+r.rooms+'间</span><span>已分房 <strong>'+r.assigned+'</strong> 间</span><span>待分房 <strong>'+Math.max(0,r.rooms-r.assigned)+'</strong> 间</span>';
 text('rosterAllOption','全部 '+ps.length+'人');text('rosterDocOption','资料已齐 '+(ps.length-r.missing)+'人');text('rosterProgressOption','资料待补 '+r.missing+'人');text('rosterSpecialOption','特殊需求');$('rosterInsuranceOption').hidden=true;
 text('openRosterImport','航次名单');$('rosterExportActions').innerHTML='<button class="dropdown-item" data-cf-export="manifest">导出本团名单</button><button class="dropdown-item" data-cf-export="rooms">导出本团分房表</button><button class="dropdown-item" data-cf-export="passports">下载本团护照</button>';
 const rows=rosterView==='cabins'?c.groups.map(g=>[E(g.label)+sub(g.cabin),E(g.members.map(id=>s.people.find(p=>p.id===id).name||'姓名待补').join('、')),E(g.room||'待分房'),E(g.order),'<div class="cf-row-actions">'+button('room-view',g.id,'详情')+(canAssignRoom(c)?roomAction(c,g):'')+'</div>']):ps.filter(p=>filter==='doc'?!M.missing(p,c.end).length:filter==='progress'?M.missing(p,c.end).length:filter==='special'?p.preferences.length||p.diet!=='无':true).map(p=>{const g=M.groupOf(s,c.voyage,p),t=F.travel(s,p.id);return [E(p.name||'姓名待补'),link(orderUrl(g),g.order),E(p.passport||'待补')+sub(M.missing(p,c.end).join('、')||'资料已齐'),E(g.cabin+' / '+(g.room||'待分房')),E(t.ticket||'船票待回传')+sub('值机'+t.checkin),E(t.boarding),'<div class="cf-row-actions">'+button('person',p.id,'详情')+roomAction(c,g)+'</div>'];});
 const heads=rosterView==='cabins'?['同舱组／舱型','入住客人','船方房号','订单','操作']:['客人','订单','证件资料','舱型／房号','船票／值机','登船结果','操作'];
 const rosterTable=$('rosterHead').closest('table');rosterTable.classList.add('cf-roster-table');rosterTable.querySelector('colgroup')?.remove();
 const cols=rosterView==='cabins'?['group','guest','room','order','actions']:['guest','order','documents','room','ticket','boarding','actions'];
 rosterTable.insertAdjacentHTML('afterbegin','<colgroup>'+cols.map(name=>'<col class="cf-col-'+name+'">').join('')+'</colgroup>');
 $('rosterHead').innerHTML='<tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr>';$('rosterRows').innerHTML=rows.length?rows.map(row=>'<tr>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+heads.length+'" class="table-empty">本团暂无已接收名单，可从航次名单接收已确认订单。</td></tr>';
 return true;
}
function renderPreparation(config){if(config.typeKey!=='cruise')return;const c=scheduleScope(config),s=M.read();
 const noticeStatus=c?(root.CaesarCruiseGroupNotice?.scopeSummary(s,c)||'按分团查阅'):'待关联航次';
 const noticeCheck=$('guestNoticePreparationRow');if(noticeCheck){
  noticeCheck.innerHTML='<td>游客通知</td><td>'+E(noticeStatus)+'</td><td>按分团发布至客户订单</td><td>'+(c?link(center(c,'service-groups'),'查看分团通知'):'—')+'</td>';
 }
 const noticeFile=$('cruiseGroupNoticeFileRow');if(noticeFile)noticeFile.cells[1].textContent=noticeStatus;
 if(!c)return;currentScope=c;const r=status(s,c),body=document.querySelector('#tab-files .schedule-file-table tbody');if(!body)return;
 // Keep the original leader dispatch, notification and handover entries; update the two relevant checks.
 if(!body.dataset.cf){body.querySelector('tr')?.remove();body.querySelector('tr')?.remove();body.dataset.cf='1';}
 body.querySelectorAll('[data-cf-preparation]').forEach(e=>e.remove());
 const assigned=kind=>new Set(s.teams.filter(t=>t.voyage===c.voyage&&t.kind===kind).flatMap(t=>t.members).filter(id=>c.groups.some(g=>g.members.includes(id)))).size;
 const groupStatus='分团 '+assigned('tour')+'/'+r.people+'人 · 分领队 '+assigned('leader')+'/'+r.people+'人';
 const rows=[['名单资料',r.missing?r.missing+'人待补':'资料已齐',r.people+'人；船方名单：'+r.manifest.text+(r.manifest.changed?' '+r.manifest.changed+'人':''),link(center(c,'passenger-manifests'),'航次名单')],['舱房安排',r.assigned+'/'+r.rooms+'间已分房',c.voyage,link(center(c,'room-assignments'),'房号管理')],['船票与值机',r.tickets+'/'+r.people+'人有船票','已值机／不适用 '+r.checkin+'人；已登船 '+r.boarded+'人；未登船 '+r.notBoarded+'人',button('execution','','出团核对')]];
 rows.splice(2,0,['本团分组',groupStatus,'船方航次 '+c.voyage,link(center(c,'service-groups'),'分团与领队')]);
 if(r.changes.length)rows.push(['订单变更','名单待核',r.changes.map(x=>x.order+' '+x.text).join('；'),link(center(c,'passenger-manifests',{action:'receive'}),'核对订单')]);
 body.insertAdjacentHTML('afterbegin',rows.map(row=>'<tr data-cf-preparation>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join(''));
 // Existing document rows point to the current voyage result, without creating a second editable list.
 const fileRows=$('fileRows');if(fileRows){[[0,'邮轮船票',r.tickets+'/'+r.people+'人',button('execution','','核对船票')],[1,'登船名单',r.manifest.text,link(center(c,'passenger-manifests'),'查看名单')],[3,'舱房分配表',r.assigned+'/'+r.rooms+'间',link(center(c,'room-assignments'),'查看分房')]].forEach(([i,name,t,act])=>{const tr=fileRows.querySelector('[data-file-index="'+i+'"]');if(tr)tr.innerHTML='<td>'+name+'</td><td>'+E(t)+'</td><td>采用当前航次安排</td><td>'+act+'</td><td>—</td>';});}
 text('handoffSummary','本团 '+r.people+'人 / '+r.rooms+'间；名单'+r.manifest.text+'，船票'+r.tickets+'/'+r.people+'人');
 const pack=$('handoffOwner')?.closest('.description-grid');if(pack){pack.children[2].querySelector('.description-value').textContent=r.people+'人；'+r.missing+'人资料待补';}
}
function ensureExecutionDrawer(){if($('cfExecutionDrawer'))return;document.body.insertAdjacentHTML('beforeend','<div id="cfExecutionDrawer" class="modal-overlay drawer-overlay" hidden aria-hidden="true"><section class="modal drawer-modal drawer-xl cf-execution-drawer" role="dialog" aria-modal="true"><div class="modal-header"><h2 class="modal-title">本团出团核对</h2><button class="modal-close" data-cf-close aria-label="关闭">×</button></div><div class="modal-body" id="cfExecutionBody"></div><div class="modal-footer"><button class="btn btn-secondary" data-cf-close>关闭</button><button id="cfTravelSave" class="btn btn-primary" hidden>保存办理结果</button></div></section></div>');}
function execution(id){const s=M.read(),c=currentScope;ensureExecutionDrawer();const ps=F.guests(s,c);$('cfTravelSave').hidden=!id;
 if(!id){$('cfExecutionBody').innerHTML=table(['客人／订单','资料／房号','船票号','值机','实际登船','操作'],ps.map(p=>{const g=M.groupOf(s,c.voyage,p),t=F.travel(s,p.id);return [E(p.name||'姓名待补')+sub(g.order),E(M.missing(p,c.end).join('、')||'资料已齐')+sub(g.room||'待分房'),E(t.ticket||'待回传'),E(t.checkin),E(t.boarding)+sub(t.note),button('travel',p.id,!F.canEditTravel(c)?'查看':'办理')];}));}
 else{const p=ps.find(x=>x.id===id);if(!p)return;const t=F.travel(s,id),field=(label,key,choices)=>'<label class="form-group"><span class="form-label">'+label+'</span>'+(choices?'<select class="form-control" data-cf-field="'+key+'">'+choices.map(x=>'<option'+(t[key]===x?' selected':'')+'>'+x+'</option>').join('')+'</select>':'<input class="form-control" data-cf-field="'+key+'" value="'+E(t[key])+'">')+'</label>';
 $('cfExecutionBody').innerHTML='<div class="cf-related">'+button('execution','','返回核对')+'</div>'+facts([['客人',p.name||'姓名待补'],['订单',M.groupOf(s,c.voyage,p).order],['船方名单',M.manifestStatus(s,c.voyage,[id]).text],['资料缺口',M.missing(p,c.end).join('、')||'已齐']])+'<div class="form-grid">'+field('船方船票号','ticket')+field('在线值机','checkin',['待办理','已办理','不适用'])+field('实际登船','boarding',['待登船','已登船','未登船'])+field('办理依据／异常说明','note')+'</div><div class="cf-history">'+(s.history.filter(h=>h.voyage===c.voyage&&h.object===(p.name||id)&&h.text.startsWith('船票')).map(h=>'<p>'+E(h.at+' '+h.text)+'</p>').join('')||'暂无办理记录')+'</div>';
 $('cfTravelSave').hidden=!F.canEditTravel(c);$('cfTravelSave').onclick=()=>{const data=Object.fromEntries([...document.querySelectorAll('[data-cf-field]')].map(e=>[e.dataset.cfField,e.value]));F.saveTravel(s,c,id,data);M.write(s);renderRoster(scheduleConfig);renderPreparation(scheduleConfig);execution();};if(!F.canEditTravel(c))document.querySelectorAll('[data-cf-field]').forEach(e=>e.disabled=true);}
 root.caesarUI.openLayer($('cfExecutionDrawer'));
}
function exportGroup(rooms=false){const s=M.read(),c=currentScope,keys=rooms?['order','schedule','name','cabin','room']:M.fields.map(f=>f[0]),grid=M.exportGrid(s,c.voyage,F.guests(s,c).map(p=>p.id),keys),blob=new Blob([root.CaesarCruiseRoster.csv(grid)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=c.schedule+(rooms?'-分房表':'-名单')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function downloadPassports(){
 const s=M.read(),c=currentScope;
 try{
  const {count,missing}=await root.CaesarCruisePassportFiles.download(F.guests(s,c),c.schedule);
  root.caesarUI.toast(`已下载 ${count} 位客人的护照${missing?'，'+missing+' 位暂无可下载附件':''}`);
 }catch(error){root.caesarUI.toast(error.message);}
}
function orderScope(){const s=M.read(),order=params.get('orderNo'),stored=F.storedOrders().find(o=>o.orderNo===order);return F.scope({order,voyage:params.get('voyage')||stored?.cruiseBookingDetails?.supply?.voyage});}
function prepareOrder(config){if(config.productType!=='邮轮')return;const c=orderScope();if(!c)return;const s=M.read(),ps=F.guests(s,c),voy=I.read().voyages.find(v=>v.id===c.voyage);config.travelers.rows=ps.map(p=>[p.name||'姓名待补',p.passport||'待补',[p.surname,p.given].filter(Boolean).join(' '),'成人',M.groupOf(s,c.voyage,p).cabin+' / '+(M.groupOf(s,c.voyage,p).room||'待分房'),['已接收','tag tag-blue']]);config.travelers.head=['乘客','证件','英文姓名','类型','舱型／房号','状态'];config.travelers.summary=ps.length+'人已进入航次名单';config.travelers.statuses=[];config.meta=c.voyage+' / '+(voy?.date||'')+' 开航';config.snapshot=config.snapshot.map(([k,v])=>/航次编号/.test(k)?[k,c.voyage]:/登船\/离船/.test(k)?[k,voy.date+' / '+voy.back]:[k,v]);}
function renderOrder(){if(params.get('type')!=='cruise'&&root.OrderTravelerContext?.config.productType!=='邮轮')return;const c=orderScope();if(!c||!$('travelerTableRows'))return;currentOrderScope=c;const s=M.read(),ps=F.guests(s,c);const head=$('travelerTableHead'),t=head.closest('table');t.querySelector('colgroup')?.remove();t.classList.add('cf-order-table');head.innerHTML='<tr><th>客人</th><th>证件资料</th><th>舱型／房号</th><th>船方名单</th><th>登船结果</th><th>操作</th></tr>';
 $('travelerTableRows').innerHTML=ps.length?ps.map(p=>{const g=M.groupOf(s,c.voyage,p),tr=F.travel(s,p.id);return '<tr><td>'+E(p.name||'姓名待补')+'</td><td>'+E(p.passport||'待补')+sub(M.missing(p,c.end).join('、')||'资料已齐')+'</td><td>'+E(g.cabin+' / '+(g.room||'待分房'))+'</td><td>'+E(M.manifestStatus(s,c.voyage,[p.id]).text)+'</td><td>'+E(tr.boarding)+'</td><td>'+button('order-person',p.id,'详情')+'</td></tr>';}).join(''):'<tr><td colspan="6">尚未接收为航次名单；订单确认后在航次名单核对接收。</td></tr>';
 let links=$('cfOrderLinks');if(!links){links=document.createElement('div');links.id='cfOrderLinks';links.className='cf-related';t.closest('.table-wrap').before(links);}links.innerHTML=link(center(c,'passenger-manifests',{action:ps.length?'':'receive'}),'本单航次名单')+(c.groups[0]?link(scheduleUrl(c.groups[0],'files'),'本团出团准备'):'');
}
document.addEventListener('change',e=>{if(!currentScope)return;if(e.target.id==='cruiseRosterView'||e.target.id==='rosterFilterSelect'){e.stopImmediatePropagation();if(e.target.id==='cruiseRosterView')rosterView=e.target.value;renderRoster(scheduleConfig);}},true);
document.addEventListener('click',e=>{const b=e.target.closest('[data-cf-person],[data-cf-order-person],[data-cf-execution],[data-cf-travel],[data-cf-close],[data-cf-export]');if(b){e.preventDefault();e.stopImmediatePropagation();if(b.hasAttribute('data-cf-person'))personDrawer(b.dataset.cfPerson);else if(b.hasAttribute('data-cf-order-person'))personDrawer(b.dataset.cfOrderPerson,true);else if(b.hasAttribute('data-cf-execution'))execution();else if(b.hasAttribute('data-cf-travel'))execution(b.dataset.cfTravel);else if(b.dataset.cfExport==='passports'){root.CaesarActionMenus?.close(false);void downloadPassports();}else if(b.hasAttribute('data-cf-export'))exportGroup(b.dataset.cfExport==='rooms');else root.caesarUI.closeLayer($('cfExecutionDrawer'));return;}
 const roomButton=e.target.closest('[data-cf-room],[data-cf-room-view],[data-cf-room-close]');if(roomButton){e.preventDefault();e.stopImmediatePropagation();if(roomButton.hasAttribute('data-cf-room-close'))root.caesarUI.closeLayer($('cfRoomDrawer'));else{if($('rosterHandleDrawer')?.classList.contains('show'))root.caesarUI.closeLayer($('rosterHandleDrawer'));roomDrawer(roomButton.dataset.cfRoom||roomButton.dataset.cfRoomView,roomButton.hasAttribute('data-cf-room-view'));}return;}
 if(currentScope&&e.target.closest('#openRosterImport')){e.preventDefault();e.stopImmediatePropagation();location.href=center(currentScope,'passenger-manifests');}
 if(currentOrderScope&&e.target.closest('[data-open-drawer="travelerDrawer"]')){e.preventDefault();e.stopImmediatePropagation();const p=F.guests(M.read(),currentOrderScope)[0];if(p)personDrawer(p.id,true);else location.href=center(currentOrderScope,'passenger-manifests',{action:'receive'});}
},true);
root.CaesarCruiseFulfillmentUI={renderRoster,renderPreparation,prepareOrder,renderOrder};
document.addEventListener('DOMContentLoaded',renderOrder);window.addEventListener('pageshow',()=>{renderOrder();if(scheduleConfig){renderRoster(scheduleConfig);renderPreparation(scheduleConfig);}});
})(window);
