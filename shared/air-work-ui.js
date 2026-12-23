(function(){
 'use strict';
 const q=new URLSearchParams(location.search),home=document.querySelector('.ops-dashboard');
 if(!home||q.get('business')!=='air')return;
 const app=document.createElement('main');
 app.className='ab-app az-app air-work';app.id='air-work';
 home.hidden=true;home.after(app);document.title='航服待办 - 凯撒旅游';
 const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fields=['keyword','who','person','due','kind'],params=Object.fromEntries(fields.map(k=>[k,q.get(k)||'']));
 const options=(list,v)=>list.map(([k,t])=>'<option value="'+E(k)+'" '+(k===v?'selected':'')+'>'+E(t)+'</option>').join('');
 const categories=['待核票号','已出未提','已付未提','待定损','取消定损','结后变更未提','退回','逾期'];
 function render(){
  const ctx=AirWork.read(),today=ctx.today,items=AirWork.tasks(ctx).filter(x=>!/(air-charter|air-teams|air-bills|air-import|air-seat-requests|resource-procurement-inventory|air-reconciliation)/.test(x.url)&&categories.includes(x.kind));
  const state=x=>!x.date?'无日期':x.date<today?'已过日期':x.date===today?'今日':'之后';
  const all=items.filter(x=>(!params.person||x.person===params.person)&&(!params.who||params.who===x.who)&&(!params.due||params.due===state(x))&&
    [x.id,x.detail,x.party,x.kind,x.person].join(' ').toLowerCase().includes(params.keyword.trim().toLowerCase()));
  const matches=(x,t)=>!t||x.kind===t||(['已付未提','已出未提'].includes(t)&&x.detail.includes(t));
  const rows=all.filter(x=>matches(x,params.kind));
  const select=(name,title,list)=>'<select aria-label="'+title+'" name="'+name+'">'+options([['',title],...list.map(x=>[x,x])],params[name])+'</select>';
  const tabs=['',...categories].map(k=>'<button class="tab-item '+(params.kind===k?'active':'')+'" data-kind="'+k+'">'+(k||'全部')+' <span class="tab-count">'+all.filter(x=>matches(x,k)).length+'</span></button>').join('');
  const cells=rows.map(x=>{
   const label=params.kind||x.kind,detail=x.detail.split(' · ').filter(t=>t!==label).join(' · ');
   const when=['已出未提','已付未提','结后变更未提','待定损','取消定损'].includes(x.kind)?'业务日':x.kind==='逾期'||x.kind==='押金到期'?'到期':'截止';
   const due=x.date?(when==='业务日'?'':state(x)==='今日'?' aw-today':state(x)==='已过日期'?' aw-late':''):'';
   return '<tr><td><strong>'+E(label)+'</strong></td><td>'+E(x.id)+'<small>'+E(x.party)+'</small></td><td>'+E(detail)+'</td><td class="'+due+'">'+E(x.date||'—')+'<small>'+(x.date?when:'')+'</small></td><td>'+E(x.who)+(x.person?'<small>'+E(x.person)+'</small>':'')+'</td><td><a class="ab-link" data-work-id="'+E(x.id)+'" href="'+E(x.url)+'">查看原单</a></td></tr>';
  }).join('');
  app.innerHTML='<header class="aw-head"><div><h1>航服待办</h1><span>'+today+'</span></div><a class="btn btn-secondary" href="dashboard.html">返回工作台</a></header>'+
   AirList.html('<header class="list-page-head ab-head"><div class="ab-actions"><button class="btn btn-secondary" data-reset="refresh">刷新</button></div></header>'+
   '<section class="ab-surface"><div class="tab-bar">'+tabs+'</div><form class="filter-card az-filter"><input name="keyword" aria-label="查询原单" placeholder="单号 / 团号 / 往来方" value="'+E(params.keyword)+'">'+
   select('who','全部岗位',['票务','采购','财务','结算','经办人'])+select('person','全部经办人',AirWork.unique([params.person,...items.map(x=>x.person)]))+select('due','全部日期',['已过日期','今日','之后','无日期'])+
   '<button type="submit" class="btn btn-secondary">搜索</button><button type="button" class="btn btn-secondary" data-reset="clear">重置</button></form>'+
   '<div class="table-wrap az-table-wrap"><table class="az-table az-ops"><colgroup><col width="124"><col><col><col width="136"><col width="92"><col width="100"></colgroup>'+
   '<thead><tr><th>事项</th><th>原单 / 往来方</th><th>当前缺口</th><th>相关日期</th><th>办理岗位</th><th>操作</th></tr></thead><tbody>'+cells+'</tbody></table>'+
   (rows.length?'':'<div class="ab-empty">当前范围暂无待办</div>')+'</div></section>');
 }
 function refresh(){
  const u=new URL(location.href);
  for(const k of fields)params[k]?u.searchParams.set(k,params[k]):u.searchParams.delete(k);
  history.replaceState(null,'',u);render();
 }
 app.addEventListener('submit',e=>{e.preventDefault();Object.assign(params,Object.fromEntries(new FormData(e.target)));refresh();});
 app.addEventListener('click',e=>{
  const a=e.target.closest('[data-kind],[data-work-id],[data-reset]');if(!a)return;
  if(a.dataset.workId){sessionStorage.setItem('air-work-return',location.search);return;}
  if(a.dataset.reset==='clear')fields.forEach(k=>params[k]='');
  if(a.hasAttribute('data-kind'))params.kind=a.dataset.kind;
  refresh();
  const active=app.querySelector('.tab-item.active');if(active)active.scrollIntoView({block:'nearest',inline:'nearest'});
 });
 window.addEventListener('pageshow',e=>{if(e.persisted)render();});
 render();
})();
