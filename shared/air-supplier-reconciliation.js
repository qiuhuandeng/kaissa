/* 复用原供应商对账的提交、异议、重新提交和盖章确认。请款只引用原节点。 */
window.airSupplierScope=function(){
  const F=window.AirFunds,A=window.AirPayables,storage='caissa-air-supplier-statements-1';
  function ledger(){
    const db=F.load();
    if(!db.payableExamples){A.examples(db);F.save(db);}
    const plans=A.plans(db).filter(p=>p.company===F.company&&p.agreement&&p.date&&
      ['第三方票代','包机协议'].includes(p.type)&&!p.deposit&&p.total>0);
    return {db,plans};
  }
  const {plans,db}=ledger();
  const sources=plans.map(p=>{
    const v=A.view(db,p);
    return {id:p.id,company:p.company,supplier:p.supplier,agreement:p.agreement,currency:p.currency,date:p.date,
      order:p.orderId||p.id,tour:p.group||p.inventoryId||'—',name:p.type+' · '+p.node,qty:1,price:p.total,adjustment:0,
      amount:p.total,basis:p.basis||p.agreement+' / '+p.id,ready:!p.paymentHold,confirmation:p.id,service:v.state,
      payment:{offset:v.applied,paid:v.paid,inTransit:v.occupied,reference:p.receipt||p.id}};
  });
  const context={companies:[F.company],air:{sources,statements:JSON.parse(sessionStorage.getItem(storage)||'[]')}};
  const agreement={...window.SupplierCompanyAgreements,valid:(id,supplier,company)=>sources.some(x=>x.agreement===id&&x.supplier===supplier&&x.company===company)};
  const session=window.SupplierReconciliationModel.createSession('merchant',agreement,context);
  function persist(){sessionStorage.setItem(storage,JSON.stringify(session.list()));}
  function start(id){
    const p=sources.find(x=>x.id===id);
    const start=p.date.slice(0,7)+'-01',end=new Date(Date.UTC(Number(p.date.slice(0,4)),Number(p.date.slice(5,7)),0)).toISOString().slice(0,10);
    const s=session.saveDraft({company:p.company,supplier:p.supplier,agreement:p.agreement,currency:p.currency,
      start,end,ids:[p.id],remark:'原付款依据 '+p.id},null,true);
    persist();
    return s;
  }
  if(!session.list().length){
    for(const id of ['INVENTORY:AIR-204:0','INVENTORY:AIR-204:1','HF10-AP01'])if(sources.some(p=>p.id===id&&p.ready))start(id);
  }
  function result(s,esc,money){
    const {plans,db}=ledger();
    return s.lines.map(l=>{
      const p=plans.find(p=>p.id===l.id);
      if(!p||p.total!==l.amount||['supplier','agreement','company','currency','date'].some(k=>p[k]!==l[k]))
        return '<p class="rec-error">确账结果与原采购依据不符，请先修订原单，再核对本期可付金额。</p>';
      const v=A.view(db,p);
      const X=window.AirClose,close=X.load(),src=close.sources.find(x=>x.procurement===p.id);
      const b=src&&X.invoiceBalance(close,src.id);
      const rows=[['收票进度',src?X.progress(close,src,b):'待收票'],['已收票',money(b?.issued||0,p.currency)],['待收票',money(b?.available??p.total,p.currency)],['原付款依据',p.id],['预付冲抵',money(v.applied,p.currency)],['净实付',money(v.paid,p.currency)],['申请在途',money(v.occupied,p.currency)],['剩余可申请',money(v.available,p.currency)],['付款状态',v.hold||v.state]];
      const url='../finance/air-funds.html?'+new URLSearchParams({tab:'付款办理',keyword:p.id,fromSupplier:s.id});
      return '<dl class="rec-facts">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'+
        '<div class="rec-related"><a href="'+esc(url)+'">'+(v.available>0&&!v.hold?'按原单请款':'查看原付款')+'</a><a href="../finance/finance-invoice.html?business=airclose&amp;purchase='+encodeURIComponent(p.id)+'">核对成本票</a></div>';
    }).join('');
  }
  return {session,persist,start,result};
};
