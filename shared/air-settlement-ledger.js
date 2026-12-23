/* 业务结算读取订单、日报与收付，批量送审沿用每份原单的核对和审批流程。原单审批金额由 AirBusiness 独立保留。 */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./air-business-model'),require('./air-funds-model'),require('./air-orders-model'));
 else root.AirSettlementLedger=factory(root.AirBusiness,root.AirFunds,root.AirOrders);
})(typeof window==='undefined'?globalThis:window,function(B,F,M){
 'use strict';
 const distinct=values=>[...new Set(values.filter(Boolean))];
 const total=rows=>B.total(rows);
 const sum=values=>B.round(values.reduce((n,v)=>n+Number(v||0),0));
 function examples(db){
  const sample=db.orders.find(x=>x.id==='HF20261017S03');if(!sample)return;
  const samples=[
   ['WT01','环游同行旅行社','委托-1216',6000,5600,0],
   ['WT02','环游同行旅行社','委托-1216',3000,2750,0],
   ['WT03','远行同业旅行社','委托-1216',4500,4200,0],
   ['PAY','华远科技有限公司','',3200,2900,1200],
   ['CANCEL','张建国','',2400,2100,0]
  ];
  samples.forEach(([key,customer,externalGroup,sale,cost,paid],i)=>{
   const id='HFS08-'+key;if(db.orders.some(o=>o.id===id))return;
   const o={...B.copy(sample),id,customer,customerType:externalGroup?'同行':key==='PAY'?'企业':'散客',type:externalGroup?'团队票':'BSP散票',
    externalGroup,group:'',productName:externalGroup?'法兰克福商务团':'单项供票',department:'票务部',tradeDate:'2026-12-08',returnDate:'2026-12-22',
    costBasis:'航司确认单 '+id,priceBasis:'供票确认 '+id,sale,cost,paid,received:0,operator:'孙丽'};
   o.legs[0].date='2026-12-16';o.people[0].name=['王敏','周岚','赵宁','张明','张建国'][i];
   o.people[0].docNo='DEMO-'+id;
   o.tickets[0]={...o.tickets[0],ticket:'999801216000'+i,airlineNo:'CA-'+id};
   if(['WT01','WT02'].includes(key))Object.assign(o,{terms:'月结',contract:'HY-2026-12',billingPeriod:'2026-12',dueDate:'2027-01-15'});
   if(key==='PAY')Object.assign(o,{state:'待出票',tickets:[{...o.tickets[0],ticket:'',state:'未出票'}]});
   if(key==='CANCEL')Object.assign(o,{state:'已取消',tickets:[],cancellation:{group:'',sale:500,cost:400,state:'已确认',basis:'航司取消确认 QX-1216'}});
   db.orders.push(o);
  });
  // 付款演示已存在的国航团单。补足原委托资料，扣款及退回仍取原流水。
  const funds=F.load({readOnly:true});
  const order=funds.orders.find(o=>o.id==='HFPT10-01'&&o.platformAccount==='P10');
  if(order&&!db.orders.some(o=>o.id===order.id)){
   const debit=funds.movements.find(m=>m.orderId===order.id&&m.kind==='扣款');
   const refund=debit&&funds.movements.find(m=>m.original===debit.id&&m.kind==='退款回余额');
   if(refund)db.orders.push({...B.copy(order),externalGroup:order.group,type:'团队票',customerType:'同行',productName:'国航团队供票',
    tradeDate:debit.date,department:'票务部',priceBasis:'供票确认 '+order.group,costBasis:debit.ref+' / '+refund.ref,costConfirmed:true,
    people:[{id:'PT10',name:'陈安',docNo:'DEMO-PT10'}],legs:[{id:'L1',date:debit.date,flight:'CA931',from:'PEK',to:'FRA'}],
    tickets:[{personId:'PT10',legId:'L1',ticket:'9998012180010',pnr:'PTDEMO',airlineNo:debit.airlineOrder,state:'已出票'}]});
  }
  // 已结订单后来有费用减免，便于从原单核对二次结算。
  const late=db.orders.find(o=>o.id==='HF20261018F10');
  if(late&&!db.settlements.some(s=>s.lines.some(l=>l.orderId===late.id))&&db.changes.some(c=>c.effective&&c.orderId===late.id)){
   const line=B.lineFrom({...db,changes:[]},late),k=B.scopeOf(late),at='2026/10/17 16:00';
   db.settlements.push({id:'HFJS20261017010',customer:late.customer,company:late.company,currency:late.currency,scopeKey:k.key,
    unit:k.unit,internal:false,receiver:'',group:'',kind:'原结算',parent:'',period:'2026-10',policy:'normal',state:'已结算',applicant:'ticket',
    lines:[line],versions:[{version:1,lines:[B.copy(line)],totals:B.total([line]),period:'2026-10',at,by:'航服财务',note:'原供票确认（演示）'}],
    history:[{time:at,who:'航服财务',text:'原供票结算完成（演示）'}],closed:false,pushed:false,revision:false,note:''});
  }
 }
 function sync(db,data){
  for(const raw of data.orders){
   const old=db.orders.find(o=>o.id===raw.id);
   if(raw.company!==B.company&&!old)continue;
   const o=M.withDailyCosts(data,raw);
   if(old){
    o.paid??=old.paid;
    if(B.number(o.cost)&&Number(old.cost)===Number(o.cost)&&o.currency===old.currency&&o.supplier===old.supplier&&
      (!o.costBasis||o.costBasis===old.costBasis)&&old.costBasis!==old.priceBasis){
     o.costConfirmed??=old.costConfirmed;
     o.costBasis||=old.costBasis;
    }
    db.orders[db.orders.indexOf(old)]=o;
   }else db.orders.push(o);
  }
 }
 function context(db,data=M.load(),funds=F.load()){
  sync(db,data);
  for(const s of db.settlements)B.syncEvidence(db,s);
  F.syncOrders(funds,db.orders,db);
  const used=new Set(db.settlements.filter(s=>s.state!=='已作废').flatMap(s=>s.lines.flatMap(l=>l.changeIds||[])));
  return {db,data,funds,used};
 }
 function orderFunds(ctx,o){
  const f=ctx.funds,match=x=>x.orderId===o.id&&(!x.company||x.company===o.company)&&(!x.currency||x.currency===o.currency);
  const scoped=x=>x.company===o.company&&x.currency===o.currency;
  const documents=(f.sources||[]).filter(s=>scoped(s)&&s.confirmations?.some(c=>c.orderIds.includes(o.id)));
  const sources=(f.sources||[]).filter(match),movements=(f.movements||[]).filter(x=>match(x)&&['扣款','退款回余额'].includes(x.kind));
  const claims=(f.claims||[]).filter(x=>x.state==='已确认'&&x.lines.some(l=>l.orderId===o.id));
  return {sources,documents,claims,movements};
 }
 function payment(ctx,o){
  const f=ctx.funds,{sources,documents,claims,movements}=orderFunds(ctx,o);
  const perOrder=c=>c.orderIds.length===1&&c.orderIds[0]===o.id;
  const allocated=documents.flatMap(s=>F.confirmationBalance(f,s).filter(perOrder));
  const cash=sources.filter(x=>!x.changeId),change=sources.filter(x=>x.changeId);
  const offset=sum(movements.map(x=>x.kind==='扣款'?x.amount:-x.amount));
  const paidBySource=rows=>sum(rows.map(x=>F.sourceBalance(f,x).paid));
  // 多订单共用一张确认单时保留回单，只对归属明确的款项计逐单实付。
  const linked=sum(allocated.map(c=>c.paid-(c.openingPaid||0)));
  const original=(cash.length?paidBySource(cash):Number(o.paid||0))+linked+offset;
  const slips=[...sources,...documents].flatMap(s=>F.paymentSlips(f,s).filter(e=>!s.confirmations||
   e.parts.some(l=>s.confirmations.some(c=>c.id===l.id&&c.orderIds.includes(o.id)))));
  const other=ctx.db.changes.filter(c=>c.effective&&c.orderId===o.id&&!change.some(x=>x.changeId===c.id)&&!movements.some(x=>x.changeId===c.id));
  // 同一笔退改银行退回也会冲减原付款。变更结果与原回单同时存在时只扣一次。
  const returns=f.requests.filter(r=>sources.some(x=>x.id===r.source)).flatMap(r=>r.returns||[]);
  const paid=B.round(original+paidBySource(change)+sum(other.map(c=>{
   if(!c.supplier?.ledgerManaged)return c.supplier?.state==='成功'?c.supplier.amount??c.costDelta:0;
   return Number(c.supplier.settled||0)+sum(returns.filter(a=>a.changeId===c.id).map(a=>a.amount));
  })));
  const order=f.orders.find(x=>x.id===o.id);
  const advance=sum(claims.filter(x=>x.advanceBatch||x.kind==='预收核销').flatMap(x=>x.lines.filter(l=>l.orderId===o.id).map(l=>l.amount)));
  return {paid,received:order?F.received(f,order):B.effect(ctx.db,o).received,advance,offset,
   paymentRefs:distinct(slips.map(e=>e.ref)),receipts:distinct(claims.map(x=>x.receipt)),payments:distinct([...slips.map(e=>e.request),...(f.requests||[]).filter(r=>sources.some(x=>x.id===r.source)&&F.executed(r)>0).map(r=>r.id),...movements.map(x=>x.id)])};
 }
 // 按原认款和付款分配查凭据。整笔回单金额仅作参照，不能分摊的部分不计入本单。
 function cashDetails(ctx,s,line){
  const f=ctx.funds,o=B.order(ctx.db,line.orderId),receipts=[],payments=[];
  const changes=ctx.db.changes.filter(c=>c.effective&&c.orderId===o.id&&(!s.parent||line.changeIds.includes(c.id)));
  const add=(rows,kind,amount,d,ref,state,whole,party)=>{
   rows.push({orderId:o.id,kind,amount,ref,state,date:d.date||'',whole,party:party||(rows===receipts?o.customer:o.supplier)});
  };
  const {sources,documents,claims,movements}=orderFunds(ctx,o);
  const relevant=id=>!s.parent||line.changeIds.includes(id);
  for(const c of claims){
   const ticket=f.receipts.find(x=>x.id===c.receipt)||{};
   const link=f.links.find(x=>x.id===(c.collectionId||ticket.collectionId));
   if(!relevant(c.changeId||link?.changeId))continue;
   const share=sum(c.lines.filter(l=>l.orderId===o.id).map(l=>l.amount));
   add(receipts,c.advanceBatch||c.kind==='预收核销'?'预收核销':share<0?'转出':'收款',share,ticket,
    distinct([c.receipt,ticket.ref,c.advanceBatch]).join(' · '),c.state,ticket.amount,ticket.payer);
  }
  for(const r of f.refunds.filter(r=>r.orderId===o.id&&relevant(r.changeId)&&F.executed(r)>0)){
   for(const e of r.executions?.length?r.executions:[{...r,amount:F.executed(r)}])
    add(receipts,'退款',-e.amount,e,distinct([r.id,e.ref]).join(' · '),'已退回');
  }
  for(const m of movements.filter(m=>relevant(m.changeId)))
   add(payments,'平台'+m.kind,m.kind==='扣款'?m.amount:-m.amount,m,distinct([m.id,m.ref,m.airlineOrder]).join(' · '),'已入账');
  for(const src of new Set([...sources,...documents])){
   const direct=!src.confirmations;
   const belongs=p=>direct||src.confirmations.some(c=>c.id===p.id&&c.orderIds.includes(o.id));
   const allocated=parts=>sum(parts.filter(p=>direct||src.confirmations.some(c=>c.id===p.id&&c.orderIds.length===1&&c.orderIds[0]===o.id)).map(p=>p.amount));
   const slips=F.paymentSlips(f,src);
   for(const r of f.requests.filter(r=>r.source===src.id&&F.executed(r)>0)){
    const paid=F.executed(r);
    const entries=r.executions?.length?slips.filter(e=>e.request===r.id):[{...r,amount:paid,parts:F.paymentParts(r,0,paid)}];
    if(relevant(r.changeId||src.changeId))for(const e of entries){
     if(!e.parts.some(belongs))continue;
     const share=allocated(e.parts);
     add(payments,r.kind||'付款',share||null,e,distinct([r.id,e.ref]).join(' · '),!share?'合付未分单':e.cleared?'已核销':'已付',e.amount,src.supplier);
    }
    // 确认单的退回按原付款分配从末笔扣回，尚未复核的退回不改变该单实付。
    let end=paid;
    for(const a of r.returns||[]){
     if(!direct&&!a.reviewed)continue;
     const start=B.round(end-a.amount),parts=F.paymentParts(r,start,end);end=start;
     if(!relevant(a.changeId||r.changeId||src.changeId)||!parts.some(belongs))continue;
     const share=allocated(parts);
     add(payments,'付款退回',-share||null,a,distinct([r.id,a.ref]).join(' · '),share?'已退回':'合付未分单',a.amount,src.supplier);
    }
   }
   if(!s.parent)for(const a of f.vendorAdvances||[])for(const u of a.uses.filter(u=>u.source===src.id&&u.state==='已抵用'))
    add(payments,'预付抵用',null,{date:u.confirmed||u.date},distinct([a.id,u.id]).join(' · '),'不重复计实付',u.amount,a.supplier);
  }
  for(const c of changes){
   for(const x of (f.changeActions||[]).filter(x=>x.changeId===c.id&&x.state==='成功'&&['冲减未收','冲减未付','BSP账期抵扣'].includes(x.kind)))
    add(x.side==='customer'?receipts:payments,x.kind,null,x,distinct([x.id,x.ref]).join(' · '),'非现金抵扣',x.amount);
   for(const [side,rows,delta] of [['customer',receipts,c.saleDelta],['supplier',payments,c.costDelta]]){
    const v=c[side];
    if(!s.parent&&side==='supplier'&&[...sources,...movements].some(x=>x.changeId===c.id))continue;
    const prior=v.ledgerManaged?v.legacySettled:v.state==='成功'?v.amount??delta:0;
    if(prior)add(rows,side==='customer'?(prior<0?'客户退款':'客户补收'):(prior<0?'供应商退回':'供应商补付'),
     prior,{},distinct([c.id,!v.ledgerManaged&&v.ref]).join(' · '),'已完成');
   }
  }
  // 保留原单上只有汇总金额的部分，不能把余额伪造成新回单。
  for(const [rows,actual] of [[receipts,line.received],[payments,line.paid]]){
   const rest=B.round(actual-sum(rows.map(x=>x.amount)));
   if(rest)add(rows,s.parent?'调整款项':'原单'+(rows===receipts?'已收':'已付'),rest,{},s.parent?line.changeIds.join('、'):'','未关联逐笔凭据');
  }
  return {receipts,payments};
 }
 function live(ctx,line){
  const o=B.order(ctx.db,line.orderId);
  const current=payment(ctx,o);
  if(!line.ticketRows)return {...line,...current};
  // 逐批分配订单实付、实收，后续付款也按送审先后补足各批余额。
  const earlier=ctx.db.settlements.filter(s=>!s.parent&&s.state!=='已作废').slice().reverse()
   .flatMap(s=>B.visibleLines(s)).filter(l=>l.orderId===line.orderId);
  const at=earlier.findIndex(l=>l.ticketRows?.some(t=>t.keys.some(k=>line.ticketRows.some(r=>r.keys.includes(k)))));
  const portion=(n,key)=>Math.max(0,Math.min(line[key],B.round(n-sum(earlier.slice(0,Math.max(0,at)).map(l=>l[key])))));
  return {...line,...current,paid:portion(current.paid,'cost'),received:portion(current.received,'sale'),
    advance:portion(current.advance,'sale'),offset:portion(current.offset,'cost')};
 }
 function current(ctx,s){
  const lines=B.visibleLines(s).map(l=>s.kind==='调整'?l:live(ctx,l));
  return {...total(lines),lines,advance:sum(lines.map(l=>l.advance)),offset:sum(lines.map(l=>l.offset))};
 }
 // 按订单核对业务依据、结算金额及当前款项。已审调整只加金额，原订单收付已经包含退改。
 function alignment(ctx,s){
  const {db}=ctx,original=current(ctx,s);
  const supplements=s.parent||s.revision||!s.versions.length?[]:db.settlements.filter(x=>x.parent===s.id&&x.state!=='已作废'&&x.versions.length);
  const additions=supplements.flatMap(x=>x.versions.at(-1).lines);
  const difference=(a,b)=>B.number(a)&&B.number(b)?B.round(a-b):null;
  const lines=original.lines.map(l=>{
   const more=additions.filter(a=>a.orderId===l.orderId);
   const combined=total([l,...more]);
   const entry={...l,sale:combined.sale,cost:combined.cost,changeIds:[...(l.changeIds||[]),...more.flatMap(a=>a.changeIds||[])]};
   // 二次结算单只比本次增减，不能拿整张票的价款和一次退费比较。
   let basis;
   if(s.parent){
    const c=db.changes.find(x=>x.id===l.changeIds?.[0]&&x.orderId===l.orderId&&x.effective);
    basis={sale:c?.saleDelta??null,cost:c?.costDelta??null};
    if(c){
     const cash=(part,amount)=>part.ledgerManaged?Number(part.settled||0):part.state==='成功'?Number(part.amount??amount):0;
     entry.received=cash(c.customer,c.saleDelta);entry.paid=cash(c.supplier,c.costDelta);
    }
   }else if(l.ticketRows)basis={sale:combined.sale,cost:combined.cost};
   else basis=B.lineFrom(db,B.order(db,l.orderId));
   const pending=s.parent||l.cancellation?[]:db.changes.filter(c=>c.effective&&c.orderId===l.orderId&&
    (c.saleDelta||c.costDelta)&&!entry.changeIds.includes(c.id)&&(!l.ticketRows||!c.scope?.length||l.ticketRows.some(t=>t.keys.some(k=>c.scope.includes(k)))));
   if(l.ticketRows){
    basis.sale=B.round(basis.sale+sum(pending.map(c=>c.saleDelta)));
    basis.cost=B.round(basis.cost+sum(pending.map(c=>c.costDelta)));
   }
   const pendingSale=sum(pending.map(c=>c.saleDelta)),pendingCost=sum(pending.map(c=>c.costDelta));
   const changed=(value,extra,base)=>B.number(value)&&B.number(base)&&B.round(value+extra)!==base;
   return {...entry,basisSale:basis.sale,basisCost:basis.cost,pendingCount:pending.length,pendingSale,pendingCost,
    saleChanged:changed(entry.sale,pendingSale,basis.sale),costChanged:changed(entry.cost,pendingCost,basis.cost)};
  });
  const amounts=total(lines);
  const side=(key,source,cash,extra)=>{
   const base=lines.every(l=>B.number(l[source]))?sum(lines.map(l=>l[source])):null;
   const value=amounts[key],actual=amounts[cash],pending=sum(lines.map(l=>l[extra]));
   // 调整生效后即会有退款、补款。核余款时包含这些增减，原已审金额保持不动。
   const expected=B.number(value)?B.round(value+pending):null;
   return {base,value,actual,pending,expected,delta:difference(expected,base),balance:difference(expected,actual),
    changed:lines.filter(l=>l[key+'Changed']).length};
  };
  return {...original,...amounts,lines,adjustments:supplements.length,
   pendingCount:sum(lines.map(l=>l.pendingCount)),differences:lines.filter(l=>l.saleChanged||l.costChanged),
   income:side('sale','basisSale','received','pendingSale'),purchase:side('cost','basisCost','paid','pendingCost')};
 }
 function updateCash(ctx,s){
  if(s.kind==='调整'||!['草稿','退回补充','审核中'].includes(s.state))return;
  for(const line of s.lines)Object.assign(line,live(ctx,line));
 }
 function fees(db,line,adjustment=false){
  const changes=(line.changeIds||[]).map(id=>db.changes.find(c=>c.id===id&&c.effective)).filter(Boolean);
  const voided=changes.filter(c=>c.type==='废票'&&!adjustment);
  const rows=changes.filter(c=>!voided.includes(c)&&(c.saleDelta||c.costDelta)).map(c=>({type:({'改签':'换开','联运差价':'联运','ADM':'航司补收（ADM）'})[c.type]||c.type,sale:c.saleDelta,cost:c.costDelta,basis:c.id+' · '+c.evidence}));
  const o=B.order(db,line.orderId);
  const base=k=>B.number(line[k])?B.round(line[k]-sum(rows.map(x=>x[k]))):null;
  const basis=[line.basis,...voided.map(c=>c.id+' · '+c.evidence)].filter(Boolean).join(' / ');
  const type=line.cancellation||o.state==='已取消'?'取消定损':voided.length?(base('sale')||base('cost')?'出票（已扣废票）':'废票（不计金额）'):'出票';
  const service=Number(line.service??o.service),sale=base('sale');
  if(!adjustment&&type==='出票'&&service>0&&B.number(sale)&&sale>=service){
   return [{type,sale:B.round(sale-service),cost:base('cost'),basis},
    {type:'服务费',sale:service,cost:0,basis:o.priceBasis||'原单服务费'},...rows];
  }
  return [{type,sale,cost:base('cost'),basis},...rows];
 }
 function orderDates(ctx,o){
  const dates=B.dates(o),request=ctx.data.teamRequests?.find(x=>B.scopeOf(x).key===B.scopeOf(o).key);
  if(request){dates.start=request.start||dates.start;dates.end=request.end||dates.end;}
  const added=ctx.data.transactions.filter(t=>t.order===o.id).map(t=>t.row.issuedDate);
  dates.trade=distinct([...dates.trade,...added,...ctx.db.changes.filter(c=>c.orderId===o.id&&c.effective).map(c=>c.admDate||c.effectiveDate)]).sort();
  return dates;
 }
 function costGap(l){
  if(l.dailyCost&&!l.dailyReviewed)return '日报待核';
  if(!B.number(l.cost))return '缺成本金额';
  if(!l.basis?.trim())return '缺采购依据';
  return l.confirmed?'':'成本未确认';
 }
 function paymentTerms(o){
  if(o.customerType==='内部')return '内部往来';
  if(F.monthly(o))return '月结';
  if(o.installments?.length)return '分次收款';
  return o.clientTerms?.terms||o.terms||'';
 }
 function ticketProgress(db,o){
  if(o.state==='已取消')return '取消定损';
  const states=B.ticketOrder(db,o).tickets.map(t=>B.currentTicket(db,o,t).state);
  if(!states.length)return o.state==='已作废'?'已废票':'待出票';
  const count=state=>states.filter(x=>x===state).length;
  if(count('已退票'))return count('已退票')===states.length?'已退票':'部分退票';
  if(count('已废票'))return count('已废票')===states.length?'已废票':'部分废票';
  return count('已出票')===states.length?'已出票':count('已出票')?'部分出票':'待出票';
 }
 function adjustmentName(c){
  if(['退票','减员','废票'].includes(c.type))return c.type+'调减';
  if(c.type==='ADM')return '航司补收';
  if(c.saleDelta>0&&c.costDelta>=0)return '补收';
  if(c.saleDelta<0&&c.costDelta<=0)return '费用调减';
  return '其他调整';
 }
 function rollup(ctx,orders,s){
  const dates=orders.map(o=>orderDates(ctx,o));
  const pending=ctx.db.changes.filter(c=>c.effective&&(c.saleDelta||c.costDelta)&&orders.some(o=>o.id===c.orderId)&&!ctx.used.has(c.id));
  const orderLines=orders.map(o=>live(ctx,B.lineFrom(ctx.db,o)));
  const ids=orders.map(o=>o.id),first=orders[0],scope=B.scopeOf(first);
  const late=s?.state==='已结算'&&!s.revision&&(pending.length||orders.some(o=>!s.lines.some(l=>l.orderId===o.id)));
  const state=late?'已结后新增':s?.state||'未提';
  const included=s?B.visibleLines(s):[];
  const currentLines=orderLines.map(l=>included.find(x=>x.orderId===l.orderId)||l);
  const gaps=distinct(currentLines.map(costGap));
  const reason=distinct([scope.internal&&!scope.ref?'缺通行号':'',scope.unit==='外部委托团'&&!scope.ref?'缺委托团号':'',
   ...gaps,currentLines.some(l=>!B.number(l.sale))?'缺销售金额':'',...orders.flatMap((o,i)=>[
   ticketProgress(ctx.db,o),
   o.state==='已取消'&&o.cancellation?.state!=='已确认'||o.reductions?.some(x=>x.state==='待定损')?'待定损':''
  ])]);
  const changes=pending.map(adjustmentName);
  for(const name of distinct(changes))reason.push(name+' '+changes.filter(x=>x===name).length+' 笔');
  const amounts=total(orderLines);
  const paidBefore=orderLines.some(l=>l.paid>0||l.payments.length);
  const paymentState=!B.number(amounts.cost)?'付款待核':amounts.paid>amounts.cost?'待收回':
    amounts.cost===0?'无需付款':!amounts.paid?'未付':amounts.paid<amounts.cost?'部分已付':'已付清';
  reason.push(paymentState);
  if(s?.delivery?.state==='已退回')reason.push('履约退回');
  const omitted=orders.filter(o=>s&&!s.lines.some(l=>l.orderId===o.id));
  if(omitted.length)reason.push('未纳入 '+omitted.length+' 单');
  const active=s&&!s.parent&&['草稿','退回补充','审核中'].includes(s.state);
  const t=active?alignment(ctx,s):s&&!late?current(ctx,s):total(orderLines);
  if(t.differences?.length)reason.push('原单差额 '+t.differences.length+' 笔');
  const terms=distinct(orders.map(paymentTerms)).join('、');
  return {s,orders,ids,scope,state,reason,terms,pending,t,paidBefore,paymentState,customer:first.customer,currency:first.currency,
    start:distinct(dates.map(d=>d.start)).sort()[0],end:distinct(dates.map(d=>d.end)).sort().at(-1),
    trade:distinct(dates.flatMap(d=>d.trade)).sort(),product:distinct(orders.map(o=>o.productName)).join('、'),
    department:distinct(orders.map(o=>o.department||o.retailSource?.unit)).join('、')};
 }
 function rows(ctx,query={}){
  const {db}=ctx,items=[];
  if(query.view==='records'){
   for(const s of db.settlements){
    const orders=distinct(s.lines.map(l=>l.orderId)).map(id=>B.order(db,id));
    if(!orders.length)continue;
    const row=rollup(ctx,orders,s);items.push({...row,state:s.state,t:current(ctx,s)});
   }
  }else{
   const groups=new Map();
   for(const o of db.orders){
    const original=B.originals(db,o)[0];
    if(!original&&!B.eligibleOrder(o)&&!payment(ctx,o).paid)continue;
    const k=original?.id||B.scopeOf(o).key;
    if(!groups.has(k))groups.set(k,{s:original,orders:[]});
    groups.get(k).orders.push(o);
   }
   for(const group of groups.values()){
    const row=rollup(ctx,group.orders,group.s);
    if(row.state!=='已结算'||row.s?.delivery?.state==='已退回')items.push(row);
   }
   for(const s of db.settlements.filter(s=>s.kind==='调整'&&!['已结算','已作废'].includes(s.state))){
    const row=rollup(ctx,distinct(s.lines.map(l=>l.orderId)).map(id=>B.order(db,id)),s);
    items.push({...row,state:s.state,t:current(ctx,s)});
   }
   items.sort((a,b)=>Number(!a.s)-Number(!b.s));
  }
  return items.filter(r=>{
   if(query.state&&query.state!==r.state)return false;
   if(query.unit&&r.scope.unit!==query.unit)return false;
   if(query.reason==='有付款记录'||query.reason==='已付款'){
    if(!r.paidBefore)return false;
   }else if(query.reason==='待结调整'||query.reason==='新增费用'){
    if(!r.pending.length)return false;
   }else if(query.reason==='成本待核'){
    if(!r.reason.some(x=>['缺成本金额','缺采购依据','成本未确认','日报待核'].includes(x)))return false;
   }else if(query.reason&&!r.reason.some(reason=>reason.startsWith(query.reason)))return false;
   if(query.keyword&&![r.customer,r.s?.id,r.s?.group,r.scope.ref,r.product,...r.ids,...r.orders.flatMap(o=>[o.airGroup,o.productName,o.sourceOrder,o.bookingAirlineNo,...(o.tickets||[]).flatMap(t=>[t.ticket,t.airlineNo])]),...r.pending.map(c=>c.id)].join(' ').toLowerCase().includes(query.keyword.trim().toLowerCase()))return false;
   const dates=query.dateType==='trade'?r.trade:r.orders.map(o=>orderDates(ctx,o)[query.dateType||'start']);
   return !(query.from||query.to)||dates.some(d=>d&&(!query.from||d>=query.from)&&(!query.to||d<=query.to));
  });
 }
 // 每行是完整的结算范围。退回和二次结算须逐单核对意见或金额依据。
 function batchItem(ctx,row,role){
  const {s,scope,ids,orders}=row;
  if(!['未提','草稿'].includes(row.state)||s&&(s.kind==='调整'||s.revision||s.versions.length))return null;
  const item={key:s?.id||scope.key,row,issues:[],lines:[]};
  let draft;
  try{draft=s?B.copy(s):B.settlementDraft(ctx.db,ids,role);}
  catch(e){item.issues.push(e.message);return item;}
  updateCash(ctx,draft);
  item.issues=B.issues(ctx.db,draft);
  if(draft.lines.some(l=>!l.confirmed)&&B.policies[draft.policy]?.estimated)item.issues.push('暂估金额须在原单核对后提交');
  if(s&&ids.some(id=>!s.lines.some(l=>l.orderId===id))&&!item.issues.some(x=>x.includes('遗漏订单')))item.issues.push('同团仍有未纳入订单，请核对原单');
  item.period=draft.period;item.lines=draft.lines;
  // 聚合金额相同也可能换了客票、依据或团内订单。确认前逐张核对预览时的原始明细。
  item.signature=JSON.stringify([draft.id,draft.period,draft.policy,draft.note,draft.lines,
   orders.map(o=>[o.id,o.customer,o.state,o.supplier,o.sale,o.service,o.cost,o.costBasis,o.costConfirmed,o.priceBasis,
    o.tickets.map(t=>[t.personId,t.legId,t.ticket,t.state])])]);
  return item;
 }
 function batchTotals(items){
  const groups=new Map();
  for(const {row,issues} of items){
   if(issues.length)continue;
   if(!groups.has(row.currency))groups.set(row.currency,[]);
   groups.get(row.currency).push(row.t);
  }
  return Array.from(groups,([currency,values])=>({currency,count:values.length,...total(values)}));
 }
 function submitBatch(ctx,items,role){
  const selected=items.filter(item=>!item.issues.length);
  if(!selected.length)throw Error('没有可提交的结算，请先核对缺项');
  const keys=new Set(selected.map(x=>x.key));
  if(keys.size!==selected.length)throw Error('结算范围重复，请重新选择');
  const current=new Map(rows(ctx).map(r=>[r.s?.id||r.scope.key,r]));
  const submitted=[],skipped=[];
  for(const item of selected){
   const row=current.get(item.key),next=row&&batchItem(ctx,row,role);
   if(!next||next.issues.length||next.signature!==item.signature){
    skipped.push({...item,changed:true,issues:next?.issues.length?next.issues:['结算范围、状态或明细已变化，请重新核对']});
    continue;
   }
   const s=row.s||B.createSettlement(ctx.db,row.ids,role);
   updateCash(ctx,s);
   B.submitSettlement(ctx.db,s,role);
   submitted.push({...next,id:s.id});
  }
  return {submitted,skipped};
 }
 return {examples,sync,context,payment,cashDetails,current,alignment,updateCash,fees,costGap,paymentTerms,rollup,rows,batchItem,batchTotals,submitBatch};
});

