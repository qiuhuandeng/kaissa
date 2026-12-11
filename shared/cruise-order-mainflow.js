/* 原订单确认与认款交接；只处理明确的邮轮订单，不生成真实资金或会计记录。 */
(function(root){
'use strict';
const KEY='caesarOrderFinanceEvents',clone=x=>JSON.parse(JSON.stringify(x)),num=x=>Number(String(x??0).replace(/[^\d.-]/g,''))||0,round=x=>Math.round(x*100)/100;
const money=n=>'¥'+Number(n||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const read=()=>{try{return JSON.parse(root.localStorage.getItem(KEY)||'{}');}catch{return {};}};
const get=no=>clone(read().orders?.[no]||null),stamp=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'});
function write(o){const s=read();s.orders=s.orders||{};s.orders[o.orderNo]=clone(o);root.localStorage.setItem(KEY,JSON.stringify(s));return o;}
const isCruise=o=>o&&(o.orderType==='邮轮'||o.cruiseBookingDetails);
function flow(o){return o.cruiseOrderFlow||{baseReceived:num(o.received),supply:'待确认',reference:'',confirmationMode:'待确认',signingMode:'待确认',receipts:[],history:[]};}
function log(o,text){o.cruiseOrderFlow.history.push({at:stamp(),text});}
function ensure(config,company){let o=get(config.orderNo);if(o&&!isCruise(o))return null;if(!o)o={orderNo:config.orderNo,orderType:'邮轮',productName:config.productName,customer:config.contact.split(' ')[0],contactPhone:config.contact.split(' ')[1]||'',orderStatus:config.orderStatus[0],amount:config.amount[0],received:config.amount[1],pending:config.amount[2],sourceNo:config.snapshot.find(x=>x[0]==='航次编号')?.[1]||'',cruiseBookingDetails:null};if(!o.cruiseOrderFlow)o.cruiseOrderFlow=flow(o);o.cruiseOrderFlow.company=o.cruiseOrderFlow.company||company;const supply=o.cruiseBookingDetails?.supply;const voy=root.CaesarCruiseInventory?.read().voyages.find(v=>v.id===supply?.voyage);const schedule=root.CaesarCruiseScheduleAddons?.schedule(o.sourceNo,supply?.voyage,supply?.product);const dates=o.cruiseBookingDetails?.tripDates;if(dates)o.cruiseOrderFlow.dates=dates;else if(schedule)o.cruiseOrderFlow.dates={start:schedule.departure,end:schedule.returnDate};else if(voy)o.cruiseOrderFlow.dates={start:voy.date,end:voy.back};o.cruiseOrderFlow.people=o.cruiseOrderFlow.people||(o.cruiseBookingDetails?[]:config.travelers.rows.map((r,i)=>({id:o.orderNo+'-T'+(i+1),name:r[0],identity:r[1]||'',phone:o.contactPhone||'',ready:false,adult:true})));return write(o);}
function financial(o,at=stamp().slice(0,10)){const f=flow(o),amount=num(o.customerPayable??o.amount)-(!o.customerPayable?num(o.discountCarry):0),received=round(f.baseReceived+f.receipts.filter(r=>r.status==='已确认').reduce((n,r)=>n+r.amount,0)),pending=round(f.receipts.filter(r=>r.status==='待复核').reduce((n,r)=>n+r.amount,0)),d=o.cruiseBookingDetails;
 const nodes=d&&d.deposit!=null&&d.deposit!==''?[{name:num(d.deposit)===amount?'全款':'订金',amount:Math.min(amount,num(d.deposit)),due:d.depositDate||''},...(amount>num(d.deposit)?[{name:'尾款',amount:round(amount-num(d.deposit)),due:d.balanceDate||''}]:[])]:[];
 return {amount,received,pending,unreceived:round(Math.max(0,amount-received)),nodes:nodes.map((n,i)=>{const prior=nodes.slice(0,i).reduce((a,b)=>a+b.amount,0),paid=Math.max(0,Math.min(n.amount,received-prior)),left=round(n.amount-paid);return {...n,paid,left,status:left===0?'已收齐':n.due&&n.due<at?'已逾期':paid?'部分收款':'待收款'};})};}
function positions(o){const s=root.CaesarCruiseInventory?.read();if(!s||!o.cruiseBookingDetails?.supply?.voyage)return null;return {s,rows:s.positions.filter(p=>p.order===o.orderNo)};}
function supplyPlan(o, ps) {
 const plan={errors:[],additional:[]};
 if(!ps)return plan;
 const M=root.CaesarCruiseInventory, source=o.cruiseBookingDetails.supply;
 const requested=new Map();
 for(const row of o.cruiseBookingDetails.rooms||[]){
  const code=row.spec.split(/\s+/).at(-1);
  requested.set(code,(requested.get(code)||0)+(row.rooms||[]).length);
 }
 for(const [code,quantity] of requested){
  const stockId=source.voyage+'|'+code, rows=ps.rows.filter(p=>p.stock===stockId);
  const current=rows.filter(p=>['临时锁定','订单占用','已售','已分房'].includes(p.status))
   .reduce((n,p)=>n+p.quantity,0);
  const additional=Math.max(0,quantity-current);
  if(!additional)continue;
  const request=rows.find(p=>p.status==='待协调'), stock=ps.s.stocks?.find(st=>st.id===stockId);
  if(request&&stock&&!stock.inactive&&M.count(ps.s,stock).available>=additional)plan.additional.push({request,quantity:additional});
  else plan.errors.push(code+'当前有效占用不足；请回原航次库存核对');
 }
 return plan;
}
function supplyIssues(o){return supplyPlan(o,positions(o)).errors;}
function conditions(no,data){const o=get(no);if(!isCruise(o))throw Error('未找到邮轮订单');if(!['待确认','预留','占位'].includes(o.orderStatus))throw Error('本单已确认或关闭，变更走原售后');Object.assign(o.cruiseOrderFlow,{supply:data.supply,reference:data.reference,confirmationMode:data.confirmationMode,signingMode:data.signingMode});log(o,'保存本单供给与付款确认条件');return write(o);}
function confirm(no){const o=get(no),f=flow(o),v=financial(o),errors=[],ps=positions(o),supply=supplyPlan(o,ps);if(!['待确认','预留','占位'].includes(o.orderStatus))errors.push('当前订单不能重复确认');if(f.supply!=='已确认')errors.push('本单舱型与间数尚未确认');if(!f.reference)errors.push('供给确认依据待核对');errors.push(...supply.errors);const required=f.confirmationMode==='无需先付款'?0:f.confirmationMode==='按本单订金'?v.nodes[0]?.amount:null;if(required==null)errors.push('本单确认付款条件待确定');else if(v.received<required)errors.push('已认款尚未达到本单约定；待复核不计入已收');if(errors.length)throw Error(errors.join('；'));
 if(ps){
  for(const row of ps.rows.filter(p=>p.status==='临时锁定')){
   row.status='订单占用';
   row.history.push({at:stamp(),text:'原订单确认，临时保舱转为订单占用；不重复扣舱'});
  }
  for(const {request,quantity} of supply.additional){
   request.status='已协调';
   request.history.push({at:stamp(),text:'核对共享余量后确认舱位 '+quantity+' 间'});
   ps.s.positions.push({...clone(request),id:'SD-'+(++ps.s.serial),quantity,status:'订单占用',kind:'订单占用',reason:'补齐舱位缺口'});
  }
  root.CaesarCruiseInventory.write(ps.s);
  if(o.occupation)o.occupation.quantity=ps.s.positions.filter(p=>p.order===o.orderNo&&['订单占用','已售','已分房'].includes(p.status)).reduce((n,p)=>n+p.quantity,0);
 }
 if(o.cruisePendingCabins){o.cruisePendingCabins=0;o.resourceStatus='已确认';}
 o.orderStatus='已确认';o.confirmedAt=stamp();if(o.occupation){o.occupation.status='占用中';o.occupation.expiryRule='订单确认后持续占用';}log(o,'确认订单；合同签署和财务认款分别办理');return write(o);}
function claim(no,data){const o=get(no),v=financial(o);if(!isCruise(o)||/取消|作废|退款/.test(o.orderStatus))throw Error('本单已关闭，款项请走原售后核对');if(data.currency!==(o.receivableCurrency||'CNY'))throw Error('收款币种与本单不一致，请在原认款流程核汇率和分配');if(!Number.isFinite(data.amount)||data.amount<=0||data.amount>round(v.unreceived-v.pending))throw Error('本次金额超过未收且未申请的金额，原记录保留');const f=o.cruiseOrderFlow;if(f.receipts.some(r=>r.reference===data.reference&&r.status!=='已退回'))throw Error('本来源已有认款申请，请查看原记录');const r={id:'RK-CR-'+Date.now()+'-'+(f.receipts.length+1),...clone(data),status:'待复核',at:stamp()};f.receipts.push(r);log(o,'提交'+r.node+'认款 '+money(r.amount)+'，等待财务复核');write(o);return r;}
function claims(){return Object.values(read().orders||{}).filter(isCruise).flatMap(o=>flow(o).receipts.map(r=>({...r,orderNo:o.orderNo,customer:o.customer,product:o.productName,orderStatus:o.orderStatus,company:flow(o).company,...{total:financial(o).amount,received:financial(o).received}})));}
function review(id,status,reason){const row=claims().find(r=>r.id===id);if(!row) return;const o=get(row.orderNo),r=o.cruiseOrderFlow.receipts.find(r=>r.id===id);if(r.status!=='待复核')throw Error('本认款已处理，不重复计入');if(!['已确认','已退回'].includes(status))throw Error('认款结果无效');if(status==='已确认'&&r.amount>financial(o).unreceived)throw Error('订单金额已变化，请退回核对分配');if(status==='已确认'&&/取消|作废|退款/.test(o.orderStatus))throw Error('订单状态已变化，请退回核对售后款项');r.status=status;r.reason=reason;r.reviewedAt=stamp();const v=financial(o);o.received=money(v.received);o.pending=money(v.unreceived);o.paymentStatus=v.unreceived===0?'已收齐':v.received?'部分收款':'未收款';log(o,'财务'+status+' '+r.id+'；'+(reason||''));write(o);return o;}
function peopleFor(o){
 const s=root.CaesarCruiseRooms?.read(),groups=s?.groups.filter(g=>g.order===o.orderNo)||[];
 const base=groups.length?groups.flatMap(g=>g.members.map(id=>s.people.find(p=>p.id===id)).filter(Boolean)):(o.cruiseBookingDetails?.rooms||[]).flatMap(r=>(r.rooms||[]).flatMap(x=>x.people||[]));
 return base.length?base.map((p,i)=>({id:o.orderNo+'-T'+(i+1),name:p.name||'姓名待补',identity:p.passport||'',phone:p.phone||o.contactPhone||'',adult:p.kind!=='child',ready:!!(p.name&&p.passport&&p.birth&&p.expiry)})):flow(o).people||[];
}
function contractOrder(o,W){if(!isCruise(o)||!o.cruiseOrderFlow)return null;const f=flow(o),d=o.cruiseBookingDetails,v=financial(o),old=W.order(o.orderNo),voy=root.CaesarCruiseInventory?.read().voyages.find(v=>v.id===d?.supply?.voyage),people=peopleFor(o);
 return {...old,id:o.orderNo,business:'邮轮',profile:'cruise',customer:o.customer,product:o.productName,trip:o.sourceNo||'',start:f.dates?.start||voy?.date||o.sourceDate||'',end:f.dates?.end||voy?.back||'',amount:v.amount,status:o.orderStatus,companyName:f.company,owner:o.owner||'',rule:'本单签约规则待核对',basis:'原邮轮订单资料',company:/上海/.test(f.company)?'sh':/北京/.test(f.company)?'bj':'fj',people:clone(people),allocations:{},templateReady:false,template:'邮轮旅游合同',templateId:'T-CRUISE-2026',productContractMode:'specified',paymentReady:f.signingMode!=='待确认',payment:f.signingMode,paymentNodeSatisfied:!!v.nodes.length&&v.received>=v.nodes[0].amount,contractSourceConfirmed:false,cruiseOrderSource:{nodes:v.nodes,rooms:d?.rooms||[],feeMode:d?.feeMode||'',plan:d?.plan?.name||'',voyage:d?.supply?.voyage||'',reference:f.reference},canServe:true,allow:true};}
// 原详情依赖 head 中的类型脚本；这两个原单反查链接完整载入，避免局部导航遗漏依赖。
if(root.document&&!root.document.documentElement.dataset.cruiseOrderReturn){
 root.document.documentElement.dataset.cruiseOrderReturn='true';
 root.document.addEventListener('click',event=>{const a=event.target.closest('a[href]');if(!a||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||a.target==='_blank')return;const u=new URL(a.href,root.location.href);if(u.origin!==root.location.origin||!/(?:^|\/)(?:orders-detail|schedule-orders-detail)\.html$/.test(u.pathname)||!isCruise(get(u.searchParams.get('orderNo'))))return;event.preventDefault();event.stopImmediatePropagation();root.location.assign(u.href);},true);
}
const api={KEY,num,money,read,get,write,isCruise,flow,ensure,financial,conditions,confirm,claim,claims,review,supplyIssues,peopleFor,contractOrder};root.CruiseOrderMainflow=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
