/* 航次房表与销售选房共用房号，分房不重复占用舱位库存。 */
(function(root){
'use strict';
const legacy=typeof module!=='undefined'?require('./cruise-roster.js'):root.CaesarCruiseRoster;
const KEY='caissa.cruise.rooms.v1',clone=v=>JSON.parse(JSON.stringify(v));
const ROOM_KEY='caissa.cruise.voyage-rooms.v1';
const preferences=['高楼层','远离电梯','无障碍','庆生','蜜月'];
const kinds={tour:'分团',leader:'分领队'};
const activeGroup=t=>Object.hasOwn(kinds,t.kind);
const stamp=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'});
const V='HC-IDEAL-20261112';
function seed(){
 const people=[['CRP-01','张建国','ZHANG','JIANGUO','1968-04-16','M'],['CRP-02','李梅','LI','MEI','1970-06-08','F'],['CRP-03','王强','WANG','QIANG','1982-03-21','M'],['CRP-04','刘洋','LIU','YANG','1988-02-10','M'],['CRP-05','陈红','CHEN','HONG','1989-10-20','F'],['CRP-06','赵明','ZHAO','MING','1978-08-16','M'],['CRP-07','孙丽','SUN','LI','1980-12-05','F'],['CRP-08','周伟','ZHOU','WEI','1990-07-12','M'],['CRP-09','吴芳','WU','FANG','1992-06-01','F']].map((r,i)=>({id:r[0],name:r[1],surname:r[2],given:r[3],birth:r[4],gender:r[5],nationality:'CHN',passport:i===5?'':'TEST0000'+(i+1),expiry:'2030-06-01',visa:i===2?'待补':'已齐',photo:i===5?'待补':'已齐',preferences:i===2?['远离电梯']:i===3?['无障碍']:i===7?['蜜月']:['高楼层'],diet:i===1?'素食':i===3?'过敏':'无',allergy:i===3?'花生':'',emergency:'张女士 / 13800000000'}));
 const groups=[
 {id:'G-BJ-01',voyage:V,label:'北京同舱01',schedule:'CZ20261112001',order:'KS202407010018',cabin:'BA',room:'9232',members:['CRP-01','CRP-02'],relation:'夫妻'},
 {id:'G-BJ-02',voyage:V,label:'北京同舱02',schedule:'CZ20261112001',order:'KS202407020026',cabin:'OV',room:'',members:['CRP-03'],relation:'朋友'},
 {id:'G-SH-01',voyage:V,label:'上海同舱01',schedule:'CZ20261112002',order:'KS202610240001',cabin:'BA',room:'',members:['CRP-04','CRP-05'],relation:'家庭'},
 {id:'G-SH-02',voyage:V,label:'上海同舱02',schedule:'CZ20261112002',order:'KS202610240002',cabin:'BC',room:'',members:['CRP-06','CRP-07'],relation:'朋友'},
 {id:'G-JP-01',voyage:'HC-GLORY-20261119',label:'上海同舱01',schedule:'CZ20261119001',order:'KS202610240003',cabin:'BA',room:'',members:['CRP-08','CRP-09'],relation:'夫妻'}];
 const rooms=[['9232','BA',4,9,false,true],['9234','BA',4,9,false,true],['9240','BA',4,9,true,true],['6110','OV',3,6,false,false],['6112','OV',3,6,false,true],['10210','BC',2,10,false,true]].map(r=>({voyage:V,no:r[0],cabin:r[1],capacity:r[2],deck:r[3],accessible:r[4],quiet:r[5],source:'船方房表（演示）'}));
 rooms.push({voyage:'HC-GLORY-20261119',no:'12202',cabin:'BA',capacity:4,deck:12,accessible:false,quiet:true,source:'船方房表（演示）'});
 const teams=[
 {id:'T1',kind:'tour',voyage:V,name:'北京出发 A团',place:'CZ20261112001',capacity:30,members:['CRP-01','CRP-02','CRP-03'],basis:'团期执行安排'},
 {id:'T2',kind:'tour',voyage:V,name:'上海出发 B团',place:'CZ20261112002',capacity:30,members:['CRP-04','CRP-05','CRP-06','CRP-07'],basis:'团期执行安排'},
 {id:'L1',kind:'leader',voyage:V,name:'周伟',place:'北京出发 A团 / 全程',capacity:30,members:['CRP-01','CRP-02','CRP-03'],basis:'计调派团（演示）'}];
 return {version:1,people,groups,rooms,teams,history:[],imports:[],exports:[],submissions:[],revision:1};
}
function storedValue(storage,key){try{return JSON.parse(root[storage]?.getItem(key));}catch{return null;}}
function read(){
 const prior=storedValue('sessionStorage',KEY), s=prior?.version===1?prior:seed();
 const current=storedValue('localStorage',ROOM_KEY)||{};
 for(const room of current.rooms||[]){
  const index=s.rooms.findIndex(old=>old.voyage===room.voyage&&old.no===room.no);
  if(index<0)s.rooms.push(room);else s.rooms[index]=room;
 }
 s.imports=[...(current.imports||[]),...s.imports.filter(batch=>!current.imports?.some(row=>row.id===batch.id))];
 s.roomAssignments=current.assignments||{};
 for(const group of s.groups){const assignment=s.roomAssignments[group.id];if(assignment)group.room=assignment.room;}
 return s;
}
function write(s){
 const changes=s.pendingRoomChanges;
 if(changes&&root.localStorage){
  const current=storedValue('localStorage',ROOM_KEY)||{}, rooms=current.rooms||[], imports=current.imports||[];
  for(const room of changes.rooms||[]){
   const index=rooms.findIndex(old=>old.voyage===room.voyage&&old.no===room.no);
   if(index<0)rooms.push(room);else rooms[index]=room;
  }
  root.localStorage.setItem(ROOM_KEY,JSON.stringify({rooms,imports:[...(changes.imports||[]),...imports],assignments:{...current.assignments,...changes.assignments}}));
  delete s.pendingRoomChanges;
 }
 root.sessionStorage.setItem(KEY,JSON.stringify(s));
}
const guests=(s,v)=>s.people.filter(p=>s.groups.some(g=>g.voyage===v&&g.members.includes(p.id)));
const groupOf=(s,v,p)=>s.groups.find(g=>g.voyage===v&&g.members.includes(typeof p==='string'?p:p.id));
function log(s,v,object,text){s.history.unshift({at:stamp(),voyage:v,object,text});s.revision++;}
const orderStatuses=['待确认','预留','占位','已确认','待出团','出团中','已出团','已完成'];
const cabinCode=spec=>String(spec||'').trim().split(/\s+/).at(-1).toUpperCase();
function roomOccupants(s,v){
 const occupants=new Map(), assigned=new Set();
 function add(entry){assigned.add(entry.id);if(entry.room&&!occupants.has(entry.room))occupants.set(entry.room,entry);}
 for(const group of s.groups.filter(g=>g.voyage===v)){
  add({id:group.id,voyage:v,room:group.room,order:group.order,cabin:group.cabin,label:group.label,
   count:group.members.length,names:group.members.map(id=>s.people.find(p=>p.id===id)?.name).filter(Boolean)});
 }
 for(const row of Object.values(s.roomAssignments||{}).filter(row=>row.voyage===v&&!assigned.has(row.id)))add(row);
 const orders=Object.values(storedValue('localStorage','caesarOrderFinanceEvents')?.orders||{});
 for(const order of orders){
  const details=order.cruiseBookingDetails;
  if(details?.supply?.voyage!==v||!orderStatuses.includes(order.orderStatus))continue;
  if(['预留','占位'].includes(order.orderStatus)&&details.lockExpiry&&Date.parse(details.lockExpiry)<=Date.now())continue;
  const rooms=(details.rooms||[]).flatMap(row=>(row.rooms||[]).map(room=>({...room,cabin:cabinCode(row.spec)})));
  rooms.forEach((room,index)=>{
   const id='G-'+order.orderNo+'-'+index, people=room.people||[];
   if(room.roomNo&&!assigned.has(id))add({id,voyage:v,room:room.roomNo,order:order.orderNo,cabin:room.cabin,
    label:order.orderNo+' 第'+(index+1)+'间',count:people.length,names:people.map(p=>p.name).filter(Boolean)});
  });
 }
 return occupants;
}
function cabinDefinitions(v){
 const ship=root.CaesarCruiseInventory?.read().voyages.find(row=>row.id===v)?.ship;
 return root.CaesarCruiseResources?.shipById(ship)?.cabins;
}
function salesRooms(s,v){
 const definitions=cabinDefinitions(v);
 return s.rooms.filter(room=>room.voyage===v&&(room.imported||s.imports.some(batch=>batch.voyage===v&&batch.source===room.source)))
  .map(room=>({...room,capacity:definitions?roomCapacity(room,definitions):room.capacity}))
  .filter(room=>room.capacity>0);
}
function checkBookingRooms(s,v,rows){
 const roomList=salesRooms(s,v), occupied=roomOccupants(s,v), selected=new Set(), issues=[];
 for(const row of rows)for(const chosen of row.rooms||[]){
  const no=chosen.roomNo;if(!no)continue;
  const room=roomList.find(item=>item.no===no);
  const reason=!room?'不在本航次已导入的房表':cabinCode(room.cabin)!==cabinCode(row.spec)?'与所选舱型不符':chosen.people.length>room.capacity?'超过最大入住人数':occupied.has(no)?'已被其他客人选择或分配':selected.has(no)?'在本订单中重复选择':'';
  if(reason)issues.push('房号 '+no+' '+reason+'，请重选或交计调安排');
  selected.add(no);
 }
 return issues;
}
function roomChoices(s,v){
 const definitions=cabinDefinitions(v);
 const rooms=s.rooms.filter(room=>room.voyage===v).map(room=>({...room,cabin:cabinCode(room.cabin),capacity:definitions?roomCapacity(room,definitions):room.capacity}));
 const byNumber=new Map(rooms.map(room=>[room.no,room])), occupants=roomOccupants(s,v);
 function error(group,no){
  const room=byNumber.get(no);
  const issue=legacy.roomError([],room?[room]:[],{...group,cabin:cabinCode(group.cabin),people:group.members},no);
  if(issue||!no)return issue;
  const occupant=occupants.get(no);
  return occupant&&occupant.id!==group.id?'房号已分配给另一同舱组':'';
 }
 return {rooms,error};
}
function roomError(s,g,no){return g?no?roomChoices(s,g.voyage).error(g,no):'':'同舱组不存在';}
function assign(s,id,no,reason='手动分配'){
 const g=s.groups.find(g=>g.id===id),error=roomError(s,g,no);
 if(error)throw Error(error);
 if(g.room===no)return false;
 const old=g.room;g.room=no;
 const assignment={id:g.id,voyage:g.voyage,room:no,order:g.order,cabin:g.cabin,label:g.label,count:g.members.length,names:g.members.map(id=>s.people.find(p=>p.id===id)?.name).filter(Boolean)};
 s.roomAssignments={...s.roomAssignments,[g.id]:assignment};
 s.pendingRoomChanges=s.pendingRoomChanges||{};
 s.pendingRoomChanges.assignments={...s.pendingRoomChanges.assignments,[g.id]:assignment};
 log(s,g.voyage,g.label,`${old||'未分房'} → ${no||'未分房'}；${reason}`);
 return true;
}
function suggest(s,v,groupIds){
 const {rooms,error}=roomChoices(s,v), picked=new Set();
 const prefsFor=group=>[...new Set(group.members.flatMap(id=>s.people.find(person=>person.id===id)?.preferences||[]))];
 const groups=s.groups.filter(g=>g.voyage===v&&!g.room&&(!groupIds||groupIds.includes(g.id)))
  .map(group=>({group,prefs:prefsFor(group)})).sort((a,b)=>Number(b.prefs.includes('无障碍'))-Number(a.prefs.includes('无障碍')));
 return groups.map(({group,prefs})=>{
  const score=room=>(prefs.includes('高楼层')?Number(room.deck):0)+(prefs.includes('远离电梯')&&room.quiet?20:0);
  const [room]=rooms.filter(option=>!picked.has(option.no)&&!error(group,option.no)&&(!prefs.includes('无障碍')||option.accessible)).sort((a,b)=>score(b)-score(a));
  if(room)picked.add(room.no);
  return {id:group.id,room:room?.no||'',reason:room?'舱型、人数匹配'+(prefs.length?'；参考'+prefs.join('、'):''):prefs.includes('无障碍')?'无可用无障碍同舱型房间':'暂无匹配房号'};
 });
}
function applySuggestions(s,rows){const copy=clone(s);for(const r of rows)if(r.room)assign(copy,r.id,r.room,'分房建议确认');Object.assign(s,copy);}
const importFields=['no','cabin','deck','accessible','quiet'];
const importHeaders=['房号','舱型代码','甲板','无障碍','远离电梯'];
function roomCapacity(room,definitions){
 const master=definitions.find(cabin=>cabinCode(cabin.code)===cabinCode(room.cabin));
 return Number(master?.maximum||0);
}
function importCheck(s,v,rows,codes=['IC','ZI','OV','BA','BC','SU']){
 const occupied=roomOccupants(s,v);
 return rows.map((r,i)=>{
  const capacity=typeof codes[0]==='string'?Number(r.capacity):roomCapacity(r,codes);
  let reason=!r.no?'房号缺失':rows.some((x,j)=>j<i&&x.no===r.no)?'本批房号重复':!codes.some(code=>cabinCode(code.code||code)===cabinCode(r.cabin))?'舱型待匹配':!Number.isInteger(capacity)||capacity<1?'资源最大入住人数待核对':r.deck!==''&&r.deck!=null&&(!Number.isInteger(Number(r.deck))||Number(r.deck)<1)?'甲板待核对':'';
  const guest=occupied.get(r.no);
  if(!reason&&guest&&(cabinCode(guest.cabin)!==cabinCode(r.cabin)||guest.count>capacity))reason='与已分房舱型或人数不符';
  return reason;
 });
}
function importRooms(s,v,batch){
 const checks=importCheck(s,v,batch.rows,batch.codes), changed=[];
 batch.rows.forEach((r,i)=>{
  if(checks[i]||r.applied)return;
  const old=s.rooms.find(x=>x.voyage===v&&x.no===r.no);
  const capacity=batch.codes&&typeof batch.codes[0]!=='string'?roomCapacity(r,batch.codes):Number(r.capacity);
  const yesNo=(value,prior)=>value===''||value==null?Boolean(prior):value===true||value==='是';
  const room={voyage:v,no:r.no,cabin:cabinCode(r.cabin),capacity,deck:Number(r.deck)||old?.deck||null,
   accessible:yesNo(r.accessible,old?.accessible),quiet:yesNo(r.quiet,old?.quiet),source:batch.name,imported:true};
  if(old)Object.assign(old,room);else s.rooms.push(room);
  r.applied=true;changed.push(room);
 });
 if(changed.length){
  const entry={id:'RP'+Date.now()+'-'+s.imports.length,voyage:v,at:stamp(),source:batch.name,count:changed.length};
  s.imports.unshift(entry);
  s.pendingRoomChanges=s.pendingRoomChanges||{};
  s.pendingRoomChanges.rooms=[...(s.pendingRoomChanges.rooms||[]),...changed];
  s.pendingRoomChanges.imports=[entry,...(s.pendingRoomChanges.imports||[])];
  log(s,v,'船方房表',`导入 ${changed.length} 间房号；${batch.name}`);
 }
 return {count:changed.length,pending:batch.rows.filter(r=>!r.applied).length};
}
function missing(p,end=''){return [!p.name&&'姓名',p.expiry&&end&&p.expiry<end&&'护照到期',!p.passport&&'护照号',!p.expiry&&'护照有效期',!p.surname&&'英文姓',!p.given&&'英文名',!p.birth&&'出生日期',p.visa!=='已齐'&&p.visa!=='免签'&&'签证',p.photo!=='已齐'&&'照片'].filter(Boolean);}
function savePerson(s,v,id,data,relation){const p=s.people.find(p=>p.id===id),g=groupOf(s,v,id);if(!p||!g)throw Error('游客不在当前航次');Object.assign(p,data);if(relation)g.relation=relation;log(s,v,p.name,'更新游客资料、偏好及同行关系');}
const teamFor=(s,v,k,id)=>s.teams.find(t=>t.voyage===v&&t.kind===k&&t.members.includes(id));
function validateTeam(s,team){const t=clone(team);t.capacity=+t.capacity;t.members=[...new Set(t.members)];if(!activeGroup(t))throw Error('当前仅支持分团和分领队');if(!Number.isSafeInteger(t.capacity)||t.capacity<1||t.members.length>t.capacity)throw Error('分配人数超过容量，或容量无效');const valid=guests(s,t.voyage).map(p=>p.id);if(t.members.some(id=>!valid.includes(id)))throw Error('包含不属于本航次的游客');if(s.teams.some(x=>x.id!==t.id&&x.voyage===t.voyage&&x.kind===t.kind&&x.name===t.name&&(t.kind==='tour'||x.place===t.place)))throw Error('同一分组已存在，请在原分组调整');const prior=s.teams.find(x=>x.id===t.id);if(prior&&(prior.voyage!==t.voyage||prior.kind!==t.kind))throw Error('不能跨航次或类型修改分组');return t;}
function saveTeam(s,team){const t=validateTeam(s,team),prior=s.teams.find(x=>x.id===t.id);const removed=(prior?.members||[]).filter(id=>!t.members.includes(id));if(removed.length)log(s,t.voyage,t.name,`移回待分组：${removed.map(id=>s.people.find(p=>p.id===id)?.name||id).join('、')}`);for(const x of s.teams){if(x.id!==t.id&&x.kind===t.kind&&x.voyage===t.voyage){const moved=x.members.filter(id=>t.members.includes(id));if(moved.length)log(s,t.voyage,x.name,`转出 ${moved.length} 人至 ${t.name}`);x.members=x.members.filter(id=>!t.members.includes(id));}}
 if(prior)Object.assign(prior,t);else{t.id='GR'+Date.now()+'-'+s.teams.length;s.teams.push(t);}log(s,t.voyage,t.name,`${kinds[t.kind]}安排：${t.members.length}/${t.capacity}人；${t.basis||'人工确认'}`);return t;
}
const fields=[['name','姓名'],['surname','英文姓'],['given','英文名'],['gender','性别'],['birth','出生日期'],['nationality','国籍'],['passport','护照号'],['expiry','护照有效期'],['visa','签证'],['photo','照片'],['order','订单号'],['schedule','团期编号'],['cabin','舱型'],['room','房号'],['relation','同行关系'],['preferences','客人偏好'],['diet','特殊饮食'],['allergy','过敏说明'],['tour','分团'],['leader','领队'],['missing','资料缺口']];
const templates={msc:{name:'地中海邮轮（原型版）',keys:['surname','given','gender','birth','nationality','passport','expiry','room','diet','allergy','missing'],heads:['Surname','Given name','Gender','Date of birth','Nationality','Passport number','Expiry date','Cabin number','Special diet','Allergy details','Missing documents']},royal:{name:'皇家加勒比（原型版）',keys:['name','surname','given','birth','passport','nationality','room','diet','allergy','missing']},costa:{name:'歌诗达邮轮（原型版）',keys:['name','gender','birth','passport','expiry','room','visa','diet','allergy','missing']},voyage:{name:'航次完整名单',keys:fields.map(f=>f[0])}};
function voyageEnd(v){return root.CaesarCruiseInventory?.read().voyages.find(x=>x.id===v)?.back||'';}
function exportGrid(s,v,ids,keys,heads){const rows=guests(s,v).filter(p=>ids.includes(p.id)).map(p=>{const g=groupOf(s,v,p);const values={...p,...Object.fromEntries(['order','schedule','cabin','room','relation'].map(k=>[k,g[k]])),preferences:p.preferences.join('、'),missing:missing(p,voyageEnd(v)).join('、')||'已齐'};Object.keys(kinds).forEach(k=>{const t=teamFor(s,v,k,p.id);values[k]=t?[t.name,t.place].filter(Boolean).join(' / '):'未分配';});return keys.map(k=>values[k]??'');});return [heads||keys.map(k=>fields.find(f=>f[0]===k)?.[1]||k),...rows];}
function manifestFacts(s,v,ids){return guests(s,v).filter(p=>ids.includes(p.id)).map(p=>({id:p.id,person:clone(p),group:clone(groupOf(s,v,p)),teams:s.teams.filter(t=>t.voyage===v&&activeGroup(t)&&t.members.includes(p.id)).map(t=>({kind:t.kind,name:t.name,place:t.place}))}));}
function manifestDiff(s,r){if(!r.facts)return {changed:0,unknown:true};const ids=r.scope==='voyage'?guests(s,r.voyage).map(p=>p.id):r.ids;const now=manifestFacts(s,r.voyage,ids);const previous=r.facts.map(fact=>({...fact,teams:fact.teams?.filter(activeGroup)||[]}));const all=[...new Set([...previous.map(x=>x.id),...now.map(x=>x.id)])];return {changed:all.filter(id=>JSON.stringify(previous.find(x=>x.id===id))!==JSON.stringify(now.find(x=>x.id===id))).length,unknown:false};}
function manifestStatus(s,v,ids){if(!ids.length)return {text:'暂无名单',changed:0};const sub=s.submissions.find(r=>r.voyage===v&&ids.every(id=>s.exports.find(x=>x.id===r.exportId)?.ids?.includes(id)));if(!sub)return {text:'未提交',changed:0};const ex=s.exports.find(x=>x.id===sub.exportId),diff=manifestDiff(s,ex);return {text:diff.unknown?'原提交待核对':diff.changed?'需补报':sub.shipStatus||'待船方确认',changed:diff.changed,submission:sub};}
function saveExport(s,v,template,ids,grid,scope='current'){const r={id:'MD'+Date.now()+'-'+s.exports.length,voyage:v,template,at:stamp(),count:ids.length,missing:guests(s,v).filter(p=>ids.includes(p.id)&&missing(p,voyageEnd(v)).length).length,revision:s.revision,ids:clone(ids),scope,facts:manifestFacts(s,v,ids),grid:clone(grid)};s.exports.unshift(r);return r;}
function submitManifest(s,id,data){const r=s.exports.find(x=>x.id===id);if(!r)throw Error('请先导出一份名单，再登记该版本提交结果');if(s.submissions.some(x=>x.exportId===id))throw Error('该名单版本已登记提交，请查看原记录');const item={id:'TJ'+Date.now(),exportId:r.id,voyage:r.voyage,at:stamp(),count:r.count,missing:r.missing,template:r.template,revision:r.revision,...data};s.submissions.unshift(item);return item;}
const api={log,manifestFacts,manifestDiff,manifestStatus,KEY,ROOM_KEY,V,preferences,kinds,clone,stamp,seed,read,write,guests,groupOf,roomError,roomChoices,roomOccupants,cabinCode,cabinDefinitions,roomCapacity,salesRooms,checkBookingRooms,assign,suggest,applySuggestions,importFields,importHeaders,importCheck,importRooms,missing,savePerson,teamFor,validateTeam,saveTeam,fields,templates,exportGrid,saveExport,submitManifest};
if(typeof module!=='undefined')module.exports=api;root.CaesarCruiseRooms=api;
})(typeof window!=='undefined'?window:globalThis);
