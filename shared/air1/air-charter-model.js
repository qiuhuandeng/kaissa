/* 包机项目原型：项目内办理记录；不自动改写采购、票务订单或真实财务。 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AirCharter=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const key='caesar-air1-charter-v1',company='北京凯撒航空服务有限公司';
const roles={superadmin:{name:'超级管理员',id:'superadmin',kind:'superadmin',company,cost:true,write:true},owner:{name:'周伟 · 包机负责人',id:'zhou',company},supervisor:{name:'王强 · 票务主管',id:'wang',company},ticket:{name:'孙丽 · 票务',id:'sun',company},finance:{name:'李梅 · 结算财务',id:'li',company},other:{name:'其他公司',id:'other',company:'上海凯撒旅游'}};
const channels=['内部打包','纯票分销','余位散卖'];
const copy=x=>JSON.parse(JSON.stringify(x)),round=n=>Math.round(Number(n)*100)/100;
const num=n=>n!==''&&n!==null&&n!==undefined&&Number.isFinite(Number(n));
const date=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&Number.isFinite(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const id=p=>p+Date.now()+Math.random().toString(36).slice(2,6);
function must(ok,msg){if(!ok)throw Error(msg);}
function amount(n,label,negative=false){must(num(n)&&Math.abs(Number(n))<1e12&&(negative||Number(n)>=0)&&Math.abs(Number(n)*100-Math.round(Number(n)*100))<0.0001,label+'须填写有效的两位小数金额');return round(n);}
function integer(n,label,zero=false){must(num(n)&&Number.isSafeInteger(Number(n))&&Number(n)>=(zero?0:1),label+'须为'+(zero?'非负':'正')+'整数');return Number(n);}
function text(v,label){must(String(v||'').trim(),label+'不能为空');return String(v).trim();}
function access(p,r,allowed){if(r==='superadmin')return;must(roles[r]&&p.company===roles[r].company,'不在当前公司范围内');if(allowed)must(allowed.includes(r),'当前岗位无权办理此事项');}
function log(p,r,message){p.history.unshift({time:new Date().toLocaleString('zh-CN'),who:roles[r].name,text:message});}
function visible(db,r){return db.projects.filter(p=>(r==='superadmin'||p.company===roles[r]?.company));}
function planning(p,r){access(p,r,['owner']);must(p.state==='筹备中'&&!p.review,'当前项目资料已提交或已生效');}
function running(p,r){access(p,r,['owner']);must(p.state==='执行中'&&!p.review,'当前项目不能调整经营资料');}
function flight(p,fid){const f=p.flights.find(f=>f.id===fid);must(f,'航次不存在');return f;}
function allocation(p,aid){const a=p.allocations.find(a=>a.id===aid);must(a,'分销份额不存在');return a;}
function saleQty(p,d){return d.qty-p.returns.filter(x=>x.deal===d.id).reduce((n,x)=>n+x.qty,0);}
function allocatedSold(p,a){return p.deals.filter(d=>d.allocation===a.id).reduce((n,d)=>n+saleQty(p,d),0);}
function rosterTerms(d,departure){
 must(date(d.rosterDeadline)&&d.rosterDeadline<=departure,'交名单日期不能晚于出发');
 return {rosterDeadline:d.rosterDeadline,partialRoster:d.partialRoster!=='一次交齐'&&d.partialRoster!==false,changeDeadline:d.rosterDeadline,changeRule:d.condition||'变更按航司确认办理',basis:d.basis||d.scope};
}
const returnedSeats=f=>(f.releases||[]).reduce((n,x)=>n+x.qty,0);
const flightCredit=f=>round((f.releases||[]).reduce((n,x)=>n+x.credit,0));
function returnable(p,f,today){
 if(p.kind!=='切位'||p.state!=='执行中'||f.state!=='可分销'||f.returnPolicy!=='限期可退'||today>f.returnBy)return 0;
 return Math.min(flightStats(p,f).public,Math.max(0,f.returnLimit-returnedSeats(f)));
}
function returnSeats(p,fid,d,r,today){
 running(p,r);const f=flight(p,fid),qty=integer(d.qty,'退位数量');
 must(date(today)&&qty<=returnable(p,f,today),'仅可按合同在期限内退回未分配的公共余位');
 const credit=amount(d.credit,'航司确认减免'),ref=text(d.ref,'航司确认凭据');
 must(!p.flights.some(x=>x.releases?.some(y=>y.ref===ref)),'该退位凭据已登记');
 must(credit<=round(f.fixedCost-flightCredit(f)),'减免超过原合同剩余金额');
 (f.releases||=[]).push({qty,credit,ref,date:today});
 log(p,r,f.out+' 航司确认退位 '+qty+' 席，减免 '+credit+'，凭据 '+ref);
}
function breakdown(p,f){
 const s=flightStats(p,f),credit=flightCredit(f),returned=returnedSeats(f);
 // 等额分摊仅用于解释原合同金额，不进入其他成本。
 return {returned,credit,net:num(f.fixedCost)?round(f.fixedCost-credit):null,retained:round(f.fixedCost*returned/f.qty-credit),
  empty:s.empty,unsold:s.unsold,noShow:s.empty===null?null:s.sold-f.actual,
  included:s.empty===null?null:round(f.fixedCost*s.empty/f.qty),
  owner:f.owner||'航服',basis:f.responsibility||p.agreementBasis};
}
function cancelFlight(p,fid,d,r){
 running(p,r);const f=flight(p,fid);must(f.state==='可分销','航次已处理');
 must(!flightStats(p,f).sold,'仍有有效成交，先从原订单办理退改');
 const reason=text(d.reason,'取消原因'),basis=text(d.basis,'航司确认及费用依据');
 Object.assign(f,{state:'已取消',cancelBasis:basis,cancelReason:reason});
 if(p.flights.every(x=>x.state==='已取消')){p.state='已取消';p.cancelBasis=basis;}
 else if(!p.flights.some(x=>x.state==='可分销'))p.state='待收尾';
 log(p,r,'取消 '+f.date+' '+f.out+' '+reason+'，'+basis+'，原合同款保留待核');
}
function flightStats(p,f){const aa=p.allocations.filter(a=>a.flight===f.id),allocated=aa.reduce((n,a)=>n+a.qty,0),sold=aa.reduce((n,a)=>n+allocatedSold(p,a),0);const qty=f.qty-returnedSeats(f);
 return {qty,allocated,sold,public:f.state==='已取消'?0:qty-allocated,unbooked:allocated-sold,unsold:qty-sold,empty:f.state==='已完成'?qty-f.actual:null};}
function receivedAmount(d,funds,F){
 const order=d.ticketOrder&&funds?.orders?.find(o=>o.id===d.order);
 return order&&F?F.received(funds,order):d.received;
}
function totals(p,funds,F){

 const ff=p.flights.filter(f=>f.state!=='已取消'),qty=ff.reduce((n,f)=>n+flightStats(p,f).qty,0),sold=ff.reduce((n,f)=>n+flightStats(p,f).sold,0),publicQty=ff.reduce((n,f)=>n+flightStats(p,f).public,0);
 const sale=round(p.deals.reduce((n,d)=>n+d.amount,0)+p.returns.reduce((n,x)=>n+x.saleDelta,0));
 const fixed=p.flights.some(f=>!num(f.fixedCost))?null:round(p.flights.reduce((n,f)=>n+Number(f.fixedCost)-flightCredit(f),0)+p.returns.reduce((n,x)=>n+x.costDelta,0));
 const other=p.otherCosts.length?p.otherCosts.some(c=>!c.confirmed)?null:round(p.otherCosts.reduce((n,c)=>n+c.amount,0)):p.zeroCostBasis?0:null;
 const adjustments=p.adjustments.filter(a=>a.state==='已确认');const saleAdj=round(adjustments.reduce((n,a)=>n+a.saleDelta,0)),costAdj=round(adjustments.reduce((n,a)=>n+a.costDelta,0));
 const cost=fixed===null||other===null?null:round(fixed+other+costAdj),netSale=round(sale+saleAdj),received=round(p.deals.reduce((n,d)=>n+receivedAmount(d,funds,F),0));
 const paid=round(p.payments.reduce((n,x)=>n+(funds&&F?paymentInfo(p,x,funds,F).paid:x.paid),0)),invoiced=round(p.invoiceAmount||0);
 return {qty,sold,public:publicQty,unbooked:qty-publicQty-sold,unsold:qty-sold,empty:ff.length&&ff.every(f=>f.state==='已完成')?ff.reduce((n,f)=>n+flightStats(p,f).empty,0):null,sale:netSale,fixed,other,cost,profit:cost===null?null:round(netSale-cost),received,paid,receivable:round(netSale-received),payable:cost===null?null:round(cost-paid),invoiced,invoicePending:cost===null?null:Math.max(0,round(cost-invoiced))};
}
// 每班单独看分销承诺。承诺只用于签前风险判断，库存和收入仍由分配和成交计算。
const refKey=s=>String(s??'').normalize('NFKC').trim().toUpperCase();
const scheduleKey=f=>[f.date,f.returnDate,f.out,f.back,f.from,f.to,f.cabin].join('|');
function commitmentState(p,i,today){
 if(i.withdrawn)return '已撤销';
 if(i.replaced)return '已修订';
 if(!Number.isSafeInteger(i.confirmed)||i.confirmed<=0)return '未承诺';
 if(date(i.validUntil)&&i.validUntil<today)return '已过期';
 const f=p.flights.find(f=>f.id===i.flight);
 if(f?.state==='已取消')return '航次取消';
 if(!f||!date(i.validUntil)||!refKey(i.basis)||!refKey(i.responsibility)||!refKey(i.customer))return '资料不全';
 if(i.schedule&&i.schedule!==scheduleKey(f))return '航次已变';
 return '有效';
}
function coverage(p,today){
 const active=[],history=[];
 for(const i of p.intentions){
  const state=commitmentState(p,i,today);
  if(state==='有效')active.push(i);else history.push({...i,state});
 }
 const flights=p.flights.filter(f=>f.state!=='已取消').map(f=>{
  const commitments=active.filter(i=>i.flight===f.id),qty=f.qty;
  const confirmed=commitments.reduce((sum,i)=>sum+i.confirmed,0),covered=Math.min(qty,confirmed);
  return {f,qty,confirmed,covered,gap:qty-covered,excess:confirmed-covered,commitments};
 });
 const total=key=>flights.reduce((n,x)=>n+x[key],0);
 return {flights,active,history,qty:total('qty'),confirmed:total('confirmed'),covered:total('covered'),gap:total('gap'),excess:total('excess')};
}
function saveCommitment(p,d,r,iid=''){
 planning(p,r);
 const f=flight(p,d.flight),old=iid&&p.intentions.find(i=>i.id===iid);
 if(iid)must(old&&!old.withdrawn&&!old.replaced,'承诺已变更，请核对原记录');
 must(['内部打包','纯票分销'].includes(d.channel),'请核对承诺渠道');
 const row={id:id('COM'),flight:f.id,schedule:scheduleKey(f),departure:f.date,out:f.out,
  customer:text(d.customer,'承诺方'),channel:d.channel,confirmed:integer(d.confirmed,'承诺席数'),
  price:num(d.price)?amount(d.price,'约定单价'):null,validUntil:d.validUntil,
  basis:text(d.basis,'承诺依据'),responsibility:text(d.responsibility,'未用责任')};
 must(date(row.validUntil)&&row.validUntil<=f.date,'承诺有效期不得晚于航次出发日');
 must(!p.intentions.some(i=>i!==old&&!i.replaced&&!i.withdrawn&&i.flight===f.id&&
  refKey(i.customer)===refKey(row.customer)&&refKey(i.basis)===refKey(row.basis)),'本航次已登记该承诺，请在原记录修订');
 if(old)old.replaced=row.id;
 p.intentions.push(row);
 log(p,r,(old?'修订':'登记')+'承诺 '+f.date+' '+row.customer+' '+row.confirmed+'席 · '+row.basis);
 return row;
}
function withdrawCommitment(p,iid,r){
 planning(p,r);const row=p.intentions.find(i=>i.id===iid);
 must(row&&!row.replaced&&!row.withdrawn,'承诺已变更，请核对原记录');
 row.withdrawn=true;log(p,r,'撤销承诺 '+row.customer+' '+row.confirmed+'席 · '+row.basis);
}
function create(db,data,r){access({company},r,['owner']);const p={id:id('HFCH'),kind:data.kind==='切位'?'切位':'包机',company,name:text(data.name,'项目名称'),route:text(data.route,'航线'),owner:text(data.owner,'负责人'),currency:data.currency||'CNY',from:data.from,to:data.to,safety:data.safety===''?null:integer(data.safety,'启动参考量',true),state:'筹备中',agreement:'',airline:'',agreementBasis:'',approvalReason:'',intentions:[],flights:[],allocations:[],deals:[],returns:[],otherCosts:[],payments:[],zeroCostBasis:'',invoiceAmount:0,invoiceBasis:'',history:[],review:null,settlement:{state:'未提交',versions:[]},adjustments:[]};must(['CNY','USD','EUR'].includes(p.currency),'请选择币种');must(date(p.from)&&date(p.to)&&p.to>=p.from,'项目日期范围无效');db.projects.unshift(p);log(p,r,'建立包机项目');return p;}
function saveProject(p,d,r){planning(p,r);const safety=d.safety===''?null:integer(d.safety,'启动参考量',true);must(date(d.from)&&date(d.to)&&d.to>=d.from,'项目日期范围无效');must(p.flights.every(f=>f.date>=d.from&&f.returnDate<=d.to),'日期范围不能排除已有航次');const name=text(d.name,'项目名称'),route=text(d.route,'航线'),owner=text(d.owner,'负责人');if(d.kind&&d.kind!==(p.kind||'包机')){must(!p.flights.length,'已有航次，请按原合同类型维护');p.kind=d.kind==='切位'?'切位':'包机';}Object.assign(p,{name,route,owner,from:d.from,to:d.to,safety});log(p,r,'更新项目资料');}
function saveAgreement(p,d,r){planning(p,r);const airline=text(d.airline,'直签航司'),agreement=text(d.agreement,'协议号'),basis=text(d.basis,'签署依据');must(!p.flights.some(f=>f.purchase)||agreement===p.agreement,'已有引用采购，不能改换协议');must(p.flights.every(f=>!f.supplier||f.supplier===airline),'航次供应商与直签航司不一致');Object.assign(p,{airline,agreement,agreementBasis:basis});log(p,r,'关联直签协议 '+agreement+'；'+basis);}
function saveFlight(db,p,d,r,fid=''){
 planning(p,r);const old=p.flights.find(f=>f.id===fid);must(!old?.purchase,'引用的采购资料不能在项目覆盖');
 const qty=integer(d.qty,'采购座位'),fixedCost=d.fixedCost===''||d.fixedCost==null?null:amount(d.fixedCost,'固定包机款');must(date(d.date)&&date(d.returnDate)&&d.returnDate>=d.date&&d.date>=p.from&&d.returnDate<=p.to,'航次日期须在项目范围内');
 const out=text(d.out,'去程航班'),back=text(d.back,'返程航班'),from=text(d.from,'出发机场').toUpperCase(),to=text(d.to,'到达机场').toUpperCase();must(/^[A-Z]{3}$/.test(from)&&/^[A-Z]{3}$/.test(to)&&from!==to,'机场须为不同的三字码');must(!p.flights.some(f=>f.id!==fid&&f.date===d.date&&f.out===out&&f.cabin===d.cabin),'同日同航班同舱位重复');
 const policy={};
 if(p.kind==='切位'){
  policy.returnPolicy=d.returnPolicy==='限期可退'?'限期可退':'不可退位';
  if(policy.returnPolicy==='限期可退'){
   must(date(d.returnBy)&&d.returnBy<=d.date,'退位期限不能晚于出发');policy.returnBy=d.returnBy;
   policy.returnLimit=integer(d.returnLimit,'可退席数');must(policy.returnLimit<=qty,'可退席数不能多于合同席位');
  }else{policy.returnBy='';policy.returnLimit=0;}
 }
 const row={...policy,id:old?.id||id('CHFLT'),date:d.date,returnDate:d.returnDate,out,back,from,to,cabin:text(d.cabin,'舱位'),qty,fixedCost,basis:String(d.basis||'').trim(),supplier:p.airline,purchase:'',state:'待生效',actual:null,proof:'',proofType:'',completedAt:''};if(d.rosterDeadline)row.orderTerms=rosterTerms(d,d.date);
 if(num(d.retailPrice))row.retailPrice=amount(d.retailPrice,'散卖参考单价');
 if(old)Object.assign(old,row);else p.flights.push(row);log(p,r,'维护航次 '+out+' '+d.date+' '+qty+'席');return row;
}
function importFlight(db,p,record,r){planning(p,r);must(record.company===p.company&&record.currency===p.currency&&record.type==='包机位'&&record.status==='执行中','仅可引用本公司同币种已确认包机采购');must(record.supplier===p.airline&&record.agreement===p.agreement,'采购航司、协议与项目不一致');must(!record.allocations?.some(a=>a.qty>0)&&!record.returns?.length&&!record.changes?.length,'已有分配或变更的采购须先核对，不可重复导入原量');must(!db.projects.some(x=>x.flights.some(f=>f.purchase===record.id)),'该采购已被包机项目引用');must(!record.payments?.some(n=>p.payments.some(x=>x.name===n.name&&!x.purchase)),'项目已有同名付款计划，请先核对合同节点');
 const f=saveFlight(db,p,{date:record.date,returnDate:record.returnDate,out:record.out,back:record.back,from:record.from,to:record.to,cabin:record.cabin,qty:record.qty,fixedCost:record.charterPricing==='按航次总额'?Number(record.charterTotal):round(record.qty*record.price),basis:record.evidence},r);f.purchase=record.id;
 (record.payments||[]).forEach((n,i)=>p.payments.push({id:id('CHPAY'),name:n.name,date:n.date,amount:Number(n.amount),paid:Number(n.paid||0),ref:n.request||'',source:'',purchase:record.id,purchaseIndex:i}));
 return f;}
function addPayment(p,d,r){planning(p,r);const name=text(d.name,'付款节点'),value=amount(d.amount,'计划金额');must(value>0,'计划金额须大于零');must(date(d.date)&&d.date<=p.to,'付款日期无效');must(p.agreement,'先关联直签协议');must(!p.payments.some(x=>x.name===name),'付款节点名称重复');const fixed=p.flights.reduce((n,f)=>n+Number(f.fixedCost||0),0);must(round(p.payments.reduce((n,x)=>n+x.amount,0)+value)<=fixed,'付款计划超过固定包机款');const row={id:id('CHPAY'),name,date:d.date,amount:value,paid:0,ref:'',source:''};p.payments.push(row);log(p,r,'登记协议付款节点 '+name+' '+value);return row;}
function basis(p){return JSON.stringify({kind:p.kind,name:p.name,from:p.from,to:p.to,airline:p.airline,agreement:p.agreement,agreementBasis:p.agreementBasis,intentions:p.intentions,flights:p.flights,allocations:p.allocations,deals:p.deals,returns:p.returns,otherCosts:p.otherCosts,zeroCostBasis:p.zeroCostBasis,payments:p.payments});}
function startIssues(p,today){const es=[];if(!p.agreement||!p.airline||!p.agreementBasis)es.push('直签协议及签署依据未齐');if(!p.flights.length)es.push('至少登记一个航次');if(p.flights.some(f=>!num(f.fixedCost)||!refKey(f.basis)))es.push('请补齐各航次合同金额和航司确认依据');if(!p.payments.length)es.push('协议付款节点未登记');if(p.payments.reduce((sum,n)=>sum+n.amount,0)>p.flights.reduce((sum,f)=>sum+f.fixedCost,0))es.push('付款计划超过合同总额');if(p.flights.some(f=>f.date<today))es.push('存在已过出发日的航次，请重新核对');return es;}
function submitStart(p,reason,r,today){planning(p,r);must(date(today),'核对日期无效');const es=startIssues(p,today);must(!es.length,es.join('；'));p.approvalReason=text(reason,'启动依据及风险说明');p.review={kind:'start',at:0,nodes:['supervisor'],applicant:roles[r].id,basis:basis(p),date:today};log(p,r,'提交启动审批：'+reason);}
function sampleGroup(f){return 'MD-'+f.date.replaceAll('-','')+'-'+f.id.slice(-4).toUpperCase();}
function allocate(p,d,r,today){running(p,r);const f=flight(p,d.flight);must(f.state==='可分销','该航次不能分配');const qty=integer(d.qty,'分配数量');must(qty<=flightStats(p,f).public,'分配超过本航次公共余位');must(channels.includes(d.channel),'销售方式不正确');must(date(d.validUntil)&&d.validUntil<=f.date,'可售截止日无效或晚于出发');const customer=text(d.customer,'分销方'),scope=text(d.scope,'可售范围'),condition=text(d.condition,'收回条件');if(d.channel==='内部打包')text(d.group,'关联团期');const a={id:id('CHAL'),flight:f.id,channel:d.channel,customer,scope,condition,validUntil:d.validUntil,group:d.channel==='内部打包'?d.group:'',qty,price:amount(d.price,'供票单价')};if(a.group&&a.group===sampleGroup(f))a.sampleRoster=Math.min(a.qty,4);
 if(d.reference){
  const i=coverage(p,today).active.find(i=>i.id===d.reference);
  must(date(today)&&i&&i.flight===f.id&&i.customer===customer&&i.channel===a.channel,'该承诺已失效或与分配航次、分销方不符');
  const used=p.allocations.filter(x=>x.reference===i.id).reduce((n,x)=>n+x.qty,0);
  must(qty<=i.confirmed-used,'分配超过该承诺剩余席数，新增份额请直接分配');
  a.reference=i.id;
 }
 if(d.customerId)a.customerId=d.customerId;
 if(d.rosterDeadline)a.orderTerms=rosterTerms(d,f.date);p.allocations.push(a);log(p,r,'分配 '+customer+' '+qty+'席 · '+d.channel);return a;}
function release(p,aid,qty,reason,r){running(p,r);const a=allocation(p,aid),f=flight(p,a.flight);must(f.state==='可分销','已完成或取消航次不能收回');qty=integer(qty,'收回数量');must(qty<=a.qty-allocatedSold(p,a),'收回量超过未售份额；已售须从原订单办理退改');reason=text(reason,'收回依据');a.qty-=qty;log(p,r,'收回 '+a.customer+' 未售'+qty+'席：'+reason);}
function addSale(p,d,r,today){running(p,r);must(date(today),'核对日期无效');const a=allocation(p,d.allocation),f=flight(p,a.flight);must(f.state==='可分销'&&a.validUntil>=today&&f.date>=today,'本份额已到期或航次已完成');const qty=integer(d.qty,'成交数量');must(qty<=a.qty-allocatedSold(p,a),'成交数量超过本份额余量，其他渠道份额不能挪用');const ref=text(d.order,'成交单号'),value=amount(d.amount,'供票成交金额');must(!p.deals.some(x=>x.order===ref),'该成交已登记，请核对原单');const row={id:id('CHSALE'),allocation:a.id,order:ref,qty,amount:value,received:0,basis:text(d.basis,'成交确认依据'),date:today};p.deals.push(row);log(p,r,(d.external?'补录系统外成交 ':'确认成交 ')+ref+' '+qty+'席 / '+value+' '+p.currency);return row;}
// 系统票务订单在确认时已写入成交。项目补录只接收系统外的正式供票确认单。
function supplementSale(db,p,d,r,today,orders=[]){
 const a=allocation(p,d.allocation),ref=text(d.order,'系统外供票确认单号'),key=refKey(ref);
 must(!orders.some(o=>[o.id,o.orderNo,o.sourceOrder,...(o.sourceOrders||[])].some(x=>refKey(x)===key)),
  '此单号已有系统订单，请查看原单，不可补录');
 for(const project of db.projects.filter(x=>x.company===p.company)){
  for(const deal of project.deals){
   const sameOrder=refKey(deal.order)===key;
   must(!((sameOrder&&deal.ticketOrder)||deal.sourceOrders?.some(x=>refKey(x)===key)),'系统订单已登记，请查看原单');
   if(!sameOrder)continue;
   const party=project.allocations.find(x=>x.id===deal.allocation)?.customer;
   must(project.id!==p.id&&refKey(party)!==refKey(a.customer),'供票确认单已登记，请核对项目 '+project.id);
  }
 }
 const row=addSale(p,{...d,order:ref,external:true},r,today);
 row.external=true;
 return row;
}
function recordReturn(p,d,r,original){running(p,r);const deal=p.deals.find(x=>x.id===d.deal);must(deal,'原成交不存在');if(deal.ticketOrder)must(original?.id===deal.order&&original.state==='已取消'&&original.cancellation?.state==='已确认','请从原机票订单办理，已出票先核对原票');const a=allocation(p,deal.allocation);must(flight(p,a.flight).state==='可分销','已完成航次请走结算补充调整');const qty=integer(d.qty,'退回座位');must(qty<=saleQty(p,deal),'退回数量超过原单有效数量');const saleDelta=amount(d.saleDelta,'客户金额变化',true),costDelta=amount(d.costDelta,'航司金额变化',true);must(saleDelta<=0&&costDelta===0,'退回分销机位不减少已签固定包机款；客户金额填减项');must(deal.amount+p.returns.filter(x=>x.deal===deal.id).reduce((n,x)=>n+x.saleDelta,0)+saleDelta>=0,'客户调减超过原单金额');const ref=text(d.ref,'已生效退改单');must(!p.returns.some(x=>x.ref===ref),'该退改已纳入，不能重复');const row={id:id('CHRET'),deal:deal.id,qty,saleDelta,costDelta,ref,basis:text(d.basis,'退改生效依据')};p.returns.push(row);log(p,r,'纳入生效退改 '+ref+'；'+qty+'席回原分销份额');return row;}
function completeFlight(p,fid,d,r){access(p,r,['ticket']);must(p.state==='执行中'&&!p.review,'当前项目不能确认飞行完成');const f=flight(p,fid);must(f.state==='可分销','本航次已处理');must(date(d.date)&&d.date>=f.returnDate&&d.date<=new Date().toLocaleDateString('sv-SE'),'实际完成日期不能早于计划回程或晚于今天');const actual=integer(d.actual,'实际承运数量',true);must(actual<=flightStats(p,f).sold,'实际承运数量超过有效成交数量');must(['票号清单','包机乘机凭据'].includes(d.proofType),'请选择承运凭据类型');const proof=text(d.proof,'承运清单或凭据编号');Object.assign(f,{state:'已完成',actual,owner:d.owner||'航服',responsibility:d.responsibility||p.agreementBasis,proof,proofType:d.proofType,completedAt:d.date});log(p,r,'确认航次完成 '+f.out+'；实际承运 '+actual+'席；'+proof);if(p.flights.every(f=>['已完成','已取消'].includes(f.state)))p.state='待收尾';}
function cost(p,d,r,cid=''){access(p,r,['owner']);must(['执行中','待收尾'].includes(p.state)&&!p.review&&p.settlement.state!=='已确认','当前成本已锁定');const row={id:cid||id('CHCOST'),name:text(d.name,'费用项目'),amount:amount(d.amount,'其他成本'),confirmed:d.confirmed===true,basis:text(d.basis,'费用依据')};must(!/空位|空置|未用席|切位损失|退位损失|固定包机/.test(row.name),'固定包机款及其空置部分已计入航次成本，不重复新增');must(!p.otherCosts.some(c=>c.id!==cid&&c.basis===row.basis),'该费用依据已登记，请核对原费用');const old=p.otherCosts.find(c=>c.id===cid);if(old)Object.assign(old,row);else p.otherCosts.push(row);log(p,r,'登记其他成本 '+row.name+' '+row.amount+(row.confirmed?' 已确认':' 待确认'));}
function zeroCosts(p,evidence,r){access(p,r,['owner']);must(['执行中','待收尾'].includes(p.state)&&!p.review&&p.settlement.state!=='已确认','当前结算资料已锁定');must(!p.otherCosts.length,'已有其他费用，不能按零成本确认');p.zeroCostBasis=text(evidence,'无其他成本的核对依据');log(p,r,'核实其他成本为0：'+evidence);}
// 项目盈亏只取原成交、航次和已确认调整。客户订单的结算、回款不再带入第二份销售额。
function settlementSummary(p,funds,F){
 const t=totals(p,funds,F);
 const reviewing=['settlement','adjustment'].includes(p.review?.kind);
 const state=reviewing?(p.review.kind==='adjustment'?'调整审核中':'审核中'):
  p.state==='已取消'?'已取消':p.settlement.state==='已确认'?'已确认':
  p.state==='执行中'?'待承运':p.settlement.state==='退回补充'?'退回补充':'待结算';
 const editable=!p.review&&['执行中','待收尾'].includes(p.state)&&p.settlement.state!=='已确认';
 const included=p.state!=='筹备中'&&(p.state!=='已取消'||!!p.startApproval||p.adjustments.length>0||p.deals.length>0||p.payments.some(n=>n.paid));
 const gaps=editable?settlementIssues(p):[];
 const changes=p.adjustments.filter(a=>a.state==='已确认');
 const sum=(items,field)=>round(items.reduce((n,x)=>n+x[field],0));
 const sales=p.deals.map(d=>{
  const a=allocation(p,d.allocation),f=flight(p,a.flight),returns=p.returns.filter(x=>x.deal===d.id);
  const delta=sum(returns,'saleDelta'),net=round(d.amount+delta),received=receivedAmount(d,funds,F);
  return {d,a,f,returns,delta,net,received,qty:saleQty(p,d),balance:round(net-received)};
 });
 return {t,state,reviewing,editable,included,gaps,sales,changes,saleAdj:sum(changes,'saleDelta'),costAdj:sum(changes,'costDelta'),
  actual:t.empty===null?null:t.qty-t.empty,rate:t.profit===null||!t.sale?null:t.profit*100/t.sale,
  ready:editable&&p.state==='待收尾'&&!gaps.length,canAdjust:!p.review&&(p.settlement.state==='已确认'||p.state==='已取消'),
  recorded:!!(reviewing||p.settlement.period||p.settlement.versions.length||p.adjustments.length)};
}
function settlementIssues(p){const es=[];if(!p.flights.length||p.flights.some(f=>!['已完成','已取消'].includes(f.state)))es.push('航次完成依据未齐');if(totals(p).cost===null)es.push('其他成本未核定；无其他费用也须确认依据');if(p.deals.some(d=>!d.basis))es.push('成交依据未齐');if(!p.agreementBasis)es.push('协议依据未齐');return es;}
function submitSettlement(p,d,r){access(p,r,['owner']);must(p.state==='待收尾'&&!p.review&&p.settlement.state!=='已确认','当前项目不能提交结算');const es=settlementIssues(p);must(!es.length,es.join('；'));must(/^\d{4}-(0[1-9]|1[0-2])$/.test(d.period),'结算期间无效');p.settlement.period=d.period;p.settlement.note=text(d.note,'结算依据');p.settlement.state='审核中';p.review={kind:'settlement',at:0,nodes:['supervisor','finance'],applicant:roles[r].id,basis:basis(p)};log(p,r,'一次提交项目结算，主管后财务核对');}
function review(p,decision,opinion,r,funds,F){access(p,r,['supervisor','finance']);const v=p.review;must(v&&(r==='superadmin'||v.nodes[v.at]===r),'当前岗位不是本审批节点');must(r==='superadmin'||v.applicant!==roles[r].id,'申请人不能审批本人申请');must(['通过','退回'].includes(decision),'审批结果无效');opinion=text(opinion,'审批意见');must(v.basis===basis(p),'提交后资料发生变化，请撤回重新核对');if(decision==='退回'){if(v.kind==='settlement')p.settlement.state='退回补充';if(v.kind==='adjustment')p.adjustments.find(a=>a.id===v.adjustment).state='已退回';p.review=null;log(p,r,'退回 '+({start:'项目启动',settlement:'项目结算',adjustment:'补充调整'}[v.kind])+'：'+opinion);return;}
 if(v.kind==='start'){const es=startIssues(p,v.date);must(!es.length,es.join('；'));p.state='执行中';p.flights.forEach(f=>{f.state='可分销';f.stockId=f.purchase||'CHSTOCK-'+f.id;});p.startApproval=opinion;}
 if(v.kind==='settlement'){must(!settlementIssues(p).length,'结算资料不完整');if(v.at===v.nodes.length-1){p.settlement.state='已确认';p.settlement.versions.push({version:p.settlement.versions.length+1,totals:copy(totals(p,funds,F)),period:p.settlement.period,basis:p.settlement.note,who:roles[r].name,at:new Date().toLocaleString('zh-CN')});}}
 if(v.kind==='adjustment'){const a=p.adjustments.find(a=>a.id===v.adjustment);must(JSON.stringify(a)===v.adjustmentBasis,'调整申请内容已变化，请撤回重提');must(a.state==='审批中','调整状态已变化');must(a.saleDelta+totals(p).sale>=0&&(totals(p).cost===null||a.costDelta+totals(p).cost>=0),'调整后收入或成本不能为负');a.state='已确认';}
 v.at++;log(p,r,'通过 '+({start:'项目启动',settlement:'项目结算',adjustment:'补充调整'}[v.kind])+'：'+opinion);if(v.at>=v.nodes.length)p.review=null;
}
function withdraw(p,r){access(p,r,['owner']);must(p.review&&(r==='superadmin'||p.review.applicant===roles[r].id),'仅申请人可撤回本人在途申请');if(p.review.kind==='settlement')p.settlement.state='未提交';if(p.review.kind==='adjustment')p.adjustments.find(a=>a.id===p.review.adjustment).state='已撤回';p.review=null;log(p,r,'撤回申请，原业务金额保留');}
function finish(p,evidence,r){access(p,r,['owner']);must(p.state==='待收尾'&&!p.review&&p.settlement.state==='已确认','财务确认结算后才可结束项目');p.finishBasis=text(evidence,'项目结束依据');p.state='已结束';log(p,r,'结束项目：'+evidence+'；未结款票继续保留');}
function cancel(p,d,r){access(p,r,['owner']);must(['筹备中','执行中'].includes(p.state)&&!p.review,'当前项目不能取消');must(!p.deals.some(x=>saleQty(p,x)>0),'仍有有效成交，先从原订单办理退改');const reason=text(d.reason,'取消原因');if(p.state==='执行中')text(d.basis,'航司取消确认及费用依据');must(!p.flights.some(f=>f.state==='已完成'),'已承运航次不能取消，请分别处理剩余航次');p.state='已取消';p.cancelBasis=d.basis||reason;p.flights.forEach(f=>{if(f.state!=='已取消')Object.assign(f,{state:'已取消',cancelReason:reason,cancelBasis:p.cancelBasis});});log(p,r,'取消项目：'+reason+'；采购金额及原款不自动冲减');}
function adjustment(p,d,r){access(p,r,['owner']);must(['已结束','待收尾','已取消'].includes(p.state)&&!p.review&&(p.settlement.state==='已确认'||p.state==='已取消'),'请从已确认结算或取消项目办理补充调整');const a={id:id('CHADJ'),saleDelta:amount(d.saleDelta,'销售增减',true),costDelta:amount(d.costDelta,'采购增减',true),ref:text(d.ref,'调整单号'),basis:text(d.basis,'生效依据'),state:'审批中'};must(a.saleDelta!==0||a.costDelta!==0,'调整金额不能同时为0');must(!p.adjustments.some(x=>x.ref===a.ref&&!['已退回','已撤回'].includes(x.state)),'该调整单已纳入');must(totals(p).sale+a.saleDelta>=0&&(totals(p).cost===null||totals(p).cost+a.costDelta>=0),'调减超过当前金额');p.adjustments.push(a);p.review={kind:'adjustment',nodes:['finance'],at:0,applicant:roles[r].id,basis:basis(p),adjustment:a.id,adjustmentBasis:JSON.stringify(a)};log(p,r,'提交补充调整 '+a.ref+'；原结算保留');return a;}
// 只有明确引用的采购行共享依据。同航司、同协议的其他项目仍各自核算。
function purchaseKey(p,n){
 const purchase=n.purchase||(p.flights.length===1&&!p.payments.some(x=>x.purchase)?p.flights[0].purchase:'');
 return purchase?'INVENTORY:'+purchase+':'+(n.purchaseIndex??p.payments.indexOf(n)):'';
}
function paymentSource(p,nodeId,r){access(p,r,['finance']);must(['执行中','待收尾','已结束'].includes(p.state),'项目未生效或已取消');const n=p.payments.find(x=>x.id===nodeId);must(n&&n.amount>0&&p.agreementBasis,'协议付款依据未齐');return {id:purchaseKey(p,n)||'CHAR-'+p.id+'-'+n.id,contractNode:n.id,receipt:n.ref||'',company:p.company,currency:p.currency,type:'包机协议',supplier:p.airline,terms:'协议节点',agreement:p.agreement,node:n.name,total:n.amount,paid:n.paid,account:'待审核账户',approved:false,date:n.date,invoice:'协议成本凭证待核',invoiceRequired:false,checked:true,platform:'',orderId:'',group:p.id,history:[],charter:p.id};}
function paymentInfo(p,n,db,F){
 const id=purchaseKey(p,n)||'CHAR-'+p.id+'-'+n.id;
 const sources=db.sources.filter(x=>x.id===id||x.id===n.source||x.id==='CHAR-'+p.id+'-'+n.id||
   x.charter===p.id&&(x.contractNode===n.id||!x.contractNode&&x.id.startsWith('CHAR-')&&x.node===n.name&&x.agreement===p.agreement&&x.date===n.date));
 const old=sources[0];
 const conflict=sources.length>1||!!old&&(
  !!old.charter&&old.charter!==p.id||old.company!==p.company||old.currency!==p.currency||
  old.supplier!==p.airline||old.total!==n.amount||old.agreement!==p.agreement||old.node!==n.name||old.date!==n.date);

 const source={...old,id:old?.id||id,total:n.amount,paid:Math.max(old?.paid||0,n.paid||0)};
 const balance=F?.sourceBalance(db,source);
 const requests=(db.requests||[]).filter(x=>x.source===source.id);
 return {...balance,old,conflict,source,slips:F?.paymentSlips(db,source).map(e=>e.ref).join('、')||'',requests:requests.map(x=>x.id+' · '+x.state).join('、')};
}
function connectPayment(p,nodeId,db,r){
 const src=paymentSource(p,nodeId,r),n=p.payments.find(x=>x.id===nodeId),info=paymentInfo(p,n,db);
 must(!info.conflict,'已有付款依据与当前节点不同，请在原单核对');
 if(info.old){
  Object.assign(info.old,{paid:info.source.paid,charter:p.id,contractNode:n.id,receipt:n.ref||info.old.receipt});
  return info.old;
 }
 db.sources.push(src);if(!p.review)n.source=src.id;log(p,r,'提交协议付款依据 '+src.agreement+' / '+src.node+'；账户待财务审核');return src;
}
function seed(){
 const db={version:1,projects:[]};
 const p=create(db,{name:'马累冬季包机',route:'北京—马累',owner:'周伟',currency:'CNY',from:'2026-12-12',to:'2026-12-17',safety:130},'owner');p.id='CH20261212001';saveAgreement(p,{airline:'海南航空',agreement:'HU-CH-2026-01',basis:'演示直签协议 HU-CH-01'},'owner');
 const f=saveFlight(db,p,{date:p.from,returnDate:p.to,out:'HU7995',back:'HU7996',from:'PEK',to:'MLE',cabin:'经济舱G',qty:160,fixedCost:640000,basis:'海航包机确认书 CH-1212'},'owner');f.id='CH1212';f.purchase='AIR-204';f.retailPrice=4800;
 p.intentions=[{id:'INT-A',customer:'海岛产品部',channel:'内部打包',qty:90,confirmed:85,price:5000,validUntil:'2026-12-01',basis:'演示意向确认 INT-A'},{id:'INT-B',customer:'环游同行旅行社',channel:'纯票分销',qty:60,confirmed:50,price:5500,validUntil:'2026-12-01',basis:'演示意向确认 INT-B'}];
 [['一押','2026-10-12',128000],['二押','2026-11-15',128000],['尾款','2026-12-01',384000]].forEach(([name,date,amount])=>addPayment(p,{name,date,amount},'owner'));p.payments.forEach((n,i)=>n.id='CHPAY1212-'+i);p.payments[0].paid=128000;p.payments[0].ref='演示银行回单 PAY-CH-01';p.state='执行中';f.state='可分销';p.startApproval='演示风险批准 AP-CH-01';
 for(const [channel,customer,qty,sold,value,received,group] of [['内部打包','海岛产品部',80,80,400000,380000,'MD20261212001'],['纯票分销','环游同行旅行社',50,40,220000,200000,''],['余位散卖','航服散客销售',15,11,50000,50000,'']]){const a=allocate(p,{flight:f.id,channel,customer,qty,price:round(value/sold),group,validUntil:'2026-12-10',scope:'本航次往返经济舱',condition:'出发前仅收回未售数量'},'owner');const d=addSale(p,{allocation:a.id,order:'HFCH-DEMO-'+(p.deals.length+1),qty:sold,amount:value,basis:'演示已确认供票单'},'owner','2026-10-17');d.received=received;}
 zeroCosts(p,'费用核对单 ZERO-CH-01','owner');p.invoiceAmount=320000;p.invoiceBasis='演示收票核对 INV-CH-01';
 const ended=copy(p);ended.id='CH20260912001';ended.name='马累秋季包机';ended.from='2026-09-12';ended.to='2026-09-17';ended.state='已结束';ended.flights[0]={...ended.flights[0],date:ended.from,returnDate:ended.to,purchase:'',state:'已完成',actual:131,proof:'演示承运清单 HU-0917',proofType:'包机乘机凭据',completedAt:ended.to};ended.settlement={state:'已确认',period:'2026-09',note:'演示项目结算',versions:[{version:1,totals:copy(totals(ended)),period:'2026-09',basis:'项目结算单 CHJS-0917',who:roles.finance.name,at:'2026-09-20 16:00'}]};ended.intentions.forEach(i=>i.validUntil='2026-09-01');ended.allocations.forEach(a=>{a.validUntil='2026-09-10';if(a.group)a.group='MD20260912001';});ended.payments.forEach((n,i)=>n.date=['2026-07-12','2026-08-15','2026-09-01'][i]);ended.history=[{time:'2026-09-21 16:00',who:roles.owner.name,text:'演示项目已结束，未收40000、未付512000及待票320000保留'}];db.projects.push(ended);
 const due=copy(p);due.id='CH20261001001';due.name='马累国庆包机';due.from='2026-10-01';due.to='2026-10-06';due.flights[0]={...due.flights[0],date:due.from,returnDate:due.to,purchase:''};due.intentions.forEach(i=>i.validUntil='2026-09-20');due.allocations.forEach(a=>{a.validUntil='2026-09-29';if(a.group)a.group='MD20261001001';});due.payments.forEach((n,i)=>n.date=['2026-08-01','2026-09-01','2026-09-20'][i]);due.history=[{time:'2026-10-06 16:00',who:roles.owner.name,text:'独立演示项目；131席成交，等待承运完成依据'}];db.projects.push(due);
 const prep=create(db,{name:'马累春节加班包机',route:'北京—马累',owner:'周伟',currency:'CNY',from:'2027-02-01',to:'2027-02-13',safety:140},'owner');prep.id='CH20270201001';saveAgreement(prep,{airline:'海南航空',agreement:'HU-CH-2027-02',basis:'演示春节直签协议'},'owner');for(const [date,returnDate]of[['2027-02-01','2027-02-06'],['2027-02-08','2027-02-13']])saveFlight(db,prep,{date,returnDate,out:'HU7995',back:'HU7996',from:'PEK',to:'MLE',cabin:'经济舱G',qty:80,fixedCost:320000,basis:'演示航司80座确认'},'owner');addPayment(prep,{name:'首款',date:'2026-12-01',amount:128000},'owner');addPayment(prep,{name:'尾款',date:'2027-01-20',amount:512000},'owner');prep.intentions.push({id:'INT-C',customer:'海岛产品部',channel:'内部打包',qty:100,confirmed:80,price:5000,validUntil:'2026-12-01',basis:'意向确认样例 INT-C'});
 for(const [index,customer,channel,confirmed,price,responsibility] of [
  [0,'海岛产品部','内部打包',70,5000,'未用席位按内部确认单分担'],
  [1,'环游同行旅行社','纯票分销',60,5500,'到期未退部分由分销方承担']
 ])saveCommitment(prep,{flight:prep.flights[index].id,customer,channel,confirmed,price,validUntil:'2027-01-20',
  basis:'春节包机承诺函（演示）0'+(index+1),responsibility},'owner');
 db.projects.push(orderEntrySample());return db;
}
// 独立的12月19日演示航期，供建单体验引用；不覆盖原12月12日成交及份额。
function orderEntrySample(){
 const p={...copy(seedBaseForOrder()),id:'CH20261219001',name:'马累12月19日包机（演示）',from:'2026-12-19',to:'2026-12-24',agreement:'HU-CH-DEMO-1219',agreementBasis:'演示直签协议 HU-CH-DEMO-1219'};
 p.flights=[{id:'CH1219',retailPrice:4800,date:p.from,returnDate:p.to,out:'HU7995',back:'HU7996',from:'PEK',to:'MLE',cabin:'经济舱G',qty:160,fixedCost:640000,basis:'演示航司确认 CH-1219',supplier:p.airline,purchase:'',state:'可分销',actual:null,proof:'',proofType:'',completedAt:'',orderTerms:{rosterDeadline:'2026-12-12',partialRoster:true,changeDeadline:'2026-12-12',changeRule:'截止日前可补名单；更名及退位费用须另行确认',basis:'演示分销约定 CH-1219；不代表正式合同'}}];
 p.allocations=[{id:'CHA1219-I',flight:'CH1219',channel:'内部打包',customer:'海岛产品部',group:'MD20261219001',qty:80,price:5000,validUntil:'2026-12-10',scope:'本航次往返经济舱',condition:'仅可收回未售份额'},{id:'CHA1219-E',flight:'CH1219',channel:'纯票分销',customer:'环游同行旅行社',group:'',qty:50,price:5500,validUntil:'2026-12-10',scope:'本航次往返经济舱',condition:'已成交退位须按原单办理'}];
 p.deals=[{id:'CHD1219-I',allocation:'CHA1219-I',order:'HFCH-DEMO-1219-I',qty:40,amount:200000,received:0,basis:'演示已确认供票单',date:'2026-10-18'},{id:'CHD1219-E',allocation:'CHA1219-E',order:'HFCH-DEMO-1219-E',qty:30,amount:165000,received:0,basis:'演示已确认供票单',date:'2026-10-18'}];
 p.payments=[{id:'CHPAY1219',name:'协议款',date:'2026-12-10',amount:640000,paid:0,ref:'',source:''}];p.history=[{time:'2026-10-18',who:'演示数据',text:'独立演示航期：内部剩40席、同行剩20席、公共30席'}];return p;
}
function seedBaseForOrder(){return {company,name:'',route:'北京—马累',owner:'周伟',currency:'CNY',state:'执行中',airline:'海南航空',startApproval:'演示启动批准 CH-1219',approvalReason:'演示内部与同行确认130席，按项目批准启动',safety:130,intentions:[],flights:[],allocations:[],deals:[],returns:[],otherCosts:[],zeroCostBasis:'演示其他费用为0',payments:[],invoiceAmount:0,invoiceBasis:'',history:[],review:null,settlement:{state:'未提交',versions:[]},adjustments:[]};}
// 样例的项目号和航期一起生成，同一项目绝不延长原截止或复制历史成交。
function entryProject(year,index){
 const period=new Date(Date.UTC(year,index,1)).toISOString().slice(0,7);
 const opened=new Date(Date.UTC(year,index-1,11)).toISOString().slice(0,10);
 const stamp=period.replace('-','')+'19',code='DEMO-'+stamp;
 const p=orderEntrySample(),f=p.flights[0],deadline=period+'-10';
 Object.assign(p,{id:'CH-'+code,name:'马累 '+period.replace('-','年')+'月包机（演示）',from:period+'-19',to:period+'-24',
  agreement:'HU-'+code,agreementBasis:'演示直签协议 HU-'+code,startApproval:'演示启动批准 '+code,
  entrySample:true,deals:[],history:[{time:opened,who:'演示数据',text:'包机供票示例，尚无成交'}]});
 Object.assign(f,{id:'CH-'+stamp,stockId:'CHSTOCK-'+stamp,date:p.from,returnDate:p.to,basis:'演示航司确认 '+code});
 Object.assign(f.orderTerms,{rosterDeadline:period+'-12',changeDeadline:period+'-12',basis:'演示分销约定 '+code});
 p.allocations.forEach((a,i)=>Object.assign(a,{id:code+'-'+i,flight:f.id,group:i===0?'MD-'+stamp:'',validUntil:deadline}));
 Object.assign(p.payments[0],{id:'CHPAY-'+stamp,date:deadline});
 return p;
}
function load(){
 let db;
 try{db=JSON.parse(sessionStorage.getItem(key));}catch(_){}
 if(db?.version!==1||!Array.isArray(db.projects))db=seed();
 if(!db.projects.some(p=>p.id==='CH20261219001'))db.projects.push(orderEntrySample());
 return db;
}
// 新航期仅供建单和项目核对。打开订单不会给财务、报表或原项目增加一笔交易。
function entryProjects(){
 const now=new Date(),year=now.getFullYear(),month=now.getMonth(),day=now.getDate();
 if(now.toLocaleDateString('sv-SE')<='2026-12-10')return [];
 const rows=[entryProject(year,day>10?month+1:month)];
 // 11 至 19 日，原分配到期，原航次仍可单独选用公共余位。2026 年 12 月已在历史项目中。
 if(year>=2027&&day>10&&day<=19)rows.push(entryProject(year,month));
 return rows;
}
// 已承运的结算示例只在项目和包机结算中展示，未办理前不进入其他业务清单。
function settlementExample(){
 const p={...seedBaseForOrder(),id:'CHJS-DEMO-1120',kind:'包机',name:'马累十一月包机（演示）',state:'待收尾',
  from:'2026-11-20',to:'2026-11-25',agreement:'HU-CH-1120',agreementBasis:'海航直签协议 HU-CH-1120',startApproval:'项目启动批准 CH-1120',
  zeroCostBasis:'合同费用核对表 CH-1120',invoiceAmount:320000,invoiceBasis:'成本发票登记 CH-1120'};
 p.flights=[{id:'F1120',date:p.from,returnDate:p.to,out:'HU7995',back:'HU7996',from:'PEK',to:'MLE',cabin:'经济舱G',qty:160,fixedCost:640000,
  basis:'海航确认书 HU-1120',supplier:p.airline,purchase:'',state:'已完成',actual:129,proof:'旅客承运清单 HU-1125',proofType:'包机乘机凭据',
  completedAt:p.to,owner:'航服',responsibility:p.agreementBasis}];
 for(const [channel,customer,qty,value,received,group] of [
  ['内部打包','海岛产品部',80,400000,380000,'MD20261120001'],['纯票分销','环游同行旅行社',40,220000,200000,''],['余位散卖','散客销售',11,50000,50000,'']
 ]){
  const id='CH1120-'+(p.deals.length+1);
  p.allocations.push({id,flight:'F1120',channel,customer,group,qty,price:round(value/qty),validUntil:'2026-11-18',scope:'往返经济舱',condition:'按本航次确认件'});
  p.deals.push({id:'D-'+id,allocation:id,order:'HF-'+id,qty,amount:value,received,basis:'供票确认单 '+id,date:'2026-11-02'});
 }
 p.payments=[{id:'P1120-1',name:'一押',date:'2026-09-20',amount:128000,paid:128000,ref:'付款回单 HU1120-1'},
  {id:'P1120-2',name:'二押',date:'2026-10-16',amount:128000,paid:128000,ref:'付款回单 HU1120-2'},
  {id:'P1120-3',name:'尾款',date:'2026-11-12',amount:384000,paid:0,ref:''}];
 p.history=[{time:'2026-11-25 16:00',who:roles.ticket.name,text:'承运清单已确认，实际承运 129 席'}];
 return p;
}
function loadSettlement(withEntry=false){
 const db=withEntry?loadForEntry():load(),sample=settlementExample();
 if(!db.projects.some(p=>p.id===sample.id))db.projects.push(sample);
 return db;
}
function loadForEntry(){
 const db=load();
 for(const p of entryProjects()){
  if(!db.projects.some(row=>row.id===p.id))db.projects.push(p);
 }
 return db;
}
function save(db){
 try{
  // 办理其他项目时不把未改动的建单样例写入资金与报表共用的项目库。
  const sample=settlementExample();
  const projects=db.projects.filter(p=>{
   if(p.id===sample.id)return JSON.stringify(p)!==JSON.stringify(sample);
   if(!p.entrySample)return true;
   const [year,month]=p.from.split('-').map(Number);
   return JSON.stringify(p)!==JSON.stringify(entryProject(year,month-1));
  });
  sessionStorage.setItem(key,JSON.stringify({...db,projects}));
  return true;
 }catch(_){return false;}
}
return {settlementSummary,loadSettlement,sampleGroup,receivedAmount,returnable,returnSeats,breakdown,cancelFlight,key,company,roles,channels,copy,round,num,date,amount,integer,access,visible,flight,allocation,saleQty,allocatedSold,flightStats,totals,coverage,saveCommitment,withdrawCommitment,supplementSale,create,saveProject,saveAgreement,saveFlight,importFlight,addPayment,startIssues,submitStart,allocate,release,addSale,recordReturn,completeFlight,cost,zeroCosts,settlementIssues,submitSettlement,review,withdraw,finish,cancel,adjustment,paymentInfo,paymentSource,connectPayment,orderEntrySample,entryProjects,loadForEntry,load,save,seed};
});
