/* 航服票据、凭证与连接演示；不会调用税务、航空、银行或NC接口。 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AirClose=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const Template=typeof module==='object'&&module.exports?require('./air-template-model.js'):window.AirTemplate;
const company='北京凯撒航空服务有限公司',key='caesar-air-close-v1';
const roles={superadmin:{name:'超级管理员',id:'superadmin',kind:'superadmin',company,cost:true,write:true},ticket:{name:'孙丽 · 票务经办',company},approver:{name:'王强 · 审批主管',company},finance:{name:'李梅 · 票据核算',company},admin:{name:'刘洋 · 航服配置',company},manager:{name:'周伟 · 经营查询',company},operator:{name:'本团计调',company,cost:false,orders:['HF20261017001']},sales:{name:'销售顾问',company,cost:false,orders:['HF20261017001']},other:{name:'其他公司',company:'上海凯撒旅游'}};
const carriers=['中国国际航空','中国东方航空','中国南方航空','海南航空','法国航空','土耳其航空','卡塔尔航空','阿联酋航空','四川航空','深圳航空','厦门航空','吉祥航空'];
const copy=x=>JSON.parse(JSON.stringify(x)),round=n=>Math.round(Number(n)*100)/100,id=p=>p+Date.now()+Math.random().toString(36).slice(2,5);
function must(ok,msg){if(!ok)throw Error(msg);}
function text(x,label){must(String(x||'').trim(),label+'不能为空');return String(x).trim();}
function number(x){return x!==''&&x!==null&&x!==undefined&&Number.isFinite(Number(x));}
function amount(x,label='金额',zero=false){must(number(x)&&Number(x)>=(zero?0:0.01)&&Number(x)<1e12&&Math.abs(Number(x)*100-Math.round(Number(x)*100))<0.0001,label+'须为有效的两位小数金额');return round(x);}
function date(s){return /^\d{4}-\d{2}-\d{2}$/.test(s||'')&&Number.isFinite(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;}
function access(o,r,allowed){if(r==='superadmin')return;must(roles[r]&&o.company===roles[r].company,'不在当前公司范围内');if(allowed)must(allowed.includes(r),'当前岗位无权办理');}
function log(o,r,s){(o.history||=[]).unshift({time:new Date().toLocaleString('zh-CN'),who:roles[r].name,text:s});}
function source(db,sid,r){const s=db.sources.find(x=>x.id===sid);must(s,'未找到票据对应单据');access(s,r);must(!['sales','operator'].includes(r)||s.side==='销项'&&roles[r].orders.includes(s.order),'当前岗位无权查看该单据');return s;}
function visibleSources(db,r){return db.sources.filter(s=>(r==='superadmin'||s.company===roles[r]?.company)&&(!['sales','operator'].includes(r)||s.side==='销项'&&roles[r].orders.includes(s.order)));}
function visibleInvoices(db,r){const ids=new Set(visibleSources(db,r).map(x=>x.id));return db.invoices.filter(i=>(r==='superadmin'||i.company===roles[r]?.company)&&i.items.every(x=>ids.has(x.source)));}
function invoice(db,iid,r){const i=db.invoices.find(x=>x.id===iid);must(i&&visibleInvoices(db,r).includes(i),'未找到当前岗位可查看的发票');return i;}
const live=i=>!['已撤回','已退回','待补正'].includes(i.state);
function connectOrder(db,o,r='ticket'){
 must(o,'未找到当前机票订单，请返回订单列表核对');access(o,r);must(!['sales','operator'].includes(r)||roles[r].orders.includes(o.id),'当前岗位无权查看该订单');
 let s=db.sources.find(x=>x.side==='销项'&&x.order===o.id);const value=number(o.sale)&&number(o.service||0)?round(Number(o.sale)+Number(o.service||0)):null;
 if(!s){s={id:'ORDER-'+o.id,company:o.company,side:'销项',order:o.id,partner:o.customer,currency:o.currency,amount:value,received:Number(o.received||0),paid:0,date:o.createdDate||'',due:'',group:o.group||'',policy:'本单开票依据待核',history:[]};db.sources.push(s);}
 access(s,r);s.origin='air-order';s.issues=[];
 if(s.partner!==o.customer||s.currency!==o.currency||s.company!==o.company)s.issues.push('订单客户、币种或公司与原开票记录不一致，请回原订单核对');
 else {s.amount=value;s.received=Number(o.received||0);s.group=o.group||o.externalGroup||'';}
 if(!o.customer||!o.currency)s.issues.push('订单结算客户或币种缺失，请在原订单补齐');
 if(!number(value)||value<=0)s.issues.push('订单销售金额尚未确认，请在原订单核对');
 if(!s.byTicket&&!o.onDemand&&o.state!=='已出票')s.issues.push('本单尚未全部出票，本次可开票范围待财务确认；请先核对原订单');
 s.internal=o.customerType==='内部';
 const buyer=o.invoiceTitle?.trim()||o.customer;
 if((s.customerId&&s.customerId!==o.customerId)||(s.title&&s.title!==buyer&&db.invoices.some(i=>live(i)&&i.items.some(x=>x.source===s.id))))s.issues.push('购方档案或抬头与原分配不一致，请核对原订单');
 else {s.title=buyer;s.customerId=o.customerId||'';}
 const signature=JSON.stringify([o.company,o.customer,o.currency,value,o.state,s.internal,buyer,o.customerId]);
 if(!s.byTicket&&s.orderBasis&&s.orderBasis!==signature&&s.policy==='演示约定可申请'){s.policy='本单开票依据待核';s.policyBasis='';}
 s.orderBasis=signature;
 if(s.internal){s.policy='内部供票开票政策待财务确认';s.policyBasis='';}
 return s;
}
function invoiceIssues(db,s){const issues=[...(s.issues||[])];if(s.side==='销项'&&!['演示约定可申请','预收按约定开票'].includes(s.policy))issues.push(s.policy+'；由票据财务核对开票条件');if(!number(s.amount))issues.push('业务金额待核');return [...new Set(issues)];}
function confirmOrderInvoice(db,sid,d,r){const s=source(db,sid,r);access(s,r,['finance']);must(s.origin==='air-order'&&s.side==='销项','仅核对当前机票订单');must(!s.internal,'内部供票开票政策仍待财务确认，不能在本单放行');must(!s.issues?.length,(s.issues||[]).join('；'));const basis=text(d.basis,'本单开票核对依据');must(d.confirmed===true,'请确认已核对本单开票约定');s.policy='演示约定可申请';s.policyBasis=basis;log(s,r,'核对本单演示开票条件：'+basis+'；不确认正式税额或收入政策');return s;}
function connectPurchase(db,funds,sid,F,r='finance'){
 const p=F.get(funds,'sources',sid);access(p,r);must(!['sales','operator'].includes(r),'当前岗位无采购成本查看权限');
 let s=db.sources.find(x=>x.procurement===sid);if(!s){s={id:'PURCHASE-'+sid,company:p.company,side:'进项',order:p.agreement,procurement:sid,partner:p.supplier,currency:p.currency,amount:p.total,received:0,paid:0,date:p.date,due:p.date,group:p.group||'',policy:p.invoiceRequired?'按协议付款前须核验成本凭证':'按协议允许后补成本凭证',history:[]};db.sources.push(s);}
 must(s.order===p.agreement&&(!s.node||s.node===p.node)&&s.company===p.company&&s.partner===p.supplier&&s.currency===p.currency&&s.amount===p.total,'采购依据已变化，请先核对原采购及收票分配');s.paid=F.sourceBalance(funds,p).paid;return s;
}
function procurementView(db,funds,sid,F,r){const s=connectPurchase(db,funds,sid,F,r),p=F.get(funds,'sources',sid),balance=invoiceBalance(db,s.id);return {source:s,purchase:p,balance,payments:funds.requests.filter(x=>x.source===sid&&x.company===s.company),invoices:visibleInvoices(db,r).filter(i=>i.items.some(x=>x.source===s.id)),funds:F.sourceBalance(funds,p)};}
function invoiceMatches(db,i,query){return !query||[i.id,i.partner,i.no,...i.items.flatMap(x=>{const s=db.sources.find(s=>s.id===x.source);return [x.source,s?.order,s?.group,s?.procurement,s?.node,...(s?.orders||[]),...(s?.statements||[]).map(t=>t.id),...(s?.changes||[]).map(c=>c.id)];})].join(' ').includes(query);}
// 一张合开发票先按订单分配，再扣除本订单已冲及申请中的部分。
function invoiceBalance(db,sid,exclude=''){
 const s=db.sources.find(x=>x.id===sid);must(s,'票据来源不存在');
 let issued=0,pending=0,businessRed=0,redPending=0;
 for(const i of db.invoices.filter(i=>i.id!==exclude&&live(i))){
  const a=i.items.filter(x=>x.source===sid).reduce((n,x)=>n+Number(x.amount),0);
  if(i.state==='已完成'){
   issued+=i.kind==='红字'?-a:a;
   if(i.kind==='红字'&&i.reason==='业务退改')businessRed+=a;
  }else if(i.kind==='蓝字')pending+=a;
  else redPending+=a;
 }
 // 当前订单已含生效退改。没有订单明细的历史票据仍按原票和业务红字核定。
 const limit=number(s.amount)?round(s.amount-(s.currentOrder?0:businessRed)):null;
 const available=limit===null?0:Math.max(0,round(limit-issued-pending));
 const excess=limit===null?0:Math.max(0,round(issued-limit));
 return {amount:s.amount,limit,issued:round(issued),pending:round(pending),businessRed:round(businessRed),available,
   redPending:round(redPending),excess,correctable:Math.max(0,round(excess-redPending))};
}
function redLimits(db,blue,exclude=''){
 const refs=db.invoices.filter(i=>i.original===blue.id&&i.id!==exclude&&live(i));
 return blue.items.map(x=>{
  const s=db.sources.find(s=>s.id===x.source),b=invoiceBalance(db,x.source,exclude);
  const taken=refs.reduce((n,i)=>n+i.items.filter(y=>y.source===x.source).reduce((t,y)=>t+y.amount,0),0);
  const remaining=Math.max(0,round(x.amount-taken));
  return {source:x.source,order:s.order,allocated:x.amount,remaining,limit:b.limit,issued:b.issued,
   changes:s.changes||[],maximum:s.currentOrder?Math.min(remaining,b.correctable):remaining};
 });
}
function redItems(db,blue,d,exclude=''){
 const rows=redLimits(db,blue,exclude),remaining=round(rows.reduce((n,x)=>n+x.remaining,0));
 must(remaining>0,'超过原票剩余可红金额');
 if(d.reason==='信息更正'){
  if(d.amount!==undefined)must(amount(d.amount)===remaining,'纯信息更正须对原票剩余金额整票办理');
  return rows.filter(x=>x.remaining>0).map(x=>({source:x.source,amount:x.remaining}));
 }
 const selected=d.items||((d.source||rows.length===1)?[{source:d.source||rows[0].source,amount:d.amount}]:[]);
 must(selected.length&&new Set(selected.map(x=>x.source)).size===selected.length,'请选择受影响的订单，每单仅分配一次');
 const items=selected.map(x=>{
  const row=rows.find(y=>y.source===x.source),value=amount(x.amount);
  must(row&&value<=row.maximum,'红冲金额超过该订单退改差额或原票可红金额');
  return {source:x.source,amount:value,changes:row.changes.filter(c=>c.amount<0).map(c=>c.id)};
 });
 if(d.amount!==undefined)must(round(items.reduce((n,x)=>n+x.amount,0))===amount(d.amount),'红冲分配合计与本次金额不符');
 return items;
}
function refreshOrders(db,orders,business,funds,B,F,only=''){
 const all=new Map([...business.orders,...orders].map(o=>[o.id,o]));
 const current=[...all.values()].filter(o=>o.company===company&&(o.id===only||o.state==='已出票'||db.sources.some(s=>s.origin==='air-order'&&s.order===o.id)));
 F.syncOrders(funds,current,business);
 for(const o of current){
  const e=B.effect(business,o),f=funds.orders.find(x=>x.id===o.id);
  const s=connectOrder(db,{...o,sale:e.sale,service:0,received:f?F.received(funds,f):e.received},'superadmin');
  if(!s.currentOrder&&o.invoiceBasis&&!s.issues.length&&!s.internal)confirmOrderInvoice(db,s.id,{confirmed:true,basis:o.invoiceBasis},'superadmin');
  s.currentOrder=true;
  s.changes=business.changes.filter(c=>c.orderId===o.id&&c.effective&&Number(c.saleDelta)).map(c=>({id:c.id,amount:Number(c.saleDelta),type:c.type}));
  s.gross=number(o.sale)?round(Number(o.sale)+Number(o.service||0)):null;
  if(s.gross>0&&e.sale===0)s.issues=s.issues.filter(m=>!m.includes('销售金额尚未确认'));
 }
 if(only)must(current.some(o=>o.id===only),'未找到当前机票订单，请返回原单核对');
}
function refreshPurchases(db,funds,F,statements=[]){
 for(const p of funds.sources.filter(p=>p.company===company&&p.agreement&&!p.platform&&!p.deposit&&p.total>0)){
  let s=db.sources.find(x=>x.procurement===p.id);
  try{s=connectPurchase(db,funds,p.id,F,'superadmin');s.issues=[];}
  catch(e){if(!s)throw e;s.issues=[e.message];continue;}
  s.node=p.node;
  s.orders=[...new Set([p.orderId,...(p.confirmations||[]).flatMap(c=>c.orderIds||[])].filter(Boolean))];
  s.statements=statements.filter(t=>t.lines?.some(l=>l.id===p.id&&l.company===p.company&&l.currency===p.currency&&l.supplier===p.supplier&&l.agreement===p.agreement&&(!l.date||l.date===p.date)&&(!l.amount||l.amount===p.total)))
    .map(t=>({id:t.id,state:({confirmed:'已确认',draft:'草稿',submitted:'已提交',disputed:'有异议',pending:'待确认'})[t.state||t.status]||'待核对'}));
 }
}
function progress(db,s,b=invoiceBalance(db,s.id)){
 if(b.redPending)return '红冲中';
 if(b.excess)return '待红冲';
 if(db.invoices.some(i=>i.state==='待补正'&&i.items.some(x=>x.source===s.id)))return '待补正';
 if(b.pending)return '开票中';
 if(s.issues?.length||b.limit===null||b.available&&invoiceIssues(db,s).length)return '待核对';
 if(b.limit===0)return '无需开票';
 return s.side==='销项'?(b.available?(b.issued?'部分开票':'待开票'):'已开齐'):(b.available?(b.issued?'部分收回':'待收票'):'已收齐');
}
function validateItems(db,items,r,exclude=''){
 must(items?.length,'至少选择一张业务单据');must(new Set(items.map(x=>x.source)).size===items.length,'单据重复选择');
 const rows=items.map(x=>({source:x.source,amount:amount(x.amount)})),ss=rows.map(x=>source(db,x.source,r)),s=ss[0];
 must(ss.every(x=>!(x.issues||[]).length),ss.flatMap(x=>x.issues||[]).join('；'));
 must(ss.every(x=>x.company===s.company&&x.partner===s.partner&&(x.title||x.partner)===(s.title||s.partner)&&(x.customerId||'')===(s.customerId||'')&&x.currency===s.currency&&x.side===s.side),'不同销售公司、购方／供应商、币种或收开票方向不可合并');
 rows.forEach(x=>must(x.amount<=invoiceBalance(db,x.source,exclude).available,'申请／收票金额超过该单可用金额'));return {rows,s};
}
function requestInvoice(db,d,r='ticket',iid=''){
 access({company},r,['ticket']);const old=iid?invoice(db,iid,r):null;must(!old||old.state==='已退回','仅退回申请可重提');
 const {rows,s}=validateItems(db,d.items,r,iid);must(s.side==='销项','开票申请仅选择销项单据');must(rows.every(x=>['演示约定可申请','预收按约定开票'].includes(source(db,x.source,r).policy)),'当前开票约定待财务确认');
 const item=text(d.item,'开票项目'),basis=text(d.basis,'申请依据'),title=text(d.title,'购买方名称'),taxNo=text(d.taxNo,'购方税号／个人抬头依据');
 if(s.currentOrder)must(title===s.title,'申请购方与订单开票对象不一致');
 const row={id:iid||id('HFKP'),company:s.company,currency:s.currency,partner:s.partner,side:'销项',kind:'蓝字',reason:'',original:'',items:rows,amount:round(rows.reduce((n,x)=>n+x.amount,0)),title,taxNo,item,basis,invoiceType:d.invoiceType||'税务发票',state:'审批中',applicant:r,no:'',issuedDate:'',history:old?.history||[],attempt:0};
 must(['税务发票','电子客票凭证'].includes(row.invoiceType),'请选择票据类型');if(old)Object.assign(old,row);else db.invoices.unshift(row);log(row,r,'提交开票申请；收款状态独立核对');return old||row;
}
function recheckInvoice(db,i,r){if(i.side!=='销项')return;
 if(i.kind==='红字'){
  const blue=invoice(db,i.original,r);
  must(blue.state==='已完成','请核对原蓝字发票');
  const items=redItems(db,blue,i,i.id);
  must(items.every(x=>i.items.some(y=>y.source===x.source&&y.amount===x.amount)),'原分配变化，请退回重新核对');
  return;
 }validateItems(db,i.items,r,i.id);must(i.items.every(x=>{const s=source(db,x.source,r);return (!s.currentOrder||s.title===i.title)&&!invoiceIssues(db,s).length;}),'原订单或开票约定已变化，请退回核对');}
function changedBeforeIssue(db,i,r){
 if(!['待开票','开票失败'].includes(i.state)||i.side!=='销项')return '';
 try{recheckInvoice(db,i,r);return '';}catch(e){return e.message;}
}
function returnForReview(db,id,r){
 const i=invoice(db,id,r);access(i,r,['finance']);
 const reason=changedBeforeIssue(db,i,r);must(reason,'仅可退回开具前依据发生变化的申请');
 i.state='已退回';log(i,r,'退回重新核对，释放原占用。'+reason);
}
function reviewInvoice(db,iid,decision,opinion,r){const i=invoice(db,iid,r);access(i,r,['approver']);must(i.state==='审批中','当前申请不在审批中');must(r==='superadmin'||i.applicant!==r,'不能审批本人申请');opinion=text(opinion,'审批意见');must(['通过','退回'].includes(decision),'审批结果无效');if(decision==='通过')recheckInvoice(db,i,r);i.state=decision==='通过'?'待开票':'已退回';log(i,r,decision+'：'+opinion);}
function withdrawInvoice(db,iid,r){const i=invoice(db,iid,r);must((r==='superadmin'||i.applicant===r)&&i.state==='审批中','仅申请人可撤回审批中申请');i.state='已撤回';log(i,r,'撤回申请，释放占用金额');}
function beginInvoice(db,iid,r){const i=invoice(db,iid,r);access(i,r,['finance']);must(['待开票','开票失败'].includes(i.state),'仅待开票或明确失败可发起；结果待查须先查证');recheckInvoice(db,i,r);i.state='开票中';i.attempt++;log(i,r,'发起演示开票，第'+i.attempt+'次');}
function invoiceResult(db,iid,d,r,query=false){const i=invoice(db,iid,r);access(i,r,['finance']);must(i.state===(query?'结果待查':'开票中'),'当前状态不能登记该结果');must(['成功','失败','待查'].includes(d.result),'请选择明确结果');const basis=text(d.basis,'回执依据');
 if(d.result==='成功'){const no=text(d.no,'发票或凭证号码');must(date(d.date),'开具日期无效');must(!db.invoices.some(x=>x.id!==i.id&&x.company===i.company&&x.no===no&&x.state==='已完成'),'该票据号码已登记，不能重复计入');Object.assign(i,{no,issuedDate:d.date,state:'已完成'});}else i.state=d.result==='失败'?'开票失败':'结果待查';log(i,r,(query?'查证':'登记')+'结果 '+d.result+'；'+basis);}
function requestRed(db,iid,d,r){const original=invoice(db,iid,r);access(original,r,['ticket']);must(original.kind==='蓝字'&&original.state==='已完成'&&original.side==='销项','须从已开蓝字发票申请红冲');must(['业务退改','信息更正'].includes(d.reason),'请选择红冲原因');
 const basis=text(d.basis,'退改／更正依据'),items=redItems(db,original,d);
 const a=round(items.reduce((n,x)=>n+x.amount,0));
 const i={...copy(original),id:id('HFHZ'),kind:'红字',original:iid,reason:d.reason,amount:a,items,basis,state:'审批中',no:'',issuedDate:'',history:[],applicant:r,attempt:0};db.invoices.unshift(i);log(i,r,'申请'+d.reason+'红冲；原蓝字保留');return i;
}
function receiveInvoice(db,d,r,iid=''){access({company},r,['finance']);const old=iid?invoice(db,iid,r):null;must(!old||old.side==='进项'&&old.state==='待补正','仅待补正成本凭证可重新核验');const {rows,s}=validateItems(db,d.items,r,iid);must(s.side==='进项','收票须选择采购成本单据');if(old)must(old.company===s.company&&old.partner===s.partner&&old.currency===s.currency,'补正不能变更原供应商、公司及币种');if(old)must(rows.length===old.items.length&&rows.every(l=>old.items.some(x=>x.source===l.source)),'补正须保留原采购分配');
 const no=text(d.no,'成本凭证号码'),basis=text(d.basis,'收票依据');must(date(d.date),'收票日期无效');must(!db.invoices.some(i=>i.id!==iid&&i.company===s.company&&i.partner===s.partner&&i.no===no&&i.state==='已完成'),'同一供应商成本凭证号码重复');must(['电子客票凭证','税务发票','境外费用凭证','包机协议凭据'].includes(d.invoiceType),'请选择成本凭证类别');const i={id:iid||id('HFSP'),company:s.company,currency:s.currency,partner:s.partner,side:'进项',kind:'蓝字',reason:'',original:'',amount:round(rows.reduce((n,x)=>n+x.amount,0)),items:rows,title:s.partner,taxNo:'按原凭证核验',item:d.invoiceType,basis,invoiceType:d.invoiceType,state:'已完成',applicant:r,no,issuedDate:d.date,history:old?.history||[]};if(old){log(old,r,'补正前：'+old.no+' / '+old.amount+'；补正后：'+no+' / '+i.amount+'；'+basis);Object.assign(old,i);}else db.invoices.unshift(i);log(old||i,r,'登记已核成本凭证；不代替付款或会计确认');return old||i;}
function returnReceipt(db,iid,basis,r){const i=invoice(db,iid,r);access(i,r,['finance']);must(i.side==='进项'&&i.state==='已完成','仅已收成本凭证可退回补正');basis=text(basis,'退回补正依据');i.state='待补正';log(i,r,'退回补正：'+i.no+' / '+i.amount+'；'+basis+'；原票及分配保留，核验后恢复已收金额');}
function correctReceipt(db,iid,d,r){const i=invoice(db,iid,r);access(i,r,['finance']);must(i.side==='进项'&&i.kind==='蓝字'&&i.state==='已完成','仅已收成本凭证可更正');const basis=text(d.basis,'更正依据'),no=text(d.no,'更正后号码');must(!db.invoices.some(x=>x.id!==i.id&&x.company===i.company&&x.partner===i.partner&&x.no===no&&x.state==='已完成'),'成本凭证号码重复');log(i,r,'更正号码 '+i.no+' → '+no+'；'+basis+'；金额保持');i.no=no;}
function voucher(db,vid,r){const v=db.vouchers.find(x=>x.id===vid);must(v,'未找到凭证任务');access(v,r,['finance','manager']);return v;}
function entryTotals(v){return {debit:round(v.entries.filter(x=>x.direction==='借').reduce((n,x)=>n+Number(x.amount),0)),credit:round(v.entries.filter(x=>x.direction==='贷').reduce((n,x)=>n+Number(x.amount),0))};}
function voucherBasis(v){return JSON.stringify([v.company,v.currency,v.source,v.period,v.policy,v.internal,v.entries]);}
function voucherIssues(db,v){const t=entryTotals(v),e=[];
 if(v.expected&&(v.expected.length!==v.entries.length||v.expected.some((x,i)=>x.amount!==v.entries[i].amount||x.direction!==v.entries[i].direction)))e.push('方向或金额与已核对来源不符');
 if(v.internalRequired&&v.internal==='不涉及')e.push('本单需核对内部往来');
 if(!v.entries.length||v.entries.some(x=>!x.account||!['借','贷'].includes(x.direction)||!number(x.amount)||Number(x.amount)<=0))e.push('凭证分录资料未齐');if(t.debit!==t.credit)e.push('借贷不平');if(!db.periods.some(p=>p.period===v.period&&p.state==='开放'))e.push('会计期间未开放');if(!v.policy)e.push('科目及确认依据待核');if(v.internal==='待核')e.push('内部双方对应未核实');return e;}
function editVoucher(db,vid,d,r){const v=voucher(db,vid,r);access(v,r,['finance']);must(['待校验','失败'].includes(v.state),'在途、待查及成功凭证不可覆盖');must(date(d.period+'-01'),'会计期间无效');must(['不涉及','已核对','待核'].includes(d.internal),'内部往来核对情况无效');must(Array.isArray(d.entries)&&d.entries.length>=2,'至少两条分录');const entries=d.entries.map(x=>({account:text(x.account,'科目'),direction:x.direction,amount:amount(x.amount)}));must(entries.every(x=>['借','贷'].includes(x.direction)),'借贷方向无效');if(v.expected)must(v.expected.length===entries.length&&v.expected.every((x,i)=>x.amount===entries[i].amount&&x.direction===entries[i].direction),'请保留已核对来源的方向及金额');
 Object.assign(v,{period:d.period,policy:text(d.policy,'科目及确认依据'),internal:d.internal,entries,state:'待校验',checked:''});log(v,r,'修订核算资料，等待重新校验');}
function validateVoucher(db,vid,r){const v=voucher(db,vid,r);access(v,r,['finance']);must(['待校验','失败'].includes(v.state),'当前任务不能重新校验');const e=voucherIssues(db,v);must(!e.length,e.join('；'));v.checked=voucherBasis(v);v.state='待推送';log(v,r,'借贷、期间及业务依据校验通过');}
function withdrawVoucherCheck(db,vid,r){const v=voucher(db,vid,r);access(v,r,['finance']);must(v.state==='待推送','只有尚未推送的任务可撤销校验');v.state='待校验';v.checked='';log(v,r,'撤销校验，核算资料须重新核对');}
function beginVoucher(db,vid,r){const v=voucher(db,vid,r);access(v,r,['finance']);must(v.state==='待推送','仅校验通过的任务可推送，待查先查询');must(v.checked===voucherBasis(v)&&!voucherIssues(db,v).length,'资料变化或期间状态改变，请重新核对');v.state='推送中';v.attempt++;log(v,r,'发起演示推送；同一任务保留');}
function voucherResult(db,vid,d,r,query=false){const v=voucher(db,vid,r);access(v,r,['finance']);must(v.state===(query?'结果待查':'推送中'),'当前状态不能登记该结果');must(['成功','失败','待查'].includes(d.result),'请选择结果');const basis=text(d.basis,'返回依据');if(d.result==='成功'){const no=text(d.no,'NC凭证号');must(!db.vouchers.some(x=>x.id!==vid&&x.company===v.company&&x.period===v.period&&x.no===no),'凭证号已对应其他任务');v.no=no;v.state='已成功';}else v.state=d.result==='失败'?'失败':'结果待查';log(v,r,(query?'查证':'登记')+'返回 '+d.result+'；'+basis);}
function configAccess(r){access({company},r,['admin']);}
function saveTemplate(db,tid,d,r){configAccess(r);const t=db.templates.find(x=>x.id===tid);must(t,'未找到航司模板');const required=[...new Set(String(d.required||'').split(/[,，\s]+/).filter(Boolean))];must(required.every(x=>['姓名','证件号码','航班','出行日期','英文姓名','出生日期','证件有效期','国籍'].includes(x)),'存在未支持的必填字段');must(['姓名','证件号码','航班','出行日期'].every(x=>required.includes(x)),'必填字段须包含姓名、证件号码、航班、出行日期');must(['可用演示','停用'].includes(d.state),'模板状态无效');const basis=text(d.basis,'版本依据'),layout=d.layout?Template.validate(d.layout):Template.layout(t);const before={required:t.required,state:t.state,layout:Template.layout(t),basis:t.basis};Object.assign(t,{state:d.state,required,basis,layout,revision:(t.revision||1)+1});log(t,r,'保存第'+t.revision+'次配置：'+layout.name+'；正式航司格式仍待确认');t.history[0].before=copy(before);t.history[0].after=copy({required,state:t.state,layout,basis});}
function saveMapping(db,mid,d,r){configAccess(r);const m=db.mappings.find(x=>x.id===mid);must(m,'未找到导入规则');const cols=String(d.columns||'').split(/[,，]/).map(x=>x.trim()).filter(Boolean);must(new Set(cols).size===cols.length&&cols.length===m.fields.length,'表头须一一对应，不能重复或遗漏');Object.assign(m,{columns:cols,basis:text(d.basis,'字段对应依据')});log(m,r,'保存导入字段对应');}
function configureConnection(db,cid,d,r){configAccess(r);const c=db.connections.find(x=>x.id===cid);must(c,'连接不存在');must(c.state!=='结果待查','结果待查须先查询，不可换配置');must(['启用演示','停用'].includes(d.enabled),'请选择连接状态');must(['人工复核','唯一同号同额建议'].includes(d.rule),'不允许未批准的自动确认规则');Object.assign(c,{enabled:d.enabled,rule:d.rule,basis:text(d.basis,'配置依据'),state:'未测试'});log(c,r,'保存演示连接配置');}
function testConnection(db,cid,d,r,query=false){configAccess(r);const c=db.connections.find(x=>x.id===cid);must(c&&c.enabled==='启用演示','连接已停用');must(query?c.state==='结果待查':c.state!=='结果待查','结果待查须先查询');must(['成功','失败','待查'].includes(d.result),'连接结果无效');const basis=text(d.basis,'测试依据');c.state={成功:'连接成功',失败:'连接失败',待查:'结果待查'}[d.result];log(c,r,(query?'查询':'测试')+'演示连接：'+d.result+'；'+basis);return c;}
const pnrSample='PNR|AB12CD\nPAX|张建国|ZHANG/JIANGUO|E10000001\nSEG|CA931|2026-11-20|PEK|FRA';
const ocrSample='演示截图识别样例01';
function parseAssist(kind,input,db){input=String(input||'').trim();if(kind==='截图识别'){must(input===ocrSample,'仅支持指定演示截图样例；其他截图请人工核录，不会假报识别成功');return {kind,identity:input,pnr:'AB12CD',name:'张建国',english:'ZHANG/JIANGUO',docNo:'E10000001',flight:'CA931',date:'2026-11-20',from:'PEK',to:'FRA',needs:['证件号码','出行日期'],reviewed:false};}
 must(kind==='订座转换','转换类型无效');const mapping=db?.mappings.find(x=>x.id==='PNR');if(mapping)input=input.split(/\r?\n/).map(line=>{const cells=line.split('|'),i=mapping.columns.indexOf(cells[0]);if(i>=0)cells[0]=['PNR','PAX','SEG'][i];return cells.join('|');}).join('\n');const lines=input.split(/\r?\n/).filter(Boolean).map(x=>x.split('|'));must(lines.length===3&&lines.filter(x=>x[0]==='PNR').length===1&&lines.filter(x=>x[0]==='PAX').length===1&&lines.filter(x=>x[0]==='SEG').length===1,'仅支持一位乘客一条航段的演示订座格式；请按样例核录');const p=lines.find(x=>x[0]==='PNR'),n=lines.find(x=>x[0]==='PAX'),l=lines.find(x=>x[0]==='SEG');must(p.length===2&&n.length===4&&l.length===5&&/^[A-Z0-9]{6}$/.test(p[1])&&date(l[2])&&/^[A-Z]{3}$/.test(l[3])&&/^[A-Z]{3}$/.test(l[4])&&l[3]!==l[4],'订座编号或航段格式有误');return {kind,identity:input,pnr:p[1],name:text(n[1],'姓名'),english:n[2],docNo:n[3],flight:l[1],date:l[2],from:l[3],to:l[4],needs:['乘客与航段'],reviewed:false};}
function assistDraft(db,parsed,d,r,ordersApi,ordersDb){access({company},r,['ticket']);must(parsed&&d.reviewed===true,'请逐项复核识别结果后确认');const signature=[parsed.pnr,d.docNo,d.name,d.flight,d.date,d.from,d.to].join('|');must(!db.assists.some(a=>a.identity===signature)&&!ordersDb.orders.some(o=>o.people.some(p=>p.docNo===d.docNo&&p.name===d.name)&&o.legs.some(l=>l.flight===d.flight&&l.date===d.date&&l.from===d.from&&l.to===d.to)&&o.tickets.some(t=>t.pnr===parsed.pnr)),'本内容已建草稿，请进入原订单');must(date(d.date)&&ordersApi.airports[d.from]&&ordersApi.airports[d.to]&&d.from!==d.to,'日期或机场待核');const o=ordersApi.blank();Object.assign(o,{id:id('HFAS'),customer:text(d.customer,'结算客户'),people:[{...ordersApi.person(id('P'),text(d.name,'乘客姓名')),english:d.english||'',docNo:d.docNo||'',birth:'',expiry:'',nationality:''}],legs:[ordersApi.leg('L1',d.from,d.to,d.date,text(d.flight,'航班'))],priceBasis:'辅助识别后人工核对；采购与销售金额待填',state:'草稿'});ordersApi.syncTickets(o);o.tickets.forEach(t=>t.pnr=parsed.pnr);ordersDb.orders.unshift(o);db.assists.unshift({id:id('AS'),identity:signature,kind:parsed.kind,order:o.id,time:new Date().toLocaleString('zh-CN')});return o;}
function seed(){const db={version:1,sources:[],invoices:[],vouchers:[],templates:[],connections:[],mappings:[],assists:[],periods:[{period:'2026-09',state:'已关账'},{period:'2026-10',state:'开放'},{period:'2026-11',state:'开放'},{period:'2026-12',state:'开放'}]};
 const src=(id,side,order,partner,value,paid=0,extra={})=>({id,company,side,order,partner,currency:'CNY',amount:value,received:side==='销项'?paid:0,paid:side==='进项'?paid:0,date:'2026-10-17',due:'2026-10-31',group:'',policy:'演示约定可申请',...extra});
 db.sources=[src('OUT-01','销项','HF20261017S04','华远科技有限公司',10000,10000),src('OUT-02','销项','HF20261017S05','华远科技有限公司',3000,0),src('OUT-03','销项','HF20261017S03','张建国',8100,8100),src('OUT-04','销项','HF20261017001','北京凯撒国际旅行社',16400,0,{group:'EU20260715001',policy:'待确认'}),src('IN-01','进项','HF20261017S03','中国国际航空',8000,8000),src('IN-02','进项','CH20260912001','海南航空',640000,128000),src('IN-03','进项','HF-AG-DEMO-01','北京环球票务',9400,9400),src('PRE-01','销项','YS20261017001','环游同行旅行社',10000,10000,{policy:'预收开票节点待确认'})];
 const blue=requestInvoice(db,{items:[{source:'OUT-03',amount:8100}],title:'张建国',taxNo:'个人抬头',item:'客票服务',basis:'演示开票申请依据'},'ticket');blue.id='HFKP-DEMO-01';reviewInvoice(db,blue.id,'通过','演示已审','approver');beginInvoice(db,blue.id,'finance');invoiceResult(db,blue.id,{result:'成功',no:'DEMO-FP-8100',date:'2026-10-17',basis:'演示开票回执'},'finance');
 receiveInvoice(db,{items:[{source:'IN-02',amount:320000}],no:'DEMO-IN-CH-01',date:'2026-10-16',basis:'演示包机收票凭据',invoiceType:'包机协议凭据'},'finance');
 const v=(vid,source,period,value,more={})=>({id:vid,company,currency:'CNY',source,businessPeriod:period,period,policy:'演示核算依据；正式科目与税额待财务确认',internal:'不涉及',entries:[{account:'演示应收',direction:'借',amount:value},{account:'演示业务收入',direction:'贷',amount:value}],state:'待校验',no:'',checked:'',attempt:0,history:[],...more});
 db.vouchers=[v('NC-AIR-01','HFJS20261017003','2026-10',10000),v('NC-AIR-02','HFJS20261017002','2026-10',8100,{entries:[{account:'演示应收',direction:'借',amount:8100},{account:'演示业务收入',direction:'贷',amount:8000}]}),v('NC-AIR-03','HFJS20260901001','2026-09',81000,{internal:'待核'})];
 db.templates=carriers.flatMap((carrier,n)=>['2026.1','2026.2'].map(version=>({id:'TPL-'+n+'-'+version,company,carrier,version,state:'可用演示',required:['姓名','证件号码','航班','出行日期'],basis:'演示字段清单；正式航司格式待确认',history:[]})));
 db.connections=['中航信白屏','航司平台','银行直连','NC财务'].map((name,n)=>({id:'CON-'+n,company,name,account:'演示账户 ****'+(1000+n),enabled:'启用演示',rule:'人工复核',basis:'独立测试场景，无真实凭据',state:'未测试',history:[]}));
 db.mappings=[{id:'BSP',company,name:'BSP日报',fields:['交易类型','出票日期','票号','航司订单号','采购结算额'],columns:['交易类型','出票日期','票号','航司订单号','采购结算额'],basis:'演示日报字段',history:[]},{id:'PNR',company,name:'订座文本',fields:['订座编号','乘客','航段'],columns:['PNR','PAX','SEG'],basis:'单人单段演示格式',history:[]}];return db;}
function load(){try{const d=JSON.parse(sessionStorage.getItem(key));if(d?.version===1)return d;}catch(_){}return seed();}
function save(db){try{sessionStorage.setItem(key,JSON.stringify(db));return true;}catch(_){return false;}}
return {changedBeforeIssue,returnForReview,redLimits,refreshOrders,refreshPurchases,progress,connectOrder,invoiceIssues,confirmOrderInvoice,connectPurchase,procurementView,invoiceMatches,returnReceipt,company,key,roles,carriers,copy,round,id,must,text,number,amount,date,access,log,source,visibleSources,visibleInvoices,invoice,invoiceBalance,requestInvoice,reviewInvoice,withdrawInvoice,beginInvoice,invoiceResult,requestRed,receiveInvoice,correctReceipt,voucher,entryTotals,voucherIssues,editVoucher,validateVoucher,withdrawVoucherCheck,beginVoucher,voucherResult,saveTemplate,saveMapping,configureConnection,testConnection,pnrSample,ocrSample,parseAssist,assistDraft,seed,load,save};
});
