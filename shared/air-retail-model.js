/* 散客委托、报价和出票前核对，复用订单与收付款的原始记录。 */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./air-orders-model.js'),require('./air-funds-model.js'));
  else root.AirRetail=factory(root.AirOrders,root.AirFunds);
})(typeof window==='undefined'?globalThis:window,function(M,F){
  'use strict';
  const retail=o=>o.type==='BSP散票';
  const nextDay=(day,n=1)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
  // 两笔独立的无团销售委托，用于演示引用。正式编号及公司间约定待确认。
  const sales=[
    {channel:'门店',unit:'北京朝阳门店',agent:'陈红',company:'北京凯撒国际旅行社',no:'MD-SK-001',pass:'',person:'王晓',flight:'CA1501',to:'SHA',sale:2230,supply:2000,cost:1780},
    {channel:'呼叫中心',unit:'北京呼叫中心',agent:'王芳',company:'北京凯撒国际旅行社',no:'HJ-SK-002',pass:'TX-SK-002',person:'李阳',flight:'CA1351',to:'CAN',sale:2480,supply:2200,cost:1950}
  ];
  function prepare(o,day=M.businessDay()){
    if(!retail(o))return;
    if(!o.issueBy)o.issueBy=nextDay(day)+'T18:00';
    if(!o.id||o.ticketEntryKind&&!o.quoteAccepted)o.quoteUntil=o.issueBy.slice(0,10);
  }
  function clearSource(o){
    delete o.ticketEntryKind;delete o.ticketEntrySignature;delete o.retailSource;delete o.passNo;delete o.passHistory;delete o.receiver;
    Object.assign(o,{sourceOrder:'',sourceOrders:[],department:'',group:'',customer:'',customerType:'散客',
      terms:'现结',internalTerms:'按团供票结算',bookingPnr:'',bookingAirlineNo:'',supplier:'',carrier:'',source:'BSP',account:'BSP结算账户',
      people:[],legs:[M.leg('L1','','','','')],tickets:[],roster:M.blank().roster,
      sale:'',cost:'',fare:'',tax:'',other:0,service:0,priceBasis:'',costBasis:'',installments:[],received:0,credit:M.blank().credit});
  }
  function useSale(o,no,day=M.businessDay()){
    const s=sales.find(x=>x.no===no);
    if(!s||!retail(o))throw Error('请选择本次散客销售委托');
    clearSource(o);
    const p={...M.person(no+'-P1',s.person),english:'',docType:'身份证',docNo:s.channel==='门店'?'110101198805200011':'110101198805200022'};
    Object.assign(o,{customerType:'内部',retailSource:M.copy(s),receiver:s.company,customer:s.company,sourceOrder:s.no,
      passNo:s.pass,passHistory:[],department:s.unit,terms:'账期',internalTerms:'按内部供票约定后结',currency:'CNY',
      people:[p],roster:{sourceVersion:1,claimed:1,accepted:1,pending:null},legs:[M.leg('L1','PEK',s.to,nextDay(day,10),s.flight)],
      supplier:'中国国际航空',carrier:'中国国际航空',sale:s.supply,cost:s.cost,fare:s.cost-50,tax:50,
      priceBasis:s.no+' 内部供票报价',costBasis:'航司白屏询价（演示）',quoteUntil:nextDay(day),issueBy:nextDay(day)+'T18:00'});
    M.syncTickets(o);
  }
  function setPass(o,value,basis){
    if(!o.retailSource||!['草稿','待确认','待出票'].includes(o.state))throw Error('当前订单不适用内部通行号核对');
    const next=value.trim();
    if(!next||next===o.passNo)throw Error('通行号尚未变更');
    const previous=o.passNo||'';
    (o.passHistory||=[]).push({previous,next,basis});
    o.passNo=next;
    M.log(o,'核对内部通行号','superadmin',{basis,changes:[{label:'内部通行号',before:previous||'待核',after:next}]});
  }
  function extend(o,next,basis){
    if(!retail(o)||!['待出票','出票中'].includes(o.state)||!M.issueLimit(o))throw Error('本单无需重新核对订座时限');
    if(!next||M.issueLimit({issueBy:next}))throw Error('新时限已过，请核对航司确认时间');
    const previous=o.issueBy;
    o.issueBy=next;
    M.log(o,'更新订座时限','superadmin',{basis,changes:[{label:'最晚出票时间',before:previous,after:next}]});
  }
  function search(o,query,business={}){
    if(!query)return true;
    const fields=[o.id,o.businessNo,o.airGroup,o.internalGroup,o.productName,o.contactPhone,o.contactEmail,o.personalName,o.customer,o.contact,o.payer,o.group,o.externalGroup,...(o.previousGroups||[]),o.passNo,o.sourceOrder,o.bookingPnr,o.bookingAirlineNo,
      ...(o.legs||[]).flatMap(l=>[l.flight,l.from,l.to]),o.retailSource?.unit,o.retailSource?.channel,...(o.sourceOrders||[]),...(o.passHistory||[]).flatMap(x=>[x.previous,x.next]),
      ...(o.people||[]).flatMap(p=>[p.name,p.english]),...(o.tickets||[]).flatMap(t=>[t.ticket,t.pnr,t.airlineNo,t.oldTicket,t.newTicket])];
    for(const c of business.changes||[]){
      if(c.orderId!==o.id)continue;
      if(c.effective)fields.push(c.newName,c.identity?.name);
      for(const t of c.results||[])if(t.state==='成功')fields.push(t.oldTicket,t.newTicket,t.pnr,t.airlineNo);
    }
    const q=query.toUpperCase().trim(),digits=q.replace(/[-\s]/g,'');
    return fields.some(v=>v&&(String(v).toUpperCase().includes(q)||/^\d{13}$/.test(digits)&&M.ticketNo(String(v))===digits));
  }
  function quoteState(o,day=M.businessDay()){
    if(o.state==='已取消')return '已取消';
    if(o.quoteAccepted||o.supplierConfirmed&&o.state!=='草稿')return '报价已确认';
    if(o.sale===''||o.sale==null)return '待补价格';
    if(o.quoteUntil&&o.quoteUntil<day)return '报价已失效';
    return o.state==='草稿'?'报价草稿':'待确认报价';
  }
  function pendingChange(business,o){
    return (business.changes||[]).find(c=>c.orderId===o.id&&c.repricing&&['审批中','处理中'].includes(c.state)&&!c.effective);
  }
  function financial(o,db,day=M.businessDay()){
    const row=db.orders.find(x=>x.id===o.id)||o;
    const total=F.sale(row),paid=F.received(db,row),remaining=total===null?null:Math.max(0,F.round(total-paid));
    const credit=F.creditCheck(db,row,day);
    const later=credit.terms==='月结'||credit.terms==='内部结算';
    return {total,paid,remaining,credit,later,before:later?0:total};
  }
  function readiness(o,business={},day=M.businessDay(),funding=null){
    const common=['待出票','出票中'].includes(o.state)?M.blockers(o,day,funding,business):['订单尚未进入出票阶段'];
    const results=o.tickets.map(t=>{
      const person=o.people.find(p=>p.id===t.personId),leg=o.legs.find(l=>l.id===t.legId);
      const gaps=person?M.docGaps(person,o):['名单待核'];
      const result=t.state==='已出票'?'已出票':t.state==='结果待查'?'待查证':gaps.length?gaps.join('、'):common.length?'待满足出票条件':t.state==='失败'?'失败，可重办':'可出票';
      return {person:person?.name,flight:leg?.flight,date:leg?.date,result};
    });
    return {results,common,ready:results.filter(x=>['可出票','失败，可重办'].includes(x.result)).length};
  }
  return {retail,extend,prepare,sales,clearSource,useSale,setPass,search,quoteState,financial,readiness,pendingChange};
});
