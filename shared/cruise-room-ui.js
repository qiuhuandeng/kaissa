(function(){
'use strict';
const M=window.CaesarCruiseRooms,I=window.CaesarCruiseInventory,R=window.CaesarCruiseResources,L=window.CaesarCruiseRoster,X=window.AirOrdersExcel;
const host=document.getElementById('cruiseRoomPage');if(!host)return;
const pageKind=document.body.dataset.cruiseRooms,E=I.esc,F=window.CaesarCruiseFulfillment,params=new URLSearchParams(location.search);
const groupImport=window.CaesarCruiseGroupImport;
let kind=pageKind==='rooms'&&params.get('view')==='preferences'?'preferences':pageKind;
let scheduleScope=params.get('scheduleNo')||'',orderScope=params.get('orderNo')||'';
const back=(()=>{try{const u=new URL(params.get('returnTo')||'',location.href);return params.get('returnTo')&&u.origin===location.origin&&/\/(schedules|schedules-detail|orders-detail|schedule-orders-detail)\.html$/.test(u.pathname)?u.href:'';}catch(_){return '';}})();
let s=M.read(),vs=I.read().voyages,vid=new URLSearchParams(location.search).get('voyage')||s.activeVoyage||M.V,tab='',q='',filter='',layer,draft,form='',dirty=false,priorFocus,batch,stage=0,importFilter='',exportIds=[],exportKeys=[],exportTemplate='voyage';
let shipScope=pageKind==='manifest'?params.get('ship')||'':'';
let groupView='',pendingIds=[],memberView='pending',memberQuery='',assignmentEntry=false,teamNewDraft,teamInfoOpen=true;
let tourBatch;
if(vid==='all'&&pageKind==='manifest')vid='';
else if(!vs.some(v=>v.id===vid&&(!shipScope||v.ship===shipScope)))vid=shipScope?'':vs[0]?.id||'';
if(vid){s.activeVoyage=vid;M.write(s);}
const v=()=>vs.find(v=>v.id===vid),shipName=ship=>R.ships.find(x=>x.id===ship)?.name||ship;
const titleFor=voyage=>voyage?`${shipName(voyage.ship)} · ${voyage.date}`:'';
const vTitle=()=>titleFor(v()),editable=()=>!!v()&&!['完成','取消'].includes(v().status);
const missingFor=p=>M.missing(p,vs.find(x=>x.id===guestGroup(p)?.voyage)?.back);
const cabinData=()=>M.cabinDefinitions(vid)||[];
const cabinCodes=()=>cabinData().map(c=>c.code);
const voyagesInScope=()=>vs.filter(x=>vid?x.id===vid:!shipScope||x.ship===shipScope);
const allGroups=()=>{const voyageIds=new Set(voyagesInScope().map(x=>x.id));return s.groups.filter(g=>voyageIds.has(g.voyage));};
const groups=()=>allGroups().filter(g=>(!scheduleScope||g.schedule===scheduleScope)&&(!orderScope||g.order===orderScope));
const allPeople=()=>s.people.filter(p=>allGroups().some(g=>g.members.includes(p.id)));
const people=()=>{const ids=new Set(groups().flatMap(g=>g.members));return s.people.filter(p=>ids.has(p.id));};
const guestGroup=p=>allGroups().find(g=>g.members.includes(p.id));
const person=id=>s.people.find(p=>p.id===id),group=id=>s.groups.find(g=>g.id===id),names=g=>g.members.map(id=>person(id)?.name||'姓名待补').join('、');
let orderRemarks=new Map();
const saleRemark=g=>orderRemarks.has(g.order)?orderRemarks.get(g.order):g.orderRemark||'';
const preferencesFor=p=>[...(p.preferences||[]),p.preferenceText].filter(Boolean).join('、');
const sub=t=>`<span class="crp-sub">${E(t)}</span>`,btn=(a,t,id='',cls='crp-link')=>`<button type="button" class="${cls}" data-rm="${a}" data-id="${E(id)}">${E(t)}</button>`,link=(url,t)=>`<a class="crp-link" href="${E(url)}">${E(t)}</a>`;
const options=(arr,val)=>arr.map(x=>{const [id,t]=Array.isArray(x)?x:[x,x];return `<option value="${E(id)}"${String(id)===String(val)?' selected':''}>${E(t)}</option>`;}).join('');
const field=(name,key,val,type='text',choices)=>`<label class="crp-field"><span>${E(name)}</span>${choices?`<select data-field="${key}">${options(choices,val)}</select>`:type==='textarea'?`<textarea data-field="${key}">${E(val)}</textarea>`:`<input data-field="${key}" type="${type}" value="${E(val??'')}">`}</label>`;
const grid=b=>'<div class="crp-grid">'+b+'</div>',section=(t,b)=>`<section class="crp-section"><div class="drawer-section-head"><h3 class="drawer-section-title">${E(t)}</h3></div>${b}</section>`;
const check=(t,attr,id,checked)=>`<label class="crm-check"><input type="checkbox" ${attr}="${E(id)}"${checked?' checked':''}>${E(t)}</label>`;
const tabs=(items,current,attr='tab')=>'<div class="crp-tabs" role="tablist">'+items.map(x=>{const [id,label,count]=Array.isArray(x)?x:[x,x];return `<button role="tab" type="button" aria-selected="${id===current}" class="${id===current?'active':''}" data-${attr}="${E(id)}">${E(label)}${count==null?'':`<small>${count}</small>`}</button>`;}).join('')+'</div>';
function table(head,rows,widths=[],min=850){return `<div class="crp-scroll"><table class="crp-table" style="min-width:${min}px"><colgroup>${head.map((_,i)=>'<col'+(widths[i]?' style="width:'+widths[i]+'px"':'')+'>').join('')}</colgroup><thead><tr>${head.map(t=>`<th${t==='操作'?' class="crp-actions"':''}>${t}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(row=>'<tr>'+row.map((cell,i)=>`<td${head[i]==='操作'?' class="crp-actions"':''}>${cell}</td>`).join('')+'</tr>').join(''):`<tr><td class="crp-empty" colspan="${head.length}">暂无匹配记录</td></tr>`}</tbody></table></div>`;}
const badge=(t,ok=false)=>`<span class="crp-badge ${ok?'done':'warn'}">${E(t)}</span>`;
const history=rows=>rows.length?'<ol class="crp-history">'+rows.map(r=>`<li><time>${E(r.at)}</time><span>${E(r.object||'')} ${E(r.text)}</span></li>`).join('')+'</ol>':'<p class="crp-note">暂无变更记录</p>';
function toast(t){document.querySelector('.crm-toast')?.remove();const n=document.createElement('div');n.className='crp-toast crm-toast';n.setAttribute('role','status');n.textContent=t;document.body.append(n);setTimeout(()=>n.remove(),4000);}
function error(e){const body=layer?.querySelector('.crp-body');if(!body)return toast(e.message||e);body.querySelector('.crp-error')?.remove();const n=document.createElement('div');n.className='crp-error';n.setAttribute('role','alert');n.textContent=e.message||e;body.prepend(n);body.scrollTop=0;}
function open(title,body,footer){if(!layer)priorFocus=document.activeElement;layer?.remove();layer=document.createElement('div');layer.className='crp-layer crm-layer';layer.innerHTML=`<aside class="crp-drawer" role="dialog" aria-modal="true" aria-labelledby="crmTitle"><header class="crp-head"><h2 id="crmTitle">${E(title)}</h2>${btn('close','×','','crp-close')}</header><div class="crp-body">${body}</div><footer class="crp-foot">${footer||btn('close','关闭','','crp-btn')}</footer></aside>`;document.body.append(layer);host.inert=true;document.body.style.overflow='hidden';layer.querySelector('.crp-close').setAttribute('aria-label','关闭');layer.querySelector('.crp-close').focus();}
function close(force=false){if(dirty&&!force&&!window.confirm('当前内容未保存，确认离开吗？'))return;layer?.remove();layer=null;host.inert=false;document.body.style.overflow='';priorFocus?.focus();dirty=false;form='';}
const footer=(a,t='保存')=>btn('close','取消','','crp-btn')+'<span class="crp-spacer"></span>'+btn(a,t,'','crp-btn primary');
function collect(){if(!draft||!layer)return;layer.querySelectorAll('[data-field]').forEach(el=>{if(el.dataset.field!=='teamTarget')draft[el.dataset.field]=el.type==='number'?Number(el.value):el.value;});}
function save(){M.write(s);dirty=false;render();}
function match(p){const g=guestGroup(p);return [p.name,p.id,p.passport,g?.label,g?.order,g?.room,preferencesFor(p),g&&saleRemark(g)].join(' ').toLowerCase().includes(q.toLowerCase());}
function shownPeople(){return people().filter(match).filter(p=>{if(!filter)return true;if(filter==='passport-file')return !p.passportFile;if(kind!=='preferences')return missingFor(p).includes(filter);return filter==='special'?!!preferencesFor(p)||p.diet!=='无':p.preferences.includes(filter)||p.diet===filter;});}
function roomRows(){return groups().filter(g=>(!q||[g.label,g.order,g.room,names(g)].join(' ').toLowerCase().includes(q.toLowerCase()))&&(!filter||g.cabin===filter)&&(!tab||(tab==='assigned')===!!g.room));}
function teamKind(){return tab==='leader'?'leader':'tour';}
function selectedTeams(){return s.teams.filter(t=>t.voyage===vid&&t.kind===teamKind()&&[t.name,t.place,names(t)].join(' ').toLowerCase().includes(q.toLowerCase()));}
function toolbar(){if(kind==='rooms')return (editable()?btn('import','房号导入','','crp-btn primary')+btn('suggest','分房建议','','crp-btn'):'')+`<div class="dropdown table-action-more"><button class="crp-btn table-more-toggle" type="button">更多</button><div class="dropdown-menu action-dropdown-menu">${btn('room-table','船方房表','','dropdown-item')}${btn('history','变更历史','','dropdown-item')}</div></div>`;
 if(kind==='preferences')return btn('export-preferences','导出偏好','','crp-btn');
 if(kind==='manifest')return btn('download-passports','下载护照','','crp-btn')+(editable()?btn('receive-orders','接收订单','','crp-btn'):'')+(vid?btn('export','名单导出','','crp-btn primary'):'')+(editable()?btn('submission','登记提交','','crp-btn'):'');
 if(teamKind()==='tour')return btn('group-export','导出分团模板','','crp-btn')+(editable()?btn('tour-import','导入分团名单','','crp-btn primary'):'');
 return (editable()?btn('new-team','新增领队','','crp-btn primary')+(pendingView()?`<button type="button" class="crp-btn" data-rm="assign-pending" data-id=""${pendingIds.length?'':' disabled'}>分配所选${pendingIds.length?'（'+pendingIds.length+'人）':''}</button>`:''):'')+btn('group-export','导出领队名单','','crp-btn');}
function filterBar(){const selectors=kind==='rooms'?[['','全部舱型'],...new Set(groups().map(g=>g.cabin))]:kind==='preferences'?[['','全部偏好'],['special','有偏好'],...M.preferences,'素食','清真','过敏']:kind==='manifest'?[['','全部资料'],['护照号','缺护照号'],['passport-file','未上传护照'],['签证','缺签证'],['照片','缺照片']]:[];
 const shipFilter=kind==='manifest'?`<select id="crmShip" aria-label="所属邮轮">${options([['','全部邮轮'],...[...new Set(vs.map(x=>x.ship))].map(id=>[id,shipName(id)])],shipScope)}</select>`:'';
 const voyageOptions=vs.filter(x=>!shipScope||x.ship===shipScope).map(x=>[x.id,titleFor(x)]);
 if(kind==='manifest')voyageOptions.unshift(['','全部航次']);
 const queryPlaceholder=kind==='manifest'?'姓名／客人编号／订单号':(['rooms','preferences'].includes(kind)||pendingView())?'姓名／房号／订单号':'分组／游客／位置';
 return '<section class="crp-filter"><div class="crp-conditions">'+(back?link(back,'返回'):'')+shipFilter+`<select class="crm-voyage" id="crmVoyage" aria-label="航次">${options(voyageOptions,vid)}</select><select id="crmSchedule" aria-label="团期范围">${options([['','全部邮轮团期'],...[...new Set(allGroups().map(g=>g.schedule))].map(x=>[x,x])],scheduleScope)}</select>${orderScope?`<span class="crp-note">本订单 ${E(orderScope)}</span>`:''}<input type="search" id="crmQuery" aria-label="关键词" placeholder="${queryPlaceholder}" value="${E(q)}">`+(selectors.length?`<select id="crmFilter" aria-label="筛选条件">${options(selectors,filter)}</select>`:'')+btn('search','搜索','','crp-btn')+btn('reset','重置','','crp-btn')+'</div><div class="crp-toolbar">'+toolbar()+'</div></section>';}
function roomTabs(){const rows=groups();return tabs([['','全部',rows.length],['unassigned','待分房',rows.filter(g=>!g.room).length],['assigned','已分房',rows.filter(g=>g.room).length],['preferences','客人偏好']],kind==='preferences'?'preferences':tab);}
function roomsView(){return roomTabs()+table(['同舱组／订单','入住客人','舱型／人数','船方房号','客人偏好','操作'],roomRows().map(g=>[E(g.label)+sub(g.order),E(names(g))+sub(g.relation),E(g.cabin)+' / '+g.members.length+'人',E(g.room||'待分房'),E([...new Set(g.members.flatMap(id=>person(id).preferences))].join('、')||'—'),'<div>'+btn('room-detail','详情',g.id)+(editable()?btn('assign',g.room?'换房':'分房',g.id):'')+'</div>']),[190,0,110,110,180,110],960);}
function prefsView(){return roomTabs()+table(['客人／同舱组','房间偏好','同行关系','特殊饮食','操作'],shownPeople().map(p=>{const g=M.groupOf(s,vid,p);return [E(p.name)+sub(g.label),E(preferencesFor(p)||'无')+(saleRemark(g)?sub('订单备注：'+saleRemark(g)):''),E(g.relation)+sub(names(g)),E(p.diet)+sub(p.allergy),btn('person',editable()?'维护':'详情',p.id)];}),[190,0,220,200,80],880);}
const editGuest=g=>!['完成','取消'].includes(vs.find(x=>x.id===g.voyage)?.status);
function manifestView(){
 const submissions=s.submissions.filter(r=>r.voyage===vid),scopedPeople=people();
 const body=tab==='submitted'&&vid?table(['提交批次／时间','名单版本','人数／资料缺口','提交结果／后续变更','操作'],submissions.filter(r=>[r.id,r.reference,r.receiver].join(' ').includes(q)).map(r=>[E(r.id)+sub(r.at),E(r.template)+sub(r.exportId),r.count+' 人 / '+r.missing+' 人',E(r.shipStatus||'待船方确认')+sub(r.reference)+sub((()=>{const d=M.manifestDiff(s,s.exports.find(x=>x.id===r.exportId));return d.unknown?'原提交待核对':d.changed?'需补报 '+d.changed+'人':'与当前资料一致';})()),btn('submission-detail','详情',r.id)]),[210,230,140,0,80],900):
   table(['客人／客人编号','订单／团期','邮轮／航次','舱型／房号','客人偏好／下单备注','护照／资料','操作'],shownPeople().filter(p=>tab!=='missing'||missingFor(p).length).map(p=>{
     const g=guestGroup(p),missing=missingFor(p);
     return [E(p.name||'姓名待补')+sub(p.id),E(g.order)+sub(g.schedule),E(titleFor(vs.find(x=>x.id===g.voyage)))+sub(g.voyage),E(g.cabin)+' / '+E(g.room||'待分房'),
       E(preferencesFor(p)||'—')+(saleRemark(g)?sub('订单备注：'+saleRemark(g)):''),E(p.passport||'缺护照号')+sub(p.passportFile?'护照已上传':'护照未上传')+(missing.length?badge('缺 '+missing.join('、')):badge('名单字段已齐',true)),btn('person',editGuest(g)?'资料':'详情',p.id)];
   }),[155,178,164,105,0,163,72],1130);
 return tabs([['','客人名单',scopedPeople.length],['missing','资料待补',scopedPeople.filter(p=>missingFor(p).length).length],...(vid?[['submitted','提交记录',submissions.length]]:[])],tab)+body;
}
const pendingView=()=>kind==='services'&&groupView==='pending';
const unassignedPeople=()=>people().filter(p=>!M.teamFor(s,vid,teamKind(),p.id));
function teamsView(){const k=teamKind(),teams=selectedTeams(),unassigned=unassignedPeople();
 const views=[['',k==='tour'?'已分团':'已分配'],['pending',k==='tour'?'待分团':'待分配',unassigned.length]];
 const top=tabs([['tour','分团'],['leader','分领队']],k)+'<div class="crm-service-views">'+tabs(views,groupView,'group-view')+'</div>';
 if(k==='tour'){
  if(pendingView())return top+table(['客人／订单','团期','舱型／房号','操作'],unassigned.filter(match).map(p=>{const g=M.groupOf(s,vid,p);return [E(p.name||'待补姓名')+sub(g.order),E(g.schedule),E(g.cabin)+' / '+E(g.room||'待分房'),editable()&&p.name&&s.teams.some(t=>t.voyage===vid&&t.kind===k)?btn('move-tour','分团',p.id):'—'];}),[220,180,0,90],760);
  return top+table(['分团名称','已分配／上限','客人名单','操作'],teams.map(t=>[E(t.name),`${t.members.length} / ${t.capacity} 人`,E(names(t)||'未分配'),'<div class="crm-row-actions">'+btn('tour-members','查看名单',t.id)+`<span data-cruise-notice-team="${E(t.id)}" data-cruise-notice-voyage="${E(vid)}"></span></div>`]),[210,150,0,190],760);
 }
 if(pendingView()){const rows=unassigned.filter(match),allChecked=rows.length>0&&rows.every(p=>pendingIds.includes(p.id));
 return top+table([...(editable()?[`<input type="checkbox" data-pending-all aria-label="选择当前结果"${allChecked?' checked':''}>`]:[]),'客人／订单','同舱组／舱型','房号／同行关系','客人偏好','操作'],rows.map(p=>{const g=M.groupOf(s,vid,p);return [...(editable()?[`<input type="checkbox" data-pending="${E(p.id)}" aria-label="选择${E(p.name)}"${pendingIds.includes(p.id)?' checked':''}>`]:[]),E(p.name)+sub(g.order),E(g.label)+sub(g.cabin),E(g.room||'待分房')+sub(g.relation),E(preferencesFor(p)||'无'),'<div class="crm-row-actions">'+(editable()?btn('assign-pending','分配',p.id):'')+btn('person','资料',p.id)+'</div>'];}),[...(editable()?[42]:[]),190,200,150,0,120],900);}
 return top+table(['领队','负责范围','已分配／容量','客人名单','操作'],teams.map(t=>[E(t.name),E(t.place),`${t.members.length} / ${t.capacity} 人`,E(names(t)||'未分配'),btn('team',editable()?'分配':'查看',t.id)]),[210,200,125,0,80],900)+`<div class="crm-list-foot">未分配 ${unassigned.length} 人${unassigned.length?' · '+E(unassigned.map(p=>p.name).join('、')):''}</div>`;
}
function render(){s=M.read();orderRemarks=new Map(F?.storedOrders().filter(o=>o.cruiseBookingDetails).map(o=>[o.orderNo,F.orderRemark(o)])||[]);host.innerHTML=filterBar()+'<section class="crp-result">'+(kind==='rooms'?roomsView():kind==='preferences'?prefsView():kind==='manifest'?manifestView():teamsView())+'</section>';window.CaesarCruiseGroupNotice?.paint();}
function related(g){return '<div class="crm-related">'+link('../tour/schedules-detail.html?type=cruise&scheduleNo='+encodeURIComponent(g.schedule)+'&voyage='+encodeURIComponent(g.voyage)+'&tab=roster','查看团期名单')+link('../sales/orders-detail.html?type=cruise&orderNo='+encodeURIComponent(g.order)+'&voyage='+encodeURIComponent(g.voyage)+'&scheduleNo='+encodeURIComponent(g.schedule),'查看订单')+'</div>';}
const roomLabel=room=>[room.no,room.deck&&room.deck+'层',room.capacity?'最多'+room.capacity+'人':'资源容量待维护'].filter(Boolean).join(' · ');
function roomDetail(id){const g=group(id),r=M.roomChoices(s,vid).rooms.find(room=>room.no===g.room);form='room-detail';open('同舱组详情',section(g.label,`<div class="crm-object">${E(vTitle())} · ${E(g.cabin)} · ${g.members.length} 人</div>`+table(['客人','偏好','特殊饮食'],g.members.map(id=>{const p=person(id);return [E(p.name),E(p.preferences.join('、')||'无'),E(p.diet)+sub(p.allergy)];}),[140,0,200],560))+section('船方房号',`<p>${E(r?roomLabel(r):g.room||'待分房')}</p>`)+section('关联单据',related(g))+section('分房及换房记录',history(s.history.filter(h=>h.voyage===vid&&h.object===g.label))));}
function assignForm(id){
 s=M.read();const g=group(id),{rooms,error}=M.roomChoices(s,vid);
 draft={id,room:g.room,reason:'客人偏好安排'};form='assign';dirty=false;
 const options=rooms.filter(r=>r.cabin===M.cabinCode(g.cabin)).map(r=>{
  const issue=error(g,r.no);return [r.no,roomLabel(r)+(issue?' / '+issue:'')];
 });
 open(g.room?'更换房号':'分配房号',section(g.label,`<p class="crm-object">${E(names(g))} · ${E(g.cabin)} · ${g.members.length} 人</p>`+
  grid(field('船方房号','room',g.room,'select',[['','暂不分房'],...options])+field('分配／变更原因','reason',draft.reason)))+
  section('客人偏好',g.members.map(id=>{const p=person(id);return `<p>${E(p.name)}：${E(p.preferences.join('、')||'无')}</p>`;}).join('')),footer('save-room','确认分配'));
}
function suggestForm(){form='suggest';draft=M.suggest(s,vid,roomRows().map(g=>g.id));dirty=false;open('分房建议','<p class="crp-note">建议范围：'+E(orderScope?'订单 '+orderScope:scheduleScope?'团期 '+scheduleScope:'本航次')+'，当前查询结果中的待分房同舱组。</p>'+table(['同舱组／客人','舱型','建议房号','匹配结果'],draft.map(r=>{const g=group(r.id);return [E(g.label)+sub(names(g)),E(g.cabin),E(r.room||'待安排'),E(r.reason)];}),[220,80,110,0],800),footer('apply-suggestions','确认可用建议'));}
function personForm(id){const p=person(id),g=guestGroup(p);if(!p||!g)return;const writable=editGuest(g);form='person';dirty=false;draft={...M.clone(p),relation:g.relation};const relation=field('同行关系','relation',g.relation,'select',['家庭','夫妻','朋友','独住']);open('客人资料 · '+(p.name||'姓名待补'),
 section('报名信息',`<p class="crm-object">${E(g.label)} · ${E(g.cabin)} · ${E(g.room||'待分房')} · 同舱：${E(names(g))}</p>`+related(g))+
 section('偏好与同行',`<div class="crm-checks">${M.preferences.map(x=>check(x,'data-pref',x,(p.preferences||[]).includes(x))).join('')}</div>`+grid(field('自定义偏好','preferenceText',p.preferenceText||'')+relation+field('特殊饮食','diet',p.diet,'select',['无','素食','清真','过敏'])+field('过敏／饮食说明','allergy',p.allergy)+field('紧急联系人','emergency',p.emergency))+(saleRemark(g)?`<p class="crp-note">销售下单备注 ${E(saleRemark(g))}</p>`:''))+
 section('证件与材料',grid(field('姓名','name',p.name)+field('英文姓','surname',p.surname)+field('英文名','given',p.given)+field('性别','gender',p.gender,'select',[['M','男'],['F','女']])+field('出生日期','birth',p.birth,'date')+field('国籍','nationality',p.nationality)+field('护照号','passport',p.passport)+field('护照有效期','expiry',p.expiry,'date')+field('签证资料','visa',p.visa,'select',['待补','已齐','免签'])+field('照片资料','photo',p.photo,'select',['待补','已齐']))+
 (p.passportFile?`<p>已上传护照 ${window.CaesarCruisePurchase.attachmentHtml(p.passportFile,'crp-link')}</p>`:'')+
 (writable?'<label class="crp-field"><span>护照附件</span><input id="crmPassportFile" type="file" accept=".pdf,image/*"></label>':'')),writable?footer('save-person'):null);if(!writable)layer.querySelectorAll('input,select,textarea').forEach(e=>e.disabled=true);}
function roomTable(){
 s=M.read();form='room-table';
 const occupants=M.roomOccupants(s,vid), cabins=cabinData();
 open('船方房表 · '+vTitle(),table(['房号／舱型','甲板／最大入住','无障碍／远离电梯','关联订单','入住客人'],s.rooms.filter(r=>r.voyage===vid).map(r=>{
  const occupant=occupants.get(r.no),capacity=M.roomCapacity(r,cabins)||r.capacity;
  return [E(r.no)+sub(r.cabin),(r.deck?r.deck+'层':'—')+' / '+capacity+'人',(r.accessible?'是':'否')+' / '+(r.quiet?'是':'否'),E(occupant?.order||'—'),E(occupant?.names.join('、')||(occupant?'姓名待补':'—'))];
 }),[125,150,160,160,0],740)+section('房表导入记录',history(s.imports.filter(r=>r.voyage===vid).map(r=>({at:r.at,text:r.source+' · '+r.count+'间'})))));
}
function openImport(){
 form='import';dirty=false;
 const codes=cabinData(), rows=codes.slice(0,3).map((cabin,index)=>({no:String(9213+index),cabin:cabin.code,deck:9,accessible:'否',quiet:'是'}));
 rows.push({no:'10310',cabin:'待匹配',deck:10,accessible:'否',quiet:'是'});
 batch={codes,name:'默认船方房表示例（未读取文件）',mode:'Excel文件',rows};stage=0;importFilter='';renderImport();
}
function renderImport(){const errors=M.importCheck(s,vid,batch.rows,batch.codes);form='import';open('房号导入 · '+vTitle(),
 grid(field('资料来源','importMode',batch.mode,'select',['Excel文件','船公司API返单'])+`<label class="crp-field"><span>替换房表（XLSX／CSV）</span><input type="file" id="crmImportFile" accept=".xlsx,.csv"></label>`)+
 `<p class="crp-note" id="crmImportSource">${E(batch.name)}${batch.mode==='船公司API返单'?'；接口尚未连接，当前为返单核对原型':''}</p>`+
 `<div class="crm-import-tools">${btn('import-template','下载空白模板','','crp-btn')}<select id="crmImportFilter" aria-label="导入核对范围">${options([['','全部记录'],['ready','可导入'],['issue','待修正']],importFilter)}</select></div>`+
 `<p role="status">${stage===2?`本次导入 ${batch.result.count} 间，${batch.result.pending} 条待修正`:errors.filter(x=>!x).length+'条可用 / '+errors.filter(Boolean).length+'条待修正'}</p>`+
 table([...M.importHeaders,'最大入住（资源）','核对结果','操作'],batch.rows.flatMap((r,i)=>{if(importFilter==='issue'&&!errors[i]||importFilter==='ready'&&errors[i])return [];return [[...M.importFields.map(k=>E(r[k])),E(M.roomCapacity(r,batch.codes)||'—'),E(r.applied?'已导入':errors[i]||'可导入'),r.applied?'—':btn('import-edit','修正',i)]];}),[95,90,80,90,110,116,175,70],840),
 btn('close','关闭','','crp-btn')+(stage?btn('import-back','返回核对','','crp-btn'):'')+'<span class="crp-spacer"></span>'+btn(stage===2?'close':'import-next',stage===0?'下一步：核对房表':stage===1?'确认导入可用记录':'完成','','crp-btn primary'));
}
function importEdit(i){form='import-edit';draft={...batch.rows[i],index:i};open('修正第 '+(i+1)+' 行',grid(M.importFields.map((k,j)=>field(M.importHeaders[j],k,draft[k],'text',k==='cabin'?cabinCodes():['accessible','quiet'].includes(k)?['是','否']:null)).join(''))+'<p class="crp-note">最大入住人数取集团资源的舱型资料。</p>',btn('import-back','返回核对','','crp-btn')+'<span class="crp-spacer"></span>'+btn('import-save','保存并返回','','crp-btn primary'));}
async function excel(name,data){const blob=await X.workbook([],null,data);const zip=await JSZip.loadAsync(await blob.arrayBuffer());const xml=await zip.file('xl/workbook.xml').async('string');zip.file('xl/workbook.xml',xml.replace('name="票务资料"','name="邮轮资料"'));const file=await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function receiveOrders(){form='receive-orders';const rows=F.sources(s,vid).filter(o=>(!scheduleScope||o.schedule===scheduleScope)&&(!orderScope||o.no===orderScope));open('接收订单名单',table(['订单／团期','订单状态','人数／间数','名单接收','操作'],rows.map(o=>[E(o.no)+sub(o.schedule),E(o.status),o.people+'人 / '+o.rooms.length+'间',o.accepted?(o.eligible?'已接收':'订单变更待核'):o.eligible?'待接收':'待订单确认',o.accepted?link('../sales/orders-detail.html?type=cruise&orderNo='+encodeURIComponent(o.no),'查看订单'):o.eligible?btn('receive-order','接收',o.no):'—']),[210,120,120,140,90],760));}
function exportForm(){form='export';dirty=false;exportIds=shownPeople().filter(p=>tab!=='missing'||missingFor(p).length).map(p=>p.id);const ship=v().ship;exportTemplate=ship==='oasis'?'royal':ship==='venice'?'costa':'msc';exportKeys=[...M.templates[exportTemplate].keys];renderExport();}
function exportData(){const tpl=M.templates[exportTemplate];return M.exportGrid(s,vid,exportIds,exportKeys,tpl?.heads);}
function renderExport(){const data=exportData();open('导出航次名单',grid(field('导出模板','exportTemplate',exportTemplate,'select',[...Object.entries(M.templates).map(([id,t])=>[id,t.name]),['custom','自定义字段']])+field('导出范围','exportScope',draft?.exportScope||'current','select',[['current','当前查询结果'],['voyage','本航次全部客人']]))+
 (exportTemplate==='custom'?section('导出字段',`<div class="crm-checks">${M.fields.map(([id,t])=>check(t,'data-export-field',id,exportKeys.includes(id))).join('')}</div>`):'')+
 `<p class="crp-note">${E(vTitle())} · ${exportIds.length} 人；船公司原型模板字段需经船方确认。资料缺口随文件保留。</p>`+
 section('文件预览',table(data[0],data.slice(1).map(r=>r.map(E)),[],Math.max(850,exportKeys.length*115))),footer('download-manifest','下载XLSX'));}
function submissionForm(){const exports=s.exports.filter(r=>r.voyage===vid&&!s.submissions.some(x=>x.exportId===r.id));if(!exports.length){form='submission-empty';open('登记名单提交','<p>当前没有待登记的名单版本，请先导出本航次名单。</p>',btn('close','关闭','','crp-btn')+btn('export','名单导出','','crp-btn primary'));return;}form='submission';dirty=false;draft={exportId:exports[0].id,receiver:'船方名单接收岗',method:'船公司平台',reference:'待补回执',shipStatus:'待船方确认',submittedAt:'2026-10-24',note:''};open('登记已提交船方',grid(field('名单版本','exportId',draft.exportId,'select',exports.map(r=>[r.id,r.id+' · '+r.count+'人 · '+r.template]))+field('提交日期','submittedAt',draft.submittedAt,'date')+field('接收方','receiver',draft.receiver)+field('提交方式','method',draft.method,'select',['船公司平台','邮件','线下交接'])+field('船方回执／受理号','reference',draft.reference)+field('船方处理结果','shipStatus',draft.shipStatus,'select',['待船方确认','船方已接收','船方退回'])+field('备注','note',draft.note))+'<p class="crp-note">登记已办理的提交结果；此操作不会向船方发送名单。</p>',footer('save-submission','确认登记'));}
function submissionDetail(id){const r=s.submissions.find(x=>x.id===id),ex=s.exports.find(x=>x.id===r.exportId);form='submission-detail';open('名单提交记录',section(r.id,`<dl class="crm-details">${[['航次',vTitle()],['名单版本',r.exportId],['模板',r.template],['人数／缺口',r.count+'人 / '+r.missing+'人'],['提交日期',r.submittedAt],['接收方',r.receiver],['提交方式',r.method],['船方回执',r.reference],['船方处理结果',r.shipStatus||'待船方确认'],['后续变更',(()=>{const d=M.manifestDiff(s,ex);return d.unknown?'原提交待核对':d.changed?'需补报 '+d.changed+'人':'与当前资料一致';})()],['备注',r.note||'—']].map(([k,x])=>'<dt>'+E(k)+'</dt><dd>'+E(x)+'</dd>').join('')}</dl>`)+section('已提交名单',table(ex.grid[0],ex.grid.slice(1).map(r=>r.map(E)),[],Math.max(800,ex.grid[0].length*115))),btn('close','关闭','','crp-btn')+btn('download-copy','下载留档',ex.id,'crp-btn')+(editable()?btn('ship-result','登记船方结果',r.id,'crp-btn primary'):''));}
function newTeam(){return {id:'',kind:'leader',voyage:vid,name:'孙丽',place:'上海出发团 / 全程',capacity:30,members:[],basis:'计调执行安排'};}
const teamLabel=t=>[t.name,t.place].filter(Boolean).join(' / ');
const teamTargets=()=>s.teams.filter(t=>t.voyage===vid&&t.kind==='leader');
const assignedTo=id=>M.teamFor(s,vid,'leader',id);
function teamForm(id,ids=[]){form='team';dirty=false;memberView='pending';memberQuery='';assignmentEntry=ids.length>0;teamNewDraft=newTeam();draft=id?M.clone(s.teams.find(t=>t.id===id)):M.clone(teamNewDraft);
 if(assignmentEntry){const target=teamTargets().find(t=>t.capacity-t.members.length>=ids.length);if(target)draft=M.clone(target);draft.members=[...new Set([...draft.members,...ids])];dirty=true;}
 teamInfoOpen=!assignmentEntry||!draft.id;renderTeam();}
function changeTeamTarget(id){collect();const prior=s.teams.find(t=>t.id===draft.id),additions=draft.members.filter(pid=>!prior?.members.includes(pid));if(!draft.id)teamNewDraft=M.clone(draft);
 draft=id?M.clone(s.teams.find(t=>t.id===id)):M.clone(teamNewDraft);draft.members=[...new Set([...(id?draft.members:[]),...additions])];memberView='pending';teamInfoOpen=!id;dirty=true;renderTeam();}
function memberRows(view=memberView){return groups().map(g=>({g,ids:g.members.filter(id=>{const assigned=assignedTo(id),inCurrent=assigned?.id===draft.id;const eligible=view==='pending'?!assigned:assigned&&!inCurrent;return eligible&&(!memberQuery||[person(id)?.name,g.label,g.room,g.order,g.schedule].join(' ').toLowerCase().includes(memberQuery.toLowerCase()));})})).filter(row=>row.ids.length);}
function candidateTable(rows){return `<table class="crm-member-table"><colgroup><col style="width:42%"><col></colgroup><thead><tr><th>同舱组／房号</th><th>待选客人</th></tr></thead><tbody>${rows.map(({g,ids})=>{const checked=ids.filter(id=>draft.members.includes(id)).length;return `<tr class="crm-family"><td><div class="crm-family-meta">${check(g.label,'data-family',g.id,checked===ids.length)}${sub((g.room||'待分房')+' · '+g.cabin+' · '+(ids.length===g.members.length?ids.length+'人':'可选'+ids.length+'/'+g.members.length+'人'))}</div></td><td><div class="crm-inline-members">${ids.map(id=>{const p=person(id),assigned=assignedTo(id);return `<div class="crm-member-person">${check(p.name,'data-member',id,draft.members.includes(id))}${memberView==='transfer'?sub('现属 '+teamLabel(assigned)):''}</div>`;}).join('')}</div></td></tr>`;}).join('')}</tbody></table>`;}
function teamSelection(){const rows=memberRows(),pending=people().filter(p=>!assignedTo(p.id)).length,other=people().filter(p=>{const t=assignedTo(p.id);return t&&t.id!==draft.id;}).length;
 const selected=draft.members.map(id=>{const p=person(id),g=M.groupOf(s,vid,id),from=assignedTo(id);return `<div class="crm-picked-row"><div class="crm-picked-person"><strong>${E(p.name)}</strong><span class="crm-picked-room">${E(g.label+' · '+(g.room||'待分房'))}</span>${from&&from.id!==draft.id?`<span class="crm-transfer">将从 ${E(teamLabel(from))} 转入</span>`:''}</div>${editable()?`<button type="button" class="crp-link" data-rm="remove-member" data-id="${E(id)}" aria-label="移除${E(p.name)}">移除</button>`:''}</div>`;}).join('');
 const removed=(s.teams.find(t=>t.id===draft.id)?.members||[]).filter(id=>!draft.members.includes(id));
 if(!editable())return selected||'<p class="crp-note">本组尚未分配客人</p>';
 return `<div class="crm-member-workspace"><div class="crm-candidates">${tabs([['pending','待分组',pending],['transfer','已分组（调组）',other]],memberView,'member-view')}<div class="crm-member-tools"><input type="search" id="crmMemberQuery" aria-label="查找待选客人" placeholder="姓名／同舱组／房号／订单号" value="${E(memberQuery)}"><button type="button" class="crp-btn" data-rm="member-search">搜索</button>${memberQuery?btn('member-reset','重置','','crp-btn'):''}</div><div class="crm-member-scope">候选范围：${E(orderScope?'订单 '+orderScope:scheduleScope?'团期 '+scheduleScope:'本航次全部客人')}${memberView==='transfer'?' · 保存前核对原分组变更':''}</div><div class="crm-candidate-list">${rows.length?candidateTable(rows):`<p class="crp-empty">${memberQuery?'没有匹配的客人':memberView==='pending'?'当前范围已全部分组，可切换“已分组（调组）”调整':'当前范围没有其他已分组客人'}</p>`}</div></div><div class="crm-picked"><div class="crm-picked-head"><strong>${draft.id?'本组名单':'已选名单'} · ${draft.members.length}人</strong>${editable()&&draft.members.length?btn('clear-members','清空'):''}</div><div class="crm-picked-list">${selected||'<p class="crp-empty">从左侧选择客人<br>可按同舱组选择或逐人勾选</p>'}</div>${removed.length?`<div class="crm-removed">保存后回到待分组：${removed.map(id=>`<div class="crm-undo-row"><span>${E(person(id).name)}</span>${btn('restore-member','撤销移除',id)}</div>`).join('')}</div>`:''}</div></div>`;
}
function updateTeamSelection(){const box=layer.querySelector('#crmTeamSelection'),positions=[...box.querySelectorAll('.crm-candidate-list,.crm-picked-list')].map(el=>el.scrollTop);box.innerHTML=teamSelection();box.querySelectorAll('.crm-candidate-list,.crm-picked-list').forEach((el,i)=>el.scrollTop=positions[i]||0);
 memberRows().forEach(({g,ids})=>{const el=box.querySelector(`[data-family="${g.id}"]`),count=ids.filter(id=>draft.members.includes(id)).length;if(el)el.indeterminate=count>0&&count<ids.length;});
 const over=draft.members.length>draft.capacity,summary=layer.querySelector('.crm-selection-summary');summary.textContent=`已选 ${draft.members.length} 人 / 容量 ${draft.capacity} 人${over?' · 超出 '+(draft.members.length-draft.capacity)+' 人':' · 剩余 '+(draft.capacity-draft.members.length)+' 人'}`;summary.classList.toggle('crm-over-capacity',over);
 if(!editable())box.querySelectorAll('input').forEach(el=>el.disabled=true);
}
function renderTeam(){const readOnly=!editable(),title=readOnly?'查看领队安排':assignmentEntry?'分配领队':draft.id?'调整领队安排':'新增领队安排';
 const target=assignmentEntry?section('分配到',field('目标领队','teamTarget',draft.id,'select',[...teamTargets().map(t=>[t.id,teamLabel(t)+' · 已安排'+t.members.length+'/'+t.capacity+'人']),['','＋ 新增领队']])):'';
 const fullInfo=grid(field('领队','name',draft.name)+field('负责范围','place',draft.place)+field('可安排人数','capacity',draft.capacity,'number')+field('确认依据','basis',draft.basis));
 const compactInfo=`<div class="crm-assignment-facts"><div>容量 ${draft.capacity} 人${sub(draft.basis||'暂无确认依据')}</div>${btn('expand-team-info','调整安排')}</div>`;
 open(title,`<p class="crm-object">${E(vTitle())}</p>`+target+section('安排信息',teamInfoOpen?fullInfo:compactInfo)+section(readOnly?'分组名单':'选择客人',`<div class="crm-selection-summary" role="status"></div><div id="crmTeamSelection">${teamSelection()}</div>`)+(draft.id?section('变更记录',history(s.history.filter(h=>h.voyage===vid&&h.object===draft.name))):''),readOnly?null:footer('save-team',draft.id?'保存分配':draft.members.length?'创建并分配':'创建分组'));
 if(readOnly)layer.querySelectorAll('input,select').forEach(el=>el.disabled=true);
 updateTeamSelection();}
function updateTeamMembers(ids,checked){const active=document.activeElement,focusKey=active?.hasAttribute('data-member')?'member':active?.hasAttribute('data-family')?'family':'',focusId=focusKey?active.dataset[focusKey]:'';collect();draft.members=checked?[...new Set([...draft.members,...ids])]:draft.members.filter(id=>!ids.includes(id));dirty=true;layer.querySelector('.crp-error')?.remove();updateTeamSelection();if(focusKey)layer.querySelector(`[data-${focusKey}="${focusId}"]`)?.focus({preventScroll:true});const b=layer.querySelector('[data-rm="save-team"]');if(b)b.textContent=draft.id?'保存分配':draft.members.length?'创建并分配':'创建分组';}
function confirmTeamChanges(){const changes=draft.members.map(id=>({id,from:assignedTo(id)})).filter(x=>x.from&&x.from.id!==draft.id),removed=(s.teams.find(t=>t.id===draft.id)?.members||[]).filter(id=>!draft.members.includes(id));if(!changes.length&&!removed.length)return true;
 return window.confirm(['请核对分组变更：',...changes.map(({id,from})=>person(id).name+'：'+teamLabel(from)+' → '+teamLabel(draft)),removed.length?'移回待分组：'+removed.map(id=>person(id).name).join('、'):'','确认保存以上变更？'].filter(Boolean).join('\n'));}
function incompleteRoster(issues){
 form='tour-roster';
 const url='passenger-manifests.html?'+new URLSearchParams({voyage:vid});
 open('航次名单待补',section('补齐游客姓名后办理分团',`<ul>${issues.map(issue=>`<li>${E(issue)}</li>`).join('')}</ul>`),btn('close','关闭','','crp-btn')+link(url,'查看航次名单'));
}
async function groupExport(){
 if(teamKind()==='tour'){
  const roster=groupImport.roster(M.read(),vid);
  if(roster.errors.length)return incompleteRoster(roster.errors);
  await excel(vTitle()+'-分团模板.xlsx',groupImport.grid(roster.rows));
  return toast('已导出本航次完整名单。请在 Excel 增加「分团名称」和「每团最大人数」两列');
 }
 const data=M.exportGrid(s,vid,people().map(p=>p.id),['name','order','cabin','room','leader','diet','allergy']);
 await excel(vTitle()+'-领队名单.xlsx',data);
 toast('已导出领队名单');
}
function openTourImport(){
 const state=M.read(),roster=groupImport.roster(state,vid);
 if(roster.errors.length)return incompleteRoster(roster.errors);
 tourBatch={file:'',grid:groupImport.currentGroups(state,vid,roster.rows)};
 renderTourImport();
}
function renderTourImport(){
 form='tour-import';
 const result=groupImport.preview(groupImport.roster(M.read(),vid),tourBatch.grid);
 const rejected=result.rows.filter(row=>row.issues.length).length;
 const blocked=result.errors.length||rejected;
 const resultTable=table(['行号','订单号','客人','分团名称','核对结果'],result.rows.map(row=>[row.number,E(row.order),E(row.name),E(row.group),row.issues.length?badge(row.issues.join('、')):badge('已匹配',true)]),[64,150,130,150,0],660);
 const overview=table(['分团名称','人数／上限','核对结果'],result.groups.map(team=>[E(team.name),team.members.length+' / '+team.capacity+' 人',team.issue?badge(team.issue):badge('人数符合',true)]),[180,120,0],485);
 const issues=result.errors.length?`<div class="crp-error" role="alert">${result.errors.map(E).join('<br>')}${result.omissions.length?'<br>'+result.omissions.map(person=>E(person.order+' · '+person.name)).join('、'):''}</div>`:'';
 const fileLabel=tourBatch.file||'已带入当前名单，尚未读取文件';
 open('导入分团名单 · '+vTitle(),
  `<label class="crp-field"><span>选择分团文件</span><input id="crmTourFile" type="file" accept=".xlsx,.csv"></label><p class="crp-note">${E(fileLabel)}。请在全量模板末尾增加「分团名称」和「每团最大人数」。同一分团的上限应填写一致。</p>`+
  issues+section('分团人数',overview)+section('客人匹配 · '+(result.rows.length-rejected)+' 人通过',resultTable),
  btn('close','取消','','crp-btn')+'<span class="crp-spacer"></span>'+`<button type="button" class="crp-btn primary" data-rm="save-tour-import"${blocked?' disabled':''}>${tourBatch.file?'确认导入':'确认核对'}</button>`);
}
function tourMembers(id){
 const team=s.teams.find(row=>row.id===id&&row.voyage===vid&&row.kind==='tour');
 if(!team)return;
 form='tour-members';
 const rows=team.members.map(id=>{
  const guest=person(id),group=M.groupOf(s,vid,id);
  return [E(guest?.name||'—'),E(group?.order),E(group?.schedule),editable()&&guest?.name?btn('move-tour','调整',id):'—'];
 });
 open('分团名单 · '+team.name,`<p class="crm-object">${team.members.length} / ${team.capacity} 人</p>`+
  table(['客人','订单号','团期','操作'],rows,[150,180,150,85],565));
}
function moveTourForm(id){
 const guest=person(id),room=M.groupOf(s,vid,id),current=M.teamFor(s,vid,'tour',id);
 if(!editable()||!guest?.name||!room)return;
 form='move-tour';
 const choices=s.teams.filter(team=>team.voyage===vid&&team.kind==='tour'&&team.id!==current?.id).map(team=>[team.id,`${team.name} · ${team.members.length}/${team.capacity} 人`]);
 if(current)choices.push(['pending','移回待分团']);
 draft={id,tourTarget:''};dirty=false;
 open('调整分团 · '+guest.name,`<p class="crm-object">${E(room.order)} · ${E(room.schedule)} · ${E(current?.name||'待分团')}</p>`+
  field('调整至','tourTarget','','select',[['','请选择分团'],...choices]),footer('save-tour-move','确认调整'));
}
function saveTourMove(){
 if(!editable())return;
 collect();
 if(!draft.tourTarget)return error('请选择目标分团');
 s=M.read();
 if(draft.tourTarget!=='pending'&&!groupImport.roster(s,vid).rows.some(row=>row.id===draft.id&&row.name))return error('客人的订单或姓名已变更，请先核对航次名单');
 const prior=M.teamFor(s,vid,'tour',draft.id);
 if(draft.tourTarget==='pending'){
  if(!prior)return error('此客人已在待分团名单');
  M.saveTeam(s,{...prior,members:prior.members.filter(id=>id!==draft.id)});
 }else{
  const target=s.teams.find(team=>team.id===draft.tourTarget&&team.voyage===vid&&team.kind==='tour');
  if(!target)return error('目标分团已变更，请重新选择');
  M.saveTeam(s,{...target,members:[...target.members,draft.id]});
 }
 save();
 close(true);
 toast('客人的分团已更新');
}
async function act(a,id){
 if(a==='close')return close();if(a==='search'){q=document.getElementById('crmQuery').value.trim();const nextFilter=document.getElementById('crmFilter')?.value||'';if(nextFilter!==filter)pendingIds=[];filter=nextFilter;render();return;}if(a==='reset'){q='';filter='';tab='';groupView='';pendingIds=[];scheduleScope='';orderScope='';if(kind==='manifest'){shipScope='';vid='';historyUrl();}render();return;}
 if(a==='download-passports'){
  const {count,missing}=await window.CaesarCruisePassportFiles.download(people(),scheduleScope||vid||shipName(shipScope)||'全部邮轮');
  return toast(`已下载 ${count} 位客人的护照${missing?'，'+missing+' 位暂无可下载附件':''}`);
 }
 if(a==='receive-orders')return receiveOrders();if(a==='receive-order'){const source=F.sources(s,vid).find(o=>o.no===id);F.accept(s,source);save();receiveOrders();return;}
 if(a==='room-detail')return roomDetail(id);if(a==='assign')return assignForm(id);if(a==='suggest')return suggestForm();if(a==='person')return personForm(id);if(a==='room-table')return roomTable();if(a==='history'){form='history';return open('房号变更历史',history(s.history.filter(h=>h.voyage===vid&&groups().some(g=>g.label===h.object))));}
 if(a==='save-room'){collect();s=M.read();M.assign(s,draft.id,draft.room,draft.reason);save();close(true);return toast('房号安排已保存');}if(a==='apply-suggestions'){s=M.read();M.applySuggestions(s,draft);save();close(true);return toast('可用建议已确认，无匹配房号保留待分房');}
 if(a==='save-person'){
  collect();const {relation,...p}=draft,g=guestGroup(p),file=document.getElementById('crmPassportFile')?.files[0];
  if(file&&!p.name.trim())throw Error('请先填写提交护照客人的姓名');
  if(file)p.passportFile=await window.CaesarCruisePurchase.storeAttachment(file);
  M.savePerson(s,g.voyage,p.id,p,relation);save();close(true);return toast('客人资料已保存');
 }
 if(a==='import')return openImport();if(a==='import-edit')return importEdit(+id);if(a==='import-back'){stage=1;dirty=false;return renderImport();}if(a==='import-save'){collect();batch.rows[draft.index]={...draft};delete batch.rows[draft.index].index;dirty=false;stage=1;return renderImport();}if(a==='import-template')return excel('船方房号导入模板.xlsx',[M.importHeaders]);if(a==='import-next'){if(stage===0){stage=1;return renderImport();}s=M.read();batch.codes=cabinData();batch.result=M.importRooms(s,vid,batch);save();stage=2;return renderImport();}
 if(a==='export'){draft={exportScope:'current'};return exportForm();}if(a==='download-manifest'){if(!exportKeys.length)return error('请至少选择一个导出字段');if(!exportIds.length)return error('当前范围没有游客');const data=exportData(),name=M.templates[exportTemplate]?.name||'自定义名单';await excel(vTitle()+'-'+name+'.xlsx',data);M.saveExport(s,vid,name,exportIds,data,draft.exportScope);save();close(true);return toast('名单已下载，可登记该版本的船方提交结果');}
 if(a==='export-preferences')return excel(vTitle()+'-客人偏好.xlsx',M.exportGrid(s,vid,shownPeople().map(p=>p.id),['name','cabin','room','relation','preferences','diet','allergy']));
 if(a==='submission')return submissionForm();if(a==='save-submission'){collect();M.submitManifest(s,draft.exportId,draft);save();close(true);return toast('已登记提交结果');}if(a==='submission-detail')return submissionDetail(id);if(a==='download-copy'){const r=s.exports.find(x=>x.id===id);return excel(r.id+'-留档名单.xlsx',r.grid);}
 if(a==='ship-result'){const r=s.submissions.find(x=>x.id===id);draft={id,shipStatus:r.shipStatus||'待船方确认',reference:r.reference,note:r.note};form='ship-result';return open('登记船方处理结果',grid(field('处理结果','shipStatus',draft.shipStatus,'select',['待船方确认','船方已接收','船方退回'])+field('船方回执／受理号','reference',draft.reference)+field('备注','note',draft.note)),footer('save-ship-result','保存结果'));}if(a==='save-ship-result'){collect();const r=s.submissions.find(x=>x.id===draft.id);r.shipStatus=draft.shipStatus;r.reference=draft.reference;r.note=draft.note;M.log(s,vid,r.id,'船方名单结果：'+r.shipStatus+'；'+r.reference);save();submissionDetail(r.id);return;}
 if(a==='expand-team-info'){teamInfoOpen=true;renderTeam();return;}if(a==='member-search'){memberQuery=layer.querySelector('#crmMemberQuery').value.trim();updateTeamSelection();return;}if(a==='member-reset'){memberQuery='';updateTeamSelection();return;}
 if(a==='restore-member'){updateTeamMembers([id],true);return;}if(a==='remove-member'){updateTeamMembers([id],false);return;}if(a==='clear-members'){updateTeamMembers([...draft.members],false);return;}
 if(a==='assign-pending'){const ids=(id?[id]:pendingIds).filter(id=>unassignedPeople().some(p=>p.id===id));if(ids.length)return teamForm('',ids);return;}
 if(a==='new-team')return teamForm();if(a==='team')return teamForm(id);if(a==='save-team'){collect();M.validateTeam(s,draft);if(!confirmTeamChanges())return;M.saveTeam(s,draft);pendingIds=[];save();close(true);return toast('分组安排已保存');}if(a==='group-export')return groupExport();
 if(a==='tour-import'&&editable())return openTourImport();
 if(a==='save-tour-import'&&form==='tour-import'&&editable()){
  if(!tourBatch.file){close(true);return toast('当前分团已核对');}
  const applied=groupImport.apply(M.read(),vid,tourBatch.grid);
  s=applied.state;save();close(true);
  return toast(`分团已导入，共 ${applied.groups} 团、${applied.count} 位游客`);
 }
 if(a==='tour-members')return tourMembers(id);
 if(a==='move-tour')return moveTourForm(id);
 if(a==='save-tour-move'&&form==='move-tour')return saveTourMove();
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-rm]');if(b){e.preventDefault();Promise.resolve(act(b.dataset.rm,b.dataset.id)).catch(error);return;}const m=e.target.closest('[data-member-view]');if(m&&layer?.contains(m)){memberView=m.dataset.memberView;updateTeamSelection();return;}
 const gv=e.target.closest('[data-group-view]');if(gv&&host.contains(gv)){groupView=gv.dataset.groupView;pendingIds=[];render();return;}
 const t=e.target.closest('[data-tab]');if(t&&host.contains(t)){
  const nextTab=t.dataset.tab;
  if(pageKind==='rooms'){
   const nextKind=nextTab==='preferences'?'preferences':'rooms';
   if(nextKind!==kind){
    kind=nextKind;filter='';
    const url=new URL(location.href);
    if(kind==='preferences')url.searchParams.set('view','preferences');else url.searchParams.delete('view');
    window.history.replaceState(null,'',url);
   }
  }
  tab=nextTab==='preferences'?'':nextTab;groupView='';pendingIds=[];render();
 }});
document.addEventListener('input',e=>{if(layer?.contains(e.target)&&e.target.matches('[data-field]')&&!['exportTemplate','exportScope','importMode'].includes(e.target.dataset.field)){dirty=true;}});
document.addEventListener('change',async e=>{const el=e.target;try{
 if(el.id==='crmSchedule'){scheduleScope=el.value;orderScope='';pendingIds=[];if(kind==='manifest')historyUrl();render();return;}
 if(el.id==='crmShip'){shipScope=el.value;vid='';scheduleScope='';orderScope='';tab='';historyUrl();render();return;}
 if(el.id==='crmVoyage'){scheduleScope='';orderScope='';vid=el.value;if(vid){s.activeVoyage=vid;M.write(s);}q='';filter='';tab='';groupView='';pendingIds=[];historyUrl();render();return;}
 if(el.hasAttribute('data-pending')||el.hasAttribute('data-pending-all')){const ids=el.hasAttribute('data-pending-all')?unassignedPeople().filter(match).map(p=>p.id):[el.dataset.pending];pendingIds=el.checked?[...new Set([...pendingIds,...ids])]:pendingIds.filter(id=>!ids.includes(id));render();return;}
 if(!layer?.contains(el))return;
 if(el.id==='crmTourFile'){
  const file=el.files[0],original=tourBatch;
  if(!file)return;
  try{
   layer.querySelector('[data-rm="save-tour-import"]').disabled=true;
   const rows=await X.readGrid(file);
   if(form!=='tour-import'||tourBatch!==original||!el.isConnected)return;
   tourBatch={file:file.name,grid:rows};
   renderTourImport();
  }catch(err){
   if(form==='tour-import'&&tourBatch===original&&el.isConnected){
    renderTourImport();
    error(String(err.message).replace(/票务/g,'分团')+'。当前核对资料保留');
   }
  }
  return;
 }
 if(el.dataset.field==='teamTarget'){changeTeamTarget(el.value);return;}
 if(el.id==='crmImportFilter'){importFilter=el.value;renderImport();return;}
 if(el.id==='crmImportFile'){const file=el.files[0];if(!file)return;try{const rows=await X.readGrid(file),head=rows[0].map(x=>String(x).trim()),missing=M.importHeaders.slice(0,2).filter(x=>!head.includes(x));if(missing.length)throw Error('缺少列：'+missing.join('、'));if(new Set(head).size!==head.length)throw Error('存在重复表头');const data=rows.slice(1).filter(row=>row.some(x=>String(x).trim())).map(row=>Object.fromEntries(M.importFields.map((k,i)=>[k,String(row[head.indexOf(M.importHeaders[i])]??'').trim()])));if(!data.length)throw Error('没有房号记录');batch={codes:cabinData(),name:file.name,mode:'Excel文件',rows:data};stage=0;renderImport();}catch(err){error(String(err.message).replace(/票务/g,'房号')+'；当前核对资料保留');}return;}
 if(el.dataset.field==='importMode'){batch.mode=el.value;renderImport();return;}
 if(el.hasAttribute('data-pref')){draft.preferences=[...layer.querySelectorAll('[data-pref]:checked')].map(x=>x.dataset.pref);dirty=true;return;}
 if(el.dataset.field==='exportTemplate'){exportTemplate=el.value;exportKeys=[...(M.templates[exportTemplate]?.keys||M.fields.map(f=>f[0]))];renderExport();return;}
 if(el.dataset.field==='exportScope'){draft.exportScope=el.value;exportIds=(el.value==='voyage'?allPeople():shownPeople().filter(p=>tab!=='missing'||missingFor(p).length)).map(p=>p.id);renderExport();return;}
 if(el.hasAttribute('data-export-field')){exportKeys=[...layer.querySelectorAll('[data-export-field]:checked')].map(x=>x.dataset.exportField);renderExport();return;}
 if(el.hasAttribute('data-family')||el.hasAttribute('data-member')){const ids=el.hasAttribute('data-family')?memberRows().find(row=>row.g.id===el.dataset.family)?.ids||[]:[el.dataset.member];updateTeamMembers(ids,el.checked);return;}
 if(el.dataset.field==='capacity'&&form==='team'){collect();updateTeamSelection();}
 }catch(err){error(err);}});
function historyUrl(){const url=new URL(location.href);url.searchParams.set('voyage',vid||'all');['orderNo','scheduleNo','person','group','action'].forEach(k=>url.searchParams.delete(k));if(kind==='manifest'){if(scheduleScope)url.searchParams.set('scheduleNo',scheduleScope);if(shipScope)url.searchParams.set('ship',shipScope);else url.searchParams.delete('ship');}window.history.replaceState(null,'',url);}
document.addEventListener('keydown',e=>{if(!layer){if(e.key==='Enter'&&e.target.id==='crmQuery')act('search');return;}if(e.key==='Enter'&&e.target.id==='crmMemberQuery'){e.preventDefault();act('member-search');return;}if(e.key==='Escape'){e.preventDefault();close();}if(e.key==='Tab'){const els=[...layer.querySelectorAll('button,input,select,textarea,a[href]')].filter(x=>!x.disabled&&x.offsetParent);if(e.shiftKey&&document.activeElement===els[0]){e.preventDefault();els.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===els.at(-1)){e.preventDefault();els[0].focus();}}});
render();
const pid=params.get('person'),gid=params.get('group'),action=params.get('action');if(pid&&people().some(p=>p.id===pid))personForm(pid);else if(gid&&groups().some(g=>g.id===gid))roomDetail(gid);else if(action==='receive'&&kind==='manifest')receiveOrders();else if(action==='export'&&kind==='manifest'){draft={exportScope:'current'};exportForm();}else if(action==='import'&&kind==='rooms'&&editable())openImport();
})();
