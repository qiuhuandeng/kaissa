/* 机票订单只读详情；办理入口统一在订单列表。 */
(function(){'use strict';
window.createAirOrderDetailViews=function(h){
 const {M,esc:E,section:S,facts,amount:money,line,tag,historyItem}=h;
 const tabs=['订单资料','名单出票','收付款','退改记录','结算日志','操作日志'];
 const empty=t=>'<div class="ao-empty">'+E(t)+'</div>';
 const table=(heads,rows,widths=[])=>'<div class="table-wrap ao-table-wrap" tabindex="0"><table class="ao-detail-table"><colgroup>'+heads.map((_,i)=>'<col'+(widths[i]?' style="width:'+widths[i]+'px"':'')+'>').join('')+'</colgroup><thead><tr>'+heads.map(t=>'<th>'+E(t)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(rows.length?'':empty('暂无记录'))+'</div>';
 const anchor=(label,url)=>'<a href="'+E(url)+'">'+E(label)+'</a>';
 const bdb=()=>window.AirBusiness.load();
 const projectId=o=>o.charterProjectId||M.seats.find(s=>s.id===o.seat)?.project||'';
 const project=o=>window.AirCharter?.load().projects.find(p=>p.id===projectId(o));
 const sources=o=>(o.sourceOrders?.length?o.sourceOrders:[o.sourceOrder]).filter(Boolean).join('、')||'—';
 function funds(o){const F=window.AirFunds,db=F.load();F.syncOrders(db,[o],bdb());const r=F.get(db,'orders',o.id);return {F,db,r,total:F.sale(r),received:F.received(db,r),due:F.due(db,r)};}
 function flightTable(o){return table(['航班 / 来源','行程','出发日期 / 时间','舱位 / 人数'],o.legs.map(l=>[line(l.flight||'待确认')+line(l.additional?'额外航段':M.seatSource(o),true),line((M.airports[l.from]?.[0]||'')+' '+l.from+' → '+(M.airports[l.to]?.[0]||'')+' '+l.to)+line(l.additional?[l.carrier,l.supplier,l.source].filter(Boolean).join(' / '):o.carrier+' / '+o.supplier,true),line(l.date||'待确认')+line(l.time||'时间未提供',true),line(l.cabin||'未提供')+line(o.people.filter(p=>M.legHasPerson(l,p.id)).length+' 人',true)]),[160,0,160,130]);}
 function overview(o){
  const repriced=bdb().changes.some(c=>c.orderId===o.id&&c.repricing&&c.effective);
  const isCharter=M.seatSource(o)==='包机机位',isTeam=!isCharter&&M.orderType(o)==='团队票',seat=M.seats.find(s=>s.id===o.seat),p=project(o),q=o.charterSupply;
  let body=S(isTeam?'团队与客户':isCharter?'供票来源与客户':'客户信息',facts([
   ...(isTeam?[['建单来源',o.teamSourceMode||(o.customerType==='内部'?'内部团队':'外部委托')],o.externalGroup?['外部委托团号',o.externalGroup]:['关联团期',o.group||'不关联内部团期'],['来源销售订单',sources(o)],['产品部门',o.department||'—']]:[]),
   ...(isCharter?[['供票用途',o.charterUse||(M.orderType(o)==='散客票'?'余位散卖':o.customerType==='内部'?'内部团队供票':'外部客户分销')],['名单来源',o.charterRosterSource||(o.group?'团队来源':'客户提供名单')],['关联团期',o.group||'—'],['来源销售订单',sources(o)],...(o.charterUse==='内部团队供票'?[['选择方式',o.charterSourceMode||'按团期'],['产品部门',o.department||'—']]:[])]:[]),
   ...(!isTeam&&!isCharter&&!o.retailSource&&o.customerType==='内部'?[['产品部门',o.department||'—'],['关联团号',o.group||'—'],['来源销售订单',sources(o)]]:[]),['结算客户',o.customer],['客户类型',o.customerType],['供票公司',o.company],['经办人',o.operator],...(o.contact||isCharter?[['联系人',o.contact||'未填写'],['联系电话',o.contactPhone||'未填写']]:[])]));
  if(o.reductions?.length)body+=S('出票前减人及定损',o.reductions.map(x=>facts([['旅客',x.names.join('、')],['释放占位',x.qty+' 席'],['处理结果',x.state],['客户承担',x.state==='已确认'?money(x.charge,o.currency):'待核'],['供应商损失',x.state==='已确认'?money(x.loss,o.currency):'待核'],['依据',x.evidence||x.basis]])).join(''));
  if(o.clientTerms){
    const v=o.clientTerms;
    body+=S('客户结算约定',facts([['签约客户',v.customer],['付款人',o.payer],['开票对象',o.invoiceTitle],['约定采用日期',v.accepted],
      ['收款条件',v.terms],['有效期至',v.until||'长期'],['合同或依据',v.contract||v.basis],...(v.terms==='月结'?[['约定账期',v.cycle||'待核对']]:[])])+
      '<p class="ao-related">'+anchor('查看客户条款','air-customers.html?id='+encodeURIComponent(o.customerId)+'&fromOrder='+encodeURIComponent(o.id)+'&returnQuery='+encodeURIComponent(location.search.slice(1)))+'</p>');
  }else if(o.customerType==='内部'&&!o.retailSource)body+=facts([['内部接收公司',o.receiver||o.customer]]);
  if(isTeam)body+=S('使用机位',facts([['机位来源',M.seatSource(o)],['机位采购',seat?.name||o.teamIntake?.seat?.name||o.seatRequest||(o.seat?'已认领机位':'未引用机位')],['采购编号',o.seat||'未引用机位'],['供票供应商',o.supplier],['供票人数',(o.requestedCount||o.people.length)+' 人'],['供应确认',o.supplierConfirmed?'已确认':'待确认']]));
  if(isCharter)body+=S('使用机位',facts([['机位来源',M.seatSource(o)],['包机项目',o.charterProject||p?.name||projectId(o)||'未关联'],['包机协议',o.agreement||q?.agreement||seat?.agreement||p?.agreement?.no||p?.agreement||'未提供'],['机位编号',o.seat||'未记录'],['航期',o.legs[0]?.date+' 至 '+o.legs.at(-1)?.date],['使用额度',q?.label||'历史记录未提供份额'],['额度所属',q?.customer||'未提供'],['可售范围',q?.scope||'未提供'],['可售截止',q?.validUntil||'待确认'],['订购席位',o.bookedSeats?o.bookedSeats+' 席':'历史记录未提供'],['已提供名单',o.people.length+' 人'],['待补名单',o.bookedSeats?Math.max(0,o.bookedSeats-o.people.length)+' 人':'待核对订购席位'],['名单截止',q?.terms?.rosterDeadline||'待确认'],['部分名单确认',q?.terms?.partialRoster?'协议允许':'依协议确认'],['供应确认',o.supplierConfirmed?'已确认':'待确认']])+(window.caesarAirCharterEnabled&&projectId(o)?'<p class="ao-related">'+anchor('查看包机项目','air-charter-detail.html?id='+encodeURIComponent(projectId(o)))+'</p>':''));
  if(isCharter)body+=S('名单及变更约定',facts([['更名 / 退位条件',q?.terms?.changeRule||'待核对项目分销约定'],['约定依据',q?.terms?.basis||'待提供']]));
  body+=S('航班与订座',facts([...(!isTeam&&!isCharter?[['机位来源',M.seatSource(o)]]:[]),['承运航司',o.carrier],['供票供应商',o.supplier],['行程范围',M.geo(o.legs)],['采购来源',M.displayName(o.source)],[isTeam||isCharter?'主行程订座编号':'PNR订座编号',o.bookingPnr||[...new Set(o.tickets.filter(t=>!o.legs.find(l=>l.id===t.legId)?.additional).map(t=>t.pnr).filter(Boolean))].join('、')||'未提供'],['航司订单号',o.bookingAirlineNo||[...new Set(o.tickets.filter(t=>!o.legs.find(l=>l.id===t.legId)?.additional).map(t=>t.airlineNo).filter(Boolean))].join('、')||'未提供']])+'<div class="ao-detail-gap">'+flightTable(o)+'</div>');
  body+=S(isCharter?'供票报价':isTeam?'团队报价':'票价与结算',facts([
   ['币种',o.currency],...(isCharter?[['报价方式',o.priceMode||'历史整单报价'],['供票单价',o.priceMode==='按席报价'?money(o.unitPrice,o.currency):'—'],['含税范围',o.taxScope||'待确认']]:[['票面价',money(o.fare===''?null:o.fare,o.currency)],['税费',money(o.tax===''?null:o.tax,o.currency)],['其他采购费用',money(o.other,o.currency)],...(isTeam?[]:[['政策扣点',o.deduction+'%（'+o.deductionBase+'）']]),[repriced?'原预估采购成本':'预估采购成本',money(o.cost===''?null:o.cost,o.currency)],['采购结算账户',o.account?o.account+(h.entryAccounts&&!h.entryAccounts(o).includes(o.account)?'（与当前采购来源、供应商或币种不符，待核）':''):'未选择']]),
   ['本单销售价',money(o.sale===''?null:o.sale,o.currency)],[isCharter?'额外服务金额':'服务费',money(o.service,o.currency)],[bdb().changes.some(c=>c.orderId===o.id&&c.effective)?'原订应收':'本单应收',money(M.totals(o).sale,o.currency)],['客户结算条件',o.retailSource?'内部结算':o.clientTerms?.terms||o.terms],...(o.customerType==='内部'?[['内部供票方式',o.internalTerms]]:[]),['价格依据',o.priceBasis||'未填写'],['报价有效期',o.quoteUntil||'未填写'],...(isCharter?[['采购成本分摊','待财务确认']]:[[repriced?'原预计毛利':'预计毛利',money(M.totals(o).margin,o.currency)]]) ]));
  const demand=window.AirSourceDemand?.latest(o);if(demand)body+=S('来源供票需求',facts([['需求版本','第'+demand.version+'版'],['处理状态',demand.state],['需求依据',demand.reason||'—'],['供票条件',o.sourceConditionsPending?'变更后待复核':o.supplierConfirmed?'已确认':'待确认']]));
  if(o.state==='已取消')body+=S('取消记录',facts([['取消原因',o.cancelReason||'来源需求取消'],['取消时间',o.cancelTime||'见操作日志'],['原团号',o.cancellation?.group||o.group||'无团散票'],['定损状态',o.cancellation?.state||'待定损'],['客户最终费用',o.cancellation?.state==='已确认'?money(o.cancellation.sale,o.currency):'待确认'],['供应商最终损失',o.cancellation?.state==='已确认'?money(o.cancellation.cost,o.currency):'待确认'],['定损依据',o.cancellation?.basis||'待补']]));
  return body;
 }
 function receiptHistory(t){
  if(!t.requests?.length)return '';
  return '<details><summary>出票记录（'+t.requests.length+'）</summary>'+t.requests.map(x=>line(x.action+' · '+x.state)+line(x.requestNo,true)+line([x.pnr,x.airlineNo,x.ticket,x.reason].filter(Boolean).join(' · '),true)+line(new Date(x.at).toLocaleString('zh-CN'),true)).join('')+'</details>';
 }
 function rosterFacts(o,v,added){
  const count=[added?'原名单人数':'当前人数',o.people.length+' 人'];
  if(o.type==='团队票'&&o.customerType!=='内部'&&!o.teamIntake){
   const batches=o.rosterBatches||[];
   const skipped=batches.reduce((n,b)=>n+b.pending.length,0);
   return facts([count,['名单来源',batches.length?batches.map(b=>b.file).join('、'):'订单录入'],
    [skipped&&['草稿','待确认'].includes(o.state)?'待修正':'未导入',skipped+' 行']]);
  }
  return facts([['名单版本','第'+v.sourceVersion+'版'],['计调确认',v.claimed?'第'+v.claimed+'版':'未确认'],['票务接收',v.accepted?'第'+v.accepted+'版':'未接收'],count,['待核来源名单',v.pending?v.pending.length+' 人':'无'],...(o.bookedSeats?[['待补名单',Math.max(0,o.bookedSeats-o.people.length)+' 人']]:[])]);
 }
 function roster(o){const B=window.AirBusiness,db=bdb(),v=o.roster,changed=db.changes.some(c=>c.orderId===o.id&&c.approved);return S('乘客名单',rosterFacts(o,v,B.additionRecords(db,o).length>0)+'<div class="ao-detail-gap">'+table(['乘客 / 名单来源','证件','出生 / 有效期','国籍','联运出发地'],o.people.map(original=>{const p=B.currentPerson(db,o,original);return [line(p.name)+line(p.english||'未填写英文名',true)+line([p.gender,p.phone].filter(Boolean).join(' · '),true)+line(p.sourceOrder||p.sourceName||'客户提供名单',true),line(p.docType)+line(p.docNo||'未提供',true),line(p.birth||'未提供出生日期')+line('有效期 '+(p.expiry||'未提供'),true),E(p.nationality||'未提供'),line((M.airports[p.origin]?.[0]||'')+' '+(p.origin||''))];}),[210,175,165,90,0])+'</div>')+S('逐人逐段出票',table(['乘客 / 航班','行程 / 出发日期','舱位 / 餐食','订座 / 航司订单号','当前票号 / 结果'],o.tickets.map(original=>{const t=B.currentTicket(db,o,original),l=o.legs.find(l=>l.id===t.legId),p=o.people.find(p=>p.id===t.personId);return [line(p?.name)+line(t.changedFlight||l.flight,true),line((t.changedFrom||l.from)+' → '+(t.changedTo||l.to))+line(t.changedDate||l.date,true),line(t.changedCabin||t.cabin)+line(t.bookingCode?'订座舱位 '+t.bookingCode:'',true)+line(t.meal,true),line(t.pnr||'未提供订座编号')+line(t.airlineNo||'未提供航司订单号',true)+receiptHistory(original),line(t.ticket||'—')+tag(t.state)+(original.ticket&&original.ticket!==t.ticket?line('原票 '+original.ticket,true):t.reason?line(t.reason,true):'')];}),[160,185,140,185,0])+(changed?'<p class="ao-muted">已生效变更见退改记录，原票记录保留。</p>':''))+addedRoster(o,db)+(window.AirDocumentUI?.orderSection(o)||'');}
 function addedRoster(o,db){const rows=window.AirBusiness.additionRecords(db,o);return rows.length?S('加员出票记录',table(['新增乘客 / 证件','新增航段 / 日期','新增票号 / 结果','退改单'],rows.map(r=>[line(r.person.name)+line(r.person.docNo,true),line(r.leg.flight+' · '+r.leg.from+' → '+r.leg.to)+line(r.leg.date,true),line(r.ticket||'未出票')+line(r.state,true),'<button class="ao-link" data-ab="change" data-id="'+E(r.changeId)+'">查看</button>']),[190,0,200,88])):'';}

 function billHistory(o,F,db){
  if(!F.monthly(o))return '';
  const bills=F.billFor(db,o.id);
  return S('客户账单',bills.length?table(['账期 / 合同','账单号','本期金额','确认状态'],bills.map(b=>{
    const l=b.lines.find(l=>l.orderId===o.id);
    return [line(b.period)+line(b.contract,true),anchor(b.id,'../finance/air-bills.html?id='+encodeURIComponent(b.id)),money(l.amount,b.currency),tag(F.billDecision(b,l).state)];
  }),[190,0,155,135]):empty('本单暂无账单'));
 }
 function orderInvoices(o){
  const X=window.AirClose,b=bdb(),x=X.load(),F=window.AirFunds;
  if(o.company!==X.company)return '';
  X.refreshOrders(x,[o],{...b,orders:[]},F.load(),window.AirBusiness,F,o.id);
  const s=x.sources.find(s=>s.side==='销项'&&s.order===o.id),v=X.invoiceBalance(x,s.id),cash=n=>money(n,o.currency);
  const url='../finance/finance-invoice.html?business=airclose&order='+encodeURIComponent(o.id);
  return S('客户开票',facts([['开票进度',X.progress(x,s,v)],['退改后金额',cash(v.limit)],['已开净额',cash(v.issued)],
   ['申请占用',cash(v.pending)],['可申请',X.invoiceIssues(x,s).length?'待核对':cash(v.available)],['待红冲 / 红冲中',cash(v.correctable)+' / '+cash(v.redPending)]])+

   x.invoices.filter(i=>i.items.some(y=>y.source===s.id)).map(i=>'　'+anchor(i.kind+' '+(i.no||i.id)+' · '+i.state,url+'&id='+encodeURIComponent(i.id))).join(''));
 }
 function payments(o){const {F,db,r,total,received,due}=funds(o),links=db.links.filter(p=>p.lines.some(l=>l.orderId===o.id)),claims=db.claims.filter(c=>c.lines.some(l=>l.orderId===o.id)),refunds=db.refunds.filter(c=>c.orderId===o.id),afterSales=bdb().changes.filter(c=>c.orderId===o.id&&!c.repricing&&c.approved&&Number(c.saleDelta)<0),requests=db.requests.filter(p=>{const s=db.sources.find(s=>s.id===p.source);return s?.orderId===o.id||s?.confirmations?.some(c=>c.orderIds.includes(o.id));});
  return S('客户款项',facts([['本单应收',money(total,o.currency)],['已确认收款净额',money(received,o.currency)],['未收金额',money(total===null?null:Math.max(0,total-received),o.currency)],['待财务复核',money(F.sum(claims.filter(c=>c.state==='待复核').flatMap(c=>c.lines.filter(l=>l.orderId===o.id).map(l=>l.amount))),o.currency)],['客户结算条件',o.retailSource?'内部结算':o.clientTerms?.terms||o.terms],['账期有效期',o.retailSource?'按内部约定':o.clientTerms?.terms==='月结'?o.clientTerms.until:o.credit?.valid?o.credit.until:'不适用']]))+
   billHistory(o,F,db)+orderInvoices(o)+S('收款计划',o.installments.length?table(['收款节点','计划日期','计划金额'],o.installments.map((p,i)=>['第'+(i+1)+'次',E(p.date),money(p.amount,o.currency)]),[0,180,180]):empty('本单未安排分次收款'))+
   S('收款申请',table(['收款申请 / 方式','收款账户','本单申请金额','状态','记录'],links.map(p=>[line(p.id)+line(p.method||'支付链接',true),line(p.collectionAccount?.name||'历史记录未提供')+line(p.collectionAccount?.number||'',true),money(p.lines.find(l=>l.orderId===o.id).amount,o.currency),tag(p.state),'<button class="ao-link" data-af="collection-view" data-id="'+E(p.id)+'">查看</button>']),[0,210,145,110,60]))+
   S('到账与认款',claims.length?table(['到账凭据 / 日期','本单金额','认款状态','认款单'],claims.map(c=>{const p=db.receipts.find(p=>p.id===c.receipt);return [line(p?.ref||c.receipt)+line(p?.date||'',true),money(F.sum(c.lines.filter(l=>l.orderId===o.id).map(l=>l.amount)),o.currency),tag(c.state),line(c.id)+(c.transfer?line(c.kind+' · '+c.transfer,true):'')];}),[0,145,120,230]):empty(Number(o.received)>0?'历史已确认收款 '+money(o.received,o.currency)+'，未提供逐笔到账明细':'尚无到账认款记录'))+
   S('客户退款',table(['退款单','金额','状态','依据'],[...refunds.map(r=>[E(r.id),money(r.amount,o.currency),tag(r.state),E(r.basis)]),...afterSales.map(c=>[line(c.id)+line('退改退款',true),money(Math.abs(Number(c.customer.amount??c.saleDelta)),o.currency),tag(c.customer.state),E(c.customer.receipt||c.customer.ref||c.reason)])],[230,145,115,0]))+
   (M.seatSource(o)==='包机机位'?S('项目协议采购款',facts([['包机项目',o.charterProject||project(o)?.name||'未关联'],['航司供应商',o.supplier],['采购款办理','包机项目协议款项']])+(window.caesarAirCharterEnabled&&projectId(o)?'<p class="ao-related">'+anchor('查看包机项目','air-charter-detail.html?id='+encodeURIComponent(projectId(o)))+'</p>':'')):S('采购付款记录',table(['付款申请','供应商 / 依据','申请金额','状态'],requests.map(p=>{const s=db.sources.find(s=>s.id===p.source);const refs=s?F.paymentSlips(db,s).filter(e=>e.request===p.id&&(!s.confirmations||e.parts.some(l=>s.confirmations.some(c=>c.id===l.id&&c.orderIds.includes(o.id))))).map(e=>e.ref):[];return [anchor(p.id,'../finance/air-funds.html?tab=付款办理&request='+encodeURIComponent(p.id))+line(refs.join('、'),true),line(s?.supplier)+line(s?.agreement,true),money(p.amount,o.currency)+(s?.confirmations?line('付款申请总额，含关联订单',true):''),tag(p.state)];}),[230,0,145,115])+(Number(o.paid)>0&&!requests.length?'<p class="ao-muted">历史采购实付 '+money(o.paid,o.currency)+'，未提供逐笔付款申请。</p>':'')));
 }
 function changes(o){const db=bdb(),rows=db.changes.filter(c=>c.orderId===o.id);return S('退改记录',table(['退改单 / 类型','办理范围','客户 / 采购增减','退改单状态'],rows.map(c=>[anchor(c.id,'air-changes.html?id='+encodeURIComponent(c.id))+line(c.repricing?'票前调价':c.type,true),line((c.scope||[]).map(k=>o.people.find(p=>p.id===k.split('|')[0])?.name).filter((x,i,a)=>x&&a.indexOf(x)===i).join('、'))+line(c.reason||'',true),line(money(c.saleDelta,c.currency))+line('采购 '+money(c.costDelta,c.currency),true),tag(c.state)]),[230,0,165,125]));}
 function settlement(o){const B=window.AirBusiness,business=bdb(),ss=business.settlements.filter(s=>s.lines.some(l=>l.orderId===o.id));
 const original=B.originals(business,o)[0];
 const entry=original&&!ss.includes(original)?'同团原结算 '+anchor(original.id,'../finance/air-settlement.html?id='+encodeURIComponent(original.id)):'';
 return S('结算记录',entry+table(['结算单 / 期间','本单应收 / 成本','结算状态'],ss.map(s=>{const l=B.total(B.visibleLines(s).filter(l=>l.orderId===o.id));return [anchor(s.id,'../finance/air-settlement.html?id='+encodeURIComponent(s.id))+line(s.period+' · '+(s.parent?'二次结算':s.kind),true),line(money(l?.sale??null,s.currency))+line('成本 '+money(l?.cost??null,s.currency),true),tag(s.state)]; }),[230,0,130]))+ss.map(s=>S(s.id+' · 结算日志',((s.versions||[]).length?table(['确认版本 / 期间','本单应收 / 成本','确认人 / 时间'],s.versions.map(v=>{const l=B.total(v.lines.filter(l=>l.orderId===o.id));return [line('第'+v.version+'版')+line(v.period,true),line(money(l?.sale??null,s.currency))+line('成本 '+money(l?.cost??null,s.currency),true),line(v.by)+line(v.at,true)];}),[180,0,230]):'')+'<ul class="ao-history">'+s.history.map(historyItem).join('')+'</ul>')).join('');}
 function logs(o){const db=window.AirFunds.load(),extra=db.links.filter(p=>p.lines.some(l=>l.orderId===o.id)).flatMap(p=>p.history.map(x=>({...x,text:'收款申请 '+p.id+' · '+x.text})));return S('操作日志','<ul class="ao-history">'+[...(o.history||[]),...extra].map(historyItem).join('')+'</ul>'+(!o.history?.length&&!extra.length?empty('暂无操作记录'):''));}
 return {tabs,overview,roster,payments,changes,settlement,logs,funds};
};
})();
