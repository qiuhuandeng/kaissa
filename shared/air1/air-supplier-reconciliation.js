/* 复用原供应商对账的提交、异议、重新提交和盖章确认。请款只引用原节点。 */
window.airSupplierScope=function(){
  const F=window.AirFunds,A=window.AirPayables,storage='caissa-air1-supplier-statements-1';
  const stored=JSON.parse(sessionStorage.getItem(storage)||'[]');
  const used=new Set(stored.filter(s=>s.state!=='void').flatMap(s=>s.lines.map(l=>l.id)));
  const balancesFor=(db,p)=>p.document?p.payment:A.view(db,p);
  function ledger(){
    const db=F.load();
    if(!db.payableExamples){A.examples(db);F.save(db);}
    const plans=A.plans(db).filter(p=>p.company===F.company&&p.agreement&&p.date&&
      ['第三方票代','包机协议'].includes(p.type)&&!p.deposit&&p.total>0);
    // 已办理过的旧汇总行仍按原记录查看。新业务按确认单引用，不能再同时选取整组。
    const entries=AirDocuments.supplierEvidence(AirDocuments.load(),db,F);
    const items=plans.filter(p=>!p.confirmationGroup||used.has(p.id));
    return {db,plans:items.concat(entries.filter(x=>!x.parent||!used.has(x.parent)))};
  }
  const {plans,db}=ledger();
  const sources=plans.filter(p=>!p.direct).map(p=>{
    const v=balancesFor(db,p);
    return {id:p.id,company:p.company,supplier:p.supplier,agreement:p.agreement,terms:p.terms,currency:p.currency,date:p.date,
      order:p.orderId||p.id,tour:p.group||p.inventoryId||'—',name:p.type+' · '+(p.node==='已确账票款'?'票款':p.node),qty:1,price:p.total,adjustment:0,
      amount:p.total,basis:p.basis||p.agreement+' / '+p.id,ready:!p.paymentHold,confirmation:p.number||p.id,references:p.references,service:v.state,
      payment:{offset:v.applied,paid:v.paid,inTransit:v.occupied,reference:p.receipt||p.id}};
  });
  const context={companies:[F.company],air:{sources,statements:stored}};
  // 随结资料只显示原确认单，不写入供应商对账单或付款台账。
  const direct=plans.filter(p=>p.direct).map(p=>({id:p.id,number:p.number,supplier:p.supplier,company:p.company,
    agreement:p.agreement,currency:p.currency,state:'direct',start:p.date,end:p.date,lines:[{...p,amount:p.total,order:p.orderId,name:p.node}]}));
  const agreement={...window.SupplierCompanyAgreements,valid:(id,supplier,company)=>sources.some(x=>x.agreement===id&&x.supplier===supplier&&x.company===company)};
  const session=window.SupplierReconciliationModel.createSession('merchant',agreement,context);
  function persist(){sessionStorage.setItem(storage,JSON.stringify(session.list()));}
  function seedStatement(id){
    const p=sources.find(x=>x.id===id);
    const start=p.date.slice(0,7)+'-01',end=new Date(Date.UTC(Number(p.date.slice(0,4)),Number(p.date.slice(5,7)),0)).toISOString().slice(0,10);
    const s=session.saveDraft({company:p.company,supplier:p.supplier,agreement:p.agreement,currency:p.currency,
      start,end,ids:[p.id],remark:'原付款依据 '+p.id},null,true);
    persist();
    return s;
  }
  if(!session.list().length){
    for(const id of ['INVENTORY:AIR-204:0','INVENTORY:AIR-204:1','HF10-AP01'])if(sources.some(p=>p.id===id&&p.ready))seedStatement(id);
  }
  function matchingPlan(plans,l){
    return plans.find(p=>p.id===l.id&&p.total===l.amount&&['supplier','agreement','company','currency','date'].every(k=>p[k]===l[k]));
  }
  // 按原付款节点核对，避免把预付、在途申请再次计入剩余可申请。
  function balances(){
    const {plans,db}=ledger();
    return s=>{
      const current=s.lines.map(l=>matchingPlan(plans,l));
      if(!current.length||current.some(p=>!p))return null;
      const values=current.map(p=>balancesFor(db,p));
      const total=key=>F.sum(values.map(v=>v[key]));
      return {applied:total('applied'),paid:total('paid'),occupied:total('occupied'),
        available:['confirmed','direct'].includes(s.state)&&!values.some(v=>v.hold)?total('available'):null};
    };
  }
  function result(s,esc,money){
    const {plans,db}=ledger();
    return s.lines.map(l=>{
      const p=matchingPlan(plans,l);
      if(!p)
        return '<p class="rec-error">确账结果与原采购依据不符，请先修订原单，再核对本期可付金额。</p>';
      const v=balancesFor(db,p);
      const X=window.AirClose,close=X.load(),src=close.sources.find(x=>x.procurement===p.id);
      const b=src&&X.invoiceBalance(close,src.id);
      const rows=[['收票进度',src?X.progress(close,src,b):'待收票'],['已收票',money(b?.issued||0,p.currency)],['待收票',money(b?.available??p.total,p.currency)],['原付款依据',p.id],['预付冲抵',money(v.applied,p.currency)],['净实付',money(v.paid,p.currency)],['申请在途',money(v.occupied,p.currency)],['剩余可申请',money(v.available,p.currency)],['付款状态',v.hold||v.state]];
      return '<dl class="rec-facts">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>';
    }).join('');
  }
  function statementRoute(id){
    const u=new URL(location.href);
    u.searchParams.delete('statementNo');
    u.searchParams.delete('revision');
    if(id)u.searchParams.set('statement',id);else u.searchParams.delete('statement');
    history.replaceState(history.state,'',u);
  }
  return {session,persist,result,balances,statementRoute,direct};
};

// 航服沿用供应商对账的草稿、异议版本和盖章确认，按采购确认单选择本次范围。
window.airSupplierDraft=function({session,body,footer,section,open,button,esc,money,options,error}){
  const R=window.AirReconciliation,all=session.sources(),unique=a=>[...new Set(a)];
  const el=id=>body.querySelector('#'+id),value=id=>el(id)?.value||'';
  let draft,chosen,claims,fileName,readToken=0,imported=false,unmatched=[],originalRows=[];
  const scope=()=>all.filter(l=>l.supplier===value('recDraftSupplier')&&l.agreement===value('recAgreement')&&l.currency===value('recCurrency'));
  const selected=()=>scope().filter(l=>chosen.has(l.id));
  const owner=()=>draft?.purchaseBill?.owner||((window.caesarCurrentUser?.()||'超级管理员')+' · 航服采购经办人');
  const supplierIssued=()=>value('recIssuer')==='供应商出账';
  const label=(t,html)=>'<label>'+t+html+'</label>';
  const select=(id,values,v)=>'<select class="form-control" id="'+id+'">'+options(values,v)+'</select>';
  const input=(id,type,v)=>'<input class="form-control" id="'+id+'" type="'+type+'" value="'+esc(v)+'">';
  const facts=rows=>'<dl class="rec-facts">'+rows.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>';
  const B=window.AirSupplierBillScope;
  function coverage(s,preview=false){
    const info=B.inspect(s,preview?[]:session.list());
    const bill=s.purchaseBill;
    if(bill?.sourceStatement)return '<div class="rec-basis">补充核对　原对账单 '+esc(bill.sourceStatement)+' · 第 '+bill.sourceRow+' 行 · '+esc(bill.originalRef)+'</div>';
    if(!info)return '';
    const fmt=v=>v==null?'金额待核':money(v,s.currency);
    const basis=[['原件合计',fmt(info.gross)],['本版纳入原额',fmt(info.included)],['本版确认',s.state==='confirmed'?fmt(info.confirmed):s.state==='void'?'已作废':'待确认'],
      ['待核 '+info.pending.length+' 笔',fmt(info.remaining)],['重复剔除 '+info.duplicates.length+' 笔',fmt(info.excluded)]];
    if(info.inFlight.length)basis.push(['补充处理中',fmt(info.processing)]);
    if(info.rows.some(r=>r.state==='补充已确认'))basis.push(['补充已确认原额',fmt(info.supplemented)]);
    const rows=info.rows.filter(r=>r.state!=='本版纳入');
    return '<section class="ar-bill-scope">'+section('原件核对范围')+facts(basis)+
      (info.partial?'<p class="ar-scope-note">'+(s.state==='confirmed'?'本版只确认已纳入的费用。':'未纳入项不计入本版金额。')+'补充核对沿用原件行，单独记录确认结果。</p>':'')+
      rows.map(r=>{
        const action=r.child?'<button type="button" class="ab-link" data-rec-open="'+esc(r.child)+'">'+esc(r.child)+'</button>':
          s.state==='confirmed'&&r.state==='待核'?'<button type="button" class="ab-link" data-air-follow="'+r.row+'">核对余项</button>':'';
        const why=r.child?'原件行已单列核对':r.follow?r.follow.result+' · '+r.follow.basis:r.reason;
        return '<div class="ar-scope-row"><div>第 '+r.row+' 行 · '+esc(r.ref||'缺单号')+'<small>'+esc(r.state+' · '+why)+'</small></div><strong>'+
          esc(r.amount==null?'待核 '+r.raw:fmt(r.amount))+'</strong>'+action+'</div>';
      }).join('')+(bill.followUps?.length?'<details class="rec-history"><summary>余项处理记录</summary>'+bill.followUps.map(x=>'<p>'+esc([x.time,x.actor,'第 '+x.row+' 行',x.result,x.basis].join(' · '))+'</p>').join('')+'</details>':'')+'</section>';
  }
  let followRow;
  function follow(s,index){
    const row=B.inspect(s,session.list())?.pending.find(x=>x.row===index);
    R.must(s.state==='confirmed'&&row,'本项已处理，请核对原单');
    followRow=index;
    const items=row.amount==null||row.amount<0?[]:B.candidates(s,session,row);
    body.innerHTML='<div class="rec-error" role="alert" hidden></div>'+section('待核原件行')+
      facts([['原对账单',s.id],['供应商',s.supplier],['协议 / 币种',s.agreement+' · '+s.currency],
        ['原件明细','第 '+index+' 行 · '+(row.ref||'缺单号')],['来账金额',row.amount==null?'待核 '+row.raw:money(row.amount,s.currency)],['未纳入原因',row.reason]])+
      section('处理余项')+'<div class="rec-form-grid">'+label('本次处理',select('recFollowResult',['待补采购依据','跨期待核','待供应商更正',...(items.length?['补充核对']:[])],row.follow?.result))+
      (items.length?label('可用采购依据','<select id="recFollowSource" class="form-control">'+items.map(x=>'<option value="'+esc(x.id)+'">'+esc((x.confirmation||x.id)+' · '+x.date+' · '+money(x.amount,s.currency))+'</option>').join('')+'</select>'):'')+'</div>'+
      '<p class="rec-muted">'+(items.length?'补充核对只提交本行，金额有差异时按原流程核实。':'暂无可对应的同协议采购依据，可先登记去向，原件金额继续保留待核。')+'</p>'+
      label('对应依据或待核原因',input('recFollowBasis','text',row.follow?.basis||''));
    footer.innerHTML=button('back-incoming','返回原单')+button('save-incoming','保存处理',true);
    open('核对余项 · '+s.id);
    changeFollow();
  }
  function changeFollow(){
    const selected=value('recFollowResult')==='补充核对';
    if(el('recFollowSource'))el('recFollowSource').closest('label').hidden=!selected;
    footer.querySelector('[data-rec-action=save-incoming]').textContent=selected?'提交补充核对':'保存处理';
  }
  function saveFollow(s){
    const result=value('recFollowResult'),basis=value('recFollowBasis');
    return result==='补充核对'?B.supplement(s,session,followRow,value('recFollowSource'),basis):session.followUp(s.id,followRow,result,basis);
  }
  function start(s){
    draft=s;readToken++;
    const eligible=all.filter(x=>!session.availability(x.id));
    const first=s||eligible.find(x=>x.references?.length)||eligible.find(x=>x.name.startsWith('第三方票代')&&x.date.slice(0,7)===window.AirFunds.today().slice(0,7))||eligible[0]||all[0];
    if(!first)return;
    const data=s?.purchaseBill;
    claims=new Map((data?.claims||[]).map(x=>[x.id,x.amount]));
    fileName=data?.file||'';imported=!!data?.imported;unmatched=data?.unmatched||[];originalRows=data?.originalRows||[];
    // 草稿只保存所选条目的协商金额，未勾选的原件行仍可按原金额重新纳入。
    for(const row of originalRows)if(row.sourceId&&!claims.has(row.sourceId))claims.set(row.sourceId,row.amount);
    body.innerHTML='<div class="rec-error" role="alert" hidden></div>'+section('对账范围')+
      '<div class="rec-form-grid">'+label('采购公司',select('recDraftCompany',session.companies,first.company))+
      label('供应商',select('recDraftSupplier',unique(all.map(x=>x.supplier)),first.supplier))+
      label('采购协议',select('recAgreement',[],''))+label('币种',select('recCurrency',[],''))+
      label('对账起日',input('recDraftStart','date',s?.start||''))+label('对账止日',input('recDraftEnd','date',s?.end||''))+
      label('出账方',select('recIssuer',['我方出账','供应商出账'],data?.issuer))+
      label('结算范围',select('recNode',[],''))+'</div><p id="recTerms" class="rec-muted"></p>'+
      '<div id="recIncoming">'+section('供应商账单')+'<div class="rec-form-grid">'+label('供应商账单号',input('recBillRef','text',data?.reference||''))+
      label('原始账单（CSV、PDF 或图片）','<input id="recAirFile" type="file" class="form-control" accept=".csv,.pdf,.jpg,.jpeg,.png">')+
      '</div><p class="rec-muted" id="recFileNote"></p><div id="recAirUnmatched"></div></div>'+
      section('采购依据')+'<input class="form-control" id="recAirFind" type="search" aria-label="查找采购依据" placeholder="采购确认单 / 团号 / 付款节点 / 对账单">'+
      '<div id="recAirLines"></div><p id="recAirEmpty" hidden>没有符合条件的采购依据</p>'+
      '<div id="recAirTotal"></div>'+label('备注（选填）',input('recRemark','text',s?.remark||''));
    footer.innerHTML=button('close','关闭')+(s?button('void','作废草稿'):'')+button('save','保存草稿')+button('submit','提交供应商确认',true);
    configure(first.agreement,first.currency,s);
    open(s?'编辑供应商对账 · '+s.id:'发起供应商对账');
  }
  function configure(agreement,currency,s){
    const lines=all.filter(l=>l.supplier===value('recDraftSupplier'));
    el('recAgreement').innerHTML=options(unique(lines.map(l=>l.agreement)),agreement);
    el('recCurrency').innerHTML=options(unique(lines.filter(l=>l.agreement===value('recAgreement')).map(l=>l.currency)),currency);
    const rows=scope();
    const first=rows.find(l=>!session.availability(l.id,draft?.id))||rows[0];
    el('recTerms').textContent='协议结算方式　'+(unique(rows.map(x=>x.terms).filter(Boolean)).join(' / ')||'待核对')+'　　 经办人　'+owner();
    const month=first.date.slice(0,7);
    el('recDraftStart').value=s?.start||month+'-01';
    el('recDraftEnd').value=s?.end||new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10);
    el('recNode').innerHTML=options(['按期间汇总',...unique(rows.map(l=>l.name))],s?.purchaseBill?.node);
    rowsView(s?new Set(s.lines.map(l=>l.id)):null);
  }
  function rowsView(keep){
    chosen=new Set();
    const from=value('recDraftStart'),to=value('recDraftEnd'),node=value('recNode'),incoming=supplierIssued();
    el('recIncoming').hidden=!incoming;
    el('recFileNote').textContent=fileName?(fileName+(imported?' · 已按采购确认单号读取':' · 仅登记附件，金额请逐笔核对')):'默认演示金额可修改。CSV 表头为“采购确认单号”和“金额”，PDF 或图片作为附件。';
    el('recAirUnmatched').textContent=!originalRows.length&&unmatched.length?'以下明细待核对，未计入本次金额　'+unmatched.join('、'):'';
    el('recAirLines').innerHTML=scope().filter(l=>l.date>=from&&l.date<=to&&(node==='按期间汇总'||node===l.name)).map(l=>{
      const reason=session.availability(l.id,draft?.id),old=session.list().find(s=>s.id!==draft?.id&&s.state!=='void'&&s.lines.some(x=>x.id===l.id));
      const excluded=incoming&&imported&&!claims.has(l.id);
      const check=!reason&&!excluded&&(!keep||keep.has(l.id));
      if(check)chosen.add(l.id);
      const action=old?'<button type="button" class="ab-link" data-rec-open="'+esc(old.id)+'">查看 '+esc(old.id)+'</button>':reason?'采购依据待确认':excluded?'原件未对应':
        '<input type="checkbox" aria-label="选择 '+esc(l.id)+'" data-air-pick="'+esc(l.id)+'" '+(check?'checked':'')+'>';
      const claim=claims.get(l.id)??(imported?'':l.amount);
      return '<div class="rec-line-card rec-air-source"><div>'+action+'</div><div><strong>'+esc(l.references?'确认单 '+l.confirmation:l.id+' · '+l.name)+'</strong><small>'+
        esc([l.agreement,l.tour==='—'?'':l.tour,l.date,l.references?.map(r=>r.ticket+' · '+r.order).join('、')].filter(Boolean).join(' / '))+'</small></div><div>采购金额 '+money(l.amount,l.currency)+
        '<small>已付 '+money(l.payment.paid,l.currency)+' · 预付冲抵 '+money(l.payment.offset,l.currency)+'</small></div>'+
        (incoming&&!reason&&!excluded?label('供应商金额','<input type="number" step="0.01" class="form-control" data-air-claim="'+esc(l.id)+'" value="'+esc(claim)+'">'):'')+'</div>';
    }).join('');
    filter();totals();
  }
  function filter(){
    const word=value('recAirFind').trim().toUpperCase();
    const rows=[...body.querySelectorAll('.rec-air-source')];
    rows.forEach(x=>x.hidden=!x.textContent.toUpperCase().includes(word));
    el('recAirEmpty').hidden=rows.some(x=>!x.hidden);
  }
  const claimed=l=>claims.get(l.id)??(imported?'':l.amount);
  function totals(){
    const rows=selected(),moneyOf=v=>money(v,value('recCurrency')),amount=R.sum(rows.map(l=>l.amount));
    const total=k=>R.sum(rows.map(x=>x.payment[k]||0));
    const supplier=R.sum(rows.map(claimed)),diff=R.round(supplier-amount),missing=rows.some(l=>claimed(l)==='');
    const due=R.round(amount-total('offset')-total('paid'));
    const mismatch=supplierIssued()&&rows.some(l=>Number(claimed(l))!==l.amount);
    if(originalRows.length)el('recAirUnmatched').innerHTML=coverage({currency:value('recCurrency'),purchaseBill:{originalRows},lines:rows},true);
    el('recAirTotal').innerHTML=section('本次核对 · 已选 '+rows.length+' 笔')+facts([
      ['我方采购净额',moneyOf(amount)],...(supplierIssued()?[['本版供应商金额',missing?'待核':moneyOf(supplier)],['对账差额',missing?'待核':moneyOf(diff)]]:[]),
      ['预付冲抵',moneyOf(total('offset'))],['净实付',moneyOf(total('paid'))],['尚欠金额',moneyOf(due)],['申请在途',moneyOf(total('inTransit'))],
      ['扣除在途后余额',moneyOf(R.round(due-total('inTransit')))]]);
    footer.querySelector('[data-rec-action=submit]').textContent=mismatch?'提交差异处理':'提交供应商确认';
  }
  const range=()=>[scope(),id=>session.availability(id,draft?.id),value('recDraftStart'),value('recDraftEnd'),value('recNode')];
  function updateRange(){
    if(!originalRows.length){rowsView();return;}
    const keep=new Set(chosen);
    originalRows=B.classify(originalRows,...range());
    unmatched=originalRows.filter(x=>!x.sourceId&&!x.duplicate).map(x=>x.ref||'缺单号');
    const previous=claims;
    claims=new Map();
    for(const row of originalRows)if(row.sourceId){
      if(!previous.has(row.sourceId))keep.add(row.sourceId);
      claims.set(row.sourceId,previous.get(row.sourceId)??row.amount);
    }
    rowsView(keep);
  }
  async function file(input){
    const f=input.files[0],token=++readToken;if(!f)return;
    try{
      let data=new Map(),issues=[],original=[];
      const csv=/\.csv$/i.test(f.name);
      if(csv){
        const text=await f.text();
        if(token!==readToken||!input.isConnected)return;
        original=B.parse(text,...range());
        for(const row of original){
          if(row.sourceId)data.set(row.sourceId,row.amount);
          else if(!row.duplicate)issues.push(row.ref||'缺单号');
        }
      }
      if(token!==readToken||!input.isConnected)return;
      imported=csv;originalRows=original;fileName=f.name;claims=data;unmatched=issues;rowsView(csv?null:new Set(chosen));
    }catch(e){if(token===readToken&&input.isConnected)el('recFileNote').textContent='未读入 '+f.name+'，保留原资料。'+e.message;}
  }
  function change(t){
    if(t.id==='recFollowResult'){changeFollow();return true;}
    if(!el('recAirLines'))return false;
    if(t.id==='recAirFile'){file(t);return true;}
    if(t.id==='recIssuer'){rowsView(new Set(chosen));return true;}
    if(t.hasAttribute('data-air-pick')){
      t.checked?chosen.add(t.dataset.airPick):chosen.delete(t.dataset.airPick);totals();return true;
    }
    if(['recDraftStart','recDraftEnd','recNode'].includes(t.id)){updateRange();return true;}
    if(['recDraftSupplier','recAgreement','recCurrency'].includes(t.id)){
      fileName='';claims.clear();unmatched=[];originalRows=[];imported=false;readToken++;
      el('recAirFile').value='';el('recBillRef').value='';
      configure(value('recAgreement'),value('recCurrency'));
    }
    return true;
  }
  function onInput(t){
    if(t.id==='recAirFind'){filter();return true;}
    if(t.hasAttribute('data-air-claim')){claims.set(t.dataset.airClaim,t.value);totals();}
    return false;
  }
  function data(submit){
    const rows=selected(),incoming=supplierIssued();
    R.must(rows.length||!submit&&incoming&&originalRows.length,'当前没有可提交的采购依据，可保存来账草稿后补充核对');
    const bill={owner:owner(),issuer:value('recIssuer'),node:value('recNode'),terms:unique(rows.map(x=>x.terms).filter(Boolean)).join(' / ')};
    if(incoming)Object.assign(bill,{reference:value('recBillRef'),file:fileName,imported,unmatched,originalRows,
      claims:rows.map(l=>({id:l.id,amount:R.money(claimed(l))}))});
    return {company:value('recDraftCompany'),supplier:value('recDraftSupplier'),agreement:value('recAgreement'),currency:value('recCurrency'),
      start:value('recDraftStart'),end:value('recDraftEnd'),remark:value('recRemark'),ids:rows.map(l=>l.id),purchaseBill:bill};
  }
  return {start,change,input:onInput,data,coverage,follow,saveFollow};
};
