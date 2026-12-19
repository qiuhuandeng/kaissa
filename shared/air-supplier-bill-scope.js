/* 供应商原件逐行保留。已确认版本只引用其实际纳入的采购依据，余项按原行续办。 */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./air-reconciliation-model'));
  else root.AirSupplierBillScope=factory(root.AirReconciliation);
})(typeof window==='undefined'?globalThis:window,function(R){
  'use strict';
  function parse(text,scope,availability,from,to,node){
    const [headers,...rows]=R.csvParse(text.replace(/^\uFEFF/,''));
    const key=headers?.indexOf('采购确认单号'),amount=headers?.indexOf('金额');
    R.must(key>=0&&amount>=0&&rows.length,'请核对 CSV 表头及明细');
    const original=rows.map((r,i)=>({row:i+2,ref:r[key]?.trim()||'',raw:r[amount]?.trim()||''}));
    return classify(original,scope,availability,from,to,node);
  }
  function classify(original,scope,availability,from,to,node){
    const seen=new Map();
    return original.map(({row:index,ref,raw})=>{
      const row={row:index,ref,raw,amount:null};
      try{row.amount=R.money(raw);}catch{return {...row,reason:'原件金额待核'};}
      if(!ref)return {...row,reason:'缺少采购确认单号'};
      const matches=scope.filter(l=>l.id===ref||l.confirmation===ref);
      const l=matches.length===1?matches[0]:null;
      if(!l)return {...row,reason:matches.length?'存在多笔候选':'未匹配采购依据'};
      const first=seen.get(l.id);
      if(first)return {...row,duplicate:first.amount===row.amount,reason:first.amount===row.amount?'与第 '+first.row+' 行重复':'同单号金额不同'};
      seen.set(l.id,row);
      if(l.date<from||l.date>to)return {...row,reason:'不在本次期间'};
      if(node!=='按期间汇总'&&l.name!==node)return {...row,reason:'不在本次结算范围'};
      const blocked=availability(l.id);
      if(blocked)return {...row,reason:blocked,duplicate:blocked.startsWith('已纳入 ')&&row.amount===l.amount};
      if(row.amount<0)return {...row,reason:'负数来账待核退补依据'};
      return {...row,sourceId:l.id};
    });
  }
  const sum=rows=>rows.some(x=>x.amount==null)?null:R.sum(rows.map(x=>x.amount));
  function inspect(s,statements=[]){
    const bill=s.purchaseBill;
    if(!bill?.originalRows?.length)return null;
    const chosen=new Set(s.lines.map(l=>l.id)),children=statements.filter(x=>x.state!=='void'&&x.purchaseBill?.sourceStatement===s.id);
    const rows=bill.originalRows.map(x=>{
      const child=children.find(y=>y.purchaseBill.sourceRow===x.row);
      const state=x.duplicate?'重复剔除':chosen.has(x.sourceId)?'本版纳入':child?.state==='confirmed'?'补充已确认':child?'补充处理中':'待核';
      const follow=bill.followUps?.find(y=>y.row===x.row);
      return {...x,state,child:child?.id,follow,reason:x.reason||'未勾选本行'};
    });
    const group=state=>rows.filter(x=>x.state===state);
    const pending=group('待核'),duplicates=group('重复剔除'),inFlight=group('补充处理中');
    const included=group('本版纳入');
    return {rows,pending,duplicates,inFlight,gross:sum(rows),included:sum(included),excluded:sum(duplicates),
      remaining:sum(pending),processing:sum(inFlight),supplemented:sum(group('补充已确认')),
      confirmed:s.state==='confirmed'?sum(s.lines):null,partial:included.length+duplicates.length<rows.length};
  }
  // 余项只能引用尚未对账的同公司、协议和币种的原单，不用原件金额倒造采购单。
  function candidates(s,session,row){
    const other=new Set(s.purchaseBill.originalRows.filter(x=>x.row!==row.row).map(x=>x.sourceId));
    return session.sources().filter(l=>!other.has(l.id)&&(!row.sourceId||l.id===row.sourceId)&&l.company===s.company&&l.supplier===s.supplier&&l.agreement===s.agreement&&
      l.currency===s.currency&&l.date>=s.start&&l.date<=s.end&&!session.availability(l.id));
  }
  function supplement(s,session,rowId,id,reason){
    const bill=s.purchaseBill,item=inspect(s,session.list())?.pending.find(r=>r.row===rowId);
    R.must(s.state==='confirmed'&&item,'本项已办理或原版尚未确认，请核对原记录');
    const source=candidates(s,session,item).find(x=>x.id===id);
    R.must(source&&item.amount!=null&&item.amount>=0,'请选择可用采购依据并核实来账金额');
    R.must(reason?.trim(),'请填写余项对应依据');
    return session.saveDraft({company:s.company,supplier:s.supplier,agreement:s.agreement,currency:s.currency,start:s.start,end:s.end,
      remark:reason.trim(),ids:[id],purchaseBill:{issuer:'供应商出账',file:bill.file,reference:bill.reference,owner:bill.owner,
        terms:bill.terms,node:source.name,sourceStatement:s.id,sourceRow:rowId,originalRef:item.ref,claims:[{id,amount:item.amount}]}},null,true);
  }
  return {parse,classify,inspect,candidates,supplement};
});
