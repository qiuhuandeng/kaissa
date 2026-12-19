/* 只读报表：从当前演示业务记录计算。相同业务编号去重，不回写办理页面。 */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./air-work-model'):root.AirWork);if(typeof module==='object'&&module.exports)module.exports=api;else root.AirReports=api;})(typeof window==='undefined'?globalThis:window,function(W){
'use strict';
const company='北京凯撒航空服务有限公司',round=n=>Math.round(n*100)/100,num=x=>x!==''&&x!=null&&Number.isFinite(Number(x));
const definitions={
 daily:{name:'BSP日报',basis:'出票／退改交易日期',headers:['交易日期','票号 / 原票号','交易类型','日报 / 来源依据','采购结算额','账期','核对范围'],numeric:[4],cost:true},
 bsp:{name:'日报对账',basis:'交易日期',headers:['交易日期','账期 / 对账单','票号 / 交易号','交易类型','对方金额','系统金额','差额','核对结果'],numeric:[4,5,6],cost:true},
 profit:{name:'团组毛利',basis:'业务结算期间',headers:['结算期间','结算单','团号 / 客户','销售净额','采购净额','测算毛利','确认毛利','结算状态','结算类别 / 原单'],numeric:[3,4,5,6],cost:true},
 balances:{name:'往来明细',basis:'业务出行日期',headers:['业务日期','单据 / 团号','往来方','方向','业务净额','已收付净额','未收付','状态'],numeric:[4,5,6]},
 overdue:{name:'逾期明细',basis:'约定收付日期',headers:['应收付日期','业务单据','往来方 / 团号','计划收付','已确认收付','未收付余额','逾期天数','依据','方向','到期情况'],numeric:[3,4,5]},
 unsettled:{name:'未提结算',basis:'出行日期',headers:['出行日期','订单号','客户 / 团号','票号','销售净额','采购净额','未提原因','回团日','出票日','已收','已付','结算 / 变更单'],numeric:[4,5],cost:true},
 invoices:{name:'开收票',basis:'开收票日期（未开收按业务日期）',headers:['业务单据','往来方','开收票方向','业务金额','已开收净额','申请占用','未开收','最后开收日期','已收付净额','款票差异','红冲在途','超额','发票单据'],numeric:[3,4,5,6,8,10,11]},
 seats:{name:'机位使用',basis:'出发日期',headers:['出发日期','采购 / 项目','航班 / 航线','有效座位','已占 / 已售','已出票','实际承运','实际空置','使用率','空置率','已分配','已认领','未用可退','未用不可退','退位待核','定损情况','已确认损失','团号','项目 / 采购状态'],numeric:[3,4,5,6,7,10,11,12,13,14,16]}
};
const unique=(xs,key)=>[...new Map(xs.map(x=>[key(x),x])).values()];
const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const validPeriod=v=>/^\d{4}-(0[1-9]|1[0-2])$/.test(v||'');
const dailyHeaders=['交易日期','票号 / 原票号','交易类型','导入批次 / 依据','采购结算额','账期 / 对账单','处理结果','订单号 / 团号','金额口径','原金额 / 更正依据'];
const dailyKey=x=>[x.company,x.account,x.currency,x.kind,x.ref,x.date,x.original||''].join('|');
function dailyRows(ctx){
 const data=ctx.m||{orders:[],transactions:[],batches:[]}, sheets=(ctx.r?.sheets||[]).filter(s=>s.kind==='BSP账单'), result=[], groups=new Map();
 const batches=data.batches||[], transactions=data.transactions||[];
 const txKey=r=>[r.type,r.ticket,r.date,r.flight].join('|');
 const attempts=(key,owner)=>batches.filter(b=>!b.company||!owner||b.company===owner).flatMap(b=>b.results.filter(x=>txKey(x.row)===key).map(x=>({batch:b,result:x})));
 function meta(t,r){const o=data.orders.find(o=>o.id===t.order);return {company:t.company||o?.company||'',currency:t.currency||r.currency||o?.currency||'',account:t.account||o?.account||'',partner:o?.supplier||'',group:r.group||o?.group||'',order:t.order||'',source:t.source||o?.source||'',mode:t.mode||''};}
 for(const t of unique(transactions,t=>{const m=meta(t,t.row);return [m.company,m.account,m.currency,t.key].join('|');})){
  const x=t.row, m=meta(t,x), aa=attempts(t.key,m.company), initial=aa.find(a=>a.batch.id===t.batch)||[...aa].reverse().find(a=>!['未应用','重复跳过','跳过','更正已记录'].includes(a.result.state));
  if((m.mode||initial?.batch.mode||'日报')!=='日报'||m.source!=='BSP')continue;
  const date=validDate(x.issuedDate)?x.issuedDate:'', entry={...m,kind:x.type,ref:x.ticket,original:x.original||'',date,t,initial};
  const key=dailyKey({...entry,date:''});if(!groups.has(key))groups.set(key,[]);groups.get(key).push(entry);
 }
 const used=new Set();
 for(const [key,entries] of groups){
  const first={...entries[0],date:entries.every(e=>e.date&&e.date===entries[0].date)?entries[0].date:''}, rr=entries.map(x=>x.t.row), scopes=new Set(rr.map(x=>x.amountScope||'')), values=rr.map(x=>num(x.cost)?Number(x.cost):null);
  let amount=null, scope=entries.length===1?(rr[0].amountScope||'单航段'):'金额口径待核';
  if(entries.length===1)amount=values[0];
  else if(scopes.size===1&&scopes.has('整票')&&values.every(v=>v!==null&&v===values[0])){amount=values[0];scope='整票计一次 · '+entries.length+'段';}
  else if(scopes.size===1&&scopes.has('分段')&&values.every(v=>v!==null)){amount=round(values.reduce((a,v)=>a+v,0));scope='分段相加 · '+entries.length+'段';}
  if(first.kind==='退票'&&amount!==null)amount=-Math.abs(amount);
  if(first.kind==='改签'){amount=null;scope='改签采购增减待核';}
  const matches=[],currentKeys=new Set(entries.map(dailyKey)),oldKeys=new Set(entries.flatMap(e=>(e.t.versions||[]).map(v=>dailyKey({...e,date:validDate(v.row.issuedDate)?v.row.issuedDate:'',ref:v.row.ticket,original:v.row.original,kind:v.row.type}))));
  for(const s of sheets)for(const x of s.system){const sk=dailyKey({company:s.company,currency:s.currency,account:x.account||s.account,kind:x.kind,ref:x.ref,date:x.date,original:x.original});if(currentKeys.has(sk)||oldKeys.has(sk)){used.add(s.id+'|'+x.id);matches.push({...s,matchedAmount:x.amount,matchedDate:x.date});}}
  const refs=[...new Set(matches.map(s=>s.period+' / '+s.id))].join('；')||'未进入对账';
  const changes=entries.flatMap(e=>(e.t.versions||[]).map((v,i)=>'原采购 '+v.row.cost+' → '+(e.t.versions[i+1]?.row.cost??e.t.row.cost)+'；'+(v.basis||e.t.row.changeReason||'依据待补')));
  if(matches.some(s=>s.matchedAmount!==amount||s.matchedDate!==first.date))changes.push('对账仍为 '+[...new Set(matches.map(s=>s.matchedDate+' / '+s.matchedAmount))].join('；'));
  const batchRefs=[...new Set(entries.map(e=>e.t.lastBatch||e.t.batch||attempts(e.t.key,e.company).find(a=>a.result.state==='更正已记录')?.batch.id||e.initial?.batch.id||'历史批次待补'))].join('；');
  const status=[entries.some(e=>e.t.versions?.length)?'更正已记录':entries.some(e=>e.initial?.result.state==='草稿待补')?'草稿待补':'已应用',...(!first.date?['交易日期待核']:[]),...(amount===null?['金额待核']:[]),...(matches.some(s=>s.matchedAmount!==amount||s.matchedDate!==first.date)?['对账引用与当前日报不同']:[])].join('；');
  result.push({...first,id:'IMPORT|'+key,view:'有效交易',cells:[first.date||'待核',first.ref+(first.original?' / '+first.original:''),first.kind,batchRefs,amount,refs,status,[...new Set(entries.map(e=>e.order+(e.group?' / '+e.group:'')))].join('；'),scope,changes.join('；')||'—']});
 }
 // 既有对账样例保留独立来源；只有公司、账户、币种、交易、票号、原票、日期一致才与日报合并。
 const legacy=new Map();
 for(const s of sheets)for(const x of s.system){if(used.has(s.id+'|'+x.id))continue;const date=validDate(x.date)?x.date:'',entry={company:s.company,account:x.account||s.account,currency:s.currency,partner:s.partner,group:x.group||'',kind:x.kind,ref:x.ref,date,original:x.original||''},key=dailyKey(entry);if(!legacy.has(key))legacy.set(key,[]);legacy.get(key).push({s,x,entry});}
 for(const [key,entries]of legacy){const {x,entry}=entries[0],same=entries.every(e=>num(e.x.amount)&&Number(e.x.amount)===Number(x.amount));result.push({...entry,id:'RECON|'+key,view:'有效交易',cells:[entry.date||'待核',x.ref+(x.original?' / '+x.original:''),x.kind,[...new Set(entries.map(e=>e.x.basis||e.s.basis))].join('；'),same?Number(x.amount):null,entries.map(e=>e.s.period+' / '+e.s.id).join('；'),same?'对账来源记录':'同交易金额不一致，待核',x.orderId||x.group||'—','已登记交易金额','—']});}
 for(const batch of batches.filter(b=>b.mode==='日报'))for(const [n,item]of batch.results.entries()){
  const r=item.row,t=transactions.find(t=>{const m=meta(t,t.row);return t.key===txKey(r)&&(!batch.company||m.company===batch.company)&&(!r.currency||m.currency===r.currency)&&(!item.order||t.order===item.order);}),m=meta(t||{order:item.order},r);if(m.source&&m.source!=='BSP')continue;
  const original=item.previous?.cost;
  result.push({...m,company:m.company||batch.company||company,currency:m.currency||r.currency||'待核',id:batch.id+'|'+n,view:'导入记录',date:validDate(r.issuedDate)?r.issuedDate:'',cells:[validDate(r.issuedDate)?r.issuedDate:'待核',r.ticket+(r.original?' / '+r.original:''),r.type,batch.id+' / '+batch.name+' / 第'+(r.sourceRow||n+2)+'行',num(r.cost)?Number(r.cost):null,'不计有效交易汇总',item.state+(item.error?'：'+item.error:''),item.order||t?.order||'未关联订单',r.amountScope||'待确认',r.changeReason?('原采购 '+(original??'见原记录')+'；'+r.changeReason):'—']});
 }
 return result;
}
function profitRows(ctx){
 const {B,C,b,c}=ctx,rows=[];
 const projectOrders=new Set(c.projects.filter(p=>!['筹备中','已取消'].includes(p.state)).flatMap(p=>p.deals.filter(d=>d.ticketOrder).map(d=>[p.company,p.currency,d.order].join('|'))));
 for(const s of b.settlements){
  const withoutProject=lines=>lines.filter(l=>!projectOrders.has([s.company,s.currency,l.orderId].join('|')));
  const version=s.versions?.at(-1),confirmed=version&&s.state!=='已作废'?B.total(withoutProject(version.lines)):null;
  const actual=s.state==='已结算'&&version?version:null,lines=withoutProject(actual?.lines||s.lines),t=B.total(lines),period=actual?actual.period:s.period;
  if(!lines.length)continue;
  const parent=s.parent?b.settlements.find(p=>p.id===s.parent&&p.company===s.company&&p.currency===s.currency):null;
  const scope=s.state==='已作废'?'已作废':s.parent&&(!parent||parent.state==='已作废'||!parent.versions?.length)?'来源待核':s.state==='已结算'?'已确认':'待确认';
  rows.push({id:s.id,date:validPeriod(period)?period+'-01':'',company:s.company,currency:s.currency,partner:s.customer,group:s.group||'',search:join(lines.map(x=>x.orderId)),scope,cells:[validPeriod(period)?period:'期间待核',s.id,s.group||s.customer,t.sale,t.cost,t.profit,confirmed?.confirmedProfit??null,s.state,s.parent?'二次结算 / '+s.parent:s.revision?'修订中，确认金额取原版本':'原结算']});
 }
 for(const p of c.projects.filter(p=>p.state!=='筹备中')){
  const v=p.settlement.versions?.at(-1),t=p.settlement.state==='已确认'&&v?v.totals:C.totals({...p,adjustments:[]}),period=p.settlement.state==='已确认'&&v?v.period:p.settlement.period;
  rows.push({id:'PROJECT|'+p.id,date:validPeriod(period)?period+'-01':'',company:p.company,currency:p.currency,partner:p.airline,group:join(p.allocations.map(a=>a.group)),search:join(p.deals.map(d=>d.order)),scope:p.state==='已取消'?'已作废':p.settlement.state==='已确认'?'已确认':'待确认',cells:[validPeriod(period)?period:'期间待核',p.id,p.name,t.sale,t.cost,t.profit,p.settlement.state==='已确认'&&v?t.profit:null,p.state==='已取消'?'已取消':p.settlement.state,'包机项目原结算']});
  // 包机已确认调整按自己的期间列增减，不能反灌原结算月份。
  if(p.state!=='已取消')for(const x of p.adjustments.filter(x=>x.state==='已确认'))rows.push({id:'PROJECT-ADJ|'+x.id,date:validPeriod(x.period)?x.period+'-01':'',company:p.company,currency:p.currency,partner:p.airline,group:'',scope:'已确认',cells:[validPeriod(x.period)?x.period:'期间待核',x.id,p.name,x.saleDelta,x.costDelta,round(x.saleDelta-x.costDelta),round(x.saleDelta-x.costDelta),x.state,'包机补充调整 / '+p.id]});
 }
 return rows;
}
const catalog={...definitions,
 platform:{name:'航司平台对账',basis:'平台交易日期',headers:['交易日','航司订单号','类型 / 原交易','对账单 / 交易号','平台金额','系统金额','差额','差异 / 处理','业务订单','结算单','付款情况'],numeric:[4,5,6],cost:true},
 overview:{name:'订单与团号全览',basis:'出团日',headers:['订单号 / 团号','客户','结算与收付','收入','成本','毛利','已收','未收','已付','未付','供应商','出团日','回团日','出票日','结算日','旅客','票号','结算单','有效变更','收付款依据'],numeric:[3,4,5,6,7,8,9],cost:true},
 changes:{name:'费用变更',basis:'变更业务日',headers:['业务日','变更单 / 订单','团号 / 客户','费用类别','旅客范围','收入增减','成本增减','原收入','变更后收入','原成本','变更后成本','承担方','变更依据','所属结算'],numeric:[5,6],cost:true},
 internal:{name:'内部供票核对',basis:'航服结算确认日',headers:['通行号','供票结算单','接收单位','航服已推送','旅游已接收','待接收差额','接收状态','航服版本及期间','旅游接收版本','接收日','原订单'],numeric:[3,4,5],cost:true},
 allocation:{name:'发票分配与更正',basis:'实际开收票日',headers:['开收日','申请单 / 发票号','业务单据','方向','往来方','蓝红字 / 原单','当前状态','已完成分配净额','申请分配额','更正与处理记录'],numeric:[7]},
 cash:{name:'收付款流水',basis:'实际到账、扣款或退回日',headers:['日期','原款单号','方向','往来方','实际金额','银行流水','关联订单 / 采购单','团号','收付记录'],numeric:[4]},
 transfer:{name:'收付款转团',basis:'转团日',headers:['转团日','转团单','类别','原款 / 流水','往来方','转出单据 / 团号','转出金额','转入单据 / 团号','转入金额','转团差额'],numeric:[6,8,9]},
 advances:{name:'预收与预付',basis:'原款到账或支付日',headers:['原款日期','原款 / 账户','类别','往来方','到账或充值','已认领或抵用','已退回','在途占用','可用余额','分配 / 流水'],numeric:[4,5,6,7,8]}
};
const axes=['出团日','回团日','出票日','结算日'];
const join=(...a)=>W.unique(a.flat()).join(' / '), show=(...a)=>join(...a)||'—';
function reportDefinition(kind,filter={}){
 const d=catalog[kind];
 if(kind==='daily')return {...d,headers:dailyHeaders,numeric:filter.dailyView==='导入记录'?[]:[4]};
 if(['overview','unsettled','balances'].includes(kind))return {...d,axes,basis:axes.includes(filter.axis)?filter.axis:axes[0]};
 return d;
}
function orderRows(kind,ctx,add){
 const {B,b}=ctx;
 for(const x of ctx.lines||W.orders(ctx)){
  const {o,l,start,end,times,group,state,dates,ar,ap,status,ids,changes}=x;
  const row=(id,cells,extra={})=>add(id,start,o.currency,o.customer,group,cells,
   {company:o.company,order:o.id,dates,scopeKey:B.scopeOf(o).key,search:join(o.id,ids,x.tickets,x.names,o.supplier,changes.map(c=>c.id)),...extra});
  const ref=show(o.id,group);
  if(kind==='balances'){
   row('AR|'+o.id,[start||'待核',ref,o.customer,'应收',l.sale,l.received,ar,status],{direction:'应收',party:o.customerId||o.customer});
   row('AP|'+o.id,[start||'待核',ref,o.supplier,'应付',l.cost,l.paid,ap,status],{direction:'应付',party:o.supplierId||o.supplier,partner:o.supplier,cost:true});
  }
  if(kind==='overview')row(o.id,[ref,o.customer,status,l.sale,l.cost,B.total([l]).profit,l.received,ar,l.paid,ap,o.supplier,start||'待核',end||'待核',join(times)||'待核',join(dates.结算日)||(x.approved?'待核':'未结算'),show(x.names),show(x.tickets),show(ids),show(changes.map(c=>c.type+' '+c.id)),show(l.receipts||[],l.payments||[],l.paymentRefs||[])]);
  if(kind==='unsettled'&&x.reasons.length){
   const voided=b.settlements.some(s=>s.company===o.company&&s.currency===o.currency&&s.state==='已作废'&&!s.parent&&s.lines.some(l=>l.orderId===o.id));
   const why=x.approved||x.reasons.includes('取消待定损')?'':state==='退回补充'?'结算退回待重提':state==='草稿'?'结算草稿未提交':voided?'原结算已作废，待重新提交':'尚未建立结算';
   row(o.id,[start||'待核',o.id,show(o.customer,group),show(x.tickets),x.unsubmittedSale,x.unsubmittedCost,show(x.reasons,why),end||'待核',join(times)||'待核',l.received,l.paid,show(ids,x.missing.map(c=>c.id))]);
  }
  if(kind==='changes'){
   let sale=W.sum([o.sale,o.service||0]),cost=num(o.cost)?Number(o.cost):null;
   for(const c of [...changes].reverse()){
    const nextSale=W.sum([sale,c.saleDelta]),nextCost=W.sum([cost,c.costDelta]);
    const names=o.people.filter(p=>c.scope?.some(t=>t.split('|')[0]===p.id)).map(p=>p.name);
    const date=W.date(c.tradeDate||c.effectiveDate||c.admDate);
    const refs=b.settlements.filter(s=>ids.includes(s.id)&&(s.versions?.at(-1)?.lines||s.lines).some(t=>t.orderId===o.id&&t.changeIds?.includes(c.id)));
    row(c.id,[date||'待核',show(c.id,o.id),show(group,o.customer),c.type,show(names.length?names:c.scope||[]),c.saleDelta,c.costDelta,sale,nextSale,cost,nextCost,c.bearer||'待核',show(c.reason,c.evidence),join(refs.map(s=>s.id+' '+s.state))||'未提'],{date,dates:null});
    sale=nextSale;cost=nextCost;
   }
  }
 }
}
function invoiceRows(kind,{a,A},add){
 for(const s of unique(a.sources,x=>x.company+'|'+x.currency+'|'+x.id)){
  const b=A.invoiceBalance(a,s.id),out=s.side==='销项',direction=out?'开票':'收票',paid=out?s.received:s.paid;
  const invoices=a.invoices.filter(i=>i.company===s.company&&i.currency===s.currency&&i.items.some(x=>x.source===s.id));
  const last=invoices.filter(i=>i.state==='已完成').map(i=>W.date(i.issuedDate)).sort().at(-1);
  const meta={company:s.company,order:s.order,cost:!out,direction};
  const diff=!num(paid)||!num(b.issued)?'待核':paid===b.issued?'款票一致':out?(b.issued>paid?'已开未收款':'已收款未开票'):(paid>b.issued?'已付款未收票':'已收票未付款');
  if(kind==='invoices')add(s.id,last||s.date,s.currency,s.partner,s.group,[s.order,s.partner,direction,b.limit,b.issued,b.pending,b.available,last||'未开收',paid,diff,b.redPending,b.excess,show(invoices.map(i=>show(i.id,i.no)))],meta);
  else for(const i of invoices){
   const d=W.date(i.issuedDate),n=W.sum(i.items.filter(x=>x.source===s.id).map(x=>x.amount));
   add(i.id+'|'+s.id,d,s.currency,s.partner,s.group,[d||'未开收',show(i.id,i.no),s.order,direction,s.partner,show(i.kind,i.original,i.reason),i.state,
    i.state==='已完成'?(i.kind==='红字'?-Math.abs(n):n):0,n,show(i.history.filter(h=>/更正|补正|红冲/.test(h.text)).map(h=>h.text))],meta);
  }
 }
}
function seatRows(ctx,add){
 const {C,I,c}=ctx,today=ctx.today||new Date().toISOString().slice(0,10);
 for(const p of c.projects)for(const fl of p.flights){
  const t=C.flightStats(p,fl),actual=fl.state==='已完成'?fl.actual:null,n=C.returnable(p,fl,today);
  const allocations=p.allocations.filter(a=>a.flight===fl.id);
  const groups=join(allocations.map(a=>a.group));
  const claimed=W.sum(allocations.filter(a=>a.group).map(a=>a.qty));
  const tickets=p.deals.filter(d=>d.ticketOrder&&allocations.some(a=>a.id===d.allocation));
  const issued=tickets.length?W.sum(tickets.map(d=>{
   const o=ctx.m?.orders.find(o=>o.id===d.order);
   return o?W.unique(o.tickets.filter(t=>t.state==='已出票').map(t=>t.personId)).length:null;
  })):null;
  const loss=p.otherCosts.filter(x=>/损失|定损|空位/.test(x.name)&&(x.flight===fl.id||!x.flight&&p.flights.length===1));
  add(p.id+'|'+fl.id,fl.date,p.currency,p.airline,groups,[fl.date,p.id+' '+p.name,fl.out+' / '+fl.back,t.qty,t.sold,issued,actual,t.empty,
   actual===null?'待承运':t.qty?round(actual/t.qty*100)+'%':'—',actual===null?'待承运':t.qty?round(t.empty/t.qty*100)+'%':'—',
   t.allocated,claimed,n,Math.max(0,t.unsold-n),0,loss.some(x=>!x.confirmed)||t.empty>0&&!loss.length?'待确认':'—',
   loss.length?W.sum(loss.filter(x=>x.confirmed).map(x=>x.amount)):t.empty>0?null:0,groups||'—',show(p.state,fl.state)],{company:p.company,exclude:['筹备中','已取消'].includes(p.state)||fl.state==='已取消'});
 }
 for(const item of ctx.inventory||I.seed()){
  if(I.linkedProject(item,c))continue;
  const {t,allowed,fixed,unresolved,pending,loss,groups}=W.seatRisk(ctx,item,today);
  add(item.id,item.date,item.currency,item.supplier,join(groups),[item.date,show(item.id,item.contractNo),item.out+' / '+item.back,t.effective,t.occupied,t.issued,null,null,
   t.effective?round(t.occupied/t.effective*100)+'%':'—','未核承运',t.allocated,t.claimed,allowed,fixed,unresolved,pending?pending+' 席待确认':'—',loss,show(groups),item.status],{company:item.company||company,exclude:['草稿','待确认','已取消'].includes(item.status)});
 }
}
function fundRows(kind,{f,F,P},add){
 function entry(o,key,date,direction,party,group,cells){
  add([direction,o.id,key].join('|'),W.date(date),o.currency,party,group,cells,{company:o.company,direction});
 }
 const claims=r=>f.claims.filter(c=>c.receipt===r.id&&c.state==='已确认').flatMap(c=>c.lines);
 const groups=lines=>join(lines.map(l=>l.group));
 if(kind==='cash'){
  const cash=(o,x,side,party,order,group,detail)=>entry(o,x.ref,x.date,side,party,group,[W.date(x.date)||'待核',o.id,side,party,x.amount,x.ref,order||'—',group||'—',detail]);
  for(const r of f.receipts.filter(r=>r.state==='已到账')){
   const lines=claims(r);
   cash(r,r,'收款',r.customer||r.payer,join(lines.map(x=>x.orderId)),groups(lines),lines.length?'已认 '+W.sum(lines.map(x=>x.amount)):'未认领');
  }
  for(const [list,side] of [[f.refunds,'退款'],[f.requests,'付款']])for(const r of list){
   const s=f.sources.find(x=>x.id===r.source),party=s?.supplier||r.customer;
   const order=join(r.source,s?.orderId,r.orderId,r.receipt),group=s?.group||f.orders.find(x=>x.id===r.orderId)?.group;
   for(const e of r.executions||[])cash(r,e,side,party,order,group,show(r.state,e.account));
   for(const e of r.returns||[])cash(r,e,'付款退回',party,order,group,e.basis);
  }
  for(const a of f.vendorAdvances||[])for(const e of a.returns)cash(a,e,'付款退回',a.supplier,a.request,e.group,'预付退回');
  for(const m of f.movements.filter(m=>m.kind==='退回银行'))cash(m,m,'付款退回',f.platforms.find(p=>p.id===m.account)?.supplier,m.account,'','平台退回银行');
 }
 if(kind==='transfer'){
  const pair=(o,id,d,party,rows)=>{
   const a=rows.find(x=>x.amount<0),b=rows.find(x=>x.amount>0),day=W.date(d),direction=o.supplier?'付款转团':'收款转团';
   const label=t=>t?show(t.source||t.orderId,t.group):'缺行';
   entry(o,id,day,direction,party,groups(rows),[day||'待核',id,direction,show(o.id,o.ref),party,label(a),a?.amount??null,label(b),b?.amount??null,W.sum([a?.amount,b?.amount])]);
  };
  for(const r of f.receipts){
   const cs=f.claims.filter(c=>c.receipt===r.id&&c.transfer&&c.state==='已确认');
   for(const id of W.unique(cs.map(c=>c.transfer))){
    const lines=cs.filter(c=>c.transfer===id);
    pair(r,id,lines[0].date||lines[0].history?.at(-1)?.time,r.customer,lines.flatMap(c=>c.lines));
   }
  }
  for(const a of f.vendorAdvances||[])for(const e of unique(a.entries.filter(e=>['转入','转出'].includes(e.kind)),e=>e.id))
   pair(a,e.id,e.date,a.supplier,a.entries.filter(x=>x.id===e.id));
 }
 if(kind==='advances'){
  for(const acc of F.advanceAccounts(f))for(const t of acc.receipts){
   const r=t.receipt,g=groups(claims(r));
   entry(r,r.ref,r.date,'客户预收',r.customer,g,[r.date,show(r.id,r.ref),'客户预收',r.customer,t.incoming,t.applied,t.refunded,round(t.claimPending+t.refundPending),t.available,show(g,claims(r).map(l=>l.orderId))]);
  }
  for(const a of f.vendorAdvances||[]){
   const v=P.balance(f,a),day=f.requests.find(s=>s.id===a.request)?.executions?.find(e=>e.ref===a.ref)?.date;
   entry(a,a.ref,day,'供应商预付',a.supplier,groups(a.entries),[day||'待核',show(a.id,a.ref),'供应商预付',a.supplier,a.amount,v.applied,v.returned,v.held,v.available,show(a.request,v.groups.filter(g=>g.assigned).map(g=>g.s.group+' '+g.assigned))]);
  }
  for(const p of f.platforms){
   const v=P.platform(f,p);
   entry(p,p.id,'','平台余额',p.supplier,'',['账户余额',show(p.id,p.name),'平台余额',p.supplier,v.charged,v.net,v.bank,p.frozen||0,round(v.ending-(p.frozen||0)),'期初 '+p.opening+'，扣款 '+v.deducted+'，退回余额 '+v.refund]);
  }
 }
}
function checks(kind,ctx,add){
 if(kind==='platform')for(const s of ctx.r.sheets.filter(x=>x.kind==='平台订单'))for(const l of ctx.R.rows(s)){
  const x=l.external||l.systems[0],all=[l.external,...l.systems].filter(Boolean),values=k=>join(all.map(x=>x[k]));
  const funds=['充值','退回银行'].includes(x.kind);
  const settlement=l.resolution?.settlement||join(l.systems.map(y=>y.settlement))||(!l.systems.length?'缺系统行':x.kind==='出票'?'未提结算':'待核退票');
  add(s.id+'|'+l.id,x.date,s.currency,s.partner,values('group'),[x.date,funds?'不适用':values('airlineOrder')||'待核',show(x.kind,x.original),show(s.id,values('ref')),l.externalAmount,l.systemAmount,l.delta,
   show(l.issue,l.resolution?.result),funds?'不适用':values('orderId')||'待匹配',funds?'不适用':settlement,
   funds?'平台资金':x.kind==='退票'?(l.systems.length?'退回平台余额':'待核退款'):l.systems.length?show(l.systems.map(t=>t.paid===true?'已付':t.paid===false?'未付':t.paid)):'待核'],{company:s.company});
 }
 if(kind==='internal')for(const {s,src,v} of W.internal(ctx)){
  const versions=parts=>show((parts||[]).map(t=>t.id+' V'+t.version+' '+t.period+' '+t.amount));
  const dates=W.unique((src.parts||[]).map(t=>W.date(t.at))).sort();
  add(s.id,dates.at(-1)||'',s.currency,s.customer,s.group,[s.group,s.id,s.customer,src.ready?src.amount:null,v.amount,v.delta,v.state,versions(src.parts),versions(v.accepted?.parts),W.date(v.history.find(x=>x.decision==='接收')?.at)||'—',show(s.lines.map(t=>t.orderId))],{company:s.company});
 }
}

function build(kind,ctx){const {B,F,R,f,r}=ctx;const rows=[];const add=(id,date,currency,partner,group,cells,extra={})=>rows.push({id,date,company,currency,partner,group,cells,...extra});
 if(kind==='daily')rows.push(...dailyRows(ctx));
 if(kind==='bsp')for(const s of r.sheets.filter(x=>x.kind==='BSP账单'))for(const l of R.rows(s)){const x=l.external||l.systems[0];add(s.id+'|'+l.id,x.date,s.currency,s.partner,x.group,[x.date,s.period+' / '+s.id,x.ref,x.kind,l.externalAmount,l.systemAmount,l.delta,l.issue],{company:s.company});}
 if(kind==='profit')rows.push(...profitRows(ctx));
 if(['balances','overview','unsettled','changes'].includes(kind))orderRows(kind,ctx,add);
 if(kind==='overdue')for(const p of W.plans({...ctx,lines:ctx.lines||[]})){
  add(p.id,p.date,p.currency,p.partner,p.group,[p.date||'待核',p.order,show(p.partner,p.group),p.amount,p.paid,p.balance,null,p.basis,p.direction,'待核'],
   {company:p.company,direction:p.direction,order:p.order,cost:p.direction==='应付'});
 }
 // 资金页留存的历史收款单也有应收。已关联客票订单按订单算一次。
 if(kind==='balances'&&ctx.lines)for(const o of f.orders){
  if(!F.collectible(o)||o.state==='已作废'||ctx.lines.some(x=>x.o.id===o.id&&x.o.company===o.company&&x.o.currency===o.currency))continue;
  const amount=F.sale(o),paid=F.received(f,o),day=W.date(o.start||o.departureDate);
  add('AR|'+o.id,day,o.currency,o.customer,o.group,[day||'待核',show(o.id,o.group),o.customer,'应收',amount,paid,round(amount-paid),'票款记录'],
   {order:o.id,company:o.company,party:o.customerId||o.customer,direction:'应收',scopeKey:B.scopeOf(o).key,dates:{出团日:[day],回团日:[W.date(o.end||o.returnDate)],出票日:[],结算日:[]}});
 }
 if(['invoices','allocation'].includes(kind))invoiceRows(kind,ctx,add);
 if(kind==='seats')seatRows(ctx,add);
 if(['advances','cash','transfer'].includes(kind))fundRows(kind,ctx,add);
 if(['platform','internal'].includes(kind))checks(kind,ctx,add);
 return unique(rows,x=>[x.company,x.currency,x.id].join('|'));
}
function query(kind,rows,filter,role='manager'){const d=reportDefinition(kind,filter);if(!d)throw Error('报表类型不存在');const roleCompany=role==='other'?'上海凯撒旅游':company;if(filter.from&&filter.to&&filter.from>filter.to)throw Error('起始日期不能晚于结束日期');for(const [key,label]of [['from','起始日期'],['to','结束日期'],['asOf','截止日期']])if(filter[key]&&(!/^\d{4}-\d{2}-\d{2}$/.test(filter[key])||!Number.isFinite(Date.parse(filter[key]))||new Date(filter[key]).toISOString().slice(0,10)!==filter[key]))throw Error(label+'无效');const scoped=rows.map(row=>{
  if(!row.dates)return row;
  const dates=row.dates[d.basis].filter(validDate);
  const date=dates.find(t=>(!filter.from||t>=filter.from)&&(!filter.to||t<=filter.to)&&(kind!=='unsettled'||!filter.asOf||t<=filter.asOf));
  return {...row,date:date||dates[0]||''};
 }).filter(x=>(role==='superadmin'||x.company===roleCompany)&&(!filter.company||x.company===filter.company)&&(!filter.currency||x.currency===filter.currency)&&(!filter.q||[x.id,x.partner,x.group,x.search,...x.cells].join(' ').includes(filter.q))&&(!filter.group||(x.group||'').includes(filter.group))&&(!filter.direction||x.direction===filter.direction)&&(!filter.margin||kind!=='profit'||num(x.cells[5])&&x.cells[5]<0)&&(role!=='sales'||!d.cost&&!x.cost&&x.order==='HF20261017001')&&role!=='admin'&&(kind!=='daily'||x.view===(filter.dailyView||'有效交易'))&&(kind!=='profit'||(filter.profitScope&&filter.profitScope!=='全部有效'?x.scope===filter.profitScope:!['已作废','来源待核'].includes(x.scope))));
 const missingDates=scoped.filter(x=>!validDate(x.date)).length;
 const rs=scoped.filter(x=>(kind!=='unsettled'||!filter.asOf||!x.date||x.date<=filter.asOf)&&(!filter.dateState||filter.dateState==='全部日期'||(filter.dateState==='日期待核'?!validDate(x.date):validDate(x.date)))&&(!(filter.from||filter.to)||validDate(x.date))&&(!filter.from||x.date>=filter.from)&&(!filter.to||x.date<=filter.to)).map(x=>({...x,cells:x.cells.slice()}));
 let result=rs;
 if(kind==='overdue'){
  const day=filter.asOf||new Date().toISOString().slice(0,10);
  const aging=filter.aging||'已逾期';
  result=rs.filter(x=>{
   const days=validDate(x.date)?Math.floor((Date.parse(day)-Date.parse(x.date))/86400000):null;
   x.days=days;
   x.cells[6]=days===null?null:Math.max(0,days);
   x.cells[9]=!num(x.cells[5])?'余额待核':x.cells[5]===0?'已结清':days===null?'到期日待核':days>0?'已逾期':days===0?'当日到期':'未到期';
   return aging==='全部计划'||aging===x.cells[9];
  });
  if(filter.summary==='按客户供应商'){
   const grouped=new Map();
   for(const x of result){
    const key=[x.company,x.currency,x.direction,x.party||x.partner].join('|');
    if(!grouped.has(key))grouped.set(key,[]);
    grouped.get(key).push(x);
   }
   result=[...grouped].map(([id,list])=>{
    const x=list[0],sum=i=>W.sum(list.map(r=>r.cells[i])),days=list.map(r=>r.cells[6]).filter(num);
    return {...x,id,cells:['查询范围',list.length+' 个节点',x.partner,sum(3),sum(4),sum(5),days.length?Math.max(...days):null,'最长逾期天数',x.direction,aging]};
   });
  }
 }
 if(kind==='balances'&&filter.summary&&filter.summary!=='明细'){const groups=new Map();for(const row of result){const label=filter.summary==='按团号'?(row.group||'无团号'):row.partner,key=[row.company,row.currency,row.direction,filter.summary==='按团号'?(row.scopeKey||label):(row.party||label)].join('|');let item=groups.get(key);if(!item){item={...row,id:key,partner:label,cells:['查询范围','',label,row.direction,0,0,0,'汇总'],count:0};groups.set(key,item);}item.count++;for(const n of [4,5,6])item.cells[n]=num(item.cells[n])&&num(row.cells[n])?round(item.cells[n]+Number(row.cells[n])):null;item.cells[1]=item.count+' 笔单据'+(filter.summary==='按团号'&&row.group&&row.direction==='应收'?' / '+row.partner:'');}result=[...groups.values()];}
 const groups=new Map();
 for(const x of result.filter(x=>!x.exclude&&!['已作废','来源待核'].includes(x.scope)&&x.view!=='导入记录')){
  const key=[x.company,x.currency,x.direction,x.scope].filter(Boolean).join(" / ");
  if(!groups.has(key))groups.set(key,{key,currency:x.currency,values:Object.fromEntries(d.numeric.map(n=>[n,{value:0,missing:0,count:0}]))});
  const t=groups.get(key).values;
  for(const n of d.numeric){
   if(num(x.cells[n])){t[n].count++;t[n].value=round(t[n].value+Number(x.cells[n]));}
   else t[n].missing++;
  }
 }
 const subtotals=[...groups.values()];
 const totals={};
 for(const x of subtotals){
  const key=subtotals.some(y=>y!==x&&x.currency===y.currency)?x.key:x.currency;
  totals[key]=x.values;
 }
 if(kind==='profit')for(const currency of W.unique(subtotals.map(t=>t.currency))){
  const scope=result.filter(r=>r.currency===currency&&!['已作废','来源待核'].includes(r.scope));
  if(!totals[currency]&&new Set(scope.map(r=>r.company)).size===1)totals[currency]=Object.fromEntries(d.numeric.map(n=>{
   const parts=subtotals.filter(t=>t.currency===currency).map(t=>t.values[n]);
   return [n,{value:W.sum(parts.map(t=>t.value)),missing:W.sum(parts.map(t=>t.missing))}];
  }));
 }
 return {kind,headers:['公司','币种',...d.headers],rows:result,totals,subtotals,filter:{...filter},role,basis:d.basis,missingDates};
}
function csv(result){const cell=x=>{let s=String(x??'待核');if(/^[=+@\t\r-]/.test(s)&&!/^-[\d.]+$/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};const rows=[['航服只读查询',catalog[result.kind].name,'日期口径',result.basis],['查询条件',JSON.stringify(result.filter),'分组合计',...result.subtotals.map(t=>t.key+' '+Object.entries(t.values).map(([i,v])=>result.headers[2+Number(i)]+' '+(v.count?v.value:'待核')+(v.missing?'（待核 '+v.missing+'）':'')).join('、'))],result.headers,...result.rows.map(x=>[x.company,x.currency,...x.cells])];return '\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n');}
return {company,definitions,catalog,num,round,unique,validDate,validPeriod,reportDefinition,dailyRows,profitRows,build,query,csv};
});
