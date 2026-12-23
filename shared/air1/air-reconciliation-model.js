(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AirReconciliation=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
const key='caesar-air1-reconciliation-v1',company='北京凯撒航空服务有限公司';
const roles={superadmin:{name:'超级管理员',id:'superadmin',kind:'superadmin',company,cost:true,write:true},finance:{name:'李梅 · 对账会计',id:'li',company},supervisor:{name:'王强 · 财务复核',id:'wang',company},ticket:{name:'孙丽 · 票务',id:'sun',company},other:{name:'其他公司',id:'other',company:'上海凯撒旅游'}};
const kinds=['BSP账单','平台订单','银行流水','内部供票'],copy=x=>JSON.parse(JSON.stringify(x)),round=n=>Math.round((Number(n)+Number.EPSILON)*100)/100,sum=a=>round(a.reduce((n,x)=>n+Number(x),0)),id=p=>p+Date.now()+Math.random().toString(36).slice(2,6);
const must=(c,t)=>{if(!c)throw Error(t);},validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function money(v){must(v!==''&&v!=null&&Number.isFinite(Number(v))&&Math.abs(Number(v)*100-Math.round(Number(v)*100))<0.00001,'金额须为有效数字且最多两位小数');return round(v);}
function get(db,n){const s=db.sheets.find(s=>s.id===n);must(s,'对账单不存在');return s;}
function access(s,role,allowed){if(role==='superadmin')return;must(roles[role]&&s.company===roles[role].company&&(!allowed||allowed.includes(role)),'当前岗位无权办理此公司对账');}
function editable(s,role){access(s,role,['finance']);must(['待核对','退回补充'].includes(s.state),'审批中及已确认对账不可改动');}
function log(s,role,text){s.history.unshift({who:roles[role].name,time:new Date().toLocaleString('zh-CN'),text});}
// 待取账的日历项只用于显示，拿到资料后才写入正式对账单。
function pendingPeriods(db){
 return db.calendar.filter(c=>!db.sheets.some(s=>duplicateSheet(s,{...c,kind:'BSP账单'})))
  .map(c=>({...c,kind:'BSP账单',partner:'国际航协结算组织',calendarId:c.id,id:'',state:'待导入',external:[],system:[],matches:{},resolutions:{}}));
}
function incomplete(s){return purchase(s)&&(!s.external.length||s.pendingFile||s.partial);}
function scopeMatch(db,d){
 const same=db.sheets.filter(s=>s.kind===d.kind&&s.company===d.company&&s.account===d.account&&s.currency===d.currency);
 const exact=same.find(s=>s.from===d.from&&s.to===d.to);
 const overlap=same.filter(s=>s.from<=d.to&&s.to>=d.from);
 return {exact,overlap};
}
function duplicateSheet(s,d){
 if(s.kind!==d.kind||s.company!==d.company)return false;
 if(d.kind==='内部供票'&&d.internalRefs?.length){
   const used=s.internalRefs||s.system.filter(x=>x.source).map(x=>x.ref);
   return d.internalRefs.some(ref=>used.includes(ref));
 }
 if(purchase(d)&&s.account===d.account&&s.currency===d.currency&&s.from<=d.to&&s.to>=d.from)return true;
 return s.account===d.account&&s.currency===d.currency&&s.period===d.period&&(s.kind!=='内部供票'||s.group===d.group);
}
function create(db,d,role){access({company:d.company},role,['finance']);must(kinds.includes(d.kind),'请选择对账类型');must(d.account?.trim()&&d.partner?.trim()&&d.period?.trim()&&d.basis?.trim(),'请填写账户、对账方、账期和账单依据');must(['CNY','USD','EUR'].includes(d.currency)&&validDate(d.from)&&validDate(d.to)&&d.from<=d.to,'币种或对账日期不正确');must(!db.sheets.some(s=>duplicateSheet(s,d)),'本账户币种账期已有对账单，请进入原单');if(d.kind==='内部供票'){must(['同法人','跨法人'].includes(d.relation)&&d.group&&d.sellerLegal&&d.buyerLegal,'内部供票须明确法人公司、关系及团号');must((d.sellerLegal===d.buyerLegal)===(d.relation==='同法人'),'法人公司与结算关系不一致');}const s={...copy(d),id:id('HFDZ'),state:'待核对',external:[],system:[],matches:{},resolutions:{},history:[],imports:[],applicant:'',paymentSource:''};db.sheets.unshift(s);log(s,role,'建立对账单');return s;}
const types={BSP账单:['出票','退票','ADM补收','ACM贷项'],平台订单:['出票','退票','充值','退回银行'],银行流水:['收款','付款','客户退款','付款退回','手续费'],内部供票:['内部供票']};
function normalize(s,d){const r={id:d.id||id('DZL'),ref:String(d.ref||'').trim(),kind:d.kind,date:d.date,amount:money(d.amount),original:String(d.original||'').trim(),orderId:d.orderId||'',carrier:d.carrier||'',account:d.account||s.account,currency:d.currency||s.currency,company:d.company||s.company,party:d.party||s.partner,group:d.group||s.group||'',period:d.period||s.period,settlement:d.settlement||'',source:d.source||'',
  airlineOrder:String(d.airlineOrder||'').trim(),version:String(d.version||'').trim(),originalDate:d.originalDate||'',
  paid:!!d.paid,allocation:d.allocation||'',basis:d.basis||s.basis};must(types[s.kind].includes(r.kind),'交易类型不适用于当前对账');must(r.ref&&validDate(r.date)&&r.date>=s.from&&r.date<=s.to,'交易号、日期必填，日期须在本期范围');must(r.company===s.company&&r.currency===s.currency&&r.account===s.account,'记录的公司、账户或币种不属于当前对账单');must(r.period===s.period,'记录不属于当前账期');if(r.originalDate)must(validDate(r.originalDate)&&r.originalDate<=r.date,'请核对原交易日期');if(s.kind==='平台订单')must(r.carrier&&r.carrier===s.partner,'航司与当前平台账户不一致');if(s.kind==='内部供票')must(r.group===s.group&&r.period===s.period,'内部供票须属于本团号及期间');if(['退票','ACM贷项','付款','客户退款','手续费','退回银行'].includes(r.kind))must(r.amount<0,'本交易请使用负数金额');else if(s.kind!=='内部供票')must(r.amount>0,'本交易请使用正数金额');return r;}
function rowKey(s,r){return [r.company,r.currency,r.account,s.kind==='平台订单'?r.carrier+'|'+(r.airlineOrder||''):'',r.ref,r.kind].join('|');}
function addRows(s,side,records,role,file='手工核录'){editable(s,role);must(['external','system'].includes(side)&&records.length,'请选择对账一侧并填写明细');const normalized=records.map(r=>normalize(s,r));must(new Set(normalized.map(r=>rowKey(s,r))).size===normalized.length,'本次资料包含重复交易，请先纠正');must(normalized.every(r=>!s[side].some(x=>rowKey(s,x)===rowKey(s,r))),'相同账户的交易已存在，不能重复导入');s[side].push(...normalized);s.imports.unshift({name:file,side,rows:normalized.length,time:new Date().toLocaleString('zh-CN')});for(const r of rows(s))if(r.resolution&&r.issue!==r.resolution.issue){keepCorrection(s,r.id);delete s.resolutions[r.id];}log(s,role,'录入'+(side==='external'?'对方':'系统')+'资料 '+normalized.length+'行 · '+file);return normalized;}
function platformTicket(s,x){
  return s.kind==='平台订单'&&['出票','退票'].includes(x.kind);
}
function purchase(s){return s.kind==='BSP账单'||s.kind==='平台订单';}
// 平台扣、退以航司订单分组。双方流水号可能不同，退回余额另核原扣款。
function conflict(s,e,r,compareRef=true){
  if (e.kind!==r.kind || e.company!==r.company || e.account!==r.account || e.currency!==r.currency || e.period!==r.period) return '交易范围不符';
  if (s.kind==='银行流水') {
    if(e.party!==r.party)return '对方不符';
    if(['付款退回','客户退款'].includes(e.kind)&&(!e.original||e.original!==r.original))return '原款不符';
    return '';
  }
  if(e.ref!==r.ref&&(compareRef||!platformTicket(s,e)))return '交易号不符';
  if(s.kind==='内部供票'&&(e.party!==r.party||e.group!==r.group||!e.version||e.version!==r.version))return '通行号或版本不符';
  if(s.kind==='平台订单'){
    if(e.carrier!==r.carrier||e.airlineOrder!==r.airlineOrder||(['出票','退票'].includes(e.kind)&&!e.airlineOrder))return '航司订单不符';
    if(e.kind==='退票'&&(!e.original||e.original!==r.original))return '原扣款不符';
  }
  if(s.kind==='BSP账单'&&['退票','ADM补收','ACM贷项'].includes(e.kind)&&(!e.original||e.original!==r.original))return '原票不符';
  return '';
}
function compatible(s,e,r){return !conflict(s,e,r);}
function used(s,systemId,except=''){return sum(Object.entries(s.matches).filter(([k])=>k!==except).flatMap(([,a])=>a.filter(l=>l.id===systemId).map(l=>l.amount)));}
// 同订单但两侧流水编号不同时只列人工候选，不能静默配对。
function candidate(s,e,r){return !conflict(s,e,r,false);}
function candidates(s,e){
  return s.system.filter(r=>candidate(s,e,r)&&Math.abs(r.amount)>used(s,r.id,e.id))
    .map(r=>({...r,available:round(Math.abs(r.amount)-used(s,r.id,e.id)),
      suggested:platformTicket(s,e)||r.ref===e.ref||(s.kind==='银行流水'&&Math.abs(r.amount)===Math.abs(e.amount))}));
}
function match(s,eid,lines,role,batch=false){editable(s,role);const e=s.external.find(r=>r.id===eid);must(e,'对方明细不存在');must(lines.length&&new Set(lines.map(x=>x.id)).size===lines.length,'请选择不重复的系统记录');const verified=lines.map(l=>{const r=s.system.find(r=>r.id===l.id),n=money(l.amount);must(r&&candidate(s,e,r),'候选的公司、币种、账户、航司、方向或原款不符');must(n>0&&n<=round(Math.abs(r.amount)-used(s,r.id,eid)),'分配超过系统记录未核对金额');return {id:l.id,amount:n};});must(sum(verified.map(l=>l.amount))<=Math.abs(e.amount)||s.kind!=='银行流水','本次分配超过银行流水金额');if(s.kind!=='银行流水')must(verified.length===1&&verified[0].amount===Math.abs(s.system.find(r=>r.id===verified[0].id).amount),'本类对账按整笔原交易核对');keepCorrection(s,eid);for(const l of verified)keepCorrection(s,'sys:'+l.id);s.matches[eid]=verified;delete s.resolutions[eid];for(const l of verified)delete s.resolutions['sys:'+l.id];if(!batch)log(s,role,'确认对应关系 '+e.ref+'；未改变双方原金额');}
function keepCorrection(s,n){
  const result=s.resolutions[n];
  if(!purchase(s)||!result)return;
  const x=s.external.find(x=>x.id===n)||s.system.find(x=>'sys:'+x.id===n);
  (s.previousDecisions||=[]).unshift({...copy(result),transaction:x?.ref,time:new Date().toLocaleString('zh-CN')});
}
function unmatch(s,n,role){editable(s,role);must(s.matches[n]?.length,'当前交易没有对应记录');keepCorrection(s,n);for(const l of s.matches[n])delete s.resolutions['sys:'+l.id];delete s.matches[n];delete s.resolutions[n];log(s,role,'撤销对应关系；双方原记录保留');}
function suggest(s,role,only){
  editable(s,role);
  let n=0;
  for(const e of s.external){
    if((only&&!only.has(e.id))||s.matches[e.id]?.length||s.resolutions[e.id])continue;
    const cs=candidates(s,e).filter(r=>r.suggested);
    const [r]=cs;
    if(cs.length!==1||r.available!==Math.abs(e.amount)||used(s,r.id)||s.resolutions['sys:'+r.id])continue;
    if(!compatible(s,e,r))continue;
    if(s.kind==='银行流水'&&e.ref!==r.ref)continue;
    if(s.kind==='内部供票'&&(s.returnedRefs?.includes(e.ref)||s.external.filter(x=>x.ref===e.ref).length!==1||s.system.filter(x=>x.ref===e.ref).length!==1))continue;
    if(platformTicket(s,e)){
      // 同订单同方向有多笔、或同一流水指向其他订单时，不按金额猜。
      if(s.external.some(x=>x!==e&&(candidate(s,x,r)||x.ref===r.ref))||
         s.system.some(x=>x.id!==r.id&&(candidate(s,e,x)||x.ref===e.ref)))continue;
    }
    match(s,e.id,[{id:r.id,amount:r.available}],role,purchase(s));
    n++;
  }
  if(n&&purchase(s))log(s,role,'同号同额对应 '+n+' 笔');
  return n;
}
function rows(s){
  const result=s.external.map(e=>{
    const ms=s.matches[e.id]||[],sys=ms.map(l=>s.system.find(x=>x.id===l.id));
    const v=ms.length?sum(ms.map(l=>l.amount))*Math.sign(e.amount):null,delta=v===null?null:round(e.amount-v);
    const options=ms.length?[]:candidates(s,e),same=s.system.find(r=>r.ref===e.ref&&r.kind===e.kind)||
      (platformTicket(s,e)&&e.airlineOrder&&s.system.find(r=>r.kind===e.kind&&r.airlineOrder===e.airlineOrder));
    let issue=ms.length?(delta!==0?'金额差异':'金额一致'):
      options.filter(x=>x.suggested).length>1?'多笔候选':options.length?'待匹配':(same&&conflict(s,e,same))||'系统缺记录';
    if(!ms.length&&s.kind!=='银行流水'&&options.length===1){
      if(platformTicket(s,e)&&s.external.some(x=>x!==e&&candidate(s,x,options[0])))issue='多笔候选';
      else if(platformTicket(s,e)&&options[0].ref!==e.ref)issue='同订单流水号不同';
      else if(options[0].amount!==e.amount)issue='同号金额不同';
    }
    if(['ADM补收','ACM贷项','退票'].includes(e.kind)&&!e.original)issue=s.kind==='平台订单'?'原扣款不明':'原票不明';
    if(issue==='金额一致'&&e.kind==='出票'&&sys.some(r=>!r.settlement&&(r.paid||s.kind==='平台订单')))issue=sys.some(r=>r.paid)?'已付未提结算':'已出未提结算';
    if(['退票','客户退款','付款退回'].includes(e.kind)&&[e,...sys].some(r=>r.originalDate&&r.originalDate<s.from)&&['金额一致','系统缺记录','待匹配'].includes(issue))issue='退款跨期';
    if(s.kind==='平台订单'&&['充值','退回银行'].includes(e.kind)&&!ms.length&&issue==='系统缺记录')issue='平台资金变动';
    if(s.external.filter(x=>rowKey(s,x)===rowKey(s,e)).length>1)issue='重复交易';
    return {id:e.id,external:e,systems:sys,externalAmount:e.amount,systemAmount:v,delta,issue,resolution:s.resolutions[e.id]||null};
  });
  for(const r of s.system){
    const rest=round(Math.abs(r.amount)-used(s,r.id));
    if(rest>0)result.push({id:'sys:'+r.id,external:null,systems:[r],externalAmount:null,systemAmount:rest*Math.sign(r.amount),delta:null,
      issue:used(s,r.id)>0?'部分未达':s.external.some(e=>!s.matches[e.id]&&(platformTicket(s,e)||e.ref===r.ref)&&candidate(s,e,r))?'待匹配':s.kind==='平台订单'?'平台缺记录':'对方缺记录',resolution:s.resolutions['sys:'+r.id]||null});
  }
  if(incomplete(s))for(const row of result){
    if(!row.resolution&&['对方缺记录','平台缺记录','部分未达'].includes(row.issue))row.issue='待补账单';
  }
  return result;
}
// 资金与采购核对、票务提交结算分别判断。未付的日报缺结算号仅提示，不新增拦款条件。
function missingSettlement(s,r){
  if(!purchase(s)||r.resolution?.settlement)return false;
  return r.systems.some(x=>x.kind==='出票'&&!x.settlement&&(x.orderId||x.paid||platformTicket(s,x)));
}
function pending(r){return !['金额一致','待补账单'].includes(r.issue)&&!r.resolution;}
function totals(s,lines=rows(s)){const ext=s.external.length?sum(s.external.map(r=>r.amount)):null,sys=s.system.length?sum(s.system.map(r=>r.amount)):null;return {external:ext,system:sys,delta:ext===null||sys===null?null:round(ext-sys),ticketExternal:sum(s.external.filter(r=>!['充值','退回银行'].includes(r.kind)).map(r=>r.amount)),ticketSystem:sum(s.system.filter(r=>!['充值','退回银行'].includes(r.kind)).map(r=>r.amount)),unresolved:lines.filter(pending).length};}
function resolutionOptions(r){return ['原款不符','通行号或版本不符','航司订单不符','原扣款不符','原扣款不明','原票不符','同号金额不同','同订单流水号不同','多笔候选','待匹配'].includes(r.issue)?['争议金额保留','跨期未达保留']:r.issue==='平台资金变动'?['仅核对平台资金']:r.issue==='重复交易'?['账单重复已核实']:['已出未提结算','已付未提结算'].includes(r.issue)?['结算资料已补']:['原单调整已核实','跨期未达保留','账单更正待下期','争议金额保留'];}
function resolve(s,n,d,role){editable(s,role);const r=rows(s).find(x=>x.id===n);must(r&&r.issue!=='金额一致'&&r.issue!=='待补账单','当前明细无需差异处理');must(resolutionOptions(r).includes(d.result)&&d.reason?.trim()&&d.ref?.trim(),'请选择处理结果，填写原因和原单／批准依据');if(r.issue==='原票不明')must(d.original?.trim(),'原票不明须补核实的原票号');if(r.issue==='平台资金变动')must(d.result==='仅核对平台资金','充值与提现不计客票采购成本');if(['已出未提结算','已付未提结算'].includes(r.issue))must(d.settlement?.trim(),'请填写已提交的结算单号');keepCorrection(s,n);s.resolutions[n]={...copy(d),delta:r.delta,issue:r.issue,by:roles[role].id};log(s,role,'登记差异依据 '+(r.external?.ref||r.systems[0].ref)+' · '+d.result+' · '+d.ref);}
// 交易逐行核对，账期金额按整份账单核对。金额留空代表未提供。
function platformBalance(opening,rs){
  const by=k=>sum(rs.filter(x=>x.kind===k).map(x=>x.amount));
  const charged=by('充值'),net=round(by('出票')+by('退票')),bank=-by('退回银行');
  return {opening,charged,net,bank,ending:opening==null?null:round(opening+charged-net-bank)};
}
const optionalMoney=n=>n==null||String(n).trim()===''?null:money(n);
function periodCheck(s){
  if(!purchase(s))return null;
  const bsp=s.kind==='BSP账单',partial=!!incomplete(s);
  const opening=bsp?null:optionalMoney(s.statementOpening),listed=optionalMoney(bsp?s.dueAmount:s.statementEnding);
  const calculated=partial?null:bsp?sum(s.external.map(x=>x.amount)):platformBalance(opening,s.external).ending;
  const system=bsp||partial||!s.system.length?null:platformBalance(optionalMoney(s.opening),s.system).ending;
  const difference=n=>listed==null||n==null?null:round(listed-n);
  const delta=difference(calculated),systemDelta=difference(system),different=!!(delta||systemDelta);
  const missing=!partial&&(listed==null||!bsp&&(calculated==null||system==null));
  const parts={opening,listed,calculated,system,delta,systemDelta};
  const rows=side=>s[side].map(x=>[x.id,x.kind,x.ref,x.amount,x.date]);
  const scope=JSON.stringify([s.kind,s.account,s.currency,s.from,s.to,parts,rows('external'),rows('system')]);
  const last=s.periodRecords?.[0],record=!partial&&last?.scope===scope?last:null;
  const pending=different&&!record;
  const status=partial?'资料待补':pending?'差额待说明':different?'差异保留':missing?(bsp?'应缴额未列示':'余额待补'):'核对一致';
  return {...parts,bsp,different,missing,pending,partial,status,record,scope};
}
function periodOptions(s){
  return s.kind==='BSP账单'?['跨期抵扣','另项费用','账单更正','差异待查']:['跨期未达','流水待补','余额更正','差异待查'];
}
function recordPeriod(s,d,role){
  editable(s,role);
  const before=periodCheck(s);
  must(before&&!before.partial,'请先补齐本期交易明细');
  must(periodOptions(s).includes(d.result)&&d.reason?.trim()&&d.ref?.trim(),'请登记差异原因和核对依据');
  const fields=before.bsp?['dueAmount']:['statementOpening','statementEnding'],patch={};
  for(const key of fields)if(Object.hasOwn(d,key)){
    patch[key]=optionalMoney(d[key]);
    must(patch[key]!=null||optionalMoney(s[key])==null,'已列示金额不能直接清空，请按更正资料填写');
  }
  const after=periodCheck({...s,...patch});
  must(after.listed!=null||!before.bsp&&after.opening!=null,'请补录账单列示金额');
  const values=x=>({opening:x.opening,listed:x.listed,calculated:x.calculated,system:x.system,delta:x.delta,systemDelta:x.systemDelta});
  const entry={result:d.result,reason:d.reason.trim(),ref:d.ref.trim(),before:values(before),after:values(after),scope:after.scope,
    by:roles[role].name,time:new Date().toLocaleString('zh-CN')};
  Object.assign(s,patch);(s.periodRecords||=[]).unshift(entry);
  log(s,role,(before.bsp?'应缴额核对':'平台余额核对')+' · '+entry.result+' · '+entry.ref);
  return entry;
}
function reviewBasis(s){
  const parts=[s.external,s.system,s.matches,s.resolutions];
  if(purchase(s)&&(s.periodReview||s.periodRecords?.length))parts.push([periodCheck(s).scope,s.periodRecords||[],s.partial,!!s.pendingFile]);
  return JSON.stringify(parts);
}
function submit(s,role){editable(s,role);must(!s.partial&&!s.pendingFile,'请先补齐待核账单');must(s.external.length&&s.system.length,'请先补齐双方核对资料');must(totals(s).unresolved===0,'仍有未核对或无处理依据的差异，不能提交');const check=periodCheck(s);
  if(check){
    must(!check.pending,check.bsp?'应缴差额待说明，请登记依据或保留差异':'期末余额差额待说明，请登记依据或保留差异');
    s.periodReview=true;
  }
  s.state='审批中';s.applicant=roles[role].id;s.reviewBasis=reviewBasis(s);
  const t=totals(s),delta=s.kind==='平台订单'?round(t.ticketExternal-t.ticketSystem):t.delta;
  log(s,role,'提交复核，原差额 '+delta+' 保留'+(check?' · '+(check.bsp?'应缴额':'平台余额')+' '+check.status:''));}
function review(s,yes,reason,role){access(s,role,['supervisor']);must(s.state==='审批中'&&(role==='superadmin'||s.applicant!==roles[role].id),'仅非申请人可复核审批中对账');must(reason?.trim(),'请填写复核意见');must(!yes&&purchase(s)||s.reviewBasis===reviewBasis(s),'审批资料发生变化，请退回重新核对');
  if(purchase(s)){
    const c=periodCheck(s);
    must(!yes||!c.pending,'账期差额尚无说明，请退回补充');
    (s.periodReviews||=[]).unshift({pass:yes,opinion:reason.trim(),by:roles[role].name,time:new Date().toLocaleString('zh-CN'),status:c.status,listed:c.listed,calculated:c.calculated,delta:c.delta,systemDelta:c.systemDelta,ref:c.record?.ref});
  }s.state=yes?'已确认':'退回补充';log(s,role,(yes?'复核通过':'退回补充')+'：'+reason);}
function withdraw(s,role){access(s,role,['finance']);must(s.state==='审批中'&&(role==='superadmin'||s.applicant===roles[role].id),'仅申请人可撤回');s.state='待核对';log(s,role,'撤回待复核对账');}
function calendarSave(db,d,role){access({company:d.company},role,['finance']);must(/^\d{4}$/.test(String(d.year))&&d.period?.trim()&&d.account?.trim()&&d.basis?.trim(),'请补齐年份、账期、账户与年度日历依据');must(['CNY','USD','EUR'].includes(d.currency)&&[d.from,d.to,d.statement,d.due].every(validDate)&&d.from<=d.to&&d.to<=d.statement&&d.statement<=d.due&&d.from.startsWith(d.year)&&Number(d.to.slice(0,4))<=Number(d.year)+1&&(!d.debit||validDate(d.debit)&&d.debit>=d.statement),'核对日历日期，不能按固定天数推算');const old=db.calendar.find(x=>x.id===d.id);
 if(old&&db.sheets.some(s=>s.kind==='BSP账单'&&s.account===old.account&&s.period===old.period&&s.currency===old.currency))
   must(['account','period','from','to','currency','company'].every(k=>old[k]===d[k]),'该账期已有对账单，请保留原账户、期间和币种');
 if(old)must(!db.sheets.some(s=>s.paymentCalendar===old.id),'已用于付款清单的日历不能覆盖');must(!db.calendar.some(x=>x.id!==d.id&&x.company===d.company&&x.account===d.account&&x.currency===d.currency&&(x.period===d.period||d.from<=x.to&&d.to>=x.from)),'同账户币种的账期重叠或重复');const x={...copy(d),id:d.id||id('HFRL'),debit:d.debit||d.due,revisions:old?[...(old.revisions||[]),{from:old.from,to:old.to,statement:old.statement,due:old.due,debit:old.debit||old.due,basis:old.basis}]:[],demo:true};if(old)db.calendar.splice(db.calendar.indexOf(old),1,x);else db.calendar.push(x);return x;}
// 只有整期逐票核平时，才把扣款分配到原订单。含退补、贷项或差异的净额保留在账期。
function billedTickets(s){
 const tickets=[],seen=new Set();
 for(const r of rows(s)){
  const e=r.external,[item]=r.systems;
  if(!e||e.kind!=='出票'||!(e.amount>0)||!e.ref||seen.has(e.ref)||r.issue!=='金额一致'||
    r.systems.length!==1||!item.orderId||item.kind!==e.kind||item.ref!==e.ref||item.amount!==e.amount||item.paid)return;
  seen.add(e.ref);
  tickets.push({id:e.id,number:e.ref,orderIds:[item.orderId],total:e.amount,openingPaid:0});
 }
 return tickets.length?tickets:undefined;
}
function paymentSource(db,s,role){access(s,role,['finance']);must(s.kind==='BSP账单'&&s.state==='已确认','仅已确认BSP账单可形成付款清单');const c=db.calendar.find(c=>c.company===s.company&&c.account===s.account&&c.currency===s.currency&&c.period===s.period&&c.from===s.from&&c.to===s.to);must(c,'没有对应年度日历，请先核对账期及日期');const total=totals(s).external;must(total>0,'净额非正数，请核对贷项结转，不生成付款');must(!rows(s).some(r=>r.issue==='重复交易'||r.issue==='原票不明'&&!r.resolution?.original),'重复交易或原票待明的账单须取得更正账单，不直接缴款');const confirmations=billedTickets(s);return {id:'DZ-'+s.id,...(confirmations?{confirmations}:{}),company:s.company,currency:s.currency,type:'BSP',supplier:s.partner,terms:'账期',agreement:s.period,node:'账期款',total,paid:0,account:s.account,clearingAccount:s.account,debit:c.debit||c.due,approved:false,checked:true,date:c.due,invoice:'账单已核验',invoiceRequired:false,reconciliation:s.id,calendar:c.id,basis:s.basis,history:[]};}
function connectPayment(db,s,funds,role){const d=paymentSource(db,s,role);let source=funds.sources.find(x=>x.reconciliation===s.id);if(source){must(source.total===d.total&&(source.clearingAccount||source.account)===d.account,'已有清单金额或账户不一致，请核对原清单');return source;}source=funds.sources.find(x=>x.company===d.company&&x.agreement===d.agreement&&x.currency===d.currency&&x.type==='BSP');if(source){must(!funds.requests.some(r=>r.source===source.id),'本账期已有付款申请，请先核对原申请');must(source.total===d.total&&(source.clearingAccount||source.account)===d.account,'原付款依据与账单金额或账户不符');Object.assign(source,{...(d.confirmations&&!source.paid&&!source.confirmations?{confirmations:d.confirmations}:{}),checked:true,reconciliation:s.id,calendar:d.calendar,clearingAccount:d.account,debit:d.debit,date:d.date,basis:d.basis});}else{source=d;funds.sources.push(source);}s.paymentSource=source.id;s.paymentCalendar=d.calendar;log(s,role,'形成付款清单 '+source.id+'；须在航服资金申请并审批');return source;}
const headers=['交易号','交易类型','交易日期','金额','原交易号','航司','对方名称','团号','期间','结算单号','航司订单号','版本','原交易日期','公司','账户','币种'];
function csvParse(text){const grid=[];let row=[],v='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){v+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(v);v='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(v);if(row.some(x=>x.trim()))grid.push(row);row=[];v='';}else v+=c;}must(!quoted,'CSV引号未闭合');if(v||row.length){row.push(v);grid.push(row);}return grid;}
function preview(s,text,side){const grid=csvParse(text.replace(/^\uFEFF/,''));must(grid.length>1&&grid.length<=501,'请提供表头与1—500行资料');must(headers.slice(0,4).every(h=>grid[0].includes(h)),'模板缺少交易号、交易类型、交易日期或金额');const seen=new Map(s[side].map(r=>[rowKey(s,r),r]));return grid.slice(1).map((a,i)=>{const v=h=>String(a[grid[0].indexOf(h)]||'').trim(),raw={ref:v('交易号'),kind:v('交易类型'),date:v('交易日期'),amount:v('金额'),original:v('原交易号'),carrier:v('航司'),party:v('对方名称'),group:v('团号'),period:v('期间'),settlement:v('结算单号'),airlineOrder:v('航司订单号'),version:v('版本'),originalDate:v('原交易日期'),company:v('公司'),account:v('账户'),currency:v('币种')};try{const row=normalize(s,raw),k=rowKey(s,row);const prior=seen.get(k);
 if(prior)must(['amount','original','version','party','group','originalDate'].every(field=>(prior[field]||'')===(row[field]||'')),'同号内容不同，请回原交易核实');
 must(!prior,'重复交易，请保留原记录');seen.set(k,row);return {line:i+2,row,error:''};}catch(e){return {line:i+2,row:raw,error:e.message};}});}
function load(){try{const x=JSON.parse(sessionStorage.getItem(key));if(x?.version===1)return x;}catch(_){}return seed();}function save(db){try{sessionStorage.setItem(key,JSON.stringify(db));return true;}catch(_){return false;}}
function seed(){const db={version:1,sheets:[],calendar:[]};const make=(kind,account,partner,extra={})=>create(db,{company,kind,account,partner,currency:'CNY',period:kind==='BSP账单'?'BSP-2026-10-03':'2026-10',from:'2026-10-11',to:'2026-10-17',basis:'独立演示对账资料 20261017',...extra},'finance');let s=make('BSP账单','BSP结算账户','国际航协结算组织');s.id='HFDZ20261017001';
const r=(ref,kind,amount,extra={})=>({ref,kind,amount,date:'2026-10-15',...extra,
  version:kind==='内部供票'?'1':'',airlineOrder:extra.carrier&&['出票','退票'].includes(kind)?'CA-ORD-'+(extra.original||ref):''});
addRows(s,'external',[r('9997000000001','出票',90000),r('ADM1017','ADM补收',3000,{original:'9997000000001'}),r('ACM1017','ACM贷项',-500,{original:'9997000000001'})],'finance','BSP账单演示');addRows(s,'system',[r('9997000000001','出票',90000),r('ADM1017','ADM补收',3000,{original:'9997000000001'})],'finance','日报及补收演示');
s=make('平台订单','P01','中国国际航空',{from:'2026-10-01',to:'2026-10-31'});s.id='HFDZ20261017002';addRows(s,'external',[r('CA-P1001','出票',32000,{carrier:'中国国际航空'}),r('CA-P1002','出票',6000,{carrier:'中国国际航空'}),r('CA-R1003','退票',-2000,{carrier:'中国国际航空',original:'CA-P1001'}),r('CA-T1004','充值',50000,{carrier:'中国国际航空'})],'finance');addRows(s,'system',[r('CA-P1001','出票',32000,{carrier:'中国国际航空'}),r('CA-P1005','出票',8000,{carrier:'中国国际航空',settlement:'HFJS-DEMO-05'})],'finance');
s=make('银行流水','工商银行 6688','华远科技有限公司');s.id='HFDZ20261017003';addRows(s,'external',[r('BANK-A01','收款',10000),r('BANK-A02','收款',4000),r('BANK-R03','付款退回',1000,{party:'北京环球票务',original:'PAY-DEMO-01'})],'finance');addRows(s,'system',[r('HFSK-A01','收款',10000),r('HFSK-A02','收款',10000),r('HFSK-A03','收款',6000),r('RETURN-A04','付款退回',1000,{party:'北京环球票务',original:'PAY-DEMO-01'})],'finance');
for(const relation of ['同法人','跨法人']){s=make('内部供票',relation==='同法人'?'内部管理结算':'公司间供票','北京凯撒国际旅行社',{relation,group:'EU20261014001',sellerLegal:company,buyerLegal:relation==='同法人'?company:'北京凯撒国际旅行社有限公司'});s.id=relation==='同法人'?'HFDZ20261017004':'HFDZ20261017005';addRows(s,'external',[r('EU-AIR-01','内部供票',relation==='同法人'?81000:80000,{group:s.group})],'finance','产品端本团机票费用演示');addRows(s,'system',[r('EU-AIR-01','内部供票',81000,{group:s.group})],'finance','航服供票确认演示');s.externalCost=80000;}
calendarSave(db,{company,year:'2026',period:'BSP-2026-10-03',account:'BSP结算账户',currency:'CNY',from:'2026-10-11',to:'2026-10-17',statement:'2026-10-19',due:'2026-10-23',basis:'2026年度演示日历第3期，正式日历待核验'},'finance');
calendarSave(db,{company,year:'2026',period:'BSP-2026-10-04',account:'BSP结算账户',currency:'CNY',from:'2026-10-18',to:'2026-10-24',statement:'2026-10-26',due:'2026-10-30',basis:'年度演示日历第4期，正式日历待核验'},'finance');return db;}
function statementSample(s,kind){must(s.kind==='BSP账单','此样例只用于BSP账单');must(kind==='完整样例',kind==='缺页样例'?'账单缺第2页，请补全或人工核录，未生成可应用行':'当前样例无法识别，请人工核录，未生成可应用行');return {file:'IATA演示账单-完整.pdf',pages:2,csv:headers.join(',')+'\n'+['9998880000001','出票',s.from,'2000','','中国国际航空',s.partner,'',s.period,''].join(',')+'\n'+['ADM-DEMO-PDF','ADM补收',s.from,'200','9998880000001','中国国际航空',s.partner,'',s.period,''].join(',')};}
return {platformBalance,periodCheck,periodOptions,recordPeriod,pendingPeriods,incomplete,scopeMatch,purchase,keepCorrection,missingSettlement,pending,statementSample,key,company,roles,kinds,types,headers,copy,round,sum,id,must,validDate,money,get,access,editable,create,normalize,rowKey,addRows,compatible,used,candidates,match,unmatch,suggest,rows,totals,resolutionOptions,resolve,submit,review,withdraw,calendarSave,paymentSource,connectPayment,csvParse,preview,load,save,seed};
});
