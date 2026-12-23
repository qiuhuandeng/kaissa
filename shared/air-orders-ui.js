(function(){
'use strict';
const root=document.getElementById('air-orders-app');if(!root)return;
const D=window.AirDemand,M=window.AirOrders,X=window.AirOrdersExcel,params=new URLSearchParams(location.search),page=root.dataset.page,rosterOnly=params.get('mode')==='roster';
let data=M.load(),role='superadmin';
let selected=new Set(),status=params.get('orderState')||'全部',endFilter=params.get('endResult')||'',filters={q:params.get('order')||'',type:params.get('orderType')||'',gap:params.get('orderGap')||''},tab=({'收付票据':'收付款','结算记录':'结算日志'}[params.get('tab')]||params.get('tab')||'订单资料'),editTab='客户及来源',dirty=false,layerDirty=false,layerBack=null,editing=null,dialogAction=null,activeOrder=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const amount=(n,c='CNY')=>n===null?'待补':(c==='CNY'?'¥':c+' ')+Number(n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const line=(s,weak=false)=>'<span class="ao-line'+(weak?' ao-muted':'')+'">'+esc(s)+'</span>';
const button=(text,act,id='',primary=false)=>'<button type="button" class="btn '+(primary?'btn-primary':'btn-secondary')+'" data-ao="'+act+'" data-id="'+esc(id)+'">'+esc(text)+'</button>';
const linkbutton=(text,act,id='')=>'<button type="button" class="ao-link" data-ao="'+act+'" data-id="'+esc(id)+'">'+esc(text)+'</button>';
const teamBack=params.get('teamBack');
const charterBack=window.caesarAirCharterEnabled&&params.get('charterBack');
const url=(file,id='',extra='')=>file+'.html?role='+role+(id?'&id='+encodeURIComponent(id):'')+extra+(charterBack?'&charterBack='+encodeURIComponent(charterBack):'')+(teamBack?'&teamBack='+encodeURIComponent(teamBack):'');
const go=(file,id='',extra='')=>{location.href=url(file,id,extra);};
const tag=s=>'<span class="tag '+(/^已出票$|已应用|已接收|已确认|可核单|已入结算|可导入|可合并航段|可记录更正/.test(s)?'tag-green':/失败|错误|未应用/.test(s)?'tag-red':/待|出票中|缺/.test(s)?'tag-orange':'tag-gray')+'">'+esc(s)+'</span>';
const option=(values,val)=>values.map(v=>{const [a,b]=Array.isArray(v)?v:[v,v];return '<option value="'+esc(a)+'"'+(String(a)===String(val)?' selected':'')+'>'+esc(M.displayName(b))+'</option>';}).join('');
const field=(label,key,value,type='text',values=null,extra='')=>'<label class="ao-field"><span>'+esc(label)+'</span>'+(values?'<select data-field="'+key+'" '+extra+'>'+option(values,value)+'</select>':'<input type="'+type+'" data-field="'+key+'" value="'+esc(value)+'" '+extra+'>')+'</label>';
const section=(title,html)=>'<section class="ao-section"><h2>'+esc(title)+'</h2>'+html+'</section>';
const facts=rows=>'<dl class="ao-facts">'+rows.map(([a,b])=>'<div><dt>'+esc(a)+'</dt><dd>'+esc(M.displayName(b??'—'))+'</dd></div>').join('')+'</dl>';
function persist(){
 if(window.AirTeams&&data.orders.some(o=>o.teamIntake?.allocation)){
   const records=AirInventory.load();
   if(AirTeams.syncSeats(data.orders,records))AirInventory.save(records);
 }
 if(!M.save(data))toast('浏览器未允许保存，本次数据仅在当前页面保留');}
function toast(s){const x=root.querySelector('#ao-toast');x.textContent=s;x.hidden=false;setTimeout(()=>{if(x.isConnected)x.hidden=true;},4500);}
function error(s){const el=root.querySelector('#ao-layer.show #ao-layer-error')||root.querySelector('#ao-error');el.textContent=s;el.hidden=false;el.scrollIntoView({block:'nearest'});}
function run(fn){try{fn();}catch(e){error(e.message);}}
function roleControl(){return '';}
function shell(body){root.innerHTML=window.AirList.html(body+'<div id="ao-error" class="ao-error" role="alert" hidden></div><div id="ao-toast" class="ao-toast" role="status" hidden></div><div id="ao-layer" class="modal-overlay drawer-overlay" data-static="true" data-drawer-title-ready="true" aria-hidden="true"><div class="modal drawer-modal" role="dialog" aria-modal="true" aria-labelledby="ao-layer-title"><div class="modal-header"><h2 id="ao-layer-title" class="modal-title"></h2><button class="modal-close" data-layer-close-ready="true" data-ao="close" aria-label="关闭">×</button></div><div class="modal-body"><div id="ao-layer-body"></div><div id="ao-layer-error" class="ao-error" role="alert" hidden></div></div><div class="modal-footer" id="ao-layer-footer"></div></div></div><div id="ao-confirm" class="modal-overlay" data-static="true" aria-hidden="true"><div class="modal modal-sm modal-confirm" role="dialog" aria-modal="true" aria-labelledby="ao-confirm-title"><div class="modal-header"><h2 id="ao-confirm-title" class="modal-title">确认操作</h2></div><div class="modal-body" id="ao-confirm-text"></div><div class="modal-footer">'+button('取消','confirm-cancel')+button('确认','confirm-ok','',true)+'</div></div></div>');}
function head(title,actions,back=false){return '<header class="'+(back?'page-workbar':'list-page-head')+' ao-head"><div class="ao-title">'+(back?linkbutton('返回','back'):'')+'<h1>'+esc(title)+'</h1></div><div class="ao-actions">'+roleControl()+actions+'</div></header>';}
let trigger=null;
function open(title,body,footer,back=null){const hint=root.querySelector('#ao-toast');if(hint)hint.hidden=true;root.querySelector('#ao-layer .drawer-modal').classList.remove('ad-wide','ao-work-drawer','ao-entry-person-drawer','ao-charter-import-drawer','ai-row-drawer','ai-import-drawer','ati-drawer','ais-drawer','ad-drawer','ad-wide');delete root.querySelector('#ao-layer .drawer-modal').dataset.ticketEntry;delete root.querySelector('#ao-layer .drawer-modal').dataset.aiDrawer;trigger=document.activeElement;layerDirty=false;layerBack=back;root.querySelector('#ao-layer-title').textContent=title;root.querySelector('#ao-layer-body').innerHTML=body;root.querySelector('#ao-layer-footer').innerHTML=button(back?'返回':'取消',back?'layer-back':'close')+(footer||'');root.querySelector('#ao-layer-error').hidden=true;const l=root.querySelector('#ao-layer');l.querySelector('.drawer-modal').removeAttribute('data-import-stage');l.hidden=false;l.classList.remove('closing');l.classList.add('show');l.setAttribute('aria-hidden','false');window.caesarUI?.syncDrawerTitle(l,{title});l.querySelector('button').focus();}
function close(force=false){if(!force&&DOC?.closeRequested())return;if(!force&&TV?.closeRequested())return;if(!force&&IV?.closeRequested())return;if(layerDirty&&!force)return confirm('当前内容未保存，确认离开吗？',()=>close(true));if(workMode){if(!root.querySelector('#ao-layer #ao-edit-form')){edit();return;}endWork();}const l=root.querySelector('#ao-layer');l.classList.remove('show');l.setAttribute('aria-hidden','true');layerDirty=false;trigger?.focus();}
function confirm(text,fn){dialogAction=fn;root.querySelector('#ao-confirm-text').textContent=text;const l=root.querySelector('#ao-confirm');l.classList.add('show');l.setAttribute('aria-hidden','false');l.querySelector('[data-ao="confirm-cancel"]').focus();}
function closeConfirm(){const l=root.querySelector('#ao-confirm');l.classList.remove('show');l.setAttribute('aria-hidden','true');}
// 原退改记录中已结束的委托也可反查。仅作展示，不复制到订单或收款台账。
function archivedOrders(){
 if(!['air-orders','air-order-detail'].includes(page))return [];
 const B=window.AirBusiness,b=B.load(),f=window.AirFunds.load();
 return b.orders.filter(o=>o.tickets?.length&&!data.orders.some(x=>x.id===o.id)&&
   o.tickets.every(t=>['已退票','已废票'].includes(B.currentTicket(b,o,t).state))).map(o=>{
     const payments=f.orders.find(r=>r.id===o.id);
     return {...M.blank(),...M.copy(o),received:payments?.received??o.received,archived:true,
       roster:{sourceVersion:1,claimed:1,accepted:1,pending:null},history:o.history||[],
       people:o.people.map(p=>({...M.person(p.id,p.name),...p})),legs:o.legs.map(l=>({...M.leg(),...l}))};
   });
}
const archived=archivedOrders();
const orderRows=()=>[...data.orders,...archived.filter(o=>!data.orders.some(x=>x.id===o.id))];
const find=id=>{const o=orderRows().find(o=>o.id===id&&M.canSee(o,role));if(!o)throw Error('订单不存在或不在当前岗位范围内');return o;};
const facets=['customer','carrier','supplier'];
function facetValues(o,k){
 const quoted=k==='carrier'?o.tickets.map(t=>t.airline):[];
 return [o[k],...o.legs.map(l=>l[k]),...quoted].filter(Boolean);
}
function facetFields(){
 return facets.map((k,i)=>'<select id="ao-'+k+'" aria-label="'+['客户','航空公司','供应商'][i]+'">'+option([['','全部'+['客户','航司','供应商'][i]],...new Set(orderRows().filter(o=>o.type!=='包机票').flatMap(o=>facetValues(o,k)))],filters[k])+'</select>').join('');
}
function extraFields(){
  if(!filters.more)return '';
  const choice=(id,label,values)=>'<select id="ao-'+id+'" aria-label="'+label+'">'+option([['','全部'+label],...values],filters[id])+'</select>';
  return choice('origin','销售来源',['集团内','集团外'])+choice('category','客户业务',['商散','月结','展团'])+
    choice('region','机票范围',['国内','国际'])+
    '<label>航班日期<input type="date" id="ao-from" name="from" value="'+esc(filters.from||'')+'"></label>'+
    '<label>至<input type="date" id="ao-to" name="to" value="'+esc(filters.to||'')+'"></label>';
}
function matchesExtra(o){
  const {origin,category,region,from,to}=filters;
  if(origin&&origin!==(o.customerType==='内部'?'集团内':'集团外')||category&&o.clientCategory!==category)return false;
  if(!region&&!from&&!to)return true;
  return o.legs.some(l=>{
    if((from||to)&&(!l.date||from&&l.date<from||to&&l.date>to))return false;
    if(!region)return true;
    const entries=o.tickets.filter(t=>t.legId===l.id&&t.ticket&&t.state==='已出票');
    // 已出票以票面为准，待补录时只依航段查找，不给订单写入国内国际属性。
    return entries.length?entries.some(t=>(t.region||M.geo([l]))===region):
      !!(M.airports[l.from]&&M.airports[l.to]&&M.geo([l])===region);
  });
}
function readFilters(){
 const get=k=>root.querySelector('#ao-'+k)?.value.trim()||'';
 endFilter=get('end');
 filters={more:filters.more,...Object.fromEntries([...facets,'q','type','gap','origin','category','region','from','to'].map(k=>[k,get(k)]))};
}
function filtered(){const b=window.AirBusiness.load(),drafts=D.docs().drafts||{};return orderRows().filter(o=>!o.charterVersion&&o.type!=='包机票'&&facets.every(k=>!filters[k]||facetValues(o,k).includes(filters[k]))).filter(o=>M.canSee(o,role)).filter(o=>status==='全部'||ticketResult(o,b).group===status&&(status!=='已结束'||!endFilter||ticketResult(o,b).state===endFilter)).filter(o=>!filters.type||(o.tickets.some(t=>t.ticketKind===filters.type)||M.orderType(o)===filters.type)).filter(o=>matchesExtra(o)&&R.search(o,filters.q,b)).filter(o=>!filters.gap||(filters.gap==='结算暂存'?!!drafts[o.id]&&!endStates.includes(ticketResult(o,b).state)&&D.pending(o,b).length>0:filters.gap.startsWith('已出票待')?M.ticketReview(o).status===filters.gap:filters.gap==='名单未齐'?demandCount(o)>o.people.length:filters.gap==='航班待补'?!['已取消','已出票'].includes(o.state)&&(!o.legs.length||o.legs.some(l=>!l.flight)):filters.gap==='证件待补'?o.people.some(p=>M.docGaps(p,o).length):filters.gap==='名单变更'?!!o.roster.pending||M.sourceDemandOpen(o):o.tickets.some(t=>t.state==='结果待查')));}

const C=window.AirCharterOrder;
const buyers=window.createAirCustomerEntry?.({field,esc,facts,section,amount,orders:data.orders});
const teamRoster=window.createTeamOrderRoster?.({root,get:()=>editing,open,button,esc,error,changed(){dirty=true;edit();}});
const CV=window.createCharterOrderViews?.({C,M,buyers,root,esc,field,section,facts,button,linkbutton,amount,get:()=>editing,dirty:()=>{dirty=true;},edit,open,close,error,toast,confirm,passengerTable:entryPassengerTable,extraCard:(o,l,i)=>teamFlightCard(o,l,i,(window.SupplierCompanyView||[]).filter(s=>s.status==='已准入'&&/机票|航空客票/.test(s.service)))});
const orderKinds={
  bsp:{type:'BSP散票',tabs:['客户信息','航班行程','乘客名单','票价与结算']},
  team:{type:'团队票',tabs:['团队及客户','航期与机位','团队名单','报价与收款']},
  charter:{type:'包机票',tabs:['供票来源与客户','包机航期与机位','乘客名单','报价与收款']}
};
const newOrderKinds=Object.entries(orderKinds).filter(([type])=>type!=='charter');
const kindFor=o=>Object.values(orderKinds).find(k=>k.type===o.type)||orderKinds.bsp;
function newOrderMenu(){return '<span class="dropdown table-action-more ao-new-menu"><button type="button" class="btn btn-primary table-more-toggle" data-row-more aria-expanded="false" aria-haspopup="true">新增订单</button><span class="dropdown-menu action-dropdown-menu">'+newOrderKinds.map(([key,k])=>'<button type="button" class="dropdown-item" data-ao="quick-new" data-id="'+key+'">新增'+(key==='team'?'团期订单':'散客订单')+'</button>').join('')+'</span></span>';}
function newOrderDraft(kind){const o=M.blank();
 o.quoteUntil=M.businessDay().slice(0,4)+'-12-31';
 o.type=kind.type;o.manualEntry=true;o.onDemand=true;o.legs=[M.leg('L1','','','','')];o.supplier='';o.carrier='';o.agreement='';o.charterProject='';if(o.type==='团队票')M.teamSource.mode(o,'按团期');if(o.type==='包机票'){
   if(charterBack&&params.has('flight')){
    C.fromProject(o,charterBack,params.get('flight'),params.get('share'));
    if(o.charterUse==='外部客户分销'){
      const buyer=o.customer;buyers?.matchImported(o);
      if(o.customerId&&!o.originalBuyer)o.originalBuyer=buyer;
    }
   }else C.init(o);
 }if(params.has('client'))buyers?.start(o,params.get('client'));
 if(R.retail(o)&&o.customerType==='内部'){
   const sale=R.sales.find(s=>s.company===o.customer);
   if(!sale)throw Error('本公司暂无可引用的内部散客委托');
   R.useSale(o,sale.no);
 }
 R.prepare(o);return o;}

function chooseOrderKind(){shell(head('选择机票订单类型','',true)+'<div class="ao-kind-choices">'+newOrderKinds.map(([key,k])=>'<a class="ao-kind-choice" href="air-order-edit.html?type='+key+'"><strong>新增'+M.displayName(k.type)+'</strong><span>'+({bsp:'客户、航班、乘客与票价',team:'内部团期、历史订单或同行委托',charter:'分销客户、包机协议、包机航期与报价'}[key])+'</span></a>').join('')+'</div>');}
const DV=window.createAirOrderDetailViews?.({M,esc,section,facts,amount,line,tag,historyItem,entryAccounts});
const R=window.AirRetail,V=window.createAirRetailViews({R,M,DV,field,section,facts,amount,line,esc,button,linkbutton});
// 主状态按委托进度显示。退废只改变已生效的客票，不由收付进度决定。
const saleTypes=['散客票','团队票'];
filters.type=M.displayName(filters.type);
if(!saleTypes.includes(filters.type))filters.type='';
const orderTabs=['全部','待办理','待出票','出票中','已出票','已结束'];
// 已打开的旧标签仍可找回尚未成交的订单。
if(['草稿','待确认','待确认接单'].includes(status))status='待办理';
const endStates=['已退票','已废票','退票及废票','已取消'];
function ticketResult(source,db=window.AirBusiness.load()){
 const B=window.AirBusiness,o=B.ticketOrder(db,source),t=M.totals(o);
 const tickets=o.tickets.map(x=>B.currentTicket(db,o,x));
 const count=state=>tickets.filter(x=>x.state===state).length;
 const valid=count('已出票'),pending=count('结果待查'),failed=count('失败'),refunded=count('已退票'),voided=count('已废票');
 const missing=Math.max(0,Number(o.bookedSeats||o.requestedCount||0)-o.people.length);
 let state=M.orderStage(o);
 if(['待出票','出票中','已出票'].includes(o.state)){
   const remaining=missing||tickets.length>valid+refunded+voided;
   if(pending)state='出票中';
   else if(remaining)state=valid||refunded||voided?'出票中':'待出票';
   else if(valid)state='已出票';
   else if(refunded||voided)state=refunded&&voided?'退票及废票':refunded?'已退票':'已废票';
 }
 const ended=endStates.includes(state);
 return {...t,state,group:ended?'已结束':state,ended,valid,failed,pending,refunded,voided,missing,
   issued:t.issued,segments:tickets.length,
   changeable:valid>0&&B.activeTickets(db,o).length>0};
}
function ticketNotes(o,t){
 const notes=[];
 if(t.pending)notes.push('待查 '+t.pending+' 段');
 if(t.failed&&!t.ended)notes.push('失败 '+t.failed+' 段');
 if(t.refunded||t.voided){
   if(t.valid)notes.push('有效 '+t.valid+' 段');
   if(t.refunded)notes.push('已退 '+t.refunded+' 段');
   if(t.voided)notes.push('已废 '+t.voided+' 段');
 }else if(t.valid&&t.valid<t.segments&&t.segments>t.people)notes.push('已出 '+t.valid+'/'+t.segments+' 段');
 if(o.cancellation?.state==='待定损'||o.reductions?.some(x=>x.state==='待定损'))notes.push('待定损');
 return notes.map(v=>line(v,true)).join('');
}
function orderActions(o,f,t){
 const direct=[],items=[],standard=isStandard(o);
 const roster=['乘客名单','work-roster'];
 const collect=f.due>0&&!o.retailSource&&o.customerType!=='内部';
 const cancel=!t.valid&&!t.pending&&!M.sourceDemandOpen(o);
 const reductions=o.reductions?.some(x=>x.state==='待定损');
 switch(t.state){
  case '待办理':
   direct.push(['航班安排','work-flight']);
   direct.push(roster,['订单报价','work-price']);
   items.push(standard?['编辑需求','work-base']:['修改资料','edit']);
   break;
  case '待出票':
   direct.push(['采购与付款','purchase'],['办理出票','issue']);items.push(roster);
   if(collect)items.push(['申请收款','collect-order']);
   if(!o.charterVersion&&R.retail(o)&&o.supplierConfirmed&&!R.pendingChange(window.AirBusiness.load(),o))items.push(['申请调价','reprice']);
   break;
  case '出票中':
   direct.push(['采购与付款','purchase'],['出票处理','issue']);items.push(roster);
   if(t.valid)items.push(['出票资料','documents'],['结算','settle'],['开票申请','invoice']);
   if(t.changeable)items.push(['发起退改','start-change']);
   if(collect)items.push(['申请收款','collect-order']);
   break;
  case '已出票':
   direct.push(['出票资料','documents'],['结算','settle']);items.push(['采购与付款','purchase'],['开票申请','invoice']);
   if(t.changeable)direct.push(['发起退改','start-change']);
   if(collect)items.push(['申请收款','collect-order']);
   break;
  case '已取消':
   direct.push(['查看取消记录','end-record']);
   if(o.cancellation?.state==='待定损')direct.push(['确认损失','cancel-order']);
   else if(o.cancellation?.state==='已确认')direct.push([D.batches(o).length?'查看结算':'罚金结算','settle']);
   break;
  case '已退票':case '已废票':case '退票及废票':
   direct.push([t.state==='已退票'?'查看退票记录':t.state==='已废票'?'查看废票记录':'查看退废记录','end-record']);
   break;
 }
 if(!t.ended&&!o.archived&&o.customer&&o.customerType!=='内部'&&!o.retailSource){
   items.push(['登记预收','advance-new']);
 }
 if(['待出票','出票中','已出票'].includes(t.state))items.push(['调整收支','add-item']);
 if(t.state==='待出票')items.push(['结算','settle'],['开票申请','invoice']);
 if(!t.ended){
   if(reductions)items.push(['减人定损','reduce-order']);
   else if(M.reducible(o).length)items.push(['团队减人','reduce-order']);
   if(window.AirSourceDemand?.latest(o))items.push(['核对供票需求','source-review']);
   if(cancel&&t.state!=='已出票')items.push(['取消订单','cancel-order']);
 }
 if(t.ended&&t.state!=='已取消'&&!o.archived&&(D.batches(o).length||D.issued(o).length))direct.push(['结算','settle']);
 if(page==='air-order-detail'){
   direct.push(...items.splice(0,items.length).filter(item=>{
    if(['乘客名单','调整收支','取消订单','申请调价','团队减人','减人定损','核对供票需求'].includes(item[0])){items.push(item);return false;}
    return true;
   }));
 }
 const menu=items.length?'<span class="dropdown table-action-more"><button class="table-more-toggle" type="button" data-row-more aria-expanded="false" aria-haspopup="true">更多</button><span class="dropdown-menu action-dropdown-menu">'+items.map(([label,action])=>'<button type="button" class="dropdown-item'+(action==='cancel-order'&&t.state!=='已取消'?' danger':'')+'" data-ao="'+action+'" data-id="'+esc(o.id)+'">'+label+'</button>').join('')+'</span></span>':'';
 return direct.map(([label,action])=>linkbutton(label,action,o.id)).join('')+menu;
}
function list(){if(!orderTabs.includes(status))status='全部';const rows=filtered(),checks=M.reviewContext(data.orders);shell(head('机票订单',button('导出','export-orders')+((role==='superadmin'||role==='ticket')?button('合并收款','funds-collect')+button('BSP 日报','daily')+newOrderMenu():''))+'<section class="ao-surface"><div class="filter-card filter-card-compact"><input id="ao-q" aria-label="订单、客户、电话、旅客、产品、团号、销售单、航班、订座编码、航司订单号或新旧票号" placeholder="订单号 / 团号 / 产品 / 旅客 / 电话 / 航班 / 票号" value="'+esc(filters.q)+'"><select id="ao-type" aria-label="业务类型">'+option([['','全部类型'],...saleTypes],filters.type)+'</select>'+facetFields()+'<select id="ao-gap" aria-label="资料及结果筛选">'+option([['','全部资料'],'结算暂存','名单未齐','航班待补','证件待补','名单变更','结果待查','已出票待核款','已出票待核对'],filters.gap)+'</select>'+(status==='已结束'?'<select id="ao-end" aria-label="结束结果">'+option([['','全部结束结果'],...endStates],endFilter)+'</select>':'')+extraFields()+button('查询','search')+button('重置','reset-filter')+linkbutton(filters.more?'收起筛选':'更多筛选','more-filters')+'</div><div class="tab-bar" data-filter-tabs data-filter-target="#ao-order-rows">'+orderTabs.map(s=>'<button class="tab-item '+(status===s?'active':'')+'" data-filter-value="'+s+'" data-ao="state" data-id="'+s+'">'+s+'</button>').join('')+'</div><div class="table-wrap ao-table-wrap" tabindex="0"><table class="ao-orders-table"><colgroup><col width="40"><col><col width="174"><col width="86"><col width="112"><col width="124"><col width="126"><col width="80"><col width="70"><col width="236"></colgroup><thead><tr><th><input type="checkbox" id="ao-select-all" aria-label="选择当前结果"></th><th>订单号 / 团号 / 客户</th><th>行程 / 出行日期</th><th>业务类型</th><th>需求 / 名单</th><th>应收 / 未收</th><th>票前款项</th><th>主状态</th><th>经办人</th><th class="ao-sticky">操作</th></tr></thead><tbody id="ao-order-rows">'+rows.map(o=>{const t=ticketResult(o),f=DV.funds(o),payment=R.financial(o,f.db),review=M.ticketReview(o,checks);t.sale=f.total;t.unpaid=f.total===null?null:Math.max(0,f.total-f.received);return '<tr data-tab-status="'+t.group+'"><td><input type="checkbox" data-select="'+o.id+'" '+(selected.has(o.id)?'checked':'')+' aria-label="选择 '+o.id+'"></td><td>'+linkbutton(o.id,'detail',o.id)+(o.airGroup?line('航服团号 '+o.airGroup,true):'')+line('内部团号 '+D.group(o),true)+line(o.customer||'客户待补',true)+(o.externalGroup?line('委托 '+o.externalGroup,true):o.retailSource?line(o.sourceOrder+' · '+(o.passNo||'通行号待核'),true):o.businessNo?line(o.businessNo,true):'')+'</td><td>'+line(o.legs.length>2?o.legs[0].from+'—'+o.legs[0].to+' 等'+o.legs.length+'段':o.legs.map(l=>l.from+'—'+l.to).join(' / '))+line((o.legs[0]?.date||'日期待补')+' · '+(o.carrier||'航司待补'),true)+(o.issueBy?line('最晚 '+V.time(o),true):'')+'</td><td>'+D.kinds(o).split(' / ').map(k=>line(k)).join('')+(R.retail(o)&&['草稿','待确认'].includes(o.state)?line(R.quoteState(o),true):'')+'</td><td>'+(o.charterVersion?line('订购 '+o.bookedSeats+' 席')+line('名单 '+t.people+' 人',true):line('需求 '+demandCount(o)+' 人')+line('名单 '+t.people+'/'+demandCount(o),t.people===demandCount(o)))+line('全程已出 '+t.issued+' 人',true)+'</td><td>'+(t.ended&&t.sale===null?line('—'):line(amount(t.sale,o.currency))+line('未收 '+amount(t.unpaid,o.currency),true))+'</td><td>'+line(t.ended?'—':o.onDemand?'应付 '+amount(o.purchase?.beforeIssue??null,o.currency):V.before(o,payment))+line(o.onDemand?'实付 '+amount(o.paid||0,o.currency):'实收 '+amount(payment.paid,o.currency),true)+(!t.ended&&review.pending?line(review.status):'')+'</td><td>'+tag(t.state)+ticketNotes(o,t)+'</td><td>'+esc(o.operator)+'</td><td class="ao-sticky"><div class="ao-row-actions">'+orderActions(o,f,t)+'</div></td></tr>';}).join('')+'</tbody></table></div><div class="ao-table-foot">'+(rows.length?'共 '+rows.length+' 单 · 已选择 '+selected.size+' 单':'当前范围内没有机票订单')+'</div></section>');}
function summary(o){const t=ticketResult(o),review=M.ticketReview(o);if(DV){const f=DV.funds(o);t.sale=f.total;t.unpaid=f.total===null?null:Math.max(0,f.total-f.received);}return '<div class="ao-summary"><div><strong>'+esc(o.id)+'</strong>'+tag(t.state)+line(o.customer+(o.airGroup?' · 航服团号 '+o.airGroup:'')+' · 内部团号 '+D.group(o),true)+'</div><div>'+line(o.legs.map(l=>l.from+' → '+l.to).join(' / '))+line(o.legs[0]?.date+' · '+(o.charterVersion?'订购'+o.bookedSeats+'席 · 已交'+t.people+'人':'需求'+demandCount(o)+'人 · 名单'+t.people+'/'+demandCount(o))+' · 已出票'+t.issued+'人',true)+'</div><div>'+line(amount(t.sale,o.currency))+line('未收 '+amount(t.unpaid,o.currency),true)+'</div></div>'+
 (!t.ended&&review.pending?'<div class="ao-warning" role="status"><strong>'+esc(review.status)+(review.remaining!=null?' '+amount(review.remaining,o.currency):'')+'</strong>　'+esc(review.reasons.join('、'))+'。已保留实票，暂停交付。'+(review.remaining!=null&&tab!=='收付款'?linkbutton('核对收付款','tab','收付款'):'')+'</div>':'');}
function roster(o,workspace=false){const can=M.canEdit(o,role),claimable=can||(role==='superadmin'||role==='operator'),v=o.roster,demandOpen=M.sourceDemandOpen(o);return (o.charterVersion?'<div class="ao-charter-context">'+esc(CV.countText(o))+'</div>':'')+(demandOpen?'<div class="ao-warning">有供票需求待处理，请在订单资料中核对。</div>':'')+'<div class="ao-toolbar"><div><strong>名单第'+v.sourceVersion+'版</strong>'+line('计调确认：'+(v.claimed?'第'+v.claimed+'版':'未确认')+' · 票务接收：'+(v.accepted?'第'+v.accepted+'版':'未接收'),true)+'</div><div class="ao-actions">'+(!demandOpen&&claimable&&(v.pending||v.claimed!==v.sourceVersion)?button('核对名单','review-roster',o.id):'')+(!demandOpen&&can&&v.claimed===v.sourceVersion&&v.accepted!==v.sourceVersion?button('接收名单','accept',o.id):'')+'</div></div>'+(window.AirBusiness?.load().changes.some(c=>c.orderId===o.id&&c.effective)?'<div class="ao-warning">以下保留原出票名单、原票号及原舱位。已生效资料更正、改签与升舱结果请查看本单退改记录。</div>':'')+(v.pending?'<div class="ao-warning">销售名单有新版本，核对后再接收。已出票人段保持原结果。</div>':'')+'<div class="table-wrap ao-table-wrap" tabindex="0"><table class="ao-roster-table"><thead><tr><th>乘客 / 来源</th><th>证件</th><th>联运出发地</th><th>航段 / 舱位 / 餐食</th><th>订座 / 票号 / 航司单号</th><th>出票结果</th><th class="ao-sticky">操作</th></tr></thead><tbody>'+o.people.map(p=>'<tr><td>'+line(p.name)+line(p.english||'英文名未填',true)+line(p.sourceOrder||p.sourceName||(o.charterVersion?'客户提供名单':p.id),true)+'</td><td>'+line(p.docType+' '+(p.docNo?p.docNo.slice(0,2)+'••••'+p.docNo.slice(-2):'未填'))+line(M.docGaps(p,o).join('；')||'资料完整',true)+'</td><td>'+esc(p.origin)+'</td><td>'+o.tickets.filter(t=>t.personId===p.id).map(t=>{const l=o.legs.find(l=>l.id===t.legId);return '<div class="ao-segment">'+line(l.flight+' · '+l.date)+line(t.cabin+' / '+t.meal,true)+'</div>';}).join('')+'</td><td>'+o.tickets.filter(t=>t.personId===p.id).map(t=>'<div class="ao-segment">'+line(t.pnr||'无订座编号')+line(t.ticket||'无票号',true)+line(t.airlineNo||'航司单号未提供',true)+'</div>').join('')+'</td><td>'+o.tickets.filter(t=>t.personId===p.id).map(t=>'<div class="ao-segment">'+tag(t.state)+line(t.reason,true)+'</div>').join('')+'</td><td class="ao-sticky">'+(can?linkbutton('资料','person',o.id+'|'+p.id):'只读')+'</td></tr>').join('')+'</tbody></table></div>'+(o.tickets.some(t=>t.state==='结果待查')&&can?'<div class="ao-warning">有客票结果待查，请在订单行「出票处理」中先查证，不能重复出票。</div>':'');}
function overview(o){return DV.overview(o);}

function historyItem(h){const cc=(h.changes||[]).filter(c=>M.roles[role].cost||!(/成本|采购|扣点/.test(c.label)));return '<li>'+line(h.text)+line((h.who||'历史记录：办理人未记录')+' · '+h.time+(h.version?' · 名单第'+h.version+'版':''),true)+(h.basis?line('依据：'+h.basis,true):'')+(cc.length?'<details><summary>修改前后 · '+cc.length+' 项</summary>'+facts(cc.map(c=>[c.label,String(c.before===''?'未填写':c.before)+' → '+String(c.after===''?'未填写':c.after)]))+'</details>':'')+'</li>'; }
function operations(o){
 const t=ticketResult(o), f=DV.funds(o);
 return '<div class="ad-ops"><div class="ao-row-actions">'+orderActions(o,f,t)+'</div>'+D.progress(o,f.received)+'</div>';
}
function detail(){let o;try{o=find(params.get('id'));}catch(e){shell(head('机票订单详情','',true)+'<div class="ao-empty">'+esc(e.message)+'</div>');return;}activeOrder=o;if(!DV.tabs.includes(tab))tab='订单资料';const views={'订单资料':o=>demandInfo(o)+V.quote(o)+D.fareInfo(o)+DV.overview(o),'名单出票':o=>D.ticketTable(o,D.issued(o),true)+D.correctionLog(o)+V.check(o)+DV.roster(o),'收付款':o=>D.losses(o)+D.advanceInfo(o)+D.purchaseInfo(o)+D.invoiceInfo(o)+V.money(o)+DV.payments(o),'退改记录':DV.changes,'结算日志':DV.settlement,'操作日志':DV.logs};shell(head('机票订单详情','',true)+summary(o)+operations(o)+'<div class="tab-bar" role="tablist">'+DV.tabs.map(t=>'<button role="tab" aria-selected="'+(tab===t)+'" class="tab-item '+(tab===t?'active':'')+'" data-ao="tab" data-id="'+t+'">'+t+'</button>').join('')+'</div><div class="ao-track">'+views[tab](o)+'</div>');}
function rosterInfo(o){
 const n=o.bookedSeats||demandCount(o),gap=o.people.filter(p=>M.docGaps(p,o).length).length;
 const stats=['需求 '+n+' 人','已录 '+o.people.length+' 人','待补 '+Math.max(0,n-o.people.length)+' 人','证件缺项 '+gap+' 人','全程已出 '+ticketResult(o).issued+' 人'];
 return '<div class="ao-toolbar aow-roster-progress"><strong>'+esc(stats.join('　'))+'</strong>'+
   (o.people.length?button('导出航司名单','roster-export',o.id):'')+'</div>';
}
function rosterExport(){
 const o=workMode==='roster'?editing:activeOrder;
 if(o?.people.length)templatePreview(o);
}
function rosterReturn(){
 if(workMode==='roster')edit();
 else if(activeOrder)workspace(activeOrder.id);
}
function workspace(id){const o=find(id);activeOrder=o;open('乘客名单',summary(o)+rosterInfo(o)+roster(o,true),'');root.querySelector('#ao-layer-footer button').textContent='关闭';issueRelatedBack(o);}
function reduceOrder(id){
 const o=find(id),pending=o.reductions?.find(x=>x.state==='待定损'),people=M.reducible(o);
 const amountAfter=v=>v==null||v===''?'':M.money(v*(o.people.length-(pending?0:1))/(o.people.length+(pending?pending.qty:0)));
 open(pending?'减人定损':'出票前减人',summary(o)+section('原供票范围',facts([['原团号',o.group||o.externalGroup],['当前人数',o.people.length+' 人'],['机位依据',o.teamIntake?.allocation||o.seat||'原供票单']])+
 (pending?facts([['已释放',pending.names.join('、')+' · '+pending.qty+' 席']]):field('减员旅客','reducePerson',people[0]?.id,'text',people.map(p=>[p.id,p.name+' · '+p.docNo]))))+
 D.lossForm(o,pending,true)+section('减人后核价与责任','<div class="ao-grid">'+field('处理结果','reduceState',pending?'已确认':'待定损','text',pending?['已确认']:['待定损','已确认'])+
 field('余票销售（不含服务费）','remainSale',amountAfter(o.sale),'number')+field('余票采购','remainCost',amountAfter(o.cost),'number')+
 field('减员旅客承担','charge',0,'number')+field('供应商损失','loss',0,'number')+field('减人或定损依据','reduceBasis',pending?.basis||'供应商减人确认（演示）')+'</div>'+
 '<p class="ao-muted">待定损先释放占位。余票金额按人数预填，请按实际报价核对。确认后分别计入客户承担和供应商损失。</p>'),
 button(pending?'确认定损':'确认减人','save-reduce',id,true));D.bindLoss(root.querySelector('#ao-layer'),true);
}
function cancelContext(o){
 const f=DV.funds(o),prior=o.cancellation;
 const refunds=f.db.refunds.filter(r=>r.orderId===o.id);
 const refunded=refunds.reduce((n,r)=>n+f.F.executed(r),0);
 const paid=f.received+refunded;
 const booking=o.bookingPnr||o.bookingAirlineNo||o.tickets.find(t=>t.pnr&&t.pnr!=='UNKNOWN')?.pnr;
 const allocation=prior?.allocation||o.teamIntake?.allocation||o.seat||o.charterSupply?.flight;
 const seats=prior?.released??(allocation?Number(o.bookedSeats||o.requestedCount||o.people.length):0);
 const financial=paid>0||refunded>0;
 const costs=!!(o.purchase||o.paid||prior||booking||allocation||o.supplierConfirmed&&o.state!=='草稿'||financial);
 return {f,booking,allocation,seats,financial,costs,refunded,paid,refunds};
}
function originalFunds(o,info){
 if(!info.financial&&!info.refunds.length)return '';
 const money=n=>amount(n,o.currency);
 return section('原收款与退款',facts([['已收款',money(info.paid)],['已退款',money(info.refunded)],['原款余额',money(info.f.received)],...((o.state==='已取消'&&o.cancellation?.state==='已确认'||['已出票','出票中'].includes(o.state))&&info.f.total!=null?[['待退金额',money(Math.max(0,info.f.received-info.f.total))]]:[])])+
   info.refunds.map(r=>line(r.id+' · '+money(r.amount)+' · '+r.state,true)).join('')+
   '<p class="ao-muted">原款余额需扣除客户最终承担费用。退款按原收款另行办理。</p>');
}
function cancelOrder(id){
 const o=find(id),c=o.cancellation,info=cancelContext(o),confirming=o.state==='已取消';
 const scope=[];
 if(info.booking)scope.push(['订座编号 / 航司单号',info.booking]);
 if(info.allocation)scope.push(['使用机位',info.allocation],[confirming?'已释放':'本次释放',info.seats+' 席']);
 if(info.costs)scope.push(['原客户报价',amount(c?.originalSale??M.totals(o).sale,o.currency)],['原采购成本',amount(c?.originalCost??(o.cost===''?null:o.cost),o.currency)]);
 const reason=confirming?facts([['取消原因',c?.reason||o.cancelReason],['取消时间',c?.time||o.cancelTime]]):
   field('取消原因','cancelReason','客户取消出行','text',null,'placeholder="请填写撤销委托的原因"');
 const cost=info.costs?D.lossForm(o,c,false)+section('取消定损',
   (confirming?'':field('定损状态','cancelState','待定损','text',['待定损','已确认']))+
   '<div class="ao-grid" id="ao-loss-values"'+(confirming?'':' hidden')+'>'+
   field('客户承担金额','cancelSale',c?.sale??0,'number',null,'min="0" step="0.01"')+
   field('供应商扣款合计','cancelCost',c?.cost??0,'number',null,'min="0" step="0.01"')+'</div>'+
   field('取消或定损依据','cancelBasis',c?.basis||'供应商取消确认件','text',null,'placeholder="供应商回函或取消约定"')+
   '<p class="ao-muted">待定损时保留原单，费用确认后再结算。确认零费用也需保留依据。</p>'):'';
 open(confirming?'确认取消损失':'取消订单',summary(o)+section('取消范围',(scope.length?facts(scope):'')+reason)+
   cost+(info.financial?'<details class="ac-panel"><summary>原收款与退款安排 · 原款余额 '+amount(info.f.received,o.currency)+'</summary>'+originalFunds(o,info)+field('原款处理安排','refundPlan',c?.refundPlan||'按原收款核对退款')+'</details>':''),
   button(confirming?'确认损失':'确认取消','save-cancel',id,true));D.bindLoss(root.querySelector('#ao-layer'),false,info.f.received);
 root.querySelector('#ao-layer-footer [data-ao="close"]').textContent='返回';
}
function saveCancel(id){
 const original=find(id),o=M.copy(original),info=cancelContext(o),c=o.cancellation;
 const val=k=>root.querySelector('#ao-layer [data-field="'+k+'"]')?.value.trim()||'';
 const reason=c?.reason||val('cancelReason'),state=val('cancelState')||'已确认';
 const result={state,sale:val('cancelSale')||0,cost:val('cancelCost')||0,basis:info.costs?val('cancelBasis'):reason,
   released:info.seats,refundPlan:val('refundPlan'),fundsReviewed:!info.financial||!!val('refundPlan'),
   ticketResults:o.tickets.map(t=>window.AirBusiness.currentTicket(window.AirBusiness.load(),o,t))};
 M.cancelOrder(o,reason,role,result);Object.assign(o.cancellation,D.lossValues(original,root));
 updateCharterSale(original,o,true);
 toast(c?'损失已确认':state==='待定损'?'已取消，可在「已结束」确认损失':'订单已取消，原记录保留');
}
function endRecord(id){
 const o=find(id),c=o.cancellation,b=window.AirBusiness.load(),result=ticketResult(o,b);
 const money=n=>amount(n,o.currency);
 let body=summary(o);
 if(o.state==='已取消'){
   const settled=c?.state==='已确认';
   body+=section('取消记录',facts([['取消原因',c?.reason||o.cancelReason],['取消时间',c?.time||o.cancelTime],['定损状态',c?.state||'未记录'],
    ...(c?.released?[['已释放',c.released+' 席']]:[]),['客户最终费用',settled?money(c.sale):'待确认'],['供应商最终损失',settled?money(c.cost):'待确认'],
    ['依据',c?.basis||'未记录'],...(c?.refundPlan?[['原款安排',c.refundPlan]]:[])]));
 }
 if(result.refunded||result.voided){
   const order=window.AirBusiness.ticketOrder(b,o);
   const rows=order.tickets.map(t=>window.AirBusiness.currentTicket(b,order,t)).filter(t=>['已退票','已废票'].includes(t.state));
   const receipts=b.changes.filter(change=>change.orderId===o.id&&change.approved&&['退票','废票','减员'].includes(change.type))
     .flatMap(change=>(change.results||[]).filter(r=>r.state==='成功'));
   body+=section('客票处理结果','<div class="table-wrap"><table><thead><tr><th>乘客</th><th>航班 / 日期</th><th>票号</th><th>结果</th><th>办理时间 / 供应商回执</th></tr></thead><tbody>'+
     rows.map(t=>{const leg=order.legs.find(l=>l.id===t.legId),receipt=receipts.find(r=>r.key===window.AirBusiness.pair(t));
      return '<tr><td>'+esc(order.people.find(p=>p.id===t.personId)?.name)+'</td><td>'+esc([t.changedFlight||leg?.flight,t.changedDate||leg?.date].join(' '))+'</td><td>'+esc(t.ticket)+'</td><td>'+tag(t.state)+'</td><td>'+line(receipt?.attempts?.at(-1)?.at||receipt?.date||'—')+line(receipt?.ref||'未记录',true)+'</td></tr>';}).join('')+'</tbody></table></div>')+DV.changes(o);
 }
 open(result.state+' · '+id,body+D.losses(o)+originalFunds(o,cancelContext(o))+DV.settlement(o),'');
 root.querySelector('#ao-layer-footer button').textContent='关闭';
}
function saveCharterSale(next,orders,cancel=false){
 if(next.charterVersion){
  const A=window.AirCharter,db=A.loadForEntry();
  const changed=cancel?C.cancelBooking(db,next):C.book(db,next);
  if(changed){
   const before=sessionStorage.getItem(A.key);
   if(!A.save(db))throw Error('项目成交未保存，请重试');
   if(!M.save({...data,orders})){
    if(before===null)sessionStorage.removeItem(A.key);else sessionStorage.setItem(A.key,before);
    throw Error('订单未保存，机位保持原量');
   }
  }
 }
}
function updateCharterSale(original,next,cancel=false){
 if(next.charterVersion)saveCharterSale(next,data.orders.map(o=>o===original?next:o),cancel);
 Object.assign(original,next);rerenderOrder(original);
}
function rerenderOrder(o){persist();if(page==='air-order-detail')detail();else list();}
// 三类建单共用字段边界，保留团队机位、包机协议及分销收款差异。
const entrySelect=(label,key,value,values,placeholder='请选择')=>{
  const options=values.map(v=>Array.isArray(v)?v:[v,v]);
  if(value&&!options.some(v=>v[0]===value))options.push([value,value+'（原记录）']);
  return field(label,key,value,'text',[['',placeholder],...options]);
};
const airportOptions=()=>Object.entries(M.airports).map(([code,v])=>[code,v[0]+' '+code]);
function entryAccounts(o){const F=window.AirFunds,db=F?.load();return [...new Set((db?.sources||[]).filter(s=>F.accountReady(db,s)&&s.company===o.company&&s.currency===o.currency&&s.type===o.source&&(o.source==='BSP'||s.supplier===o.supplier)).map(s=>s.account))];}
function entryCustomerOptions(o){return [...new Set([...M.seed().orders,...data.orders].filter(x=>x.customerType===o.customerType&&x.customer&&x.customer!=='待补结算客户').map(x=>x.customer))];}
const teamInternal=o=>o.type==='团队票'&&o.teamSourceMode&&o.teamSourceMode!=='外部委托';
const sourceNames=o=>(o.sourceOrders?.length?o.sourceOrders:[o.sourceOrder]).filter(Boolean).join('、');
function saleChoice(o,sale,groupMode){
  const scope=M.teamSource.coverage(o,sale,data.orders);
  const people=scope.filter(x=>x.remaining.length);
  const selection=groupMode?'<td><input type="checkbox" data-team-sale="'+esc(sale.id)+'" aria-label="选择 '+esc(sale.id)+'" '+(!people.length?'disabled':o.sourceOrders.includes(sale.id)?'checked':'')+'></td>':'';
  const participants=people.map(x=>x.p.name+(x.booked.length?'（仅 '+x.remaining.map(l=>l.flight).join('、')+'）':'')).join('、');
  const covered=new Map();
  for(const x of scope)for(const b of x.booked){
    const flights=o.legs.filter(l=>!l.additional&&b.legs.some(t=>M.legHasPerson(t,x.p.id)&&M.teamSource.sameFlight(l,t))).map(l=>l.flight);
    const key=b.id+'|'+flights.join('/');
    if(!covered.has(key))covered.set(key,{b,flights,names:[]});
    covered.get(key).names.push(x.p.name);
  }
  const existing=[...covered.values()].map(({b,flights,names})=>batchOrderLink(b.id,b.id)+' '+esc(b.state+' · '+names.join('、')+' · '+flights.join(' / ')));
  return '<tr>'+selection+'<td>'+line(sale.id)+(participants?line(participants,true):'')+(existing.length?'<div class="ao-line ao-muted">已有订单　'+existing.join('，')+'</div>':'')+'</td><td>'+esc(sale.customer)+'</td><td>'+people.length+' / '+scope.length+'</td></tr>';
}
function teamSourceForm(o){
  if(o.teamIntake)return section('团队委托',facts([['团号',o.group||o.externalGroup],['产品',o.productName],['销售单 / 名单批次',o.teamIntake.sources.join('、')],['已接收',o.people.length+' 人'],['结算客户',o.customer],['收款方式',o.terms]])+entrySelect('经办人','operator',o.operator,['孙丽','王芳','陈红']));
  const mode=o.teamSourceMode,internal=teamInternal(o),g=M.teamSource.groups.find(g=>g.id===o.group),s=M.seats.find(s=>s.id===g?.seat);
  const source=section('建单来源','<div class="ao-source-modes" role="group" aria-label="建单来源">'+['按团期','按销售订单','外部委托'].map(m=>'<button type="button" class="ao-source-mode '+(mode===m?'is-active':'')+'" data-ao="team-mode" data-id="'+m+'" aria-pressed="'+(mode===m)+'"><strong>'+({'按团期':'内部团期','按销售订单':'历史订单','外部委托':'同行委托'}[m])+'</strong><span>'+({'按团期':'汇总同一团期的销售订单','按销售订单':'按一笔订单带出团期和名单','外部委托':'为同行或企业供票，使用委托名单'}[m])+'</span></button>').join('')+'</div>');
  let demand='';
  if(internal){
    const available=M.teamSource.availableGroups();
    const chooser=mode==='按团期'?field('关联团期 *','teamGroup',o.group,'text',[['','请选择供票团期'],...available.map(g=>[g.id,g.name+' · '+M.seats.find(s=>s.id===g.seat).date+' · '+g.id])]):field('来源销售订单 *','teamOrder',o.requestedSale||o.sourceOrder,'text',[['','请选择来源销售订单'],...M.teamSource.sales.filter(s=>available.some(g=>g.id===s.group)).map(s=>[s.id,s.id+' · '+s.customer+' · '+s.people.length+'人 · '+M.teamSource.groups.find(g=>g.id===s.group).name])]);
    demand=section(mode==='按团期'?'供票团期':'来源销售订单',chooser+(g?facts([...(mode==='按销售订单'?[['关联团号',g.id],['线路',g.name]]:[]),['出发 / 返回日期',s.date+' / '+s.back],['产品部门',g.department]]):'<p class="ao-muted">选择后带出团期、结算客户和名单。</p>'));
    if(g){const sales=M.teamSource.sales.filter(s=>s.group===o.group&&(mode==='按团期'||s.id===(o.requestedSale||o.sourceOrder)));
      demand+=section('本次供票的销售订单','<div class="ao-toolbar"><span>已选 '+o.sourceOrders.length+' 笔 · '+o.people.length+' 人</span><span class="ao-muted">可在订单行查看乘客名单</span></div><div class="table-wrap ao-table-wrap" tabindex="0"><table class="ao-source-orders"><colgroup>'+(mode==='按团期'?'<col style="width:60px">':'')+'<col><col style="width:120px"><col style="width:90px"></colgroup><thead><tr>'+(mode==='按团期'?'<th>选择</th>':'')+'<th>销售订单 / 乘客</th><th>销售客户</th><th>可选 / 全部</th></tr></thead><tbody>'+sales.map(s=>saleChoice(o,s,mode==='按团期')).join('')+'</tbody></table></div>'+(o.people.length?'<p class="ao-muted">已在其他单据中的相同航段不重复选择。</p>':'<p class="ao-warning">本次未选旅客。已建单的行程请沿用原单。</p>'));
    }
  }
  const customer=section('结算客户与经办','<div class="ao-grid">'+(internal?field('客户类型','customerType',o.customerType,'text',null,'readonly')+field('结算客户','customer',o.customer||'随团期带入','text',null,'readonly'):field('客户类型','customerType',o.customerType,'text',['同行','企业','散客'])+(buyers?buyers.customerField(o):entrySelect('结算客户 *','customer',o.customer,entryCustomerOptions(o),'请选择结算客户')))+entrySelect('经办人 *','operator',o.operator,['孙丽','王芳','陈红'])+'</div>');
  const history=mode==='按销售订单'?field('复制历史机票订单','copyOrder','','text',[['','选择原订单'],...data.orders.filter(x=>x.id!==o.id&&x.type!=='包机票'&&x.company===o.company&&x.customerType!=='内部').map(x=>[x.id,[x.id,x.airGroup,x.productName,x.customer].filter(Boolean).join(' · ')])]):'';
  return source+history+demand+(!internal&&!workMode?section('外部团队',field('外部团号','externalGroup',o.externalGroup||'','text',null,'placeholder="客户提供的团号"')):'')+customer;
}
function changeTeamSource(apply){
  const act=()=>{apply();dirty=true;edit();};
  if(editing.people.length||editing.rosterBatches?.length||editing.seat||editing.sale!==''||editing.bookingPnr)confirm('更换需求来源将清空原名单、订座和报价，并带入新来源资料。确认更换？',act);else act();
}
// 航班安排按订单的实际委托人数找机位。历史机位单独展示，不把旧额度当成可用库存。
function flightOptions(o){
  const qty=demandCount(o),legacy=o.type==='包机票';
  const teams=o.type==='团队票'&&!o.teamIntake?M.teamSource.seatOptions(o,M.businessDay(),data.orders)
    .filter(s=>s.id!==o.seat&&s.currency===o.currency&&s.available>=qty&&M.matchesSeatRoute(o,s)):[];
  const charter=C.seatChoices(o,qty);
  const options=[];
  if(o.seat)options.push([o.seat,M.seatSource(o)+' · '+(o.charterProject||M.seats.find(x=>x.id===o.seat)?.name||o.seat)+' · 已选']);
  if(!legacy)options.push(['','临时采购']);
  for(const s of teams)options.push([s.id,'团队机位 · '+s.name+' · '+s.flight+'/'+s.backFlight+' · 返回 '+s.back+' · 可用 '+s.available+' 席']);
  for(const r of charter)options.push([r.id,r.label]);
  return {options,charter};
}
function flightSource(o){
  if(o.teamIntake?.allocation||o.teamIntake?.seat)return teamSeatSection(o);
  const {options}=flightOptions(o),charter=M.seatSource(o)==='包机机位',seat=M.seats.find(s=>s.id===o.seat),q=o.charterSupply;
  const fixed=o.tickets.some(t=>!['未出票','失败'].includes(t.state));
  const select='<label class="ao-field"><span>机位来源</span><select id="ao-seat-source" '+(fixed?'disabled':'')+'>'+option(options,o.seat)+'</select></label>';
  const reference=charter?facts([['包机项目',o.charterProject||o.charterProjectId||seat?.project||'未记录'],
    ['包机协议',o.agreement||q?.agreement||seat?.agreement||'未记录'],['机位编号',o.seat||'未记录'],
    ['本单订购',o.bookedSeats?o.bookedSeats+' 席':'历史记录未提供'],['已交名单',o.people.length+' 人'],
    ['使用额度',q?.label||'原协议机位'],['可售截止',q?.validUntil||'未记录'],['名单截止',q?.terms?.rosterDeadline||'未记录']]):
    o.seat?facts([['机位编号',o.seat],['本单使用',demandCount(o)+' 席'],['供票供应商',o.supplier]]):'';
  const quota=!charter&&o.type==='团队票'&&M.teamSource.quota(o,data.orders);
  const notice=fixed?'本单已有客票或待查记录，原有航段受保护。':charter&&((q?.validUntil&&q.validUntil<M.businessDay())||o.legs[0]?.date<M.businessDay())?'原机位已过可售截止日或出发日，原航班和名单保留。':
    quota?'本团已分配 '+quota.allocated+' 席，已占用 '+quota.occupied+' 席，当前可用 '+quota.available+' 席。':'';
  return section('机位与采购',select+reference+
    (!o.seat&&o.type==='团队票'?field('待采购机位需求','seatRequest',o.seatRequest,'text',null,'placeholder="航线、往返日期及人数"'):'')+
    (notice?'<p class="'+(charter?'ao-warning':'ao-muted')+'">'+esc(notice)+'</p>':''));
}
function changeFlightSource(x){
  const o=editing,id=x.value;
  x.value=o.seat||'';
  if(id===x.value)return;
  const {charter,options}=flightOptions(o);
  const choice=charter.find(r=>r.id===id);
  const selected=options.find(([key])=>key===id);
  if(!selected)throw Error('该机位已不可用，请重新核对航期和余位。');
  const apply=()=>{
    const next=M.copy(o),qty=demandCount(next);
    if(choice){
      C.useSeat(next,choice,qty);
    }else{
      const extras=next.legs.filter(l=>l.additional);
      const requested=next.requestLegs||next.legs.filter(l=>!l.additional);
      if(next.charterVersion){
        C.clearSupply(next);
        for(const k of ['charterVersion','charterUse','charterProjectId','charterProject','charterFlightId','charterQuota','charterSupply','charterRosterSource','agreement','bookedSeats','priceMode','unitPrice','taxScope'])delete next[k];
        next.source=next.type==='团队票'?'航司平台':'BSP';
      }
      if(next.type==='团队票'){
        const {received,credit}=next;
        M.teamSource.selectSeat(next,id,data.orders);
        Object.assign(next,{received,credit});
      }
      if(!id)next.legs=requested.map((l,i)=>M.leg('L'+(i+1),l.from,l.to,l.date,'')).concat(extras);
    }
    Object.assign(next,{quoteProof:'',supplyProof:'',costBasis:'',quoteUntil:'',issueBy:'',supplierConfirmed:false});
    editing=next;dirty=true;edit();
  };
  const occupied=o.seat||o.bookingPnr||o.bookingAirlineNo||o.legs.some(l=>!l.additional&&l.flight)||o.sale!==''||o.priceBasis;
  const changesTrip=id&&o.legs.filter(l=>!l.additional).length!==2;
  if(occupied||choice||changesTrip){
    const note=occupied?'将更新主航段，清空原订座与报价。乘客名单及额外航段保留。':changesTrip?'所选机位包含往返两段，请核对行程。':'';
    confirm(note+'确认使用「'+selected[1]+'」？',apply);
  }else apply();
}
function teamSeatSection(o){
  if(o.teamIntake)return section('团队航期与机位',facts([['机位来源',M.seatSource(o)],['团号',o.group||o.externalGroup],[o.teamIntake.allocation?'已认领批次':'采购机位',o.seat||'待采购'],['本单人数',o.people.length]])+(o.seat?'':field('待采购机位需求','seatRequest',o.seatRequest)));
  const options=M.teamSource.seatOptions(o,M.businessDay(),data.orders).filter(s=>!workMode||s.id===o.seat||s.available>=demandCount(o)),g=M.teamSource.quota(o,data.orders),internal=teamInternal(o);
  const expired=g&&g.date<M.businessDay();
  const notice=expired?'原团航期已过，请返回团队及客户重新选择团期。':!internal?'仅可选公共可用机位；没有合适航期时填写待采购需求。':!g?'请先在“团队及客户”选择需求来源。':options.length?'本团已分配 '+g.allocated+' 席，已占用 '+g.occupied+' 席，可用 '+(g.allocated-g.occupied)+' 席；本单 '+o.people.length+' 人。':'本团已分配 '+g.allocated+' 席，已占用 '+g.occupied+' 席，暂无可用机位。请填写待采购需求，或先在机位管理完成分配后再选用。';
  return section('团队航期与机位',(g?facts([['关联团期',M.teamSource.groups.find(x=>x.id===o.group).name+' · '+o.group],['本次需求',g.date+'出发 · '+o.people.length+'人']]):'')+'<div class="ao-grid">'+field('使用机位','seat',o.seat,'text',[['',options.length?'暂不选用，填写待采购需求':'暂无可用机位，待采购确认'],...options.map(s=>[s.id,s.name+' · '+s.flight+'/'+s.backFlight+' · '+(internal?'本团':'公共')+'可用'+s.available+'席'])],internal&&!g?'disabled':'')+(!o.seat?field('待采购机位需求','seatRequest',o.seatRequest,'text',null,'placeholder="填写航线、往返日期及人数" '+(internal&&!g?'disabled':'')):'')+'</div><p class="'+(g&&!options.length?'ao-warning':'ao-muted')+'">'+esc(notice)+'</p>'+(o.seat&&!expired?'<p class="ao-muted">已带入采购航班及供票供应商；改换机位后重新填写订座和报价。</p>':''));
}
function teamFlightCard(o,l,i,suppliers){
  const seat=M.seatForLeg(o,l),prefix='legs.'+i+'.',n=o.people.filter(p=>M.legHasPerson(l,p.id)).length;
  const title='航段 '+(i+1)+' · '+(seat?'机位带入':l.additional?'额外航段':'待采购航段');
  const fields=seat?facts([['航班',l.flight],['出发机场',(M.airports[l.from]?.[0]||'')+' '+l.from],['到达机场',(M.airports[l.to]?.[0]||'')+' '+l.to],['出发日期',l.date],['起飞时间',l.time||'采购资料未提供'],['舱位',l.cabin]]):'<div class="ao-flight-fields">'+
    field('航班 *',prefix+'flight',l.flight,'text',null,'placeholder="如 CA1502"')+
    entrySelect('出发机场 *',prefix+'from',l.from,airportOptions())+entrySelect('到达机场 *',prefix+'to',l.to,airportOptions())+
    field('出发日期 *',prefix+'date',l.date,'date')+field('起飞时间',prefix+'time',l.time||'','time')+
    field('舱位',prefix+'cabin',l.cabin,'text',['经济舱','商务舱','头等舱'])+field('订座舱位代码',prefix+'bookingCode',l.bookingCode||l.bookingClass||'','text',null,'placeholder="如 Y / K / J"')+'</div>';
  return '<div class="ao-flight-card" data-team-leg="'+esc(l.id)+'"><div class="ao-flight-heading"><strong>'+title+'</strong>'+(seat?'':linkbutton('删除','remove-leg',l.id))+'</div>'+fields+
    (seat?'<p class="ao-muted">采购机位：'+esc(seat.id)+' · '+esc(seat.supplier)+'</p>':l.additional?'<div class="ao-grid ao-grid-3 ao-leg-supply">'+entrySelect('航司 *',prefix+'carrier',l.carrier,M.templates)+entrySelect('供票供应商 *',prefix+'supplier',l.supplier,suppliers.map(s=>s.name),'请选择供票供应商')+field('采购来源',prefix+'source',l.source,'text',['航司平台','第三方票代','BSP'])+'</div>':'')+
    '<div class="ao-leg-members">'+(n?'乘坐 '+n+' 人':'待在'+(o.type==='包机票'?'乘客名单':'团队名单')+'选择乘客')+'</div></div>';
}
function teamFlightEntry(o,suppliers){
  const mainSupply=o.seat?facts([['航司',o.carrier],['供票供应商',o.supplier],['采购来源',o.source]]):'<div class="ao-grid ao-grid-3">'+entrySelect('航司 *','carrier',o.carrier,M.templates)+entrySelect(o.onDemand?'意向供应商':'供票供应商 *','supplier',o.supplier,suppliers.map(s=>s.name),'请选择供票供应商')+field(o.onDemand?'预计出票方式':'采购来源','source',o.source,'text',['航司平台','第三方票代','BSP'])+'</div>';
  return section('航班行程',mainSupply+(o.seat?'<p class="ao-muted">机位带入的航班信息只读。联运等额外用票可单独添加航段，乘坐人员在乘客名单勾选。</p>':'')+
    o.legs.map((l,i)=>teamFlightCard(o,l,i,suppliers)).join('')+'<div class="ao-flight-footer">'+button('添加额外航段','team-add-leg')+(workMode?'':linkbutton('前往团队名单','edit-tab','乘客'))+'</div>')+
    section('已有订座信息（选填）','<p class="ao-muted">适用于'+(o.seat?'所选机位':'本单主要行程')+'航段；额外航段不套用。不同乘客或航段的订座、票号在订单详情“名单出票”登记。</p><div class="ao-grid">'+field('PNR订座编号','bookingPnr',o.bookingPnr||'','text',null,'placeholder="未订座可暂不填写"')+(o.onDemand?'':field('航司订单号','bookingAirlineNo',o.bookingAirlineNo||'','text',null,'placeholder="按航司订座回执填写"'))+'</div>');
}
function entryPassengerTable(o){
  const title=o.type==='团队票'?'团队名单':'乘客名单',manual=canManageEntryPeople(o);
  const batch=manual&&o.type==='团队票'&&o.customerType!=='内部'&&!o.teamIntake&&teamRoster;
  const selectCell=(label,key,value,values)=>'<label class="ao-field"><select aria-label="'+esc(label)+'" data-field="'+key+'">'+option(values,value)+'</select></label>';
  const columns='<colgroup><col><col style="width:160px"><col style="width:104px"><col style="width:104px"><col style="width:70px"><col style="width:160px"><col style="width:120px"><col style="width:250px">'+(manual?'<col class="ao-entry-person-actions">':'')+'</colgroup>';
  return section(title,'<div class="ao-toolbar"><span>'+esc(o.charterVersion?CV.countText(o):'共 '+o.people.length+' 位乘客')+'</span>'+(o.charterVersion?CV.toolbar(o):manual?(batch?'<span>'+button('新增乘客','entry-person-new')+' '+button(o.people.length?'追加名单':'导入名单','roster-open','',true)+'</span>':button('新增乘客','entry-person-new','',true)):workMode?'<span class=ao-muted>'+esc(sourceNames(o)||'来源名单')+'</span>':linkbutton('查看名单来源','edit-tab','客户及来源'))+'</div>'+(batch?teamRoster.history(o):'')+(!o.people.length?'<div class="ao-empty">'+(batch?'可分批导入名单，或逐位新增乘客。':manual?'暂无乘客，请点击“新增乘客”录入资料。':'请先选择供票需求并带入来源名单。')+'</div>':
    '<div class="table-wrap ao-entry-roster-wrap" tabindex="0" aria-label="'+title+'表格，可横向滚动"><table class="ao-entry-roster'+(manual?' ao-entry-roster-manual':'')+'">'+columns+'<thead><tr><th>乘客 / 来源</th><th>证件信息</th><th>出生日期</th><th>证件有效期</th><th>国籍</th><th>联运出发地</th><th>餐食要求</th><th>乘坐航段</th>'+(manual?'<th class="ao-sticky ao-entry-person-actions">操作</th>':'')+'</tr></thead><tbody>'+o.people.map((p,i)=>{
      const segments=o.legs.map(l=>'<label title="'+esc((l.date||'待填日期')+' '+(l.flight||'待填航班'))+'"><input type="checkbox" data-leg-person="'+esc(l.id+'|'+p.id)+'" '+(M.legHasPerson(l,p.id)?'checked':'')+' '+(M.protectedPerson(o,p.id)?'disabled':'')+'><span>'+esc((l.flight||'待填航班')+' · '+(l.date?l.date.slice(5).replace('-','/'):'待填日期')+' · '+(l.from||'—')+' → '+(l.to||'—'))+'</span></label>').join('');
      return '<tr>'+ '<td>'+line(p.name||'待提供姓名')+line(p.english||'英文姓名未提供',true)+line([p.gender,p.phone].filter(Boolean).join(' · '),true)+(p.sourceOrder?line(p.sourceOrder,true):p.sourceName?line(p.sourceName,true):'')+'</td><td>'+line(p.docType||'证件类型未提供')+line(p.docNo||'证件号码未提供',true)+'</td><td>'+esc(p.birth||'未提供')+'</td><td>'+esc(p.expiry||'未提供')+'</td><td>'+esc(p.nationality||'未提供')+'</td><td>'+selectCell(p.name+'的联运出发地','people.'+i+'.origin',p.origin,[['','请选择'],...airportOptions()])+'</td><td>'+selectCell(p.name+'的餐食要求','people.'+i+'.meal',p.meal,['普通餐','素食','儿童餐','无麸质餐'])+'</td><td>'+ (segments?'<div class="ao-entry-segments">'+segments+'</div>':'<span class="ao-muted">请先填写航班行程</span>')+'</td>'+(manual?'<td class="ao-sticky ao-entry-person-actions">'+(M.protectedPerson(o,p.id)?'<span class="ao-muted">原票已保护</span>':'<div class="ao-row-actions">'+linkbutton('编辑','entry-person-edit',p.id)+linkbutton('移除','entry-person-remove',p.id)+'</div>')+'</td>':'')+'</tr>';
    }).join('')+'</tbody></table></div>'));
}
function canManageEntryPeople(o){if(o.charterVersion)return C.manual(o)&&!o.teamIntake&&!o.retailSource;return !o.teamIntake&&!o.retailSource&&!teamInternal(o)&&!(M.hasSource(o)&&!o.manualEntry);}
function entryPersonEditor(id=''){
  if(!canManageEntryPeople(editing))throw Error('请在来源名单维护乘客资料');
  const p=id?editing.people.find(p=>p.id===id):{name:'',english:'',docType:M.geo(editing.legs)==='国内'?'身份证':'护照',docNo:'',birth:'',expiry:'',nationality:'中国'};
  if(!p)throw Error('乘客不存在');if(id&&M.protectedPerson(editing,id))throw Error('原票资料已保护，请从订单详情办理资料更正');
  open(id?'编辑乘客':'新增乘客','<form id="ao-entry-person-form" data-person="'+esc(id)+'" onsubmit="return false">'+section('乘客信息','<div class="ao-grid">'+
    field('姓名 *','name',p.name,'text',null,'placeholder="与乘机证件一致"')+field('英文姓名','english',p.english,'text',null,'placeholder="如 ZHANG/JIANGUO"')+
    field('性别','gender',p.gender||'','text',['','男','女','未说明'])+field('手机号','phone',p.phone||'','tel')+field('证件类型','docType',p.docType,'text',M.docTypes)+field('证件号码','docNo',p.docNo)+field('出生日期','birth',p.birth,'date')+field('证件有效期','expiry',p.expiry,'date')+
    field('国籍','nationality',p.nationality,'text',['中国','美国','英国','法国','德国','日本','新加坡','加拿大','澳大利亚'])+'</div>')+'</form>',
    (!id?button('保存并继续新增','entry-person-save-next'):'')+button('保存','entry-person-save','',true));
  root.querySelector('#ao-layer .drawer-modal').classList.add('ao-entry-person-drawer');
}
function saveEntryPerson(again=false){
  if(!canManageEntryPeople(editing))throw Error('请在来源名单维护乘客资料');
  const form=root.querySelector('#ao-entry-person-form'),id=form.dataset.person,values=Object.fromEntries([...form.querySelectorAll('[data-field]')].map(el=>[el.dataset.field,el.value.trim()]));
  if(!values.name)throw Error('请填写乘客姓名');
  if(values.docNo&&editing.people.some(p=>p.id!==id&&p.docType===values.docType&&p.docNo.toUpperCase()===values.docNo.toUpperCase()))throw Error('该证件乘客已在本单名单中');
  if(id){const p=editing.people.find(p=>p.id===id);if(!p||M.protectedPerson(editing,id))throw Error('当前乘客资料不可直接修改');Object.assign(p,values);}
  else {if(editing.charterVersion&&editing.bookedSeats!==''&&editing.people.length>=Number(editing.bookedSeats))throw Error('名单人数已达到订购席位，请先核对本单订购数量');editing.people.push({id:'P'+Date.now(),...values,origin:editing.legs[0]?.from||'',cabin:'经济舱',meal:'普通餐'});}
  dirty=true;if(!workMode)close(true);edit();if(again&&!(workMode==='roster'&&editing.people.length>=(editing.bookedSeats||editing.requestedCount||Infinity))){entryPersonEditor();toast('已添加 '+values.name+'，可继续录入');}else toast(id?'乘客资料已保存':'已添加 '+values.name);
}
function removeEntryPerson(id){
  if(!canManageEntryPeople(editing)||M.protectedPerson(editing,id))throw Error('当前乘客不能从本单移除');
  const p=editing.people.find(p=>p.id===id);if(!p)return;
  confirm('确认从本单移除乘客“'+p.name+'”？',()=>{editing.people=editing.people.filter(p=>p.id!==id);editing.legs.forEach(l=>{if(l.people.length){l.people=l.people.filter(pid=>pid!==id);if(!l.people.length)l.peopleMode='selected';}});editing.tickets=editing.tickets.filter(t=>t.personId!==id);dirty=true;edit();toast('已移除 '+p.name);});
}
function fareEditor(o){
 if(workMode!=='price'||o.charterVersion)return '';
 const lines=o.fareLines;
 const toggle='<div class="aow-trip" role="group" aria-label="报价方式">'+['整单报价','分行报价'].map((label,i)=>
   '<button type="button" data-ao="fare-mode" data-id="'+i+'" aria-pressed="'+(!!lines===!!i)+'">'+label+'</button>').join('')+'</div>';
 if(!lines)return section('报价方式',toggle);
 const fields=lines.map((r,i)=>{
  const prefix='fareLines.'+i+'.';
  return '<div class="ao-fare-row"><div class="ao-toolbar"><b>报价 '+(i+1)+'</b><span class="ao-fare-name" data-fare-names="'+i+'">'+esc(D.fareNames(o,lines,i))+'</span>'+
   (lines.length>1?linkbutton('删除','fare-remove',i):'')+'</div><div class="ao-grid ao-grid-3">'+
   field('旅客类型',prefix+'type',r.type,'text',['成人','儿童','婴儿'])+
   field('人数',prefix+'count',r.count,'number',null,'min="1" step="1"')+
   D.fareKeys.map((k,j)=>field(['票面价','税费','其他采购费用','代理费','采购分担成本','对外报价','服务费'][j]+' / 人',prefix+k,r[k],'number',null,'min="0" step="0.01"')).join('')+
   '</div><div class="ao-fare-sub" data-fare-sum="'+i+'"></div></div>';
 }).join('');
 return section('分行报价 · '+o.currency,toggle+fields+'<div class="ao-toolbar">'+button('新增报价','fare-add')+'<strong data-fare-count></strong></div>');
}
function updateFare(o){
 const rows=o.fareLines;
 if(!rows||workMode!=='price')return;
 const total=D.fareTotal(rows);
 for(const k of D.fareKeys){
   o[k]=total[k];
   const el=root.querySelector('#ao-edit-form [data-field="'+k+'"]');
   if(el){el.value=total[k];el.readOnly=true;}
 }
 rows.forEach((r,i)=>{
   const a=D.fareTotal([r]);
   root.querySelector('[data-fare-sum="'+i+'"]').textContent='应收 '+amount(a.income,o.currency)+'　成本 '+amount(a.cost,o.currency)+'　毛利 '+amount(a.margin,o.currency);
   root.querySelector('[data-fare-names="'+i+'"]').textContent=D.fareNames(o,rows,i);
 });
 const n=root.querySelector('[data-fare-count]');
 n.textContent='已报价 '+total.count+' / '+demandCount(o)+' 人　应收合计 '+amount(total.income,o.currency);
 n.classList.toggle('ao-count-mismatch',total.count!==demandCount(o));
}
function changeFare(action,id){
 const o=editing,lines=o.fareLines;
 if(action==='fare-mode'){
  if((id==='1')===!!lines)return;
  if(!lines)o.fareLines=D.splitFare(o,demandCount(o)||1);
  else return confirm('合并为整单报价将保留合计金额，清除各行人数和单价，确认合并？',()=>{
    delete o.fareLines;dirty=true;edit();
  });
 }else if(action==='fare-add'){
   const donor=lines.findLast(r=>+r.count>1);
   if(donor&&D.fareTotal(lines).count>=demandCount(o))donor.count--;
   const at=donor?lines.indexOf(donor)+1:lines.length;
   lines.splice(at,0,{...(donor||lines.at(-1)),count:1});
 }else if(lines.length>1)lines.splice(+id,1);
 dirty=true;edit();
}
function orderEntry(o){
  if(o.charterVersion&&!(workMode==='flight'||workMode==='base'&&isStandard(o)))return CV.entry(o,editTab);
  const bsp=o.type==='BSP散票',team=o.type==='团队票',charter=o.type==='包机票',internal=o.customerType==='内部';
  const grid=(html,three=false)=>'<div class="ao-grid'+(three?' ao-grid-3':'')+'">'+html+'</div>';
  const moneyField=(label,key)=>field(label,key,o[key],'number',null,'min="0" step="0.01"');
  if(editTab==='客户及来源'&&bsp&&o.retailSource)return V.internal(o);
  if(editTab==='客户及来源'&&team&&o.teamSourceMode)return teamSourceForm(o);
  if(editTab==='客户及来源')return section(team?'团队及客户':charter?'分销客户':'客户信息',grid(
    field('客户类型','customerType',o.customerType,'text',bsp?['散客','企业','同行','内部']:['内部','同行','企业','散客'])+
    (buyers?buyers.customerField(o):entrySelect(charter?'分销 / 结算客户 *':'结算客户 *','customer',o.customer,entryCustomerOptions(o),'请选择结算客户'))+
    entrySelect('经办人 *','operator',o.operator,['孙丽','王芳','陈红'])+
    (team||internal?entrySelect(internal?'产品部门 *':'负责部门','department',o.department,['欧洲部','日本产品部','海岛产品部','东南亚产品部'])+entrySelect(internal&&team?'关联团号 *':'关联团号（选填）','group',o.group,['EU20260715001','JP20261120001','MD20261212001'],'不关联团期')+entrySelect(internal?'来源销售订单 *':'来源销售订单（选填）','sourceOrder',o.sourceOrder,[['KS20260704001','KS20260704001 · 欧洲经典团'],['KS20261101001','KS20261101001 · 日本关西团'],['KS20261201001','KS20261201001 · 马累包机团']],'无来源销售订单'):'')));
  if(editTab==='行程与机位'){
    const suppliers=[...new Set(window.AirFunds.load().sources.filter(s=>s.company===o.company&&s.approved&&s.type!=='包机协议'&&s.type!=='BSP').map(s=>s.supplier))].map(name=>({name,service:'航空客票'}));
    const projects=window.AirCharter?.load().projects.filter(p=>p.state==='执行中'&&p.flights.some(f=>f.state==='可分销'&&f.returnDate>=new Date().toLocaleDateString('sv-SE')))||[];
    const project=projects.find(p=>p.name===o.charterProject);
    const seats=M.seats.filter(s=>(s.id===o.seat||s.date>=M.businessDay())&&s.type===o.type&&(!charter||!project||s.project===project.id));
    const seatSection=!charter?'':section(charter?'包机项目与航期':'团队航期与机位',grid(
      (charter?entrySelect('包机项目 *','charterProject',o.charterProject||'',projects.map(p=>[p.name,p.name+' · '+p.id]))+entrySelect('包机协议 *','agreement',o.agreement||'',project?[[project.agreement,project.agreement]]:(window.AirInventory?.agreements||[]).filter(a=>a.types.includes('包机位')).map(a=>[a.id,a.name+' · '+a.id])):'')+
      entrySelect(charter?'选择包机航期':'使用机位','seat',o.seat,seats.map(s=>[s.id,s.name+' · 可用'+s.remaining+'位']),'待确认航期')+
      (!o.seat?field(charter?'待确认包机需求':'待确认团队机位需求','seatRequest',o.seatRequest,'text',null,'placeholder="填写航线、日期及所需人数"'):'')
    )+(o.seat?'<p class="ao-muted">已选航期带入航班和供票供应商；本单人数 '+o.people.length+' 人。</p>':''));
    if(team||workMode==='flight'&&M.seatSource(o)==='包机机位')return seatSection+teamFlightEntry(o,suppliers);
    return seatSection+section('航段与订座' ,grid(
      entrySelect('航司 *','carrier',o.carrier,M.templates)+
      entrySelect(o.onDemand?'意向供应商':'供票供应商 *','supplier',o.supplier,suppliers.filter(s=>!charter||/航空客票/.test(s.service)&&(!project||s.name===project.airline)).map(s=>[s.name,s.name]),'请选择供票供应商')+
      field('PNR订座编号','bookingPnr',o.bookingPnr||'','text',null,'placeholder="未订座可暂不填写"')+
      (o.onDemand?'':field('航司订单号','bookingAirlineNo',o.bookingAirlineNo||'','text',null,'placeholder="按航司订座回执填写"')))+
      '<div class="ao-booking-source">'+(charter?facts([['采购来源','包机协议 · 航司直付']]):field(o.onDemand?'预计出票方式':'采购来源','source',o.source,'text',bsp?['BSP','航司平台','第三方票代']:['航司平台','第三方票代','BSP']))+'</div>'+
      o.legs.map((l,i)=>'<div class="ao-flight-card"><div class="ao-flight-heading"><strong>航段 '+(i+1)+'</strong>'+linkbutton('删除','remove-leg',l.id)+'</div><div class="ao-flight-fields">'+
        field('航班 *','legs.'+i+'.flight',l.flight,'text',null,'placeholder="如 CA1333"')+
        entrySelect('出发机场 *','legs.'+i+'.from',l.from,airportOptions())+
        entrySelect('到达机场 *','legs.'+i+'.to',l.to,airportOptions())+
        field('出发日期 *','legs.'+i+'.date',l.date,'date')+
        field('起飞时间','legs.'+i+'.time',l.time||'','time')+
        field('舱位','legs.'+i+'.cabin',l.cabin,'text',['经济舱','商务舱','头等舱'])+field('订座舱位代码','legs.'+i+'.bookingCode',l.bookingCode||l.bookingClass||'','text',null,'placeholder="如 Y / K / J"')+'</div></div>').join('')+
      '<div class="ao-flight-footer">'+button('添加航段','add-leg')+'<span class="ao-muted">行程范围：'+(o.legs.length&&o.legs.every(l=>l.from&&l.to)?M.geo(o.legs):'待选择机场')+'</span></div>');
  }
  if(editTab==='乘客')return entryPassengerTable(o);
  const accounts=entryAccounts(o);
  return section('采购结算',grid(field('结算币种','currency',o.currency,'text',['CNY','USD','EUR'])+
    entrySelect(o.onDemand?'预计结算账户':charter?'航司直付账户 *':'采购结算账户 *','account',o.account,accounts,accounts.length?'请选择结算账户':(o.supplier?'暂无匹配账户':'待选择供票供应商')),true)+
    (!o.onDemand&&!accounts.length?'<p class="ao-muted">'+(!o.supplier?'请先在行程中选择供票供应商。':'当前采购来源、供应商及币种暂无可用结算账户，请核对财务账户配置。')+'</p>':''))+
    section('客户收款约定',grid((o.retailSource?field('客户结算条件','terms','内部结算','text',null,'readonly'):buyers?buyers.termsField(o):field('客户结算条件','terms',o.terms,'text',['现结','预付','账期']))+
    (o.customerType==='内部'?field('内部供票方式','internalTerms',o.internalTerms,'text',o.retailSource?null:['按团供票结算','月度内部结算'],o.retailSource?'readonly':''):''),true))+
    fareEditor(o)+section(charter?'本单采购分摊（整单金额）':'票价与采购成本（整单金额）',grid(moneyField('票面价 *','fare')+moneyField('税费 *','tax')+moneyField('其他采购费用','other')+
      (bsp?field('政策扣点（%）','deduction',o.deduction,'number',null,'min="0" max="100" step="0.01"')+field('扣点基数','deductionBase',o.deductionBase,'text',['票价','票价及税费']):'')+moneyField(charter?'本单分摊采购成本 *':'采购分担成本 *','cost')+
      (bsp?field('采购成本依据','costBasis',o.costBasis||'','text',null,'placeholder="白屏询价、票代报价单号等"'):''),true))+
    section(charter?'本单分销报价（整单金额）':'对客报价（整单金额）',grid(moneyField(charter?'本单分销销售价 *':'对外报价 *','sale')+moneyField('服务费','service')+field('报价有效期','quoteUntil',o.quoteUntil,'date')+((bsp||team&&workMode)?field('最晚出票时间','issueBy',o.issueBy,'datetime-local'):'')+field('报价依据 *','priceBasis',o.priceBasis,'text',null,'placeholder="报价单号、客户确认件等"'),true)+
      '<p id="ar-before">'+esc(V.estimate(o))+'</p>'+'<div class="ao-calculation" id="ao-margin">预计毛利 '+amount(M.totals(o).margin,o.currency)+'</div>')+
    (!bsp||o.installments.length?section(charter?'客户分销收款安排':'客户分次收款',
      '<div class="ao-toolbar"><span id="ao-payment-plan-summary">本单应收 '+amount(M.totals(o).sale,o.currency)+' · 已安排 '+amount(o.installments.reduce((v,x)=>v+Number(x.amount||0),0),o.currency)+'</span>'+button('添加收款期次','add-installment')+'</div>'+
      (o.installments.length?o.installments.map((x,i)=>'<div class="ao-installment-row">'+grid(field('第'+(i+1)+'次收款日期','installments.'+i+'.date',x.date,'date')+field('收款金额','installments.'+i+'.amount',x.amount,'number',null,'min="0" step="0.01"')+'<div class="ao-installment-action">'+linkbutton('删除','remove-installment',i)+'</div>',true)+'</div>').join(''):'<div class="ao-empty">未安排分次收款，可添加日期及金额。</div>')):'')+
    (o.id&&M.orderStage(o)!=='待办理'?section('本次修改依据',field('修改原因 / 依据 *','editReason',o.editReason||'')):'');
}
function entryOverview(o){if(o.charterVersion)return CV.overview(o);const charter=o.type==='包机票';return section('客户信息',facts([...(o.teamSourceMode?[['建单来源',o.teamSourceMode]]:[]),['结算客户',o.customer],['客户类型',o.customerType],['供票公司',o.company],['经办人',o.operator],...((o.customerType==='内部'||o.type==='团队票'&&!o.teamSourceMode)?[['产品部门',o.department||'—'],['来源销售订单',sourceNames(o)||'—'],[o.externalGroup?'外部委托团号':'关联团号',o.group||o.externalGroup||'—']]:[])]))+
  section('航段与订座',facts([...(charter?[['包机项目',o.charterProject||'—'],['包机协议',o.agreement||'—']]:[]),...(o.type!=='BSP散票'?[['机位航期',M.seats.find(s=>s.id===o.seat)?.name||o.seatRequest||'待确认']]:[]),['航司',o.carrier],['供票供应商',o.supplier],['采购来源',o.source],[o.type==='团队票'?'主要行程订座编号':'PNR订座编号',o.bookingPnr||[...new Set(o.tickets.map(t=>t.pnr).filter(Boolean))].join('、')||'未填写'],[o.type==='团队票'?'主要行程航司订单号':'航司订单号',o.bookingAirlineNo||[...new Set(o.tickets.map(t=>t.airlineNo).filter(Boolean))].join('、')||'未填写'],['供应确认',o.supplierConfirmed?'已确认':'未确认']])+'<div class="ao-leg-list">'+o.legs.map((l,i)=>'<div><strong>航段 '+(i+1)+' · '+esc(l.flight||'待填航班')+'</strong>'+line((l.date||'待填日期')+' '+(l.time||(M.seatForLeg(o,l)?'采购资料未提供时间':'时间待填')),true)+line((M.airports[l.from]?.[0]||'')+' '+l.from+' → '+(M.airports[l.to]?.[0]||'')+' '+l.to,true)+line(l.cabin,true)+(o.type==='团队票'?line((M.seatForLeg(o,l)?'机位带入 · '+o.seat:l.additional?'额外航段 · '+(l.carrier||'航司待填')+' / '+(l.supplier||'供票供应商待填')+' / '+M.displayName(l.source):'待采购航段')+' · '+o.people.filter(p=>M.legHasPerson(l,p.id)).length+'人',true):'')+'</div>').join('')+'</div>')+
  section('票价与结算',facts([['币种',o.currency],[charter?'航司直付账户':'采购结算账户',o.account||'待选择'],['客户结算条件',o.terms],...(o.customerType==='内部'?[['内部供票方式',o.internalTerms]]:[]),['票面价',amount(o.fare===''?null:o.fare,o.currency)],['税费',amount(o.tax===''?null:o.tax,o.currency)],['其他采购费用',amount(o.other,o.currency)],...(o.type==='BSP散票'?[['政策扣点',o.deduction+'%（'+o.deductionBase+'）']]:[]),[charter?'本单分摊采购成本':'预估采购成本',amount(o.cost===''?null:o.cost,o.currency)],[charter?'本单分销销售价':'销售价',amount(o.sale===''?null:o.sale,o.currency)],['服务费',amount(o.service,o.currency)],['预计毛利',amount(M.totals(o).margin,o.currency)],['价格依据',o.priceBasis||'待填写'],['报价有效期',o.quoteUntil||'—']]));}

const teamReviewKey='air-new-team-review';
let viewingTeamOrder=false;
window.addEventListener('caesar-air-save-view',e=>{
  if(page==='air-orders'){
    const q=e.detail.searchParams;
    for(const [k,v] of Object.entries({order:filters.q,orderState:status==='全部'?'':status,orderType:filters.type,orderGap:filters.gap,endResult:endFilter}))v?q.set(k,v):q.delete(k);
  }
  if(viewingTeamOrder)e.detail.searchParams.set('resumeTeam','1');
  else e.detail.searchParams.delete('resumeTeam');
});
// 先登记购票需求，航班、名单、报价共用原订单的编辑和成交确认逻辑。
let workMode='';
const workSections={base:'客户及来源',flight:'行程与机位',roster:'乘客',price:'价格与结算'};
const workTitles={base:'编辑需求',flight:'航班安排',roster:'乘客名单',price:'订单报价'};
const isStandard=o=>['BSP散票','团队票'].includes(o.type);
const inherited=o=>!!(o.teamIntake||o.retailSource||teamInternal(o)||M.hasSource(o)&&!o.manualEntry);
const demandCount=o=>Number(o.bookedSeats)||(inherited(o)?o.people.length:Number(o.requestedCount)||o.people.length);
const countText=o=>o.charterVersion?CV.countText(o):'需求 '+demandCount(o)+' 人 · 名单 '+o.people.length+'/'+demandCount(o)+' · 已出票 '+ticketResult(o).issued+' 人';
const routeText=legs=>legs.map(l=>(l.from||'待定')+' → '+(l.to||'待定')+' '+(l.date||'')).join(' / ');
const requestRoute=l=>({from:l.from,to:l.to,date:l.date});
function demandInfo(o){
  if(!isStandard(o)||!o.requestLegs)return '';
  const rows=[...(o.airGroup?[['航服团号',o.airGroup],['产品名称',o.productName],['出团 / 回团',[o.departOn,o.returnOn].join(' / ')],['销售来源',o.customerType==='内部'?'集团内':'集团外 · '+o.clientCategory]]:[]),...(o.contactEmail?[['电子邮箱',o.contactEmail]]:[]),['行程及日期',routeText(o.requestLegs||o.legs)],['人数与名单',countText(o)]];
  rows.push(['客户目标价',o.targetFare?amount(o.targetFare,o.currency):'—'],['舱位要求',o.seatClass||'—'],['历史订单',o.copyFrom||'—']);
  if(o.counts)rows.push(['旅客构成','成人 '+o.counts.adult+' · 儿童 '+o.counts.child+' · 婴儿 '+o.counts.infant]);
  if(o.timePreference)rows.push(['时段偏好',o.timePreference]);
  if(o.demandNote)rows.push(['需求备注',o.demandNote]);
  if(o.rosterLater)rows.push(['名单约定','按约定人数确认订单，出票前补齐乘机资料']);
  return section('购票需求',facts(rows));
}
function prepareDemand(o,mode,kind){
 const future=days=>new Date(Date.parse(M.businessDay())+days*86400000).toISOString().slice(0,10);
 if(kind==='bsp'&&!o.customer){
   buyers?.select(o,'李梅');
   o.requestLegs=[{from:'PEK',to:'SHA',date:future(30)}];
 }
 if(kind==='team'&&!o.group){
   const g=M.teamSource.availableGroups().find(g=>M.teamSource.sales.some(s=>s.group===g.id));
   if(g)M.teamSource.selectGroup(o,g.id,undefined,data.orders);
 }
 if(mode==='flight'){
   o.carrier||='中国国际航空';o.supplier||='中国国际航空';
   o.legs.forEach((l,i)=>{l.flight||='CA'+(1501+i);l.cabin=o.seatClass||l.cabin;});
 }
 if(mode==='roster'&&!inherited(o)&&!o.people.length&&o.requestedCount){
   for(let i=0;i<o.requestedCount;i++){
    const p=M.person('P'+(i+1),i===0&&o.customerType==='散客'?o.customer:['李梅','王强','张建国'][i]||'同行旅客'+(i+1));
    p.english=p.name==='李梅'?'LI/MEI':p.name==='王强'?'WANG/QIANG':'ZHANG/JIANGUO';
    p.cabin=o.seatClass||p.cabin;o.people.push(p);
   }
 }
 if(mode==='price'){
   const n=demandCount(o)||1;
   o.account||=entryAccounts(o)[0]||'';
   const quote={fare:n*1200,tax:n*180,cost:n*1380,sale:Number(o.targetFare)||n*1500};
   for(const k in quote)if(o[k]===''||o[k]==null)o[k]=quote[k];
   o.priceBasis||='客户报价确认件（演示）';o.costBasis||='供应方询价（演示）';o.quoteUntil||=future(2);
 }
}
function startWork(mode,id,kind){
  const o=kind?newOrderDraft(orderKinds[kind]):M.copy(find(id));
  if(!kind&&mode!=='roster'&&D.locked(o))throw Error('已提结算，调整请办理二次结算');
  if(mode==='roster'&&(!canManageEntryPeople(o)||!isStandard(o)&&!o.charterVersion||o.roster.pending))return workspace(o.id);
  if((!isStandard(o)&&!['flight','roster','price'].includes(mode))||(M.orderStage(o)!=='待办理'&&!(mode==='roster'&&['待出票','出票中'].includes(o.state))))throw Error('当前状态不能修改这项资料');

  if(o.onDemand)prepareDemand(o,mode,kind);
  workMode=mode;editing=o;dirty=false;editTab=workSections[mode];
  if(kind&&!o.retailSource){o.issueBy='';o.quoteUntil='';o.account='';}
  if(mode==='base'&&!inherited(o))initRequest(o);
  edit();
}
function initRequest(o){
  const ls=o.legs.filter(l=>!l.additional);
  o.requestLegs??=ls.length?ls.map(requestRoute):[requestRoute(M.leg('','','','',''))];
  const [a,b]=o.requestLegs;
  o.tripKind??=o.requestLegs.length===1?'单程':o.requestLegs.length===2&&a.from===b.to&&a.to===b.from?'往返':'多程';
  o.counts??={adult:demandCount(o)||1,child:0,infant:0};
}
function setTrip(o,kind){
  const ls=o.requestLegs,first=ls[0];
  if(kind==='单程')ls.splice(1);
  if(kind==='往返')ls.splice(1,ls.length,{from:first.to,to:first.from,date:ls[1]?.date||''});
  if(kind==='多程'&&ls.length===1)ls.push({from:first.to,to:'',date:''});
  o.tripKind=kind;dirty=true;edit();
}
function routeFields(o){
  const readOnly=inherited(o),ls=o.requestLegs;
  if(readOnly){
    if(!o.people.length)return '';
    return section('本次购票需求',facts([['行程及日期',routeText(o.legs)],['需求人数',o.people.length+' 人'],['舱位要求',o.seatClass||'经济舱']]));
  }
  const input=(label,key,value)=>field(label+' *',key,value,'text',null,'list="ao-request-airports" placeholder="城市或机场" autocomplete="off"');
  const choices='<datalist id="ao-request-airports">'+airportOptions().map(([code,name])=>'<option value="'+esc(code)+'">'+esc(name)+'</option>').join('')+'</datalist>';
  const trip='<div class="aow-trip" role="group" aria-label="行程类型">'+['单程','往返','多程'].map(k=>'<button type="button" data-ao="work-trip" data-id="'+k+'" aria-pressed="'+(o.tripKind===k)+'">'+k+'</button>').join('')+'</div>';
  const legs=ls.map((l,i)=>{
    if(i&&o.tripKind==='往返')return '';
    const prefix='requestLegs.'+i+'.';
    return '<div class="aow-route">'+input('出发地',prefix+'from',l.from)+input('目的地',prefix+'to',l.to)+field('出发日期 *',prefix+'date',l.date,'date')+
     (o.tripKind==='往返'?field('返回日期 *','requestLegs.1.date',ls[1].date,'date'):'')+
     (o.tripKind==='多程'&&ls.length>2?linkbutton('移除','work-remove',i):'')+'</div>';
  }).join('');
  const counts=[['成人','adult'],['儿童','child'],['婴儿','infant']].map(([name,k])=>field(name,'counts.'+k,o.counts[k],'number',null,'min="0" step="1"')).join('');
  return section('行程需求',trip+choices+legs+(o.tripKind==='多程'?linkbutton('＋ 添加行程','work-add'):'')+
    '<div class="aow-counts">'+counts+'<strong id="aow-count">共 '+countRequest(o)+' 人</strong></div>');
}
const countRequest=o=>Object.values(o.counts).reduce((sum,n)=>sum+Number(n),0);
function requestFields(o){
  if(!inherited(o))initRequest(o);
  const grid=fields=>'<div class="ao-grid">'+fields+'</div>';
  const customer=orderEntry(o);
  const group=o.teamSourceMode==='外部委托'&&!o.teamIntake?field('外部团号','externalGroup',o.externalGroup||'','text',null,'placeholder="客户提供的团号"'):'';
  const details=group?section('集团外团组',grid(
    field('客户业务','clientCategory',o.clientCategory||(o.clientTerms?.terms==='月结'?'月结':'商散'),'text',['商散','月结','展团'])+
    field('产品名称','productName',o.productName||'','text',null,'placeholder="默认按行程命名"')+group+
    field('出团日期','departOn',o.departOn||o.requestLegs[0]?.date||'','date')+field('回团日期','returnOn',o.returnOn||o.requestLegs.at(-1)?.date||'','date')
  )):'';
  const contact=o.customerType==='内部'||o.teamIntake?'':grid((o.personal?field('委托人姓名','personalName',o.personalName):field('联系人','contact',o.contact||''))+field('联系电话','contactPhone',o.contactPhone||'','tel')+field('电子邮箱','contactEmail',o.contactEmail||'','email'));
  return customer+contact+details+routeFields(o)+section('其他要求（选填）',grid(field('出发时段','timePreference',o.timePreference||'','text',null,'placeholder="如 上午出发"')+
    field('需求备注','demandNote',o.demandNote||'','text',null,'placeholder="如 直飞、行李或特殊服务要求"')));
}
function applyRequest(o){
  if(!o.customer?.trim()||o.customer==='待补结算客户')throw Error(inherited(o)?'请选择本次购票的来源订单或团期':'请选择结算客户或本次个人委托');
  if(inherited(o)){
    if(!o.people.length)throw Error('没有可带入的乘客，请核对所选来源和已建订单');
    delete o.requestedCount;o.requestLegs=o.legs.map(requestRoute);
    delete o.counts;delete o.tripKind;delete o.rosterLater;
    return;
  }
  const n=countRequest(o);
  if(!n||Object.values(o.counts).some(v=>!Number.isInteger(+v)||+v<0))throw Error('请填写本次购票人数，至少 1 人');
  if(n<o.people.length)throw Error('需求人数少于已录名单，请先核对乘客名单');
  o.requestedCount=n;
  const ls=o.requestLegs;
  if(o.tripKind==='往返'){ls[1].from=ls[0].to;ls[1].to=ls[0].from;}
  ls.forEach((l,i)=>{
    l.from=l.from.trim();l.to=l.to.trim();
    if(!l.from||!l.to||!l.date||l.from.toUpperCase()===l.to.toUpperCase())throw Error('请补齐第 '+(i+1)+' 段的出发地、不同的目的地和出发日期');
    if(i&&l.date<ls[i-1].date)throw Error('请核对行程日期，后续航段不能早于前一段');
  });
  // 已经安排的航班不随需求修改而被抹掉。
  const old=o.legs.filter(l=>!l.additional);
  if(!o.seat&&!old.some(l=>l.flight||l.time||l.bookingCode)&&!o.bookingPnr&&!o.bookingAirlineNo){
    const airport=v=>Object.keys(M.airports).find(k=>k===v.toUpperCase()||M.airports[k][0]===v)||v;
    o.legs=ls.map((r,i)=>({...old[i]||M.leg('L'+(i+1),'','','',''),from:airport(r.from),to:airport(r.to),date:r.date})).concat(o.legs.filter(l=>l.additional));
    if(o.type==='团队票')o.seatRequest=routeText(ls)+' · '+n+' 人';
  }
}
function renderWork(){
  const o=editing,mode=workMode;
  if(mode==='price'&&o.fareLines){
    const totals=D.fareTotal(o.fareLines);
    for(const k of D.fareKeys)o[k]=totals[k];
  }
  const title=o.id?workTitles[mode]:o.type==='团队票'?'新增团期订单':'新增散客订单';
  const headline=o.id?'<div class="aow-summary"><strong>'+esc(o.customer||'客户待补')+'</strong><span>'+esc(o.id)+'</span>'+(mode==='roster'?'':'<span>'+esc(countText(o))+'</span>')+'</div>':'';
  let body=mode==='base'?requestFields(o):orderEntry(o);
  if(mode==='base')body+=section('票价需求','<div class="ao-grid">'+field('结算币种','currency',o.currency,'text',['CNY','USD','EUR'])+field('客户目标价','targetFare',o.targetFare||'','number')+field('舱位要求','seatClass',o.seatClass||'经济舱','text',['经济舱','高端经济舱','商务舱','头等舱'])+'</div>');
  if(mode==='roster')body=rosterInfo(o)+body;
  if(mode==='flight')body+=section('订座时限',field('最晚出票时间','issueBy',o.issueBy||'','datetime-local'));
  if(mode==='flight'&&o.requestLegs)body=section('购票需求',line(routeText(o.requestLegs))+
    line([o.timePreference,o.demandNote].filter(Boolean).join(' · '),true))+body;
  if(mode==='price'){
    body=section('本次供票',facts([['航班与行程',o.legs.map(l=>[l.flight,routeText([l])].filter(Boolean).join(' · ')).join(' / ')||'待安排'],['供票供应商',o.supplier||'待安排'],['承运航司',o.carrier||'待安排']]))+body;
    if(!o.charterVersion&&o.teamSourceMode==='外部委托'&&!o.teamIntake&&o.requestedCount){
      body=section('团队名单约定','<label class="aow-later"><input type="checkbox" data-aow-later '+(o.rosterLater?'checked':'')+'> 客户和供应方已同意按 '+demandCount(o)+' 人确认订单，出票前补交名单</label>')+body;
    }
    body+=V.confirmation(o)+(buyers?.settlement(o)||'');
  }
  const footer=button(o.id?({base:'保存需求',flight:'保存航班',roster:'保存名单',price:'保存报价'})[mode]:'创建订单','work-save','',mode!=='price')+
    (mode==='price'?button('确认订单','confirm-order','',true):'');
  const previous=root.querySelector('.ao-work-drawer .modal-body');
  const top=previous?.scrollTop||0;
  open(title,'<div id="ao-edit-form" class="ao-track" data-order-type="'+esc(o.type)+'" data-work="'+mode+'">'+headline+'<div class="ao-form-card">'+body+'</div></div>',footer);
  const drawer=root.querySelector('#ao-layer .drawer-modal');
  drawer.classList.add('ao-work-drawer');
  drawer.querySelector('.modal-body').scrollTop=top;
  layerDirty=dirty;
  if(mode==='price')updateFare(o);
  if(mode==='price')drawer.querySelectorAll('.ao-related').forEach(n=>n.remove());
  if(mode==='roster'&&o.state!=='草稿'&&o.state!=='待确认'){
    if(o.people.length>=(o.bookedSeats||demandCount(o)))drawer.querySelectorAll('[data-ao="entry-person-new"],[data-ao="roster-open"],[data-ao="charter-import"]').forEach(b=>b.hidden=true);
    drawer.querySelectorAll('[data-ao="entry-person-remove"]').forEach(x=>x.hidden=true);
    drawer.querySelectorAll('[data-leg-person]').forEach(x=>x.disabled=true);
  }
}
function endWork(){
  workMode='';editing=null;dirty=false;layerDirty=false;
}
function finishWork(o,confirmed){
  const created=!editing.id,price=workMode==='price';
  endWork();
  if(created)status='全部';
  else if(status!=='全部')status=ticketResult(o).group;
  if(created)endFilter='';
  if(created)filters={q:'',type:'',gap:''};
  render();
  toast(created?(o.airGroup?'已创建 '+o.id+' · 航服团号 '+o.airGroup:'订单已创建，可在本行补充航班、名单和报价'):confirmed?'订单已确认，当前状态为'+ticketResult(o).state:price?'报价已保存，订单仍在待办理':'已保存');
}

function edit(){
  if(!editing){
    if(!params.get('id')&&(!orderKinds[params.get('type')]||params.get('type')==='charter'&&!charterBack)){chooseOrderKind();return;}
    try{
      const teamKey=params.get('teamDraft');
      editing=params.get('id')?M.copy(find(params.get('id'))):teamKey?JSON.parse(sessionStorage.getItem('air-team-draft-'+teamKey)):newOrderDraft(orderKinds[params.get('type')]);
      if(!editing)throw Error('本次名单已提交或已失效，请返回本团核对');
      if(!editing.id&&editing.type==='团队票'&&sessionStorage.getItem(teamReviewKey)){
        const saved=params.get('resumeTeam')==='1'?JSON.parse(sessionStorage.getItem(teamReviewKey)):null;
        sessionStorage.removeItem(teamReviewKey);
        if(saved?.type==='团队票'&&!saved.id&&saved.company===editing.company){editing=saved;dirty=true;}
      }
      if(editing.type==='团队票'&&params.get('step')==='people')editTab='乘客';
      if(editing.type==='包机票')C.upgrade(editing);if(R.retail(editing)&&!editing.issueBy){R.prepare(editing);if(editing.ticketEntryKind){buyers?.matchImported(editing);editing.editReason||='核对订座资料 '+editing.bookingPnr;}}if(rosterOnly){if(!editing.charterVersion||!C.manual(editing))throw Error('本单请从来源团队维护名单');editTab='乘客';}if(!M.canEdit(editing,role)||!(rosterOnly?['草稿','待确认','待出票','出票中']:['草稿','待确认']).includes(editing.state))throw Error('当前订单阶段不能编辑');}
    catch(e){shell(head('编辑机票订单','',true)+'<div class="ao-empty">'+esc(e.message)+'</div>');return;}
  }
  if(workMode){renderWork();protectFields(editing);return;}
  document.title=(rosterOnly?'补充包机名单':(editing.id?'编辑':'新增')+M.orderType(editing))+' - 凯撒旅游';
  const o=editing,kind=kindFor(o);
  const extra=buyers?(editTab==='客户及来源'?(o.retailSource?'':buyers.context(o)):editTab==='价格与结算'?buyers.settlement(o):''):'';
  const pending=o.rosterBatches?.reduce((n,b)=>n+b.pending.length,0)||0;
  const reminder=editTab==='价格与结算'&&pending?'<p class="ao-warning">本次供票 '+o.people.length+' 人，另有 '+pending+' 行未导入。可在团队名单中修正。</p>':'';
  const body='<div class="ao-form-card">'+reminder+orderEntry(o)+(editTab==='价格与结算'?V.confirmation(o):'')+extra+'</div>';
  const steps=['客户及来源','行程与机位','乘客','价格与结算'],step=steps.indexOf(editTab);
  const footer='<div class="ao-entry-steps"><span>'+ (step>0?button('上一步','edit-tab',steps[step-1]):'')+'</span><span class="ao-muted">'+(step+1)+' / 4</span><span>'+(step<3?button('下一步：'+kind.tabs[step+1],'edit-tab',steps[step+1],true):'<span class="ao-muted">核对双方确认依据后即可确认订单</span>')+'</span></div>';
  root.classList.toggle('ar-price-step',!rosterOnly&&step===3);
  const actions=step===3?button('保存报价','save-draft')+button('确认订单','confirm-order','',true):button('保存草稿','save-draft','',true);
  shell(head(rosterOnly?'补充包机名单':(o.id?'编辑':'新增')+M.orderType(o),rosterOnly?button('保存名单','save-draft','',true):actions,true)+(rosterOnly?'<div class="ao-charter-context">'+esc(o.id+' · '+o.customer+' · '+o.charterProject)+'</div>':'<div class="tab-bar">'+['客户及来源','行程与机位','乘客','价格与结算'].map((t,i)=>'<button class="tab-item '+(editTab===t?'active':'')+'" data-ao="edit-tab" data-id="'+t+'">'+kind.tabs[i]+'</button>').join('')+'</div>')+'<form id="ao-edit-form" class="ao-track" data-order-type="'+o.type+'" onsubmit="return false">'+body+(rosterOnly?'':footer)+'</form>');
  protectFields(o);
}
function protectFields(o){
  if(editTab==='行程与机位'&&(o.seat||o.type==='包机票'&&o.charterProject)){['supplier','carrier',...(o.type==='包机票'?['agreement']:[])].forEach(k=>{const el=root.querySelector('[data-field="'+k+'"]');if(el){el.disabled=true;el.title='由所选机位或包机项目带入';}});}
  if(editTab==='乘客'){root.querySelectorAll('[data-field^="people."]').forEach(x=>{const [,i,k]=x.dataset.field.split('.');if((M.protectedPerson(o,o.people[Number(i)].id)||teamInternal(o)&&Object.hasOwn(M.identityFields,k))&&k!=='meal'){x.disabled=true;x.title=teamInternal(o)?'从来源销售订单带入，请核对来源名单':'原票资料已保护；请从订单名单办理资料更正';}});}
}
function prepareEdit(confirming){
  const o=M.copy(editing);
  if(workMode==='base'){
    applyRequest(o);
    if(o.charterVersion&&o.requestedCount){
      const main=o.legs.filter(l=>l.charterMain);
      if(!M.matchesSeatRoute(o,{...main[0],returnDate:main[1]?.date}))throw Error('新行程与原包机航期不符，请先在航班安排中改回临时采购。');
      o.bookedSeats=o.requestedCount;
    }
  }
  if(workMode==='price'&&o.fareLines){
    if(o.fareLines.some(r=>!Number.isSafeInteger(+r.count)||+r.count<1||D.fareKeys.some(k=>+r[k]<0||!Number.isFinite(+r[k]))))throw Error('请核对报价人数和各项单价');
    if(confirming&&D.fareTotal(o.fareLines).count!==demandCount(o))throw Error('分行报价人数合计与订单需求不符，可先保存报价再核对人数');
  }
  if(workMode==='price'&&confirming&&isStandard(o)&&!o.charterVersion){
    const missing=[];
    if(!o.customer||o.customer==='待补结算客户')missing.push('编辑需求中选择结算客户');
    if(!o.legs.length||o.legs.some(l=>!l.flight||!l.from||!l.to||!l.date)||!o.supplier||!o.carrier)missing.push('航班安排中补齐航班和供应商');
    if((o.requestedCount||1)>o.people.length&&!M.lateRoster(o))missing.push('乘客名单中补齐 '+((o.requestedCount||1)-o.people.length)+' 位乘客');
    if(missing.length)throw Error('可先保存报价。确认订单前，请在'+missing.join('，在')+'。');
  }
  if(workMode==='roster'&&o.charterVersion&&o.people.length>Number(o.bookedSeats))throw Error('名单人数超过订购席位');
  if(workMode==='roster'&&o.requestedCount&&o.people.length>o.requestedCount)throw Error('名单超过需求人数，请核对本次名单或先修改购票需求');
  if(workMode&&o.id&&o.state!=='草稿'&&workMode!=='price')o.editReason=workTitles[workMode];
  if(o.type==='团队票'){
    const fresh=M.load();
    if(teamInternal(o)&&o.group&&!o.people.length&&!o.teamIntake)throw Error('本次未选旅客，已建单的行程请沿用原单');
    AirTeams.checkSeats(o,fresh.orders,AirInventory.load());
  }
  if(buyers&&!rosterOnly&&workMode!=='roster'){
    buyers.finish(o);
    if(confirming&&buyers.scopeError(o))throw Error('客户、供票公司或币种与客户约定不符，请核对所选机位和结算条件');
    if(confirming&&!o.onDemand&&o.clientTerms&&o.account&&!o.charterVersion&&!entryAccounts(o).includes(o.account))throw Error('结算账户与采购来源不符或尚未核准，请重新选择');
  }
  if(o.charterVersion&&workMode!=='roster')C.quote(o);
  if(confirming&&M.seatSource(o)==='包机机位'&&(!o.charterProject?.trim()||!o.agreement?.trim())){
    if(workMode)throw Error('请在本单「航班安排」核对包机机位和协议。');
    editTab='行程与机位';edit();throw Error('请选择包机项目及协议');
  }
  if(confirming&&o.type==='团队票'&&o.customerType==='内部'&&!o.group?.trim()){
    if(workMode)throw Error('请在「编辑需求」中核对内部团队关联团号。');
    editTab='客户及来源';edit();throw Error('请填写内部团队关联团号');
  }
  const before=data.orders.find(x=>x.id===o.id);
  if(M.sourceDemandOpen(before||o))throw Error('请先处理或退回来源供票需求，再修改原供票单');
  if(!o.id||M.orderStage(o)==='待办理')o.editReason=o.priceBasis?.trim()||(editTab==='价格与结算'?(confirming?'确认订单':'保存报价'):'保存'+M.orderType(o)+'委托');
  else if(R.retail(o)&&!o.editReason?.trim())o.editReason=o.priceBasis?.trim()||'更新散客委托';
  if(!o.editReason?.trim())throw Error('请填写修改原因或依据');
  M.protectIssued(before,o);
  if(!o.id)o.id='HF'+Date.now();
  if(R.retail(o)&&!o.businessNo)o.businessNo='WT-'+o.id.slice(2);
  if(workMode==='base'){
    if(o.teamSourceMode==='外部委托'&&!o.clientCategory&&o.clientTerms?.terms==='月结')o.clientCategory='月结';
    D.assignGroup(o);
    if(o.departOn&&o.returnOn&&o.returnOn<o.departOn)throw Error('回团日期不能早于出团日期');
    if(before&&window.AirFunds.load().receipts.some(r=>r.sourceOrderId===o.id)&&
       (o.airGroup!==before.airGroup||o.customer!==before.customer||o.customerId!==before.customerId||o.currency!==before.currency))
      throw Error('本单已有预收款，请保留原客户、币种和航服团号');
  }
  M.syncTickets(o);
  for(const t of o.tickets){
    if(t.state!=='未出票')continue;
    const leg=o.legs.find(l=>l.id===t.legId);
    if(!leg.additional){
      if(!before||before.bookingPnr!==o.bookingPnr)t.pnr=o.bookingPnr||'';
      if(!before||before.bookingAirlineNo!==o.bookingAirlineNo)t.airlineNo=o.bookingAirlineNo||'';
    }
    if(!before||before.legs.find(l=>l.id===t.legId)?.cabin!==leg.cabin)t.cabin=leg.cabin;
    const person=o.people.find(p=>p.id===t.personId);
    if(!before||before.people.find(p=>p.id===t.personId)?.meal!==person.meal)t.meal=person.meal||'普通餐';
  }
  if(!M.hasSource(o)||o.onDemand&&o.group&&!o.roster.pending){o.roster.claimed=o.roster.sourceVersion;o.roster.accepted=o.roster.sourceVersion;}
  M.log(o,confirming?'核对订单报价':workMode?(before?'保存'+workTitles[workMode]:'登记购票需求'):'保存订单草稿',role,{
    basis:o.editReason,changes:[...M.orderChanges(before,o),...M.changes(before,o,{charterProject:'包机项目',agreement:'包机协议'})]
  });
  if(rosterOnly){
    o.state=before.state;o.roster.sourceVersion++;o.roster.claimed=o.roster.sourceVersion;o.roster.accepted=o.roster.sourceVersion;
    M.log(o,'补充客户名单，订购数量与报价保持',role);
  }else if(confirming){
    const value=k=>root.querySelector('#ao-edit-form [data-field="'+k+'"]').value.trim();
    o.supplyProof=value('supplyProof');
    o.quoteContact=value('quoteContact');
    o.quoteProof=value('quoteProof');
    if(!o.priceBasis?.trim())o.priceBasis=o.quoteProof;
    M.confirmOrder(o,role,o.quoteProof||o.priceBasis,o.quoteContact);
  }
  else if(workMode==='roster'&&before&&['待确认','待出票','出票中'].includes(before.state))o.state=before.state;
  else o.state='草稿';
  return o;
}
function saveEdit(confirming=false){
  if(!editing||(confirming&&editTab!=='价格与结算'))return;
  finishEdit(prepareEdit(confirming),confirming);
}
function finishEdit(o,confirmed=false){
  if(o.type==='团队票'){
    const fresh=M.load();
    AirTeams.checkSeats(o,fresh.orders,AirInventory.load());
    if(!fresh.orders.some(x=>x.id===o.id)&&teamInternal(o)){
      const received=AirTeams.receivedRoster(o,fresh);
      if(received)o.roster=received;
    }
    data=fresh;
  }
  const orders=data.orders.slice(),i=orders.findIndex(x=>x.id===o.id);
  if(i<0)orders.unshift(o);else orders[i]=o;
  let next=rosterOnly?'名单出票':'';
  if(confirmed){
    const f=R.financial(o,DV.funds(o).db);
    next=!f.later&&f.remaining>0?'收付款':'名单出票';
    if(o.charterVersion)saveCharterSale(o,orders);
  }
  data.orders=orders;
  persist();
  if(workMode)return finishWork(o,confirmed);
  if(params.has('teamDraft'))sessionStorage.removeItem('air-team-draft-'+params.get('teamDraft'));
  dirty=false;layerDirty=false;
  go('air-order-detail',o.id,next?'&tab='+encodeURIComponent(next):'');
}
function buyerTerms(id){
  buyers.view(editing,id,clientId=>editImpact('customer','',clientId));
}
function editImpact(key,value,clientId){
  if(key==='customer'&&!clientId&&window.openAirCustomerTerms){
    const id=buyers.pending(editing,value);
    if(id)return buyerTerms(id);
  }
  const old=editing[key];const apply=reset=>{if(key==='customer'&&buyers){
    const previous=editing.currency;
    buyers.select(editing,value,clientId);
    if(previous!==editing.currency&&!entryAccounts(editing).includes(editing.account))editing.account='';
  }else editing[key]=value;
  if(['currency','source'].includes(key)&&!entryAccounts(editing).includes(editing.account))editing.account='';editing.credit={valid:false,limit:0,used:0,until:''};editing.received=0;editing.supplierConfirmed=false;if(reset){delete editing.rosterBatches;editing.people=[];editing.tickets=[];editing.sale='';editing.cost='';}if(key==='seat'&&value){const s=M.seats.find(s=>s.id===value);editing.legs=[M.leg('L1',s.from,s.to,s.date,s.flight),M.leg('L2',s.to,s.from,s.back,s.backFlight)];editing.supplier=s.supplier;editing.carrier=s.supplier;editing.currency=s.currency;if(s.agreement)editing.agreement=s.agreement;if(s.project){const p=window.AirCharter?.load().projects.find(p=>p.id===s.project);if(p)editing.charterProject=p.name;}editing.account=entryAccounts(editing).includes(editing.account)?editing.account:'';}dirty=true;edit();};if(!clientId&&old===value&&!(key==='customer'&&editing.personal))return;if(workMode&&!editing.people.length&&editing.sale===''&&!editing.bookingPnr){apply(false);return;}if(!editing.id&&(key!=='seat'||!editing.people.length&&editing.sale==='')){apply(false);return;}open('核对变更影响','<p>变更后收款、账期及供应确认须重新核验。现有名单和报价可保留后核对，或重新填写。</p>',button('保留名单报价','impact-keep')+button('重新填写','impact-reset'));root.querySelector('[data-ao="impact-keep"]').onclick=()=>apply(false);root.querySelector('[data-ao="impact-reset"]').onclick=()=>apply(true);}
function personEditor(id){const [oid,pid]=id.split('|'),o=find(oid),p=o.people.find(p=>p.id===pid);if(!M.canEdit(o,role))throw Error('只读岗位不能维护资料');activeOrder=o;const locked=M.protectedPerson(o,pid),unknown=o.tickets.some(t=>t.personId===pid&&t.state==='结果待查'),done=o.tickets.some(t=>t.personId===pid&&t.state==='已出票');const B=window.AirBusiness,current=B?B.currentPerson(B.load(),o,p):p,diff=M.changes(p,current,M.identityFields);open('乘客资料 · '+p.name,(locked?'<div class="ao-warning">'+(unknown?'该乘客有出票结果待查，须先查证原票；身份和舱位暂不可改。':'原出票身份与舱位已保护。更正资料或升舱须经审批及供应商确认，原票保留。')+'</div>':'')+(diff.length?section('已生效更正（原资料仍保留）',facts(diff.map(d=>[d.label,d.before+' → '+d.after]))):'')+'<form id="ao-person-form" data-person="'+pid+'"><div class="ao-grid">'+Object.entries(M.identityFields).map(([k,label])=>field(label,k,p[k]||'', ['birth','expiry'].includes(k)?'date':'text',k==='docType'?M.docTypes:k==='gender'?['','男','女','未说明']:null,locked?'disabled':'')).join('')+field('手机号','phone',p.phone||'','tel')+field('联运出发地','origin',p.origin,'text',null,locked?'disabled':'')+'</div>'+section('逐段服务',o.tickets.filter(t=>t.personId===pid).map(t=>'<div class="ao-grid ao-grid-3"><strong>'+esc(o.legs.find(l=>l.id===t.legId).flight)+' · '+esc(t.state)+'</strong>'+field('原票舱位','cabin-'+t.legId,t.cabin,'text',['经济舱','商务舱','头等舱'],['已出票','结果待查'].includes(t.state)?'disabled':'')+field('餐食','meal-'+t.legId,t.meal,'text',['普通餐','素食','儿童餐','无麸质餐'])+'</div>').join(''))+field('修改原因 / 依据 *','reason','')+'</form>',(unknown?'':done?button('资料更正','identity-change',pid)+button('申请升舱','cabin-change',pid):'')+button('保存资料','save-person',pid,true));}
function reviewRoster(o){const diff=M.rosterDiff(o.people,o.roster.pending||o.people);open('核对销售名单 · 第'+o.roster.sourceVersion+'版',facts([['来源销售订单',sourceNames(o)||'手工名单'],['已接收版本',o.roster.accepted||'未接收']])+ (diff.length?diff.map(p=>section(p.name+' · '+p.id+' · '+p.kind,(M.protectedPerson(o,p.id)?'<p class="ao-warning">此乘客有原票或待查记录。身份、舱位或移除变更不能直接接收；可退回名单并按原票办理变更。</p>':'')+facts(p.changes.map(c=>[c.label,(c.before||'未填写')+' → '+(c.after||'未填写')])))).join(''):'<p class="ao-muted">人员资料无差异，确认当前版本即可。</p>')+(o.roster.pending?field('退回原因（仅退回时填写）','rejectReason',''):''),(o.roster.pending?button('退回名单','reject-roster',o.id):'')+button('确认本团名单','claim',o.id,true));}

let issueReturn=null;
function issuance(o,query=false){issueReturn=null;activeOrder=o;IS.show(o,query);}
function issueRelatedBack(o){if(issueReturn?.id!==o.id)return;layerBack=issueReturn.back;const b=root.querySelector('#ao-layer-footer [data-ao="close"]');if(b){b.dataset.ao='layer-back';b.textContent='返回出票';}}

let templatePreviewCache=null;
async function templateDownload(o){const carrier=root.querySelector('#ao-template-carrier').value,version=root.querySelector('#ao-template-version').value,groups=M.templateGroups(o,carrier,version);if(!templatePreviewCache||templatePreviewCache.order!==o.id||templatePreviewCache.signature!==JSON.stringify(groups))throw Error('模板或名单已变化，请重新预览后下载');const JSZip=window.JSZip || await window.caesarLoadLibrary('JSZip');const zip=new JSZip();for(const g of groups){const blob=await X.workbook([],null,[g.headers,...g.rows]);zip.file(g.name+'.xlsx',await blob.arrayBuffer());}zip.file('使用说明.txt','演示名单文件，未经航司正式样板确认，不能视为可直接受理。\n航司：'+carrier+'\n模板版本：'+version+'\n配置修订：'+groups[0].revision+'\n格式：'+groups[0].layoutName+'\n来源订单：'+o.id+'\n文件数量：'+groups.length+'\n乘客人数：'+o.people.length+'\n按联运出发地与实际行程组合拆分；每人每段一行。');downloadBlob('航司演示名单-'+carrier+'-'+version+'-'+o.id+'.zip',await zip.generateAsync({type:'blob'}));toast('已下载 '+groups.length+' 份名单，共 '+o.people.length+' 位乘客');}
function templatePreview(o){const carrier=root.querySelector('#ao-template-carrier')?.value||params.get('carrier')||o.carrier||M.templates[0],version=root.querySelector('#ao-template-version')?.value||params.get('templateVersion')||'2026.2',config=window.AirClose.load(),rule=config.templates.find(t=>t.carrier===carrier&&t.version===version);let content='',ready=false;templatePreviewCache=null;
 try{const groups=M.templateGroups(o,carrier,version,config);templatePreviewCache={order:o.id,signature:JSON.stringify(groups)};ready=true;content=facts([['导出格式',groups[0].layoutName],['配置修订','第'+groups[0].revision+'次'],['名单人数',o.people.length+'人'],['输出文件',groups.length+'份 Excel']])+groups.map((g,i)=>'<details class="at-export-details" '+(i===0?'open':'')+'><summary>'+esc(g.name)+'.xlsx · '+g.people+'人 · '+g.rows.length+'行 · '+g.headers.length+'列</summary><div class="at-preview" tabindex="0"><table><thead><tr>'+g.headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+g.rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></details>').join('');}
 catch(e){content='<div class="ao-error" role="alert">'+esc(e.message)+'</div><p class="at-export-note">返回名单补齐对应资料，或选择其他可用模板后重新预览。</p>';}

 open('航司名单导出','<p class="at-export-note">演示模板，正式航司格式待确认。预览与下载使用同一份列设置。</p><div class="ao-grid"><label class="ao-field">航司<select id="ao-template-carrier">'+option(M.templates,carrier)+'</select></label><label class="ao-field">模板版本<select id="ao-template-version">'+option(config.templates.filter(t=>t.carrier===carrier).map(t=>[t.version,t.version+(t.state==='停用'?' · 已停用':'')]),version)+'</select></label></div>'+content,button('重新预览','template-preview',o.id)+(ready?button('下载名单包','template-download',o.id,true):''),page==='air-orders'&&!issueReturn?rosterReturn:null);activeOrder=o;layerDirty=false;issueRelatedBack(o);}
function downloadBlob(name,blob){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),3000);}
const tools=window.caesarPageAssets;
const createDocuments=()=>window.createAirDocumentViews?.({M,root,open,close,section,facts,toast,error,getData:()=>data,onReturn:mode=>page==='air-import'&&mode==='confirmation'?IV.list('供应商确认单'):render()});
const TV=['air-orders','air-import'].includes(page)&&window.createAirTicketEntryViews?window.createAirTicketEntryViews({M,root,open,close,section,facts,esc,amount,toast,persist,error,getData:()=>data,dirty:v=>{dirty=v;},daily:()=>withImport(()=>IV.start('日报')),onReturn:kind=>page==='air-orders'?list():IV.list(kind==='pdf'?'PDF账单':undefined)}):null;
const createImports=()=>['air-import','air-orders'].includes(page)&&window.createAirImportViews?window.createAirImportViews({M,X,root,shell,head,open,close,confirm,section,facts,esc,amount,tag,line,persist,toast,error,getData:()=>data,prepare:batchPrepare,embedded:page==='air-orders',onReturn:list,intakeMenu:mode=>TV.menu(mode),openStatement:id=>TV.record(id),isLayerDirty:()=>layerDirty,dirty:v=>{dirty=v;},layerDirty:v=>{layerDirty=v;}}):null;
let DOC=tools?.has('documents')?null:createDocuments();
let IV=tools?.has('ticketImport')?null:createImports();
const actionAssets={
  reprice:'change','add-item':'change','start-change':'change','source-review':'change','identity-change':'change','cabin-change':'change',
  documents:'documents',issue:'documents','query-result':'documents','buyer-terms':'customer',
  'quick-new':'customer','work-base':'customer','work-price':'customer',
  'goto-import':'ticketImport'
};
async function ensureTool(key){
  try{
    return await tools.load(key,()=>{
      const notice=root.querySelector('#ao-error');
      if(notice?.textContent==='操作组件加载失败，请重试')notice.hidden=true;
      if(key==='documents')DOC=createDocuments();
      if(key==='ticketImport')IV=createImports();
    });
  }catch(e){
    if(root.isConnected)error(e.message);
    return false;
  }
}
function withImport(fn){
  if(!tools?.has('ticketImport'))return fn();
  ensureTool('ticketImport').then(ok=>{if(ok)run(fn);});
}
const IS=window.createAirIssuanceViews({result:ticketResult,retailCheck:o=>V.check(o,true),M,root,esc,line,tag,open,find,toast,persist,section,facts,error,getData:()=>data,layerDirty:v=>{layerDirty=v;},refresh:()=>render(),documents:(o,back)=>DOC.openOrder(o,back),
 related:(kind,o,back)=>{issueReturn={id:o.id,back:()=>{issueReturn=null;back();}};kind==='roster'?workspace(o.id):templatePreview(o);},
 import:(o,back)=>withImport(()=>{issueReturn=null;IV.start('票号回填',{orderId:o.id,onReturn:()=>{render();back();}});})
});
function importList(){IV.list();}
function reviewNote(o){
 const v=M.ticketReview(o);
 return v.pending?line(v.status+(v.remaining!=null?' '+amount(v.remaining,o.currency):'')+' · 核单不改变收款和交付状态',true):'';
}
function batchView(b){IV.batch(b.id);}
function batchRetry(id){close(true);IV.retry(id);}
let batchReview=null,batchChosen=new Set(),batchExpected={};
function batchOrderLink(id,label='原订单'){return '<a class="ao-link" href="'+url('air-order-detail',id)+'">'+esc(label)+'</a>';}
function batchSettlementLinks(list){return (list||[]).map(s=>'<a class="ao-link ao-line" href="../finance/air-settlement.html?id='+encodeURIComponent(s.id)+'">查看结算</a>'+line(s.state,true)).join('');}
function batchPrepare(id){
  const P=window.AirImportSettlement,B=window.AirBusiness;if(!P||!B)throw Error('核单准备未加载，请刷新页面');
  data=M.load();batchReview=P.review(data,B.load(),id,role);batchChosen=new Set();batchExpected={};
  const v=batchReview,c=v.candidates,all=[...c,...v.exceptions],orderCount=new Set(all.filter(x=>x.type==='出票'&&x.orderId).map(x=>x.orderId)).size,usedCount=new Set(all.filter(x=>x.settlements?.some(s=>s.lines.some(l=>l.orderId===x.orderId))).map(x=>x.orderId)).size; c.forEach(x=>batchExpected[x.orderId]=x.signature);
  open('本批核单 · '+id,facts([['导入文件',v.batch.name],['本批出票订单',orderCount+' 单'],['可核单',c.filter(x=>x.eligible).length+' 单'],['已入结算',usedCount+' 单']])+
    '<p class="ao-muted">内部按通行号，外部团队按客户和委托团，散客按订单核对。整票金额只计一次。</p><div class="ao-toolbar">'+button('刷新核对','batch-prepare',id)+'<span id="ao-batch-selection">已选择 0 单</span></div>'+
    section('本批订单','<div class="table-wrap ao-batch-wrap" tabindex="0"><table class="ao-batch-table"><colgroup><col style="width:44px"><col><col style="width:150px"><col style="width:140px"><col style="width:180px"><col style="width:110px"></colgroup><thead><tr><th><input type="checkbox" id="ao-batch-all" aria-label="选择全部可核单订单"></th><th>订单 / 结算客户</th><th>票号</th><th>销售 / 预计 / 日报成本</th><th>核单结果</th><th class="ao-sticky">操作</th></tr></thead><tbody>'+c.map(x=>'<tr><td>'+(x.eligible?'<input type="checkbox" data-batch-order="'+esc(x.orderId)+'" aria-label="选择订单 '+esc(x.orderId)+'">':'—')+'</td><td>'+line(x.orderId)+line(x.order.customer,true)+line((x.order.group||'无团散票')+' · 原行 '+x.rows.join('、'),true)+'</td><td>'+x.tickets.map(t=>line(t)).join('')+'</td><td>'+line(amount(x.sale,x.order.currency))+line('预计 '+amount(x.expectedCost,x.order.currency),true)+line('日报 '+amount(x.daily.amount,x.order.currency)+(x.daily.complete?'':'（未齐）'),true)+(x.difference!==null&&x.difference!==0?line('差额 '+amount(x.difference,x.order.currency),true):'')+(x.reviewed?line('已核 '+amount(x.cost,x.order.currency),true):'')+'</td><td>'+tag(x.state)+line(x.reason,true)+reviewNote(x.order)+'</td><td class="ao-sticky">'+(x.settlements.length?batchSettlementLinks(x.settlements):x.canComplete?linkbutton('补齐资料','batch-complete',x.orderId):x.canReviewCost?linkbutton('核对成本','batch-cost',x.orderId):batchOrderLink(x.orderId))+'</td></tr>').join('')+'</tbody></table>'+(c.length?'':'<div class="ao-empty">本批没有可预填的出票订单</div>')+'</div>')+
    section('未计入本批金额的导入行',v.exceptions.length?'<div class="table-wrap ao-batch-wrap" tabindex="0"><table class="ao-batch-exceptions"><colgroup><col><col style="width:180px"><col style="width:310px"><col style="width:110px"></colgroup><thead><tr><th>原行号 / 乘客</th><th>票号</th><th>核对结果</th><th class="ao-sticky">操作</th></tr></thead><tbody>'+v.exceptions.map(x=>'<tr><td>'+line(x.rows.join('、')+' · '+x.name)+'</td><td>'+line(x.ticket)+'</td><td>'+tag(x.state)+line(x.reason,true)+'</td><td class="ao-sticky">'+(x.laterBatch?linkbutton('后续批次','batch-prepare',x.laterBatch):x.settlements?.length?batchSettlementLinks(x.settlements):x.orderId?batchOrderLink(x.orderId):x.retry?linkbutton('纠错重试','batch-retry',id):'—')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="ao-muted">无重复、退改或未应用行。</p>'),button('预填结算','batch-selection',id,true),()=>batchView(v.batch));
}
function batchSelection(){
  const groups=window.AirImportSettlement.selection(M.load(),window.AirBusiness.load(),batchReview.batch.id,[...batchChosen],role,batchExpected);
  open('确认本次结算范围','<p class="ao-muted">按内部通行号、外部委托团和散客订单分别生成 '+groups.length+' 张草稿。同公司、客户和币种分别核对；仅保存草稿。</p>'+groups.map(g=>section(g.customer+' · '+(g.unit==='团期'?g.group:g.items[0].orderId),facts([['订单',g.items.map(x=>x.orderId).join('、')],['币种',g.currency],['销售金额',amount(g.sale,g.currency)],['采购成本',amount(g.cost,g.currency)]]))).join(''),button('生成草稿','batch-create','',true),()=>batchPrepare(batchReview.batch.id));
}
function batchCost(id){
  const item=window.AirImportSettlement.review(M.load(),window.AirBusiness.load(),batchReview.batch.id,role).candidates.find(x=>x.orderId===id);
  if(!item?.canReviewCost)throw Error('当前资料已变化，请刷新核对');const o=item.order,d=item.daily;
  open('核对采购成本',facts([['订单',o.id],['结算客户',o.customer],['原预计成本',amount(item.expectedCost,o.currency)],['日报归集成本',amount(d.amount,o.currency)],['日报覆盖',d.complete?'本单客票已齐':d.missing+' 个人段未齐'],['成本差额',item.difference===null?'待完整核对':amount(item.difference,o.currency)]])+section('日报明细','<div class="table-wrap"><table><thead><tr><th>票号 / 航段</th><th>金额口径</th><th>采购金额</th></tr></thead><tbody>'+d.rows.map(r=>'<tr><td>'+line(r.ticket)+line(r.flight+' · '+r.date,true)+'</td><td>'+esc(r.amountScope||'单航段')+'</td><td>'+amount(r.cost,o.currency)+'</td></tr>').join('')+'</tbody></table></div>')+(d.issues.length?'<p class="ao-warning">'+esc(d.issues.join('；'))+'</p>':'')+'<form id="ao-batch-cost" data-signature="'+esc(d.signature)+'"><div class="ao-grid">'+field('核对后整单采购成本','cost',item.reviewed?o.importCostReview.cost:d.complete?d.amount:o.cost,'number')+field('核对依据','basis',item.reviewed?o.importCostReview.basis:d.complete?'已核对本单日报客票及整票／分段金额':'本单采购确认依据（演示）')+'</div></form>',button('保存核对','batch-save-cost',id,true),()=>batchPrepare(batchReview.batch.id));
}
function batchComplete(id){
  const v=window.AirImportSettlement.review(M.load(),window.AirBusiness.load(),batchReview.batch.id,role),item=v.candidates.find(x=>x.orderId===id);
  if(!item?.canComplete)throw Error('当前资料已变化，请刷新本批结果');const o=item.order;
  open('补齐核单资料 · '+id,'<form id="ao-batch-complete"><div class="ao-grid">'+field('结算客户 *','customer',o.customer==='待补结算客户'?'':o.customer,'text',null,o.customer&&o.customer!=='待补结算客户'?'readonly':'')+field('订单销售价 *（'+o.currency+'）','sale',o.sale,'number',null,o.sale!==''?'readonly':'min="0" step="0.01"')+field('报价依据 *','reason','')+'</div><p class="ao-muted">仅补齐当前订单缺失的客户或售价。采购成本 '+amount(o.cost,o.currency)+'，原日报行和票号保留。</p></form>',button('保存并复核','batch-save-complete',id,true),()=>batchPrepare(v.batch.id));
}
window.addEventListener('air-business-updated',()=>{if(page==='air-order-detail')detail();});
window.addEventListener('air-funds-updated',()=>{if(page==='air-order-detail')detail();else if(page==='air-orders')list();});
function render(){if(page==='air-orders')list();else if(page==='air-order-edit')edit();else if(page==='air-order-detail')detail();else importList();}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-ao]');if(!b)return;
  e.stopPropagation();
  const a=b.dataset.ao,id=b.dataset.id||'',key=actionAssets[a];
  if(key&&tools?.has(key)&&!await ensureTool(key))return;
  run(()=>{if(a==='buyer-terms')return buyerTerms(id);if(teamRoster&&['roster-open','roster-template','roster-preview','roster-apply','roster-skip'].includes(a))return teamRoster.action(a,id);if(a.startsWith('charter-')){CV.action(a,id);return;}switch(a){
case 'reprice':window.AirBusinessViews.startRepricing(find(id));break;
case 'renew-limit':{
 const o=find(id),next=M.blank();R.prepare(next);
 open('核对订座时限',facts([['订座编码',o.bookingPnr||'待核'],['原最晚出票时间',V.time(o)]])+
 field('新最晚出票时间','limit',next.issueBy,'datetime-local')+field('航司确认依据','limitProof','航司确认延长时限，票价不变（演示）'),
 button('更新时限','save-limit',id,true));break;
}
case 'save-limit':{
 const o=find(id);
 R.extend(o,root.querySelector('#ao-layer [data-field=limit]').value,root.querySelector('#ao-layer [data-field=limitProof]').value);
 rerenderOrder(o);toast('已更新订座时限');break;
}
case 'verify-pass':{
 const o=find(id);
 open('核对内部通行号',facts([['来源销售订单',o.sourceOrder],['内部接收公司',o.receiver],['原通行号',o.passNo||'待核']])+
 field('内部通行号','passNo',o.passNo||'TX-SK-001')+field('核对依据','passBasis','来源销售订单确认记录（演示）'),
 button('确认归属','save-pass',id,true));break;
}
case 'save-pass':{
 const o=find(id);
 R.setPass(o,root.querySelector('#ao-layer [data-field=passNo]').value,root.querySelector('#ao-layer [data-field=passBasis]').value);
 rerenderOrder(o);toast('内部通行号已核对');break;
}
case 'advance-new':location.href='../finance/air-funds.html?tab=客户预收&advanceOrder='+encodeURIComponent(id);break;
case 'correct-ticket':D.correction(activeOrder,{open,close,root,refresh(){data=M.load();render();},toast},id);break;
case 'daily':case 'purchase':case 'settle':case 'invoice':
 D.orderAction(a,id?find(id):null,{open,close,root,refresh(){data=M.load();render();},toast,error,button,summary});break;
case 'fare-mode':case 'fare-add':case 'fare-remove':changeFare(a,id);break;
case 'quick-new':startWork('base','',id);break;
case 'work-base':case 'work-flight':case 'work-roster':case 'work-price':startWork(a.slice(5),id);break;
case 'work-save':saveEdit(false);break;
case 'confirm-order':saveEdit(true);break;
case 'roster-export':rosterExport();break;
case 'work-trip':setTrip(editing,id);break;
case 'work-add':editing.requestLegs.push({from:editing.requestLegs.at(-1).to,to:'',date:''});dirty=true;edit();break;
case 'work-remove':editing.requestLegs.splice(Number(id),1);dirty=true;edit();break;
case 'new':go('air-order-edit','',orderKinds[id]?'&type='+id:'');break;case 'edit':go('air-order-edit',id);break;case 'detail':go('air-order-detail',id);break;case 'goto-import':IV.start('日报');break;case 'back':if(charterBack&&!rosterOnly){
 const back=()=>{dirty=false;location.href='air-charter-detail.html?id='+encodeURIComponent(charterBack)+'&view=sales';};
 if(dirty)confirm('当前内容未保存，确认返回包机项目吗？',back);else back();break;
}if(teamBack){
 const returnTeam=()=>{dirty=false;location.href='air-teams.html?'+new URLSearchParams(teamBack);};
 if(dirty)confirm('当前内容未保存，确认返回团队供票吗？',returnTeam);else returnTeam();break;
}if(params.has('client')){
 const returnBuyer=()=>{dirty=false;go('air-customers',params.get('client'));};
 if(dirty)confirm('当前内容未保存，确认离开吗？',returnBuyer);else returnBuyer();break;
}if(page==='air-order-detail'&&!params.get('fromImport')){location.href=document.querySelector('.page-tab[href*="/merchant/tour/air-orders.html"]')?.href||url('air-orders');break;}if(params.get('fromImport')){location.href='air-import.html?batch='+encodeURIComponent(params.get('fromImport'));break;}if(rosterOnly){if(dirty)confirm('当前名单未保存，确认返回订单？',()=>{dirty=false;go('air-order-detail',editing.id,'&tab='+encodeURIComponent('名单出票'));});else go('air-order-detail',editing.id,'&tab='+encodeURIComponent('名单出票'));break;}if(dirty)confirm('当前内容未保存，确认离开吗？',()=>{dirty=false;go('air-orders');});else go('air-orders');break;case 'close':close();break;case 'layer-back':if(root.querySelector('#ao-layer .drawer-modal').dataset.importStage==='review'){layerDirty=false;layerBack();}else if(layerDirty)confirm('当前内容未保存，确认离开吗？',()=>layerBack());else layerBack();break;case 'confirm-cancel':closeConfirm();break;case 'confirm-ok':closeConfirm();dialogAction?.();break;case 'state':status=id;endFilter='';list();break;case 'more-filters':{
 const more=!filters.more;
 readFilters();filters.more=more;
 if(!more)for(const k of ['origin','category','region','from','to'])delete filters[k];
 list();break;
}
case 'search':readFilters();list();break;case 'reset-filter':endFilter='';filters={q:'',type:'',gap:''};list();break;case 'tab':tab=id;history.replaceState(null,'',url('air-order-detail',activeOrder.id,'&tab='+encodeURIComponent(tab)+(params.get('fromImport')?'&fromImport='+encodeURIComponent(params.get('fromImport')):'')));detail();break;case 'edit-tab':editTab=id;edit();break;case 'team-mode':if(editing.teamSourceMode!==id)changeTeamSource(()=>{buyers?.reset(editing);delete editing.rosterBatches;editing.externalGroup='';delete editing.counts;delete editing.requestLegs;delete editing.tripKind;delete editing.requestedCount;delete editing.rosterLater;M.teamSource.mode(editing,id);
 if(editing.onDemand){
  if(id==='外部委托'){buyers?.select(editing,'远行同业旅行社');editing.requestLegs=[{from:'PEK',to:'SHA',date:new Date(Date.parse(M.businessDay())+30*86400000).toISOString().slice(0,10)}];editing.externalGroup='';}
  if(id==='按团期')prepareDemand(editing,'base','team');
  if(id==='按销售订单'){
    const sale=M.teamSource.sales.find(s=>M.teamSource.availableGroups().some(g=>g.id===s.group));
    if(sale)M.teamSource.selectOrder(editing,sale.id,data.orders);
  }
 }});break;case 'save-draft':saveEdit(false);break;case 'team-add-leg':editing.legs.push(M.additionalLeg('L'+Date.now()));editing.supplierConfirmed=false;dirty=true;edit();break;case 'add-leg':editing.legs.push(M.leg('L'+Date.now(),'','','',''));dirty=true;edit();break;case 'remove-leg':if(workMode&&editing.legs.length===1)throw Error('请保留至少一段行程');if(M.seatForLeg(editing,editing.legs.find(l=>l.id===id)))throw Error('机位带入航段请通过更换使用机位调整');confirm('删除此航段及其参加人员选择？',()=>{editing.legs=editing.legs.filter(l=>l.id!==id);dirty=true;edit();});break;case 'entry-person-new':entryPersonEditor();break;case 'entry-person-edit':entryPersonEditor(id);break;case 'entry-person-save':saveEntryPerson();break;case 'entry-person-save-next':saveEntryPerson(true);break;case 'entry-person-remove':removeEntryPerson(id);break;case 'add-person':editing.people.push({...M.person('P'+Date.now(),''),docNo:'',english:'',birth:'',expiry:'',origin:editing.legs[0]?.from||''});dirty=true;edit();break;case 'remove-person':editing.people=editing.people.filter(p=>p.id!==id);editing.legs.forEach(l=>l.people=l.people.filter(x=>x!==id));dirty=true;edit();break;case 'add-installment':editing.installments.push({date:'',amount:''});dirty=true;edit();break;case 'remove-installment':editing.installments.splice(Number(id),1);dirty=true;edit();break;case 'workspace':case 'roster-work':issueReturn=null;workspace(id);break;case 'collect-order':window.AirFundsViews.requestCollection([find(id)]);break;case 'add-item':window.AirBusinessViews.startOrderFee(find(id));break;case 'start-change':window.AirBusinessViews.startOrderChange(find(id));break;case 'source-review':window.AirSourceDemandViews.openReview(id,role,()=>{data=M.load();render();});break;case 'reduce-order':reduceOrder(id);break;
case 'save-reduce':{
 const original=find(id),o=M.copy(original),read=k=>root.querySelector('#ao-layer [data-field="'+k+'"]')?.value;
 const reduction=M.reduceBeforeIssue(o,{person:read('reducePerson'),state:read('reduceState'),cost:read('remainCost'),sale:read('remainSale'),charge:read('charge'),loss:read('loss'),basis:read('reduceBasis')},role);
 Object.assign(reduction,D.lossValues(original,root));
 if(o.purchase&&!o.purchase.parts&&reduction.state==='已确认'){
   const p=o.purchase;
   if(!p.unit||p.unit==='人')p.qty=o.people.length;
   p.keys=p.keys?.filter(k=>o.tickets.some(t=>window.AirBusiness.pair(t)===k));
   p.beforeIssue=Math.min(o.cost,p.beforeIssue);
 }
 Object.assign(original,o);rerenderOrder(original);toast('原单已减人 · '+reduction.state);break;
}
case 'cancel-order':cancelOrder(id);break;case 'save-cancel':saveCancel(id);break;case 'end-record':endRecord(id);break;case 'review-roster':activeOrder=find(id);reviewRoster(activeOrder);break;case 'claim':M.claim(find(id),role);persist();render();workspace(id);toast('已确认本团名单，待票务接收');break;case 'accept':M.accept(find(id),role);persist();render();workspace(id);toast('已接收当前名单版本');break;case 'person':personEditor(id);break;case 'identity-change':case 'cabin-change':{const o=activeOrder;layerDirty=false;close();window.AirBusinessViews.startChange(o,id,a==='identity-change'?'资料更正':'升舱');break;}case 'reject-roster':{const o=find(id),reason=root.querySelector('[data-field="rejectReason"]').value;M.rejectSource(o,reason,role);rerenderOrder(o);toast('已退回待核名单，原接收资料保留');break;}case 'save-person':{const o=activeOrder,f=root.querySelector('#ao-person-form'),values={};f.querySelectorAll('[data-field]').forEach(x=>{if(!/^(cabin|meal)-/.test(x.dataset.field)&&x.dataset.field!=='reason')values[x.dataset.field]=x.value.trim();});const services=o.tickets.filter(t=>t.personId===id).map(t=>({legId:t.legId,cabin:f.querySelector('[data-field="cabin-'+t.legId+'"]').value,meal:f.querySelector('[data-field="meal-'+t.legId+'"]').value}));const changed=M.savePerson(o,id,values,services,f.querySelector('[data-field="reason"]').value,role);rerenderOrder(o);toast(changed?'资料已保存，须重新确认并接收名单':'资料无变化');break;}case 'documents':DOC.openOrder(find(id));break;case 'issue':issuance(find(id));break;case 'query-result':issuance(find(id),true);break;case 'template':issueReturn=null;templatePreview(find(id));break;case 'template-preview':templatePreview(workMode==='roster'?editing:find(id));break;case 'template-download':templateDownload(workMode==='roster'?editing:find(id)).catch(e=>error(e.message));break;case 'funds-collect':if([...selected].some(id=>ticketResult(find(id)).ended))throw Error('已结束订单不参与合并收款，请重新选择');if(!selected.size)throw Error('请先选择需要收款的订单');window.AirFundsViews.requestCollection([...selected].map(find));break;case 'export-orders':{const rows=filtered().filter(o=>!selected.size||selected.has(o.id));X.download('机票订单.xlsx',[],null,[['订单号','航服团号','内部团号','产品名称','出团日期','回团日期','客户业务','结算客户','业务类型','外部团号','需求人数','已录名单','已出票人数','主状态','应收','未收','币种',...(M.roles[role].cost?['预计成本','预计毛利']:[])],...rows.map(o=>[o.id,o.airGroup||'',D.group(o),o.productName||'',o.departOn||'',o.returnOn||'',o.clientCategory||'',o.customer,D.kinds(o),o.externalGroup||'',o.bookedSeats||demandCount(o),o.people.length,ticketResult(o).issued,ticketResult(o).state,DV.funds(o).total,DV.funds(o).total===null?null:Math.max(0,DV.funds(o).total-DV.funds(o).received),o.currency,...(M.roles[role].cost?[o.cost,M.totals(o).margin]:[])])]).catch(e=>error(e.message));break;}case 'batch-cost':batchCost(id);break;case 'batch-save-cost':{const f=root.querySelector('#ao-batch-cost'),v=Object.fromEntries([...f.querySelectorAll('[data-field]')].map(x=>[x.dataset.field,x.value]));v.signature=f.dataset.signature;v.basis=v.basis||'日报及本单采购依据核对（演示）';const next=window.AirImportSettlement.confirmCost(M.load(),window.AirBusiness.load(),batchReview.batch.id,id,v,role);if(!M.save(next))throw Error('当前资料未保存');data=next;batchPrepare(batchReview.batch.id);toast('成本核对已保存，原预计报价保留');break;}case 'batch-prepare':batchPrepare(id);break;
case 'batch-selection':batchSelection();break;
case 'batch-create':{const B=window.AirBusiness,result=window.AirImportSettlement.prepare(M.load(),B.load(),batchReview.batch.id,[...batchChosen],role,batchExpected);if(!B.save(result.db))throw Error('浏览器未允许保存，未生成结算草稿');batchPrepare(batchReview.batch.id);toast('已生成 '+result.settlements.length+' 张结算草稿，请进入原单继续核对');break;}
case 'batch-complete':batchComplete(id);break;
case 'batch-save-complete':{const f=root.querySelector('#ao-batch-complete'),values=Object.fromEntries([...f.querySelectorAll('[data-field]')].map(x=>[x.dataset.field,x.value]));const next=window.AirImportSettlement.completeMissing(M.load(),window.AirBusiness.load(),batchReview.batch.id,id,values,role);if(!M.save(next))throw Error('浏览器未允许保存，资料未保存');data=next;batchPrepare(batchReview.batch.id);toast('已补齐资料，重新核对本批订单');break;}
case 'batch-retry':batchRetry(id);break;
}});});
root.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&e.target.id==='ao-q'){e.preventDefault();readFilters();list();}
});
root.addEventListener('input',e=>{const x=e.target;if(x.closest('.ais-drawer')||x.hasAttribute('data-buyer')||editing&&R.retail(editing)&&['customerType','sourceOrder'].includes(x.dataset.field))return;
if(editing?.clientTerms&&x.closest('#ao-edit-form'))queueMicrotask(()=>buyers?.update(editing));
if(CV?.input(x))return;if(x.closest('#ao-edit-form')&&x.dataset.field){const path=x.dataset.field.split('.');if(path.length===1&&['currency','source','seat','teamGroup','teamOrder'].includes(path[0])||path[0]==='customer'&&(editing.id||editing.people.length||editing.sale!=='')||path[0]==='legs'&&['date','flight','from','to'].includes(path[2])&&editing.people.length&&editing.id)return;let obj=editing;for(const p of path.slice(0,-1))obj=obj[p];obj[path.at(-1)]=x.value;dirty=true;if(path[0]==='fareLines')updateFare(editing);const ar=root.querySelector('#ar-before');if(ar)ar.textContent=V.estimate(editing);const m=root.querySelector('#ao-margin');if(m)m.textContent='预计毛利 '+amount(M.totals(editing).margin,editing.currency);const plan=root.querySelector('#ao-payment-plan-summary');if(plan)plan.textContent='本单应收 '+amount(M.totals(editing).sale,editing.currency)+' · 已安排 '+amount(editing.installments.reduce((v,x)=>v+Number(x.amount||0),0),editing.currency);}if(x.dataset.field?.startsWith('requestLegs.')&&x.dataset.field.endsWith('.date')){
 const dates=editing.requestLegs.map(l=>l.date);
 for(const [key,v] of [['departOn',dates[0]],['returnOn',dates.at(-1)]]){
  const el=root.querySelector('#ao-edit-form [data-field="'+key+'"]');
  if(el&&!editing[key])el.value=v;
 }
}
if(x.dataset.field?.startsWith('counts.'))root.querySelector('#aow-count').textContent='共 '+countRequest(editing)+' 人';if(x.closest('#ao-layer'))layerDirty=true;});
function handleChange(e){const x=e.target;
 if(x.id==='ao-seat-source'){run(()=>changeFlightSource(x));return;}
 if(x.dataset.field==='cancelState'){root.querySelector('#ao-loss-values').hidden=x.value!=='已确认';return;}
 if(x.id==='ao-end'){endFilter=x.value;list();return;}
 if(x.hasAttribute('data-aow-later')){editing.rosterLater=x.checked;dirty=layerDirty=true;return;}
 if(x.closest('#ao-edit-form')&&R.retail(editing)){
   const k=x.dataset.field,v=x.value;
   if(k==='customerType'&&(v==='内部'||editing.retailSource)||k==='sourceOrder'&&editing.retailSource){
     if(v===editing[k])return;
     x.value=editing[k];
     const apply=()=>{
       buyers?.reset(editing);
       if(v==='内部'||k==='sourceOrder')R.useSale(editing,k==='sourceOrder'?v:R.sales[0].no);
       else{R.clearSource(editing);editing.customerType=v;}
       dirty=true;edit();
     };
     if(editing.people.length||editing.sale!==''||editing.bookingPnr||editing.customer)confirm('更换委托将替换客户、航段、名单与报价，确认继续？',apply);
     else apply();
     return;
   }
 }
 try{if(CV?.onChange(x))return;}catch(err){edit();error(err.message);return;}
  if(x.closest('#ao-edit-form')&&editing?.type==='团队票'&&editing.teamSourceMode){
    const k=x.dataset.field;
    if(k==='copyOrder'&&x.value){
      const old=find(x.value);M.teamSource.mode(editing,'外部委托');
      Object.assign(editing,{customer:old.customer,customerType:old.customerType,customerId:old.customerId,externalGroup:'',productName:old.productName||'',clientCategory:old.clientCategory||'商散',copyFrom:old.id,requestLegs:old.legs.map(requestRoute),counts:{adult:demandCount(old)||1,child:0,infant:0}});
      initRequest(editing);dirty=true;edit();return;
    }
    if(k==='teamGroup'||k==='teamOrder'){const v=x.value,old=k==='teamGroup'?editing.group:editing.requestedSale||editing.sourceOrder;if(v!==old){x.value=old;changeTeamSource(()=>k==='teamGroup'?M.teamSource.selectGroup(editing,v,undefined,data.orders):M.teamSource.selectOrder(editing,v,data.orders));}return;}
    if(x.dataset.teamSale){const ids=[...root.querySelectorAll('[data-team-sale]:checked')].map(el=>el.dataset.teamSale),apply=()=>{M.teamSource.selectOrders(editing,ids,data.orders);M.teamSource.clearQuote(editing);dirty=true;edit();};if(editing.sale!==''||editing.bookingPnr){x.checked=!x.checked;confirm('调整供票订单会更新名单并清空本单订座和报价，确认继续？',apply);}else apply();return;}
    if(k==='seat'){const v=x.value;if(v===editing.seat)return;x.value=editing.seat;const apply=()=>{M.teamSource.selectSeat(editing,v,data.orders);dirty=true;edit();};if(editing.sale!==''||editing.bookingPnr)confirm('改换使用机位将更新机位航段、清空其订座和整单报价；名单及额外航段保留，确认继续？',apply);else apply();return;}
  }
if(['ao-template-carrier','ao-template-version'].includes(x.id)){templatePreview(workMode==='roster'?editing:activeOrder);return;}run(()=>{if(x.id==='ao-role'){const next=x.value;const apply=()=>{dirty=false;location.href=location.pathname+'?role='+next+(params.get('id')?'&id='+encodeURIComponent(params.get('id')):'');};if(dirty)confirm('当前内容未保存，切换岗位会离开，确认吗？',apply);else apply();}if(x.closest('#ao-edit-form')&&x.dataset.field){const k=x.dataset.field;if(['customer','currency','source','seat'].includes(k)){const v=x.value;x.value=editing[k];editImpact(k,v);}if(/^legs\.\d+\.(date|flight|from|to)$/.test(k)){const ps=k.split('.'),l=editing.legs[Number(ps[1])],v=x.value,old=l[ps[2]];x.value=old;if(v!==old||!editing.id){const apply=()=>{l[ps[2]]=v.toUpperCase();editing.supplierConfirmed=false;dirty=true;if(!workMode)edit();else{x.value=l[ps[2]];layerDirty=true;}};if(editing.people.length&&editing.id&&old&&(!workMode||editing.sale!==''||editing.bookingPnr||editing.supplierConfirmed))confirm('航段变更后，参加乘客和报价须重新核对。确认保留现有名单与报价继续修改？',apply);else apply();}}if(k==='customerType'){buyers?.reset(editing);editing.received=0;editing.credit={valid:false,limit:0,used:0,until:''};editing.terms=x.value==='内部'?'账期':'现结';editing[k]=x.value;editing.customer='';if(editing.customerType!=='内部'){editing.department='';editing.group='';editing.sourceOrder='';}dirty=true;edit();}if(k==='charterProject'){const p=window.AirCharter?.load().projects.find(p=>p.name===x.value);if(p){Object.assign(editing,{charterProject:p.name,agreement:p.agreement,supplier:p.airline,carrier:p.airline,currency:p.currency});if(editing.seat&&M.seats.find(s=>s.id===editing.seat)?.project!==p.id){editing.seat='';editing.legs=[M.leg('L1','','','','')];}if(!entryAccounts(editing).includes(editing.account))editing.account='';}else{Object.assign(editing,{agreement:'',seat:'',supplier:'',carrier:'',account:'',legs:[M.leg('L1','','','','')]});}dirty=true;edit();}if(k==='supplier'){editing[k]=x.value;if(!entryAccounts(editing).includes(editing.account))editing.account='';dirty=true;edit();}
if(k==='account'&&buyers){editing.account=x.value;dirty=true;edit();}}if(x.dataset.legPerson){const [l,p]=x.dataset.legPerson.split('|'),leg=editing.legs.find(y=>y.id===l);if(!leg.people.length&&leg.peopleMode!=='selected')leg.people=editing.people.map(p=>p.id);leg.people=x.checked?[...new Set([...leg.people,p])]:leg.people.filter(y=>y!==p);if(!leg.people.length&&leg.peopleMode!=='selected'){leg.people=[p];x.checked=true;toast('每段至少选择1位乘客');}dirty=true;}if(x.dataset.select){x.checked?selected.add(x.dataset.select):selected.delete(x.dataset.select);root.querySelector('.ao-table-foot').textContent='共 '+filtered().length+' 单 · 已选择 '+selected.size+' 单';}if(x.id==='ao-select-all'){filtered().forEach(o=>x.checked?selected.add(o.id):selected.delete(o.id));list();}});}
root.addEventListener('change',handleChange);
root.addEventListener('change',e=>{const x=e.target;if(x.id!=='ao-batch-all'&&!x.dataset.batchOrder)return;if(x.id==='ao-batch-all')root.querySelectorAll('[data-batch-order]').forEach(box=>{box.checked=x.checked;});batchChosen=new Set([...root.querySelectorAll('[data-batch-order]:checked')].map(box=>box.dataset.batchOrder));const all=root.querySelector('#ao-batch-all');all.checked=batchChosen.size>0&&batchChosen.size===root.querySelectorAll('[data-batch-order]').length;all.indeterminate=batchChosen.size>0&&!all.checked;root.querySelector('#ao-batch-selection').textContent='已选择 '+batchChosen.size+' 单';layerDirty=false;});
root.addEventListener('focusout',e=>{if(e.target.closest('#ao-edit-form')&&(!e.target.hasAttribute('data-buyer')&&e.target.dataset.field==='customer'||/^legs\.\d+\.(date|flight|from|to)$/.test(e.target.dataset.field||'')))handleChange(e);});
root.addEventListener('keydown',e=>{const layer=root.querySelector('#ao-confirm.show')||root.querySelector('#ao-layer.show');if(!layer)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();layer.id==='ao-confirm'?closeConfirm():close();}if(e.key==='Tab'){const f=Array.from(layer.querySelectorAll('button,input,select,a[href],textarea')).filter(x=>!x.disabled&&x.offsetParent!==null);if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0]?.focus();}}},true);
document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!root.isConnected||!dirty||!a||a.hasAttribute('download')||a.target==='_blank')return;
  // 查看已建订单走内部标签，只暂存当前新增单的填写内容，不生成第二份草稿。
  if(a.closest('.ao-source-orders')&&editing&&!editing.id&&teamInternal(editing)&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
    try{sessionStorage.setItem(teamReviewKey,JSON.stringify(editing));viewingTeamOrder=true;dirty=false;return;}catch(_){/* 保留原离开确认 */}
  }
  e.preventDefault();e.stopImmediatePropagation();confirm('当前内容未保存，确认离开吗？',()=>{dirty=false;location.href=a.href;});},true);
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
window.addEventListener('air-source-demand-updated',()=>{data=M.load();render();});
window.addEventListener('air-funds-updated',()=>{if(page==='air-order-detail')detail();});
render();
if(page==='air-orders'&&params.get('resumeTeam')==='1')run(()=>{
  const saved=JSON.parse(sessionStorage.getItem(teamReviewKey)||'null');
  sessionStorage.removeItem(teamReviewKey);
  if(saved?.type==='团队票'&&!saved.id&&saved.company===M.blank().company){
    editing=saved;workMode='base';editTab=workSections.base;dirty=true;edit();
  }
});
if(page==='air-import'&&params.get('confirmation'))run(()=>DOC.start(params.get('confirmation')));
if(page==='air-import'&&params.has('assist'))window.addEventListener('load',()=>run(()=>TV.start(['image','screen'].includes(params.get('assist'))?params.get('assist'):'pnr')),{once:true});
if(page==='air-order-detail'&&params.get('template')==='1')run(()=>templatePreview(find(params.get('id'))));
if(page==='air-import'&&params.get('batch'))run(()=>params.get('prepare')==='1'?batchPrepare(params.get('batch')):batchView(data.batches.find(x=>x.id===params.get('batch'))));
})();
