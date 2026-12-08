(function(){
 'use strict';
 const U=MiceUI,{esc:E,section:SEC,grid:G,field:F}=U,M=CustomInquiryModel,S=M.createStore(sessionStorage),D=U.store.data;
 let keyword='',status='';
 const url=id=>U.url('merchant/tour/product-custom-list.html',{view:'inquiries',inquiryId:id});
 function show(){const u=new URL(location.href);u.searchParams.set('view','inquiries');history.replaceState(null,'',u);render();}
 function projectLink(r){const p=D.projects.find(p=>p.id===r.projectId);return p?U.link(E(p.name)+' · '+E(p.id),U.url('merchant/tour/product-custom-detail.html',{id:p.id,returnUrl:url(r.id)})):'原项目记录暂不可用';}
 function details(r){
  const groups=[['客户与项目',[['id','询价编号'],['status','状态'],['customerType','客户类型'],['customer','客户'],['contact','联系人'],['contactTitle','职务／关系'],['phone','联系电话'],['type','业务类型'],['topic','需求主题'],['projectName','询价项目'],['sourceLabel','来源'],['sourceNo','来源编号']]],['出行需求',[['departure','出发地'],['destination','目的地'],['dateCertainty','日期明确度'],['travelStart','出行开始'],['travelEnd','出行结束'],['travelMonth','出行月份'],['days','天数'],['people','预计人数'],['peopleStructure','人数结构'],['roomRequest','房间需求'],['budgetType','客户预算口径'],['budget','客户预算参考'],['budgetTraffic','大交通口径'],['budgetMeeting','会议活动口径'],['budgetFlexibility','预算弹性']]],['服务与报价要求',[['referenceMode','引用方式'],['productName','引用产品'],['route','引用方案'],['referenceKeep','沿用内容'],['referenceAdjust','调整内容'],['hotelStandard','酒店标准'],['vehicleStandard','用车标准'],['mealStandard','餐饮标准'],['guideStandard','导游标准'],['meetingRequest','会议要求'],['ticketRequest','门票要求'],['specialRequest','特殊要求'],['requirement','补充需求'],['quoteMode','报价方式'],['quoteCurrency','币种'],['customerDoc','对客资料'],['hideCost','对客成本展示要求'],['quoteValidUntil','报价有效期'],['paymentExpect','付款预期'],['attachments','附件名称']]],['内部交办',[['executionCompany','业务执行公司'],['owner','销售负责人'],['collaborator','协同销售'],['plannerGroup','计调组'],['planner','承接计调'],['quoteDue','期望报价时间'],['urgency','紧急度'],['internalNote','内部备注']]]];
  return groups.map(([label,fields])=>SEC(label,U.summary(fields.filter(([k])=>r[k]&&(!Array.isArray(r[k])||r[k].length)).map(([k,l])=>[l,Array.isArray(r[k])?r[k].join('、'):r[k]])))).join('');
 }
 function view(id){
  const r=S.get(id);if(!r)return U.toast('未找到该询价，请返回列表选择','warning');
  const planners=D.catalog.staff.filter(s=>s.canPlan&&s.companies.includes(r.executionCompany)).map(s=>({value:s.name,label:MiceProjects.staffProfile(s.name,r.executionCompany).label}));
  const projects=D.projects.filter(p=>M.canLink(r,p));
  let html=details(r),buttons=[];
  if(r.status==='草稿')buttons=[['关闭询价','closeInquiry'],['编辑询价','edit']];
  if(r.status==='待承接'){html+=SEC('接单',G(F('planner','承接计调',planners.some(s=>s.value===r.planner)?r.planner:planners[0]?.value,{options:planners,blank:null})));buttons=[['关闭询价','closeInquiry'],['确认接单','accept']];}
  if(r.status==='处理中'){html+=SEC('关联项目',G(F('projectId','已有项目',projects[0]?.id||'',{options:projects.map(p=>({value:p.id,label:p.name+' · '+p.id})),blank:projects.length?'请选择已有项目':'暂无同客户、同执行公司的可关联项目',full:true})));buttons=[['关闭询价','closeInquiry'],...(projects.length?[['关联已有项目','link']]:[]),['新建项目','create']];}
  if(r.status==='已关联项目')html+=SEC('关联项目',projectLink(r));
  if(r.status==='已关闭')html+=SEC('关闭原因','<p>'+E(r.closeReason)+'</p>');
  html+=SEC('处理记录',U.table(['时间','操作','经办人'],(r.history||[]).map(h=>[E(h.time),E(h.action),E(h.by)]),'mice-inquiry-history'));
  U.drawer('客户询价 · '+r.id,html,{readonly:!buttons.length,buttons,submit(v,intent,x){
   try{
    const current=S.get(id);if(current?.status!==r.status)throw Error('询价状态已变化，请重新查看');
    if(intent==='edit'){x.close();return caesarInquiryDrawer.openInquiry(current);}
    if(intent==='create'){if(current.status!=='处理中')throw Error('请先接单');x.close();return MiceProjects.edit(null,false,{...M.projectContext(current),returnUrl:url(id)});}
    if(intent==='closeInquiry'){x.close();return U.drawer('关闭询价',G(F('reason','关闭原因','客户暂不推进',{type:'textarea',full:true})),{buttons:[['确认关闭','close']],submit(v,_,y){S.close(id,v.reason);y.close();render();view(id);},onBack:()=>view(id),backLabel:'返回询价'});}
    if(intent==='accept')S.accept(id,v.planner,D.catalog);
    if(intent==='link')S.link(id,D.projects.find(p=>p.id===v.projectId));
    x.close();render();view(id);
   }catch(error){x.errors({_submit:error.message});}
  }});
 }
 function render(){
  const app=U.mount('单团项目');app.classList.add('mice-project-list','mice-inquiry-list');
  const rows=S.list().filter(r=>(!status||r.status===status)&&(!keyword||[r.id,r.customer,r.projectName,r.owner,r.planner,r.projectId].join(' ').includes(keyword)));
  U.render(app,U.listHead('客户询价',U.btn('返回项目','inquiry-projects')+U.btn('发起询价','inquiry-new',{},true))+'<form class="filter-card mice-filters"><input name="keyword" type="search" aria-label="询价／客户／人员" placeholder="询价编号／客户／人员" value="'+E(keyword)+'"><button class="btn btn-primary">查询</button>'+U.btn('重置','inquiry-reset')+'</form><section class="list-surface"><div class="project-list-tabs">'+['',...M.statuses].map(s=>'<button type="button" data-mice-action="inquiry-status" data-id="'+s+'" class="'+(status===s?'active':'')+'">'+(s||'全部')+'</button>').join('')+'</div>'+U.table(['询价／客户','状态','需求概要','交办人员','操作'],rows.map(r=>[U.lines(E(r.projectName||r.topic||'客户询价'),E(r.customer||'客户待补充'),E(r.id)),U.tag(r.status),U.lines(E(r.destination||'地点待定')+' · '+E(r.people||'待定')+'人',E(r.dateCertainty||'日期待定'),E(r.budgetType||'客户预算')+'：'+E(r.budget||'待确认')),U.lines('销售：'+E(r.owner||'待分配'),'计调：'+E(r.planner||'待分派'),E(r.executionCompany)),U.action(({草稿:'编辑',待承接:'接单',处理中:'处理'})[r.status]||'详情','inquiry-open',r.id)]),'mice-inquiry-table')+'<div class="mice-pagination">共 '+rows.length+' 条客户询价</div></section>');
  app.querySelector('form').onsubmit=e=>{e.preventDefault();keyword=new FormData(e.target).get('keyword').trim();render();};
 }
 Object.assign(U.actions,{'project-inquiries':show,'inquiry-projects':()=>{const u=new URL(location.href);u.searchParams.delete('view');u.searchParams.delete('inquiryId');history.replaceState(null,'',u);document.querySelector('#mice-app')?.classList.remove('mice-inquiry-list');MiceProjects.render();},'inquiry-new':()=>caesarInquiryDrawer.openInquiry({}),'inquiry-open':({id})=>S.get(id)?.status==='草稿'?caesarInquiryDrawer.openInquiry(S.get(id)):view(id),'inquiry-status':({id})=>{status=id;render();},'inquiry-reset':()=>{keyword='';status='';render();}});
 document.addEventListener('caesar:inquiry-changed',()=>{if(new URL(location.href).searchParams.get('view')==='inquiries')render();});
 window.MiceInquiries={show,render,view,store:S};
 U.ready(()=>{const q=new URL(location.href).searchParams;if(q.get('view')!=='inquiries')return;render();if(q.get('newInquiry')){let context={};try{context=JSON.parse(q.get('source')||'{}');}catch{}caesarInquiryDrawer.openInquiry(context);const u=new URL(location.href);u.searchParams.delete('newInquiry');u.searchParams.delete('source');history.replaceState(null,'',u);}else if(q.get('inquiryId'))view(q.get('inquiryId'));});
})();
