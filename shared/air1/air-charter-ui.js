(function(){
'use strict';
if(!window.caesarAirCharterEnabled)return;
const C=window.AirCharter;if(!C)return;const qs=new URLSearchParams(location.search),approval=location.pathname.endsWith('/approvals.html'),finance=location.pathname.endsWith('/air-settlement.html');let root=document.querySelector('#air-charter-app');
if(approval&&qs.get('business')!=='aircharter'){const bar=document.querySelector('#approvalHeadPanel .list-page-head');if(bar){const a=document.createElement('a');a.href='approvals.html?business=aircharter';a.className='btn btn-secondary';a.textContent='包机审批';bar.append(a);}return;}
// 业务结算列表负责项目结算入口，单张供票结算详情不办理整份包机合同。
if(finance&&qs.get('business')!=='aircharter')return;
if(approval||finance){(approval?document.querySelectorAll('#approvalHeadPanel,.approvals-list-surface'):document.querySelectorAll('#air-business-app')).forEach(e=>e.hidden=true);root=document.createElement('main');root.id='air-charter-app';(document.querySelector('#approvalHeadPanel')||document.querySelector('#air-business-app')).after(root);}
if(!root)return;root.className='ab-app ac-app';if(finance)root.dataset.page='charter-settlement';let db=approval?C.load():C.loadSettlement(!finance),role='superadmin';let current=qs.get('id')||(location.pathname.endsWith('/air-charter-detail.html')?(C.visible(db,role).find(p=>p.id==='CH20261212001')||C.visible(db,role)[0])?.id||'':''),tab=approval&&qs.has('from')||qs.get('view')==='settle'?'项目结算':qs.get('view')==='sales'?'承诺与分销':qs.get('view')==='flights'?'航期机位':'项目资料',filter={keyword:'',state:'',currency:''},ctx=null,dirty=false,askFn=null,focusBefore=null;
const inventory=window.AirInventory?window.AirInventory.load().filter(r=>r.type==='包机位'&&r.status==='执行中'&&!db.projects.some(p=>p.flights.some(f=>f.purchase===r.id))).map(r=>({...r,from:window.AirInventory.flights.find(f=>f.id===r.out)?.from,to:window.AirInventory.flights.find(f=>f.id===r.out)?.to})):[];
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>C.num(n)?'¥'+Number(n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):'待核';
const m=(n,p)=>C.num(n)?(p.currency==='CNY'?'¥':p.currency+' ')+Number(n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):'待核';
const line=(s,weak=false)=>'<span class="ab-line'+(weak?' ab-muted':'')+'">'+E(s)+'</span>';
const opts=(arr,v)=>arr.map(x=>{const[k,t]=Array.isArray(x)?x:[x,x];return '<option value="'+E(k)+'" '+(String(k)===String(v)?'selected':'')+'>'+E(t)+'</option>';}).join('');
const btn=(t,a,n='',primary=false)=>'<button type="button" class="btn '+(primary?'btn-primary':'btn-secondary')+'" data-ac="'+a+'" data-id="'+E(n)+'">'+E(t)+'</button>';
const link=(t,a,n='')=>'<button type="button" class="ab-link" data-ac="'+a+'" data-id="'+E(n)+'">'+E(t)+'</button>';
const anchor=(t,url)=>'<a class="btn btn-secondary" href="'+E(url)+'">'+E(t)+'</a>';
const field=(t,n,v='',type='text',values=null)=>'<label class="ab-field"><span>'+E(t)+'</span>'+(values?'<select name="'+n+'">'+opts(values,v)+'</select>':type==='textarea'?'<textarea name="'+n+'" rows="3">'+E(v)+'</textarea>':'<input name="'+n+'" type="'+type+'" value="'+E(v)+'"'+(type==='number'?' step="0.01"':'')+'>')+'</label>';
const grid=s=>'<div class="ab-grid">'+s+'</div>',facts=a=>'<dl class="ab-facts">'+a.map(([k,v])=>'<div><dt>'+E(k)+'</dt><dd>'+E(v??'—')+'</dd></div>').join('')+'</dl>';
const section=(t,b,actions='')=>'<section class="ab-section"><div class="ac-section-head"><h2>'+E(t)+'</h2><div class="ab-actions">'+actions+'</div></div>'+b+'</section>';
const tag=s=>'<span class="tag '+(/已结束|已确认|已完成|可分销/.test(s)?'tag-green':/取消|退回/.test(s)?'tag-gray':'tag-orange')+'">'+E(s)+'</span>';
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}),project=()=>db.projects.find(p=>p.id===current&&(role==='superadmin'||p.company===C.roles[role].company));
const projectUrl=(p,actor=role)=>'../tour/air-charter-detail.html?id='+encodeURIComponent(p.id)+'&actor='+actor;
const reviewUrl=p=>'../approval/approvals.html?business=aircharter&id='+encodeURIComponent(p.id)+'&actor='+(p.review?.nodes[p.review.at]||'supervisor');
function table(headers,rows,widths=[],op=88){return '<div class="table-wrap ab-table-wrap" tabindex="0"><table class="ab-table ac-table ac-op'+op+'"><colgroup>'+headers.map((h,i)=>'<col'+(widths[i]?' width="'+widths[i]+'"':'')+'>').join('')+'</colgroup><thead><tr>'+headers.map(h=>'<th'+(h==='操作'?' class="ac-sticky"':'')+'>'+E(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>'+(rows.length?'':'<div class="ab-empty">暂无记录</div>')+'</div>';}
const tr=values=>'<tr>'+values.map((s,i)=>'<td'+(i===values.length-1?' class="ac-last"':'')+'>'+s+'</td>').join('')+'</tr>';
function history(p){return '<ul class="ab-history">'+p.history.map(h=>'<li>'+line(h.text.replace(/\b(start|settlement|adjustment)\b/g,k=>({start:'项目启动',settlement:'项目结算',adjustment:'补充调整'}[k])))+line(h.time+' · '+h.who,true)+'</li>').join('')+'</ul>';}
function roleControl(){return '';}
function head(t,actions='',back=false){return '<header class="'+(back?'page-workbar':'list-page-head')+' ab-head"><div class="ab-title">'+(back?link('返回','back'):'')+'<h1>'+E(t)+'</h1></div><div class="ab-actions">'+roleControl()+actions+'</div></header>';}
function filtered(){return C.visible(db,role).filter(p=>(!filter.keyword||[p.name,p.kind||'包机',p.route,p.id,p.airline,p.agreement,p.owner].join(' ').toLowerCase().includes(filter.keyword.toLowerCase()))&&(!filter.state||p.state===filter.state)&&(!filter.currency||p.currency===filter.currency));}
function list(){const rows=filtered();root.innerHTML=window.AirList.html(head(approval?'包机审批':'包机项目',btn('导出','export')+(!approval&&!finance&&(role==='superadmin'||role==='owner')?btn('新建项目','new','',true):''))+'<div id="ac-page-error" class="ab-error" role="alert" hidden></div><div class="ab-surface"><form class="filter-card filter-card-compact ac-filter" id="ac-search"><input name="keyword" aria-label="项目、航线或协议" placeholder="项目 / 航线 / 协议" value="'+E(filter.keyword)+'"><select name="state" aria-label="项目状态">'+opts([['','全部状态'],'筹备中','执行中','待收尾','已结束','已取消'],filter.state)+'</select><select name="currency" aria-label="币种">'+opts([['','全部币种'],'CNY','USD','EUR'],filter.currency)+'</select><button class="btn btn-secondary" type="submit">搜索</button>'+btn('重置','reset')+'</form>'+table(['项目 / 航线','执行日期','航次 / 席位','已覆盖 / 未覆盖','已售 / 未售','状态','负责人','操作'],rows.map(p=>{const t=C.totals(p,funds,F),i=C.coverage(p,today()),plan=p.state==='筹备中';return tr([line(p.name)+line((p.kind||'包机')+' · '+p.route,true),line(p.from)+line(p.to,true),line(p.flights.length+' / '+t.qty+' 席'),plan?(i.flights.length?line(i.covered+' / '+i.gap+' 席'):line('待定航次',true)):'—',plan||p.state==='已取消'?'—':line(t.sold+' / '+t.unsold+' 席'),tag(p.state),E(p.owner),approval?link(p.review?'复核':'详情','view',p.id):'<a class="ab-link" href="'+E(projectUrl(p))+'">详情</a>']);}),[0,138,126,144,124,106,88,88])+'<div class="ab-foot">共 '+rows.length+' 个项目</div></div>');}
const F=window.AirFunds;
let funds=F?.load();
const info=(p,n)=>C.paymentInfo(p,n,funds,F);
const projectOrders=()=>{try{return JSON.parse(sessionStorage.getItem('caesar-air1-orders-v1'))?.orders||[];}catch(_){return [];}};
const plus=(date,days)=>new Date(Date.parse(date)+days*86400000).toISOString().slice(0,10);
const textLink=(t,u)=>'<a class="ab-link" href="'+E(u)+'">'+E(t)+'</a>';
const stockUrl=f=>'../tour/resource-procurement-inventory.html?kind=air&contractNo='+encodeURIComponent(f.stockId||f.purchase);
const orderUrl=(p,f,share)=>'../tour/air-order-edit.html?'+new URLSearchParams({type:'charter',charterBack:p.id,flight:f.id,share});
function overview(p){const editable=(role==='superadmin'||role==='owner')&&p.state==='筹备中'&&!p.review;return section('项目资料',facts([['项目编号',p.id],['合同类型',p.kind||'包机'],['所属公司',p.company],['执行日期',p.from+' 至 '+p.to],['币种',p.currency],['负责人',p.owner],['启动审批',p.review?.kind==='start'?'审批中':p.startApproval||'未提交'],['风险批准依据',p.approvalReason||p.startApproval||'—'],['取消 / 结束依据',p.cancelBasis||p.finishBasis||'—']]),editable?btn('编辑资料','edit-project'):'')+section('直签协议',facts([['签约航司',p.airline||'待补'],['协议号',p.agreement||'待补'],['签署依据',p.agreementBasis||'待补'],['结算方式','航司协议直结']]),editable?btn('关联协议','agreement'):'')+section('协议付款节点',table(['节点 / 日期','计划金额','已付 / 在途','可申请金额','付款依据','操作'],p.payments.map(n=>{
 const v=info(p,n);
 return tr([line(n.name)+line(n.date,true),m(n.amount,p),line(m(v.paid,p))+line(m(v.occupied,p),true),
  v.conflict?'待核对':m(v.available,p),line(n.ref||v.old?.receipt||v.requests||'尚未付款')+(n.ref&&v.requests?line(v.requests,true):'')+(v.slips?line(v.slips,true):''),
  !v.conflict&&!['筹备中','已取消'].includes(p.state)?link('付款清单','payment',n.id):'—']);
 }),[0,140,150,155,235,88]),editable?btn('新增节点','payment-node'):'')+section('办理记录',history(p));}
function planStatus(s){
 if(!s.flights.length)return '尚未登记计划航次';
 return '计划 '+s.qty+' 席 · 已覆盖 '+s.covered+' 席 · 未覆盖 '+s.gap+' 席';
}
function reference(p,s){
 if(!C.num(p.safety))return '未设置';
 return p.safety+' 席'+(s.covered<p.safety?'，还差 '+(p.safety-s.covered)+' 席':'，已达到');
}
function coverageFacts(p,s){
 const rows=[['计划席位',s.qty+' 席'],['承诺已覆盖',s.covered+' 席'],['未覆盖',s.gap+' 席'],['启动参考量',reference(p,s)]];
 const gaps=s.flights.filter(x=>x.gap>0).map(x=>x.f.date+' '+x.f.out+' '+x.f.cabin+' 缺 '+x.gap+' 席');
 if(gaps.length)rows.push(['未覆盖航次',gaps.join('、')]);
 return rows;
}
function coverageTable(s){
 return table(['航次 / 舱位','计划席位','内部承诺','分销承诺','已覆盖','未覆盖'],s.flights.map(x=>{
  const internal=x.commitments.filter(i=>i.channel==='内部打包').reduce((n,i)=>n+i.confirmed,0);
  return tr([line(x.f.date+' · '+x.f.out)+line(x.f.returnDate+' · '+x.f.back+' · '+x.f.cabin,true),
   x.qty+' 席',internal+' 席',(x.confirmed-internal)+' 席',line(x.covered+' 席')+(x.excess?line('超出本班 '+x.excess+' 席',true):''),
   '<strong>'+x.gap+' 席</strong>']);
 }),[0,120,134,134,154,115],0);
}
function commitmentRows(p,rows,editable){
 const columns=['承诺方 / 渠道','航次','承诺席数','约定单价','有效至','确认依据 / 未用责任'];
 if(editable)columns.push('操作');
 return table(columns,rows.map(i=>{
  const f=p.flights.find(f=>f.id===i.flight),day=i.departure||f?.date;
  const cells=[line(i.customer)+line(i.channel,true),day?line(day)+line(i.out||f?.out,true):line('原单未分航次',true),
   line((i.confirmed||0)+' 席')+(i.qty!=null?line('原需求 '+i.qty+' 席',true):''),C.num(i.price)?m(i.price,p):'—',
   line(i.validUntil)+line(i.state||'',true),line(i.basis||'—')+line(i.responsibility||'—',true)];
  if(editable){
   const amend=!i.state||['资料不全','航次已变'].includes(i.state);
   cells.push(amend?'<div class="ac-row-actions">'+link(i.state?'补全':'修订','commitment',i.id)+link('撤销','withdraw-commitment',i.id)+'</div>':'—');
  }
  return tr(cells);
 }),[0,136,112,130,128,225,...(editable?[160]:[])],editable?160:0);
}
function commitments(p){
 const s=C.coverage(p,today()),editable=p.state==='筹备中'&&!p.review;
 if(!s.flights.length&&!s.history.length)return section('分销承诺','<p class="ab-muted">请先在「航期机位」登记计划航次和席位，签约后再补合同金额和航司确认依据。</p>',editable?btn('航期机位','tab','航期机位'):'');
 const head=section('各航次覆盖情况',coverageTable(s),line('启动参考量 '+reference(p,s),true));
 const active=s.active.length?commitmentRows(p,s.active,editable):'<p class="ab-muted">暂无有效承诺。仅登记已有确认依据的席位。</p>';
 const history=s.history.length?'<details class="ac-archive"><summary>历史及未计入的记录（'+s.history.length+'）</summary>'+commitmentRows(p,s.history,editable&&s.flights.length>0)+'</details>':'';
 return head+section('分销承诺',active+history,editable&&s.flights.length?btn('登记承诺','commitment','',true):'');
}
function availableCommitments(p){
 return C.coverage(p,today()).active.map(i=>{
  const f=C.flight(p,i.flight),used=p.allocations.filter(a=>a.reference===i.id).reduce((n,a)=>n+a.qty,0);
  return {...i,remaining:f.state==='可分销'&&f.date>=today()?Math.min(C.flightStats(p,f).public,i.confirmed-used):0};
 }).filter(i=>i.remaining>0);
}
function saleShares(p){
 if(p.state!=='执行中'||p.review)return [];
 return p.allocations.filter(a=>{
  const f=C.flight(p,a.flight);
  return f.state==='可分销'&&f.date>=today()&&a.validUntil>=today()&&a.qty>C.allocatedSold(p,a);
 });
}
function distribution(p){
 if(p.state==='筹备中')return commitments(p);
 const orders=projectOrders();
 const shares=section('分销份额',table(['分销方 / 渠道','航次 / 截止日','分配 / 已售','单价 / 名单约定','可售范围 / 收回条件','操作'],p.allocations.map(a=>{
 const f=C.flight(p,a.flight),terms=a.orderTerms||f.orderTerms,rem=a.qty-C.allocatedSold(p,a),active=p.state==='执行中'&&f.state==='可分销'&&rem>0;
 const expired=a.validUntil<today(),canSell=active&&!expired&&f.date>=today();
 const hasSource=a.channel!=='内部打包'||a.sampleRoster||p.entrySample&&a.group===p.allocations[0].group;
 const hasOpenSource=a.channel!=='内部打包'||p.deals.filter(d=>d.allocation===a.id&&d.sourceOrders?.length).reduce((count,d)=>count+C.saleQty(p,d),0)<(a.sampleRoster||4);
 const createOrder=hasSource?(hasOpenSource?textLink('建单',orderUrl(p,f,a.id)):''):line('待来源名单',true);
 return tr([line(a.customer)+line(a.channel+(a.group?' · '+a.group:''),true)+(a.reference?line('依据 '+(p.intentions.find(i=>i.id===a.reference)?.basis||'原承诺'),true):''),line(f.date+' '+f.out)+line(a.validUntil+(expired?' 已过期':''),true),
  line(a.qty+' / '+C.allocatedSold(p,a)+' 席')+line(f.state==='可分销'?'未售 '+rem+' 席':f.state,true),
  line(m(a.price,p))+line(terms?.rosterDeadline?(terms.partialRoster?'分批 ':'交齐 ')+terms.rosterDeadline:'按原确认单',true),
  line(a.scope)+line(a.condition,true),
  active?'<div class="ac-row-actions">'+(canSell?createOrder:'')+link('收回','release',a.id)+'</div>':'—']);
 }),[0,165,112,153,209,160],160),p.state==='执行中'&&p.flights.some(f=>f.state==='可分销'&&f.date>=today()&&C.flightStats(p,f).public>0)?btn('分配机位','allocate'):'');
 const sales=section('成交与生效退改',table(['订单或确认单 / 分销方','销售方式','有效座位','成交净额','已收净额','操作'],p.deals.map(d=>{const o=d.ticketOrder&&orders.find(o=>o.id===d.order),a=C.allocation(p,d.allocation),delta=p.returns.filter(x=>x.deal===d.id).reduce((n,x)=>n+x.saleDelta,0);return tr([line(d.order)+line(a.customer,true)+(d.external?line(d.basis,true):''),line(a.channel)+line(d.ticketOrder?'系统订单'+(o?' · '+o.state:''):d.external?'系统外补录':'原供票确认单',true),line(C.saleQty(p,d)+' 席')+(o?line('名单 '+o.people.length+' / '+o.bookedSeats,true):''),m(d.amount+delta,p),m(C.receivedAmount(d,funds,F),p),d.ticketOrder?textLink('查看原单','../tour/air-order-detail.html?'+new URLSearchParams({id:d.order,charterBack:p.id})):(role==='superadmin'||role==='owner')&&p.state==='执行中'&&C.saleQty(p,d)>0?link('纳入退改','return',d.id):'—']);}),[0,160,120,140,140,88])+(p.returns.length?table(['退改单','原成交','退回座位','销售增减','生效依据'],p.returns.map(x=>tr([E(x.ref),E(p.deals.find(d=>d.id===x.deal)?.order),x.qty+' 席',m(x.saleDelta,p),E(x.basis)])),[0,200,110,150,260],0):''),(saleShares(p).length?link('补录系统外成交','supplement'):'')+anchor('机票订单','../tour/air-orders.html')+anchor('退改处理','../tour/air-changes.html'));
 const recorded=C.coverage(p,today());
 const earlier=p.intentions.length?'<details class="ab-section ac-archive"><summary>签前承诺及历史记录（'+p.intentions.length+'）</summary>'+
   commitmentRows(p,recorded.active.concat(recorded.history),false)+'</details>':'';
 return shares+sales+earlier;
}
function flights(p){
 const editable=p.state==='筹备中'&&!p.review;
 return section('航期机位',table(['航次 / 舱位',p.state==='筹备中'?'计划席位':'有效 / 已售','公共 / 份额未售','合同净额 / 退位','执行情况','操作'],p.flights.map(f=>{
  const s=C.flightStats(p,f),b=C.breakdown(p,f),run=p.state==='执行中'&&f.state==='可分销',actions=[];
  if(editable&&!f.purchase)actions.push(link('编辑','flight',f.id));
  else actions.push(link('查看','flight-view',f.id));
  if(run&&s.public&&f.date>=today())actions.push(textLink('余位散卖',orderUrl(p,f,'public')));
  if(C.returnable(p,f,today()))actions.push(link('退位','supplier-return',f.id));
  if(run&&today()>=f.returnDate)actions.push(link('确认完成','complete',f.id));
  if(run&&!s.sold)actions.push(link('取消航次','cancel-flight',f.id));
  const limit=C.returnable(p,f,today());
  const rule=f.state==='已取消'?'取消费用待核':f.returnPolicy==='限期可退'?(editable?'约定最多退 '+f.returnLimit+' 席':f.returnBy<today()?'已过退位期':f.returnBy+' 前可退 '+limit+' 席'):f.returnPolicy;
  const exposure=run&&p.kind==='切位'?line('未售不可直接退 '+(s.unsold-limit)+' 席',true):'';
  return tr([line(f.date+' '+f.out)+line(f.returnDate+' '+f.back+' · '+f.cabin,true),
   f.state==='已取消'?'—':p.state==='筹备中'?s.qty+' 席':s.qty+' / '+s.sold+' 席',p.state==='筹备中'?'未生效':f.state==='已取消'?'—':s.public+' / '+s.unbooked+' 席',
   line(m(b.net,p))+line(rule||'固定包机款',true)+exposure,
   line(f.state)+line(p.state==='筹备中'?(!f.basis||!C.num(f.fixedCost)?'合同资料待补':'已登记 '+f.qty+' 席'):f.state==='已完成'?'承运 '+f.actual+' · 未用 '+s.empty+' 席':f.state==='已取消'?f.cancelReason||'原款待核':'未售 '+s.unsold+' 席',true),
   '<div class="ac-row-actions">'+actions.join('')+'</div>']);
 }),[0,112,145,200,158,160],160),editable?btn('新增航次','flight')+(p.kind==='切位'?'':btn('引用采购','import-flight')):'');
}
function riskSection(p){
 return section('实际承运与未用席位',table(['航次 / 承运依据','合同 / 退回','实际承运 / 未用','未用构成','原成本内含金额','承担方 / 依据'],p.flights.map(f=>{
  const b=C.breakdown(p,f),cancelled=f.state==='已取消',done=b.empty!==null;
  return tr([line(f.date+' '+f.out)+line(f.proof||f.cancelBasis||f.state,true),
   line(f.qty+' / '+b.returned+' 席')+(b.returned?line('航司减免 '+m(b.credit,p),true):''),
   done?f.actual+' / '+b.empty+' 席':cancelled?'取消不计空置':'待确认承运',
   done?line('未售 '+b.unsold+' 席')+line('已售未乘 '+b.noShow+' 席',true):'—',
   (done?line('未用 '+m(b.included,p)):line('—'))+(b.returned?line('退位差额 '+m(b.retained,p),true):''),
   done?line(b.owner)+line(b.basis,true):cancelled?line(f.cancelReason||p.cancelBasis):'待承运确认']);
 }),[0,112,130,118,154,173],0)+'<p class="ab-muted">未用席位金额按合同单价等额分摊，已包含在合同成本中。航司确认的退位减免只扣一次。</p>');
}
// 项目和业务结算各自保留来源列表，金额与办理记录均来自原项目。
let sheet=finance&&!!current,sheetTab='结算总览',scope='全部',sheetFocus=null,proposal=null;
const settlementInfo=p=>C.settlementSummary(p,funds,F);
const rate=v=>v.rate===null?'—':v.rate.toFixed(2)+'%';
const stateGroup=v=>v.state==='退回补充'?'待结算':v.reviewing?'审核中':v.state;
const awaitingSettlement=v=>stateGroup(v)==='待结算';
const sumRows=(list,key)=>C.round(list.reduce((n,row)=>n+row[key],0));
const signed=(n,p)=>n<0?'−'+m(-n,p):n>0?'+'+m(n,p):m(0,p);
function settlementRows(){
 const text=filter.keyword.trim().toLowerCase();
 const priority=['待结算','审核中','待承运','已确认','已取消'];
 return C.visible(db,role).filter(p=>(!filter.currency||p.currency===filter.currency)&&
  [p.id,p.name,p.route,p.agreement,p.airline,p.owner,...p.deals.map(d=>d.order)].join(' ').toLowerCase().includes(text))
  .map(p=>({p,v:settlementInfo(p)})).filter(x=>x.v.included)
  .sort((a,b)=>priority.indexOf(stateGroup(a.v))-priority.indexOf(stateGroup(b.v))||b.p.to.localeCompare(a.p.to));
}
const inScope=({v})=>scope==='全部'||scope===stateGroup(v);
function settlementList(){
 const all=settlementRows(),rows=all.filter(inScope);
 const tabs=['全部','待结算','审核中','已确认','待承运'];
 if(scope==='已取消'||all.some(x=>x.v.state==='已取消'))tabs.push('已取消');
 const nav='<nav class="tab-bar cs-scopes" aria-label="包机结算">'+tabs.map(name=>
  '<button class="tab-item '+(scope===name?'active':'')+'" data-ac="scope" data-id="'+name+'">'+(name==='全部'?'全部包机结算':name)+
  '<span class="tab-count">'+(name==='全部'?all.length:all.filter(x=>stateGroup(x.v)===name).length)+'</span></button>').join('')+'</nav>';
 const form='<form class="filter-card" id="ac-search"><input name="keyword" placeholder="项目 / 协议号 / 航线 / 订单号" aria-label="包机结算搜索" value="'+E(filter.keyword)+'">'+
  '<select name="currency" aria-label="币种">'+opts([['','全部币种'],'CNY','USD','EUR'],filter.currency)+'</select><button type="submit">搜索</button>'+btn('重置','reset')+'</form>';
 const body=rows.map(({p,v})=>{
  const t=v.t,unflown=t.empty===null;
  const counts=p.state==='已取消'?'—':unflown?'待确认':v.actual+' / '+t.empty;
  return tr([line(p.name)+line(p.route+' · '+p.id,true),line(p.to)+line(p.flights.length+' 个航次',true),counts,
   m(t.sale,p),m(t.cost,p),line((v.state==='待承运'?'预计 ':'')+m(t.profit,p))+line(rate(v),true),line(m(t.receivable,p))+line(m(t.payable,p),true),
   tag(v.state)+(awaitingSettlement(v)&&v.gaps.length?line('缺 '+v.gaps.length+' 项依据',true):''),
   link(awaitingSettlement(v)?'结算':'详情','sheet',p.id)]);
 });
 root.innerHTML=window.AirList.html(head('包机结算',anchor('返回业务结算','air-settlement.html')+btn('导出','export'))+
  '<div id="ac-page-error" class="ab-error" role="alert" hidden></div><div class="ab-surface cs-list">'+form+nav+
  table(['项目 / 航线','结束日期','承运 / 空位','销售净额','确认成本','毛利 / 毛利率','应收 / 应付余额','结算状态','操作'],body,[0,118,104,128,128,124,138,122,88])+
  '<div class="ab-foot">共 '+rows.length+' 个项目</div></div>');
}
function exportSettlements(){
 download('包机结算.csv',[['项目编号','项目','航线','协议号','结束日期','航次','实际承运','实际空位','币种','销售净额','确认成本','毛利','毛利率','应收余额','应付余额','结算状态'],
 ...settlementRows().filter(inScope).map(({p,v})=>[p.id,p.name,p.route,p.agreement,p.to,p.flights.length,v.actual,v.t.empty,p.currency,v.t.sale,v.t.cost,v.t.profit,rate(v),v.t.receivable,v.t.payable,v.state])]);
}
function settlement(p){
 const v=settlementInfo(p),t=v.t;
 if(!v.included)return section('项目结算',line(p.state==='已取消'?'启动前已取消，无结算金额。':'项目尚未启动，暂无供票结算。',true));
 return section('项目结算',facts([['结算状态',v.state],['销售净额',m(t.sale,p)],['确认成本',m(t.cost,p)],['业务毛利',m(t.profit,p)],
  ['应收余额',m(t.receivable,p)],['应付余额',m(t.payable,p)],['待补成本凭证',m(t.invoicePending,p)],['结算期间',p.settlement.period||'—']]),
  btn('导出结算','export-detail')+btn(v.editable?'办理结算':'查看结算','sheet',p.id,true))+riskSection(p);
}
function sheetHead(p,v){
 const t=v.t;
 return '<div class="cs-identity"><div><strong>'+E(p.name)+'</strong> '+tag(v.state)+line(p.route+' · '+p.from+' 至 '+p.to+' · '+p.flights.length+' 个航次',true)+'</div>'+
  '<div>'+line(p.id)+line([p.airline,p.agreement,p.currency].filter(Boolean).join(' · '),true)+'</div></div>'+
  '<div class="cs-amounts">'+[['销售净额',m(t.sale,p)],['确认成本',m(t.cost,p)],[v.state==='待承运'?'预计毛利':'业务毛利',m(t.profit,p)],[v.state==='待承运'?'预计毛利率':'毛利率',rate(v)]].map(([name,amount],i)=>
   '<div>'+line(name,true)+'<strong class="'+(i===2&&t.profit!==null?(t.profit<0?'cs-warn':'cs-profit'):'')+'">'+E(amount)+'</strong></div>').join('')+'</div>';
}
function balanceText(amount,p,income){
 if(amount===null)return '待核';
 return (amount<0?(income?'应退客户':'应收回'):(income?'未收':'未付'))+' '+m(Math.abs(amount),p);
}
function overviewSheet(p,v){
 const {t,sales}=v,notes=[];
 const returned=p.history.find(x=>x.text.startsWith('退回 项目结算'));
 if(v.state==='退回补充'&&returned)notes.push(returned.text);
 if(p.state==='已取消')notes.push('取消依据 · '+p.cancelBasis);
 if(v.reviewing)notes.push('当前审核 · '+C.roles[p.review.nodes[p.review.at]].name);
 if(v.gaps.length)notes.push(...v.gaps.map(x=>x.includes('其他成本')&&p.otherCosts.length?'其他成本待确认 '+p.otherCosts.filter(c=>!c.confirmed).length+' 笔':x));
 const notice=notes.length?'<div class="cs-note">'+notes.map(x=>line(x)).join('')+'</div>':'';
 const cost=t.other===null?'其他费用待核':'其他成本 '+m(t.other,p);
 const matrix=table(['项目','金额依据','结算金额','已收 / 已付','剩余款项'],[
  tr(['供票收入',line('成交 '+m(sumRows(p.deals,'amount'),p))+line('退改 '+signed(sumRows(p.returns,'saleDelta'),p)+(v.saleAdj?' · 已审调整 '+signed(v.saleAdj,p):''),true),
   m(t.sale,p),m(t.received,p),balanceText(t.receivable,p,true)]),
  tr(['采购成本',line('合同净额 '+m(t.fixed,p))+line(cost+(v.costAdj?' · 已审调整 '+signed(v.costAdj,p):''),true),
   m(t.cost,p),m(t.paid,p),balanceText(t.payable,p,false)])
 ],[108,0,152,150,174],0);
 const seats=t.empty===null?(p.state==='已取消'?'取消不计空置':'待承运确认'):t.empty+' 席';
 const links=finance?textLink('查看原项目',projectUrl(p)+(v.state==='待承运'?'&view=flights':'&view=settle')):'';
 const editing=v.editable&&p.state==='待收尾'&&!approval;
 const fields=editing?'<div class="cs-submission">'+field('结算期间','period',proposal.period,'month')+
  field('结算依据','note',proposal.note)+'</div>':'';
 return notice+section('业务与财务核对',matrix)+section('结算依据',facts([
  ['有效成交',t.sold+' 席 · '+sales.length+' 笔'],['实际承运',v.actual===null?'—':v.actual+' 席'],['实际空位',seats],['待补成本凭证',m(t.invoicePending,p)],
  ['所属公司',p.company],['负责人',p.owner],['协议依据',p.agreementBasis||'待补'],editing?['合同席位',p.flights.reduce((n,f)=>n+f.qty,0)+' 席']:['结算期间',p.settlement.period||'—']
 ])+fields,links);
}
function salesSheet(p,v){
 const rows=v.sales.map(({d,a,f,returns,delta,net,qty})=>tr([
  line(a.customer)+line(a.channel+(a.group?' · '+a.group:''),true),
  (d.ticketOrder?textLink(d.order,'../tour/air-order-detail.html?id='+encodeURIComponent(d.order)):line(d.order))+line(f.date+' · '+f.out,true),
  qty+' 席',m(d.amount,p),signed(delta,p),m(net,p),line(d.basis||'待补')+returns.map(x=>line(x.ref+' · '+x.basis,true)).join('')
 ]));
 const amounts=C.channels.map(channel=>[channel,m(sumRows(v.sales.filter(x=>x.a.channel===channel),'net'),p)]);
 return section('分销净额',facts([...amounts,['已审收入调整',signed(v.saleAdj,p)]]))+
  section('成交与退改',table(['客户 / 渠道','订单 / 航次','有效席位','原成交额','退改增减','净收入','依据'],rows,[0,167,82,114,107,115,156],0))+
  approvedChanges(p,v,'saleDelta');
}
function approvedChanges(p,v,key){
 const rows=v.changes.filter(a=>a[key]);
 return rows.length?section('已确认调整',table(['调整单','本次增减','生效依据'],rows.map(a=>tr([E(a.ref),signed(a[key],p),E(a.basis)])),[242,188,0],0)):'';
}
function costsSheet(p,v){
 const contract=table(['航次','原合同金额','退位减免','合同净额','航司确认依据'],p.flights.map(f=>{
  const b=C.breakdown(p,f);
  return tr([line(f.date+' · '+f.out)+line(f.state,true),m(f.fixedCost,p),m(b.credit,p),m(b.net,p),
   line(f.basis||p.agreementBasis||'待补')+(f.releases||[]).map(r=>line(r.ref+' · '+r.qty+' 席',true)).join('')]);
 }),[195,150,122,144,0],0);
 const rows=p.otherCosts.map(c=>tr([E(c.name),m(c.amount,p),c.confirmed?'已确认':'待确认',E(c.basis),...(v.editable?[link('编辑','cost',c.id)]:[])]));
 const costs=rows.length?table(['费用项目','金额','确认情况','依据',...(v.editable?['操作']:[])],rows,[198,144,132,0,88],v.editable?88:0):
  line(p.zeroCostBasis?'已确认无其他费用 · '+p.zeroCostBasis:'其他成本待核');
 const tools=v.editable?(!rows.length&&!p.zeroCostBasis?btn('确认零费用','zero'):'')+btn('新增费用','cost'):'';
 return section('航司合同净额 · '+m(v.t.fixed,p),contract)+section('其他成本 · '+m(v.t.other,p),costs,tools)+approvedChanges(p,v,'costDelta');
}
function cashSheet(p,v){
 const t=v.t;
 const contractDue=t.fixed===null?null:C.round(t.fixed-t.paid);
 const costParts=['合同净额 '+m(t.fixed,p),'实付净额 '+m(t.paid,p),
  t.other===null?'其他成本待核':t.other?'其他成本 '+m(t.other,p):'',v.costAdj?'已审成本调整 '+signed(v.costAdj,p):''].filter(Boolean);
 const receipts=v.sales.map(({d,a,net,received,balance})=>{
  const claims=d.ticketOrder?(funds.claims||[]).filter(c=>c.state==='已确认'&&c.lines.some(x=>x.orderId===d.order)).map(c=>c.receipt):[];
  const refunds=d.ticketOrder?(funds.refunds||[]).filter(r=>r.orderId===d.order&&F.executed(r)>0).map(r=>'退款 '+(r.ref||r.id)):[];
  return tr([line(a.customer)+line(d.order,true),m(net,p),m(received,p),balanceText(balance,p,true),
   line(claims.join('、')||(received?'原单已收，未关联回单号':'—'))+refunds.map(x=>line(x,true)).join('')]);
 });
 const payments=p.payments.map(n=>{
  const x=info(p,n);
  return tr([line(n.name)+line(n.date,true),m(n.amount,p),m(x.paid,p),m(x.occupied,p),
   x.conflict?'依据待核对':line([n.ref||x.old?.receipt,x.slips].filter(Boolean).join('、')||'—')+(x.requests?line(x.requests,true):'')+
   (x.old?textLink('查看原付款','../finance/air-funds.html?tab=付款办理&purchase='+encodeURIComponent(x.old.id)):'')]);
 });
 return section('收款与退款 · '+balanceText(t.receivable,p,true),table(['客户 / 订单','成交净额','实收净额','余额','收款依据'],receipts,[238,145,145,170,0],0)+
  (v.saleAdj?line('另含项目收入调整 '+signed(v.saleAdj,p),true):''))+
  section('项目付款 · '+balanceText(t.payable,p,false),line(costParts.join('　'),true)+table(['节点 / 约定日期','节点金额','实付净额','在途金额','付款依据 / 回单'],payments,[204,148,145,136,0],0)+
   (contractDue===t.payable?'':line('其中航司合同'+balanceText(contractDue,p,false),true)))+
  section('成本凭证',facts([['已收金额',m(t.invoiced,p)],['待补金额',m(t.invoicePending,p)],['收票依据',p.invoiceBasis||'—']]));
}
function recordSheet(p){
 const nc=id=>textLink('核算准备','../finance/finance-nc.html?business=airclose&source='+encodeURIComponent(id)+'&actor='+role);
 let body=section('结算申请',facts([['结算期间',p.settlement.period||'—'],['申请依据',p.settlement.note||'—'],['原结算状态',p.settlement.state]]));
 if(p.settlement.versions.length)body+=section('已确认结算',table(['版本 / 期间','销售净额','确认成本','业务毛利','审批人 / 时间','结算依据'],
  p.settlement.versions.map(x=>tr([line('第 '+x.version+' 版')+line(x.period,true),m(x.totals.sale,p),m(x.totals.cost,p),m(x.totals.profit,p),line(x.who)+line(x.at,true),E(x.basis)])),
  [104,135,135,127,184,0],0),nc('charter:'+p.id));
 if(p.adjustments.length)body+=section('补充调整',table(['调整单','销售增减','采购增减','状态','生效依据','核算'],
  p.adjustments.map(x=>tr([E(x.ref),signed(x.saleDelta,p),signed(x.costDelta,p),tag(x.state),E(x.basis),x.state==='已确认'?nc('charter-adjustment:'+x.id):'—'])),[183,139,139,118,0,107],0));
 const logs=p.history.filter(h=>/结算|补充调整|撤回申请|settlement|adjustment/.test(h.text));
 return body+(logs.length?section('办理记录',history({history:logs})):'');
}
function sheetActions(p,v){
 let actions=btn('关闭','close');
 if(v.reviewing){
  if(approval)return actions+btn('审批处理','review','',true);
  const from=finance?'finance':'project';
  return actions+btn('撤回申请','withdraw')+anchor('查看审批',reviewUrl(p)+'&from='+from);
 }
 if(approval)return actions;
 if(v.canAdjust)return actions+btn('补充调整','adjustment');
 if(v.editable&&sheetTab!=='采购成本')actions+=btn('维护成本','sheet-tab','采购成本');
 if(p.state==='待收尾'&&v.editable){
  const submit=btn(v.state==='退回补充'?'重新提交':'提交结算','settle','',true);
  actions+=v.ready?submit:submit.replace('<button ','<button disabled title="'+E(v.gaps.join('，'))+'" ');
 }
 return actions;
}
function showSheet(){
 const p=project(),v=p&&settlementInfo(p);
 if(!v?.included){sheet=false;current='';updateSheetURL();error('未找到可查看的包机结算项目');return;}
 if(!proposal||proposal.id!==p.id)proposal={id:p.id,period:p.settlement.period||today().slice(0,7),
  note:p.settlement.note||[p.agreementBasis,...p.flights.map(f=>f.proof||f.cancelBasis)].filter(Boolean).join('、')};
 const views={'结算总览':overviewSheet,'销售收入':salesSheet,'采购成本':costsSheet,'航次与损失':riskSection,'收付明细':cashSheet};
 if(v.recorded)views['结算记录']=recordSheet;
 if(!views[sheetTab])sheetTab='结算总览';
 const tabs='<nav class="cs-tabs" aria-label="包机结算详情">'+Object.keys(views).map(x=>
  '<button type="button" data-ac="sheet-tab" data-id="'+x+'" aria-pressed="'+(x===sheetTab)+'">'+x+'</button>').join('')+'</nav>';
 ctx=null;
 open('包机结算','<div class="cs-sheet">'+sheetHead(p,v)+tabs+'<div class="cs-body">'+views[sheetTab](p,v)+'</div></div>','');
 $('#ac-footer').innerHTML='<div class="cs-export">'+link('导出结算','export-detail')+'</div>'+sheetActions(p,v);
}
function updateSheetURL(){
 if(!finance)return;
 const url=new URL(location.href);
 if(current)url.searchParams.set('id',current);else url.searchParams.delete('id');
 window.history.replaceState(null,'',url);
}
function startSheet(id){
 current=id;sheet=true;sheetTab='结算总览';sheetFocus=document.activeElement;
 updateSheetURL();showSheet();
}
function render(){
 if(finance)settlementList();
 else if(current)detail();else list();
 if(sheet)showSheet();
}
function detail(){const p=project();if(!p){root.innerHTML=window.AirList.html(head('包机项目',btn('返回','back'))+'<div class="ab-empty">未找到当前公司可查看的项目</div>');return;}const t=C.totals(p,funds,F);let actions=approval?anchor('查看项目',projectUrl(p,'owner')):'';
 if(approval&&qs.get('from')==='finance')actions=anchor('返回包机结算','../finance/air-settlement.html?business=aircharter&id='+encodeURIComponent(p.id));
 if(approval&&qs.get('from')==='project')actions=anchor('返回项目结算',projectUrl(p)+'&view=settle');if((role==='superadmin'||role==='owner')){if(p.review)actions+=btn('撤回申请','withdraw');if(p.state==='筹备中'&&!p.review)actions+=btn('提交启动','start','',true);if(['筹备中','执行中'].includes(p.state)&&!p.review&&!p.flights.some(f=>f.state==='已完成'))actions+=btn('取消项目','cancel');if(p.state==='待收尾'&&p.settlement.state==='已确认'&&!p.review)actions+=btn('结束项目','finish','',true);}if(p.review)actions+=approval&&(role==='superadmin'||p.review.nodes[p.review.at]===role)?btn('审批处理','review','',true):anchor('查看审批',reviewUrl(p));root.innerHTML=window.AirList.html(head(p.name,actions,true)+'<div id="ac-page-error" class="ab-error" role="alert" hidden></div><div class="ac-summary">'+tag(p.state)+line((p.kind||'包机')+' · '+p.route+' · '+p.from+' 至 '+p.to)+line(p.state==='筹备中'?planStatus(C.coverage(p,today())):'有效机位 '+t.qty+' 席 · 已售 '+t.sold+' 席 · '+(t.empty===null?'未售 '+t.unsold:'空置 '+t.empty)+' 席',true)+'</div><div class="ab-surface"><nav class="tab-bar ac-tabs">'+['项目资料','承诺与分销','航期机位','项目结算'].map(x=>'<button class="tab-item '+(tab===x?'active':'')+'" data-ac="tab" data-id="'+x+'">'+x+'</button>').join('')+'</nav></div><div class="ab-track ac-track">'+({项目资料:overview,承诺与分销:distribution,航期机位:flights,项目结算:settlement}[tab])(p)+'</div>');}

// 浏览器返回时重新读取原订单刚确认的成交及收付，避免旧页面保存时覆盖新结果。
window.addEventListener('pageshow',event=>{
 if(!event.persisted||dirty)return;
 db=approval?C.load():C.loadSettlement(!finance);
 funds=F?.load();render();
});
const layer=document.createElement('div');layer.className='ab-layer ac-layer';layer.innerHTML='<div id="ac-drawer" class="modal-overlay drawer-overlay" data-static="true" data-drawer-title-ready="true" aria-hidden="true"><div class="modal drawer-modal" role="dialog" aria-modal="true" aria-labelledby="ac-title"><div class="modal-header"><h2 id="ac-title" class="modal-title"></h2><button class="modal-close" data-layer-close-ready="true" data-ac="close" aria-label="关闭">×</button></div><div class="modal-body"><div id="ac-body"></div><div id="ac-error" class="ab-error" role="alert" hidden></div></div><div class="modal-footer" id="ac-footer"></div></div></div><div id="ac-confirm" class="modal-overlay" data-static="true" aria-hidden="true"><div class="modal modal-sm modal-confirm" role="dialog" aria-modal="true" aria-labelledby="ac-confirm-title"><div class="modal-header"><h2 id="ac-confirm-title">确认操作</h2></div><div class="modal-body" id="ac-confirm-text"></div><div class="modal-footer">'+btn('取消','ask-no')+btn('确认','ask-yes','',true)+'</div></div></div><div id="ac-toast" class="ab-toast" role="status" hidden></div>';document.body.append(layer);
const $=s=>layer.querySelector(s);function persist(){if(!C.save(db))throw Error('当前浏览器无法保存演示记录，请保留页面');}function toast(s){$('#ac-toast').textContent=s;$('#ac-toast').hidden=false;setTimeout(()=>$('#ac-toast').hidden=true,3000);}function error(s){const el=$('#ac-drawer').classList.contains('show')?$('#ac-error'):root.querySelector('#ac-page-error');if(el){el.textContent=s;el.hidden=false;el.scrollIntoView({block:'nearest'});}}
function open(title,html,action='save',button='保存'){
 const drawer=$('#ac-drawer');
 drawer.classList.toggle('cs-wide',sheet&&!ctx);
 drawer.querySelector('.modal-body').scrollTop=0;
 focusBefore=document.activeElement;dirty=false;$('#ac-title').textContent=title;$('#ac-body').innerHTML=html;$('#ac-error').hidden=true;$('#ac-footer').innerHTML=btn(sheet&&ctx?'返回结算':'关闭','close')+(action?btn(button,action,'',true):'');$('#ac-drawer').classList.add('show');$('#ac-drawer').setAttribute('aria-hidden','false');$('#ac-drawer').querySelector('button').focus();}
function close(){
 const done=()=>{
  dirty=false;
  if(sheet&&ctx){showSheet();return;}
  $('#ac-drawer').classList.remove('show','cs-wide');$('#ac-drawer').setAttribute('aria-hidden','true');ctx=null;
  if(sheet){
   sheet=false;proposal=null;
   if(finance){const id=current;current='';updateSheetURL();[...root.querySelectorAll('[data-ac=sheet]')].find(x=>x.dataset.id===id)?.focus({preventScroll:true});}
   else (sheetFocus?.isConnected?sheetFocus:root.querySelector('[data-ac=sheet]'))?.focus({preventScroll:true});
   sheetFocus=null;
  }else focusBefore?.focus();
 };if(dirty)ask('当前内容未保存，确认关闭吗？',done);else done();}
function ask(s,fn){
 askFn=fn;
 if(sheet){
  const box=$('#ac-error');box.hidden=false;
  box.innerHTML='<div class="cs-prompt"><span>'+E(s)+'</span>'+btn('取消','ask-no')+btn('确认','ask-yes','',true)+'</div>';
  box.scrollIntoView({block:'nearest'});box.querySelector('button').focus();return;
 }
 $('#ac-confirm-text').textContent=s;$('#ac-confirm').classList.add('show');$('#ac-confirm').setAttribute('aria-hidden','false');$('#ac-confirm').querySelector('button').focus();}
function form(){return Object.fromEntries([...$('#ac-body').querySelectorAll('[name]')].map(el=>[el.name,el.type==='checkbox'?el.checked:el.value]));}
function edit(kind,id=''){const p=project();ctx={kind,id};let b='',title='',submit='保存';
 const identity=()=>facts([['项目',p.name],['当前状态',p.state]]);
 if(kind==='new'||kind==='edit-project'){title=kind==='new'?'新建项目':'编辑资料';const d=kind==='new'?{name:'北京马累春季航次（演示）',route:'北京—马累',owner:'周伟',currency:'CNY',from:plus(today(),35),to:plus(today(),48),safety:''}:p;b=grid((!d.flights?.length?field('合同类型','kind',d.kind||'包机','text',['包机','切位']):'')+field('项目名称','name',d.name)+field('航线','route',d.route)+field('负责人','owner',d.owner)+(kind==='new'?field('币种','currency',d.currency,'text',['CNY','USD','EUR']):'')+field('开始日期','from',d.from,'date')+field('结束日期','to',d.to,'date')+field('启动参考量（席，选填）','safety',d.safety??'','number'));}
 if(kind==='agreement'){title='关联协议';b=grid(field('直签航司','airline',p.airline||'海南航空')+field('协议号','agreement',p.agreement||'HU-'+p.id)+field('签署依据','basis',p.agreementBasis||'航司直签协议（演示）'));}
 if(kind==='commitment'){
  const old=p.intentions.find(i=>i.id===id),f=p.flights.find(f=>f.id===old?.flight)||p.flights[0];
  if(!f)throw Error('请先登记计划航次');
  const d=old||{customer:'环游同行旅行社',channel:'纯票分销',confirmed:Math.min(10,f.qty),price:5500,
   basis:'分销承诺函（演示）'+(p.intentions.length+1),validUntil:f.date,responsibility:'未用席位按确认函分担（演示）'};
  title=id?'修订承诺':'登记承诺';submit='保存承诺';
  b=grid(field('航次','flight',f.id,'text',p.flights.map(x=>[x.id,x.date+' · '+x.out+' · '+x.cabin+' · '+x.qty+' 席']))+
   field('渠道','channel',d.channel,'text',['内部打包','纯票分销'])+field('承诺方','customer',d.customer)+
   field('承诺席数','confirmed',d.confirmed,'number')+field('约定单价（'+p.currency+'，选填）','price',d.price??'','number')+
   field('有效至','validUntil',d.validUntil,'date')+field('确认依据','basis',d.basis)+field('未用责任','responsibility',d.responsibility||''));
 }
 if(kind==='flight'){title=id?'编辑航次':'新增航次';const depart=p.flights.length&&plus(p.from,7)<=p.to?plus(p.from,7):p.from;const f=p.flights.find(x=>x.id===id)||{date:depart,returnDate:plus(depart,5)<=p.to?plus(depart,5):p.to,from:'PEK',to:'MLE',out:'HU7995',back:'HU7996',cabin:'经济舱G',qty:160,fixedCost:p.agreement?640000:'',basis:p.agreement?'航司确认函（演示）':''};b=grid(field('去程日期','date',f.date,'date')+field('返程日期','returnDate',f.returnDate,'date')+field('去程航班','out',f.out)+field('返程航班','back',f.back)+field('出发机场','from',f.from)+field('到达机场','to',f.to)+field('舱位','cabin',f.cabin)+field('计划席位','qty',f.qty,'number')+field('合同金额（签约后填）','fixedCost',f.fixedCost,'number')+field('散卖参考单价','retailPrice',f.retailPrice??4800,'number')+field('航司确认依据（签约后填）','basis',f.basis)+
 field('名单约定','partialRoster',f.orderTerms?.partialRoster===false?'一次交齐':'分批提交','text',['分批提交','一次交齐'])+field('交名单截止日','rosterDeadline',f.orderTerms?.rosterDeadline||plus(f.date,-3),'date')+
 (p.kind==='切位'?field('合同退位条件','returnPolicy',f.returnPolicy||'限期可退','text',['限期可退','不可退位'])+field('最晚退位日','returnBy',f.returnBy||plus(f.date,-7),'date')+field('合同可退席数','returnLimit',f.returnLimit||Math.min(f.qty,20),'number'):''));}
 if(kind==='import-flight'){
  title='引用采购';
  const matches=inventory.filter(x=>x.company===p.company&&x.agreement===p.agreement&&x.supplier===p.airline&&x.currency===p.currency&&x.date>=p.from&&x.returnDate<=p.to);
  if(!matches.length){
   open(title,line('暂无同协议、同币种且在项目日期内的未关联采购。')+line('可在航期机位新增航次，或查看原采购的协议与日期。',true)+anchor('查看机位管理','../tour/resource-procurement-inventory.html?kind=air'),'');return;
  }
  b=field('已确认包机采购','purchase',matches[0].id,'text',matches.map(f=>[f.id,f.id+' · '+f.date+' · '+f.qty+'席 · '+f.agreement]));submit='确认引用';
 }
 if(kind==='payment-node'){title='新增付款节点';b=grid(field('节点名称','name',['一押','二押','尾款'][p.payments.length]||'补款')+field('付款日期','date',today(),'date')+field('计划金额','amount',Math.min(p.payments.length>=2?384000:128000,C.totals(p,funds,F).fixed-p.payments.reduce((s,x)=>s+x.amount,0)),'number'));}
 if(kind==='start'){title='提交启动';const t=C.totals(p,funds,F),i=C.coverage(p,today());b=identity()+facts([...coverageFacts(p,i),['合同金额',m(t.fixed,p)]])+field('启动依据及风险说明','reason','按直签协议启动，未售席位由航服承担（演示）','textarea');submit='提交审批';}
 if(kind==='allocate'){title='分配机位';const f=p.flights.find(x=>x.state==='可分销'&&x.date>=today()&&C.flightStats(p,x).public>0);
 if(!f)throw Error('当前没有可投放的公共余位，请核对航期与份额');
 const references=availableCommitments(p);
 b=(references.length?field('引用签前承诺（选填）','reference','','text',[['','直接分配'],...references.map(i=>[i.id,C.flight(p,i.flight).date+' · '+i.customer+' · 可引用 '+i.remaining+' 席'])]):'')+
  grid(field('航次','flight',f.id,'text',[...p.flights.filter(f=>f.state==='可分销'&&f.date>=today()&&C.flightStats(p,f).public>0).map(f=>[f.id,f.date+' '+f.out+' · 公共余位'+C.flightStats(p,f).public])])+field('销售方式','channel','纯票分销','text',C.channels)+field('分销方 / 产品部门','customer','环游同行旅行社')+field('关联团期（内部必填）','group')+field('分配数量','qty',Math.min(10,C.flightStats(p,f).public),'number')+field('供票单价','price',5500,'number')+field('可售截止日','validUntil',f.date,'date')+field('名单约定','partialRoster',f.orderTerms?.partialRoster===false?'一次交齐':'分批提交','text',['分批提交','一次交齐'])+field('交名单截止日','rosterDeadline',f.orderTerms?.rosterDeadline||f.date,'date')+field('可售范围','scope','本航次往返经济舱')+field('收回条件','condition','仅收回未售数量'));submit='确认分配';}
 if(kind==='release'){
  const a=C.allocation(p,id),f=C.flight(p,a.flight);
  title='收回未售份额';submit='确认收回';
  b=facts([['分销方',a.customer],['航次',f.date+' '+f.out],['分配数量',a.qty+' 席'],['未售份额',(a.qty-C.allocatedSold(p,a))+' 席']])+
   grid(field('收回数量','qty',1,'number')+field('收回依据','reason','分销方退回未售席位（演示）'));
 }
 if(kind==='supplement'){
  const eligible=saleShares(p);
  if(!eligible.length)throw Error('没有可用的分销份额');
  const a=eligible.find(a=>a.channel==='纯票分销')||eligible[0];
  title='补录系统外成交';submit='确认补录';
  b='<p class="ab-muted">仅用于系统外已签署的供票确认单。系统订单确认后已计入成交，名单和退改请回原单办理。</p>'+
   field('航次与分销份额','allocation',a.id,'text',eligible.map(x=>{
    const f=C.flight(p,x.flight);
    return [x.id,[f.date,f.out,x.customer,x.group||x.channel,'剩余 '+(x.qty-C.allocatedSold(p,x))+' 席',m(x.price,p)+'/席','份额 '+(p.allocations.indexOf(x)+1)].join(' · ')];
   }))+
   grid(field('系统外供票确认单号','order','CONF-DEMO-'+(p.deals.length+1))+field('签署依据','basis','双方签署的供票确认单（演示）')+
    field('成交席数','qty',1,'number')+field('成交金额（'+p.currency+'）','amount',a.price,'number'));
 }
 if(kind==='return'){title='纳入生效退改';const d=p.deals.find(d=>d.id===id);b=facts([['原成交',d.order],['有效座位',C.saleQty(p,d)+' 席']])+grid(field('退回座位','qty',1,'number')+field('客户金额变化（减项）','saleDelta',-C.round(d.amount/d.qty),'number')+field('已生效退改单','ref','TG-'+Date.now())+field('退改生效依据','basis','原票退改结果（演示）'));submit='确认纳入';}
 if(kind==='supplier-return'){
  const f=C.flight(p,id);title='航司确认退位';submit='确认退位';
  b=facts([['原合同',f.qty+' 席'],['可退公共余位',C.returnable(p,f,today())+' 席'],['退位期限',f.returnBy],['剩余合同金额',m(C.breakdown(p,f).net,p)]])+
   grid(field('航司确认退回席数','qty',1,'number')+field('本次实际减免金额','credit',C.round(f.fixedCost/f.qty),'number')+field('航司确认凭据','ref','TW-'+Date.now()));
 }
 if(kind==='cancel-flight'){
  const f=C.flight(p,id);title='取消航次';submit='确认取消航次';
  b=facts([['航次',f.date+' '+f.out],['有效成交',C.flightStats(p,f).sold+' 席']])+grid(field('取消原因','reason','航司取消本航次（演示）')+field('航司取消确认及费用依据','basis','航司取消确认函，费用另核（演示）'));
 }
 if(kind==='complete'){title='确认航次完成';const f=C.flight(p,id);b=facts([['航次',f.date+' '+f.out+' / '+f.returnDate+' '+f.back],['有效成交',C.flightStats(p,f).sold+' 席']])+grid(field('实际完成日期','date',f.returnDate,'date')+field('实际承运数量','actual',C.flightStats(p,f).sold,'number')+field('承运凭据类型','proofType','包机乘机凭据','text',['包机乘机凭据','票号清单'])+field('承运清单或凭据编号','proof','承运清单 '+f.id+'（演示）')+field('未用席位承担方','owner','航服')+field('责任依据','responsibility',p.agreementBasis));submit='确认完成';}
 if(kind==='flight-view'){const f=C.flight(p,id),s=C.flightStats(p,f);title='航次详情';b=facts([['航段',f.from+' → '+f.to+' → '+f.from],['航班',f.out+' / '+f.back],['出发 / 返程',f.date+' / '+f.returnDate],['采购 / 已售',f.qty+' / '+s.sold+' 席'],['合同原额',m(f.fixedCost,p)],['散卖参考单价',m(f.retailPrice,p)],['确认退位',C.breakdown(p,f).returned+' 席'],['合同净额',m(C.breakdown(p,f).net,p)],['供应确认',f.basis],['完成日期',f.completedAt||'未完成'],['承运凭据',f.proofType+' '+f.proof],['关联采购',f.stockId||f.purchase||'项目确认航次'],['退位条件',f.returnPolicy==='限期可退'?f.returnBy+' 前最多退 '+f.returnLimit+' 席':f.returnPolicy||'整机承包'],['名单截止',f.orderTerms?.rosterDeadline||'见分销约定'],['取消依据',f.cancelBasis||'—']])+
 (f.releases||[]).map(x=>line(x.date+' · '+x.ref+' · 已退 '+x.qty+' 席 · 减免 '+m(x.credit,p))).join('')+
 (f.stockId||f.purchase?anchor('查看采购',stockUrl(f))+anchor('付款安排',stockUrl(f)+'&view=payments'):'');open(title,b,'');return;}
 if(kind==='cost'){title=id?'编辑其他成本':'新增其他成本';const c=p.otherCosts.find(c=>c.id===id)||{name:'地面服务费',amount:1200,basis:'服务费确认单 '+p.id+'-'+(p.otherCosts.length+1),confirmed:true};b=grid(field('费用项目','name',c.name)+field('金额','amount',c.amount,'number')+field('费用依据','basis',c.basis)+field('确认情况','confirmed',c.confirmed?'yes':'no','text',[['no','待确认'],['yes','已确认']]));}
 if(kind==='zero'){title='确认零费用';b=field('无其他成本的核对依据','basis','已核对合同，无其他支出（演示）');submit='确认零费用';}
 if(kind==='review'){title='审批处理';const v=p.review,t=C.totals(p,funds,F);b=identity()+facts([['申请事项',v?.kind==='start'?'项目启动':v?.kind==='settlement'?'项目结算':'补充调整'],['启动 / 结算依据',v?.kind==='start'?p.approvalReason:p.settlement.note||'见补充调整记录'],...(v?.kind==='start'?[...coverageFacts(p,C.coverage(p,today())),['合同金额',m(t.fixed,p)],['直签协议',p.agreement]]:[['销售净额',m(t.sale,p)],['确认成本',m(t.cost,p)]])])+(v?.kind==='adjustment'?facts([['销售增减',m(p.adjustments.find(a=>a.id===v.adjustment).saleDelta,p)],['采购增减',m(p.adjustments.find(a=>a.id===v.adjustment).costDelta,p)],['调整依据',p.adjustments.find(a=>a.id===v.adjustment).basis]]):'')+grid(field('审批结果','decision','通过','text',['通过','退回'])+field('审批意见','opinion','已核对协议与本次申请（演示）','textarea'));submit='确认审批';}
 if(kind==='cancel'){title='取消项目';b=identity()+grid(field('取消原因','reason','航司调整计划（演示）','textarea')+field('航司取消确认及费用依据','basis','航司确认函，费用另核（演示）'));submit='确认取消';}
 if(kind==='finish'){title='结束项目';const t=C.totals(p,funds,F);b=facts([['应收余额',m(t.receivable,p)],['应付余额',m(t.payable,p)],['待补成本凭证',m(t.invoicePending,p)],['结算状态',p.settlement.state]])+field('项目结束依据','basis','项目结算已确认（演示）');submit='确认结束';}
 if(kind==='adjustment'){title='补充调整';b=grid(field('销售增减','saleDelta',0,'number')+field('采购增减','costDelta',800,'number')+field('调整单号','ref','TZ-'+p.id+'-'+(p.adjustments.length+1))+field('生效依据','basis','航司费用补收确认单（演示）','textarea'));submit='提交财务';}
 if(kind==='payment'){
  title='协议付款清单';const s=C.paymentSource(p,id,role),n=p.payments.find(n=>n.id===id),v=info(p,n);
  b=facts([['直签航司',s.supplier],['协议 / 节点',s.agreement+' / '+s.node],['节点金额',m(s.total,p)],['已付净额',m(v.paid,p)],['在途申请',m(v.occupied,p)],['可申请',m(v.available,p)],['付款日期',s.date],['原付款依据',n.ref||v.old?.receipt||'—'],['申请记录',v.requests||'—'],['实际付款回单',v.slips||'—'],['收款账户',v.old?.account||s.account],['账户审核',v.old?.approved?'已审核':'待财务审核']]);
  submit=v.available&&!v.requests?'进入付款申请':'查看付款记录';
 }
 open(title,b,'save',submit);
 const fieldByName=name=>$('#ac-body [name="'+name+'"]');
 if(kind==='commitment'){
  fieldByName('flight').onchange=()=>{fieldByName('validUntil').value=C.flight(p,fieldByName('flight').value).date;};
  fieldByName('channel').onchange=()=>{
   const internal=fieldByName('channel').value==='内部打包';
   fieldByName('customer').value=internal?'海岛产品部':'环游同行旅行社';
   fieldByName('price').value=internal?5000:5500;
  };
 }
 if(kind==='supplement'){
  const recalc=()=>{fieldByName('amount').value=C.round(C.allocation(p,fieldByName('allocation').value).price*Number(fieldByName('qty').value));};
  fieldByName('allocation').onchange=recalc;fieldByName('qty').oninput=recalc;
 }
 if(kind==='flight'&&p.kind==='切位'){
  const showPolicy=()=>{for(const k of ['returnBy','returnLimit'])fieldByName(k).closest('label').hidden=fieldByName('returnPolicy').value!=='限期可退';};
  fieldByName('returnPolicy').onchange=showPolicy;showPolicy();
 }
 if(kind==='allocate'){
  const channel=fieldByName('channel'),group=fieldByName('group');
  const selectBuyer=()=>{
   const internal=channel.value==='内部打包',f=C.flight(p,fieldByName('flight').value);
   fieldByName('customer').value=internal?'海岛产品部':channel.value==='余位散卖'?'航服散客销售':'环游同行旅行社';
   fieldByName('price').value=internal?5000:5500;
   group.closest('label').hidden=!internal;group.value=internal?p.allocations.find(a=>a.group&&a.flight===f.id)?.group||C.sampleGroup(f):'';
  };
  const reference=fieldByName('reference'),selector=fieldByName('flight');
  const setFlight=()=>{
   const f=C.flight(p,selector.value);
   fieldByName('validUntil').value=f.date;
   fieldByName('rosterDeadline').value=f.orderTerms?.rosterDeadline||f.date;
   fieldByName('partialRoster').value=f.orderTerms?.partialRoster===false?'一次交齐':'分批提交';
   fieldByName('qty').value=Math.min(10,C.flightStats(p,f).public);
   selectBuyer();
  };
  selector.onchange=setFlight;channel.onchange=selectBuyer;selectBuyer();
  if(reference)reference.onchange=()=>{
   const i=availableCommitments(p).find(i=>i.id===reference.value);
   selector.disabled=channel.disabled=fieldByName('customer').readOnly=!!i;
   if(i){selector.value=i.flight;channel.value=i.channel;}
   setFlight();
   if(!i)return;
   fieldByName('customer').value=i.customer;fieldByName('qty').value=i.remaining;
   if(C.num(i.price))fieldByName('price').value=i.price;
  };
 }

}
function save(){const d=form(),p=project(),{kind,id}=ctx;let next=null;
 switch(kind){case'new':next=C.create(db,d,role);break;case'edit-project':C.saveProject(p,d,role);break;case'agreement':C.saveAgreement(p,d,role);break;case'commitment':C.saveCommitment(p,d,role,id);break;case'flight':C.saveFlight(db,p,d,role,id);break;case'import-flight':{const f=inventory.find(f=>f.id===d.purchase);if(!f)throw Error('请选择已确认采购');C.importFlight(db,p,f,role);break;}case'payment-node':C.addPayment(p,d,role);break;case'start':C.submitStart(p,d.reason,role,today());break;case'allocate':C.allocate(p,d,role,today());break;case'release':C.release(p,id,d.qty,d.reason,role);break;case'supplement':C.supplementSale(db,p,d,role,today(),projectOrders());break;case'return':C.recordReturn(p,{...d,deal:id,costDelta:0},role);break;case'supplier-return':C.returnSeats(p,id,d,role,today());break;case'cancel-flight':C.cancelFlight(p,id,d,role);break;case'complete':C.completeFlight(p,id,d,role);break;case'cost':C.cost(p,{...d,confirmed:d.confirmed==='yes'},role,id);break;case'zero':C.zeroCosts(p,d.basis,role);break;case'review':C.review(p,d.decision,d.opinion,role,funds,F);break;case'cancel':C.cancel(p,d,role);break;case'finish':C.finish(p,d.basis,role);break;case'adjustment':C.adjustment(p,d,role);break;case'payment':{const funds=window.AirFunds.load(),src=C.connectPayment(p,id,funds,role);if(!window.AirFunds.save(funds))throw Error('付款依据未保存');persist();dirty=false;location.href='../finance/air-funds.html?tab='+encodeURIComponent('付款办理')+(F.sourceBalance(funds,src).available&&!funds.requests.some(x=>x.source===src.id)?'&source=':'&purchase=')+encodeURIComponent(src.id)+'&actor=finance';return;}}
 persist();dirty=false;
 if(sheet){ctx=null;sheetTab=['zero','cost'].includes(kind)?'采购成本':'结算总览';render();toast(kind==='adjustment'?'已提交审批':'已保存');return;}
 close();if(next){location.href=projectUrl(next);return;}render();toast('已保存');
}
function download(name,rows){const cell=v=>{let s=String(v??'');if(/^[=+@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function action(a,id){
 if(sheet&&askFn){
  const run=askFn;askFn=null;$('#ac-error').hidden=true;$('#ac-error').replaceChildren();
  if(a==='ask-yes')return run();
  if(a==='ask-no'||a==='close')return;
 }
 if(a==='sheet')return startSheet(id);
 if(sheet&&a==='settle'){
  const p=project();
  if(!settlementInfo(p).ready)return;
  const period=proposal.period||today().slice(0,7),note=proposal.note.trim()||p.agreementBasis;
  C.submitSettlement(p,{period,note},role);
  persist();sheetTab='结算总览';proposal=null;render();toast('已提交项目结算');return;
 }
 if(a==='sheet-tab'){sheetTab=id;return showSheet();}
 if(a==='scope'){scope=id;return render();}
 if(finance&&a==='export')return exportSettlements();
 if(finance&&a==='reset'){scope='全部';filter={keyword:'',currency:''};return render();}
 if(a==='withdraw-commitment')return ask('撤销这笔承诺？保留原记录并重新计算本航次未覆盖席数。',()=>{
  C.withdrawCommitment(project(),id,role);persist();render();
 });
 if(['new','edit-project','agreement','commitment','flight','import-flight','payment-node','start','allocate','release','supplement','return','supplier-return','cancel-flight','complete','flight-view','cost','zero','review','cancel','finish','adjustment','payment'].includes(a))return edit(a,id);
 if(a==='close')return close();if(a==='ask-no'){askFn=null;$('#ac-confirm').classList.remove('show');$('#ac-confirm').setAttribute('aria-hidden','true');return;}if(a==='ask-yes'){const fn=askFn;askFn=null;$('#ac-confirm').classList.remove('show');$('#ac-confirm').setAttribute('aria-hidden','true');fn?.();return;}if(a==='save')return save();if(a==='tab'){tab=id;if(!approval&&!finance){const u=new URL(location.href);u.searchParams.set('view',({'承诺与分销':'sales','航期机位':'flights','项目结算':'settle'})[tab]||'project');window.history.replaceState(null,'',u);}return render();}if(a==='view'){current=id;return render();}if(a==='back'){if(approval||finance){current='';return render();}location.href='air-charters.html?actor='+role;return;}if(a==='reset'){filter={keyword:'',state:'',currency:''};return render();}if(a==='withdraw')return ask('撤回本项目当前申请？已登记成交和原结算保持。',()=>{C.withdraw(project(),role);persist();sheetTab='结算总览';render();});
 if(a==='export')download('包机项目.csv',[['项目编号','项目','合同类型','航线','开始日期','结束日期','币种','航次席位','已覆盖','未覆盖','已售','未售','实际空置','状态'],...filtered().map(p=>{
  const t=C.totals(p,funds,F),s=C.coverage(p,today()),plan=p.state==='筹备中',sold=!plan&&p.state!=='已取消';
  return [p.id,p.name,p.kind||'包机',p.route,p.from,p.to,p.currency,t.qty,plan&&s.flights.length?s.covered:'',plan&&s.flights.length?s.gap:'',sold?t.sold:'',sold?t.unsold:'',t.empty,p.state];
 })]);
 if(a==='export-detail'){const p=project(),t=C.totals(p,funds,F);download('包机项目结算-'+p.id+'.csv',[['项目','币种','供票销售净额','合同成本净额','其他确认成本','确认总成本','业务毛利','已售','实际空置','未收净额','未付净额','待票','结算状态'],[p.id,p.currency,t.sale,t.fixed,t.other,t.cost,t.profit,t.sold,t.empty,t.receivable,t.payable,t.invoicePending,p.settlement.state],[],['航次','原合同席位','已退航司','减免金额','实际承运','未用席位','原成本内含未用金额','承担方','承运或取消依据'],...p.flights.map(f=>{const v=C.breakdown(p,f);return [f.date+' '+f.out,f.qty,v.returned,v.credit,f.actual,v.empty,v.included,v.empty===null?'':v.owner,f.proof||f.cancelBasis||f.state];}),[],['原结算版本','期间','销售净额','确认总成本','业务毛利','依据'],...p.settlement.versions.map(v=>[v.version,v.period,v.totals.sale,v.totals.cost,v.totals.profit,v.basis]),[],['补充调整','销售增减','采购增减','状态','依据'],...p.adjustments.map(x=>[x.ref,x.saleDelta,x.costDelta,x.state,x.basis])]);}
}
for(const el of [root,layer])el.addEventListener('click',e=>{const b=e.target.closest('[data-ac]');if(!b)return;e.preventDefault();try{action(b.dataset.ac,b.dataset.id||'');}catch(err){error(err.message);}});
root.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='ac-search'){filter=Object.fromEntries(new FormData(e.target));if(finance)scope='全部';render();}});root.addEventListener('change',e=>{if(e.target.id==='ac-role'){role='superadmin';render();}});function changeField(e){
 const name=e.target.name;if(!name)return;
 if(sheet&&!ctx&&['note','period'].includes(name)){proposal[name]=e.target.value;return;}
 dirty=true;
}
layer.addEventListener('input',changeField);layer.addEventListener('change',changeField);
document.addEventListener('keydown',e=>{const el=$('#ac-confirm').classList.contains('show')?$('#ac-confirm'):$('#ac-drawer').classList.contains('show')?$('#ac-drawer'):null;if(!el)return;if(e.key==='Escape'){e.preventDefault();action(el.id==='ac-confirm'?'ask-no':'close','');}if(e.key==='Tab'){const fs=[...el.querySelectorAll('button,input,select,textarea,a')].filter(x=>!x.disabled&&x.offsetParent!==null);if(e.shiftKey&&document.activeElement===fs[0]){e.preventDefault();fs.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===fs.at(-1)){e.preventDefault();fs[0]?.focus();}}});window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});persist();render();
})();
