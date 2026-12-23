/* 航实03：本标签页的退改、核单及审批演示；不发起银行、航司或NC请求。 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AirBusiness=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
// 历史结算按原审批和送达方式回放。订单办理页启用按需采购口径。
let byDemand=false;
function useDemandPolicy(){byDemand=true;}
const key='caesar-air-business-v1', company='北京凯撒航空服务有限公司';
const copy=x=>JSON.parse(JSON.stringify(x)), round=x=>Math.round(Number(x)*100)/100;
const roles={superadmin:{name:'超级管理员',id:'superadmin',kind:'superadmin',company,cost:true,write:true},ticket:{name:'孙丽 · 票务经办',id:'sun',kind:'ticket',company},supervisor:{name:'王强 · 票务主管',id:'wang',kind:'supervisor',company},finance:{name:'李梅 · 结算财务',id:'li',kind:'finance',company},other:{name:'其他公司 · 只读',id:'other',kind:'finance',company:'上海凯撒旅游'}};
const policies={ticketBatch:{name:'航服财务',nodes:['finance'],unpaid:true,estimated:false},project:{name:'执行项目 → 航服财务',nodes:['supervisor','finance'],unpaid:true,estimated:false},normal:{name:'主管 → 财务；允许未清款',nodes:['supervisor','finance'],unpaid:true,estimated:false},cleared:{name:'主管 → 财务；款项须结清',nodes:['supervisor','finance'],unpaid:false,estimated:false},estimate:{name:'主管 → 财务；允许有依据的暂估',nodes:['supervisor','finance'],unpaid:true,estimated:true}};
const identityFields={name:'姓名',english:'英文姓名',docType:'证件类型',docNo:'证件号码',birth:'出生日期',expiry:'证件有效期',gender:'性别',nationality:'国籍'};
const types=['退票','改签','升舱','联运差价','ADM','其他费用调整','资料更正','减员','加员','废票'];
const changeType=t=>({'联运补差':'联运差价','补收调整':'其他费用调整'})[t]||t;
const orderFee=c=>c.type==='ADM'||changeType(c.type)==='其他费用调整'&&c.scopeMode==='整单费用';
function changeAmounts(c){if(c.type==='ADM'){c.costDelta=Number(c.admAmount||0);c.saleDelta=c.handling==='向客户追收'?c.costDelta:0;c.bearer=c.handling==='向客户追收'?'客户':'航服';c.scope=[];c.scopeMode='整单费用';}return c;}

function must(ok,msg){if(!ok)throw Error(msg);}
function actor(r){must(!!roles[r],'请选择办理岗位');return roles[r];}
function access(o,r,kind){const a=actor(r);if(r==='superadmin')return a;must(o.company===a.company,'不在当前公司范围内');if(kind)must(a.kind===kind,'当前岗位无权执行此操作');return a;}
function log(o,r,text){o.history=o.history||[];o.history.unshift({time:new Date().toLocaleString('zh-CN'),who:actor(r).name,text});}
let lastIdTime=0;
function id(prefix){lastIdTime=Math.max(Date.now(),lastIdTime+1);return prefix+lastIdTime+'00';}
function validDate(v){return /^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;}
function number(v){return v!==''&&v!==null&&v!==undefined&&Number.isFinite(Number(v));}
function money(v,label){must(number(v),label+'未填写或格式错误');return round(v);}
function order(db,id){const o=db.orders.find(o=>o.id===id);must(o,'未找到来源机票订单');return o;}
function ensureOrder(db,o){must(o&&o.company===company,'请选择航服公司机票订单');let found=db.orders.find(x=>x.id===o.id);if(!found){found=copy(o);found.paid=Number(o.paid||0);found.costConfirmed=o.costConfirmed===true;found.costBasis=o.costBasis||'';db.orders.push(found);}else if(o.dailyCostInfo||o.cancellation){if(o.cancellation){found.cancellation=copy(o.cancellation);found.state=o.state;found.group=o.group;}found.dailyCostInfo=o.dailyCostInfo?copy(o.dailyCostInfo):null;found.importCostReview=o.importCostReview?copy(o.importCostReview):null;}return found;}
function pair(t){return t.personId+'|'+t.legId;}
function addedPassenger(c){return c.addition||{person:{id:'ADD-'+c.id,name:c.newName,docNo:c.newDoc},leg:{id:'ADDL-'+c.id,flight:c.flight,date:c.date,from:c.from,to:c.to},basisKey:c.scope[0]};}
function normalizeAddition(c){if(c.type!=='加员')return c;const a=c.addition=addedPassenger(c);c.results=(c.results||[]).map(r=>({...r,key:pair({personId:a.person.id,legId:a.leg.id}),personId:a.person.id,legId:a.leg.id,basisKey:a.basisKey,basisTicket:r.basisTicket||r.oldTicket||c.originals?.[0]?.ticket||'',oldTicket:'',ticketMode:'新增出票'}));return c;}
// 新增乘客和原名单分开留存。后续办理时合看所有已出客票，避免改写原单。
function additionRecords(db,o){
 return db.changes.filter(c=>c.orderId===o.id&&c.type==='加员'&&c.approved).flatMap(c=>{
  const a=addedPassenger(c);
  return (c.results||[]).map(r=>{
   const original={personId:a.person.id,legId:a.leg.id,ticket:r.newTicket||'',state:'已出票',
     issuedDate:r.date||c.tradeDate,sale:c.saleDelta,cost:c.costDelta};
   const t=currentTicket(db,o,original);
   const leg={...a.leg,date:t.changedDate||a.leg.date,flight:t.changedFlight||a.leg.flight,from:t.changedFrom||a.leg.from,to:t.changedTo||a.leg.to};
   return {changeId:c.id,person:currentPerson(db,o,a.person),leg,ticket:t.ticket,original,
     state:r.state==='成功'&&t.state!=='已出票'?t.state:r.state,ref:r.ref,basisTicket:r.basisTicket||r.oldTicket||c.originals?.[0]?.ticket||''};
  });
 });
}
function ticketOrder(db,source){
 const o=typeof source==='string'?order(db,source):source;
 const added=additionRecords(db,o).filter(r=>r.original.ticket&&!o.tickets.some(t=>pair(t)===pair(r.original)));
 if(!added.length)return o;
 return {...o,people:o.people.concat(added.map(r=>r.person)),legs:o.legs.concat(added.map(r=>r.leg)),tickets:o.tickets.concat(added.map(r=>r.original))};
}
// 业务结果和退款进度相互独立。成功换开后按新票继续办理，不能再次改原票。
function dealing(c){return !c.effective&&!['草稿','已取消','已驳回','已完成','废票未获准'].includes(c.state);}
function activeTickets(db,o,c={}){
 return ticketOrder(db,o).tickets.filter(t=>currentTicket(db,o,t).state==='已出票'&&
  !db.changes.some(x=>x.id!==c.id&&x.orderId===o.id&&dealing(x)&&x.scope.includes(pair(t))));
}
// 只有明确的订单、委托编号或票号才用于带单。换开前后的编号归回同一乘客航段。
function changeSource(db,orders,term){
 const value=String(term||'').trim().toUpperCase();
 if(!value)return null;
 const exact=orders.filter(o=>[o.id,o.businessNo].some(n=>n&&n.toUpperCase()===value));
 if(exact.length){
  must(exact.length===1,'同一编号对应多笔订单，请从机票订单选择原单');
  return {order:exact[0],scope:[]};
 }
 const clean=n=>String(n||'').replace(/[ -]/g,'');
 const ticket=clean(value);
 if(!/^\d{13}$/.test(ticket))return null;
 const matches=[];
 for(const original of orders){
  const o=ticketOrder(db,original);
  const keys=new Set(o.tickets.filter(t=>clean(t.ticket)===ticket).map(pair));
  for(const c of db.changes){
   if(c.orderId!==o.id||!c.approved)continue;
   for(const r of c.results||[]){
    if(r.state==='成功'&&(clean(r.newTicket)===ticket||c.type!=='加员'&&clean(r.oldTicket)===ticket))keys.add(r.key);
   }
  }
  if(keys.size)matches.push({order:original,scope:[...keys],ticket});
 }
 must(matches.length,'没有找到该票号，请核对原票或清空搜索条件');
 must(matches.length===1,'同一票号对应多笔订单，请从机票订单选择原单');
 return matches[0];
}
// 已成功的乘客航段退出办理。待查只能沿用原请求，不能与本次新办、重办混用。
function receiptRows(c,query=false){
 if(c.state!=='处理中'||!c.approved||c.effective)return [];
 const rows=c.results.filter(t=>query?t.state==='结果待查':['未办理','失败'].includes(t.state));
 return c.type==='废票'?rows.slice(0,1):rows;
}

const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
function voidInfo(db,o,scope){
 const all=ticketOrder(db,o).tickets.map(t=>currentTicket(db,o,t));
 const first=all.find(t=>scope.includes(pair(t)));
 if(!first?.ticket)return {scope:[],reason:'请选择原票'};
 const ticket=first.ticket,rows=all.filter(t=>t.ticket===ticket);
 const dates=[...new Set(rows.map(t=>t.issuedDate||t.issueDate||o.issuedDate||''))];
 const day=dates.length===1?dates[0]:'';
 const last=all.every(t=>t.ticket===ticket);
 const primary=(db.orders.find(x=>x.id===o.id)||o).tickets;
 const sameOriginal=primary.length>0&&primary.every(t=>rows.some(r=>pair(r)===pair(t)));
 const e=effect({...db,changes:db.changes.filter(c=>!orderFee(c)&&c.type!=='加员'&&(c.scope||[]).every(k=>primary.some(t=>pair(t)===k)))},o);
 const reason=rows.some(t=>t.state!=='已出票')?'原票已失效或结果未确认':!day?'出票日待核实':day!==today()?'已跨出票日，请按原票办理退票':'';
 const amounts=k=>{
   if(sameOriginal)return e[k];
   if(!number(first[k]))return null;
   const changes=db.changes.filter(c=>c.orderId===o.id&&c.effective&&c.type!=='加员'&&c.scope.some(key=>rows.some(t=>pair(t)===key)));
   if(changes.some(c=>c.scope.some(key=>!rows.some(t=>pair(t)===key))))return null;
   return round(Number(first[k])+changes.reduce((n,c)=>n+Number(c[k+'Delta']),0));
 };
 return {ticket,day,reason,scope:rows.map(pair),last,sale:amounts('sale'),cost:amounts('cost')};
}
function voidCheck(db,o,c){
 const v=voidInfo(db,o,c.scope);
 must(!v.reason,v.reason);
 must(v.scope.length===c.scope.length&&v.scope.every(k=>c.scope.includes(k)),'废票必须覆盖同一票号全部航段');
 must(number(c.saleDelta)&&number(c.costDelta)&&c.saleDelta<=0&&c.costDelta<=0,'废票须冲回原票销售及采购');
 for(const k of ['sale','cost'])if(number(v[k]))must(round(Number(c[k+'Delta'])+Number(v[k]))===0,'请按原票全额冲回销售及采购');
 return v;
}
function requestFromTour(db,sid,key,type,reason,role='superadmin'){
 const s=db.settlements.find(x=>x.id===sid);
 must(s?.internal&&!s.parent&&s.sentVersion&&s.state==='已结算','请选择已推送的本团结算');
 const [orderId,...rest]=key.split('|'),o=ticketOrder(db,orderId),scope=rest.join('|');
 must(s.lines.some(l=>l.orderId===o.id)&&scopeOf(o).group===s.group&&o.customer===s.customer,'原订单不属于本团');
 must(['升舱','退票','改签','联运差价','减员','加员'].includes(type)&&reason?.trim(),'请核对变更类型及依据');
 const t=activeTickets(db,o).find(t=>pair(t)===scope);
 must(t,'原票已失效或有在途申请');
 const c=createChange(db,o,role);
 Object.assign(c,{type,scope:[scope],reason:reason.trim(),state:'待航服确认',origin:{settlement:s.id,version:s.sentVersion,group:s.group,person:o.people.find(p=>p.id===t.personId)?.name,flight:o.legs.find(l=>l.id===t.legId)?.flight,ticket:currentTicket(db,o,t).ticket,reason:reason.trim()}});
 log(c,role,'计调提出本团变更 · '+s.group+' · '+type+' · '+c.reason);
 db.changes.unshift(c);return c;
}
function refundFromVoid(db,c,role){
 const o=order(db,c.orderId);
 must(c.type==='废票'&&c.state==='废票未获准','只能从未获准的废票转退票');
 const linked=db.changes.find(x=>x.voidParent===c.id&&x.state!=='已取消');
 if(linked)return linked;
 must(c.results.every(x=>activeTickets(db,o).some(t=>pair(t)===x.key&&currentTicket(db,o,t).ticket===x.oldTicket)),'该票已变更或有在途办理');
 const draft=createChange(db,o,role);
 Object.assign(draft,{scope:[...c.scope],voidParent:c.id,reason:'废票未获准，按原票退票 · '+c.results[0].ref,sourceDemand:c.sourceDemand});
 return draft;
}
function familyTotals(db,s){
 const original=s.parent?db.settlements.find(x=>x.id===s.parent):s;
 const family=[original,...db.settlements.filter(x=>x.parent===original.id&&x.state!=='已作废').reverse()];
 const confirmed=family.filter(x=>x.versions.length);
 const totals=total(confirmed.map(x=>x.versions.at(-1).totals));
 return {family,totals};
}
function settlementImpact(db,c){
 const original=db.settlements.find(x=>!x.parent&&x.state!=='已作废'&&x.lines.some(l=>l.orderId===c.orderId&&
  (!l.ticketRows||!c.scope?.length||l.ticketRows.some(t=>t.keys.some(k=>c.scope.includes(k))))));
 const included=db.settlements.find(x=>x.state!=='已作废'&&x.lines.some(l=>l.changeIds?.includes(c.id)));
 const next=included||original;
 const label=!c.effective?'业务未生效':!Number(c.saleDelta)&&!Number(c.costDelta)?'无金额变化':
   included?included.state:!original?'待核单':original.state==='已结算'?'待二次结算':'待刷新核单';
 return {original,next,label};
}


function currentTicket(db,o,t){let x=copy(t);for(const c of [...db.changes].reverse().filter(c=>c.orderId===o.id&&c.approved)){const rr=c.results?.find(r=>r.key===pair(t)&&r.state==='成功');if(!rr)continue;if(c.type==='废票')x.state='已废票';else if(['退票','减员'].includes(c.type))x.state='已退票';else if(['改签','升舱'].includes(c.type)||c.type==='联运补差'&&rr.newTicket){if(rr.newTicket&&rr.newTicket!==x.ticket){x.ticket=rr.newTicket;x.issuedDate=rr.date||'';}x.state='已出票';if(['改签','联运补差'].includes(c.type)){x.changedFlight=c.flight;x.changedDate=c.date;x.changedFrom=c.from;x.changedTo=c.to;}if(c.type==='升舱')x.changedCabin=c.newCabin;}}return x;}

function currentPerson(db,o,p){let result=copy(p);for(const c of [...db.changes].reverse().filter(c=>c.orderId===o.id&&c.type==='资料更正'&&c.effective&&c.scope.some(k=>k.split('|')[0]===p.id)))result={...result,...copy(c.identity)};return result;}
function identityDiff(before,after){return Object.entries(identityFields).filter(([k])=>(before[k]||'')!==(after[k]||'')).map(([k,label])=>({label,before:before[k]||'',after:after[k]||''}));}
function effect(db,o){const changes=db.changes.filter(c=>c.orderId===o.id&&c.effective);const cancelled=o.state==='已取消'&&o.cancellation,sale=cancelled?(cancelled.state==='已确认'?Number(cancelled.sale):null):number(o.sale)?round(Number(o.sale)+Number(o.service||0)):null,cost=cancelled?(cancelled.state==='已确认'?Number(cancelled.cost):null):number(o.cost)?round(o.cost):null;return {sale:sale===null?null:round(sale+(cancelled?0:changes.reduce((n,c)=>n+Number(c.saleDelta),0))),cost:cost===null?null:round(cost+(cancelled?0:changes.reduce((n,c)=>n+Number(c.costDelta),0))),received:round(Number(o.received||0)+changes.reduce((n,c)=>n+(c.customer.ledgerManaged?Number(c.customer.settled||0):c.customer.state==='成功'?Number(c.customer.amount??c.saleDelta):0),0)),paid:round(Number(o.paid||0)+changes.reduce((n,c)=>n+(c.supplier.ledgerManaged?Number(c.supplier.settled||0):c.supplier.state==='成功'?Number(c.supplier.amount??c.costDelta):0),0)),changeIds:changes.map(c=>c.id)};}
// 报价是客户侧依据。日报复核沿用原单的金额与依据，不替代尚未做过的采购确认。
function lineFrom(db,o){
 const e=effect(db,o),cancel=o.state==='已取消'?o.cancellation:null;
 const d=!cancel&&number(o.dailyCostInfo?.amount)?o.dailyCostInfo:null,r=o.importCostReview;
 const checked=!!(d?.signature&&r?.signature===d.signature&&number(r.cost)&&r.basis?.trim());
 const matched=!!(d?.complete&&number(o.cost)&&Number(d.amount)===Number(o.cost));
 if(checked&&!e.changeIds.some(id=>db.changes.find(c=>c.id===id)?.type==='废票')){
  e.cost=round(Number(r.cost)+e.changeIds.reduce((sum,id)=>sum+Number(db.changes.find(c=>c.id===id).costDelta||0),0));
 }
 const basis=String(cancel?cancel.basis||'':checked?r.basis:o.costBasis||'').trim();
 const confirmed=!!basis&&number(e.cost)&&(cancel?cancel.state==='已确认':
  o.costConfirmed===true&&(!d||matched&&(!checked||Number(r.cost)===Number(o.cost))));
 return {orderId:o.id,sourceGroup:o.group||'',group:scopeOf(o).group,...e,confirmed,basis,
  ...(cancel?{cancellation:copy(cancel)}:{}),service:cancel?0:Number(o.service||0),
  ...(d?{dailyCost:copy(d),expectedCost:o.cost,dailyReviewed:checked||matched}:{})};
}
// 只更新草稿依据。已核过的手工差异不因打开页面或刷新收付款而丢失。
function syncEvidence(db,s){
 if(s.ticketBatch||s.kind==='调整'||s.revision||!['草稿','退回补充'].includes(s.state))return;
 for(const l of s.lines){
  const o=order(db,l.orderId),next=lineFrom(db,o);
  const canceled=next.cancellation&&JSON.stringify(l.cancellation)!==JSON.stringify(next.cancellation);
  const changed=next.dailyCost?.signature!==l.dailyCost?.signature&&o.dailyCostInfo;
  if(canceled){
   Object.assign(l,next);delete l.dailyCost;delete l.dailyReviewed;
  }else if(changed){
   const reviewed=!!(next.dailyCost&&next.dailyCost.signature===o.importCostReview?.signature&&next.dailyReviewed);
   const matchedFirst=!l.dailyCost&&next.dailyReviewed&&next.cost===l.cost;
   l.dailyCost=next.dailyCost;l.expectedCost=o.cost;l.dailyReviewed=reviewed||matchedFirst;
   l.confirmed=!!(matchedFirst&&next.confirmed);l.basis=l.dailyReviewed?next.basis:'';
   // 刷新核单另行纳入新增退改，复核日报时只取本草稿已有的增减。
   if(reviewed){
    const added=db.changes.filter(c=>c.orderId===o.id&&c.effective&&!l.changeIds.includes(c.id));
    l.cost=round(next.cost-added.reduce((sum,c)=>sum+Number(c.costDelta||0),0));
   }
  }else if(!l.confirmed&&next.confirmed&&!l.basis&&l.cost===next.cost&&!l.dailyCost){
   l.basis=next.basis;l.confirmed=true;
  }else if(!l.confirmed&&l.basis===o.priceBasis&&!o.costBasis&&!l.dailyReviewed){
   l.basis='';
  }
 }
}
function total(lines){const sum=k=>lines.some(l=>!number(l[k]))?null:round(lines.reduce((n,l)=>n+Number(l[k]),0));const sale=sum('sale'),cost=sum('cost'),profit=sale===null||cost===null?null:round(sale-cost);return {sale,cost,received:sum('received'),paid:sum('paid'),profit,confirmedProfit:lines.every(l=>l.confirmed)?profit:null};}
// 归属取自供票委托。内部散客用通行号，不能为凑团号新建旅游团期。
function scopeOf(o){
 const internal=o.customerType==='内部';
 const legacyTeam=o.type==='团队票'&&o.customerType!=='散客'&&o.teamSourceMode!=='外部委托'&&!o.teamIntake?.externalGroup;
 const group=String(internal?(o.retailSource?o.passNo||'':o.passNo||o.group||''):o.externalGroup||o.airGroup||(legacyTeam?o.group:'')||'').trim();
 const team=!internal&&o.customerType!=='散客'&&(o.type==='团队票'||o.teamSourceMode==='外部委托'||!!o.externalGroup||!!o.teamIntake?.externalGroup);
 const unit=internal?'内部通行号':team?'外部委托团':'订单';
 const ref=internal||team?group:o.id,customer=o.customerId||o.customer,receiver=internal?o.receiver||o.customer:'';
 const key=JSON.stringify([unit,o.company,customer,receiver,o.currency,ref||o.id]);
 return {internal,unit,receiver,key,ref:ref||'',group:internal||team?group:''};
}
function settlementUnit(o){return scopeOf(o).unit==='订单'?'订单':'团期';}
function eligibleOrder(o){if(o.state==='已作废')return false;return o.state==='已出票'||o.state==='已取消'||Number(o.paid)>0||o.tickets?.some(t=>t.state==='已出票');}
function matchesScope(s,o){
 const k=scopeOf(o);
 return s.scopeKey?s.scopeKey===k.key:s.company===o.company&&s.currency===o.currency&&s.customer===o.customer&&
  (k.unit==='订单'?s.lines.some(l=>l.orderId===o.id):!!k.group&&s.group===k.group);
}
function originals(db,o){
 return db.settlements.filter(s=>s.kind!=='调整'&&s.state!=='已作废'&&s.company===o.company&&
  (s.lines.some(l=>l.orderId===o.id)||!s.ticketBatch&&matchesScope(s,o)));
}
function scopeIssues(db,s){
 if(s.kind==='调整')return [];
 const es=[],ids=s.lines.map(l=>l.orderId);
 if(new Set(ids).size!==ids.length)es.push('本单重复纳入同一订单');
 for(const l of s.lines){
  const o=order(db,l.orderId),k=scopeOf(o);
  if(o.state==='已作废')es.push(o.id+' 原订单已作废，请回原单核对');
  if(!o.customer?.trim()||o.customer==='待补结算客户')es.push(o.id+' 缺结算客户，请回原订单核对');
  if(k.internal&&!k.ref)es.push(o.id+' 缺内部通行号，请回原订单核对归属');
  if(k.unit==='外部委托团'&&!k.ref)es.push(o.id+' 缺外部委托团号，请回原订单核对归属');
  if(k.internal&&(!k.receiver||k.receiver!==o.customer||k.receiver!==s.receiver))es.push(o.id+' 接收公司不符，请回原单核对');
  if(k.internal&&o.teamIntake?.group&&o.teamIntake.group!==o.group||!k.internal&&o.teamIntake?.externalGroup&&o.teamIntake.externalGroup!==o.externalGroup)es.push(o.id+' 委托团号与原单归属不符');
  if(s.company!==o.company||s.currency!==o.currency||s.customer!==o.customer||!matchesScope(s,o)||s.scopeKey&&(k.group!==s.group||k.internal!==s.internal)||l.sourceGroup!==undefined&&l.sourceGroup!==(o.group||''))es.push(o.id+' 团号、通行号或结算归属已变化，请回原单核对');
  if(!s.ticketBatch&&originals(db,o).some(x=>x.id!==s.id))es.push(o.id+' 已有其他有效原结算，请核对重复范围');
 }
 if(!s.ticketBatch&&!s.revision&&!s.versions.length){
  const missing=db.orders.filter(o=>eligibleOrder(o)&&matchesScope(s,o)&&!ids.includes(o.id));
  if(missing.length)es.push('同一范围遗漏订单 '+missing.map(o=>o.id).join('、')+'，请刷新核单');
 }
 return [...new Set(es)];
}
// 预核时只组装本次明细。正式建单才分配单号、记历史和写入结算记录。
function settlementDraft(db,ids,r='ticket'){
 access({company},r,'ticket');must(ids.length,'请选择本次结算订单');must(new Set(ids).size===ids.length,'本次范围存在重复订单');
 const oo=ids.map(i=>order(db,i)),first=oo[0],scope=scopeOf(first);
 must(first.company===company,'请回原供票公司核对结算');
 must(oo.every(o=>o.company===first.company&&o.customer===first.customer&&o.currency===first.currency),'不同公司、结算客户或币种须分别结算');
 must(oo.every(o=>scopeOf(o).key===scope.key),'内部同一团号或外部客户同一委托团方可合并，散客逐单结算');
 must(!oo.some(o=>originals(db,o).length),'所选订单或同一范围已有有效结算单，请进入原单办理');
 return {id:'',company:first.company,customer:first.customer,customerId:first.customerId||'',currency:first.currency,
  group:scope.group,unit:scope.unit,internal:scope.internal,scopeKey:scope.key,receiver:scope.receiver,
  kind:'原结算',parent:'',state:'草稿',applicant:actor(r).id,policy:'normal',period:(dates(first).trade[0]||new Date().toLocaleDateString('sv-SE')).slice(0,7),
  note:'',lines:oo.map(o=>lineFrom(db,o)),versions:[],history:[],closed:false,pushed:false,review:null,unlock:null};
}
function createSettlement(db,ids,r='ticket'){
 const s=settlementDraft(db,ids,r);
 s.id=id('HFJS');
 db.settlements.unshift(s);log(s,r,'建立结算草稿，范围 '+ids.join('、'));return s;
}
function beginSettlement(db,ids,r='ticket'){
 const oo=ids.map(k=>order(db,k)),first=oo[0];must(first,'请选择本次结算订单');
 must(oo.every(o=>scopeOf(o).key===scopeOf(first).key),'公司、币种、客户或结算范围不一致，请分别核单');
 const existing=[...new Set(oo.flatMap(o=>originals(db,o)))];
 must(existing.length<=1,'本次范围有多份原结算，请逐单核对');
 if(existing.length)return existing[0];
 const range=db.orders.filter(o=>scopeOf(o).key===scopeOf(first).key&&(ids.includes(o.id)||eligibleOrder(o)));
 return createSettlement(db,range.map(o=>o.id),r);
}
function dates(o){
 const dates=(o.legs||[]).map(l=>l.date).filter(validDate).sort();
 const trade=[o.tradeDate,o.issuedDate,o.issueDate,o.cancellation?.time,...(o.tickets||[]).map(t=>t.issuedDate||t.issueDate||t.issuedAt)].filter(Boolean).map(v=>String(v).split(/[T ]/)[0].replace(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/,(m,y,a,b)=>y+'-'+a.padStart(2,'0')+'-'+b.padStart(2,'0'))).filter(validDate);
 return {start:o.start||o.departureDate||dates[0]||'',end:o.end||o.returnDate||dates.at(-1)||'',trade:[...new Set(trade)].sort()};
}
function refreshSettlement(db,s,r){access(s,r,'ticket');must(['草稿','退回补充'].includes(s.state)&&s.kind!=='调整'&&!s.revision,'当前结算不能刷新原单金额');const missing=db.orders.filter(o=>eligibleOrder(o)&&matchesScope(s,o)&&!s.lines.some(l=>l.orderId===o.id));
 if(missing.length){
  must(!missing.some(o=>originals(db,o).some(old=>old.id!==s.id)),'遗漏订单已有其他有效原结算');
  s.lines.push(...missing.map(o=>lineFrom(db,o)));log(s,r,'补入同范围订单 '+missing.map(o=>o.id).join('、'));
 }
 s.lines=s.lines.map(l=>{const o=order(db,l.orderId),e=effect(db,o),added=db.changes.filter(c=>c.orderId===o.id&&c.effective&&!(l.changeIds||[]).includes(c.id));return {...l,sale:number(l.sale)?round(Number(l.sale)+added.reduce((n,c)=>n+Number(c.saleDelta),0)):null,cost:number(l.cost)?round(Number(l.cost)+added.reduce((n,c)=>n+Number(c.costDelta),0)):null,received:e.received,paid:e.paid,changeIds:e.changeIds};});syncEvidence(db,s);log(s,r,'刷新已生效退改和已登记实际款项');}
function visibleLines(s){return s.state==='已结算'&&s.versions.length&&!s.revision?s.versions.at(-1).lines:s.lines;}
function issues(db,s){const p=policies[s.policy];let es=scopeIssues(db,s);if(!p)es.push('审批流程待核对');if(!s.lines.length)es.push('结算范围为空');if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(s.period))es.push('请填写结算期间');if(s.parent){
  const original=db.settlements.find(x=>x.id===s.parent);
  if(!original||original.state!=='已结算'||original.group!==s.group||original.company!==s.company||original.customer!==s.customer||original.currency!==s.currency)es.push('请先核对原结算及归属');
  const ids=s.lines.flatMap(l=>l.changeIds||[]);
  const used=new Set(db.settlements.filter(x=>x.id!==s.id&&x.state!=='已作废').flatMap(x=>x.lines.flatMap(l=>l.changeIds||[])));
  if(new Set(ids).size!==ids.length||ids.some(id=>used.has(id)))es.push('同一笔费用不能重复结算');
  if(s.lines.some(l=>l.changeIds?.length!==1||!original?.versions.at(-1)?.lines.some(o=>o.orderId===l.orderId)))es.push('二次结算超出原结算范围');
  for(const l of s.lines){
   const c=db.changes.find(x=>x.id===l.changeIds?.[0]);
   if(!c?.effective||c.orderId!==l.orderId||Number(c.saleDelta)!==Number(l.sale)||Number(c.costDelta)!==Number(l.cost))es.push('二次结算金额或原单与已生效退改不符，请回原退改核对');
  }
 }
 const pairs=new Map();for(const l of s.lines){const o=order(db,l.orderId);
 if((byDemand||s.ticketBatch)&&!s.parent&&Number(l.cost)<Number(s.ticketBatch?l.paid:Math.max(o.paid||0,l.paid||0)))es.push(o.id+' 维护成本不得低于已付金额');
 if(s.ticketBatch&&!s.parent){
  const others=db.settlements.filter(x=>!x.parent&&x.id!==s.id&&x.state!=='已作废').flatMap(x=>x.lines.filter(y=>y.orderId===o.id));
  if(others.some(x=>!x.ticketRows||l.ticketRows.some(t=>x.ticketRows.some(a=>a.ticket&&a.ticket===t.ticket||a.keys.some(k=>t.keys.includes(k))))))es.push('本批客票已提结算');
  if(!l.ticketRows?.length||round(l.ticketRows.reduce((n,t)=>n+t.cost,0))!==Number(l.cost)||round(l.ticketRows.reduce((n,t)=>n+t.sale,0))!==Number(l.sale))es.push('请核对本批客票收入和成本');
 }
 if(o.company!==s.company||o.currency!==s.currency||o.customer!==s.customer)es.push('结算公司、客户或币种不一致');if(!number(l.sale)||!number(l.cost))es.push(o.id+'销售或成本未齐');if(s.kind!=='调整'&&(l.sale<0||l.cost<0))es.push('原结算金额不可为负');if(!s.parent&&(l.changeIds||[]).some(id=>db.changes.find(c=>c.id===id)?.type==='废票')){
 const current=effect(db,o);
 if(current.sale!==Number(l.sale)||current.cost!==Number(l.cost))es.push(o.id+'废票须按原票冲回后核对，不能重复计入销售和采购');
}
 if(s.kind!=='调整'&&!s.revision&&o.dailyCostInfo&&(number(o.dailyCostInfo.amount)?o.dailyCostInfo.signature:undefined)!==l.dailyCost?.signature)es.push(o.id+' 日报已更新，请退回原单重新核对采购成本');
 if(l.dailyCost&&!l.dailyReviewed)es.push(o.id+'日报成本差异或覆盖范围尚未核对');if(!l.basis?.trim())es.push(o.id+'缺结算依据，请核采购凭据');if(!l.confirmed&&!p?.estimated)es.push(o.id+'采购成本未确认');if(!l.confirmed&&p?.estimated&&!s.note.trim())es.push('暂估提交须填写原因');if(o.state!=='已取消'&&o.reductions?.some(r=>r.state==='待定损'))es.push(o.id+'减人损失待确认');if(o.state==='已取消'){if(o.cancellation?.state!=='已确认')es.push(o.id+'取消损失待确认');else if(o.cancellation.group!==(o.group||'')||!o.cancellation.basis||s.kind!=='调整'&&!s.revision&&(l.sale!==o.cancellation.sale||l.cost!==o.cancellation.cost))es.push(o.id+'取消金额、依据或原团号不一致');}for(const t of o.state==='已取消'?[]:o.tickets){if(t.state!=='已出票')continue;if(!/^\d{13}$/.test(t.ticket))es.push(o.id+' 存在无效票号');const old=pairs.get(t.ticket);if(old&&old!==o.id+'|'+t.personId)es.push('票号重复对应不同订单或乘客');pairs.set(t.ticket,o.id+'|'+t.personId);}if(!s.ticketBatch&&s.kind!=='调整'&&!s.revision&&db.changes.some(c=>c.orderId===o.id&&c.effective&&!(l.changeIds||[]).includes(c.id)))es.push(o.id+'有未纳入的生效退改，请刷新核单');}
const t=total(s.lines);
if(!byDemand&&!s.ticketBatch){
 if(p&&!p.unpaid&&(t.sale!==t.received||t.cost!==t.paid))es.push('本单要求应收实收、应付实付一致');
 for(const l of s.lines){
  const o=order(db,l.orderId);
  if(o.state!=='已取消'&&(!o.tickets.length||o.tickets.some(t=>t.state!=='已出票')||o.charterVersion&&Number(o.bookedSeats)>o.people.length))es.push(o.id+'出票结果未齐');
  if(db.changes.some(c=>c.orderId===o.id&&!c.effective&&dealing(c)))es.push(o.id+'仍有未生效退改');
 }
}
return [...new Set(es)];}
// 旧会话中可能还有已获批、正在修订的历史草稿。保留原范围校验，不再新建修订。
function saveSettlement(db,s,updates,r){access(s,r,'ticket');must(['草稿','退回补充'].includes(s.state),'已提交或已结算金额不能直接修改');if(s.revision){must(s.unlock?.state==='已批准','原结算已确认，请按二次结算处理');for(let i=0;i<s.lines.length;i++){const old=s.lines[i],next=updates.lines[i];must(next?.orderId===old.orderId,'历史修订不允许改变结算范围');must(next.received===old.received&&next.paid===old.paid,'历史修订不允许修改实收实付');if(!s.unlock.scope.includes('cost'))must(next.confirmed===old.confirmed,'修改超出批准范围');for(const field of ['sale','cost'])if(!s.unlock.scope.includes(field))must(next[field]===old[field],'修改超出批准范围');}must(updates.policy===s.policy&&updates.period===s.period,'历史修订不允许修改审批方案或期间');}
 if(s.parent){
  must(s.lines.length===updates.lines.length&&s.lines.every((l,i)=>{
   const next=updates.lines[i];
   return next.orderId===l.orderId&&next.changeIds?.length===1&&next.changeIds[0]===l.changeIds[0]&&next.sale===l.sale&&next.cost===l.cost;
  }),'二次结算按已生效的费用增减核对，不能改写来源或金额');
 }
 const before=total(s.lines);s.lines=copy(updates.lines);s.policy=updates.policy;s.period=updates.period;s.note=updates.note||'';log(s,r,'保存核单：应收 '+before.sale+' → '+total(s.lines).sale+'；应付 '+before.cost+' → '+total(s.lines).cost);}
function submitSettlement(db,s,r){access(s,r,'ticket');must(['草稿','退回补充'].includes(s.state),'当前状态不能提交');const es=issues(db,s);must(!es.length,es.join('；'));if(s.parent)s.policy='project';s.applicant=actor(r).id;s.state='审核中';s.review={nodes:[...policies[s.policy].nodes],at:0,applicant:s.applicant,kind:'settlement'};log(s,r,'提交结算，按审批流程办理');}
// 审批锁定金额。只有票务确认送达的版本可供旅游侧接收，凭证推送仍由原核算流程处理。
function dispatch(db,s,d,r='ticket'){
 access(s,r,'ticket');
 const version=s.versions.at(-1),old=s.delivery;
 must(s.internal&&version&&old?.version===version.version,'该结算无需内部推送或尚未审批');
 const query=old.state==='结果待查';
 must(query===!!d.query,query?'请先查询原推送结果，不能再次推送':'当前没有待查回执');
 must(['待结算推送','已退回','未送达','结果待查'].includes(old.state),'该版本已经送达，不能重复推送');
 must(['已送达','未送达','结果待查'].includes(d.result),'推送回执无法识别，请查询原请求');
 must(d.group===s.group&&s.group&&d.receiver===s.receiver&&s.receiver===s.customer&&d.currency===s.currency&&number(d.amount)&&Number(d.amount)===version.totals.sale,'接收公司、通行号、币种或供票金额与审批版本不符');
 const owner=s.parent?db.settlements.find(x=>x.id===s.parent):s;
 must(owner&&owner.company===s.company&&owner.group===s.group&&owner.customer===s.customer&&owner.currency===s.currency,'请核对原结算归属');
 const errors=scopeIssues(db,owner);must(!errors.length,errors.join('；'));
 must(JSON.stringify(s.lines)===JSON.stringify(version.lines)&&total(version.lines).sale===version.totals.sale,'已审明细变动，请回原版本核对');
 if(old.state==='已退回')must(String(d.note||'').trim(),'请填写退回差异的核对依据');
 const attempt=query?old.attempt:id('HFSEND');
 s.delivery={state:d.result,version:version.version,attempt,at:new Date().toLocaleString('zh-CN'),note:d.note||''};
 if(d.result==='已送达'){s.sentVersion=version.version;s.sentAttempt=attempt;s.state='已结算';}
 else s.state=d.result==='结果待查'?'推送待查':'待结算推送';
 log(s,r,(query?'查询回执 ':'结算并推送 ')+attempt+' · 第'+version.version+'版 · '+s.receiver+' · '+s.group+' · '+s.currency+' '+version.totals.sale+' · '+d.result+' '+(d.note||''));
 return s.delivery;
}
// 后续结算继续使用原结算号归集。已审版本只读，每笔生效增减只能计入一次。
function secondSettlementScope(db,s){
 const original=s.parent?db.settlements.find(x=>x.id===s.parent):s;
 must(original&&original.state==='已结算'&&original.versions.length&&!original.revision,'请从已结算的原单办理二次结算');
 const active=db.settlements.find(x=>x.parent===original.id&&!['已结算','已作废'].includes(x.state));
 const orders=new Set(original.versions.at(-1).lines.map(l=>l.orderId));
 const used=new Set(db.settlements.filter(x=>x.state!=='已作废').flatMap(x=>x.lines.flatMap(l=>l.changeIds||[])));
 const changes=db.changes.filter(c=>orders.has(c.orderId)&&(!original.ticketBatch||!c.scope?.length||original.lines.some(l=>l.orderId===c.orderId&&l.ticketRows?.some(t=>t.keys.some(k=>c.scope.includes(k)))))&&c.effective&&!used.has(c.id)&&(Number(c.saleDelta)||Number(c.costDelta)));
 return {original,active,changes};
}
function startSecondSettlement(db,s,r='ticket'){
 access(s,r,'ticket');
 const {original,active,changes}=secondSettlementScope(db,s);
 if(active){
  access(active,r,'ticket');
  must(['草稿','退回补充'].includes(active.state),'本次二次结算'+active.state+'，不能重复发起');
  return active;
 }
 must(changes.length,'暂无二次结算差额，未生成新单');
 return createSupplement(db,original,changes.map(c=>c.id),r);
}
function createSupplement(db,s,changeIds,r){
 access(s,r,'ticket');
 must(!s.parent,'请从原结算办理二次结算');
 const {active,changes}=secondSettlementScope(db,s);
 must(new Set(changeIds).size===changeIds.length,'同一退改不可重复结算');
 must(changeIds.length,'暂无二次结算差额');
 const cc=changeIds.map(i=>db.changes.find(c=>c.id===i));
 must(cc.every(c=>c?.effective&&s.versions.at(-1).lines.some(l=>l.orderId===c.orderId)),'二次结算须来自本结算的已生效退改');
 must(cc.every(c=>changes.includes(c)),'费用没有增减或已纳入有效结算，不能重复结算');
 must(!active,'已有未办完的二次结算，不能重复建单');
 const cash=(side,delta)=>side.ledgerManaged?Number(side.settled||0):side.state==='成功'?(side.amount??delta):0;
 const lines=cc.map(c=>({orderId:c.orderId,sale:c.saleDelta,cost:c.costDelta,received:cash(c.customer,c.saleDelta),
  paid:cash(c.supplier,c.costDelta),confirmed:true,basis:c.evidence,changeIds:[c.id]}));
 // 沿用原有差额单类型，收付、凭证和团期接收可继续按原单和版本查找。
 const n={...copy(s),voucherRef:'',payableDelta:null,delivery:null,sentVersion:0,sentAttempt:'',id:id('HFJT'),kind:'调整',parent:s.id,state:'草稿',
  lines,versions:[],history:[],closed:false,pushed:false,revision:false,review:null,unlock:null,note:'',policy:'normal',
  period:new Date().toLocaleDateString('sv-SE').slice(0,7),applicant:actor(r).id};
 db.settlements.unshift(n);
 log(n,r,'二次结算 · 原结算 '+s.id+' · '+changeIds.join('、'));
 return n;
}
function adjustmentTotals(db,s){if(s.versions?.at(-1)?.adjustment)return copy(s.versions.at(-1).adjustment);must(s.parent,'本单不是二次结算');const p=db.settlements.find(x=>x.id===s.parent);must(p?.versions.length,'原结算尚未确认');const before=copy(p.versions.at(-1).totals);for(const a of db.settlements.filter(x=>x.parent===p.id&&x.id!==s.id&&x.state!=='已作废'&&x.versions.length))for(const k of ['sale','cost','received','paid'])before[k]=round(before[k]+a.versions.at(-1).totals[k]);before.profit=round(before.sale-before.cost);const delta=total(visibleLines(s));const after={};for(const k of ['sale','cost','received','paid'])after[k]=number(delta[k])?round(before[k]+delta[k]):null;after.profit=after.sale===null||after.cost===null?null:round(after.sale-after.cost);return {before,delta,after};}
function createChange(db,o,r='ticket'){access(o,r,'ticket');ensureOrder(db,o);const c={id:id('HFTG'),orderId:o.id,company:o.company,customerName:o.customer,currency:o.currency,type:'退票',state:'草稿',applicant:actor(r).id,scope:[],reason:'',rule:'',evidence:'',bearer:'客户',saleDelta:'',costDelta:'',flight:'',date:'',from:o.legs[0]?.from||'',to:o.legs[0]?.to||'',newName:'',newDoc:'',newCabin:'商务舱',identity:null,originalIdentity:null,approved:false,effective:false,results:[],customer:{state:'未登记',ref:''},supplier:{state:'未登记',ref:''},history:[],review:null};return c;}
function validateChange(db,c){const o=ticketOrder(db,c.orderId),es=[];
 if(c.repricing){
   const current=typeof window==='undefined'?o:window.AirOrders?.load().orders.find(row=>row.id===o.id)||o;
   if(current.type!=='BSP散票'||current.state!=='待出票'||!current.supplierConfirmed)es.push('仅已确认且未出票的散客订单可申请调价');
   if(!orderFee(c)||c.type!=='其他费用调整'||c.feeItem!=='票价差额')es.push('调价须引用原单的整单票价差额');
   if(db.changes.some(x=>x.id!==c.id&&x.orderId===o.id&&x.repricing&&!x.effective&&['审批中','处理中'].includes(x.state)))es.push('本单已有待办调价申请');
   if(!Number(c.saleDelta)&&!Number(c.costDelta))es.push('本次报价无变化');
 }
 if(c.type==='废票'){try{voidCheck(db,o,c);}catch(e){es.push(e.message);}}
 if(c.voidParent){
   const parent=db.changes.find(x=>x.id===c.voidParent);
   if(parent?.state!=='废票未获准'||parent.orderId!==o.id||c.type!=='退票'||!c.scope.length||
    c.scope.some(k=>!parent.results.some(r=>r.key===k&&o.tickets.some(t=>pair(t)===k&&currentTicket(db,o,t).ticket===r.oldTicket))))es.push('请按未获准废票的原票办理退票');
 }
 if(c.sourceDemand){
   if(!c.scope.length||c.scope.some(k=>!c.sourceDemand.keys.includes(k)))es.push('请选择来源需求所涉及的原票航段');
 }
 if(c.origin){
   const t=o.tickets.find(t=>pair(t)===c.scope[0]);
   if(!t||c.scope.length!==1||currentTicket(db,o,t).ticket!==c.origin.ticket||scopeOf(o).group!==c.origin.group)es.push('计调变更原票或通行号已变化，请核实原需求');
 }
 if(!types.includes(changeType(c.type)))es.push('请选择变更类型');if(!c.reason.trim()||!c.rule.trim()||!c.evidence.trim())es.push('请补齐原因、供应商退改依据及附件编号');if(!number(c.saleDelta)||!number(c.costDelta))es.push('请分别填写客户和供应商金额增减');if(!orderFee(c)&&(!c.scope.length||c.scope.some(k=>!o.tickets.some(t=>pair(t)===k&&currentTicket(db,o,t).state==='已出票'))))es.push('请选择本单有效原票及航段');if(new Set(c.scope).size!==c.scope.length)es.push('重复人段');if(db.changes.some(x=>x.id!==c.id&&x.orderId===c.orderId&&dealing(x)&&x.scope.some(k=>c.scope.includes(k))))es.push('所选原票有在途申请，不能重复办理');if(['退票','减员'].includes(c.type)&&(Number(c.saleDelta)>0||Number(c.costDelta)>0))es.push('退款应以负数填写，采购退回与客户退款分别维护');if(['改签','加员'].includes(c.type)&&(!c.flight.trim()||!validDate(c.date)||!/^([A-Z]{3})$/.test(c.from||'')||!/^([A-Z]{3})$/.test(c.to||'')||c.from===c.to))es.push('请补齐变更后航班、有效日期和不同的出发到达机场');if(c.type==='加员'&&c.scope.length!==1)es.push('加员请选一个原票航段作为采购依据，一次申请一位新增乘客');if(c.type==='加员'&&(!c.newName.trim()||!c.newDoc.trim()))es.push('加员须填写新增乘客及证件');if(changeType(c.type)==='其他费用调整'&&c.bearer==='航服'&&Number(c.saleDelta)!==0)es.push('航服承担补收时客户增减必须为0');if(c.type==='资料更正'){const ids=[...new Set(c.scope.map(k=>k.split('|')[0]))],p=o.people.find(p=>p.id===ids[0]);if(ids.length!==1||!p)es.push('一次资料更正仅办理一位乘客');else{const active=o.tickets.filter(t=>t.personId===p.id&&currentTicket(db,o,t).state==='已出票');if(o.tickets.some(t=>t.personId===p.id&&t.state==='结果待查'))es.push('乘客仍有结果待查原票，须先查证');if(active.some(t=>!c.scope.includes(pair(t))))es.push('资料更正须选择该乘客全部有效原票航段');if(!c.identity?.name?.trim()||!c.identity?.docNo?.trim()||!c.identity?.docType?.trim())es.push('更正后姓名、证件类型和号码必填');else if(!identityDiff(currentPerson(db,o,p),c.identity).length)es.push('更正资料没有变化');}}if(c.type==='升舱'&&!['商务舱','头等舱'].includes(c.newCabin))es.push('请选择升舱后舱位');if(changeType(c.type)==='联运差价'&&!String(c.connection||'').trim())es.push('请填写联运行程');if(c.type==='ADM'){if(!String(c.notice||'').trim()||!String(c.airline||'').trim()||!validDate(c.admDate||'')||!String(c.admReason||'').trim())es.push('请补齐航司补收通知资料');if(!number(c.admAmount)||Number(c.admAmount)<=0)es.push('ADM金额须大于零');if(!['挂原订单成本','向客户追收','航服自行承担'].includes(c.handling))es.push('请选择补收承担方式');if(db.changes.some(x=>x.id!==c.id&&x.type==='ADM'&&x.company===c.company&&x.airline===c.airline&&x.notice?.trim()===c.notice?.trim()&&!['已取消','已驳回'].includes(x.state)))es.push('该航司补收通知已有申请，不能重复办理');}const e=effect(db,o);if(e.sale!==null&&e.sale+Number(c.saleDelta)<0)es.push('客户应退超过当前销售金额');if(e.cost!==null&&e.cost+Number(c.costDelta)<0)es.push('供应商应退超过当前采购金额');return [...new Set(es)];}
function saveChange(db,c,r,submit=false){access(c,r,'ticket');const old=db.changes.find(x=>x.id===c.id);must(!old||['草稿','已驳回','待航服确认'].includes(old.state),'已提交退改不能直接修改');if(old?.origin)must(c.orderId===old.orderId&&c.type===old.type&&c.scope.join()===old.scope.join(),'不能替换计调指定的原票');changeAmounts(c);if(orderFee(c))c.scope=[];if(c.type==='加员')delete c.addition;if(submit){const es=validateChange(db,c);must(!es.length,es.join('；'));c.saleDelta=Number(c.saleDelta);c.costDelta=Number(c.costDelta);const o=ticketOrder(db,c.orderId);if(c.type==='资料更正')c.originalIdentity=copy(currentPerson(db,o,o.people.find(p=>p.id===c.scope[0].split('|')[0])));if(c.type==='废票'){c.voidBasis=voidCheck(db,o,c);c.applicationDate=today();}
 if(c.origin)c.confirmedSupply={sale:Number(c.saleDelta),cost:Number(c.costDelta),by:actor(r).name};
 c.originals=c.scope.map(k=>{const t=o.tickets.find(t=>pair(t)===k);return {key:k,...currentTicket(db,o,t)};});c.results=orderFee(c)?[{key:'order',state:'未办理',oldTicket:'',newTicket:'',ref:''}]:c.originals.map(t=>({key:t.key,state:'未办理',oldTicket:t.ticket,newTicket:'',ref:''}));if(c.type==='加员')normalizeAddition(c);c.applicant=actor(r).id;c.state='审批中';c.review={nodes:c.type==='退票'&&c.financeOnly?['finance']:['supervisor','finance'],at:0,kind:'change',applicant:c.applicant};c.customer={state:Number(c.saleDelta)===0?'不涉及':'未登记',ref:''};c.supplier={state:Number(c.costDelta)===0?'不涉及':'未登记',ref:''};}log(c,r,submit?(c.origin?'航服确认供票价，':'')+'提交退改审批；客户增减 '+c.saleDelta+'，采购增减 '+c.costDelta:'保存退改草稿');if(submit){c.history[0].basis=c.evidence+' / '+c.rule;c.history[0].changes=c.type==='资料更正'?identityDiff(c.originalIdentity,c.identity):c.type==='升舱'?c.originals.map(t=>({label:'航段 '+t.legId+' 舱位',before:t.changedCabin||t.cabin||'原票舱位',after:c.newCabin})):[];}if(old)db.changes.splice(db.changes.indexOf(old),1,c);else db.changes.unshift(c);return c;}
function review(db,kind,id,decision,opinion,r){must(['settlement','change'].includes(kind),'审批事项已停用');const a=actor(r),s=(kind==='change'?db.changes:db.settlements).find(s=>s.id===id);must(s,'申请不存在');access(s,r);const v=s.review;must(s.state===(kind==='change'?'审批中':'审核中'),'申请不在待审批状态');must(v&&(r==='superadmin'||v.nodes[v.at]===a.kind),'当前岗位不是本审批节点');must(r==='superadmin'||a.id!==v.applicant,'申请人不能审批本人申请');must(['通过','退回'].includes(decision),'请选择审批结果');must(opinion.trim(),'请填写审批意见');if(kind==='settlement'&&decision==='通过'){const es=issues(db,s);must(!es.length,es.join('；'));}log(s,r,decision+'：'+opinion);if(decision==='退回'){s.state=kind==='change'?'已驳回':'退回补充';s.review=null;return;}v.at++;if(v.at<v.nodes.length)return;s.review=null;if(kind==='change'){s.state='处理中';s.approved=true;}else{
 const prior=s.versions.at(-1),approved=total(s.lines);
 const {family,totals:before}=familyTotals(db,s);
 const sequence=family.reduce((n,item)=>n+item.versions.length,0)+1;
 let adjustment=s.parent?adjustmentTotals(db,s):null;
 if(!s.parent&&prior){
   const delta={},after={};
   for(const k of ['sale','cost','profit','received','paid']){
    delta[k]=round(approved[k]-prior.totals[k]);after[k]=round(before[k]+delta[k]);
   }
   adjustment={before,delta,after};
 }
 const priceUnchanged=s.internal&&(s.parent?approved.sale===0:prior&&s.sentVersion&&s.versions.find(v=>v.version===s.sentVersion)?.totals.sale===approved.sale);
 s.versions.push({sequence,...(adjustment?{adjustment}:{}),version:s.versions.length+1,lines:copy(s.lines),totals:total(s.lines),period:s.period,at:new Date().toLocaleString('zh-CN'),by:a.name,note:s.note});s.state=s.internal&&!priceUnchanged?'待结算推送':'已结算';
 if(priceUnchanged){
   s.versions.at(-1).supplyState='供票价未变，无需推送';
   s.delivery={state:'供票价未变，无需推送',version:s.versions.length};
   log(s,r,'本次仅核航服成本，保留已送达的供票金额');
 }else if(s.internal){
   s.delivery={state:'待结算推送',version:s.versions.length};
   if((byDemand||s.ticketBatch)&&s.group&&s.receiver===s.customer){
    s.sentVersion=s.versions.length;s.sentAttempt='HFSEND-'+s.id+'-'+s.versions.length;s.state='已结算';
    s.delivery={state:'已送达',version:s.sentVersion,attempt:s.sentAttempt,at:new Date().toLocaleString('zh-CN'),note:'财务通过，按团号自动推送'};
    log(s,r,'自动推送至 '+s.receiver+' · '+s.group+' · '+s.currency+' '+approved.sale);
   }
 }
 s.voucherRef=s.id+'-V'+s.versions.length;
 s.payableDelta=Math.max(0,round(approved.cost-approved.paid));
 s.revision=false;if(s.unlock?.state==='已批准')s.unlock.state='已使用';}}
function cancel(s,r,withdraw=false){access(s,r,'ticket');must(r==='superadmin'||actor(r).id===s.applicant,'仅申请人可撤回或作废');if(!withdraw&&s.revision){must(['草稿','退回补充'].includes(s.state),'审核中的修订须先撤回');s.lines=copy(s.versions.at(-1).lines);s.revision=false;s.state='已结算';s.unlock.state='已取消';log(s,r,'取消本次修订，恢复已结算版本');return;}if(withdraw){must(['审批中','审核中'].includes(s.state),'当前不能撤回');s.state=s.orderId?'草稿':'草稿';s.review=null;}else{must(['草稿','已驳回','退回补充','待航服确认'].includes(s.state),'当前状态不能取消');s.state=s.orderId?'已取消':'已作废';}log(s,r,withdraw?'撤回申请':'取消本单');}
function finish(c){if(c.results.every(x=>x.state==='成功'))c.effective=true;if(c.effective&&[c.customer,c.supplier].every(x=>['成功','不涉及'].includes(x.state)))c.state='已完成';}
function recordBusiness(db,c,updates,r,query=false,cash={}){access(c,r,'ticket');must(c.state==='处理中'&&c.approved,'审批通过后才可办理');must(!c.effective,'成功人段不能重复办理');must(updates.length,'请选择本次办理的人段');
 must(new Set(updates.map(x=>x.key)).size===updates.length,'同一人段不能重复登记');
 if(c.type==='废票'){
   must(updates.length===c.results.length&&new Set(updates.map(u=>u.state)).size===1,'同一张票须按整票确认废票结果');
   if(updates[0].state==='成功'&&!(query&&c.results.every(t=>t.state==='结果待查')))voidCheck(db,order(db,c.orderId),c);
 }
 normalizeAddition(c);const next=copy(c.results);for(const u of updates){const t=next.find(x=>x.key===u.key);must(t,'人段不属于本申请');must(t.state!=='成功','成功人段不能重复办理');must(t.state!=='结果待查'||query,'结果待查须先核对原请求回执');must(['成功','失败','结果待查'].includes(u.state)||c.type==='废票'&&u.state==='航司拒绝','请选择办理结果');must(u.ref?.trim(),'请填写供应商回执或异常原因');
 if(query){
  must(t.state==='结果待查','只有待查人段可以查证原请求');
  must(u.request===undefined||u.request===(t.request||t.ref),'查证编号与原请求不一致');
 }else must(['未办理','失败'].includes(t.state),'当前人段不能重新办理');
 const request=t.state==='结果待查'?t.request||t.ref:id('HFBL');
 if(u.state==='成功'&&['改签','升舱','加员'].includes(c.type)&&u.ticketMode!=='保留原票号'){must(/^\d{13}$/.test(u.newTicket||''),'新票号须为13位数字');must(u.newTicket!==t.oldTicket,'新票号不能与原票相同');const person=u.key.split('|')[0];const collision=db.orders.some(o=>o.tickets.some(t=>t.ticket===u.newTicket))||db.changes.some(x=>x.id!==c.id&&x.results.some(t=>t.newTicket===u.newTicket&&t.state==='成功'))||next.some(t=>t.key!==u.key&&t.newTicket===u.newTicket&&t.key.split('|')[0]!==person);must(!collision,'新票号已被其他出票记录使用');}if(c.type==='加员')must(u.ticketMode!=='保留原票号','新增乘客须登记新票号');
 const day=c.type==='退票'&&validDate(u.date)?u.date:today();
 (t.attempts||=[]).push({request,state:u.state,ref:u.ref,at:new Date().toLocaleString('zh-CN'),by:actor(r).name,query:t.state==='结果待查'});
 Object.assign(t,{request,date:day,state:u.state,ref:u.ref,ticketMode:c.type==='加员'?'新增出票':u.ticketMode||(['改签','升舱'].includes(c.type)?'换开新票':'不涉及'),newTicket:u.state!=='成功'?'':u.ticketMode==='保留原票号'?t.oldTicket:['改签','升舱','加员'].includes(c.type)?u.newTicket||'':''});}
 if(c.type==='废票'&&next.every(t=>t.state==='航司拒绝')){
   c.results=next;c.state='废票未获准';c.customer.state=c.supplier.state='不涉及';
   log(c,r,'航司拒绝废票，原票继续有效 · '+next[0].ref);return;
 }
 if(next.every(t=>t.state==='成功')){if(c.type==='退票')c.refundDate=next.map(t=>t.date).sort().at(-1);const e=effect(db,order(db,c.orderId));must(e.sale===null||e.sale+Number(c.saleDelta)>=0,'其他退改已生效，客户调减超过当前销售金额');must(e.cost===null||e.cost+Number(c.costDelta)>=0,'其他退改已生效，采购调减超过当前成本');for(const [side,field,balance] of [['customer','saleDelta','received'],['supplier','costDelta','paid']]){const delta=Number(c[field]),reserved=db.changes.filter(x=>x.id!==c.id&&x.orderId===c.orderId&&x.effective&&x[side].state!=='成功'&&Number(x[side].amount)<0).reduce((n,x)=>n+Math.max(0,-Number(x[side].amount)-Number(x[side].resolved||0)),0);// 票前调价已并入原单的应收和采购金额，不能再新增一笔退改收付。
if(c.repricing){c[side]={amount:0,state:'不涉及',ref:'随原单核对'};continue;}
c[side].amount=(delta<0?-Math.min(-delta,Math.max(0,(cash[balance]??e[balance])-reserved)):delta)||0;if(c[side].amount===0)c[side].state='不涉及';}}c.results=next;finish(c);if(c.effective)c.tradeDate=today();log(c,r,'登记'+(query?'查证':'业务')+'结果：'+updates.map(u=>{const o=ticketOrder(db,c.orderId),[pid,lid]=u.key.split('|');return (c.type==='加员'?addedPassenger(c).person.name:u.key==='order'?'整单费用':o.people.find(p=>p.id===pid)?.name||'乘客')+' / '+(c.type==='加员'?addedPassenger(c).leg.flight:o.legs.find(l=>l.id===lid)?.flight||'航段')+' '+u.state+' '+u.ref;}).join('；'));}
function recordFunds(c,side,state,ref,r,query=false){access(c,r,'finance');must(c.approved&&c.effective,'业务结果生效后才可登记实际款项');must(['customer','supplier'].includes(side),'款项方向无效');const f=c[side];must(!['成功','不涉及'].includes(f.state),'该方向已完成，不能重复登记');must(f.state!=='结果待查'||query,'结果未知须先核对原款，不能重试');must(['成功','失败','结果待查'].includes(state),'请选择实际结果');must(ref.trim(),'请填写回单号或失败依据');f.state=state;f.ref=ref;finish(c);log(c,r,(side==='customer'?'客户':'供应商')+'款项 '+state+'：'+ref);}
function restoreScopes(db){
 for(const s of db.settlements){
  const o=db.orders.find(o=>o.id===s.lines[0]?.orderId);
  if(!o||s.scopeKey)continue;
  const k=scopeOf(o);
  Object.assign(s,{scopeKey:k.key,internal:k.internal,receiver:k.receiver,unit:k.unit});
  if(s.internal&&s.versions?.length){
   // 旧接收记录可以证明旧版曾交付，单有审核记录不能当作送达。
   let receipt;
   try{receipt=JSON.parse(sessionStorage.getItem('caesar-air-internal-cost-v1'))?.receipts.find(x=>x.id===(s.parent||s.id));}catch(_){}
   const part=receipt?.accepted?.parts?.find(x=>x.id===s.id);
   if(part)s.sentVersion=part.version;
   if(s.state==='已结算'){
    const sent=s.sentVersion===s.versions.length;
    s.delivery={state:sent?'已送达':'待结算推送',version:s.versions.length};
    if(!sent)s.state='待结算推送';
   }
  }
 }
 return db;
}
function load(){try{const x=JSON.parse(sessionStorage.getItem(key));if(x?.version===1){x.orders.forEach(o=>{if(!o.customerType&&['HF20261017S01','HF20261017S02'].includes(o.id)&&o.customer==='北京凯撒国际旅行社')o.customerType='内部';});ensureChangeDemos(x);x.changes.forEach(normalizeAddition);return restoreScopes(x);}}catch(_){}return seed();}
function save(db){try{sessionStorage.setItem(key,JSON.stringify(db));return true;}catch(_){return false;}}
function ensureChangeDemos(db){
 if(db.changeDemoVersion===1)return ensureFeeDemos(db);
 const scenes=[
  {n:2,name:'王强',type:'改签',state:'草稿',saleDelta:300,costDelta:220,reason:'客户将出行日期延后一日'},
  {n:3,name:'刘洋',type:'升舱',state:'审批中',saleDelta:1200,costDelta:1000,reason:'客户申请升至商务舱'},
  {n:4,name:'赵明',type:'改签',state:'结果待查',saleDelta:400,costDelta:300,reason:'原航班取消，改乘次日航班'},
  {n:5,name:'孙丽',type:'资料更正',state:'已完成',saleDelta:0,costDelta:0,reason:'更正护照英文姓名拼写'},
  {n:6,name:'周伟',type:'补收调整',state:'已驳回',saleDelta:200,costDelta:200,reason:'补录航司附加服务费用'},
  {n:7,name:'吴芳',type:'退票',state:'已取消',saleDelta:-2700,costDelta:-2500,reason:'客户取消后又确认按原行程出行'}
 ];
 for(const x of scenes){
  const cid='HFTG2026101700'+x.n,oid='HF20261017TG0'+x.n;
  if(db.changes.some(c=>c.id===cid)||db.orders.some(o=>o.id===oid))continue;
  const o={id:oid,company,customer:x.n===3?'华远科技有限公司':x.name,currency:'CNY',group:'',type:'BSP散票',supplier:'中国国际航空',sale:3000,service:0,cost:2800,received:3000,paid:2800,priceBasis:'国航散票报价 Q-TG-0'+x.n,costBasis:'航司确认单 CA-TG-0'+x.n,costConfirmed:true,state:'已出票',people:[{id:'TG'+x.n,name:x.name,english:({2:'WANG/QIANG',3:'LIU/YANG',4:'ZHAO/MING',5:'SUN/LIH',6:'ZHOU/WEI',7:'WU/FANG'})[x.n],docType:'护照',docNo:'E2600100'+x.n,nationality:'中国'}],legs:[{id:'L1',flight:'CA1501',date:'2026-11-21',from:'PEK',to:'SHA'}],tickets:[{personId:'TG'+x.n,legId:'L1',ticket:'999800001000'+x.n,pnr:'TG100'+x.n,airlineNo:'CA-TG-'+x.n,cabin:'经济舱',state:'已出票'}]};
  const sample={orders:[o],changes:[],settlements:[]},c=createChange(sample,o);
  Object.assign(c,{id:cid,type:x.type,scope:[pair(o.tickets[0])],reason:x.reason,rule:'国航退改规则确认 CA-TG-'+x.n,evidence:'退改报价确认 Q-TG-'+x.n,saleDelta:x.saleDelta,costDelta:x.costDelta,flight:['改签','升舱'].includes(x.type)?'CA1503':'',date:'2026-11-22',newCabin:'商务舱'});
  if(x.type==='资料更正')c.identity={...o.people[0],english:'SUN/LI'};
  saveChange(sample,c,'ticket',!['草稿','已取消'].includes(x.state));
  if(x.state==='已取消')cancel(c,'ticket');
  if(x.state==='已驳回')review(sample,'change',cid,'退回','请补充航司补收通知及客户确认依据','supervisor');
  if(['结果待查','已完成'].includes(x.state)){
   review(sample,'change',cid,'通过','已核对原票及申请范围','supervisor');review(sample,'change',cid,'通过','已核对客户与采购金额','finance');
   recordBusiness(sample,c,[{key:c.scope[0],state:x.state==='已完成'?'成功':'结果待查',ref:x.state==='已完成'?'CA-TG-05 更正确认回执':'CA-TG-04 航司请求已受理，尚未返回结果'}],'ticket');
  }
  c.history.forEach((h,i)=>h.time='2026/10/17 '+String(10+Math.max(0,c.history.length-i-1)).padStart(2,'0')+':00:00');
  db.orders.push(o);db.changes.push(c);
 }
 db.changeDemoVersion=1;return ensureFeeDemos(db);
}
function ensureFeeDemos(db){
 if(db.feeDemoVersion===1)return db;
 const specs=[{n:8,type:'联运差价',name:'陈晨',saleDelta:600,costDelta:450,connection:'上海虹桥 SHA → 北京首都 PEK',reason:'上海出发联运补差',state:'草稿'}, {n:9,type:'ADM',name:'王宁',saleDelta:0,costDelta:200,admAmount:200,notice:'ADM-CA-20261018-009',airline:'中国国际航空',admDate:'2026-10-18',admReason:'票价计算差异',handling:'航服自行承担',reason:'航司补收通知核对',state:'处理中'}, {n:10,type:'其他费用调整',name:'林悦',saleDelta:-100,costDelta:-80,scopeMode:'整单费用',feeItem:'服务费',reason:'服务费用调减',state:'已完成'}];
 for(const spec of specs){const oid='HF20261018F'+spec.n,cid='HFTG20261018F'+spec.n;if(db.changes.some(c=>c.id===cid))continue;let o=db.orders.find(o=>o.id===oid);if(!o){o=copy(db.orders.find(o=>o.id==='HF20261017TG02')||db.orders[0]);Object.assign(o,{id:oid,customerType:'散客',customer:spec.name,group:'',sale:3000,cost:2800,service:0,received:3000,paid:2800});o.people=[{id:'F'+spec.n,name:spec.name,docType:'护照',docNo:'DEMO-FEE-'+spec.n}];o.tickets=[{personId:o.people[0].id,legId:o.legs[0].id,ticket:'99981000100'+String(spec.n).padStart(2,'0'),state:'已出票',cabin:'经济舱'}];db.orders.push(o);}const temp={orders:[o],changes:[],settlements:[]},c=createChange(temp,o);Object.assign(c,spec,{id:cid,state:'草稿',rule:'航司费用确认规则（演示）',evidence:'费用确认 FEE-'+spec.n,scope:spec.type==='联运差价'?[pair(o.tickets[0])]:[]});saveChange(temp,c,'superadmin',spec.state!=='草稿');if(spec.state!=='草稿'){review(temp,'change',c.id,'通过','原订单与费用已核对','superadmin');review(temp,'change',c.id,'通过','金额及承担方式已核对','superadmin');}if(spec.state==='已完成'){recordBusiness(temp,c,[{key:'order',state:'成功',ref:'FEE-DEMO-10'}],'superadmin');recordFunds(c,'customer','成功','已退客户演示凭据','superadmin');recordFunds(c,'supplier','成功','供应商退回演示凭据','superadmin');}db.changes.push(c);}
 db.feeDemoVersion=1;return db;
}
function seed(){const db={version:1,orders:[],settlements:[],changes:[]};for(let i=1;i<=5;i++){const o={id:'HF20261017S0'+i,company,tradeDate:'2026-10-14',productName:i<3?'欧洲团队供票':'散客机票',department:i<3?'欧洲产品部':'',customerType:i<3?'内部':i===3?'散客':'企业',customer:i<3?'北京凯撒国际旅行社':i===3?'张建国':'华远科技有限公司',currency:'CNY',group:i<3?'EU20261014001':'',type:i<3?'团队票':'BSP散票',supplier:'中国国际航空',sale:i<3?40500:i===3?8100:i===4?10000:3000,service:0,cost:i<3?40000:i===3?8000:i===4?9400:'',received:i<3?25000:i===3?8100:i===4?10000:0,paid:i<3?20000:i===3?8000:i===4?9400:0,priceBasis:'演示报价 HF-Q-'+i,costBasis:i===5?'':'航司确认单 CA-S-'+i,costConfirmed:i!==5,state:'已出票',people:[{id:'S'+i,name:i%2?'张建国':'李梅',docNo:'DEMO-'+i}],legs:[{id:'L1',flight:'CA931',date:'2026-10-14',from:'PEK',to:'FRA'}],tickets:[{personId:'S'+i,legId:'L1',ticket:'999800000000'+i,pnr:'DEM0'+i,airlineNo:'CA-S-'+i,state:'已出票'}]};db.orders.push(o);}const s=createSettlement(db,db.orders.slice(0,2).map(o=>o.id));s.id='HFJS20261017001';for(let i=2;i<4;i++){const s=createSettlement(db,[db.orders[i].id]);s.id='HFJS2026101700'+i;s.state='已结算';s.versions=[{version:1,lines:copy(s.lines),totals:total(s.lines),period:'2026-10',at:'2026-10-16 16:00',by:'李梅 · 结算财务',note:'演示已确认结算'}];s.closed=i===3;s.pushed=i===3;}const c=createChange(db,db.orders[2]);Object.assign(c,{id:'HFTG20261017001',scope:['S3|L1'],reason:'乘客取消出行',rule:'航司退票规则确认 RF-1017',evidence:'退票报价 RF-Q-01',saleDelta:-7600,costDelta:-7200,bearer:'客户'});saveChange(db,c,'ticket',true);review(db,'change',c.id,'通过','已核对原票和退票费用','supervisor');review(db,'change',c.id,'通过','分别确认客户及供应商退回金额','finance');return ensureChangeDemos(db);}
return {useDemandPolicy,syncEvidence,ticketOrder,dealing,activeTickets,changeSource,receiptRows,voidInfo,requestFromTour,refundFromVoid,familyTotals,settlementImpact,scopeOf,scopeIssues,dates,eligibleOrder,originals,beginSettlement,dispatch,settlementUnit,key,company,roles,policies,types,changeType,orderFee,changeAmounts,copy,round,id,number,access,order,pair,addedPassenger,additionRecords,ensureOrder,currentTicket,currentPerson,identityFields,identityDiff,effect,lineFrom,total,visibleLines,refreshSettlement,settlementDraft,createSettlement,saveSettlement,issues,submitSettlement,secondSettlementScope,startSecondSettlement,createSupplement,adjustmentTotals,createChange,validateChange,saveChange,review,cancel,recordBusiness,recordFunds,load,save,seed,ensureChangeDemos};
});
