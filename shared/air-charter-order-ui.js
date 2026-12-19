/* 包机供票的四页签与名单导入；沿用机票订单的抽屉、表格和保存入口。 */
(function(root){'use strict';
root.createCharterOrderViews=function(h){
 const {C,M,esc,field,section,facts,button,linkbutton,amount}=h;
 let importFile='',importRows=[],reading=false,readToken=0;
 const cf=(label,key,value,type='text',values=null,extra='')=>field(label,key,value,type,values,extra).replace('data-field=','data-charter=');
 const select=(label,key,value,options,empty='请选择')=>cf(label,key,value,'text',[['',empty],...options]);
 const grid=body=>'<div class="ao-grid">'+body+'</div>';
 const empty=s=>'<p class="ao-muted">'+esc(s)+'</p>';
 const projectLink=o=>window.caesarAirCharterEnabled&&o.charterProjectId?'<a class="btn btn-secondary" href="air-charter-detail.html?id='+encodeURIComponent(o.charterProjectId)+'">查看包机项目</a>':'';
 const context=o=>[o.charterProject,o.legs.find(l=>l.charterMain)?.date,o.customer].filter(Boolean).join(' · ');
 function countText(o){const n=C.rosterStats(o);return '订购 '+(n.qty||'待填')+' 席 · 已提供 '+n.named+' 人'+(n.excess?' · 超出 '+n.excess+' 人':' · 待补 '+n.pending+' 人');}
 function source(o){
  const internal=o.charterUse==='内部团队供票',fromGroup=!C.manual(o),g=C.groups.find(g=>g.id===o.group),available=C.availableGroups(o);
  let html=section('供票用途','<div class="ao-source-modes" role="group" aria-label="供票用途">'+C.uses.map(use=>'<button type="button" class="ao-source-mode '+(o.charterUse===use?'is-active':'')+'" data-ao="charter-use" data-id="'+use+'" aria-pressed="'+(o.charterUse===use)+'"><strong>'+use+'</strong><span>'+({'内部团队供票':'引用内部团期和销售名单','外部客户分销':'同行或企业订位、分批提供名单','余位散卖':'使用公共余位，按客户建立供票单'}[use])+'</span></button>').join('')+'</div>');
  if(!internal)html+=section('结算客户',grid(cf('客户类型','customerType',o.customerType,'text',o.charterUse==='余位散卖'?['散客','企业','同行']:['同行','企业'])+(h.buyers?h.buyers.customerField(o,true):select('结算客户 *','customer',o.customer,o.customerType==='同行'?['环游同行旅行社','远行同业旅行社']:o.customerType==='企业'?['华远科技有限公司']:['张建国','李梅']))+cf('联系人','contact',o.contact)+cf('联系电话','contactPhone',o.contactPhone)));
  if(internal||o.charterUse==='外部客户分销'){
   html+=section('名单来源',(internal?grid(cf('选择方式','charterSourceMode',o.charterSourceMode,'text',['按团期','按销售订单'])):grid(cf('名单来源','charterRosterSource',o.charterRosterSource,'text',['客户提供名单','已有团队名单'])))+
    (fromGroup?(internal&&o.charterSourceMode==='按销售订单'?select('来源销售订单 *','sourceSale',o.sourceOrder,C.sales.filter(s=>available.some(g=>g.id===s.group)).map(s=>[s.id,s.id+' · '+C.groups.find(g=>g.id===s.group).name+' · '+s.people.length+'人'])):select('供票团队 *','group',o.group,available.map(g=>[g.id,g.name+' · '+g.id]),available.length?'请选择供票团队':'该客户暂无已有团队'))+(g?facts([['团期',g.name+' · '+g.id],['包机航期',o.legs.filter(l=>l.charterMain).map(l=>l.date).join(' 至 ')||'待核对'],['结算客户',g.customer],['产品部门',g.department||'外部分销']]):''):empty('在乘客名单页导入客户文件，或新增少量乘客。')));
   if(fromGroup&&g)html+=section('本次供票名单','<div class="ao-toolbar"><span>已选 '+o.sourceOrders.length+' 笔 · '+o.people.length+' 人</span></div><div class="table-wrap"><table class="ao-source-orders"><colgroup><col style="width:44px"><col><col style="width:160px"><col style="width:80px"></colgroup><thead><tr><th>选择</th><th>来源订单 / 乘客</th><th>客户</th><th>人数</th></tr></thead><tbody>'+C.sales.filter(s=>s.group===g.id&&(o.charterSourceMode!=='按销售订单'||s.id===o.sourceOrder)).map(s=>'<tr><td><input type="checkbox" data-charter-sale="'+s.id+'" aria-label="选择 '+s.id+'" '+(o.sourceOrders.includes(s.id)?'checked':'')+'></td><td><span class="ao-line">'+s.id+'</span><span class="ao-line ao-muted">'+esc(s.people.map(p=>p.name).join('、'))+'</span></td><td>'+esc(s.customer)+'</td><td>'+s.people.length+' 人</td></tr>').join('')+'</tbody></table></div>');
  }
  return html+section('经办信息',grid(field('经办人 *','operator',o.operator,'text',['孙丽','王芳','陈红'])+(internal?cf('联系人','contact',o.contact)+cf('联系电话','contactPhone',o.contactPhone):'')));
 }
 function supply(o){
  const db=C.projects(),p=C.project(o,db),f=C.flight(o,db),quotas=C.quotaOptions(o,db),q=o.charterSupply;
  let html=section('包机项目与航期',grid(select('包机项目 *','charterProjectId',o.charterProjectId,C.activeProjects(o,db).map(p=>[p.id,p.name+' · '+p.id]))+select('包机航次 *','charterFlightId',o.charterFlightId,C.activeFlights(o,p).map(f=>[f.id,f.date+' → '+f.returnDate+' · '+f.out+'/'+f.back])))+(p?facts([['包机协议',p.agreement],['承运航司',p.airline],['供票供应商',p.airline]]):''));
  if(o.charterFlightId&&!C.activeFlights(o,p).includes(f)){
   html+='<p class="ao-warning">'+esc((o.charterProject||'原包机')+' · '+o.charterFlightId)+' 已不可新订。原航段和名单保留，请重新选择可用航期。</p>';
  }else if(q&&!quotas.some(row=>row.key===o.charterQuota&&row.available>0)){
   const reason=q.validUntil<M.businessDay()?'已于 '+q.validUntil+' 截止':'当前不可用';
   html+='<p class="ao-warning">'+esc(q.label+reason)+'，原分配不能用于新订。请核对其他可用额度。</p>';
  }
  if(f){
   const stats=root.AirCharter.flightStats(p,f);
   html+=section('本单使用机位',facts([['本航次有效机位',stats.qty+' 席'],['公共余位',stats.public+' 席'],['已分配份额内未售',stats.unbooked+' 席']])+grid(cf('使用额度 *','charterQuota',o.charterQuota,'text',[['',quotas.some(q=>q.available>0)?'请选择本单使用额度':'暂无可用额度'],...quotas.filter(q=>q.available>0).map(q=>[q.key,q.label+' · 可用 '+q.available+' 席'])],quotas.some(q=>q.available>0)?'':'disabled')+cf('本单订购席位 *','bookedSeats',o.bookedSeats,'number',null,'min="1" step="1"'))+(q?facts([['来源',q.customer+' · '+q.label],['份额数量',q.qty+' 席'],['已有成交',q.used+' 席'],['选择时可用',q.available+' 席'],['可售范围',q.scope],['可售截止',q.validUntil]]):empty(quotas.some(q=>q.available>0)?'请选择本次使用的机位额度。':'本团已分配机位无可用余额，请先在包机项目核对分配。'))+projectLink(o));
   const terms=f.orderTerms||{};
   html+=section('名单及变更约定',facts([['名单截止',terms.rosterDeadline||'待确认'],['分批交名单',terms.partialRoster?'允许，按截止日补齐':'待确认'],['更名 / 退位条件',terms.changeRule||'待核对项目分销约定'],['约定依据',terms.basis||'待提供']]));
  }
  if(o.legs.length)html+=section('航班行程',o.legs.map((l,i)=>l.charterMain?'<div class="ao-flight-card"><div class="ao-flight-heading"><strong>航段 '+(i+1)+' · 包机航次带入</strong></div>'+facts([['航班',l.flight],['出发机场',(M.airports[l.from]?.[0]||'')+' '+l.from],['到达机场',(M.airports[l.to]?.[0]||'')+' '+l.to],['出发日期',l.date],['起飞时间',l.time||'项目未提供'],['舱位',l.cabin]])+'</div>':h.extraCard(o,l,i)).join('')+'<div class="ao-flight-footer">'+button('添加额外航段','team-add-leg')+linkbutton('前往乘客名单','edit-tab','乘客')+'</div>')+section('已有订座信息（选填）',grid(field('主要行程订座编号','bookingPnr',o.bookingPnr||'')+field('航司订单 / 确认编号','bookingAirlineNo',o.bookingAirlineNo||'')));
  return html;
 }
 function pricing(o){return section('本单供票报价',grid(cf('币种','currency',o.currency,'text',null,'readonly')+cf('报价方式','priceMode',o.priceMode,'text',['按席报价','整单报价'])+(o.priceMode==='按席报价'?cf('供票单价 *','unitPrice',o.unitPrice,'number',null,'min="0" step="0.01"')+cf('订购席位','qtyDisplay',o.bookedSeats,'text',null,'readonly'):cf(o.charterUse==='内部团队供票'?'本单内部供票价 *':'本单成交价 *','sale',o.sale,'number',null,'min="0" step="0.01"'))+cf('价格含税范围','taxScope',o.taxScope,'text',['含税','不含税，另行确认'])+field('额外服务金额','service',o.service,'number',null,'min="0" step="0.01"')+field('报价依据 *','priceBasis',o.priceBasis,'text',null,'placeholder="报价单号或客户确认依据"')+field('报价有效期','quoteUntil',o.quoteUntil,'date'))+'<div class="ao-calculation" id="charter-quote-total">供票金额 '+amount(o.sale===''?null:o.sale,o.currency)+' · 本单应收 '+amount(M.totals(o).sale,o.currency)+'</div>')+
  section('成本参考',facts([['采购成本分摊','待财务确认'],['参考毛利','待确认成本依据'],['项目采购',o.charterProject||'待选择包机项目']])+projectLink(o))+
  section('客户收款安排',grid((h.buyers?h.buyers.termsField(o):field('客户结算条件','terms',o.terms,'text',['现结','预付','账期']))+(o.charterUse==='内部团队供票'?field('内部供票方式','internalTerms',o.internalTerms,'text',['按团供票结算','月度内部结算']):''))+'<div class="ao-toolbar"><span id="ao-payment-plan-summary">本单应收 '+amount(M.totals(o).sale,o.currency)+' · 已安排 '+amount(o.installments.reduce((v,x)=>v+Number(x.amount||0),0),o.currency)+'</span>'+button('添加收款期次','add-installment')+'</div>'+o.installments.map((x,i)=>'<div class="ao-installment-row"><div class="ao-grid ao-grid-3">'+field('第'+(i+1)+'次收款日期','installments.'+i+'.date',x.date,'date')+field('收款金额','installments.'+i+'.amount',x.amount,'number',null,'min="0" step="0.01"')+linkbutton('删除','remove-installment',i)+'</div></div>').join('')+(o.installments.length?'':empty('可按客户约定添加定金、尾款日期及金额。')))+(o.id&&M.orderStage(o)!=='待办理'?section('本次修改依据',field('修改原因 / 依据 *','editReason',o.editReason||'')):'');}
 function entry(o,tab){return tab==='客户及来源'?source(o):tab==='行程与机位'?supply(o):tab==='乘客'?h.passengerTable(o):pricing(o);}
 function toolbar(o){return '<div class="ao-actions">'+(C.manual(o)?button('导入名单','charter-import')+button('新增乘客','entry-person-new','',true):linkbutton('查看名单来源','edit-tab','客户及来源'))+'</div>';}
 function overview(o){const q=o.charterSupply,terms=q?.terms||{};return section('供票来源与客户',facts([['供票用途',o.charterUse],['结算客户',o.customer],['团期',o.group||'—'],['来源销售订单',(o.sourceOrders||[]).join('、')||'客户提供名单'],['经办人',o.operator],['联系人',o.contact||'—']]))+section('包机航期与机位',facts([['包机项目',o.charterProject],['包机协议',o.agreement],['承运航司',o.carrier],['使用额度',q?.label||'待确认'],['额度来源',q?.customer||'待确认'],['订购席位',o.bookedSeats+' 席'],['已提供名单',o.people.length+' 人'],['待补名单',C.rosterStats(o).pending+' 人'],['名单截止',terms.rosterDeadline||'待确认'],['订座编号',o.bookingPnr||'未提供'],['航司订单 / 确认编号',o.bookingAirlineNo||'未提供']])+o.legs.map(l=>'<div class="ao-flight-card">'+facts([['航段',l.flight+' · '+l.date],['行程',l.from+' → '+l.to],['来源',l.charterMain?'包机航次':(l.carrier||'')+' / '+(l.supplier||'')],['乘坐人数',o.people.filter(p=>M.legHasPerson(l,p.id)).length+' 人']])+'</div>').join('')+projectLink(o))+section('报价与收款',facts([['报价方式',o.priceMode],['供票单价',o.priceMode==='按席报价'?amount(o.unitPrice,o.currency):'整单报价'],['本单供票金额',amount(o.sale===''?null:o.sale,o.currency)],['额外服务金额',amount(o.service,o.currency)],['本单应收',amount(M.totals(o).sale,o.currency)],['价格含税范围',o.taxScope],['价格依据',o.priceBasis],['客户结算条件',o.terms],['采购成本分摊','待财务确认'],['参考毛利','待确认成本依据']]));}
 function change(fn,message){const o=h.get();const apply=()=>{fn();h.dirty();h.edit();};if((o.people.length||o.charterSupply||o.sale!=='')&&message)h.confirm(message,apply);else apply();}
 function updateText(){const o=h.get();C.quote(o);const total=h.root.querySelector('#charter-quote-total');if(total)total.textContent='供票金额 '+amount(o.sale===''?null:o.sale,o.currency)+' · 本单应收 '+amount(M.totals(o).sale,o.currency);const summary=h.root.querySelector('#ao-payment-plan-summary');if(summary)summary.textContent='本单应收 '+amount(M.totals(o).sale,o.currency)+' · 已安排 '+amount(o.installments.reduce((v,x)=>v+Number(x.amount||0),0),o.currency);}
 function input(x){if(!h.get()?.charterVersion)return false;if(x.dataset.charter){if(x.tagName!=='SELECT'&&!x.readOnly){h.get()[x.dataset.charter]=x.value;h.dirty();updateText();}return true;}if(x.dataset.field==='service')queueMicrotask(updateText);return false;}
 function onChange(x){const o=h.get();if(x.id==='charter-roster-file'){if(x.files[0])readFile(x.files[0]);return true;}if(x.dataset.charterImport!==undefined){importRows[Number(x.dataset.charterImport)].selected=x.checked;renderImport();return true;}if(!o?.charterVersion)return false;
  if(x.dataset.charterSale){const ids=[...h.root.querySelectorAll('[data-charter-sale]:checked')].map(el=>el.dataset.charterSale);x.checked=!x.checked;change(()=>C.selectOrders(o,ids),'调整来源范围将更新名单和订购数量，并清空报价，确认继续？');return true;}
  const k=x.dataset.charter;if(!k)return false;
  // 单价、席数和联系人在 input 时已保存。失焦时重建表单会丢掉紧接着填写的价格依据。
  if(x.tagName!=='SELECT')return true;
  const v=x.value;x.value=(k==='sourceSale'?o.sourceOrder:o[k])??'';
  if(k==='customerType'||k==='customer'){change(()=>{const type=k==='customerType'?v:o.customerType;const next=M.copy(o);
    h.buyers?.reset(next);C.init(next,o.charterUse);next.customerType=type;
    if(k==='customer'&&h.buyers)h.buyers.select(next,v);else next.customer=k==='customer'?v:'';
    h.buyers?.reset(o);Object.assign(o,next);},'更换客户将清空原名单、机位和报价，确认继续？');}
  else if(k==='charterRosterSource'||k==='charterSourceMode'){change(()=>{C.clearSupply(o);Object.assign(o,{group:'',sourceOrder:'',sourceOrders:[],people:[],bookedSeats:'',[k]:v});},'切换名单来源将清空当前名单、机位和报价，确认继续？');}
  else if(k==='group'||k==='sourceSale'){change(()=>C.selectGroup(o,k==='group'?v:C.sales.find(s=>s.id===v)?.group||'',k==='sourceSale'?v:undefined),'更换团队将更新供票来源、名单及航期，并清空报价，确认继续？');}
  else if(k==='charterProjectId'||k==='charterFlightId'||k==='charterQuota'){change(()=>{if(k==='charterProjectId')C.selectProject(o,v);if(k==='charterFlightId')C.selectFlight(o,v);if(k==='charterQuota')C.selectQuota(o,v);},'调整包机航期或使用额度后须重新核对报价；现有名单保留，确认继续？');}
  else{if(k!=='qtyDisplay'&&k!=='currency')o[k]=v;C.quote(o);h.dirty();h.edit();}return true;
 }
 function renderImport(){
  const ready=importRows.filter(r=>r.status==='新增'),selected=ready.filter(r=>r.selected),duplicates=importRows.filter(r=>r.status==='重复').length,conflicts=importRows.filter(r=>r.status==='资料冲突'||r.status==='不可导入').length;
  h.open('导入乘客名单','<div class="ao-charter-context">'+esc(context(h.get()))+'</div><div class="ao-toolbar"><label class="ao-field"><span>选择名单文件（XLSX / CSV）</span><input id="charter-roster-file" type="file" accept=".xlsx,.csv"></label><div class="ao-actions">'+button('下载模板','charter-template')+'</div></div>'+empty(reading?'正在读取名单…':importFile||'请选择名单文件，读取后核对乘客资料。')+(importRows.length?'<div class="ao-toolbar"><span>可新增 '+ready.length+' 人 · 重复 '+duplicates+' 人 · 冲突 / 不可导入 '+conflicts+' 人</span><span>本次选择 '+selected.length+' 人</span></div><div class="table-wrap ao-charter-import-wrap"><table class="ao-charter-import-table"><colgroup><col style="width:44px"><col><col style="width:150px"><col style="width:92px"><col style="width:240px"></colgroup><thead><tr><th>选择</th><th>乘客</th><th>证件</th><th>结果</th><th>核对内容</th></tr></thead><tbody>'+importRows.map((r,i)=>'<tr><td><input type="checkbox" data-charter-import="'+i+'" aria-label="导入第'+r.row+'行 '+esc(r.p.name)+'" '+(r.selected?'checked':'')+' '+(r.status!=='新增'?'disabled':'')+'></td><td><span class="ao-line">'+esc(r.p.name||'姓名未填')+'</span><span class="ao-line ao-muted">'+esc(r.p.english||'英文名未提供')+'</span></td><td><span class="ao-line">'+esc(r.p.docType)+'</span><span class="ao-line ao-muted">'+esc(r.p.docNo||'证件号码待补')+'</span></td><td>'+esc(r.status)+'</td><td>'+esc(r.reason||'可加入本单')+'</td></tr>').join('')+'</tbody></table></div>':'') ,'<button type="button" class="btn btn-primary" data-ao="charter-import-apply" '+(!selected.length||reading?'disabled':'')+'>确认导入'+(selected.length?' '+selected.length+' 人':'')+'</button>');
  h.root.querySelector('#ao-layer .drawer-modal').classList.add('ao-charter-import-drawer');
 }
 async function readFile(file){const token=++readToken;importFile=file.name;reading=true;importRows=[];renderImport();try{const rows=await root.AirOrdersExcel.readRoster(file);if(token!==readToken||!h.root.querySelector('#ao-layer.show .ao-charter-import-drawer'))return;importRows=C.preview(h.get(),rows);reading=false;renderImport();}catch(e){if(token!==readToken||!h.root.querySelector('#ao-layer.show .ao-charter-import-drawer'))return;reading=false;renderImport();h.error(e.message);}}
 function action(a,id){const o=h.get();if(a==='charter-use'){if(o.charterUse!==id)change(()=>{h.buyers?.reset(o);C.init(o,id);},'切换供票用途将清空客户、名单、机位和报价，确认继续？');}
  if(a==='charter-roster-edit'){
   const back=new URLSearchParams(location.search).get('charterBack');
   location.href='air-order-edit.html?id='+encodeURIComponent(id)+'&mode=roster'+(back?'&charterBack='+encodeURIComponent(back):'');
  }
  if(a==='charter-import'){if(!C.manual(o))throw Error('请在来源团队维护名单');readToken++;importRows=[];importFile='';reading=false;renderImport();}
  if(a==='charter-template')root.AirOrdersExcel.download('包机乘客名单模板.xlsx',[],null,[C.importHeaders,C.importFields.map(()=> '')]).catch(h.error);
  if(a==='charter-import-apply'){const count=C.applyImport(o,importRows,importFile);h.dirty();h.close(true);h.edit();h.toast('已导入 '+count+' 位乘客，订购席位保持 '+o.bookedSeats+' 席');}
 }
 return {entry,toolbar,countText,overview,input,onChange,action,updateText};
};
})(window);
