/* 只读原票、已生效调整及实际流水。对方账单不生成业务。 */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(...['reconciliation','orders','import-flow','internal-cost','funds','payables','business'].map(n=>require('./air-'+n+'-model')));
  else root.AirReconSources=factory(root.AirReconciliation,root.AirOrders,root.AirImportFlow,root.AirInternalCost,root.AirFunds,root.AirPayables,root.AirBusiness);
})(globalThis,function(R,M,J,K,F,A,B){
'use strict';
const {round,sum,must}=R;
const sign={'扣款':['出票',1],'充值':['充值',1],'退款回余额':['退票',-1],'退回银行':['退回银行',-1]};
const same=(s,x)=>s.company===x.company&&s.currency===x.currency;
const within=(s,x)=>same(s,x)&&x.account===s.account&&x.date>=s.from&&x.date<=s.to;
function funds(){
  const f=F.load();
  if(!f.payableExamples){A.examples(f);F.save(f);}
  return f;
}
function settlement(b,orderId,s){
  return orderId&&b.settlements.find(x=>!x.parent&&same(s,x)&&['审核中','已结算','待结算推送','推送待查'].includes(x.state)&&x.lines.some(l=>l.orderId===orderId))?.id||'';
}
function checkSubmitted(s,b){
  for(const row of R.rows(s)){
    const original=row.systems[0];
    if(!original?.source||!original.orderId||original.kind!=='出票')continue;
    const submitted=row.resolution?.settlement||original.settlement;
    if(submitted)must(submitted===settlement(b,original.orderId,s),original.orderId+' 的原结算已变更，请核对原单并更新本期依据');
  }
}
function platform(s,f,b){
  const account=f.platforms.find(p=>p.id===s.account&&same(s,p)&&s.partner===p.supplier);
  if(!account)return {system:[]};
  const movements=f.movements.filter(x=>x.account===s.account&&same(s,x)&&sign[x.kind]);
  const opening=round(account.opening+sum(movements.filter(x=>x.date<s.from).map(x=>
      x.amount*(['充值','退款回余额'].includes(x.kind)?1:-1))));
  const system=movements.filter(x=>within(s,x)).map(x=>{
    const original=movements.find(m=>m.id===x.original);
    return {ref:x.kind==='充值'?x.ref.split(' / ').pop():x.ref,kind:sign[x.kind][0],date:x.date,amount:x.amount*sign[x.kind][1],
      carrier:account.supplier,airlineOrder:x.airlineOrder,original:original?.ref,originalDate:original?.date,paid:x.kind==='扣款',
      source:x.id,orderId:x.orderId,settlement:settlement(b,x.orderId,s),basis:x.basis};
  });
  return {opening,system};
}
const balance=R.platformBalance;
function bank(s,f){
  const rows=[];
  for(const t of f.receipts.filter(t=>t.state==='已到账')){
    const lines=f.claims.filter(c=>c.receipt===t.id&&c.state==='已确认').flatMap(c=>c.lines);
    rows.push({...t,id:undefined,source:t.id,party:t.payer||t.customer,kind:'收款',account:t.accountId||t.account,
      allocation:lines.map(l=>l.orderId+' '+l.amount).join('、')||'未分配',basis:t.proof});
  }
  for(const x of [...f.requests,...f.refunds]){
    const source=f.sources.find(t=>t.id===x.source),original=f.receipts.find(r=>r.id===x.receipt);
    const party=source?.supplier||x.customer;
    for(const p of x.executions||[]){
      rows.push({company:x.company,currency:x.currency,party,account:p.account,ref:p.ref,date:p.date,
        kind:x.receipt?'客户退款':'付款',amount:-p.amount,original:original?.ref,originalDate:original?.date,
        source:x.id,orderId:x.orderId,allocation:x.source||x.receipt,basis:p.cleared?.id||x.basis});
    }
    for(const t of x.returns||[]){
      const pay=x.executions?.find(p=>p.ref===t.original)||(x.executions?.length===1?x.executions[0]:null);
      rows.push({company:x.company,currency:x.currency,party,account:t.account||pay?.account,ref:t.ref,date:t.date,
        kind:'付款退回',amount:t.amount,original:t.original||pay?.ref,originalDate:pay?.date,source:x.id,basis:t.basis});
    }
  }
  return {system:rows.filter(x=>within(s,x))};
}
function bsp(s,data,b){
  const result=new Map(),ctx=M.reviewContext(data.orders,null,b);
  const voided=new Set(b.changes.filter(c=>c.type==='废票'&&c.effective).flatMap(c=>c.results.map(r=>c.orderId+'|'+r.oldTicket)));
  for(const t of data.transactions){
    const r=t.row,order=data.orders.find(x=>x.id===t.order);
    if(!order||t.mode!=='日报'||t.source!=='BSP'||r.type!=='出票'||!within(s,{...t,date:r.issuedDate}))continue;
    if(voided.has(order.id+'|'+r.ticket))continue;
    const batch=data.batches.find(x=>x.id===(t.lastBatch||t.batch));
    if(!batch||J.review({order:order.id,row:r},batch,data,ctx)||!M.dailyCosts(data,order).complete)continue;
    const prior=result.get(r.ticket);
    if(prior){if(r.amountScope==='分段')prior.amount=round(prior.amount+Number(r.cost));continue;}
    result.set(r.ticket,{ref:r.ticket,kind:'出票',date:r.issuedDate,amount:Number(r.cost),orderId:order.id,source:batch.id,
      settlement:settlement(b,order.id,s),paid:Number(order.paid)>0,basis:batch.name});
  }
  const system=[...result.values()];
  for(const c of b.changes.filter(c=>c.effective&&c.type!=='废票'&&same(s,c)&&Number(c.costDelta))){
    const order=data.orders.find(o=>o.id===c.orderId)||b.orders.find(o=>o.id===c.orderId);
    const ok=c.results.filter(x=>x.state==='成功'),original=ok[0]?.oldTicket||order?.tickets?.[0]?.ticket;
    const date=c.tradeDate||ok[0]?.date||String(c.history?.find(h=>/登记(业务|查证)结果/.test(h.text))?.time||'').split(' ')[0].replace(/\/(\d)(?=\/|$)/g,'/0$1').replaceAll('/','-');
    if(order?.account!==s.account||!original||!within(s,{...c,date,account:order.account}))continue;
    system.push({ref:ok.length===1&&ok[0].ref||c.id,kind:c.costDelta>0?'ADM补收':c.type==='退票'?'退票':'ACM贷项',
      date,amount:c.costDelta,orderId:c.orderId,original,originalDate:order.tradeDate,source:c.id,basis:c.evidence,settlement:settlement(b,c.orderId,s)});
  }
  return {system};
}
// 同一接收公司、通行号和账期的已送达版本一起核对。待发起项不写入对账台账。
function internalQueue(db,b,k){
  const groups=new Map(),claimed=new Set();
  for(const s of db.sheets.filter(x=>x.kind==='内部供票')){
    for(const ref of s.internalRefs||s.system.filter(row=>row.source).map(row=>row.ref))claimed.add(ref);
  }
  for(const a of b.settlements.filter(x=>x.internal&&!x.parent&&x.sentVersion&&K.eligible(x))){
    const sent=K.source(b,a.id);
    for(const part of sent.parts){
      if(claimed.has(part.id))continue;
      const period=part.period,from=period+'-01';
      must(/^\d{4}-(0[1-9]|1[0-2])$/.test(period),'请核实已推送结算单 '+part.id+' 的账期');
      const {company,customer:partner,group,currency}=sent;
      const key=JSON.stringify([company,partner,group,currency,period]);
      if(!groups.has(key)){
        const to=new Date(Date.UTC(+period.slice(0,4),+period.slice(5),0)).toISOString().slice(0,10);
        groups.set(key,{company,partner,group,currency,period,from,to,kind:'内部供票',account:'内部供票',
          state:'待发起',basis:'已推送供票结算',internalRefs:[],externalCost:0});
      }
      const scope=groups.get(key);
      scope.internalRefs.push(part.id);
      scope.externalCost=round(scope.externalCost+part.cost);
    }
  }
  return [...groups.values()].map(scope=>({...scope,...internal(scope,b,k)}))
    .sort((a,b)=>b.period.localeCompare(a.period)||a.group.localeCompare(b.group));
}
function startInternal(db,scope,legal,role,b,k){
  const {company,partner,currency,group,period,from,to,kind,account,basis,internalRefs,externalCost}=scope;
  const data=internal(scope,b,k);
  const signature=rows=>rows.map(x=>[x.ref,x.version,x.amount]).sort();
  must(data.system.length&&JSON.stringify(signature(scope.system))===JSON.stringify(signature(data.system))&&
    JSON.stringify(signature(scope.external))===JSON.stringify(signature(data.external)),'供票或接收记录已变化，请重新核对');
  const fresh={sheets:db.sheets.slice()};
  const s=R.create(fresh,{company,partner,currency,group,period,from,to,kind,account,basis,internalRefs,externalCost,
    relation:legal.relation,sellerLegal:legal.sellerLegal,buyerLegal:legal.buyerLegal},role);
  sync(s,data,role);
  db.sheets.unshift(s);
  return s;
}
function internal(s,b,k){
  const system=[],external=[],returnedRefs=[],returnNotes={};
  for(const a of b.settlements.filter(a=>a.internal&&!a.parent&&K.eligible(a)&&same(s,a)&&a.group===s.group&&a.customer===s.partner&&a.sentVersion)){
    const sent=K.source(b,a.id),receipt=K.view(k,sent),received=receipt.accepted;
    for(const [side,source] of [[system,sent],[external,received]]){
      if(!source||source.group!==s.group||!same(s,source)||source.customer!==s.partner)continue;
      for(const item of source.parts.filter(p=>p.period===s.period&&(!s.internalRefs||s.internalRefs.includes(p.id)))){
        if(side===system&&receipt.state==='已拒绝'){
          returnedRefs.push(item.id);
          returnNotes[item.id]=receipt.rejected?.note||receipt.history?.find(x=>x.decision==='拒绝')?.note||'';
        }
        side.push({ref:item.id,kind:'内部供票',date:s.to,group:s.group,amount:item.amount,version:String(item.version),
          settlement:item.id,source:a.id,basis:(side===system?'航服已推':'旅游已接')+' · '+item.at});
      }
    }
  }
  return {system,external,returnedRefs,returnNotes};
}
function collect(s){
  const b=B.load();
  if(s.kind==='平台订单')return platform(s,funds(),b);
  if(s.kind==='银行流水')return bank(s,funds());
  if(s.kind==='内部供票')return internal(s,b,K.load());
  return bsp(s,M.load(),b);
}
function sync(s,data,role){
  R.editable(s,role);
  let count=0;
  const draft=R.copy(s);
  for(const side of ['system','external']){
    if(!data[side])continue;
    const normalized=data[side].map(x=>R.normalize(s,x));
    const key=r=>R.rowKey(s,r);
    must(new Set(normalized.map(key)).size===normalized.length,'同一原交易出现多笔，请回原单核对');
    const compare=x=>JSON.stringify({...x,id:''});
    for(const x of draft[side].filter(x=>x.source)){
      const next=normalized.find(y=>key(x)===key(y));
      if(side==='system'&&R.purchase(draft)&&next){
        for(const [id,lines] of Object.entries(draft.matches)){
          const entry=draft.resolutions[id];
          if(!entry?.settlement||entry.settlement===next.settlement||!lines.some(l=>l.id===x.id))continue;
          R.keepCorrection(draft,id);delete draft.resolutions[id];
        }
      }
      if(next&&compare(next)===compare(x))continue;
      // 补提或退回仅影响结算依据。金额、原交易未变时保留原对应及其他差异依据。
      if(side==='system'&&R.purchase(draft)&&next&&compare({...x,settlement:next.settlement})===compare(next)){
        (draft.priorRows||=[]).push({...x,side});
        x.settlement=next.settlement;
        count++;
        for(const [id,lines] of Object.entries(draft.matches)){
          if(!lines.some(l=>l.id===x.id)||!draft.resolutions[id]?.settlement)continue;
          R.keepCorrection(draft,id);delete draft.resolutions[id];
        }
        continue;
      }
      if(side==='external'){
        delete draft.matches[x.id];delete draft.resolutions[x.id];
      }else{
        R.keepCorrection(draft,'sys:'+x.id);delete draft.resolutions['sys:'+x.id];
        for(const [id,lines] of Object.entries(draft.matches))if(lines.some(l=>l.id===x.id)){
          R.keepCorrection(draft,id);delete draft.matches[id];delete draft.resolutions[id];
        }
      }
      (draft.priorRows||=[]).push({...x,side});
      draft[side].splice(draft[side].indexOf(x),1);
    }
    const add=normalized.filter(x=>!draft[side].some(y=>key(x)===key(y)));
    if(add.length)R.addRows(draft,side,add,role,side==='external'?'旅游已接费用':'原业务记录');
    count+=add.length;
  }
  if(data.opening!=null)draft.opening=data.opening;
  if(s.kind==='内部供票'){
    draft.returnedRefs=data.returnedRefs||[];
    draft.returnNotes=data.returnNotes||{};
    const previous=new Set(s.external.map(x=>x.id));
    const added=new Set(draft.external.filter(x=>!previous.has(x.id)).map(x=>x.id));
    if(added.size)R.suggest(draft,role,added);
  }
  Object.assign(s,draft);
  return count;
}

const columns=['ref','kind','date','amount','original','carrier','party','group','period','settlement','airlineOrder','version','originalDate','company','account','currency'];
function csv(records){
  return [R.headers,...records.map(x=>columns.map(k=>x[k]))].map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\n');
}
function demo(s,newBatch=false){
  const x={date:s.from,period:s.period,party:s.partner};
  const row=(ref,kind,amount,extra)=>({...x,ref,kind,amount,...extra});
  if(s.kind==='BSP账单'&&s.account==='BSP结算账户'&&s.from<='2026-10-17'&&s.to>='2026-10-17')
    return [row('9991234567899','出票',1380,{date:'2026-10-17'})];
  if(s.kind==='BSP账单'&&s.calendarId){
    const ref='999'+s.from.replaceAll('-','')+'01';
    return [row(ref,'出票',1380),row('ADM-'+s.from,'ADM补收',120,{original:ref})];
  }
  if(s.kind==='BSP账单')return [row('9997000000001','出票',90000),row('ADM1017','ADM补收',3000,{original:'9997000000001'}),row('ACM1017','ACM贷项',-500,{original:'9997000000001'})];
  if(s.kind==='平台订单'){
    if(s.from<=F.today()&&F.today()<=s.to)x.date=F.today();
    if(newBatch&&(s.account!=='P10'||F.today()<s.from||F.today()>s.to)){
      const key=s.account+'-'+s.from;
      return [row(key+'-01','出票',2600,{carrier:s.partner,airlineOrder:key})];
    }
    const p={carrier:s.partner},a={...p,airlineOrder:'CA-HF10-01'};
    return [row('BANK-HF10-PT','充值',10000,p),row('CA-PAY-10','出票',4000,a),row('CA-RF-10','退票',-500,{...a,original:'CA-PAY-10'}),row('BANK-RETURN-10','退回银行',-2000,p)];
  }
  if(s.kind==='内部供票')return [row('EU-AIR-01','内部供票',80000,{group:s.group,version:'1'})];
  return [row('DEMO-PARTIAL-1000','收款',1000),row('BANK-RF-11','客户退款',-100,{original:'BANK-A01',originalDate:'2026-09-15'})];
}
function pdfData(pages){
  const records=[],warnings=[],seen=new Set();
  let expected=0;
  for(const [page,lines] of pages.entries()){
    const before=records.length;
    for(const line of lines.map(l=>l.trim()).filter(Boolean)){
      const mark=line.match(/^(?:Page\s*|第\s*)(\d+)\s*(?:\/|of|页\s*共)\s*(\d+)\s*页?$/i);
      if(mark){
        const n=+mark[1],total=+mark[2];
        if(!total||total>500||!n||n>total||seen.has(n)||expected&&expected!==total)warnings.push('页码异常 '+line);
        seen.add(n);expected=Math.min(total,500);continue;
      }
      if(/^(交易号|票号|BSP\s+Statement|Reference\s+Type)/i.test(line))continue;
      const parts=line.includes(',')?R.csvParse(line)[0]:line.split(/\s+/);
      const row=Object.fromEntries(columns.map((k,i)=>[k,parts[i]||'']));
      row.kind=({TICKET:'出票',REFUND:'退票',ADM:'ADM补收',ACM:'ACM贷项'})[row.kind]||row.kind;
      if(parts.length<4||parts.length>columns.length){row.ref=line;row.kind='未识别';}
      records.push(row);
    }
    if(before===records.length)warnings.push('第 '+(page+1)+' 页无明细');
  }
  for(let n=1;n<=expected;n++)if(!seen.has(n))warnings.push('缺第 '+n+' 页');
  if(expected&&expected!==pages.length)warnings.push('应有 '+expected+' 页，实有 '+pages.length+' 页');
  must(records.length,'没有可读取的文字明细，请核对扫描件或改用模板');
  return {text:csv(records),warnings};
}
async function readPDF(file){
  const pdf=globalThis.CaesarPdfText || await globalThis.caesarLoadLibrary('CaesarPdfText');
  const loading=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useWasm:false,disableFontFace:true,useSystemFonts:true});
  try{
    const doc=await loading.promise,pages=[];
    must(doc.numPages<=500,'单次最多读取 500 页');
    for(let i=1;i<=doc.numPages;i++){
      const page=await doc.getPage(i),{items}=await page.getTextContent(),lines=[];
      let line='',end=0,y=0;
      for(const t of items){
        if(typeof t.str!=='string')continue;
        if(line&&Math.abs(y-t.transform[5])>3){lines.push(line);line='';}
        if(line&&t.transform[4]-end>2)line+=' ';
        line+=t.str;end=t.transform[4]+t.width;y=t.transform[5];
        if(t.hasEOL){lines.push(line);line='';}
      }
      if(line)lines.push(line);
      pages.push(lines);
    }
    return pdfData(pages);
  }finally{await loading.destroy();}
}
function apply(s,batch,role){
  R.editable(s,role);
  const rows=R.preview(s,batch.text,'external');
  const duplicates=rows.filter(x=>x.error.startsWith('重复'));
  const rejected=rows.filter(x=>x.error&&!duplicates.includes(x));
  const accepted=rows.filter(x=>!x.error).map(x=>x.row);
  const warnings=[...batch.warnings];
  // 缺页资料保留整份待补。页齐时正常行先入核对，异常仍留在当前批次。
  const acceptedNow=warnings.length?[]:accepted;
  let matched=0;
  if(acceptedNow.length){
    const added=R.addRows(s,'external',acceptedNow,role,batch.name);
    if(R.purchase(s))matched=R.suggest(s,role,new Set(added.map(x=>x.id)));
  }
  if(rejected.length)warnings.push(rejected.length+' 行未识别或范围不符');
  if(warnings.length){
    s.pendingFile={...batch,warnings,issues:rejected};
    return {warnings,added:acceptedNow.length,duplicates:duplicates.length,matched};
  }
  delete s.pendingFile;
  return {warnings,added:accepted.length,duplicates:duplicates.length,matched};
}
// 从采购账户和原始日期判断归属，账期显示名不能用来绕开已有账单。
function purchaseScope(db,d){
  const {exact,overlap}=R.scopeMatch(db,d);
  if(exact)return {sheet:exact,existing:true,locked:!['待核对','退回补充'].includes(exact.state)};
  if(overlap.length)return {overlap};
  return {sheet:{...d,external:[],system:[]}};
}
function importPurchase(db,d,batch,role){
  // 确认前只预览。新单、原单补导均在副本上完成，失败时不留下空单。
  const trial=R.copy(db),scope=purchaseScope(trial,d);
  must(!scope.locked&&!scope.overlap,'当前期间已有对账记录，请核对原单');
  const s=scope.existing?scope.sheet:R.create(trial,{...d,basis:batch.name},role);
  if(!scope.existing)sync(s,collect(s),role);
  const other=trial.sheets.filter(x=>x!==s&&x.kind===s.kind&&same(s,x)&&x.account===s.account);
  const known=new Set(other.flatMap(x=>x.external.map(r=>R.rowKey(x,r))));
  const crossPeriod=R.preview(s,batch.text,'external').filter(x=>!x.error&&known.has(R.rowKey(s,x.row)));
  const input=crossPeriod.length?{...batch,warnings:batch.warnings.concat('其他账期已有交易 '+crossPeriod.map(x=>x.row.ref).join('、'))}:batch;
  const result=apply(s,input,role);
  if(!s.external.length)return {result};
  s.partial=!!batch.partial;
  if(!scope.existing)s.createdBy=batch.owner||R.roles[role].name;
  if(batch.note)s.note=batch.note;
  if(s.kind==='平台订单'){
    if(batch.opening!=null)s.statementOpening=batch.opening;
    if(batch.ending!=null)s.statementEnding=batch.ending;
  }else if(batch.dueAmount!=null)s.dueAmount=batch.dueAmount;
  if(result.added||batch.note||batch.partial||result.warnings.length||result.duplicates){
    (s.batches||=[]).unshift({name:batch.name,added:result.added,duplicates:result.duplicates,
      opening:batch.opening,ending:batch.ending,dueAmount:batch.dueAmount,partial:s.partial||!!s.pendingFile,note:batch.note,owner:batch.owner||R.roles[role].name,time:new Date().toLocaleString('zh-CN')});
  }
  db.sheets=trial.sheets;
  return {sheet:s,result,existing:scope.existing};
}
return {purchaseScope,importPurchase,collect,settlement,checkSubmitted,sync,funds,platform,bank,bsp,internal,internalQueue,startInternal,balance,columns,csv,demo,pdfData,readPDF,apply};
});
