/* 付款办理沿用原付款申请、银行执行和确认单分配。供应商预付按原回单逐笔使用。 */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./air-funds-model'),require('./air-inventory-model'),require('./air-charter-model'));
 else root.AirPayables=factory(root.AirFunds,root.AirInventory,root.AirCharter);
})(globalThis,function(F,I,C){
 'use strict';
 const {sum,round,copy}=F;
 const check=(ok,msg)=>{if(!ok)throw Error(msg);};
 const same=(a,s)=>['company','currency','supplier','agreement'].every(k=>a[k]&&a[k]===s[k]);
 const targets=(f,a)=>f.sources.filter(s=>s.allowAdvance&&s.group&&s.checked&&!s.paymentHold&&same(a,s)&&!s.confirmations&&!s.platform);
 function balance(f,a){
  const used=state=>sum(a.uses.filter(u=>u.state===state).map(u=>u.amount));
  const applied=used('已抵用'),held=used('待确认'),returned=sum(a.returns.map(r=>r.amount));
  const remaining=round(a.amount-applied-returned);
  const groups=targets(f,a).map(s=>{
   const assigned=sum(a.entries.filter(e=>e.source===s.id).map(e=>e.amount));
   const taken=state=>sum(a.uses.filter(u=>u.source===s.id&&u.state===state).map(u=>u.amount));
   const used=taken('已抵用'),pending=taken('待确认'),free=round(assigned-used-pending);
   const available=F.sourceBalance(f,s).available;
   return {s,assigned,used,pending,free,applicable:Math.min(free,available),room:Math.max(0,round(available-free))};
  });
  const unassigned=round(a.amount-returned-sum(a.entries.map(e=>e.amount)));
  return {applied,held,returned,remaining,groups,unassigned,available:round(remaining-held),
   state:held?'待确认':!remaining?'已结清':groups.some(g=>g.applicable)?'待冲抵':'待分摊'};
 }
 function advance(f,id,d){
  const a=F.get(f,'vendorAdvances',id),v=balance(f,a),kind=d.kind;
  const original=F.get(f,'requests',a.request),source=F.get(f,'sources',original.source);
  check(same(a,source)&&original.executions.some(e=>e.ref===a.ref&&e.amount===a.amount),'请核对原预付回单');
  const now=F.today(),basis=d.basis?.trim()||'航服预付处理依据（演示）',key=F.id('HFYF');
  const target=v.groups.find(g=>g.s.id===d.to),from=v.groups.find(g=>g.s.id===d.from);
  const entry=(g,n,kind)=>({id:key,kind,date:now,source:g.s.id,group:g.s.group,amount:n,basis});
  if(kind==='确认抵用'||kind==='退回修改'){
   const u=a.uses.find(u=>u.id===d.use&&u.state==='待确认');
   check(u,'本次抵用已处理');
   const g=v.groups.find(g=>g.s.id===u.source);
   if(kind==='确认抵用')check(g&&g.free>=0&&g.s.total>=round(F.sourceBalance(f,g.s).paid+F.sourceBalance(f,g.s).occupied+F.advanceApplied(f,g.s)),'原应付可抵用金额已变化');
   u.state=kind==='确认抵用'?'已抵用':'已退回';u.result=basis;u.confirmed=now;u.after=balance(f,a).remaining;
  }else{
   const n=F.amount(d.amount);
   if(kind==='分摊'){
    check(target&&n<=v.unassigned&&n<=target.room,'分摊超过未分配余额或原团应付范围');
    a.entries.push(entry(target,n,kind));
   }else if(kind==='转团'){
    check(from&&target&&from.s.group!==target.s.group&&n<=from.free&&n<=target.room,'请核对转出团可用额和转入团应付范围');
    a.entries.push(entry(from,-n,'转出'),entry(target,n,'转入'));
   }else if(kind==='冲抵'){
    check(target&&n<=target.applicable,'本次抵用超过本团已分配余额或可抵应付');
    a.uses.push({...entry(target,n,kind),state:'待确认'});
   }else if(kind==='退回'){
    check(n<=(d.from?from?.free:v.unassigned),'退回超过原款未用余额');
    const ref=d.ref?.trim();
    check(ref&&!(f.vendorAdvances||[]).some(x=>x.ref===ref||x.returns.some(y=>y.ref===ref))&&
     !f.requests.some(x=>x.returns?.some(y=>y.ref===ref)),'请核对退回到账流水，不能重复登记');
    if(from)a.entries.push(entry(from,-n,'解除分摊'));
    a.returns.push({id:key,ref,amount:n,basis,date:now,group:from?.s.group||''});
   }else throw Error('请从原款选择本次处理方式');
  }
  a.history.unshift({kind,at:now,basis,id:key,by:'超级管理员'});
  return balance(f,a);
 }
 function view(f,s){
  const requests=f.requests.filter(r=>r.source===s.id),slips=F.paymentSlips(f,s);
  const {paid,occupied,available}=F.sourceBalance(f,s),applied=F.advanceApplied(f,s);
  const advances=(f.vendorAdvances||[]).filter(a=>targets(f,a).includes(s)||requests.some(r=>r.id===a.request));
  const pending=F.advanceApplied(f,s,'待确认'),cashPending=round(occupied-pending);
  const priority=['结果待查','待执行','审批中','执行失败','退回补充'];
  const current=priority.map(state=>requests.find(r=>r.state===state)).find(Boolean)||requests.find(r=>slips.some(e=>!e.cleared&&e.request===r.id))||requests[0];
  const usable=sum(advances.map(a=>balance(f,a).groups.find(x=>x.s===s)?.free||0));
  const returns=requests.flatMap(r=>(r.returns||[]).map(x=>({...x,request:r.id})));
  const cleared=round(paid+applied),uncleared=slips.filter(e=>!e.cleared);
  const hold=(s.platform&&available>0?F.paymentCheck(f,s):'')||s.paymentHold||(F.uncheckedReturn(f,s)?'付款退回待核对':!s.checked?'账单待核验':s.invoiceRequired&&s.invoice!=='已核验'?'成本凭证待核':'');
  const state=requests.some(r=>r.state==='结果待查')?'结果待查':hold?'待核对':uncleared.length?'待核销':
   cleared>=s.total?'已结清':occupied&&!available?'办理中':!F.accountReady(f,s)?'待核账户':cleared>0?'部分已清':'待申请';
  return {s,requests,current,slips,returns,advances,usable,applied,cleared,paid,occupied,cashPending,pending,available,hold,state,
   kind:s.platform?'平台充值':s.type==='BSP'?'账期扣款':/押|预付/.test(s.node)?'押金及预付':s.confirmations||s.allowAdvance?'已确账':'尾款及其他'};
 }
 function platform(f,p){
  const rows=f.movements.filter(m=>m.account===p.id);
  const total=k=>sum(rows.filter(m=>m.kind===k).map(m=>m.amount));
  const charged=total('充值'),deducted=total('扣款'),refund=total('退款回余额'),bank=total('退回银行');
  return {charged,deducted,refund,bank,net:round(deducted-refund),ending:F.platformBalance(f,p)};
 }
 // 只读取生效的采购节点。实际办理时再把该份依据写入原资金记录。
 function plans(f,inventory=I.load(),projects=C.loadForEntry()){
  // 旧依据即使失去原节点也保留回单，但不能继续按旧计划付款。
  for(const s of f.sources)if(s.charter||s.inventoryId)s.paymentHold='未找到生效的原付款节点';
  const items=new Map(f.sources.map(s=>[s.id,s])),temp={sources:[],requests:[]};
  const merge=s=>{
   const old=items.get(s.id);
   if(!old)items.set(s.id,s);
   else if(!same(old,s)||old.total!==s.total||old.node!==s.node||old.date!==s.date)old.paymentHold='原采购付款计划已变化';
   else {
    delete old.paymentHold;
    if(s.charter)Object.assign(old,{charter:s.charter,contractNode:s.contractNode});
    Object.assign(old,{paid:Math.max(old.paid||0,s.paid||0),receipt:old.receipt||s.receipt});
   }
   return old||s;
  };
  for(const p of projects.projects){
   for(const n of p.payments){
    const info=C.paymentInfo(p,n,f,F);
    if(!['执行中','待收尾','已结束'].includes(p.state)||!n.amount||!p.agreementBasis||info.conflict){
     for(const row of f.sources)if(row===info.old||row.charter===p.id&&row.contractNode===n.id||row.id===n.source||row.id==='CHAR-'+p.id+'-'+n.id)row.paymentHold='项目状态或付款依据待核对';
     continue;
    }
    const s=C.paymentSource(p,n.id,'superadmin');
    const original=s.id.match(/^INVENTORY:(.+):(\d+)$/);
    if(info.old)s.id=info.old.id;
    const item=merge(s);
    if(original){
     item.inventoryId=original[1];item.inventoryNode=Number(original[2]);
     const raw=inventory.find(r=>r.id===item.inventoryId),node=raw?.payments?.[item.inventoryNode];
     if(raw&&(raw.paymentReview||raw.status!=='执行中'||!node||node.name!==n.name||Number(node.amount)!==n.amount||node.date!==n.date))
      item.paymentHold='机位与项目付款安排待核对';
    }
   }
  }
  for(const r of inventory){
   // 已关联包机的采购不能另建第二笔押金。单份合同异常只影响该合同。
   const project=projects.projects.find(p=>p.flights.some(f=>(f.stockId||f.purchase)===r.id));
   if(project){
    try{if(!I.linkedProject(r,projects))throw Error('采购类型与包机项目不一致');}
    catch(e){for(const source of items.values())if(source.charter===project.id||source.inventoryId===r.id)source.paymentHold=e.message;}
    continue;
   }
   (r.payments||[]).forEach((p,i)=>{
    const old=items.get('INVENTORY:'+r.id+':'+i);
    if(r.status!=='执行中'||r.paymentReview||!Number(p.amount)){
     if(old)old.paymentHold='采购状态或付款计划待复核';
     return;
    }
    merge(I.connectPayment(copy(r),i,temp));
   });
  }
  return [...items.values()];
 }
 function historical(f,b){
  const s=b?.settlements.find(s=>s.id==='HFJS20261017001');
  if(!s)return;
  const orders=['HF20261017S01','HF20261017S02'].map(id=>b.orders.find(o=>o.id===id));
  const old=f.sources.find(s=>s.id==='HFCA10-01');
  const valid=s.state!=='已作废'&&orders.every((o,i)=>o&&o.group===s.group&&o.supplier==='中国国际航空'&&o.currency==='CNY'&&o.company===F.company&&
   o.cost===40000&&o.paid===20000&&o.costBasis==='航司确认单 CA-S-'+(i+1)&&s.lines.some(l=>l.orderId===o.id))&&
   !f.sources.some(x=>x!==old&&!x.changeId&&orders.some(o=>o.id===x.orderId||x.confirmations?.some(c=>c.orderIds.includes(o.id))));
  if(old){old.paymentHold=valid?'':'原团确认单或采购归属有变化';return;}
  if(!valid)return;
  const x={id:'HFCA10-01',settlement:s.id,company:F.company,currency:'CNY',supplier:orders[0].supplier,group:s.group,
   type:'航司直采',terms:'随结',agreement:'CA-S-1 / CA-S-2',node:'确认单尾款',date:F.today(),checked:true,invoice:'成本凭证待补',
   account:'待核收款账户',total:80000,paid:40000,history:[],confirmations:orders.map((o,i)=>({id:o.id,number:'CA-S-'+(i+1),orderIds:[o.id],total:o.cost,openingPaid:o.paid}))};
  f.sources.push(x);F.selectAccount(f,x.id,'AIR-ACC-CA-CNY','原团两份确认单对应航司（演示）','superadmin');
 }

 function examples(f){
  if(f.payableExamples)return;
  const role='superadmin',day=F.today();
  const add=(key,supplier,agreement,total,node,options={})=>{
   const s={id:key,company:F.company,currency:'CNY',type:'第三方票代',supplier,terms:'随结',agreement,node,total,paid:0,
    date:day,history:[],invoice:'成本凭证待补',approved:true,account:'工商银行 6688',checked:true,...options};
   f.sources.push(s);return s;
  };
  const request=(s,n,ref)=>{
   const r=F.request(f,{amount:n,source:s.id,date:day,basis:s.agreement+' · '+s.node+'（演示）'},role);
   r.id='HFFK-DEMO-'+s.id;
   if(ref){
    F.review(f,'requests',r.id,true,'演示审批',role);
    F.execute(f,'requests',r.id,{amount:n,result:'成功',ref},role);
    F.clearPayment(f,r.id,ref,role);
   }
   return r;
  };
  const agency=(key,total,node,options)=>add(key,'北京环球票务','AG-HF10',total,node,options);
  const deposit=agency('HF10-YF',10000,'协议预付',{terms:'协议节点',deposit:true});
  const first=agency('HF10-AP01',10000,'已确账票款',{group:'EU-HF10-01',allowAdvance:true});
  const other=agency('HF10-AP02',8000,'已确账票款',{group:'EU-HF10-02',allowAdvance:true});
  const r=request(deposit,10000,'BANK-HF10-ADV');
  const a={id:'PP-HF10-01',request:r.id,ref:r.ref,agreement:deposit.agreement,company:deposit.company,supplier:deposit.supplier,
   currency:deposit.currency,amount:r.amount,entries:[],uses:[],returns:[],history:[]};
  (f.vendorAdvances||=[]).push(a);
  advance(f,a.id,{kind:'分摊',to:first.id,amount:5000});
  advance(f,a.id,{kind:'分摊',to:other.id,amount:2000});
  advance(f,a.id,{kind:'冲抵',to:first.id,amount:3000});
  advance(f,a.id,{kind:'确认抵用',use:a.uses[0].id});
  request(first,2000);
  const returned=agency('HF10-RET',2500,'采购尾款',{group:'EU-HF10-03'});
  const cash=request(returned,2500,'BANK-HF10-PAY');
  F.paymentReturn(f,cash.id,{amount:500,date:day,ref:'BANK-HF10-RETURN',basis:'供应商原付款退回（演示）'},role);
  // 独立的平台演示账户，保留原 P01 的余额与交易。
  const p={id:'P10',company:F.company,currency:'CNY',supplier:'中国国际航空',name:'国航团队平台 · 华北（演示）',opening:1000,frozen:0,state:'正常',approved:true,history:[]};
  f.platforms.push(p);
  const topup=add('HF10-PT',p.supplier,'CA-B2B-HF10',10000,'平台充值',{type:'航司平台',terms:'预充值',platform:p.id,account:p.name});
  request(topup,10000,'BANK-HF10-PT');
  const o={id:'HFPT10-01',company:p.company,currency:p.currency,customer:'团队平台采购（演示）',supplier:p.supplier,
   source:'航司平台',carrier:p.supplier,platformAccount:p.id,group:'EU-PT10',sale:4000,cost:3500,service:0,paid:0,received:4000,terms:'现结',state:'已出票'};
  f.orders.push(o);
  const move=(kind,amount,ref,more)=>F.movement(f,p.id,{kind,amount,ref,basis:'国航平台凭据 '+ref+'（演示）',...more},role);
  const debit=move('扣款',4000,'CA-PAY-10',{orderId:o.id,airlineOrder:'CA-HF10-01'});
  const credit=move('退款回余额',500,'CA-RF-10',{original:debit.id});
  move('退回银行',2000,'BANK-RETURN-10',{refundId:credit.id,basis:'平台余额退回银行回单 BANK-RETURN-10（演示）'});
  f.payableExamples=1;
 }
 return {examples,historical,view,plans,platform,balance,advance,targets};
});
