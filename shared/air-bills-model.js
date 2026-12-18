/* 月结账单引用有效业务结算，收款及分配保留在原资金记录。 */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./air-business-model'),require('./air-funds-model'),require('./air-orders-model'));
 else root.AirBills=factory(root.AirBusiness,root.AirFunds,root.AirOrders);
})(globalThis,function(B,F,M){
 'use strict';
 const requireValue=(ok,msg)=>{if(!ok)throw Error(msg);};
 const period=s=>/^\d{4}-(0[1-9]|1[0-2])$/.test(s||'')?s:'';
 const active=p=>['待支付','部分到账','支付失败','结果待查'].includes(p.state);
 const stamp=()=>new Date().toLocaleString('zh-CN',{hour12:false});
 const log=(b,text)=>b.history.unshift({at:stamp(),by:'超级管理员',text});
 const unique=a=>[...new Set(a.filter(Boolean))];
 const sum=(rows,k)=>F.sum(rows.map(x=>x[k]||0));
 const sameLine=(a,b)=>a.orderId===b.orderId&&a.stamp===b.stamp;
 const buyerKey=o=>JSON.stringify([o.company,o.customerId||o.customer,o.currency]);
 function examples(f,db,data){
  if(f.airBillExamples)return;
  F.receivableExamples(f);
  const month=F.today().slice(0,7),name='京华会议服务有限公司（演示）';
  const origin=M.seed().orders.find(o=>o.id==='HF20261017007');
  const samples=[
   ['HFZD09-T01',6000,'王晓敏','JH-0916'],['HFZD09-T02',4000,'徐宁','JH-0916'],['HFZD09-P01',2000,'周颖',''],
   ['HFYSDEMO-MONTH01',8000,'赵乐',''],['HFYSDEMO-MONTH02',6000,'林华','']
  ];
  samples.forEach(([id,sale,person,team],i)=>{
   const historic=i>=3,old=f.orders.find(o=>o.id===id);
   if(db.orders.some(x=>x.id===id)||data.orders.some(x=>x.id===id)||historic&&!old)return;
   const customer=historic?old.customer:name,monthOfBill=old?.billingPeriod||month;
   const clientTerms={company:F.company,customer,currency:'CNY',terms:'月结',contract:historic?'YH-MONTH-01':'JH-HF-09',version:1,
    cycle:'自然月',from:monthOfBill.slice(0,4)+'-01-01',until:monthOfBill.slice(0,4)+'-12-31',valid:true,limit:100000,used:0,
    allowPartial:!historic,basis:'原型月结协议（演示）',status:'已复核'};
   const o={...B.copy(origin),...old,id,company:F.company,customer,customerType:'企业',clientTerms,terms:'账期',type:team?'团队票':'BSP散票',
    group:'',externalGroup:team,productName:team?'上海会务团队供票':'员工差旅',operator:'孙丽',contact:'张经理',
    billingPeriod:monthOfBill,dueDate:old?.dueDate||monthOfBill+'-28',tradeDate:monthOfBill+'-06',sale,received:old?.received||0,
    service:0,fare:sale-400,tax:150,cost:sale-250,costBasis:'航司确认 '+id,costConfirmed:true,priceBasis:'供票委托 '+id};
   Object.assign(o.people[0],{name:person,english:['WANG/XIAOMIN','XU/NING','ZHOU/YING','ZHAO/LE','LIN/HUA'][i],docNo:'DEMO09'+i,id:'P09'+i});
   Object.assign(o.tickets[0],{personId:o.people[0].id,ticket:'999091600000'+i,pnr:'JH900'+i,airlineNo:'CA-'+id,issuedDate:o.tradeDate});
   o.legs[0].date=monthOfBill+'-16';
   if(!historic)data.orders.push(B.copy(o));
   db.orders.push(o);
  });
  F.syncOrders(f,db.orders.filter(o=>samples.some(([id])=>id===o.id)),db);
  for(const [id] of samples){
   const o=db.orders.find(o=>o.id===id);
   if(!o||B.originals(db,o).length)continue;
   const s=B.beginSettlement(db,[id],'superadmin');
   s.id='HFJS09-'+id.split('-').at(-1);
   for(const l of s.lines)l.received=F.received(f,F.get(f,'orders',l.orderId));
   B.submitSettlement(db,s,'superadmin');
   for(const node of ['主管','财务'])B.review(db,'settlement',s.id,'通过',node+'已核对月结供票（演示）','superadmin');
  }
  // 一笔上期票款，本期同一原票有补差和减免。首次打开时建立原单，后续不重建已处理的记录。
  const id='HFZD09-H01';
  if(!db.orders.some(x=>x.id===id)&&!data.orders.some(x=>x.id===id)){
   const prev=new Date(Date.parse(month+'-01')-86400000).toISOString().slice(0,7);
   const o=B.copy(db.orders.find(x=>x.id==='HFZD09-P01')||data.orders.find(x=>x.id==='HFZD09-P01'));
   Object.assign(o,{id,customer:'北辰国际商务旅行社（演示）',customerType:'同行',billingPeriod:prev,dueDate:prev+'-28',
    tradeDate:prev+'-05',sale:4800,cost:4400,fare:4250,costBasis:'原票确认 '+id,priceBasis:'原团委托 '+id});
   Object.assign(o.clientTerms,{customer:o.customer,contract:'BC-09',from:prev+'-01',allowPartial:false});
   o.legs[0].date=prev+'-16';
   Object.assign(o.people[0],{id:'P09H',name:'何静',english:'HE/JING',docNo:'DEMO09H'});
   Object.assign(o.tickets[0],{personId:'P09H',ticket:'9990916000009',pnr:'JH9009',airlineNo:'CA-'+id,issuedDate:o.tradeDate});
   db.orders.push(o);data.orders.push(B.copy(o));F.syncOrders(f,[o],db);
   const r=F.register(f,{company:o.company,currency:o.currency,customer:o.customer,payer:o.customer,amount:1600,date:prev+'-03',
    ref:'DEMO-BC-ADV-09',proof:'北辰预收回单（演示）',accountId:'AF-CNY-01'},'superadmin');
   F.advanceUse(f,F.advanceKey(o),[{orderId:id,receipt:r.id,amount:1200}],'客户确认原票抵用（演示）','','superadmin');
   const submit=s=>{
    B.submitSettlement(db,s,'superadmin');
    for(const node of ['主管','财务'])B.review(db,'settlement',s.id,'通过',node+'确认（演示）','superadmin');
   };
   const original=B.beginSettlement(db,[id],'superadmin');original.id='HFJS09-H01';original.lines[0].received=1200;submit(original);
   const ids=[];
   for(const [delta,label] of [[500,'票价差额'],[-200,'服务费']]){
    const c=B.createChange(db,o,'superadmin');
    Object.assign(c,{id:'HFTG09-'+(ids.length+1),type:'其他费用调整',scopeMode:'整单费用',feeItem:label,saleDelta:delta,costDelta:0,
     reason:delta>0?'原票补差':'服务费减免',rule:'客户月结协议（演示）',evidence:'补充确认 '+label});
    B.saveChange(db,c,'superadmin',true);
    for(const node of ['主管','财务'])B.review(db,'change',c.id,'通过',node+'确认（演示）','superadmin');
    B.recordBusiness(db,c,[{key:'order',state:'成功',ref:'BC-09-'+label}],'superadmin');
    ids.push(c.id);
   }
   const change=B.createSupplement(db,original,ids,'superadmin');change.id='HFJT09-H01';change.period=month;change.dueDate=month+'-28';submit(change);
  }
  f.airBillExamples=1;
 }
 function refresh(f,db,data){
  F.syncSettlementOrders(f,data.orders,db);
  const invoices=f.bills||(f.bills=[]),groups=new Map(),gaps=[],settled=new Set();
  for(const s of db.settlements){
   const v=s.versions?.at(-1);
   if(s.state!=='已结算'||s.internal||s.revision||!v)continue;
   const original=s.parent?db.settlements.find(a=>a.id===s.parent):s;
   if(!original||original.state!=='已结算'||original.revision)continue;
   for(const line of v.lines){
    const o=f.orders.find(x=>x.id===line.orderId);
    if(!o||!F.monthly(o)||o.state==='已作废')continue;
    const contract=o.clientTerms?.contract||o.contract||'',version=o.clientTerms?.version||'';
    const cycle=period(s.parent?v.period:o.billingPeriod||v.period);
    let issue='';
    if(!contract||!cycle)issue='原合同或账期待核';
    else if(s.company!==o.company||s.customer!==o.customer||s.currency!==o.currency||s.customerId&&(s.customerId!==o.customerId)||
     original.scopeKey&&B.scopeOf(o).key!==original.scopeKey||!B.number(line.sale))issue='结算归属或金额待核';
    if(issue){gaps.push({o,issue,settlement:s.id});continue;}
    settled.add(o.id);
    const key=JSON.stringify([buyerKey(o),contract,version,cycle]);
    if(!groups.has(key))groups.set(key,{key,company:o.company,customer:o.customer,customerId:o.customerId||'',buyer:buyerKey(o),currency:o.currency,
     period:cycle,contract,contractVersion:version,allowPartial:o.clientTerms?.allowPartial===true,lines:[]});
    const g=groups.get(key);
    g.allowPartial=g.allowPartial&&o.clientTerms?.allowPartial===true;
    let l=g.lines.find(x=>x.orderId===o.id);
    if(!l){
     l={orderId:o.id,scope:F.billScope(o),group:o.externalGroup||o.group||'',type:o.type,passengers:unique((o.people||[]).map(p=>p.name)),
      tickets:unique((o.tickets||[]).map(t=>t.ticket)),items:[],dueDate:s.parent?s.dueDate||'':o.dueDate||''};
     g.lines.push(l);
    }
    if(!s.parent)l.dueDate=o.dueDate||'';
    l.items.push({settlement:s.id,version:v.version,original:original.id,period:v.period,amount:Number(line.sale),
     adjustment:!!s.parent,basis:line.basis||'',changes:(line.changeIds||[]).map(id=>({id,type:db.changes.find(c=>c.id===id)?.reason||'费用调整'}))});
   }
  }
  for(const b of invoices)if(!groups.has(b.key))b.lines=[];
  for(const g of groups.values()){
   let b=invoices.find(x=>x.key===g.key);
   if(!b){
    b={id:'HFZD'+g.period.replace('-','')+String(invoices.length+1).padStart(4,'0'),versions:[],history:[]};
    invoices.push(b);
   }
   g.lines.sort((a,b)=>Number(!a.group)-Number(!b.group)||a.orderId.localeCompare(b.orderId));
   for(const l of g.lines){
    l.items.sort((a,b)=>Number(a.adjustment)-Number(b.adjustment)||a.settlement.localeCompare(b.settlement));
    l.amount=sum(l.items,'amount');
    l.original=l.items.some(i=>!i.adjustment);
    l.stamp=JSON.stringify([l.scope,l.items,l.tickets,l.dueDate]);
    if(l.items.filter(i=>!i.adjustment).length>1)l.issue='存在多份原结算';
   }
   Object.assign(b,g);
  }
  for(const o of f.orders.filter(o=>F.monthly(o)&&F.collectible(o)&&o.state!=='已作废')){
   if(!settled.has(o.id)&&!gaps.some(g=>g.o.id===o.id))gaps.push({o,issue:'待业务结算',settlement:B.originals(db,o)[0]?.id});
   const family=F.billFor(f,o.id).flatMap(b=>b.lines.filter(l=>l.orderId===o.id));
   if(family.length&&(family.filter(l=>l.original).length!==1||sum(family,'amount')!==F.sale(o)))for(const line of family)line.issue='订单与有效结算不符';
  }
  F.invalidateLinks(f);
  return {f,db,data,bills:invoices.filter(b=>b.lines.length||b.versions.length),gaps};
 }
 function load(){
  const f=F.load(),db=B.load(),data=M.load(),first=!f.airBillExamples;
  if(first)examples(f,db,data);
  const ctx=refresh(f,db,data);
  if(first)requireValue(M.save(data)&&B.save(db),'原型资料未能保存，请检查浏览器会话空间');
  requireValue(F.save(f),'当前账单未能保存，请检查浏览器会话空间');
  return ctx;
 }
 function view(f,b){
  const rows=b.lines.map(l=>({...l,...F.billAmounts(f,b,l),confirmation:F.billDecision(b,l)}));
  const latest=b.versions.at(-1);
  const stale=latest?.state==='待确认'&&(latest.rows.some(x=>!rows.some(l=>sameLine(l,x)))||
   !b.allowPartial&&latest.rows.length!==rows.length);
  const open=latest?.state==='待确认'&&!stale;
  const disputed=rows.filter(r=>r.confirmation.state==='有争议');
  const ready=rows.filter(r=>r.confirmation.state==='已确认'&&r.available>0);
  const confirmed=rows.filter(r=>r.confirmation.state==='已确认');
  const pending=rows.filter(r=>r.confirmation.state!=='已确认');
  const requested=f.links.filter(p=>p.billId===b.id);
  const remaining=sum(rows,'remaining'),issue=rows.some(r=>r.issue)||!rows.length;
  const state=issue?'待核对':open?'待确认':disputed.length?'有争议':confirmed.length!==rows.length?'待出账':
   !remaining?'已收清':ready.length?'待请收':'收款中';
  return {b,rows,state,open,stale,issue,ready,disputed,confirmed,remaining,total:sum(rows,'amount'),paid:sum(rows,'paid'),advance:sum(rows,'advance'),
   pending,requested,activeRequests:requested.filter(active),unconfirmedRemaining:sum(pending,'remaining'),
   pendingAmount:sum(pending,'amount'),disputedAmount:sum(disputed,'amount'),settlements:unique(rows.flatMap(r=>r.items.map(i=>i.settlement))),
   collectible:sum(ready,'available'),confirmedAmount:sum(confirmed,'amount'),offset:sum(rows,'offset')};
 }
 // 只计算本次给客户核对的版本。原版已确认的款项和本版有争议的行都不在本次预计请收范围。
 function preview(current,number,rejected=[]){
  const {b,rows}=current,v=b.versions.at(-1);
  requireValue(v&&v.number===number&&v.state==='待确认','本版已处理或已有新版，请查看原确认记录');
  const byId=new Map(rows.map(l=>[l.orderId,l]));
  requireValue((b.allowPartial||v.rows.length===rows.length)&&v.rows.every(r=>{
   const l=byId.get(r.orderId);return l&&sameLine(l,r)&&!l.issue;
  }),'原订单或结算已变化，请重新出账');
  const refused=new Set(rejected);
  const disputed=v.rows.filter(r=>refused.has(r.orderId)),agreed=v.rows.filter(r=>!refused.has(r.orderId));
  requireValue(disputed.length===refused.size,'争议订单超出本版范围');
  requireValue(!disputed.length||b.allowPartial||!agreed.length,'本合同仅支持整单确认或退回');
  return {agreed,disputed,total:sum(v.rows,'amount'),confirmed:sum(agreed,'amount'),disputedAmount:sum(disputed,'amount'),
   collectible:sum(agreed.map(r=>byId.get(r.orderId)),'available'),
   state:!disputed.length?'已确认':!agreed.length?'整单退回':'部分确认'};
 }
 function issue(f,b){
  const v=view(f,b);
  requireValue(!v.issue,'请先核对原订单和有效结算');
  const pending=v.pending;
  requireValue(pending.length,'本期明细已全部确认，无须重复出账');
  const last=b.versions.at(-1);
  if(last?.state==='待确认'){
   if(last.rows.length===pending.length&&last.rows.every(r=>pending.some(l=>sameLine(l,r))))return last;
   last.state='原单已变更';
  }
  const version={number:b.versions.length+1,at:stamp(),state:'待确认',rows:pending.map(r=>{
   const {orderId,stamp,amount,group,tickets,items,paid,advance,offset,remaining,passengers}=r;
   return F.copy({orderId,stamp,amount,group,tickets,items,paid,advance,offset,remaining,passengers});
  })};
  b.versions.push(version);log(b,'出具第 '+version.number+' 版，共 '+pending.length+' 行');return version;
 }
 function confirm(f,b,number,d){
  const v=b.versions.at(-1),result=preview(view(f,b),number,d.rejected);
  const rejected=result.disputed.map(r=>r.orderId);
  requireValue(d.proof?.trim()&&d.by?.trim(),'请核对客户确认件和确认人');
  if(rejected.length)requireValue(d.reason?.trim(),'请登记客户争议依据');
  for(const r of v.rows){
   r.decision=rejected.includes(r.orderId)?'有争议':'已确认';
   if(r.decision==='有争议')r.reason=d.reason.trim();
  }
  Object.assign(v,{atConfirmed:stamp(),by:d.by.trim(),proof:d.proof.trim(),date:d.date||F.today(),attachment:d.attachment||'',filename:d.filename||'',state:result.state});
  log(b,'第 '+number+' 版 · '+v.state+' · '+v.by+' · '+v.proof);
  return v;
 }
 function collect(f,b,accountId){
  const v=view(f,b);
  if(!v.ready.length){
   const p=v.requested.find(active)||v.requested[0];
   if(p)return p;
   throw Error('暂无客户已确认且仍未收的明细');
  }
  const p=F.createLink(f,v.ready.map(l=>l.orderId),'','superadmin',{billId:b.id,method:'公账转账',accountId:accountId||F.collectionAccounts().find(a=>a.company===b.company&&a.currency===b.currency)?.id,
   node:'月结票款',remark:b.id+' · '+b.period+' · '+b.contract,
   lines:v.ready.map(l=>({orderId:l.orderId,amount:l.available,stamp:l.stamp}))});
  p.billVersions=unique(v.ready.map(l=>l.confirmation.version));
  log(b,'按已确认未收金额生成 '+p.id+'，共 '+p.lines.length+' 笔，金额 '+v.collectible);return p;
 }
 return {examples,refresh,load,view,preview,issue,confirm,collect,buyerKey,active};
});
