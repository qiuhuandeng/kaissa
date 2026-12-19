(function(){
'use strict';
const M=window.AirOrders,D=window.AirSourceDemand;if(!M||!D)return;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=(v,c='CNY')=>v===null||v===''?'待补':c+' '+Number(v).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const button=(name,action,primary=false)=>'<button type="button" class="btn '+(primary?'btn-primary':'btn-secondary')+'" data-as="'+action+'">'+name+'</button>';
const facts=rows=>'<dl class="as-facts">'+rows.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v??'—')+'</dd></div>').join('')+'</dl>';
const field=(name,key,v,type='text')=>'<label class="as-field"><span>'+esc(name)+'</span><input data-as-field="'+key+'" aria-label="'+esc(name)+'" type="'+type+'" value="'+esc(v)+'"></label>';
const section=(title,body)=>'<section class="as-section"><h3>'+esc(title)+'</h3>'+body+'</section>';
let host=null,dirty=false,trigger=null,context=null;
function mount(){if(host)return;host=document.createElement('div');host.id='air-source-demand-app';host.innerHTML='<div id="as-demand-dialog" class="modal-overlay drawer-overlay" data-static="true" aria-hidden="true"><div class="modal drawer-modal drawer-lg" role="dialog" aria-modal="true" aria-labelledby="as-title"><div class="modal-header"><h2 class="modal-title" id="as-title"></h2><button type="button" class="modal-close" data-layer-close-ready="true" data-as="close" aria-label="关闭供票需求">×</button></div><div class="modal-body"><div id="as-body"></div><div class="as-error" id="as-error" role="alert" hidden></div></div><div class="modal-footer" id="as-footer"></div></div></div>';document.body.append(host);
 host.addEventListener('input',()=>{dirty=true;});
 host.addEventListener('change',e=>{dirty=true;const card=e.target.closest('[data-as-order]');if(card&&e.target.matches('[data-as-select]'))card.querySelector('.as-order-body').hidden=!e.target.checked;});
 host.addEventListener('click',e=>{const btn=e.target.closest('[data-as]');if(!btn)return;e.preventDefault();e.stopPropagation();try{act(btn.dataset.as);}catch(err){const el=host.querySelector('#as-error');el.textContent=err.message;el.hidden=false;el.scrollIntoView({block:'nearest'});}});
 host.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();e.preventDefault();close();}if(e.key==='Tab'){const items=[...host.querySelectorAll('button,input,select,a[href],textarea')].filter(x=>!x.disabled&&x.offsetParent!==null);if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0]?.focus();}}},true);
}
function open(title,body,footer){mount();trigger=document.activeElement;dirty=false;host.querySelector('#as-title').textContent=title;host.querySelector('#as-body').innerHTML=body;host.querySelector('#as-footer').innerHTML=button('关闭','close')+footer;host.querySelector('#as-error').hidden=true;const l=host.querySelector('#as-demand-dialog');l.classList.add('show');l.setAttribute('aria-hidden','false');l.querySelector('button').focus();}
function close(force=false){if(!force&&dirty&&!window.confirm('当前内容未保存，确认离开吗？'))return;host?.querySelector('#as-demand-dialog').classList.remove('show');host?.querySelector('#as-demand-dialog').setAttribute('aria-hidden','true');dirty=false;trigger?.focus();}
function changed(data){
 if(window.AirTeams&&window.AirInventory&&data.orders.some(o=>o.teamIntake?.allocation)){
  const inventory=AirInventory.load();
  if(AirTeams.syncSeats(data.orders,inventory))AirInventory.save(inventory);
 }
 if(!M.save(data))throw Error('浏览器未允许保存，请保留当前页面后重试');dirty=false;window.dispatchEvent(new Event('air-source-demand-updated'));context.onSave?.();}
function peopleChoices(s,o){return '<div class="as-checks">'+s.people.map(p=>'<label><input type="checkbox" data-as-person="'+esc(p.id)+'" '+(!o||o.people.some(x=>x.id===p.id)?'checked':'')+'>'+esc(p.name)+'<span class="text-muted">'+esc(p.id)+'</span></label>').join('')+'</div>';}
function openRoster(getSource,role,onSave){
 const s=D.source(getSource()),data=M.load(),old=D.queued(data,s.orderNo);
 const same=old&&D.sameRoster(old,s);
 context={kind:'queue',getSource,source:s,onSave};
 const people=s.people.map(p=>{
   const prev=old?.people.find(x=>x.id===p.id);
   return '<div class="as-leg"><strong>'+esc(p.name)+'</strong><span>'+esc(p.english)+'</span><span>'+
     esc(p.docType+' '+(p.docNo||'待补'))+'</span>'+(prev&&prev.docNo!==p.docNo?'<span class="text-muted">原证件 '+esc(prev.docNo||'待补')+'</span>':'')+'</div>';
 }).join('');
 const title=same?'查看团队名单':old?'提交名单更新':'交团队名单';
 open(title,section('本次来源',facts([['销售单',s.orderNo],['团号',s.group],['出发 / 回团',s.start+' / '+s.end],
   ['名单人数',s.people.length+' 人'],...(old?[['原版本','第 '+old.version+' 版 · '+old.state]]:[])]))+
   section('本单旅客',people)+(same?'':field('提交依据','reason',s.orderNo+(old?' 名单更新':' 销售名单'))),
   same?'':button(title,'queue',true));
}
function openSubmit(getSource,role,onSave){
 role='superadmin';
 const s=D.source(getSource()),data=M.load(),oo=D.orders(data,s,role);context={kind:'submit',getSource,source:s,role,onSave};
 const cards=oo.map(o=>{const d=D.active(o);return '<section class="as-order" data-as-order="'+esc(o.id)+'"><label class="as-order-head"><input type="checkbox" data-as-select '+(d||o.sourceConditionsPending||o.state==='已取消'?'disabled':'')+'><strong>'+esc(o.id)+'</strong><span>'+esc(o.state)+'</span></label>'+facts([['现有供票价',money(M.totals(o).sale,o.currency)],['当前处理',d?d.state:o.sourceConditionsPending?'供票条件待复核':o.state==='已取消'?'已取消':'可提交需求']])+'<div class="as-order-body" hidden>'+field('本次供票团号','group',o.teamIntake?o.group:s.group||o.group)+section('本次受影响航段',o.legs.map((l,i)=>'<div class="as-leg"><label><input type="checkbox" data-as-leg="'+esc(l.id)+'" checked>'+esc((l.flight||'航班待定')+' · '+l.from+' → '+l.to)+'</label><span class="text-muted">原日期 '+esc(l.date)+'</span>'+field('本次日期 '+l.id,'date-'+l.id,o.sourceOrders?.length>1||o.teamIntake?l.date:i===0?s.start||l.date:i===o.legs.length-1?s.end||l.date:l.date,'date')+'</div>').join(''))+section('本次所选航段乘客',peopleChoices(o.sourceOrders?.length>1||o.teamIntake?{...s,people:s.people.filter(p=>o.people.some(x=>x.id===p.id))}:s,o))+'</div></section>';}).join('');
 const fresh='<section class="as-order" data-as-order="NEW"><label class="as-order-head"><input type="checkbox" data-as-select '+(!oo.length?'checked':'')+'><strong>另建供票单</strong></label><div class="as-order-body" '+(oo.length?'hidden':'')+'><div class="as-grid">'+field('本次供票团号','group',s.group)+field('供票日期','newDate',s.start,'date')+field('出发机场三字码','from','')+field('到达机场三字码','to','')+field('航班号（可待定）','flight','')+'</div>'+section('本次供票乘客',peopleChoices(s))+'</div></section>';
 open(oo.length?'变更供票需求':s.productType==='参团游'?'单独供票':'提交供票需求',section('来源旅游订单',facts([['订单号',s.orderNo],['线路',s.productName],['旅游团号',s.group||'无团号'],['旅游出发／回团',s.start+' / '+s.end],['旅游订单成交金额',money(s.tourAmount,s.currency)],['来源名单',s.people.length+' 人']]))+section('选择供票单',cards+fresh)+field('本次需求依据','reason','按销售订单核对本次名单（演示）'),button(oo.length?'提交变更':s.productType==='参团游'?'提交单独供票':'提交需求','submit',true));
}
function summary(o,role){role='superadmin';const d=D.latest(o);if(!d)return '';return '<section class="ao-section"><div class="ao-toolbar"><h2>供票需求</h2><button type="button" class="btn btn-secondary" data-as-open="'+esc(o.id)+'" data-as-role="'+esc(role)+'">'+(D.active(o)?'核对需求':'查看需求')+'</button></div>'+facts([['需求版本','第'+d.version+'版 · '+d.state],['旅游成交金额',money(d.source.tourAmount,d.source.currency)],['本单供票价',money(M.totals(o).sale,o.currency)],['供票条件',o.sourceConditionsPending?'变更后待复核':o.supplierConfirmed?'已确认':'待确认']])+'</section>';}
function comparison(rows){return rows.length?'<div class="as-comparison">'+rows.map(c=>'<div><strong>'+esc(c.label)+'</strong><span>'+esc(c.before===''?'未填写':c.before)+'</span><span class="text-muted">→</span><span>'+esc(c.after===''?'未填写':c.after)+'</span></div>').join('')+'</div>':'<p class="text-muted">本次未改变对应资料。</p>';}
function remainingTickets(o,d){
 return D.originalTickets(o,d).filter(t=>!d.remainingKeys||d.remainingKeys.includes(t.personId+'|'+t.legId));
}
function openReview(id,role,onSave){
 role='superadmin';
 const data=M.load(),o=data.orders.find(o=>o.id===id);if(!o||!M.canSee(o,role))throw Error('当前岗位无权查看本单');const d=D.active(o)||D.latest(o);if(!d)throw Error('本单暂无来源供票需求');context={kind:'review',id,role,onSave};
 let actions='',form='';
 if(d.state==='待计调核对'&&D.canReview(o,d,role))actions+=button('退回需求','reject')+button('确认需求','review',true);
 if(d.state==='待计调核对'&&(role==='superadmin'||role==='sales'))actions+=button('撤回需求','withdraw');
 if(d.state==='待票务接收'&&M.canEdit(o,role))actions+=button('退回需求','reject')+button('接收需求','accept',true);
 if(d.state==='待计调核对'&&role==='ticket')actions+=button('退回需求','reject');
 if(o.sourceConditionsPending&&M.canEdit(o,role))actions+=button('复核供票条件','conditions',true);
 if(d.state==='待取消办理'&&M.canEdit(o,role))actions+=button('确认取消供票','cancel-order',true);
 if(d.state==='待退改办理'&&M.canEdit(o,role)){
  const original=remainingTickets(o,d),persons=o.people.filter(p=>original.some(t=>t.personId===p.id));
  form=section('原票办理','<div class="as-grid"><label class="as-field">办理乘客<select id="as-original-person">'+persons.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></label><label class="as-field">办理类型<select id="as-change-type"><option>改签</option><option>退票</option><option>资料更正</option></select></label></div>');actions+=button('办理原票变更','change',true);
 }
 const path=location.pathname.includes('/sales/')?'../tour/':'';
 if(o.sourceConditionsPending)form+=section('待确认内容',facts([['供应及机位','按本次日期、人数重新核对；原机位引用已解除'],['供票报价','本单原报价保留，复核仅确认沿用原价']])+(!location.pathname.endsWith('/air-order-detail.html')&&['草稿','待确认'].includes(o.state)?'<a class="btn btn-secondary" href="'+path+'air-order-edit.html?id='+encodeURIComponent(o.id)+'&role='+role+'">补齐供票资料</a>':''));
 if(actions&&d.state!=='待退改办理')form+=field('处理意见 / 依据','opinion','按本次来源资料核对（演示）');
 const changes=window.AirBusiness?.load().changes.filter(c=>c.orderId===o.id&&c.sourceDemand?.id===d.id&&c.sourceDemand.version===d.version)||[];
 if(changes.length)form+=section('原票办理结果',changes.map(c=>'<a class="link-primary" href="'+path+'air-changes.html?id='+encodeURIComponent(c.id)+'">'+esc(c.id+' · '+c.type)+'</a>'+facts([['业务结果',c.effective?'已办理':c.state],['客户款项',c.customer?.state||'待办理'],['供应商款项',c.supplier?.state||'待办理']])).join(''));
 open('供票需求核对',section('当前需求',facts([['供票单',o.id],['来源订单',d.source.orderNo],['需求版本','第'+d.version+'版'],['主状态',d.state],['旅游成交金额',money(d.source.tourAmount,d.source.currency)],['本单供票价',money(M.totals(o).sale,o.currency)],['提交依据',d.reason],['受影响航段',d.request.legIds.map(id=>{const l=o.legs.find(l=>l.id===id);return l?(l.flight||id)+' '+l.from+'→'+l.to:id;}).join('、')]]))+section('旅游订单变化',d.previousSource?comparison(d.sourceChanges):facts([['首次交接团号',d.source.group||'无团号'],['旅游日期',d.source.start+' / '+d.source.end]]))+section('本次供票变化',comparison(d.changes))+(d.protection?'<p class="as-warning">'+esc(d.protection)+'</p>':'')+form+section('处理记录',d.history.map(h=>'<div class="as-history"><strong>'+esc(h.text)+'</strong><span>'+esc(h.who+' · '+h.time)+'</span><span>'+esc(h.basis)+'</span></div>').join(''))+(o.sourceDemands.length>1?'<details><summary>历史需求 · '+(o.sourceDemands.length-1)+' 版</summary>'+o.sourceDemands.slice(0,-1).map(h=>section('第'+h.version+'版 · '+h.state,comparison([...h.sourceChanges,...h.changes])+facts([['提交依据',h.reason],['处理结果',h.history.at(-1)?.basis||'—']]))).join('')+'</details>':''),actions);
}
function act(action){
 if(action==='close'){close();return;}
 if(action==='queue'){
  if(!D.sameRoster(context.source,D.source(context.getSource())))throw Error('名单已变化，请重新核对');
  const data=M.load(),r=D.queue(data,D.source(context.getSource()),host.querySelector('[data-as-field="reason"]').value,
   document.querySelector('#orderOwner')?.textContent.trim()||'销售顾问');
  changed(data);open('已交团队供票',facts([['团号',r.group],['来源订单',context.source.orderNo],['名单人数',context.source.people.length]]),'');return;
 }
 if(action==='submit'){
  const s=D.source(context.getSource());if(JSON.stringify(s)!==JSON.stringify(context.source))throw Error('来源订单资料已变化，请关闭后重新核对本次需求');
  const requests=[...host.querySelectorAll('[data-as-order]')].filter(card=>card.querySelector('[data-as-select]').checked).map(card=>{const val=k=>card.querySelector('[data-as-field="'+k+'"]')?.value.trim()||'',orderId=card.dataset.asOrder;const req={orderId:orderId==='NEW'?'':orderId,group:val('group'),peopleIds:[...card.querySelectorAll('[data-as-person]:checked')].map(x=>x.dataset.asPerson),legIds:[...card.querySelectorAll('[data-as-leg]:checked')].map(x=>x.dataset.asLeg),dates:{}};req.legIds.forEach(id=>req.dates[id]=val('date-'+id));if(orderId==='NEW')req.newLeg={date:val('newDate'),from:val('from').toUpperCase(),to:val('to').toUpperCase(),flight:val('flight').toUpperCase()};return req;});
  const data=M.load(),rr=D.submit(data,s,requests,host.querySelector('[data-as-field="reason"]').value,context.role);changed(data);open('供票需求已提交',facts(rr.map(r=>[r.id,r.unchanged?'与已接收需求相同，未重复提交':'第'+r.version+'版 · 待计调核对'])),'');return;
 }
 const data=M.load(),o=data.orders.find(o=>o.id===context.id),role=context.role,note=host.querySelector('[data-as-field="opinion"]')?.value||'';
 if(action==='change'){
  const d=D.active(o),pid=host.querySelector('#as-original-person').value,type=host.querySelector('#as-change-type').value;
  const original=remainingTickets(o,d).filter(t=>t.personId===pid);if(!original.length)throw Error('请选择受本次需求影响的原票乘客');
  if(original.some(t=>t.state==='结果待查'))throw Error('原票结果待查，请先在名单出票中查证，不能直接发起退改');
  const business=window.AirBusiness,db=business.load();
  if(!business.activeTickets(db,o).some(t=>original.some(x=>business.pair(x)===business.pair(t))))throw Error('原票已变更或正在办理，请先核对原退改');
  close(true);window.AirBusinessViews.startChange(o,pid,type,{reason:'供票需求 '+d.id+' 第'+d.version+'版；'+d.reason,legIds:original.map(t=>t.legId),dates:d.request.dates,
    sourceDemand:{id:d.id,version:d.version,keys:D.originalTickets(o,d).map(t=>t.personId+'|'+t.legId)}});return;
 }
 if(action==='review')D.review(o,role,note);if(action==='accept')D.accept(o,role,note);if(action==='reject')D.reject(o,role,note);if(action==='withdraw')D.withdraw(o,role);if(action==='conditions')D.confirmConditions(o,role,note);
 if(action==='cancel-order'){
  D.cancelOrder(o,role,note);
 }
 changed(data);openReview(o.id,role,context.onSave);
}
 document.addEventListener('click',e=>{const b=e.target.closest('[data-as-open]');if(!b)return;e.preventDefault();openReview(b.dataset.asOpen,b.dataset.asRole||'ticket');});
 window.AirSourceDemandViews={openRoster,openSubmit,openReview,summary};
})();
