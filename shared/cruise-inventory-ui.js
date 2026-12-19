(function(){
'use strict';
const M=window.CaesarCruiseInventory,R=window.CaesarCruiseResources,P=window.CaesarCruisePurchase;
const root=document.getElementById('cruiseInventoryPage');if(!root)return;
const kind=document.body.dataset.cruiseInventory,E=M.esc,F=M.money;
let s=M.read(),purchase=P.read(),tab='',filters={},view='列表',month='2026-11',layer,draft,form='',detailId='',detailTab='',priorFocus,preview=null;
const names={voyages:'航次管理',inventory:'库存管理',pools:'共享库存',transfers:'库存调拨',locks:'锁定释放'};
const ship=id=>R.ships.find(x=>x.id===id)||R.ships[0],route=id=>R.routes.find(x=>x.id===id)||R.routes[0],voyage=id=>s.voyages.find(x=>x.id===id),stock=id=>s.stocks.find(x=>x.id===id),product=id=>M.products.find(x=>x.id===id);
const opts=(rows,value)=>rows.map(x=>{const v=typeof x==='string'?x:x.value,t=typeof x==='string'?x:x.label;return `<option value="${E(v)}"${String(v)===String(value)?' selected':''}>${E(t)}</option>`;}).join('');
const btn=(a,t,id='',cls='crp-link')=>`<button type="button" class="${cls}" data-ci="${a}" data-id="${E(id)}">${E(t)}</button>`;
const link=(href,text,cls='crp-link')=>`<a class="${cls}" href="${E(href)}">${E(text)}</a>`;
const tag=(text)=>`<span class="crp-badge ${['已生效','已通过','在售','启用','完成'].includes(text)?'done':['已退回','截止','取消'].includes(text)?'warn':''}">${E(text)}</span>`;
const sub=t=>`<span class="crp-sub">${E(t)}</span>`;
const section=(title,body)=>`<section class="crp-section"><div class="drawer-section-head"><h3 class="drawer-section-title">${E(title)}</h3></div>${body}</section>`;
const field=(title,path,value,type='text',choices=null,wide=false)=>`<label class="crp-field${wide?' wide':''}"><span>${E(title)}</span>${choices?`<select data-f="${E(path)}">${opts(choices,value)}</select>`:type==='textarea'?`<textarea data-f="${E(path)}">${E(value)}</textarea>`:`<input data-f="${E(path)}" type="${type}" value="${E(value)}"${type==='number'?' min="0" step="any"':''}>`}</label>`;
const check=(label,path,value)=>`<label class="cvi-check"><input type="checkbox" data-f="${E(path)}"${value?' checked':''}>${E(label)}</label>`;
const grid=body=>`<div class="crp-grid">${body}</div>`;
const kv=rows=>'<dl class="crp-kv">'+rows.map(([k,v])=>`<div><dt>${E(k)}</dt><dd>${v??'—'}</dd></div>`).join('')+'</dl>';
const table=(heads,rows,widths=[],min=800)=>'<div class="crp-scroll"><table class="crp-table" style="min-width:'+min+'px"><colgroup>'+heads.map((h,i)=>'<col'+(widths[i]?' style="width:'+widths[i]+'px"':'')+'>').join('')+'</colgroup><thead><tr>'+heads.map(h=>'<th'+(h==='操作'?' class="crp-actions"':'')+'>'+h+'</th>').join('')+'</tr></thead><tbody>'+ (rows.length?rows.map((r,i)=>'<tr data-ci-row="'+i+'">'+r.map((c,j)=>'<td'+(heads[j]==='操作'?' class="crp-actions"':'')+'>'+c+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+heads.length+'" class="crp-empty">暂无匹配记录</td></tr>')+'</tbody></table></div>';
const tabs=(values,current,attr='tab')=>'<div class="crp-tabs" role="tablist">'+values.map(t=>`<button type="button" role="tab" aria-selected="${current===t}" class="${current===t?'active':''}" data-${attr}="${E(t)}">${E(kind==='voyages'&&attr==='tab'?M.stateLabel(t)||'全部':t||'全部')}</button>`).join('')+'</div>';
const history=rows=>rows.length?'<ol class="crp-history">'+rows.map(r=>`<li><time>${E(r.at)}</time><span>${E(r.text)}</span></li>`).join('')+'</ol>':'<div class="cvi-empty">暂无变更记录</div>';
const titleV=v=>`${ship(v.ship).name} · ${v.date}`;
const cabinLabel=st=>{
 const cabin=ship(voyage(st.voyage).ship).cabins.find(row=>row.code===st.code);
 return cabin?cabin.category+' '+st.code:st.code;
};
const stockLabel=st=>titleV(voyage(st.voyage))+' · '+cabinLabel(st);
const stockOptions=()=>s.stocks.filter(st=>['预售','在售'].includes(voyage(st.voyage).status)).map(st=>({value:st.id,label:stockLabel(st)+' / 可售'+M.count(s,st).available+'间'}));
const approvalLink=no=>link('../approval/approvals.html?view=todo&approvalNo='+encodeURIComponent(no),'审批');
function toast(t){document.querySelector('.cvi-toast')?.remove();const n=document.createElement('div');n.className='crp-toast cvi-toast';n.setAttribute('role','status');n.textContent=t;document.body.append(n);setTimeout(()=>n.remove(),3500);}
function error(e){const host=layer?.querySelector('.crp-body');if(!host)return toast(e.message||e);host.querySelector('.crp-error')?.remove();const n=document.createElement('div');n.className='crp-error';n.setAttribute('role','alert');n.textContent=e.message||e;host.prepend(n);host.scrollTop=0;}
function open(title,body,foot,small=false){if(!layer)priorFocus=document.activeElement;layer?.remove();layer=document.createElement('div');layer.className='crp-layer cvi-layer'+(small?' crp-confirm':'');layer.innerHTML=`<aside class="crp-drawer" role="dialog" aria-modal="true" aria-labelledby="cviTitle"><header class="crp-head"><h2 id="cviTitle">${E(title)}</h2>${btn('close','×','','crp-close')}</header><div class="crp-body">${body}</div><footer class="crp-foot">${foot||btn('close','关闭','','crp-btn')}</footer></aside>`;document.body.append(layer);root.inert=true;document.body.style.overflow='hidden';layer.querySelector('.crp-close').setAttribute('aria-label','关闭');layer.querySelector('.crp-close').focus();layer.addEventListener('change',handleChange);layer.addEventListener('input',handleInput);}
function close(){layer?.remove();layer=null;root.inert=false;document.body.style.overflow='';priorFocus?.focus();form='';draft=null;preview=null;}
function footer(action,label='保存'){return btn('close','取消','','crp-btn')+'<span class="crp-spacer"></span>'+btn(action,label,'','crp-btn primary');}
function sync(){if(!draft||!layer)return;layer.querySelectorAll('[data-f]').forEach(el=>{const path=el.dataset.f.split('.');let x=draft;for(const p of path.slice(0,-1))x=x[p];x[path.at(-1)]=el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''&&(['price-detail','settlement-price'].includes(form)||el.dataset.f==='singleSettlementDefault')?null:Number(el.value)):el.value;});}
function matches(v){return(!filters.q||[v.id,titleV(v),route(v.route).name].join(' ').toLowerCase().includes(filters.q.toLowerCase()))&&(!filters.ship||filters.ship===v.ship)&&(!filters.route||filters.route===v.route)&&(!filters.status||filters.status===v.status)&&(!filters.start||v.date>=filters.start)&&(!filters.end||v.date<=filters.end);}
function selectedVoyages(){return s.voyages.filter(matches).sort((a,b)=>a.date.localeCompare(b.date));}
function inventoryOwners(stock){return M.stockOwnership(stock,purchase);}
function shownOwners(stock){return inventoryOwners(stock).filter(owner=>!filters.signingCompany||owner.name===filters.signingCompany);}
function filteredStocks(){
 return s.stocks.filter(row=>matches(voyage(row.voyage))&&(!filters.code||row.code===filters.code)
  &&(!filters.signingCompany||shownOwners(row).length));
}
function inventoryCompanies(){return [...new Set(s.stocks.flatMap(st=>inventoryOwners(st).map(owner=>owner.name)))];}
function toolbar(){let html='';if(kind==='voyages')html=btn('new-voyage','新建航次','','crp-btn primary')+btn('toggle-view',view==='列表'?'日历视图':'列表视图','','crp-btn')+link('procurement-orders.html?view=orders','采购办理','crp-btn');if(kind==='inventory')html=btn('warning-rules','预警设置','','crp-btn')+btn('logs','变动日志','','crp-btn');if(kind==='transfers')html=btn('new-transfer','新建调拨','','crp-btn primary')+btn('batch-transfer','批量调拨','','crp-btn');if(kind==='locks')html=btn('new-lock','新建锁位','','crp-btn primary')+btn('lock-rules','锁位规则','','crp-btn')+btn('lock-logs','释放日志','','crp-btn');return html+btn('export','导出','','crp-btn');}
function filterBar(){const sel=(name,label,values)=>`<select data-filter="${name}" aria-label="${label}"><option value="">全部${label}</option>${opts(values,filters[name])}</select>`;return '<section class="crp-filter"><div class="crp-conditions"><input type="search" data-filter="q" aria-label="关键词" placeholder="航次编号／船只／线路" value="'+E(filters.q||'')+'">'+sel('ship','船只',R.ships.map(x=>({value:x.id,label:x.name})))+sel('route','线路',R.routes.map(x=>({value:x.id,label:x.name})))+(kind==='inventory'?sel('code','舱型',[...new Map(s.stocks.map(st=>[st.code,{value:st.code,label:cabinLabel(st)}])).values()])+sel('signingCompany','库存主体',inventoryCompanies()):'')+(kind==='voyages'?sel('status','航次状态',M.states.map(value=>({value,label:M.stateLabel(value)}))):'')+`<span class="cvi-date-range"><input type="date" data-filter="start" aria-label="出发起日" value="${E(filters.start||'')}"><span>至</span><input type="date" data-filter="end" aria-label="出发止日" value="${E(filters.end||'')}"></span>`+btn('search','搜索','','crp-btn')+btn('reset','重置','','crp-btn')+'</div><div class="crp-toolbar">'+toolbar()+'</div></section>';}
function voyageList(){const rows=selectedVoyages().filter(v=>!tab||v.status===tab);return tabs(['',...M.states],tab)+table(['船方航次／船只','线路／日期','总舱位／可售','关联产品',...(tab?[]:['状态']),'操作'],rows.map(v=>{const st=s.stocks.filter(x=>x.voyage===v.id),n=st.reduce((o,x)=>{const c=M.count(s,x);o.total+=c.total;o.available+=c.available;return o;},{total:0,available:0});return [E(v.id)+sub(ship(v.ship).name),E(route(v.route).name)+sub(v.date+' 至 '+v.back+' / '+v.days+'天'),n.total+' / '+n.available+' 间',v.products.length+' 个',...(tab?[]:[tag(M.stateLabel(v.status))]),'<div>'+btn('voyage-detail','详情',v.id)+(['预售','在售','截止'].includes(v.status)?btn('edit-voyage','编辑',v.id):'')+btn('voyage-price',['预售','在售','截止'].includes(v.status)?'调价':'价格',v.id)+more(v)+'</div>'];}),[215,235,130,95,...(tab?[]:[85]),230],1050);}
function more(v){const editable=['预售','在售','截止'].includes(v.status),acts=(editable?btn('batch-price','批量调价',v.id,'dropdown-item'):'')+btn('price-history','调价记录',v.id,'dropdown-item')+btn('copy-voyage','复制',v.id,'dropdown-item')+(M.nextStates(v).length?btn('status-voyage','状态管理',v.id,'dropdown-item'):'');return '<div class="dropdown table-action-more"><button type="button" class="crp-link table-more-toggle">更多</button><div class="dropdown-menu action-dropdown-menu">'+acts+'</div></div>';}
const inventoryViews=['按航次','按船只','按舱型','按日期'];
const viewName=(dimension,id)=>dimension==='按船只'?ship(id).name:id;
function dimensionKey(st,dimension){
 const v=voyage(st.voyage);
 if(dimension==='按船只')return v.ship;
 if(dimension==='按日期')return v.date;
 return st.code;
}
function stockQuantity(rows,field){return rows.reduce((total,row)=>total+M.count(s,row)[field],0);}
function quantityLabel(value){return value+' 间';}
function inventoryList(){
 const dimension=inventoryViews.includes(tab)?tab:'按航次',rows=filteredStocks(),heading=tabs(inventoryViews,dimension);
 if(dimension==='按航次')return heading+table(['航次／舱型','主体入库','舱型总间数','锁定','未付占用','已售未分房','已分房','航次可用','库存预警','操作'],rows.map(st=>{
  const counts=M.count(s,st),owners=shownOwners(st),received=owners.reduce((total,owner)=>total+owner.total,0);
  const source=owners.length?sub(owners.map(owner=>owner.name).join('／')):'';
  return [E(titleV(voyage(st.voyage)))+sub(cabinLabel(st)),received?quantityLabel(received)+source:'—',
   counts.total,counts.hold,counts.booked,counts.sold,counts.assigned,'<strong>'+counts.available+'</strong>',
   warningCell(st),btn('stock-detail','详情',st.id)];
 }),[215,135,85,65,80,88,75,88,105,80],1020);
 const groups=new Map();
 for(const row of rows){
  const id=dimensionKey(row,dimension);
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(row);
 }
 const primary=dimension.replace('按','');
 if(dimension==='按日期')return heading+table(['出发日期','航次数','总间数','当前占用','航次可用','超售／待协调','操作'],
  [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([id,group])=>inventoryGroupRow(dimension,id,group)),
  [200,100,100,100,100,100,100],800);
 return heading+table([primary,'航次数','总间数','当前占用','航次可用','超售／待协调','操作'],
  [...groups].map(([id,group])=>inventoryGroupRow(dimension,id,group)),[200,100,100,100,100,100,100],800);
}
function inventoryGroupRow(dimension,id,rows){
 const shortage=stockQuantity(rows,'over'),pending=stockQuantity(rows,'pending');
 return [E(viewName(dimension,id)),new Set(rows.map(st=>st.voyage)).size+' 个',
  ...['total','used','available'].map(field=>quantityLabel(stockQuantity(rows,field))),
  shortage?'<span class="cvi-danger">'+quantityLabel(shortage)+'</span>':pending?'待协调 '+quantityLabel(pending):'—',
  btn('group-stock','查看分布',id)];
}
function warningCell(st){
 const w=M.warning(s,st),pending=M.count(s,st).pending;
 if(w.startsWith('超售'))return '<span class="cvi-danger">'+E(w)+'</span>';
 if(pending)return '<span class="cvi-warning">待协调 '+quantityLabel(pending)+'</span>';
 return w?'<span class="cvi-warning">'+E(w)+'</span>':'—';
}
function poolsList(){
 const rows=selectedVoyages().filter(v=>v.products.length>0);
 return table(['船方航次／船只','出发／返航日期','关联产品','共享舱型','总间数','当前占用','航次可用','超售／待协调','操作'],rows.map(v=>{
  const stocks=s.stocks.filter(st=>st.voyage===v.id),shortage=stockQuantity(stocks,'over'),pending=stockQuantity(stocks,'pending');
  return [E(v.id)+sub(ship(v.ship).name),E(v.date)+sub('至 '+v.back),v.products.length+' 个',stocks.length+' 种',
   ...['total','used','available'].map(field=>quantityLabel(stockQuantity(stocks,field))),
   shortage?'<span class="cvi-danger">'+quantityLabel(shortage)+'</span>':pending?'待协调 '+quantityLabel(pending):'—',
   btn('pool-detail','详情',v.id)];
 }),[220,140,95,95,90,90,90,100,85],1005);
}
function transferList(){return tabs(['','待审批','已生效','已退回'],tab)+table(['调拨单','类型／原因','航次／明细','调拨间数',...(tab?[]:['状态']),'操作'],s.transfers.filter(t=>(!tab||t.status===tab)&&t.lines.some(l=>matches(voyage(stock(l.stock).voyage)))).map(t=>[E(t.id),E(t.type)+sub(t.reason),E(titleV(voyage(stock(t.lines[0].stock).voyage)))+sub(t.lines.length+'条明细'),t.lines.reduce((n,l)=>n+Number(l.quantity),0),...(tab?[]:[tag(t.status)]),'<div>'+btn('transfer-detail','详情',t.id)+(t.status==='待审批'?approvalLink(t.approvalNo):t.status==='已退回'?btn('retry-transfer','重提',t.id):'')+'</div>']),[160,240,240,110,...(tab?[]:[100]),140],900);}
function lockList(){return tabs(['','临时锁定','手动锁定','已释放','已取消'],tab)+table(['锁位单／用途','航次／舱型','客户／使用方','间数','到期时间',...(tab?[]:['状态']),'操作'],s.positions.filter(p=>['临时锁定','手动锁定','已释放','已取消'].includes(p.status)&&(!tab||p.status===tab)&&matches(voyage(stock(p.stock).voyage))).map(p=>[E(p.id)+sub(p.kind||p.reason),E(stockLabel(stock(p.stock))),E(p.customer)+sub(p.channel+' / '+p.origin),p.quantity,p.expires?E(new Date(p.expires).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'})):'手动释放',...(tab?[]:[tag(p.status)]),'<div>'+btn('lock-detail','详情',p.id)+(['临时锁定','手动锁定'].includes(p.status)?btn('release','释放',p.id):'')+'</div>']),[180,230,170,60,180,...(tab?[]:[90]),110],1050);}
function monthControls(){return '<div class="cvi-calendar-bar"><div>'+btn('period-prev','上一月','','crp-btn')+`<input type="month" aria-label="日历月份" data-month value="${month}">`+btn('period-next','下一月','','crp-btn')+'</div></div>';}
function calendarMonth(ym){const [y,m]=ym.split('-').map(Number),days=new Date(y,m,0).getDate(),offset=(new Date(y,m-1,1).getDay()+6)%7,vs=selectedVoyages().filter(v=>v.date.startsWith(ym)&&['预售','在售'].includes(v.status));let cells='';for(let i=0;i<offset;i++)cells+='<div class="cvi-day muted"></div>';for(let d=1;d<=days;d++){const date=ym+'-'+String(d).padStart(2,'0'),items=vs.filter(v=>v.date===date);cells+=`<div class="cvi-day${items.length?' has-voyage':''}"><span class="cvi-day-number">${d}</span><div class="cvi-day-items">${items.map(v=>btn('voyage-detail',ship(v.ship).name+' · '+v.days+'天',v.id,'cvi-event')+sub(route(v.route).name+' / '+v.status)).join('')}</div></div>`;}for(let i=(offset+days)%7;i>0&&i<7;i++)cells+='<div class="cvi-day muted"></div>';return `<section class="cvi-month"><div class="cvi-week">${['一','二','三','四','五','六','日'].map(x=>'<span>'+x+'</span>').join('')}</div><div class="cvi-days">${cells}</div></section>`;}
function calendarView(){return monthControls()+'<div class="cvi-calendars">'+calendarMonth(month)+'</div>';}

function render(){s=M.read();purchase=P.read();root.innerHTML=filterBar()+'<section class="crp-result">'+(kind==='voyages'?(view==='日历'?calendarView():voyageList()):kind==='inventory'?inventoryList():kind==='pools'?poolsList():kind==='transfers'?transferList():lockList())+'</section>';}
let voyageFormTitle='',voyageLinesChanged=false;
const voyageCanEdit=v=>!v||['预售','在售','截止'].includes(v.status);
const voyageContract=id=>P.voyageContractOptions(purchase).find(row=>row.id===id);
const voyageLineTotal=lines=>lines.reduce((total,row)=>total+Number(row.quantity||0),0);
function voyageLines(v){
 if(v.lines)return M.clone(v.lines);
 return s.stocks.filter(st=>st.voyage===v.id).map(st=>({
  code:st.code,category:ship(v.ship).cabins.find(cabin=>cabin.code===st.code)?.category||st.code,quantity:st.total
 }));
}
function shiftDates(date,days){
 const value=new Date(date+'T12:00:00Z');
 value.setUTCDate(value.getUTCDate()+days);
 return value.toISOString().slice(0,10);
}
function voyageForm(id,copy=false){
 const selected=id?voyage(id):null;
 form='voyage';
 voyageLinesChanged=false;
 draft=selected?{...M.clone(selected),lines:voyageLines(selected)}:{
  id:'',ship:'ideal',date:'2026-12-17',back:'2026-12-24',route:'west',contractId:'',
  source:'手动新建',reason:'船方新增排期确认（示例）',products:[],lines:[]
 };
 if(copy){
  draft={...draft,id:'',date:shiftDates(draft.date,7),back:shiftDates(draft.back,7),source:'手动新建',
   reason:'复制相似航次排期',history:[],status:'预售',lines:[]};
 }
 voyageFormTitle=copy?'复制航次':selected?(voyageCanEdit(selected)?'编辑航次':'关联采购合同'):'新建航次';
 renderVoyageForm();
}
function voyageCabinChoices(index){
 const assigned=new Set(draft.lines.filter((_,i)=>i!==index).map(line=>line.code));
 return ship(draft.ship).cabins.filter(cabin=>!assigned.has(cabin.code));
}
function voyageLineTable(contract){
 const withCost=contract?.type==='切舱';
 const headings=['舱型','采购间数',...(withCost?['计价类型','基础船票单价']:[]),'操作'];
 const rows=draft.lines.map((line,i)=>{
  const choices=voyageCabinChoices(i).map(cabin=>({value:cabin.code,label:cabin.category+' '+cabin.code}));
  if(!choices.some(cabin=>cabin.value===line.code))choices.unshift({value:line.code,label:line.category+' '+line.code});
  const basis=contract?.lines.find(row=>row.code===line.code);
  return [
   `<select aria-label="航次采购舱型" data-f="lines.${i}.code">${opts(choices,line.code)}</select>`,
   `<input aria-label="采购间数" data-voyage-line-quantity data-f="lines.${i}.quantity" type="number" min="0" step="1" value="${E(line.quantity)}">`,
   ...(withCost?[E(basis?.basis||'—'),basis?F(basis.price):'—']:[]),btn('remove-voyage-line','删除',i,'crp-link danger')
  ];
 });
 return table(headings,rows,[],withCost?660:460);
}
function renderVoyageForm(){
 const existing=draft.id?voyage(draft.id):null;
 const editable=voyageCanEdit(existing);
 const contract=voyageContract(draft.contractId);
 const allContracts=P.voyageContractOptions(purchase);
 const currentContract=contract||purchase.contracts.find(c=>c.id===draft.contractId);
 const contracts=allContracts.filter(c=>!existing||c.ship===draft.ship||c.id===draft.contractId);
 if(currentContract&&!contracts.some(c=>c.id===currentContract.id))contracts.push(currentContract);
 const contractField=field('关联采购合同','contractId',draft.contractId,'select',[
  {value:'',label:'待关联合同'},...contracts.map(c=>({
   value:c.id,label:[c.id,c.title,ship(c.ship).name,c.status].join(' · ')
  }))
 ]);
 const base=editable?grid(
  field('船只','ship',draft.ship,'select',R.ships.map(x=>({value:x.id,label:x.name})))+
  field('线路模板','route',draft.route,'select',R.routes.map(x=>({value:x.id,label:x.name})))+
  field('出发日期','date',draft.date,'date')+field('返航日期','back',draft.back,'date')+
  contractField+field('新建／调整依据','reason',draft.reason)
 ):kv([['船只',E(ship(draft.ship).name)],['出发日期',E(draft.date)],['返航日期',E(draft.back)]])+grid(contractField);
 const total=`<span class="crp-note" data-voyage-line-total>共 ${voyageLineTotal(draft.lines)} 间</span>`;
 const actions='<div class="crp-inline">'+btn('add-voyage-line','添加舱型','','crp-btn')
  +(contract?.type==='切舱'&&contract.lines.length?btn('apply-contract-lines','带入合同明细','','crp-btn'):'')+total+'</div>';
 const details=editable?section('采购明细',voyageLineTable(contract)+actions):'';
 open(voyageFormTitle,section('航次基本信息',base)+details
  +(editable?section('关联产品',productChecks(draft.products,draft.route)):''),
  footer('save-voyage'));
}
function productChecks(ids,routeId){
 const routeHasProducts=M.products.some(p=>p.route===routeId);
 const candidates=M.products.filter(p=>ids.includes(p.id)||(routeHasProducts?p.route===routeId:!p.route));
 return '<div class="cvi-options">'+candidates.map(p=>`<label class="cvi-check"><input type="checkbox" data-product="${E(p.id)}"${ids.includes(p.id)?' checked':''}>${E(p.name)}</label>`).join('')+'</div>';
}
function voyageProducts(v){
 return v.products.map(product).filter(Boolean).map(p=>{
  const params=new URLSearchParams({type:'cruise',voyage:v.id,cruiseProduct:p.id,date:v.date,
   ...(p.schedule?.includes(v.date.replaceAll('-',''))?{scheduleNo:p.schedule}:{}),product:p.name,from:'quote'});
  const scheduleLink=params.has('scheduleNo')
   ?link('../tour/schedules-detail.html?'+params.toString(),'邮轮团期')
   :link('../tour/schedules.html?view=voyage&voyage='+encodeURIComponent(v.id),'邮轮团期管理');
  const salesLink=['预售','在售'].includes(v.status)?link('../sales/booking.html?'+params.toString(),'销售预订'):'';
  const productLink=link('../product/product-schedules.html?type=cruise&productName='+encodeURIComponent(p.name)+'&cruiseProduct='+encodeURIComponent(p.id),'产品航次');
  return [E(p.name),E(p.origin),[productLink,scheduleLink,salesLink].filter(Boolean).join(' · ')];
 });
}
function voyageProcurement(v,stocks){
 const receipts=purchase.receipts.filter(r=>r.status==='已入库'&&stocks.some(st=>st.receipts.includes(r.id)));
 const ids=[...new Set([v.contractId,...receipts.map(r=>r.contractId)].filter(Boolean))];
 const manage=btn('edit-voyage',v.contractId?'编辑关联':'关联采购合同',v.id,'crp-btn');
 const contracts=table(['合同编号','采购名称','合同状态','操作'],ids.map(id=>{
  const c=purchase.contracts.find(row=>row.id===id);
  return [E(id),E(c?.title||'历史采购合同'),c?tag(c.status):'—',link('procurement-contracts.html?id='+encodeURIComponent(id),'合同详情')];
 }),[],600);
 const rows=voyageLines(v);
 return section('采购合同','<div class="cvi-section-actions">'+manage+'</div>'+
  (ids.length?contracts:'<div class="cvi-empty">未关联采购合同</div>'))+
  section('航次采购明细',table(['舱型','采购间数'],rows.map(row=>[E(row.category+' '+row.code),row.quantity+' 间']),[],400))+
  section('已入库记录',table(['入库单','船方确认','舱位','操作'],receipts.map(r=>[
   E(r.id),E(r.supplierRef),r.lines.reduce((n,row)=>n+row.accepted,0)+' 间',
   link('procurement-orders.html?receipt='+encodeURIComponent(r.id),'确认详情')
  ]),[],620));
}
function voyageBasic(v){
 const contract=purchase.contracts.find(row=>row.id===v.contractId);
 return section('基本信息',kv([
  ['船只',E(ship(v.ship).name)],['航次状态',tag(M.stateLabel(v.status))],['出发日期',E(v.date)],
  ['返航日期',E(v.back)],['天数',v.days+' 天'],
  ['关联采购合同',contract?link('procurement-contracts.html?id='+encodeURIComponent(contract.id),contract.id+' · '+contract.status):'未关联'],
  ['建立方式',E(v.source)],['确认依据',E(v.reason)]
 ]))+
 section('履约办理','<div class="cvi-options">'+
  link('../tour/schedules.html?view=voyage&voyage='+encodeURIComponent(v.id),'邮轮团期管理')+
  link('room-assignments.html?voyage='+encodeURIComponent(v.id),'房号管理')+
  link('passenger-manifests.html?voyage='+encodeURIComponent(v.id),'航次名单')+'</div>')+
 section('状态记录',history(v.history));
}
function voyageDetail(id,t='基本信息'){detailId=id;detailTab=t;form='voyage-detail';const v=voyage(id),ss=s.stocks.filter(st=>st.voyage===id);let body='';if(t==='基本信息')body=voyageBasic(v);
 if(t==='行程信息')body=table(['天数','港口','抵达','离港','行程'],route(v.route).days.map((d,i)=>[i+1,E(R.portName(d.port)),E(d.arrival||'—'),E(d.departure||'—'),E(d.text)]),[60,170,80,80,350],740);
 if(t==='库存信息')body=stockSummary(ss);
 if(t==='关联产品')body='<div class="cvi-section-actions">'+btn('attach-products','关联产品',id,'crp-btn')+'</div>'+table(['产品','出发地','团期与销售'],voyageProducts(v),[330,110,260],700);
 if(t==='订单列表'){
  const stocks=new Set(ss.map(row=>row.id));
  const positions=s.positions.filter(row=>stocks.has(row.stock)&&row.order&&(M.active.includes(row.status)||row.status==='待协调'));
  body=table(['订单号','客户','舱型／间数','占用状态'],positions.map(row=>[
   orderLink(row.order),E(row.customer),E(stock(row.stock).code)+' / '+quantityLabel(row.quantity),tag(row.status)
  ]),[220,150,130,125],625);
 }
 if(t==='采购合同溯源')body=voyageProcurement(v,ss);
 open('航次详情',`<div class="cvi-object"><strong>${E(v.id)}</strong><span>${E(titleV(v))}</span></div>`+tabs(['基本信息','行程信息','库存信息','关联产品','订单列表','采购合同溯源'],t,'detail-tab')+'<div class="cvi-tab-content">'+body+'</div>');}
function stockSummary(rows){
 return table(['舱型／航次','总间数','锁定','未付','已售','已分房','航次可用','超售／待协调','操作'],rows.map(st=>{
  const n=M.count(s,st);
  return [E(cabinLabel(st))+sub(titleV(voyage(st.voyage))),n.total,n.hold,n.booked,n.sold,n.assigned,n.available,
   n.over?'<span class="cvi-danger">'+quantityLabel(n.over)+'</span>':n.pending?quantityLabel(n.pending):'—',btn('stock-detail','详情',st.id)];
 }),[195,70,57,57,60,70,78,104,70],760);
}
function productUsage(v,stocks){
 const codes=stocks.length+' 种';
 return table(['关联产品','共享舱型','已占用','待协调'],v.products.map(id=>{
  const occupied=stocks.reduce((total,row)=>total+M.used(s,row.id,'product',id),0);
  const pending=s.positions.filter(p=>p.product===id&&p.status==='待协调'&&stocks.some(st=>st.id===p.stock))
   .reduce((total,row)=>total+Number(row.quantity),0);
  return [E(product(id)?.name||id),codes,quantityLabel(occupied),quantityLabel(pending)];
 }),[330,100,95,95],620);
}
function orderLink(order){return order?link('../sales/orders-detail.html?orderNo='+encodeURIComponent(order),order):'—';}
function stockPositions(st){
 return s.positions.filter(p=>p.stock===st.id);
}
function stockDetail(id,t='占用明细'){
 s=M.read();
 detailId=id;detailTab=t;form='stock-detail';
 const st=stock(id),v=voyage(st.voyage),n=M.count(s,st),records=(s.dispositions||[]).filter(row=>row.stock===id);
 const showOversell=n.over||n.pending||records.length;
 let body='';
 if(t==='占用明细'){
  body=table(['占用单／订单','使用方','间数','状态','锁位／释放依据'],stockPositions(st).map(p=>[
   p.order?orderLink(p.order):E(p.id),
   p.dedicated?'指定订单订舱'+sub(p.order||'归属订单待关联'):E(product(p.product)?.name||p.product)+sub([p.channel,p.origin].filter(Boolean).join(' / ')),
   p.quantity,tag(p.status),E(p.history.at(-1)?.text||p.reason)
  ]),[180,220,60,100,180],740);
 }
 if(t==='关联产品')body=productUsage(v,[st]);
 if(t==='入库归属'){
  const owners=inventoryOwners(st);
  body=owners.length?owners.map(owner=>section(owner.name+' · '+quantityLabel(owner.total),table(['入库单','采购合同','入库间数'],owner.receipts.map(row=>[
   link('procurement-orders.html?receipt='+encodeURIComponent(row.id),row.id),
   link('procurement-contracts.html?id='+encodeURIComponent(row.contractId),row.contractId),quantityLabel(row.quantity)
  ]),[240,240,110],590))).join(''):'<div class="cvi-empty">暂无入库确认记录</div>';
 }
 if(t==='超售处理')body=oversellBody(st,n,records);
 if(t==='变动记录')body=history(s.logs.filter(l=>l.object===id||l.object===st.voyage));
 const stockFacts=[['总间数',quantityLabel(n.total)],['航次可用',quantityLabel(n.available)],['当前占用',quantityLabel(n.used)],
  ['库存预警',warningCell(st)],['航次状态',E(M.stateLabel(v.status))]];
 if(st.plannedQuantity!=null)stockFacts.push(['已确认入库',quantityLabel(st.confirmedQuantity??0)]);
 if(n.pending)stockFacts.push(['待协调',quantityLabel(n.pending)]);
 const nav=['占用明细','入库归属','关联产品',...(showOversell?['超售处理']:[]),'变动记录'];
 open('舱位库存详情',section(stockLabel(st),kv(stockFacts))+tabs(nav,t,'stock-tab')+'<div class="cvi-tab-content">'+body+'</div>',
  btn('close','关闭','','crp-btn')+'<span class="crp-spacer"></span>'+btn('price-detail','舱位价格',st.id,'crp-btn'));
}
function oversellBody(st,counts,records){
 const pending=stockPositions(st).filter(p=>p.status==='待协调');
 const actions=counts.over||counts.pending?'<div class="cvi-section-actions">'+btn('new-disposition','登记处理',st.id,'crp-btn')+'</div>':'';
 const orders=pending.length?section('待协调订单',table(['订单','产品','待协调间数'],pending.map(p=>[
  orderLink(p.order),E(product(p.product)?.name||p.product),quantityLabel(p.quantity)
 ]),[220,290,110],620)):'';
 return orders+section('处理记录',actions+table(['登记时间','处理方式','订单','处理说明'],records.map(row=>[
  E(row.at),E(row.way),orderLink(row.order),E(row.note||'—')
 ]),[160,125,185,245],715));
}
function dispositionForm(id){
 const st=stock(id),positions=stockPositions(st).filter(p=>p.order&&(p.status==='待协调'||M.active.includes(p.status)));
 const pending=positions.find(p=>p.status==='待协调');
 const orders=[...new Set(positions.map(p=>p.order))];
 form='disposition';
 draft={stock:id,way:M.dispositionWays[0],order:pending?.order||orders[0]||'',note:''};
 open('登记超售处理',section(stockLabel(st),grid(field('处理方式','way',draft.way,'select',M.dispositionWays)
  +field('关联订单','order',draft.order,'select',['',...orders])+field('处理说明','note',draft.note,'textarea',null,true))),
  btn('back-oversell','取消',id,'crp-btn')+'<span class="crp-spacer"></span>'+btn('save-disposition','保存处理记录','','crp-btn primary'));
}
function poolDetail(id){
 const v=voyage(id),stocks=s.stocks.filter(st=>st.voyage===id);
 form='pool-detail';
 open('共享库存详情',section(titleV(v),kv([['航次编号',E(v.id)],['出发／返航',E(v.date+' 至 '+v.back)],
  ['共享产品',v.products.length+' 个'],['共享舱型',stocks.length+' 种'],['航次总间数',quantityLabel(stockQuantity(stocks,'total'))]]))
  +section('航次舱位余量',stockSummary(stocks))+section('关联产品',productUsage(v,stocks)),
  btn('close','关闭','','crp-btn')+'<span class="crp-spacer"></span>'
  +link('procurement-orders.html?id='+encodeURIComponent(v.id)+'&tab=products','航次关联产品','crp-btn'));
}
function rulesForm(lock){form='rules';draft=M.clone(s.rules);open(lock?'锁位规则':'库存预警设置',grid(lock?field('临时锁位时长','minutes',draft.minutes,'select',[{value:15,label:'15分钟'},{value:30,label:'30分钟'}])+check('到期自动释放临时锁位','autoRelease',draft.autoRelease):field('紧张阈值：可售低于（%）','tight',draft.tight,'number')+check('启用售罄预警','soldout',draft.soldout)+check('启用超售预警','oversold',draft.oversold)),footer('save-rules'));}
function lockForm(){form='lock';const st=s.stocks.find(st=>st.voyage===s.voyages[0].id&&st.code==='BA')||s.stocks[0];draft={stock:st.id,kind:'临时锁位',minutes:s.rules.minutes,quantity:1,customer:'张建国',channel:'B2C',product:'BJ',origin:'北京',reason:'销售预订占位'};renderLockForm();}
function renderLockForm(){const selected=stock(draft.stock),a=M.availability(s,selected,draft);open('新建锁位',section('舱位与用途',grid(field('航次／舱型','stock',draft.stock,'select',stockOptions())+field('锁位用途','kind',draft.kind,'select',['临时锁位','VIP客户预留','团客预留','同业大客户预留'])+field('锁定间数','quantity',draft.quantity,'number')+(draft.kind==='临时锁位'?field('锁位时长','minutes',draft.minutes,'select',[{value:15,label:'15分钟'},{value:30,label:'30分钟'}]):'')+field('客户／团体','customer',draft.customer)+field('渠道','channel',draft.channel,'select',M.channels)+field('使用产品','product',draft.product,'select',M.products.map(p=>({value:p.id,label:p.name})))+field('出发地','origin',draft.origin,'select',M.origins)+field('锁位依据','reason',draft.reason)))+section('航次共享余量',kv([['可锁定间数',quantityLabel(a.physical)]])),footer('save-lock','确认锁定'));}
function lockDetail(id){const p=s.positions.find(x=>x.id===id);open('锁位详情',section(p.id,kv([['航次舱型',E(stockLabel(stock(p.stock)))],['状态',tag(p.status)],['锁定间数',p.quantity+'间'],['客户',E(p.customer)],['使用方',E(p.channel+' / '+p.origin)],['到期时间',p.expires?E(new Date(p.expires).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'})):'手动释放']]))+section('处理记录',history(p.history.concat(s.logs.filter(l=>l.text.includes(p.id))))));}
function transferForm(id,batch=false){form='transfer';const orig=id?s.transfers.find(x=>x.id===id):null;draft=orig?{...M.clone(orig),id:''}:{id:'',type:'渠道间调拨',reason:'调整本航次销售预留量',difference:'免费替代，不改变原订单成交金额',guestConfirmed:true,supplierConfirmed:true,lines:[{stock:s.stocks[0].id,from:'B2C',to:'B2B',quantity:1}]};if(batch&&!id)draft.lines.push({stock:s.stocks[1].id,from:'B2C',to:'B2B',quantity:1});renderTransferForm();}
function transferChoices(){return draft.type==='产品间调拨'?M.products.map(p=>({value:p.id,label:p.name})):draft.type==='出发地间调拨'?M.origins:M.channels;}
function renderTransferForm(){const alternative=draft.type==='舱型替代';let body=section('调拨依据',grid(field('调拨类型','type',draft.type,'select',['渠道间调拨','产品间调拨','出发地间调拨','舱型替代'])+field('调拨原因','reason',draft.reason)));body+=section('调拨明细',draft.lines.map((l,i)=>{const target=s.stocks.filter(st=>st.voyage===stock(l.stock).voyage&&st.id!==l.stock);return '<div class="cvi-transfer-line">'+grid(field('航次／舱型','lines.'+i+'.stock',l.stock,'select',stockOptions())+field('调拨间数','lines.'+i+'.quantity',l.quantity,'number')+(alternative?field('原订单占用','lines.'+i+'.position',l.position,'select',s.positions.filter(p=>p.stock===l.stock&&['订单占用','已售'].includes(p.status)).map(p=>({value:p.id,label:p.order+' / '+p.quantity+'间'})))+field('实际交付舱型','lines.'+i+'.targetStock',l.targetStock,'select',target.map(st=>({value:st.id,label:st.code+' / 可售'+M.count(s,st).available+'间'}))):field('调出方','lines.'+i+'.from',l.from,'select',transferChoices())+field('调入方','lines.'+i+'.to',l.to,'select',transferChoices())))+'<div class="cvi-line-remove">'+btn('remove-transfer-line','删除本行',i)+'</div></div>';}).join('')+'<div class="crp-inline">'+btn('add-transfer-line','添加调拨明细','','crp-btn')+'</div>');if(alternative)body+=section('替代确认',grid(check('客人已同意实际交付舱型','guestConfirmed',draft.guestConfirmed)+check('船方已确认可交付','supplierConfirmed',draft.supplierConfirmed)+field('补差约定','difference',draft.difference,'textarea',null,true)));open('申请库存调拨',body,footer('submit-transfer','提交审批'));}
function transferDetail(id){const t=s.transfers.find(x=>x.id===id);open('调拨详情',section(t.id,kv([['调拨类型',E(t.type)],['状态',tag(t.status)],['调整原因',E(t.reason)],['审批单',approvalLink(t.approvalNo)]]))+section('明细',table(['航次／舱型','调出／原占用','调入／实际舱型','间数'],t.lines.map(l=>[E(stockLabel(stock(l.stock))),E(product(l.from)?.name||l.from||l.position),E(product(l.to)?.name||l.to||stock(l.targetStock)?.code),l.quantity]),[280,180,180,70],710))+(t.type==='舱型替代'?section('客人及船方确认',kv([['客人确认',t.guestConfirmed?'已确认':'未确认'],['船方确认',t.supplierConfirmed?'已确认':'未确认'],['补差约定',E(t.difference)]])):'')+section('审批记录',history(t.history)));}
const priceLabels={adult:'成人价（第一、第二人）',thirdAdult:'第三人成人',thirdChild:'第三人儿童',fourthAdult:'第四人成人',fourthChild:'第四人儿童',single:'单房差',singleSettlement:'单房差结算价',port:'港务税',service:'服务费'};
function voyagePrice(id){const v=voyage(id),st=s.stocks.find(st=>st.voyage===id);if(!st){form='price-empty';open('航次价格',section(titleV(v),'<div class="cvi-empty">本航次尚无已入库舱型</div>'));return;}priceDetail(st.id);}
function priceHistory(id){s=M.read();detailId=id;form='price-history';const requests=s.priceRequests.filter(r=>r.rows.some(l=>stock(l.stock)?.voyage===id));open('调价记录',section(titleV(voyage(id)),table(['调价单／规则','适用明细','状态','操作'],requests.map(r=>[E(r.id)+sub(r.rule),r.rows.filter(l=>stock(l.stock)?.voyage===id).length+' 条',tag(r.status),btn('price-request-detail','详情',r.id)+(r.status==='待审批'?approvalLink(r.approvalNo):r.status==='已退回'&&r.rows.every(row=>row.settlement||row.charter||row.channel==='B2C零售价')&&['预售','在售','截止'].includes(voyage(id).status)?btn('retry-price','重提',r.id):'')]),[0,90,90,150],0)));}
function priceDetail(id){form='price-detail';detailId=id;const st=stock(id),channel='B2C零售价';draft={stock:id,channel,price:M.normalizePrice(st.prices[channel]),reason:'航次价格更新'};renderPriceDetail();}
function renderPriceDetail(){
 const st=stock(draft.stock), p=draft.price, v=voyage(st.voyage), capacity=M.priceCapacity(st,s);
 const editable=['预售','在售','截止'].includes(v.status);
 const scope=grid(field('舱型','stock',st.id,'select',s.stocks.filter(x=>x.voyage===st.voyage).map(x=>({value:x.id,label:x.code})))
  +field('币种','price.currency',p.currency,'select',['CNY','USD','EUR','HKD']));
 const applicable=k=>!((capacity<3&&k.startsWith('third'))||(capacity<4&&k.startsWith('fourth')));
 const inputs=Object.entries(priceLabels).filter(([k])=>!['port','service'].includes(k)&&applicable(k)).map(([k,label])=>field(label,'price.'+k,p[k]??'','number')).join('');
 const age=capacity>2?field('儿童最小月龄','price.childMinMonths',p.childMinMonths,'number')+field('儿童最大月龄','price.childMaxMonths',p.childMaxMonths,'number'):'';
 const fees=grid(field('港务税（选填）','price.port',p.port??'','number')+field('服务费（选填）','price.service',p.service??'','number')+field('调价原因','reason',draft.reason,'textarea',null,true));
 const foot=btn('close','关闭','','crp-btn')+'<span class="crp-spacer"></span>'+btn('settlement-prices','门店与渠道结算价',st.id,'crp-btn')+btn('export-prices','导出外卖价',st.voyage,'crp-btn')
  +(editable?btn('submit-price-detail','提交审批','','crp-btn primary'):'');
 open(editable?'航次调价':'航次价格',section(stockLabel(st)+(st.priceReady&&!st.priceReady[draft.channel]?' · 售价待确认':''),scope)+section('统一外卖价',grid(inputs+age))+section('附加费用',fees)+section('变更历史',history(s.logs.filter(l=>l.object===st.id&&l.type==='价格生效'))),foot);
 if(!editable)layer.querySelectorAll('[data-f]').forEach(el=>{if(!['stock','channel'].includes(el.dataset.f))el.disabled=true;});
}
const settlementPeriod=rule=>rule.start+(rule.end?' 至 '+rule.end:' 起');
const settlementAmounts=rule=>Object.entries(rule.rates).map(([key,value])=>E(M.settlementFields[key])+' ¥'+F(value)).concat(E(M.rebateLabel(rule.rebate))).join('<br>');
function settlementPrices(stockId,preset,reason){
 s=M.read();form='settlement-price';detailId=stockId;
 draft={stock:stockId,id:preset?.id||'',audience:preset?.audience||'store',specific:!!preset?.target,target:preset?.target||'',
  start:preset?.start||M.stamp().slice(0,10),end:preset?.end||'',rates:{...preset?.rates},rebateRate:preset?.rebate?.rate??'',rebateBasis:preset?.rebate?.basis||'',reason:reason||''};
 renderSettlementPrices();
}
function renderSettlementPrices(){
 const st=stock(draft.stock),v=voyage(st.voyage),editable=['预售','在售','截止'].includes(v.status);
 const today=M.stamp().slice(0,10);
 const current=section('已批准结算价',table(['适用对象','有效期','成人结算价','单房差结算价','返点','使用状态','操作'],
  (st.settlementRules||[]).map(rule=>[E(M.ruleLabel(rule)),E(settlementPeriod(rule)),'¥'+F(rule.rates.adult),'¥'+F(rule.rates.singleSettlement),E(M.rebateLabel(rule.rebate)),
   E(rule.start>today?'未到生效日':rule.end&&rule.end<today?'已到期':'生效中'),editable?btn('settlement-price-edit','编辑',rule.id):'—']),[0,146,100,112,145,90,58],805));
 const targetLabel=draft.audience==='store'?'指定门店名称':'指定渠道名称';
 const editor=editable?section(draft.id?'修改结算价':'新增结算价',grid(field('结算对象','audience',draft.audience,'select',[
  {value:'store',label:'门店'},{value:'channel',label:'渠道'}])+check('指定门店或渠道','specific',draft.specific)+
  (draft.specific?field(targetLabel,'target',draft.target):'')+field('生效日期','start',draft.start,'date')+field('到期日期（选填）','end',draft.end,'date'))+
  (draft.specific?'<p class="crp-note">使用订单中的'+(draft.audience==='store'?'归属门店名称。':'分销商、OTA 平台或具体渠道名称。')+'</p>':'')+
  grid(M.settlementKeys(M.priceCapacity(st,s)).map(key=>field(M.settlementFields[key],'rates.'+key,draft.rates[key]??'','number')).join('')+
  field('返点比例（%，选填）','rebateRate',draft.rebateRate,'number')+
  field('返点扣除基数','rebateBasis',draft.rebateBasis,'select',[{value:'',label:'请选择基数'},...Object.entries(M.settlementRebateBases).map(([value,label])=>({value,label}))])+
  field('调价原因','reason',draft.reason,'textarea',null,true))):'';
 open('门店与渠道结算价',grid(field('航次／舱型','stock',st.id,'select',s.stocks.filter(item=>item.voyage===v.id)
  .map(item=>({value:item.id,label:stockLabel(item)}))))+current+
  section('包船梯度价',E(M.charterText(M.charterRate(st.id,M.charterDay,s)))+(s.priceRequests.find(r=>r.status==='待审批'&&r.rows.some(l=>l.stock===st.id&&l.charter))?'　调价待审批':''))+editor,
  '<a class="crp-btn" href="../channel/pricing.html?stock='+encodeURIComponent(st.id)+'&amp;mode='+(editable?'edit':'view')+'">包船梯度价</a>'+btn('price-detail','返回航次价格',st.id,'crp-btn')+'<span class="crp-spacer"></span>'+
  ((st.settlementRules||[]).length?btn('export-settlement-prices','导出结算价',st.voyage,'crp-btn'):'')+
  (editable&&draft.id?btn('settlement-prices','新增结算价',st.id,'crp-btn'):'')+(editable?btn('submit-settlement-price','提交审批','','crp-btn primary'):''));
}
function batchPrice(id){const v=voyage(id);if(!v||!['预售','在售','截止'].includes(v.status))return toast('当前航次只可查看价格');form='batch-price';preview=null;draft={voyages:[id],rule:'季节价',season:'旺季',ship:'',code:'',start:v.date,end:v.date,channel:M.priceChannels[0],asOf:'2026-10-24',days:30,pricingVersion:2,field:'adult',mode:'指定价格',value:29800,singleSettlementDefault:null,reason:'航次报价调整'};renderBatchPrice();}
function priceVoyageChoices(){return '<div class="cvi-price-voyages">'+s.voyages.filter(v=>['预售','在售','截止'].includes(v.status)&&s.stocks.some(st=>st.voyage===v.id)).map(v=>`<label class="cvi-check"><input type="checkbox" data-price-voyage="${E(v.id)}"${draft.voyages.includes(v.id)?' checked':''}><span>${E(v.id)} · ${E(titleV(v))}</span></label>`).join('')+'</div>';}
function renderBatchPrice(){let body=section('本次航次',priceVoyageChoices())+section('适用范围',grid(field('船只','ship',draft.ship,'select',[{value:'',label:'全部船只'},...R.ships.map(x=>({value:x.id,label:x.name}))])+field('舱型','code',draft.code,'select',[{value:'',label:'全部舱型'},...[...new Set(s.stocks.map(st=>st.code))]])+field('出发起日','start',draft.start,'date')+field('出发止日','end',draft.end,'date')+field('票价项目','field',draft.field,'select',Object.entries(priceLabels).filter(([value])=>value!=='singleSettlement').map(([value,label])=>({value,label})))));body+=section('价格规则',grid(field('规则类型','rule',draft.rule,'select',['季节价','早鸟价','尾单价','节假日加价'])+(draft.rule==='季节价'?field('季节','season',draft.season,'select',['旺季','平季','淡季']):'')+(['早鸟价','尾单价'].includes(draft.rule)?field('报价日期','asOf',draft.asOf,'date')+field(draft.rule==='早鸟价'?'至少提前天数':'出发前最多天数','days',draft.days,'number'):'')+field('调整方式','mode',draft.mode,'select',['指定价格','折扣','加价'])+field(draft.mode==='折扣'?'折扣后比例（%）':'金额','value',draft.value,'number')+field('补录缺失的单房差结算价','singleSettlementDefault',draft.singleSettlementDefault??'','number')+field('调整原因','reason',draft.reason,'textarea',null,true)));if(preview)body+=section('价格预览',priceRows(preview));open('批量调价',body,btn('close','取消','','crp-btn')+'<span class="crp-spacer"></span>'+btn('preview-price','预览价格','','crp-btn')+btn('submit-price','提交审批','','crp-btn primary'));}
function priceRows(rows){
 return '<div class="cvi-price-preview">'+table(['航次／舱型','渠道','调整前','调整后'],rows.map(l=>{
  if(l.charter)return [E(stockLabel(stock(l.stock))),E(l.channel),E(M.charterText(l.before)),E(M.charterText(l.after))];
  if(l.settlement){
   const describe=rule=>rule?E(M.ruleLabel(rule))+'<br>'+E(settlementPeriod(rule))+'<br>'+settlementAmounts(rule):'—';
   return [E(stockLabel(stock(l.stock))),E(l.channel),describe(l.before),describe(l.after)];
  }
  const before=M.normalizePrice(l.before),after=M.normalizePrice(l.after);
  const changed=Object.keys(priceLabels).filter(k=>before[k]!==after[k]);
  const list=price=>changed.map(k=>E(priceLabels[k])+' '+(price[k]==null?'待维护':'¥'+F(price[k]))).join('<br>')||'金额未调整';
  return [E(stockLabel(stock(l.stock))),E(l.channel),list(before),list(after)];
 }),[0,110,180,180],710)+'</div>';
}
function priceRequestDetail(id){form='price-request-detail';const r=s.priceRequests.find(x=>x.id===id);open('调价详情',section(r.id,kv([['价格规则',E(r.rule)],['审批状态',tag(r.status)],['调整原因',E(r.reason)],['审批单',approvalLink(r.approvalNo)]]))+section('变更明细',priceRows(r.rows))+section('审批记录',history(r.history)));}



function logDrawer(locks=false){open(locks?'锁定释放日志':'库存变动日志',table(['时间','类型','航次／单据','变动内容'],s.logs.filter(l=>!locks||['库存锁定','库存释放','到期释放'].includes(l.type)).map(l=>[E(l.at),E(l.type),E(l.object),E(l.text)]),[160,110,240,390],900));}
function refreshDone(text){close();render();toast(text);}
function handleInput(e){
 if(form==='batch-price'&&e.target.matches('[data-f]'))preview=null;
 if(form==='voyage'&&e.target.matches('[data-voyage-line-quantity]')){
  sync();
  voyageLinesChanged=true;
  layer.querySelector('[data-voyage-line-total]').textContent='共 '+voyageLineTotal(draft.lines)+' 间';
 }
}
function changeVoyageField(fieldName){
 const contract=voyageContract(draft.contractId);
 if(fieldName==='contractId'){
  if(contract&&!draft.id)draft.ship=contract.ship;
  if(!draft.id||(!draft.lines.length&&contract)){
   draft.lines=contract?P.voyagePurchaseLines(contract):[];
   voyageLinesChanged=true;
  }
  renderVoyageForm();
 }
 if(fieldName==='ship'){
  if(contract&&contract.ship!==draft.ship)draft.contractId='';
  const allowed=new Set(ship(draft.ship).cabins.map(cabin=>cabin.code));
  const valid=draft.lines.filter(line=>allowed.has(line.code));
  voyageLinesChanged||=valid.length!==draft.lines.length;
  draft.lines=valid;
  renderVoyageForm();
 }
 if(fieldName==='route')renderVoyageForm();
 if(/^lines\.\d+\.code$/.test(fieldName)){
  const index=Number(fieldName.split('.')[1]),{code,quantity}=draft.lines[index];
  const cabin=ship(draft.ship).cabins.find(row=>row.code===code);
  const base=contract?.lines.find(row=>row.code===code);
  draft.lines[index]={...base,code,quantity,category:cabin?.category||code};
  voyageLinesChanged=true;
  renderVoyageForm();
 }
}
function changeVoyageLines(action,index){
 sync();
 if(action==='apply-contract-lines')draft.lines=P.voyagePurchaseLines(voyageContract(draft.contractId));
 if(action==='remove-voyage-line')draft.lines.splice(Number(index),1);
 if(action==='add-voyage-line'){
  const cabin=voyageCabinChoices(-1)[0];
  if(!cabin)return toast('本船舱型已全部添加');
  const base=voyageContract(draft.contractId)?.lines.find(row=>row.code===cabin.code);
  draft.lines.push({...base,code:cabin.code,category:cabin.category,quantity:1});
 }
 voyageLinesChanged=true;
 renderVoyageForm();
}
function saveVoyageForm(){
 sync();
 const {lines,...data}=draft;
 const original=voyage(data.id);
 if(!original||voyageLinesChanged)data.lines=lines;
 M.saveVoyage(data);
 refreshDone(data.id?'航次资料已更新':'航次已新建');
}
function handleChange(e){const el=e.target;
 if(el.matches('[data-month]')){month=el.value||month;render();return;}
 if(!layer||!draft)return;
 if(el.matches('[data-price-voyage]')){sync();draft.voyages=[...layer.querySelectorAll('[data-price-voyage]:checked')].map(x=>x.dataset.priceVoyage);const dates=draft.voyages.map(id=>voyage(id).date).sort();if(dates.length){draft.start=dates[0];draft.end=dates.at(-1);}preview=null;renderBatchPrice();return;}
 if(el.matches('[data-product]')){draft.products=[...layer.querySelectorAll('[data-product]:checked')].map(x=>x.dataset.product);return;}
 if(!el.dataset.f)return;sync();const f=el.dataset.f;
 if(form==='voyage')return changeVoyageField(f);
 if(form==='lock'&&['kind','stock','product','channel','origin'].includes(f))renderLockForm();
 if(form==='transfer'&&(f==='type'||/^lines\.\d+\.stock$/.test(f))){if(f==='type'){const values=transferChoices().map(x=>typeof x==='string'?x:x.value);draft.lines.forEach(l=>{l.from=values[0];l.to=values[1];});}if(draft.type==='舱型替代')draft.lines.forEach(l=>{l.position=s.positions.find(p=>p.stock===l.stock&&['订单占用','已售'].includes(p.status))?.id||'';l.targetStock=s.stocks.find(st=>st.voyage===stock(l.stock).voyage&&st.id!==l.stock)?.id||'';});renderTransferForm();}
 if(form==='price-detail'&&['channel','stock'].includes(f)){draft.price=M.normalizePrice(stock(draft.stock).prices[draft.channel]);renderPriceDetail();}
 if(form==='settlement-price'){
  if(f==='stock')return settlementPrices(draft.stock);
  if(f==='specific'||f==='audience')renderSettlementPrices();
 }
 if(form==='batch-price'){preview=null;if(['rule','mode'].includes(f)){if(f==='rule'){draft.mode=draft.rule==='节假日加价'?'加价':draft.rule==='季节价'?'指定价格':'折扣';draft.value=draft.mode==='加价'?1000:draft.mode==='指定价格'?29800:90;}renderBatchPrice();}}
}
function handleClick(event){const t=event.target.closest('[data-ci],[data-tab],[data-view],[data-detail-tab],[data-stock-tab]');if(!t)return;
 if(t.dataset.tab!==undefined){tab=t.dataset.tab;render();return;}if(t.dataset.view){view=t.dataset.view;render();return;}if(t.dataset.detailTab){voyageDetail(detailId,t.dataset.detailTab);return;}if(t.dataset.stockTab){stockDetail(detailId,t.dataset.stockTab);return;}
 const a=t.dataset.ci,id=t.dataset.id;try{
 if(a==='close'){close();return;}if(a==='search'){root.querySelectorAll('[data-filter]').forEach(x=>filters[x.dataset.filter]=x.value);render();return;}if(a==='reset'){filters={};tab='';render();return;}if(a==='toggle-view'){view=view==='列表'?'日历':'列表';render();return;}
 if(a==='period-prev'||a==='period-next'){const[y,m]=month.split('-').map(Number),d=new Date(y,m-1,1),n=(view==='年度'?12:view==='季度'?3:1)*(a==='period-prev'?-1:1);d.setMonth(d.getMonth()+n);month=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');render();return;}
 if(a==='new-voyage'||a==='edit-voyage'||a==='copy-voyage')return voyageForm(id,a==='copy-voyage');
 if(['apply-contract-lines','remove-voyage-line','add-voyage-line'].includes(a))return changeVoyageLines(a,id);
 if(a==='save-voyage')return saveVoyageForm();
 if(a==='voyage-detail')return voyageDetail(id);
 if(a==='attach-products'){const current=voyage(id);form='products';detailId=id;draft={products:[...current.products]};return open('关联产品',section(titleV(current),productChecks(draft.products,current.route)),footer('save-products','确认关联'));}
 if(a==='save-products'){const v=s.voyages.find(v=>v.id===detailId);v.products=draft.products;v.history.push({at:M.stamp(),text:'调整关联产品'});M.write(s);voyageDetail(detailId,'关联产品');return;}
 if(a==='status-voyage'){form='status';draft={id,status:M.nextStates(voyage(id))[0],reason:'已核对本航次业务安排'};return open('航次状态管理',section(titleV(voyage(id)),grid(field('当前状态','current',voyage(id).status,'select',[{value:voyage(id).status,label:M.stateLabel(voyage(id).status)}])+field('调整为','status',draft.status,'select',M.nextStates(voyage(id)).map(value=>({value,label:M.stateLabel(value)})))+field('处理依据','reason',draft.reason,'textarea',null,true)))+'<p class="crp-note">开航、返航按船方实际进程登记。各邮轮团期的出团、回团与结算仍在团期管理分别办理。</p>',footer('save-status','确认调整'));}
 if(a==='save-status'){sync();M.changeStatus(draft.id,draft.status,draft.reason);return refreshDone('航次状态已更新');}
 if(a==='stock-detail')return stockDetail(id);
 if(a==='group-stock')return open('库存分布',section(viewName(tab,id),stockSummary(filteredStocks().filter(st=>dimensionKey(st,tab)===id))));
 if(a==='pool-detail')return poolDetail(id);
 if(a==='new-disposition')return dispositionForm(id);
 if(a==='back-oversell')return stockDetail(id,'超售处理');
 if(a==='save-disposition'){
  sync();
  const record=M.recordDisposition(draft.stock,draft);
  stockDetail(record.stock,'超售处理');
  return toast('超售处理记录已保存');
 }
 if(a==='warning-rules'||a==='lock-rules')return rulesForm(a==='lock-rules');if(a==='save-rules'){sync();draft.minutes=Number(draft.minutes);M.saveRules(draft);return refreshDone('规则已保存');}
 if(a==='new-lock')return lockForm();if(a==='save-lock'){sync();M.reserve(draft);return refreshDone('舱位已锁定');}if(a==='lock-detail')return lockDetail(id);
 if(a==='release'){form='release';draft={id,reason:'客户取消本次预留'};return open('释放锁位',section(id,kv([['航次舱型',E(stockLabel(stock(s.positions.find(x=>x.id===id).stock)))],['释放间数',s.positions.find(x=>x.id===id).quantity+' 间']]))+grid(field('释放依据','reason',draft.reason)),footer('confirm-release','确认释放'));}
 if(a==='confirm-release'){sync();M.release(draft.id,draft.reason);return refreshDone('锁位已释放');}
 if(a==='new-transfer'||a==='batch-transfer'||a==='retry-transfer')return transferForm(id,a==='batch-transfer');
 if(a==='add-transfer-line'){sync();draft.lines.push(M.clone(draft.lines.at(-1)||{stock:s.stocks[0].id,from:'B2C',to:'B2B',quantity:1}));return renderTransferForm();}if(a==='remove-transfer-line'){sync();draft.lines.splice(Number(id),1);return renderTransferForm();}
 if(a==='submit-transfer'){sync();M.submitTransfer(draft);return refreshDone('调拨申请已提交审批');}if(a==='transfer-detail')return transferDetail(id);
 if(a==='voyage-price')return voyagePrice(id);if(a==='price-history')return priceHistory(id);if(a==='export-prices')return exportPrices(id);
 if(a==='settlement-prices')return settlementPrices(id);
 if(a==='settlement-price-edit')return settlementPrices(draft.stock,stock(draft.stock).settlementRules.find(rule=>rule.id===id));
 if(a==='submit-settlement-price'){sync();const r=M.submitSettlementPrice(draft.stock,draft,draft.reason);close();render();priceRequestDetail(r.id);return toast('结算价已提交审批');}
 if(a==='export-settlement-prices')return exportSettlementPrices(id);
 if(a==='price-detail')return priceDetail(id);if(a==='submit-price-detail'){sync();const v=stock(draft.stock).voyage;M.submitPriceDetail(draft.stock,draft.channel,draft.price,draft.reason);close();render();priceHistory(v);return toast('调价申请已提交审批');}
 if(a==='retry-price'){const r=s.priceRequests.find(x=>x.id===id),row=r.rows[0];if(row.charter){location.href='../channel/pricing.html?mode=edit&stock='+encodeURIComponent(row.stock)+'&retry='+encodeURIComponent(r.id);return;}if(row.settlement)return settlementPrices(row.stock,{...row.after,id:row.before?.id},r.reason);if(r.rule==='单项舱价'||!r.start){form='price-detail';detailId=row.stock;draft={stock:detailId,channel:row.channel,price:M.normalizePrice(row.after),reason:r.reason};return renderPriceDetail();}form='batch-price';preview=null;draft={...M.clone(r),voyages:[...new Set(r.rows.map(l=>stock(l.stock).voyage))],id:'',rows:[],history:[],approvalNo:''};return renderBatchPrice();}if(a==='batch-price')return batchPrice(id);if(a==='preview-price'){sync();preview=M.pricePreview(M.read(),draft);return renderBatchPrice();}
 if(a==='submit-price'){sync();const r=M.submitPrice(draft,preview);close();render();priceRequestDetail(r.id);return toast('批量调价已提交审批');}if(a==='price-request-detail')return priceRequestDetail(id);
 if(a==='logs'||a==='lock-logs')return logDrawer(a==='lock-logs');if(a==='export')return exportCsv();
 }catch(e){error(e);}}
function exportCsv(){const data=selectedVoyages().filter(v=>kind!=='voyages'||!tab||v.status===tab).map(v=>[v.id,ship(v.ship).name,route(v.route).name,v.date,v.back,M.stateLabel(v.status)]),headers=['航次编号','船只','线路','出发日期','返航日期','状态'];let rows=data,heads=headers;if(kind!=='voyages'&&root.querySelector('.crp-table')){heads=[...root.querySelectorAll('.crp-table thead th')].map(x=>x.textContent).filter(x=>x!=='操作');rows=[...root.querySelectorAll('.crp-table tbody tr')].map(r=>[...r.cells].slice(0,heads.length).map(x=>x.innerText));}const csv='\uFEFF'+[heads,...rows].map(row=>row.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',')).join('\r\n');const a=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.href=url;a.download=names[kind]+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function exportPrices(id){
 const fields=Object.entries(priceLabels).filter(([key])=>key!=='singleSettlement');
 const rows=s.stocks.filter(st=>st.voyage===id).map(st=>{const p=M.normalizePrice(st.prices['B2C零售价']);return [id,st.code,p.currency,...fields.map(([key])=>p[key]??''),p.childMinMonths,p.childMaxMonths];});
 const heads=['航次','舱型','币种',...fields.map(([,label])=>label),'儿童最小月龄','儿童最大月龄'];
 const csv='\uFEFF'+[heads,...rows].map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.href=url;a.download=id+'-航次外卖价.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function exportSettlementPrices(id){
 const rates=Object.keys(M.settlementFields),heads=['航次','舱型','结算对象','生效日期','到期日期',...Object.values(M.settlementFields),'返点比例%','返点扣除基数','调价单号'];
 const rows=s.stocks.filter(st=>st.voyage===id).flatMap(st=>(st.settlementRules||[]).map(rule=>[id,st.code,M.ruleLabel(rule),rule.start,rule.end,...rates.map(key=>rule.rates[key]),rule.rebate?.rate??'',M.settlementRebateBases[rule.rebate?.basis]||'',rule.request]));
 const csv='\uFEFF'+[heads,...rows].map(row=>row.map(value=>'"'+String(value??'').replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.href=url;a.download=id+'-门店与渠道结算价.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
// Action menus are portalled by the shared menu utility, so use document delegation.
document.addEventListener('click',handleClick);document.addEventListener('change',e=>{if(!layer)handleChange(e);});
document.addEventListener('keydown',e=>{if(!layer)return;if(e.key==='Escape')close();if(e.key==='Tab'){const controls=[...layer.querySelectorAll('button,input,select,textarea,a[href],summary')].filter(x=>!x.disabled&&x.getClientRects().length);if(e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===controls.at(-1)){e.preventDefault();controls[0]?.focus();}}});
const entryParams=new URLSearchParams(location.search);if(entryParams.get('voyage')&&voyage(entryParams.get('voyage'))){filters.q=entryParams.get('voyage');month=voyage(entryParams.get('voyage')).date.slice(0,7);}
render();
if(kind==='inventory'||kind==='voyages'){
 const id=entryParams.get('id'),voyageId=entryParams.get('voyage')||id;
 if(s.priceRequests.some(r=>r.id===id))priceRequestDetail(id);
 else if(s.transfers.some(t=>t.id===id))transferDetail(id);
 else if(entryParams.get('action')==='price'&&voyage(voyageId))voyagePrice(voyageId);
 else if(stock(id)&&entryParams.get('action')==='settlement')settlementPrices(id);
 else if(stock(id))stockDetail(id);
 else if(voyage(id))voyageDetail(id,entryParams.get('tab')==='products'?'关联产品':'基本信息');
}
const expiryTimer=setInterval(()=>{if(!layer){const before=s.positions.filter(p=>p.status==='临时锁定').length,after=M.read().positions.filter(p=>p.status==='临时锁定').length;if(before!==after){render();toast('到期锁位已释放');}}},15000);
window.caesarPageSignal?.addEventListener('abort',()=>clearInterval(expiryTimer),{once:true});
})();
