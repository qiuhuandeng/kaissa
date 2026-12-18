/* 来源订单只提交需求；计调核对和票务接收在各供票单内办理。 */
(function(){
'use strict';
const M=window.AirOrders,D=window.AirSourceDemand,V=window.AirSourceDemandViews,table=document.getElementById('travelerTableRows');if(!M||!D||!V||!table)return;
const get=window.OrderTravelerSource?.get,role='superadmin',salesPage=location.pathname.includes('/sales/');
if(get&&!['参团游','自由行'].includes(get().productType))return;
const orderNo=get?get().orderNo:document.getElementById('orderNo')?.textContent.trim();if(!orderNo)return;
const box=document.createElement('div');box.className='ao-handoff-toolbar';table.closest('.table-wrap').before(box);
function render(){
 box.replaceChildren();
 const data=M.load(),queued=D.queued(data,orderNo),rows=D.orders(data,{orderNo},role);
 const status=document.createElement('span');status.className='text-muted';
 const s=get&&D.source(get()),whole=s?.productType==='参团游'&&s.group&&!rows.length;
 const same=whole&&queued&&D.sameRoster(queued,s);
 status.textContent=rows.length?'关联供票 '+rows.length+' 单':queued?
   '第 '+queued.version+' 版 · '+queued.state+(whole&&!same?' · 名单有变化':''):'尚无供票需求';
 box.append(status);
 const action=(name,open)=>{
   const button=document.createElement('button');button.type='button';button.className='btn btn-secondary';
   button.textContent=name;button.onclick=()=>open(get,role,render);box.append(button);
 };
 const team=(salesPage?'../tour/':'')+'air-teams.html?sale='+encodeURIComponent(orderNo);
 if(queued&&!rows.length){
   const a=document.createElement('a');a.className='btn btn-secondary';a.textContent='查看团队名单';a.href=team;box.append(a);
 }
 if(whole&&!same)action(queued?'提交名单更新':'交团队名单',V.openRoster);
 if(get)action(rows.length?'变更供票需求':whole?'单独供票':'提交供票需求',V.openSubmit);
 for(const o of rows){
   const a=document.createElement('a');a.className='btn btn-secondary';
   a.textContent=o.id+' · '+(D.active(o)?.state||o.state);
   a.href=o.sourceOrders?.length>1?team+'&order='+encodeURIComponent(o.id):(salesPage?'../tour/':'')+'air-order-detail.html?id='+encodeURIComponent(o.id)+'&role='+role;
   box.append(a);
 }
}
if(get)new MutationObserver(render).observe(table,{childList:true});
window.addEventListener('pageshow',e=>{if(e.persisted)render();});
window.addEventListener('air-source-demand-updated',render);render();
})();
