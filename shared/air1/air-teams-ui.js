/* 一团一行。原单处理，团队页按旅客核对行程和款项。 */
(function(){
 'use strict';
 const root=document.querySelector('#air-teams'),$=s=>root.querySelector(s);
 const T=AirTeams,M=AirOrders,A=AirCustomers,B=AirBusiness,I=AirInventory,D=AirSourceDemand,X=AirOrdersExcel,C=AirCharterOrder;
 const q=new URLSearchParams(location.search),day=M.businessDay(),views=['名单与出票','机位使用','关联订单','费用与结算','收付款'];
 const legacyViews=new Map([['机位与需求','机位使用'],['订单与退改','关联订单'],['款项与票据','收付款']]);
 if(legacyViews.has(q.get('view')))q.set('view',legacyViews.get(q.get('view')));
 const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const u=encodeURIComponent;
 const btn=(text,action,id='',kind='btn btn-secondary')=>`<button type="button" class="${kind}" data-at="${action}" data-id="${E(id)}">${E(text)}</button>`;
 const primary=(text,a,i)=>btn(text,a,i,'btn btn-primary'),link=(text,a,i)=>btn(text,a,i,'ab-link');
 const href=(text,path)=>`<a class="ab-link" href="${E(path)}">${E(text)}</a>`;
 const line=(x,y='')=>`<span class="ab-line">${E(x)}</span>${y?`<span class="ab-line ab-muted">${E(y)}</span>`:''}`;
 const heading=(title,actions='')=>`<div class="at-line"><h2>${E(title)}</h2>${actions}</div>`;
 const opts=(items,value)=>items.map(x=>{const [k,label]=Array.isArray(x)?x:[x,x];return `<option value="${E(k)}" ${k===value?'selected':''}>${E(label)}</option>`;}).join('');
 const select=(key,title,items,value)=>`<select class="at-select" name="${key}" aria-label="${E(title)}">${opts(items,value)}</select>`;
 const field=(title,key,value,type='text')=>`<label>${E(title)}${Array.isArray(type)?select(key,title,type,value):`<input name="${key}" type="${type}" value="${E(value)}">`}</label>`;
 const grid=s=>`<div class="at-grid">${s}</div>`;
 const table=(titles,rows,empty='暂无记录',outer=false)=>`<div class="${outer?'table-wrap':'at-tbl'}"><table class="${outer?'at-list':''}"><thead><tr>${titles.map(x=>'<th>'+E(x)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')||`<tr><td colspan="${titles.length}" class="at-empty">${E(empty)}</td></tr>`}</tbody></table></div>`;
 const cash=n=>n==null?'—':(g.currency==='CNY'?'¥':g.currency+' ')+Number(n).toLocaleString('zh-CN',{maximumFractionDigits:2});
 const tabs=(items,active,action)=>`<div class="tab-bar at-tab">${items.map(([name,count])=>`<button type="button" class="tab-item ${active===name?'active':''}" data-at="${action}" data-id="${name}">${name}${count==null?'':'<span class="tab-count">'+count+'</span>'}</button>`).join('')}</div>`;
 const set=(key,value)=>value?q.set(key,value):q.delete(key);
 const state=()=>history.replaceState(null,'',location.pathname+(q.size?'?'+q:''));
 const orderUrl=o=>'air-order-detail.html?'+new URLSearchParams({id:o.id,teamBack:q.toString()});
 const saleUrl=s=>'../../sales/orders-detail.html?orderNo='+u(s)+'&fromAir=1';
 const sale=s=>g.internal&&s?href(s,saleUrl(s)):E(s||'—');
 const ledger=s=>'../finance/air-settlement.html?id='+u(s.id);
 const original=o=>!o.archive&&data.orders.some(x=>x.id===o.id)?href(o.id,orderUrl(o)):E(o.id);
 let data,clients,inventory,db,close,all,g,view,rows,file,version,files;
 let batches=[],review=null,importing=null;
 const operators=()=>[...new Set([g.operator,'孙丽','王芳','陈红'])];
 function reload(){
   data=M.load();db=B.load();inventory=I.load();close=AirClose.load();
   const funds=AirFunds.load();clients=A.load(funds);
   if(!data.teamExampleVersion){T.examples(data,clients);M.save(data);}
   if(T.syncSeats(data.orders,inventory))I.save(inventory);
   all=T.list(data,inventory,db,funds,close);
   if(!q.has('team')&&q.has('order')&&!q.has('sale')){
     const order=q.get('order'),match=all.find(x=>x.orders.some(o=>o.id===order));
     if(match)set('team',match.key);else set('q',order);
     q.delete('order');
   }
   if(!q.has('team')&&(q.has('sale')||q.has('group'))){
     const matches=all.filter(x=>x.internal&&(q.has('group')?x.no===q.get('group'):x.roster.some(r=>r.source===q.get('sale')&&(!q.has('order')||r.orders.includes(q.get('order'))))));
     if(matches.length===1){
       set('team',matches[0].key);
       if(q.has('sale'))set('view',views[0]);
       else if(!views.includes(q.get('view')))set('view',views[0]);
     }
     else set('q',q.get('sale')||q.get('group'));
     q.delete('group');
   }
   g=all.find(x=>x.key===q.get('team'));
   if(!g)q.delete('team');
   view=views.includes(q.get('view'))?q.get('view'):views[0];
   if(g)set('view',view);
   state();render();
 }
 function save(){if(!M.save(data))throw Error('本次资料未保存，请检查浏览器会话空间');reload();}
 function render(){
   root.innerHTML=(g?detail():list())+'<div role="alert"></div><div id="at-drawer" data-static="true" data-drawer-title-ready="true" class="modal-overlay drawer-overlay" aria-hidden="true"></div>';
 }
 function list(){
   const term=(q.get('q')||'').toLowerCase(),type=q.get('type'),owner=q.get('operator'),filter=q.get('filter')||'全部';
   const filtered=all.filter(x=>(!type||type===(x.internal?'内部':'外部'))&&(!owner||x.operator===owner)&&
     [x.no,x.customer,x.productName,x.department,...x.history.flatMap(h=>[h.oldNo,h.newNo]),...x.sources.map(s=>s.orderNo),...x.roster.flatMap(p=>[p.p.name,p.source,...p.legs.map(y=>y.t.ticket)]),...x.orders.flatMap(o=>[o.id,...(o.previousGroups||[])])].join(' ').toLowerCase().includes(term));
   const filters={'全部':()=>true,'草稿':x=>x.drafts.length,'待建单':x=>x.status!=='已转出'&&(!x.orders.length||T.available(x).length>0),'名单待核':x=>x.newRoster,'临近截止':x=>x.deadline&&x.deadline.slice(0,10)<=I.addDays(day,2),'未完航段':x=>x.missing||x.unassigned||x.planned,'票号待查':x=>x.waiting,'未提结算':x=>x.unsubmitted,'全程已出':x=>x.status==='全程已出'};
   const records=filtered.filter(filters[filter]||filters.全部);
   const search=`<div class="filter-card"><input name="q" aria-label="搜索团队" placeholder="团号、客户、旅客、销售单、订单或票号" value="${E(q.get('q'))}">${select('type','团队类型',[['','全部团队'],['内部','内部团队'],['外部','外部团队']],type)}${select('operator','经办人',[['','全部经办'],...[...new Set(all.map(x=>x.operator))].map(n=>[n,n==='孙丽'?'本人 · 孙丽':n])],owner)}${btn('搜索','search')+btn('重置','reset')}</div>`;
   const results=table(['团号 / 产品','结算客户 / 部门','出发 / 回团','最近截止','认领','名单','全程已出','未完航段','经办','供票进度','操作'],records.map(x=>[
     line(x.no||'待核归属',x.productName),line(x.customer||'客户待核',x.internal?x.department:x.customerType+' · '+x.currency),line(x.start||'—',x.end),
     x.deadline?line(x.deadlineConflict?'期限待核':x.dueType,x.deadline.replace('T',' ')):'—',x.claimed|| (x.quota?'已分 '+x.quota.allocated:'—'),x.roster.length,x.roster.length?x.issued+'/'+x.roster.length:'—',progressText(x,'<br>'),E(x.operator),
     `<span class="tag ${x.status==='全程已出'?'tag-green':x.status==='出票中'?'tag-blue':'tag-gray'}">${x.status}</span>`,
     link('详情','open',x.key)
   ]),'没有符合条件的团队',true);
   return AirList.html('<header class="list-page-head"><h1>团队供票</h1></header><section class="ab-surface">'+search+tabs(Object.entries(filters).map(([n,f])=>[n,filtered.filter(f).length]),filter,'filter')+results+'</section>');
 }
 function detail(){
   const t=g.total,extras=g.history.map(x=>[x.time,x.orderId?x.to===g.key?'转入':'转出':'改号',x.oldNo+' → '+x.newNo,x.orderId,x.reason].map(E).join(' · '));
   const stats=[[g.quota?'已分配 / 可用':'认领 / 可用',g.quota?g.quota.allocated+' / '+g.quota.available:g.claimed?g.claimed+' / '+g.room:'—'],['全程已出',g.issued+' / '+g.roster.length],['未完航段',progressText(g)],['收入',cash(t.sale)],['成本',cash(t.cost)],['业务毛利',cash(t.profit)],['实收 / 未收',cash(t.received)+' / '+cash(g.receivable)],['实付 / 未付',cash(t.paid)+' / '+cash(g.payable)]];
   const canMove=g.no&&g.status!=='已转出'&&!g.orders.some(o=>o.archive);
   const area=[roster,demand,orders,fees,money][views.indexOf(view)]();
   return `<header class="at-card"><div class="at-line">${link('返回','back')}<h1>${E(g.no||'待核归属')}　${E(g.productName)}</h1><span class="tag tag-blue">${g.status}</span>${canMove?btn('改号 / 转团','move'):''}</div>
     <div class="at-meta">${[g.internal?'内部供票':'外部团队',g.company+' → '+g.customer,g.currency,g.department,[g.start,g.end].filter(Boolean).join(' 至 '),'经办 '+g.operator,g.deadline&&g.dueType+'截止 '+g.deadline.replace('T',' ')+(g.deadlineConflict?' · 晚于首程，适用航段待核':'')].filter(Boolean).map(E).join('　·　')}</div>
     ${g.drafts.length?`<div class="at-meta">草稿 ${g.drafts.length} 单，金额未计入汇总</div>`:''}
     <dl class="at-stats">${stats.map(([k,v])=>`<div><dt>${k}</dt><dd>${E(v)}</dd></div>`).join('')}</dl>
     ${extras.length?`<details class="at-history"><summary>团号变更记录（${extras.length}）</summary>${extras.join('<br>')}</details>`:''}</header>
     <section class="ab-surface">${tabs(views.map(n=>[n]),view,'view')}<div class="at-body">${area}</div></section>`;
 }
 function progressText(team,separator=' · '){
   const items=[team.missing&&team.missing+' 段待出',team.unassigned&&team.unassigned+' 人待安排',team.planned&&'草稿 '+team.planned+' 段'].filter(Boolean);
   return items.join(separator)||(team.roster.length?'0 段':'—');
 }
 function demand(){
   let out=heading('本团机位');
   if(g.quota){
     const s=g.quota;
     out+=table(['采购编号','往返航班','本团分配','订单占用','本团可用','公共余位'],[[E(s.id),line(s.flight,s.backFlight),s.allocated,s.occupied,s.available,s.publicAvailable??'—']]);
   }else out+=table(['采购编号','往返航班','认领','占用','已出','剩余','交名单 / 出票截止'],g.claims.map(({r,a})=>[href(r.id,'resource-procurement-inventory.html?kind=air&contractNo='+u(r.id)),line(r.out,r.back),a.qty,a.occupied,a.issued,I.ended(r)||r.status!=='执行中'?'不可用':a.qty-a.occupied,line(r.rosterDue||'—',r.issueDue)]),'本团未认领机位');
   const used=g.orders.filter(o=>o.seat||o.seatRequest||o.legs.some(l=>l.flight));
   if(used.length)out+=heading('订单用位')+table(['机票订单','机位 / 采购依据','航班 / 日期','乘客','订单状态'],used.map(o=>[
     original(o),E(o.seat||o.seatRequest||'按原单采购'),o.legs.map(l=>line(l.flight||'—',l.date)).join(''),o.people.length,E(M.orderStage(o))]));
   return out;
 }
 function sourceLog(s){
   const log=s.log.map(x=>[x.time,x.version?'第 '+x.version+' 版':'',x.action,x.who,x.receiver&&x.action==='确认名单'?'交 '+x.receiver:'',x.peopleIds?.length?x.peopleIds.length+' 人':'',x.basis].filter(Boolean).map(E).join(' · ')).join('<br>');
   return `<details class="at-log"><summary>${E(s.basis)}</summary>${log}</details>`;
 }
 function sources(){
   const visible=g.sources.filter(s=>!q.has('sale')||s.orderNo===q.get('sale'));
   batches=[];
   const done=[],other=[];
   for(const s of visible){
     if(s.state==='已接收'){done.push(s);continue;}
     if(s.state==='已退回'){other.push(s);continue;}
     const action=s.state==='待计调核对'?'确认名单':'接收名单',receiver=s.receiver||g.operator;
     const separate=T.separate(g,s);
     let group=!separate&&batches.find(x=>!x.separate&&x.action===action&&x.receiver===receiver);
     if(!group){group={action,receiver,separate,items:[]};batches.push(group);}
     group.items.push(s);
   }
   let html='';
   for(const pending of g.pendingImports){
     html+=`<div class="at-unresolved"><span>${E(pending.file)}　待修正 ${pending.rows.length} 行</span>${link('修正剩余行','resume-import',pending.id)}</div>`;
   }
   batches.forEach(({items,action,receiver,separate},i)=>{
     const choose=items.length>1;
     const title=action==='确认名单'?'待计调核对':'待票务接收 · '+receiver;
     const count=items.reduce((n,s)=>n+s.people.length,0);
     const choice=choose?`<label><input class="at-all" type="checkbox" checked> 全选</label>`:'';
     const warning=separate?`<span class="at-warn">${E(separate)} · 单独核对</span>`:'';
     const lines=items.map(s=>[
       ...(choose?[`<input type="checkbox" name="source" value="${E(s.orderNo)}" aria-label="选择 ${E(s.orderNo)}" checked>`]:[]),
       sale(s.orderNo),'第 '+s.version+' 版',s.people.length+' 人',sourceLog(s),link('退回','reject',s.orderNo)
     ]);
     html+=`<section class="at-batch" data-batch="${i}"><div class="at-line"><strong>${E(title)}</strong>${warning}${choice}<span class="at-count">${items.length} 笔 · ${count} 人</span>${primary(action,'handoff',i)}</div>`+
       table([...(choose?['本次']:[]),g.internal?'来源销售单':'名单批次','版本','人数','依据与记录','操作'],lines)+'</section>';
   });
   if(done.length||other.length){
     html+=table([g.internal?'来源销售单':'名单批次','版本','人数','依据与记录','名单状态','接收人 / 处理'],[...other,...done].map(s=>[
       sale(s.orderNo),'第 '+s.version+' 版',s.people.length+' 人',sourceLog(s),
       line(s.state,s.state==='已退回'?s.log.at(-1).basis:''),
       s.state==='已接收'?E(s.log.at(-1)?.who||s.receiver||'—'):g.internal?'待销售修正':link('修正重交','revise',s.orderNo)
     ]));
   }
   const pending=g.orders.filter(o=>(D.active(o)||o.roster?.pending)&&(!q.has('sale')||D.active(o)?.source.orderNo===q.get('sale')));
   if(pending.length)html+=table(['供票单','当前版本','本次需求'],pending.map(o=>[original(o),o.roster.sourceVersion,E(D.active(o)?.state||'名单更新')]));
   return html;
 }


 function updateBatch(group){
   const inputs=[...group.querySelectorAll('[name=source]')],checked=inputs.filter(x=>x.checked);
   const all=group.querySelector('.at-all');
   all.checked=checked.length===inputs.length;all.indeterminate=checked.length>0&&!all.checked;
   group.querySelector('.at-count').textContent=checked.length+' 笔 · '+checked.reduce((n,x)=>n+g.sources.find(s=>s.orderNo===x.value).people.length,0)+' 人';
   group.querySelector('[data-at=handoff]').disabled=!checked.length;
 }
 function sourceReview(index,ref){
   const batch=batches[index],action=ref?'退回':batch.action;
   const checked=[...root.querySelectorAll('[data-batch="'+index+'"] [name=source]:checked')].map(x=>x.value);
   const picked=ref?g.sources.filter(s=>s.orderNo===ref):batch.items.filter(s=>batch.items.length===1||checked.includes(s.orderNo));
   const who=action==='确认名单'||picked[0].state==='待计调核对'?(g.claims[0]?.a.claim.owner||'张三 · 本团计调'):picked[0].receiver||g.operator;
   const count=picked.reduce((n,s)=>n+s.people.length,0);
   review={action,who,items:picked.map(({orderNo,version,state,receiver})=>({orderNo,version,state,receiver}))};
   const lines=picked.flatMap(s=>s.people.map(p=>{
     const old=s.previous?.find(x=>x.id===p.id);
     return [line(s.orderNo,'第 '+s.version+' 版')+(s.start&&s.start!==g.start||s.end&&s.end!==g.end?line(s.start+' 至 '+s.end):''),line(p.name,p.english),line(p.docNo||'待补',p.docType),
       old?line(old.docNo||'—',old.docNo!==p.docNo?'证件变更':''):s.previous?.length?'本次新增':'—',E(p.expiry||'—')];
   }));
   const removed=picked.flatMap(s=>(s.previous||[]).filter(prev=>!s.people.some(p=>p.id===prev.id)).map(x=>x.name));
   const list=table(['来源 / 版本','旅客','证件号码','原证件号码','有效期'],lines);
   const target=action==='确认名单'?field('交给票务','receiver',batch.receiver,operators()):'';
   drawer(action+' · '+picked.length+' 笔 '+count+' 人',
     heading(g.no+' · '+g.customer)+`<p class="at-meta">${E(g.start)} 至 ${E(g.end)}　经办 ${E(who)}</p>`+list+
     (removed.length?`<p class="at-warn">本版移除：${E(removed.join('、'))}</p>`:'')+
     grid(field(action==='退回'?'退回原因':'处理依据','basis',action==='退回'?'证件资料请重新核对':'名单及出行日期已核对')+target),
     primary(action,'submit-source'));
 }
 function roster(){
   const active=g.roster.filter(x=>(!q.has('sale')||x.source===q.get('sale'))&&(!q.has('order')||x.orders.includes(q.get('order'))));
   const visible=active.filter(x=>!q.has('gap')||!x.orders.length||x.toArrange||x.missing.length||x.legs.some(y=>y.draft));
   const legs=new Map();
   for(const x of active)for(const y of x.legs.filter(y=>!y.retired&&!y.draft)){
     const k=[y.leg.date,y.leg.flight,y.leg.from,y.leg.to].join(' / ');
     if(!legs.has(k))legs.set(k,{l:y.leg,total:0,issued:0});
     const group=legs.get(k);group.total++;if(y.issued)group.issued++;
   }
   const actions=(g.internal&&g.claims.length&&!g.sources.length&&!g.orders.length?primary('引用销售名单','claim'):'')+(active.some(x=>x.legs.some(l=>!l.retired))&&!g.orders.some(o=>o.archive)?btn('导出航司名单','export'):'')+
     (T.available(g).some(x=>active.includes(x))?primary('选择旅客建单','build'):'');
   let html=heading('来源与名单',actions);
   if(q.has('sale'))html+=`<div class="at-meta">来源销售单　${E(q.get('sale'))}　${link('查看全团','clear-sale')}</div>`;
   html+=sources();
   if(g.repairs.length)html+=table(['机票订单','导入名单','待修正'],g.repairs.map(({o,b})=>[original(o),E(b.file),b.pending.length+' 行']));
   if(!g.roster.length&&g.drafts.length&&!g.repairs.length)html+=table(['机票订单','状态'],g.drafts.map(o=>[original(o),'草稿']));
   if(legs.size)html+=table(['行程','航班 / 日期','航线','实际承运','已出 / 应出','未完'],[...legs.values()].map(({l,total,issued})=>[l.additional?'联运':'主段',line(l.flight,l.date),E(l.from+' → '+l.to),E(l.carrier),issued+' / '+total,total-issued||'—']));
   html+=heading('旅客与航段（'+visible.length+' 人）',btn(q.has('gap')?'全部旅客':'只看未齐','gap'));
   html+=table(['旅客 / 证件','来源','始发地','航班 / 航段','票号 / 结果','机票订单'],visible.map(x=>{
     const p=x.p,gaps=M.docGaps(p,{legs:x.legs.map(y=>y.leg)}),status=gaps.length?gaps.join('、'):p.docType+' · '+p.docNo;

     const paths=x.legs.map(y=>E(y.leg.flight+'　'+y.leg.from+' → '+y.leg.to)).concat((x.toArrange||[]).map(l=>E(l.flight+' 待安排'))).join('<br>');
     const tickets=x.legs.map(y=>y.draft?'草稿':y.issued?E(y.t.ticket):`<span class="at-warn">${E(y.t.state)}</span>`).join('<br>');
     const orders=x.orders.map(id=>original(g.orders.find(o=>o.id===id)||{id,archive:true})).join('<br>');
     return [line(p.name,status),g.internal?sale(x.source):E(p.sourceName||x.source||'订单录入'),E(p.origin||'—'),paths||'待分配',tickets||'—',orders||(g.sources.some(s=>s.orderNo===x.source&&s.state!=='已接收')?'待核名单':'待建单')];
   }),'当前没有待核对的旅客');
   return html;
 }
 function changes(){
   return table(['退改单','机票订单','类型','调整收入','调整成本','状态','是否计入'],g.changes.map(x=>[href(x.id,'air-changes.html?id='+u(x.id)),original(g.orders.find(o=>o.id===x.orderId)||{id:x.orderId,archive:true}),E(x.type),cash(x.saleDelta),cash(x.costDelta),E(x.state),x.effective?'已生效':'未计入']),'暂无退改及费用调整');
 }

 function orders(){
   let html=heading('机票订单')+table(['订单号','来源','人数','全程已出','未完航段','状态'],g.orders.map(o=>{
     const rows=g.roster.map(p=>p.legs.filter(y=>y.order===o.id&&!y.retired)).filter(r=>r.length);
     const count=rows.filter(r=>r.every(y=>y.issued)).length;
     return [original(o),E(T.orderSources(o).join('、')||g.no),o.people.length,count,rows.flat().filter(y=>!y.issued).length,E(M.orderStage(o))];
   }),'暂无机票订单');
   if(g.changes.length)html+=heading('关联退改单')+table(['退改单','机票订单','类型','状态'],g.changes.map(x=>[href(x.id,'air-changes.html?id='+u(x.id)),original(g.orders.find(o=>o.id===x.orderId)||{id:x.orderId,archive:true}),E(x.type),E(x.state)]));
   const changed=g.roster.flatMap(x=>x.legs.filter(y=>y.old?.ticket&&y.old.ticket!==y.t.ticket).map(y=>[E(x.p.name),E(y.leg.flight),E(y.old.ticket),E(y.t.ticket||y.t.state)]));
   return html+(changed.length?heading('换开前后票号')+table(['旅客','航班','原票','当前票号'],changed):'');
 }
 function fees(){
   const lines=g.lines.map(l=>[original(l.o),cash(l.sale),cash(l.cost),cash(l.sale==null||l.cost==null?null:l.sale-l.cost),g.settlements.filter(s=>s.lines.some(x=>x.orderId===l.o.id)).map(s=>href(s.id,ledger(s))).join('、')||'未提结算']);
   const receiver=window.AirInternalCost,receipts=receiver.load();
   function delivery(s){
     if(!s.internal)return '—';
     const sent=s.delivery?.state;
     if(sent!=='已送达')return E(sent||'待审批');
     try{return line(sent,receiver.view(receipts,receiver.source(db,s.parent||s.id)).state);}
     catch(_){return line(sent,'接收记录待核');}
   }
   const approved=g.settlements.map(s=>{
     const version=s.versions.at(-1),t=version&&B.total(version.lines.filter(l=>g.orders.some(o=>o.id===l.orderId)));
     return [href(s.id,ledger(s)),line(s.parent?'二次结算':s.kind,s.period),E(s.state),version?'第 '+s.versions.length+' 版':'—',cash(t?.sale),cash(t?.cost),delivery(s)];
   });

   return heading('当前业务金额')+table(['机票订单','收入','成本','业务毛利','结算单'],lines,'尚无订单金额')+
     heading('已审金额与结算记录')+table(['结算单','类型 / 期间','状态','已审版本','确认收入','确认成本','内部推送'],approved,'尚无结算记录')+
     heading('调整明细')+changes();
 }
 function money(){

   const rows=g.lines.filter(l=>!q.has('unpaid')||l.sale!==l.received||l.cost!==l.paid);
   return heading('收付款',btn(q.has('unpaid')?'全部款项':'只看未清','unpaid'))+
     table(['机票订单','结算客户 / 供应商','应收','已收','未收','应付','已付','未付'],rows.map(l=>[
       original(l.o),line(l.o.customer,l.o.supplier),cash(l.sale),cash(l.received),cash(l.sale==null||l.received==null?null:l.sale-l.received),cash(l.cost),line(cash(l.paid),(l.paymentRefs||[]).join('、')),cash(l.cost==null||l.paid==null?null:l.cost-l.paid)]),'当前范围暂无款项')+
     heading('票据与凭证')+
     table(['机票订单','发票记录','凭证记录'],rows.map(l=>[original(l.o),...['invoices','vouchers'].map(k=>l[k].map(x=>line(x.no||x.id,x.state)).join('')||'暂无记录')]));
 }
 let trigger;
 function drawer(title,body,actions){
   const layer=$('#at-drawer');
   if(!layer.classList.contains('show'))trigger=document.activeElement;
   layer.innerHTML=`<section class="modal drawer-modal" role="dialog" aria-modal="true" aria-labelledby="at-title">
     <div class="modal-header"><h2 class="modal-title" id="at-title">${E(title)}</h2><button class="modal-close" type="button" data-at="close" aria-label="关闭">×</button></div>
     <div class="modal-body">${body}<div role="alert"></div></div><div class="modal-footer">${btn('关闭','close')}${actions}</div></section>`;
   layer.classList.add('show');layer.setAttribute('aria-hidden','false');layer.querySelector('input,select,.modal-footer button')?.focus();
 }
 function hide(){const layer=$('#at-drawer');layer.classList.remove('show');layer.innerHTML='';layer.setAttribute('aria-hidden','true');trigger?.focus();}
 function get(name){return $('#at-drawer [name="'+name+'"]')?.value.trim();}
 function saveTeamDraft(ids,seat){
   const fresh=M.load(),records=I.load();
   const team=T.list(fresh,records).find(x=>x.key===g.key);
   if(!team)throw Error('团队已变更，请重新核对');
   const o=T.draft(team,ids,seat,clients);
   T.checkSeats(o,fresh.orders,records);
   o.id='HF'+Date.now();
   o.state='草稿';
   o.editReason=o.priceBasis;
   M.log(o,'保存团队订单草稿','superadmin',{basis:o.editReason});
   fresh.orders.unshift(o);
   if(!M.save(fresh))throw Error('本次草稿未保存，请检查浏览器会话空间');
   set('view','关联订单');
   reload();
   const summary=document.createElement('p');
   summary.className='at-meta';
   summary.setAttribute('role','status');
   summary.textContent='已保存草稿 '+o.id+' · '+o.people.length+' 人，可在机票订单列表继续编辑';
   $('.at-body').prepend(summary);
 }
 function build(batch){
   const candidates=T.available(g).filter(x=>!q.has('sale')||x.source===q.get('sale'));
   const allocations=g.claims.filter(({r,a})=>r.status==='执行中'&&!I.ended(r)&&a.qty>a.occupied).map(({r,a})=>[a.id,r.id+' · '+r.out+' · 可用 '+(a.qty-a.occupied)+' 席']);
   if(g.quota?.available)allocations.push([g.quota.id,g.quota.id+' · '+g.quota.flight+' · 本团可用 '+g.quota.available+' 席']);
   const rows=candidates.map(x=>[`<input type="checkbox" name="traveler" aria-label="${E(x.p.name)}" value="${E(x.key)}"${!batch||x.source===batch?' checked':''}>`,line(x.p.name,x.toArrange?'仅 '+x.toArrange.map(l=>l.flight).join('、'):''),E(x.source),E(x.p.docNo)]);
   drawer('选择旅客建单',grid(field('本次使用机位','seat',allocations.length===1&&(g.quota?.available??g.room)>=candidates.length?allocations[0][0]:'',[...allocations,['','待采购机位']]))+table(['本次','旅客','来源','证件'],rows),primary('保存订单草稿','draft'));
 }
 function adjust(){
   const options=[['','整团改号'],...g.orders.filter(o=>(o.teamIntake||!g.internal)&&['草稿','待确认'].includes(o.state)).map(o=>[o.id,'转出订单 '+o.id])];
   drawer('改号 / 转团',grid(field('处理范围','orderId','',options)+field('新团号 / 转入团号','newNo',g.no+'-A')+field('变更依据','reason','客户确认变更团号（演示）'))+'<p class="at-meta">改号保留本团原单。转团按未出票订单处理，转入后重新核对机位。已出票或已有收付的订单请回原单办理变更。</p>',primary('确认变更','apply-move'));
 }


 function preview(){
   const r=g.requests[0],revise=importing.revise;
   const checked=T.importRows(revise?{...r,sources:r.sources.filter(x=>x.orderNo!==revise)}:r,rows);
   const lines=checked.map((p,i)=>[p.sourceRow,E(p.reason||'可接收'),...C.importFields.map((k,j)=>
     `<input data-row="${i}" name="${k}" aria-label="${p.sourceRow} · ${E(C.importHeaders[j])}" value="${E(p[k])}">`)]);
   const fileSelect=revise||importing.pending?'':`<input type="file" name="manifest" accept=".xlsx,.csv">`;
   const mode=operators().map(name=>[name,name===r.operator?name+' · 本人核准并接收':'交 '+name+' 接收']);
   const target=revise?'':grid(field('接收方式','importReceiver',importing.receiver,mode));
   drawer(revise?'修正退回名单':'导入客户名单',heading(g.customer+' · '+g.no,fileSelect?btn('下载模板','template'):'')+
     `<p class="at-meta">${E(file)}　经办 ${E(r.operator)}　共 ${rows.length} 人</p>${fileSelect}${target}`+
     table(['行','核对结果',...C.importHeaders],lines),
     btn('重新核对','preview')+primary(revise?'修正并重交':importing.receiver===r.operator?'导入并接收':'导入待接收','apply-import'));
 }
 function exportView(){
   const roster=g.roster.filter(x=>(!q.has('sale')||x.source===q.get('sale'))&&(!q.has('order')||x.orders.includes(q.get('order'))));
   files=T.files({...g,roster},version,close);
   const versions=[...new Set(files.map(f=>f.carrier))].map((c,i)=>field(c,'version'+i,files.find(f=>f.carrier===c).version,close.templates.filter(t=>t.carrier===c&&t.state!=='停用').map(t=>t.version)));
   drawer('导出航司名单',grid(versions.join(''))+table(['实际承运','模板版本','始发地','全程航班','人数','人段'],files.map(f=>[E(f.carrier),E(f.version),E(f.origin),E(f.route),f.people,f.rows.length]))+
     '<p class="at-meta">使用演示模板，正式格式须经航司确认。每家航司只接收自己承运的航段。</p>',primary('下载名单','download'));
 }
 async function download(){
   const JSZip=window.JSZip || await window.caesarLoadLibrary('JSZip');const zip=new JSZip();
   for(const [i,f] of files.entries()){
     const filename=[i+1,f.carrier,f.origin,f.people+'人',f.version,'修订'+f.revision].join('-');
     const blob=await X.workbook([],null,[f.headers,...f.rows]);zip.file(filename+'.xlsx',await blob.arrayBuffer());
   }
   const a=document.createElement('a');a.href=URL.createObjectURL(await zip.generateAsync({type:'blob'}));a.download=g.no+'-航司名单.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
 }
 function fail(error){
   const msg=$('.show [role=alert]')||$('[role=alert]');msg.textContent=error.message;msg.scrollIntoView({block:'nearest'});
 }
 root.addEventListener('input',e=>{const t=e.target;if(t.hasAttribute('data-row'))rows[t.dataset.row][t.name]=t.value.trim();});
 root.addEventListener('change',async e=>{
   try{
     const t=e.target;
     if(t.matches('.at-all,[name=source]')){
       const group=t.closest('.at-batch');
       if(t.matches('.at-all'))for(const input of group.querySelectorAll('[name=source]'))input.checked=t.checked;
       return updateBatch(group);
     }
     if(t.name==='importReceiver'){
       importing.receiver=t.value;
       $('#at-drawer [data-at=apply-import]').textContent=t.value===g.requests[0].operator?'导入并接收':'导入待接收';
     }
     if(t.name==='manifest'&&t.files.length){
       const f=t.files[0],incoming=await X.readRoster(f);
       if(!incoming.length)throw Error('未读到旅客，请核对表头。当前名单保持不变');
       file=f.name;rows=incoming;preview();
     }
     if(t.name?.startsWith('version')){
       const carrier=[...new Set(files.map(f=>f.carrier))][Number(t.name.slice(7))];
       version[carrier]=t.value;exportView();
     }
   }catch(err){fail(err);}
 });
 function openTeam(key,name){
   set('team',key);set('view',name);reload();
 }
 async function act(a,id){
   switch(a){
     case 'close':return hide();
     case 'search':for(const k of ['q','type','operator'])set(k,$('[name="'+k+'"]').value.trim());break;
     case 'reset':for(const k of [...q.keys()])q.delete(k);break;
     case 'filter':set('filter',id);break;
     case 'open':return openTeam(id);
     case 'back':for(const k of ['team','view','sale','order','gap','unpaid'])q.delete(k);break;
     case 'view':set('view',id);break;
     case 'gap':case 'unpaid':set(a,q.has(a)?'':'1');break;
     case 'clear-sale':q.delete('sale');q.delete('order');break;
     case 'claim':{
       const sales=T.claimLists(g);
       return drawer('引用销售名单',table(['来源销售单','名单人数','旅客'],sales.map(s=>[line(s.orderNo,s.demo?'销售名单（演示）':''),s.people.length,E(s.people.map(p=>p.name).join('、'))]))+
         '<p class="at-meta">名单来自销售订单，证件资料在原销售单维护。</p>',primary('提交计调核对','receive'));
     }
     case 'receive':{
       T.receiveClaim(data,g);
       set('view',views[0]);return save();
     }
     case 'handoff':return sourceReview(id);
     case 'reject':return sourceReview('',id);
     case 'submit-source':{
       const fresh=M.load(),team=T.list(fresh,I.load()).find(x=>x.key===g.key);
       if(!team)throw Error('团队已变更，请重新核对');
       T.handoffBatch(team,review.items,review.action,{basis:get('basis'),who:review.who,receiver:get('receiver')});
       data=fresh;return save();
     }
     case 'skip-duplicates':T.skipDuplicates(g.requests[0],id);return save();
     case 'resume-import':{
       const batch=g.pendingImports.find(x=>x.id===id);
       importing={pending:id,receiver:batch.receiver};
       rows=M.copy(batch.rows);file=batch.file;return preview();
     }
     case 'revise':{
       const s=g.sources.find(x=>x.orderNo===id);
       importing={revise:id};file=s.basis;rows=M.copy(s.people);return preview();
     }
     case 'preview':return preview();
     case 'template':return X.download('团队名单.xlsx',[],null,[C.importHeaders]);
     case 'apply-import':{
       if(importing.revise){
         T.reviseList(g.requests[0],importing.revise,rows);return save();
       }
       const result=T.importList(g.requests[0],rows,file,importing);
       set('view',views[0]);save();
       rows=result.skipped;importing.pending=result.importId;
       const summary=result.direct?'已接收 ':'待 '+importing.receiver+' 接收 ';
       const next=result.direct&&result.accepted?btn('选择旅客建单','build-import',result.no):'';
       const skip=rows.some(p=>p.reason==='证件重复')?btn('排除重复行','skip-duplicates',result.importId):'';
       return drawer('名单导入结果',heading(summary+result.accepted+' 人 · 待修正 '+rows.length+' 人')+
         table(['原行','姓名','证件','结果'],rows.map(x=>[x.sourceRow,E(x.name),E(x.docNo),E(x.reason)]),'本批核对完成'),
         skip+next+(rows.length?primary('修正剩余行','preview'):''));
     }
     case 'build-import':return build(id);
     case 'build':return build();
     case 'draft':{
       const ids=[...root.querySelectorAll('[name="traveler"]:checked')].map(x=>x.value);
       return saveTeamDraft(ids,get('seat'));
     }
     case 'export':version={};return exportView();
     case 'download':return download();
     case 'move':return adjust();
     case 'apply-move':{
       const change=T.move(data,g,inventory,get('newNo'),get('reason'),get('orderId'));
       I.save(inventory);set('team',change.to);return save();
     }
   }
   reload();
 }
 root.addEventListener('click',e=>{
   const b=e.target.closest('[data-at]');if(!b)return;
   e.preventDefault();act(b.dataset.at,b.dataset.id).catch(fail);
 });
 root.addEventListener('keydown',e=>{
   if(e.key==='Enter'&&e.target.name==='q')act('search').catch(fail);
   if(e.key==='Escape'&&$('#at-drawer.show'))hide();
 });
 window.addEventListener('pageshow',e=>{if(e.persisted)reload();});
 reload();
})();
