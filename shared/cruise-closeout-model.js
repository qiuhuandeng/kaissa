/* 采购履约核对记录；沿用采购会话，不生成应付、付款或会计记录。 */
(function(root){
  'use strict';
  const P=root.CaesarCruisePurchase, F=root.CruiseFinanceModel;
  const clone=x=>JSON.parse(JSON.stringify(x)), round=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
  const sum=(rows,key)=>round(rows.reduce((n,r)=>n+Number(r[key]||0),0));
  const key=(kind,id,date)=>[kind,id,date].join('|');
  const stamp=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'});
  function contexts(s,kind,id){
    const o=kind==='orders'?s.orders.find(x=>x.id===id):null;
    const source=kind==='contracts'?s.contracts.find(x=>x.id===id):o&&s.contracts.find(x=>x.id===o.contractId);
    const c=source&&P.activeContract(source);
    if(!c||c.status!=='已签订')return [];
    if(o&&['草稿','待审批','已退回'].includes(o.status))return [];
    const linkedOrders=kind==='contracts'&&P.requiresOrder(c)?s.orders.filter(o=>o.contractId===c.id&&!['草稿','待审批','已退回'].includes(o.status)).flatMap(o=>contexts(s,'orders',o.id)):[];
    const voyages=o?[o.voyage]:c.voyages.filter(v=>!P.requiresOrder(c)||s.receipts.some(r=>r.sourceKind===kind&&r.sourceId===id&&r.voyage.date===v.date));
    return linkedOrders.concat(voyages.map(v=>{
      const receipts=s.receipts.filter(r=>r.sourceKind===kind&&r.sourceId===id&&r.voyage.date===v.date&&r.status==='已入库');
      const legacy=receipts.some(r=>r.legacyNo===F.sharedSeed().no), lines=o?o.lines:c.lines;
      const contextKey=key(kind,id,v.date);
      const currency=(s.closeouts||[]).find(r=>r.key===contextKey)?.currency||'CNY';
      const ship=o?.ship||receipts[0]?.ship||c.ship;
      const company=o?.signingCompany||receipts[0]?.signingCompany||c.signingCompany;
      const detailEstimate=P.total(lines);
      const packageTotal=c.costMode==='package'&&!detailEstimate?P.contractTotal(c):null;
      return {key:contextKey,kind,id,contractId:c.id,title:c.title,ship,supplier:c.supplier,company,currency,date:v.date,back:v.back,voyage:'HC-'+ship.toUpperCase()+'-'+v.date.replaceAll('-',''),lines:clone(lines),quantity:sum(lines,'quantity'),received:receipts.reduce((n,r)=>n+sum(r.lines,'accepted'),0),estimate:packageTotal===null?detailEstimate:null,packageTotal,legacy,legacyGuarantee:c.legacyGuarantee,scope:c.scope};
    }));
  }
  function all(s=P.read()){return s.contracts.flatMap(c=>contexts(s,'contracts',c.id));}
  function context(k,s=P.read()){const c=all(s).find(c=>c.key===k);if(!c)throw Error('采购未生效或未找到对应航次');return c;}
  function defaults(c){
    const old=F.sharedSeed();
    return {key:c.key,version:0,status:'待核对',company:c.company||'上海凯撒',currency:c.currency,recognized:c.legacy?20:0,returned:0,
      ticket:sum(c.lines.map(l=>({amount:l.price*P.billable(l)})),'amount'),port:sum(c.lines.map(l=>({amount:l.tax*P.billable(l)})),'amount'),fuel:sum(c.lines.map(l=>({amount:l.fuel*P.billable(l)})),'amount'),other:sum(c.lines.map(l=>({amount:l.other*P.billable(l)})),'amount'),credit:0,
      loss:0,lossMode:'已含船费',guaranteeAmount:0,guaranteeMode:'已含船费',guaranteeScope:'待核合同范围',guaranteeCount:0,pending:0,pendingReason:'',reference:'船方最终费用核对单（示例）',reason:c.legacy?'采购约定与原共同船费相差240,000元，费用范围待核对':c.packageTotal!==null?'总价打包，按船方账单核对本航次费用':'按船方确认账单核对',
      shares:c.legacy?old.shares.map(x=>({id:x.id,label:x.city,amount:x.amount})):[],groupResults:{},history:[],confirmed:null};
  }
  function get(k,s=P.read()){const c=context(k,s),r=(s.closeouts||[]).find(r=>r.key===k);return clone(r||defaults(c));}
  function candidates(c){
    let orders={};try{orders=JSON.parse(root.localStorage?.getItem('caesarOrderFinanceEvents')||'{}').orders||{};}catch{}
    const po=c.kind==='orders'?P.read().orders.find(o=>o.id===c.id):null,groups=new Map();
    const linked=new Map(P.linkedSchedules().map(schedule=>[schedule.id,schedule]));
    if(!po?.salesOrder)for(const schedule of linked.values()){
      if(schedule.voyage!==c.voyage||schedule.cruiseContract!==c.contractId||schedule.cruiseCostCompany!==c.company)continue;
      groups.set(schedule.id,{id:schedule.id,label:schedule.productName,route:schedule.productName,company:schedule.cruiseCostCompany,currency:c.currency,date:schedule.departure,back:schedule.returnDate,voyage:c.voyage,orders:[],people:0});
    }
    for(const o of Object.values(orders)){
      if(o.cruiseBookingDetails?.supply?.voyage!==c.voyage||!o.sourceNo||['草稿','已取消','已退订'].includes(o.orderStatus))continue;
      if(po?.salesOrder&&o.orderNo!==po.salesOrder)continue;
      const id=o.sourceNo,schedule=linked.get(id);
      if(schedule&&(schedule.voyage!==c.voyage||schedule.cruiseContract!==c.contractId||schedule.cruiseCostCompany!==c.company))continue;
      const company=schedule?.cruiseCostCompany||o.businessOwnership?.productCompany||'';
      const row=groups.get(id)||{id,label:o.productName,route:o.productName,company,currency:c.currency,date:c.date,back:c.back,voyage:c.voyage,orders:[],people:0};
      if(row.company!==company)row.conflict=true;
      row.orders.push(o.orderNo);row.people+=Number(o.salesSnapshot?.peopleCount||0);groups.set(id,row);
    }
    return [...groups.values()].filter(g=>g.company&&!g.conflict);
  }
  function sourcesForGroup(id,s=P.read()){return all(s).filter(c=>get(c.key,s).shares.some(x=>x.id===id));}
  function locked(c,r,id){const g=groupResult(c,r,id);return g.costConfirmed||['审批中','已结算','审批通过'].includes(g.settlement);}
  function checkShares(c,r,old,s){
    if(r.currency!==c.currency)throw Error('采购原币不一致，请核对费用币种');
    const known=candidates(c);
    for(const a of r.shares){
      const previous=old.shares.find(x=>x.id===a.id);
      if(c.legacy&&previous&&!previous.voyage)continue;
      const g=known.find(x=>x.id===a.id);
      if(!g||a.voyage!==c.voyage||a.company!==g.company||a.currency!==c.currency)throw Error('团期来源或币种已变化，请重新核对本航次邮轮团期');
      if(r.company!==g.company)throw Error('费用承担公司与邮轮团期产品提供公司不一致');
      for(const other of sourcesForGroup(a.id,s).filter(x=>x.key!==c.key)){
        const record=get(other.key,s);
        if(other.voyage!==c.voyage||record.company!==r.company||record.currency!==r.currency)throw Error('该团已有不同航次、公司或币种的采购承担，请先核对费用归属');
        if(!previous&&locked(other,record,a.id))throw Error('本团成本已确认或结算，新增费用请走原二次结算');
      }
    }
    for(const a of old.shares){const next=r.shares.find(x=>x.id===a.id);if(locked(c,old,a.id)&&(!next||+next.amount!==+a.amount||next.company!==a.company||next.currency!==a.currency))throw Error('已确认成本或已结算承担不能改写，请走原二次结算');}
  }
  function attach(k,record,id){
    const c=context(k),g=candidates(c).find(x=>x.id===id);if(!g)throw Error('未找到本航次实际邮轮团期');
    if(record.shares.some(x=>x.id===id))throw Error('该邮轮团期已关联');
    const next=clone(record);next.shares.push({...g,amount:0});checkShares(c,next,record,P.read());return next;
  }
  function saveShares(k,shares){
    const s=P.read(),c=context(k,s),old=get(k,s),r={...old,shares:clone(shares)};
    validate(c,r,false);checkShares(c,r,old,s);r.version++;r.history.push({at:stamp(),text:'保存邮轮团期承担；船方已确认费用保持不变',amount:total(r)});
    s.closeouts=s.closeouts||[];const i=s.closeouts.findIndex(x=>x.key===k);if(i<0)s.closeouts.push(r);else s.closeouts[i]=r;P.write(s);return clone(r);
  }
  function total(r){return round(r.ticket+r.port+r.fuel+r.other-r.credit+(r.lossMode==='另计费用'?r.loss:0)+(r.guaranteeMode==='另计费用'?r.guaranteeAmount:0));}
  function facts(c,r){const amount=total(r),allocated=sum(r.shares,'amount'),shortfall=c.legacyGuarantee&&r.guaranteeScope==='本航次／间'?Math.max(0,r.guaranteeCount-r.recognized):null;
    return {amount,allocated,unassigned:round(amount-allocated),difference:c.estimate===null?null:round(amount-c.estimate),unsold:Math.max(0,c.quantity-r.returned-r.recognized),shortfall,receivedGap:c.quantity-c.received};}
  function validate(c,r,confirm){
    for(const k of ['recognized','returned','ticket','port','fuel','other','credit','loss','guaranteeAmount','guaranteeCount','pending'])if(!Number.isFinite(r[k])||r[k]<0)throw Error('数量或金额不正确，原记录未变更');
    if(!Number.isInteger(r.recognized)||!Number.isInteger(r.returned)||r.recognized+r.returned>c.quantity)throw Error('认可销售与已退舱合计超过采购量');
    if(total(r)<0||r.lossMode==='已含船费'&&r.loss>total(r)||r.guaranteeMode==='已含船费'&&r.guaranteeAmount>total(r))throw Error('已含费用或退费金额超过本次船方费用');
    if(!['已含船费','另计费用'].includes(r.lossMode)||!['已含船费','另计费用'].includes(r.guaranteeMode))throw Error('请核对费用是否已含');
    if(new Set(r.shares.map(x=>x.id)).size!==r.shares.length||r.shares.some(x=>!x.id||!Number.isFinite(+x.amount)||+x.amount<0))throw Error('团期承担重复或金额不正确');
    if(confirm&&c.legacyGuarantee&&r.guaranteeScope==='待核合同范围')throw Error('先明确本航次或打包累计的保底核对范围');
    if(confirm&&c.legacyGuarantee&&r.guaranteeScope==='打包累计／待结清')throw Error('打包保底尚未结清，请保留待核对，不按单航次确认补差');
    if(confirm&&r.pending>0)throw Error('仍有船方争议或售后费用待核，先保存核对记录');
    if(confirm&&!r.reference.trim())throw Error('请保留船方确认依据');
  }
  function save(k,values,confirm=false){
    const s=P.read(),c=context(k,s),old=get(k,s);
    if(old.status==='已核对')throw Error('核对记录已确认，后补费用从原二次结算办理');
    const r={...old,...clone(values),key:k};validate(c,r,confirm);checkShares(c,r,old,s);r.version=old.version+1;r.status=confirm?'已核对':'待核对';
    r.history=[...old.history,{at:stamp(),text:confirm?'确认船方费用及采购差额':'保存采购履约核对',amount:total(r)}];
    if(confirm)r.confirmed={at:stamp(),amount:total(r),reference:r.reference,estimate:c.estimate,shares:clone(r.shares)};
    s.closeouts=s.closeouts||[];const i=s.closeouts.findIndex(x=>x.key===k);if(i<0)s.closeouts.push(r);else s.closeouts[i]=r;P.write(s);return clone(r);
  }
  function sourceForGroup(id,s=P.read()){return sourcesForGroup(id,s)[0];}
  function groupResult(c,r,id){const row=r.groupResults[id];if(row)return clone(row);if(c.legacy){const old=F.sharedSeed().shares.find(x=>x.id===id);if(old)return {id,company:'上海凯撒',currency:'CNY',income:old.locked?450000:700000,cost:old.amount,estimate:old.estimate,costConfirmed:old.status==='已确认',settlement:old.locked?'已结算':'成本复核中',reference:old.evidence,pendingAdjustment:old.locked?20000:0,adjustmentNo:old.locked?'ADJ-CRU-20261121-020':''};}return {id,company:r.company,currency:r.currency,income:null,cost:null,estimate:null,costConfirmed:false,settlement:'待接收',pendingAdjustment:0};}
  function capture(schedule){
    const s=P.read(),sources=sourcesForGroup(schedule.id,s);
    for(const c of sources){const record=(s.closeouts||[]).find(r=>r.key===c.key);if(!record)continue;
      const items=schedule.cruiseLinked?schedule.items.filter(x=>x.cruiseSource):schedule.items;
      const amount=schedule.cruiseLinked?sum(items,'originalAmount'):Number(schedule.actual);
      record.groupResults[schedule.id]={...groupResult(c,record,schedule.id),cost:amount,localCost:Number(schedule.actual),rate:schedule.cruiseRate,reason:schedule.cruiseShare?.reason,estimate:Number(schedule.estimated),costConfirmed:items.every(x=>x[5]==='已确认'),settlement:schedule.settlement.status,reference:[...new Set(items.map(x=>x.attachment||x[6]))].join('；')};
    }P.write(s);
  }
  function checkGroup(schedule,amount){
    const s=P.read(),sources=sourcesForGroup(schedule.id,s);let allocated=0,checked=0;
    for(const c of sources){const r=(s.closeouts||[]).find(r=>r.key===c.key);if(!r)continue;
      const f=facts(c,r),a=r.shares.find(x=>x.id===schedule.id);allocated+=+a.amount;checked++;
      if(r.status!=='已核对'||f.unassigned!==0)throw Error('采购费用或各团承担尚未核齐，请回采购履约核对');
      const g=groupResult(c,r,schedule.id),company=schedule.providingCompany||g.company,currency=schedule.cruiseCurrency||schedule.items?.find(x=>x.cruiseShared)?.currency||g.currency;
      if(r.company!==company||r.currency!==currency)throw Error('采购核对与本团承担公司或币种不一致，请先核对费用归属');
    }
    if(checked&&round(+amount)!==round(allocated))throw Error('本团承担与采购核对不一致，请核对差额；已结算团另办二次结算');
  }
  const paymentCurrencies={CNY:'人民币',USD:'美元',EUR:'欧元',HKD:'港币'};
  const paymentGroupId=(c,p,i)=>'cruise-plan-'+c.id+'-'+(p.id??i);
  const paymentSource=(request)=>request.cruiseContract||request.cruisePayable||(request.groupIds||[request.groupId]).some(id=>id?.startsWith('cruise-plan-'));
  const paymentHandoffs=(s)=>s.cruisePaymentHandoffs||{groups:[],requests:[]};
  function mountPayments(groups,requests){
    const s=P.read(),saved=paymentHandoffs(s);
    const contracts=s.contracts.map(P.activeContract).filter(c=>c?.status==='已签订'&&!c.archivedAgency);
    for(const c of contracts)c.payments.forEach((p,i)=>{
      const id=paymentGroupId(c,p,i);
      if(groups.some(g=>g.id===id))return;
      const old=saved.groups.find(g=>g.id===id);
      const storedRequest=saved.requests.find(r=>(r.groupIds||[r.groupId]).includes(id));
      const request=storedRequest&&(root.CruiseContractPayments?.businessState(storedRequest,s)||storedRequest);
      const planned=Number(p.amount)||0;
      const group={id,cruiseContract:c.id,supplier:c.supplier,account:'船方收款账户（示例，待财务复核）',currency:'',entity:c.signingCompany,contract:c.id,billNo:'合同付款节点 '+(i+1),node:p.name,expectedDate:p.due,status:'待申请',approvalPath:'采购负责人 → 财务复核',items:[{scheduleNo:'',route:c.title,plan:c.scope,fee:p.name,amount:planned,applied:0,paid:0}]};
      const applied=request?sum((request.items||[]).filter(item=>item.groupId===id),'requestAmount'):0;
      groups.push(old&&request?{...old,status:request.status,currency:request.currency||old.currency,planAmount:planned,items:old.items.map(item=>({...item,
        paid:request.paymentStatus==='已付款'?applied:0,applied:applied||item.applied}))}:{...group,planAmount:planned});
    });
    const ordinarySchedules=new Set(groups.filter(g=>!g.cruiseContract).flatMap(g=>g.items.map(item=>item.scheduleNo)));
    for(const item of root.CruiseContractPayments?.payables(s)||[]){
      if(!item.confirmed||ordinarySchedules.has(item.schedule))continue;
      const id='cruise-payable-'+item.id.replace(/\|/g,'-');
      if(groups.some(group=>group.id===id))continue;
      const latest=saved.requests.find(request=>request.groupId===id);
      const current=latest&&root.CruiseContractPayments.businessState(latest,s);
      let status=current?.status||'待申请';
      if(status==='已付款'&&item.available>0)status='部分付款';
      if(item.available===0&&!current)continue;
      groups.push({id,cruisePayable:item.id,contract:item.contract,supplier:item.supplier,currency:item.currency,entity:item.company,
        account:current?.account||'',billNo:'已确认采购成本',node:'船司应付',status,expectedDate:current?.expectedDate||'',
        items:[{scheduleNo:item.schedule,route:item.label,plan:'本团采购承担',fee:'船司采购成本',amount:round(item.due-item.offset),applied:item.reserved+item.paid,paid:item.paid}]});
    }
    for(const old of saved.groups){
      if(groups.some(g=>g.id===old.id))continue;
      if(saved.requests.some(r=>(r.groupIds||[r.groupId]).includes(old.id)))groups.push({...clone(old),retiredPlan:true});
    }
    for(const r of saved.requests)if(!requests.some(x=>x.id===r.id))requests.push(clone(root.CruiseContractPayments?.businessState(r,s)||r));
  }
  function capturePayments(groups,requests){
    if(root.CruiseContractPayments)return;
    const s=P.read(),rows=groups.filter(g=>g.cruiseContract);
    const next={groups:clone(rows),requests:clone(requests.filter(paymentSource))};
    if(JSON.stringify(paymentHandoffs(s))===JSON.stringify(next))return;
    s.cruisePaymentHandoffs=next;P.write(s);
  }
  function paymentRows(contractId,s=P.read()){
    const source=s.contracts.find(c=>c.id===contractId),c=source&&P.activeContract(source);
    if(!c)return [];
    const saved=paymentHandoffs(s);
    return c.payments.map((p,i)=>{
      const id=paymentGroupId(c,p,i),stored=saved.requests.find(r=>(r.groupIds||[r.groupId]).includes(id));
      const req=stored&&(root.CruiseContractPayments?.businessState(stored,s)||stored);
      const items=req?.items.filter(x=>x.groupId===id)||[];
      const prepay=req&&root.CruiseContractPayments?.prepays(s).find(item=>item.applyNo===req.id);
      return {...p,requested:sum(items,'requestAmount'),currency:req?.currency||'',requestNo:req?.id||'',status:req?.status||'待申请',paymentStatus:req?.paymentStatus||'尚无实际付款记录',prepay};
    });
  }
  function report(s=P.read()){
    const contexts=all(s).filter(c=>c.legacy||(s.closeouts||[]).some(r=>r.key===c.key)),groups=new Map();
    contexts.forEach(c=>{const r=get(c.key,s),scope=[c.voyage,r.company,r.currency].join('|');if(!groups.has(scope))groups.set(scope,{voyage:c.voyage,date:c.date,back:c.back,company:r.company,currency:r.currency,sources:[],groups:[],gaps:[]});groups.get(scope).sources.push({c,r,f:facts(c,r)});});
    return [...groups.values()].map(v=>{
      const seen=new Set();for(const src of v.sources){if(src.r.status!=='已核对')v.gaps.push(src.c.id+'费用待核');if(src.f.unassigned!==0)v.gaps.push(src.c.id+'分配差额 '+src.f.unassigned);if(!src.r.shares.length)v.gaps.push(src.c.id+'尚未分配到团');if(src.r.pending)v.gaps.push('待核费用 '+src.r.pending);for(const a of src.r.shares){if(seen.has(a.id))continue;seen.add(a.id);v.groups.push({...groupResult(src.c,src.r,a.id),label:a.label});}}
      for(const g of v.groups){if(g.company!==v.company||g.currency!==v.currency)v.gaps.push(g.id+'公司或币种不一致');if(g.income==null)v.gaps.push(g.id+'收入未确认');if(!g.costConfirmed)v.gaps.push(g.id+'成本未确认');}
      const compatible=v.groups.every(g=>g.company===v.company&&g.currency===v.currency);
      const income=v.groups.length&&compatible&&v.groups.every(g=>g.income!=null)?sum(v.groups,'income'):null,cost=v.groups.length&&compatible&&v.groups.every(g=>g.cost!=null)?sum(v.groups,'cost'):null,sourceCost=sum(v.sources.map(x=>({amount:x.f.amount})),'amount');
      if(cost!=null&&cost!==sourceCost)v.gaps.push('各团成本与船方费用差额 '+round(cost-sourceCost));
      const estimate=v.sources.some(x=>x.c.estimate===null)?null:sum(v.sources.map(x=>({amount:x.c.estimate})),'amount');
      const ready=v.groups.length>0&&v.gaps.length===0;return {...v,income,cost,sourceCost,estimate,pending:sum(v.sources.map(x=>({amount:x.r.pending})),'amount'),pendingAdjustment:sum(v.groups,'pendingAdjustment'),profit:ready?round(income-cost):null,status:ready?'已核齐':'待核齐'};
    });
  }
  function contractReport(filter=()=>true,s=P.read()){
    const contracts=new Map(s.contracts.map(row=>[row.id,P.activeContract(row)]));
    const rows=new Map();
    function groupOf(contractId,company,currency){
      const id=[contractId,company,currency].join('|');
      if(!rows.has(id))rows.set(id,{contract:contractId,title:contracts.get(contractId)?.title||'',company,currency,
        voyages:new Set(),groups:new Map(),sources:0,checkedCost:0,allocated:0,confirmed:0,pending:0,unassigned:0,unchecked:0});
      return rows.get(id);
    }
    function teamOf(row,id,voyage,label){
      if(!row.groups.has(id))row.groups.set(id,{id,voyage,label,allocated:0,confirmed:0,shares:0,confirmedShares:0,settlement:'待分摊'});
      return row.groups.get(id);
    }
    for(const voyage of report(s))for(const {c,r,f} of voyage.sources){
      if(!filter(c.date))continue;
      const row=groupOf(c.contractId,r.company,r.currency);
      row.voyages.add(c.voyage);
      row.sources++;
      if(r.status==='已核对')row.checkedCost=round(row.checkedCost+f.amount);
      else row.unchecked++;
      row.allocated=round(row.allocated+f.allocated);
      row.pending=round(row.pending+r.pending);
      row.unassigned=round(row.unassigned+Math.abs(f.unassigned));
      for(const share of r.shares){
        const group=groupResult(c,r,share.id);
        const team=teamOf(row,share.id,c.voyage,share.label);
        const confirmed=r.status==='已核对'&&group.costConfirmed;
        team.shares++;
        team.allocated=round(team.allocated+share.amount);
        if(confirmed){
          team.confirmedShares++;
          team.confirmed=round(team.confirmed+share.amount);
        }
        if(team.settlement==='待分摊'||group.settlement!=='已结算')team.settlement=group.settlement;
      }
    }
    for(const schedule of P.linkedSchedules()){
      const contract=contracts.get(schedule.cruiseContract);
      if(contract?.status!=='已签订'||!filter(schedule.voyageDeparture||schedule.departure))continue;
      const existing=[...rows.values()].filter(row=>row.contract===schedule.cruiseContract&&row.company===schedule.cruiseCostCompany&&row.voyages.has(schedule.voyage));
      if(existing.some(row=>row.groups.has(schedule.id)))continue;
      const row=existing.length===1?existing[0]:groupOf(schedule.cruiseContract,schedule.cruiseCostCompany,'');
      row.voyages.add(schedule.voyage);
      teamOf(row,schedule.id,schedule.voyage,schedule.productName);
    }
    return [...rows.values()].map(row=>{
      const teams=[...row.groups.values()];
      row.confirmed=sum(teams,'confirmed');
      row.settled=teams.filter(team=>team.settlement==='已结算'&&team.shares===team.confirmedShares).length;
      row.status=row.sources&&!row.unchecked&&!row.pending&&!row.unassigned&&teams.length&&teams.every(team=>team.shares&&team.shares===team.confirmedShares)?'已核齐':'待核齐';
      return {...row,voyages:row.voyages.size,groups:teams};
    });
  }
  root.CruiseCloseout={contexts,all,context,defaults,get,facts,total,save,saveShares,candidates,attach,locked,sourcesForGroup,sourceForGroup,groupResult,capture,checkGroup,report,contractReport,round,mountPayments,capturePayments,paymentRows,paymentCurrencies,paymentSource};
})(typeof window==='undefined'?globalThis:window);
