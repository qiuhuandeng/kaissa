/* 已确认的业务与收付回单。分录、推送及回执均为演示。 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AirAccounting=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const key='caesar-air1-accounting-v1',company='北京凯撒航空服务有限公司';
const roles={superadmin:'超级管理员',finance:'李梅 · 核算财务',ticket:'孙丽 · 票务查看',owner:'周伟 · 包机查看',supervisor:'王强 · 主管查看',other:'其他公司'};
const copy=x=>JSON.parse(JSON.stringify(x)),valid=x=>x!==null&&x!==''&&x!==undefined&&Number.isFinite(Number(x));
function must(ok,msg){if(!ok)throw Error(msg);}
function sources(b,c,f){const rows=[];
 for(const s of b.settlements){const v=s.versions?.at(-1);rows.push({key:'settlement:'+s.id,internal:!!s.internal,delivery:s.delivery?.state,
 orderIds:[...new Set((v?.lines||[]).map(l=>l.orderId))],changeIds:[...new Set((v?.lines||[]).flatMap(l=>l.changeIds||[]))],id:s.id,type:s.kind==='调整'?'二次结算':'机票结算',company:s.company,currency:s.currency,partner:s.customer,group:s.group,parent:s.parent||'',version:v?.version||0,period:v?.period||s.period,sale:v?.totals.sale??null,cost:v?.totals.cost??null,lines:copy(v?.lines||[]),basis:v?.note||s.note||'',ready:s.state==='已结算'&&!s.revision&&!!v,reason:s.state==='已作废'?'来源结算已作废':s.revision?'原结算正在修订，请等审批完成':!v?'结算尚未审批完成':'',locked:!!(s.closed||s.pushed),url:'air-settlement.html?id='+encodeURIComponent(s.id)});}
 for(const p of c.projects){const v=p.settlement?.versions?.at(-1);rows.push({key:'charter:'+p.id,id:p.id,type:'包机结算',company:p.company,currency:p.currency,partner:p.name,group:p.id,parent:'',version:v?.version||0,period:v?.period||'',sale:v?.totals.sale??null,cost:v?.totals.cost??null,lines:v?[{orderId:p.id,sale:v.totals.sale,cost:v.totals.cost,confirmed:valid(v.totals.cost),basis:v.basis}]:[],basis:v?.basis||'',ready:p.settlement?.state==='已确认'&&!!v,reason:p.state==='已取消'&&!v?'项目已取消，无已确认结算可准备':!v?'项目结算尚未审批完成':'',locked:false,url:'air-settlement.html?business=aircharter&id='+encodeURIComponent(p.id)});
 for(const a of p.adjustments||[])rows.push({key:'charter-adjustment:'+a.id,id:a.id,type:'包机调整',company:p.company,currency:p.currency,partner:p.name,group:p.id,parent:p.id,version:a.state==='已确认'?1:0,period:'',sale:a.saleDelta,cost:a.costDelta,lines:[{orderId:a.ref,sale:a.saleDelta,cost:a.costDelta,confirmed:true,basis:a.basis}],basis:a.basis,ready:a.state==='已确认',reason:a.state!=='已确认'?'补充调整尚未审批完成':'',locked:false,url:'air-settlement.html?business=aircharter&id='+encodeURIComponent(p.id)});
 }
 if(f)rows.push(...fundsSources(f));
 return rows;
}
// 一张到账回单只核算一次。认款分配用于反查，不再作为第二笔收款。
function fundsSources(f){
 const rows=[];
 function add(type,r,x,param,partner,orderIds,incoming,basis){
  if(!x.ref||!(x.amount>0)||!/^\d{4}-\d{2}-\d{2}$/.test(x.date))return;
  const orders=[...new Set(orderIds.filter(Boolean))];
  const tab=param==='request'?'付款办理':param==='receipt'?'到账认款':'客户退款';
  rows.push({key:[param,r.id,type,x.ref].join(':'),id:r.id,ref:x.ref,type,cash:true,incoming,
   company:r.company,currency:r.currency,partner,group:r.group||'',version:1,date:x.date,period:x.date.slice(0,7),
   cashAmount:Number(x.amount),sale:null,cost:null,basis:basis||x.ref,orderIds:orders,changeIds:r.changeId?[r.changeId]:[],
   ready:!!partner,reason:partner?'':'往来方待核对',lines:[],url:'air-funds.html?'+new URLSearchParams({tab,[param]:r.id})});
 }
 for(const r of f.receipts.filter(x=>x.state==='已到账')){
  const orders=f.claims.filter(c=>c.receipt===r.id&&c.state==='已确认').flatMap(c=>c.lines.map(l=>l.orderId));
  add('收款',r,r,'receipt',r.customer,orders,true,r.proof);
 }
 for(const r of [...f.requests,...f.refunds]){
  const refund=!!r.receipt,p=f.sources.find(p=>p.id===r.source),param=refund?'refund':'request';
  const orders=[r.orderId,p?.orderId,...(p?.confirmations||[]).flatMap(c=>c.orderIds||[])];
  const partner=refund?r.customer:p?.supplier;
  const slips=r.executions||((r.state==='已完成'&&r.ref&&r.date)?[r]:[]);
  for(const x of slips)add(refund?'客户退款':'付款',r,x,param,partner,orders,false,x.account);
  for(const x of r.returns||[])add('付款退回',r,x,param,partner,orders,true,x.basis);
 }
 return rows;
}
function matches(s,keyword){
 return !keyword||[s.id,s.ref,s.partner,s.group,s.parent,s.orderIds,s.changeIds,s.lines.map(l=>l.orderId)].join(' ').includes(keyword);
}
function ruleFor(s){
 return s.cash?'资金往来':s.parent?'结算差额':'业务结算';
}
function entriesFor(r){
 const entries=[];
 function pair(a,b,amount){
  if(!Number(amount))return;
  const accounts=amount>0?[a,b]:[b,a];
  accounts.forEach((account,i)=>entries.push({account,direction:i?'贷':'借',amount:Math.abs(Number(amount))}));
 }
 if(r.source.cash){
  const counter=['收款','客户退款'].includes(r.source.type)?'客户往来':'供应商往来';
  pair('银行存款',counter,r.source.cashAmount*(r.source.incoming?1:-1));
 }else{
  pair(r.source.internal?'内部应收':'客户往来','客票业务收入',r.sale);
  pair('客票业务成本','供应商往来',r.cost);
 }
 return entries;
}
function createVoucher(db,close,id,s,rule,role){
 const r=db.records.find(x=>x.id===id);
 must(r&&r.state==='待配置','请先完成本单核算准备，已生成的凭证从原任务办理');
 access(r.source,role);
 must(s&&stamp(s)===r.stamp&&!issues(s).length,'来源已变化，请撤回后按最新业务重新核对');
 must(rule===ruleFor(s),'请选择与来源一致的演示规则');
 must(close.periods.some(x=>x.period===r.period&&x.state==='开放'),'核算期间已关闭');
 must(!close.vouchers.some(v=>v.sourceKey===s.key&&v.state!=='已撤回'),'本单已有凭证任务');
 const entries=entriesFor(r);must(entries.length,'本次核对范围没有记账金额');
 const v={id:'HFPZ'+Date.now()+String(close.vouchers.length+1),preparation:r.id,source:s.id,sourceKey:s.key,sourceStamp:r.stamp,
  sourceType:s.type,version:s.version,partner:s.partner,group:s.group,ref:s.ref,orderIds:s.orderIds,changeIds:s.changeIds,
  company:s.company,currency:s.currency,businessPeriod:s.period||'待核',period:r.period,policy:rule+'（演示） · '+r.basis,
  internal:s.internal?'待核':'不涉及',internalRequired:!!s.internal,entries,expected:copy(entries),state:'待校验',checked:'',attempt:0,no:'',history:[]};
 close.vouchers.unshift(v);r.voucher=v.id;r.state='已生成';
 log(r,role,'按'+rule+'演示规则生成凭证任务 '+v.id);
 log(v,role,'来自 '+id+'，仅核算本次确认的金额');
 return v;
}
function checkSource(v,current){
 if(v.preparation)must(current&&v.sourceStamp===stamp(current)&&!issues(current).length,'原业务已变化，请从准备记录撤回原任务并重新核对');
}
function revoke(db,close,id,role){
 const r=db.records.find(x=>x.id===id),v=close.vouchers.find(x=>x.preparation===id&&x.id===r?.voucher);
 must(v&&['待校验','失败','待推送'].includes(v.state),'仅可撤回未推送或明确失败的任务');
 access(r.source,role);
 v.state=r.state='已撤回';log(v,role,'撤回本单凭证任务');log(r,role,'已撤回凭证及核算准备，保留原金额与历史');
}
function visible(rows,role){return role==='superadmin'?rows:roles[role]&&role!=='other'?rows.filter(s=>s.company===company):[];}
function stamp(s){if(s.cash)return JSON.stringify([s.key,s.company,s.currency,s.partner,s.date,s.cashAmount,s.incoming,s.basis,s.ready]);return JSON.stringify([s.key,s.company,s.currency,s.version,s.period,s.sale,s.cost,s.lines,s.ready]);}
function issues(s){const e=[];if(!s.ready)e.push(s.reason||'来源未完成结算确认');if(!s.company||!s.currency)e.push('公司或币种资料待补');if(s.locked&&!s.parent)e.push('原结算已关账或已有凭证，本页只读；后续差额由原单发起二次结算');if(!s.cash&&!valid(s.sale)&&!valid(s.cost))e.push('来源金额待核');return e;}
function active(db,s){return db.records.find(r=>r.source.key===s.key&&r.state!=='已撤回');}
function access(s,role){must(role==='superadmin'||role==='finance'&&s.company===company,'仅本公司核算财务可办理');}
function log(r,role,text){r.history.unshift({time:new Date().toLocaleString('zh-CN'),who:roles[role],text});}
function confirm(db,s,d,periods,role){access(s,role);must(!issues(s).length,issues(s).join('；'));must(!active(db,s),'本来源已有准备记录，请查看或撤回后重新核对');const scope=s.cash?['cashAmount']:['sale','cost'].filter(k=>d[k]===true);must(scope.length,'请选择本次准备范围');must(scope.every(k=>valid(s[k])),'所选金额尚未核定');if(scope.includes('cost'))must(s.lines.every(l=>l.confirmed===true),'存在暂估成本，不能作为已确认采购成本准备');must(periods.some(p=>p.period===d.period&&p.state==='开放'),'请选择开放的会计期间');must(String(d.basis||'').trim(),'请填写财务核对依据');must(s.cash||scope.length===2||String(d.exclusion||'').trim(),'请说明本次未纳入另一项金额的原因');
 const r={id:'HFHS'+Date.now()+String(db.records.length+1).padStart(2,'0'),source:copy(s),stamp:stamp(s),period:d.period,scope,sale:scope.includes('sale')?s.sale:null,cost:scope.includes('cost')?s.cost:null,basis:d.basis.trim(),exclusion:String(d.exclusion||'').trim(),state:'已核对',history:[]};db.records.unshift(r);log(r,role,'确认来源、期间与本次准备范围；未确认收入、税额或会计分录');return r;
}
function generate(db,id,s,periods,role){const r=db.records.find(r=>r.id===id);must(r,'准备记录不存在');access(r.source,role);must(r.state==='已核对','本记录已生成或已撤回，请查看原记录');must(s&&stamp(s)===r.stamp&&!issues(s).length,'来源已变化，请撤回后按最新结算重新核对');must(periods.some(p=>p.period===r.period&&p.state==='开放'),'会计期间已关闭，请撤回后重新核对');r.state='待配置';log(r,role,'已生成核算准备；科目、收入确认、税额及辅助核算待财务配置');return r;}
function withdraw(db,id,reason,role){const r=db.records.find(r=>r.id===id);must(r,'准备记录不存在');access(r.source,role);must(['已核对','待配置'].includes(r.state),'本记录不能重复撤回');must(String(reason||'').trim(),'请填写撤回原因');r.state='已撤回';log(r,role,'撤回核算准备：'+reason+'；保留原核对范围与金额');}
function demoRecords(db,rows,periods){
 if(db.recordDemoVersion)return db;
 db.recordDemoVersion=1;
 if(db.records.length)return db;
 const source=rows.find(s=>s.key==='charter:CH20260912001'&&!issues(s).length&&valid(s.sale)&&valid(s.cost)&&s.lines.every(l=>l.confirmed===true)),period=periods.find(p=>p.state==='开放');
 if(source&&period){const r=confirm(db,source,{sale:true,cost:true,period:period.period,basis:'演示核对：秋季包机已确认结算及成本明细',exclusion:''},periods,'finance');r.id='HFHS20261017DEMO01';generate(db,r.id,source,periods,'finance');}
 return db;
}
function load(){try{const db=JSON.parse(sessionStorage.getItem(key));if(db?.version===1)return db;}catch(_){}return {version:1,records:[]};}
function save(db){try{sessionStorage.setItem(key,JSON.stringify(db));return true;}catch(_){return false;}}
return {key,company,roles,sources,fundsSources,matches,ruleFor,createVoucher,checkSource,revoke,visible,stamp,issues,active,confirm,generate,withdraw,demoRecords,load,save};
});
