'use strict';
/* 原单内的散客委托、确认报价、票前核对。收款和调价使用原业务抽屉。 */
window.createAirRetailViews=function({R,M,DV,field,section,facts,amount,line,esc,button,linkbutton}){
  const time=o=>o.issueBy?.replace('T',' ')||'未记录';
  const business=()=>window.AirBusiness.load();
  const payment=o=>R.financial(o,DV.funds(o).db);
  const before=(o,f)=>f.later?f.credit.terms:amount(f.before,o.currency);
  function source(o,edit=false){
    const s=o.retailSource;
    return facts([['委托部门',s.unit],['原销售',s.agent],['内部通行号',o.passNo||'待核'],
      ['旅游成交价',amount(s.sale)],['航服供票报价',amount(M.totals(o).sale,o.currency)],['内部接收公司',o.receiver]])+
      (edit||!['草稿','待确认','待出票'].includes(o.state)?'':linkbutton('核对通行号','verify-pass',o.id));
  }
  function internal(o){
    return section('内部散客委托','<div class="ao-grid ao-grid-3">'+
      field('客户类型','customerType',o.customerType,'text',['散客','企业','同行','内部'])+
      field('来源销售订单','sourceOrder',o.sourceOrder,'text',R.sales.map(s=>[s.no,s.channel+' · '+s.no+' · '+s.person]))+
      field('经办人','operator',o.operator,'text',['孙丽','王芳','陈红'])+'</div>'+source(o,true));
  }
  function estimate(o){
    const later=o.retailSource?'内部结算':o.clientTerms?.terms==='月结'||o.terms==='账期'?'月结':'';
    return '含服务费应收 '+amount(M.totals(o).sale,o.currency)+'　·　'+(later?later+'，出票前核对约定':'票前应到 '+amount(M.totals(o).sale,o.currency));
  }
  function paymentFacts(o,f){
    return facts([['结算方式',f.credit.terms],['票前应到',f.later?'按约定后结':before(o,f)],
      ['已分配实收',amount(f.paid,o.currency)],['最晚出票时间',time(o)],
      ...(f.credit.terms==='月结'?[['可用额度',amount(f.credit.available,o.currency)],['授权到期',f.credit.credit.until||'待核']]:[]),
      ...(f.credit.exception?[['资金例外已批准',f.credit.exception.id]]:[])]);
  }
  function review(o,expanded){
    const f=payment(o),c=o.currency,t=M.totals(o);
    const count=o.charterVersion?o.bookedSeats+' 席 · 已交 '+o.people.length+' 人':o.people.length+' 人';
    const trip=o.legs.map(l=>l.date+' '+l.flight+' '+l.from+' → '+l.to).join('、');
    const user=o.retailSource?.agent||o.personalName||o.contact||'';
    const timing=o.issueBy?['最晚出票时间',time(o)]:o.charterSupply?.validUntil?['份额有效至',o.charterSupply.validUntil]:['出发日期',o.legs[0]?.date];
    return '<div class="ar-acceptance">'+section('本次供票',facts([['结算客户',o.customer],['销售价',amount(t.sale==null?null:Number(o.sale),c)],
      ['服务费',amount(Number(o.service||0),c)],['含服务费应收',amount(t.sale,c)],['供票供应商',o.supplier],
      ...(o.charterVersion?[['包机项目',o.charterProject]]:[['预估采购成本',amount(t.cost,c)]]),
      ['报价有效至',o.quoteUntil||'未记录'],timing])+
      '<div class="ar-trip">'+esc(count+'　'+trip)+'</div>')+
      section('收款条件',facts([['结算方式',f.credit.terms],['票前应到',f.later?'按约定后结':before(o,f)],
        ['已分配实收',amount(f.paid,c)],f.later?['票前核对',f.credit.terms==='内部结算'?o.passNo||'通行号待核':'可用额度 '+amount(f.credit.available,c)]:['票前还差',amount(f.remaining,c)]]))+
      section('委托确认','<div class="ao-grid">'+field('委托确认人','quoteContact',user,'text',null,'placeholder="按确认件核对"')+
        field('确认依据','quoteProof',o.priceBasis,'text',null,'placeholder="客户回函、确认单号等"')+'</div>')+
      '<details class="ar-review-more"><summary>查看订单资料</summary>'+expanded+'</details></div>';
  }
  function accepted(q){
    return facts([['确认时含服务费报价',amount(q.total,q.currency)],['确认日期',q.date],
      ['委托确认人',q.acceptedBy||'未单独登记'],['客户接受依据',q.proof],...(q.operator?[['接单经办',q.operator]]:[])]);
  }
  function quote(o){
    if(!R.retail(o))return o.supplyAcceptance?section('供票确认',accepted(o.supplyAcceptance)):'';
    const b=business(),q=o.quoteAccepted,f=payment(o);
    const changes=b.changes.filter(c=>c.orderId===o.id&&c.repricing);
    const effect=window.AirBusiness.effect(b,o);
    const history=changes.map(c=>'<div class="ar-action"><button class="ao-link" type="button" data-ab="change" data-id="'+esc(c.id)+'">'+esc(c.id)+'</button>'+
      line(c.state+(c.effective?' · 已生效':' · 未生效'))+line('应收增减 '+amount(c.saleDelta,o.currency)+' / 成本增减 '+amount(c.costDelta,o.currency),true)+'</div>').join('');
    const actions=(o.state==='待出票'&&o.supplierConfirmed&&!R.pendingChange(b,o)?linkbutton('申请调价','reprice',o.id):'');
    return section('散客委托与报价','<div class="ar-quote">'+facts([['航服业务号',o.businessNo||'未记录'],['报价进度',R.quoteState(o)],
      ['采购成本依据',q?.costBasis||o.costBasis||'待补'],
      ...(o.state!=='已取消'&&changes.some(c=>c.effective)?[['当前应收',amount(effect.sale,o.currency)],['当前采购成本',amount(effect.cost,o.currency)],
        ['当前预计毛利',amount(window.AirBusiness.round(effect.sale-effect.cost),o.currency)]]:[])])+
      (q?accepted(q):'')+(o.retailSource?source(o):'')+paymentFacts(o,f)+history+actions+'</div>');
  }
  function money(o){
    const {F,db,r}=DV.funds(o),f=R.financial(o,db);
    const advance=F.advanceAccounts(db).find(a=>a.id===F.advanceKey(r)&&a.available>0);
    const apply=F.collectible(r)&&F.due(db,r)>0&&!o.retailSource;
    return '<div class="ar-action">'+(apply?button('申请收款','collect-order',o.id,true):'')+
      '<a class="ao-link" href="../finance/air-funds.html?order='+encodeURIComponent(o.id)+'">查看资金记录</a>'+
      (f.total!==null&&f.paid>f.total?line('实收超出应收 '+amount(F.round(f.paid-f.total),o.currency)+'，请核对原款'):'')+
      (advance?'<a class="ao-link" href="../finance/air-funds.html?advance='+encodeURIComponent(advance.id)+'">可用预收 '+esc(amount(advance.available,o.currency))+'</a>':'')+
      line(o.retailSource?'内部委托按约定结算':f.credit.allowed?'已满足票前款项条件':f.credit.reasons.join('、'),true)+'</div>';
  }
  function check(o,drawer=false){
    if(!R.retail(o)||!['待出票','出票中'].includes(o.state))return '';
    const f=payment(o);
    const conditions=paymentFacts(o,f);
    if(drawer)return conditions;
    const {ready,results,common}=R.readiness(o,business(),M.businessDay(),f.credit);
    return section('出票前核对',conditions+
      (common.length?'<div class="ao-warning">'+esc(common.join('，'))+'</div>':'')+
      '<div class="ar-check">'+results.map(t=>'<div>'+line(t.person)+line((t.date||'日期待核')+' · '+(t.flight||'航班待核'))+
        '<strong class="'+(t.result==='可出票'?'ar-ready':'')+'">'+esc(t.result)+'</strong></div>').join('')+'</div>'+
      (M.issueLimit(o)?button('核对订座时限','renew-limit',o.id):'')+(ready?button('出票','issue',o.id,true):'')+(o.tickets.some(t=>t.state==='结果待查')?button('查询出票结果','query-result',o.id):''));
  }
  return {internal,estimate,review,quote,money,check,time,before};
};
