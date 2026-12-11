/* 合同付款、预付和团期冲抵沿用采购会话。正式银行扣款及记账由财务办理。 */
(function(root){
  'use strict';
  const P=root.CaesarCruisePurchase;
  const approvalTasks='caesarApprovalTasks', approvalResults='caesarApprovalResults';
  const round=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
  const clock=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'});
  const currencyCodes=['CNY','USD','EUR','HKD'];
  const amountText=(amount,currency)=>`${currency==='CNY'?'¥':currency+' '}${P.money(amount)}`;
  const identifier=request=>String(request.id).replace(/^PAY-REQ-CRU-/,'');
  const applyNo=groupId=>'PAY-REQ-CRU-'+String(groupId).replace(/^cruise-plan-/,'');
  const approvalNo=(request,revision)=>'APR-CRU-FK-'+identifier(request)+'-'+revision;
  const paymentNo=request=>'PAY-CRU-'+identifier(request);
  const prepayNo=request=>'PP-CRU-'+identifier(request);
  const readStore=key=>{try{return JSON.parse(root.localStorage.getItem(key)||'{}');}catch{return {};}};
  const finance=s=>(s.contractFinance||={reviews:{},payments:{},prepays:{}});
  function records(s=P.read()) {return s.cruisePaymentHandoffs?.requests||[];}
  function saveApprovalTask(request,number,stage,reason=''){
    const stored=readStore(approvalTasks), amount=amountText(request.amount,request.currency);
    (stored.tasks||={})[number]={approvalType:'付款申请',applyNo:request.id,source:'财务',scope:'todo mine overview',status:stage,businessNo:request.id,
      productText:request.node,amount,applicant:'采购经办',node:stage==='待审批'?'财务审批':'财务复核',appliedAt:request.submittedAt?.slice(0,10)||clock().slice(0,10),
      detail:[['采购合同',request.cruiseContract||request.cruiseBasis],...(request.cruiseVoyage?[['航次',request.cruiseVoyage]]:[]),['团期',request.cruiseSchedule||'无团号'],['付款节点',request.node],['付款主体',request.entity],['船司',request.supplier],['付款金额',amount],['款项用途',request.cruisePayable?'团期应付付款':'合同预付']],
      flow:[request.cruisePayable?'计调提交团期付款申请':'采购提交无团号付款申请',stage==='待审批'?'财务完成付款复核，等待审批':'等待原付款复核'],opinion:reason||'请核对付款依据及账户'};
    root.localStorage.setItem(approvalTasks,JSON.stringify(stored));
  }
  function status(request,s=P.read()) {
    const state=finance(s),review=state.reviews[request.id];
    const reviewNumber=review?.approvalNo||(!review&&request.approvalNo);
    const result=reviewNumber?readStore(approvalResults)[reviewNumber]:null;
    const approval=result?.status;
    if(['草稿','已撤销','已撤回'].includes(request.status))return request.status;
    if(state.payments[request.id]?.state==='关闭')return '已关闭';
    if(state.payments[request.id]?.paidAt)return '已付款';
    if(approval==='approved')return '已通过';
    if(approval==='rejected'||review?.status==='退回')return '已退回';
    if(review?.status==='关闭')return '已关闭';
    return review?.approvalNo?'审批中':'待复核';
  }
  function rows(s=P.read()) {
    const state=finance(s);
    return records(s).map(request=>({request,review:state.reviews[request.id],payment:state.payments[request.id],status:status(request,s)}));
  }
  function businessState(request,s=P.read()) {
    const state=status(request,s),review=finance(s).reviews[request.id],payment=finance(s).payments[request.id];
    return {...request,status:state==='已退回'?'已驳回':state,approvalStatus:state==='已退回'?'已驳回':state,
      approvalNo:review?.approvalNo||(!review&&request.approvalNo)||'',paymentStatus:payment?.paidAt?'已付款':payment?.state||(state==='已通过'?'待付款':'未进入'),
      approvalNode:({待复核:'财务复核',审批中:'财务审批',已通过:'财务付款',已付款:'已完成',已退回:'退回补充'})[state]||request.approvalNode};
  }
  function saveApplication(group,request){
    const s=P.read();
    const origin=request.cruiseContract||request.cruiseBasis;
    const c=P.activeContract(s.contracts.find(c=>c.id===origin));
    if(!c||c.status!=='已签订'||c.signingCompany!==request.entity)throw Error('采购合同须已签订，且付款主体与合同一致');
    if(!currencyCodes.includes(request.currency)||!Number.isFinite(request.amount)||request.amount<=0||round(request.amount)!==request.amount)throw Error('请核对付款币种和金额，金额最多两位小数');
    let voyage='';
    if(request.cruisePayable){
      const target=payables(s).find(target=>target.id===request.cruisePayable);
      const pending=sum(prepays(s).filter(p=>p.pending?.id===request.cruisePayable).map(p=>p.pending.amount));
      if(!target?.confirmed||target.contract!==origin||target.currency!==request.currency||target.supplier!==request.supplier||request.amount>round(target.available-pending))throw Error('当前团期已确认未付金额不足，或同一应付有待确认冲抵');
      voyage=target.voyage;
    } else if(!c.payments.some((p,i)=>group.id===`cruise-plan-${c.id}-${p.id??i}`))throw Error('合同付款节点已变更，请重新核对');
    else if(request.cruiseVoyageSource){
      const source=root.CruiseCloseout?.all(s).find(context=>context.key===request.cruiseVoyageSource&&context.contractId===origin);
      if(!source)throw Error('采购合同与来源航次不符，请从原航次重新打开付款申请');
      voyage=source.voyage;
    }
    const current=records(s).find(item=>item.groupId===group.id&&(!item.cruisePayable||status(item,s)!=='已付款'));
    const currentStatus=current&&status(current,s);
    if(current&&!['草稿','已退回','已撤回','已撤销','已关闭'].includes(currentStatus))throw Error('该合同节点已有有效付款申请，请从原申请继续办理');
    const state=finance(s);
    if(state.payments[request.id]?.paidAt)throw Error('该合同节点已登记付款，请另行维护有效付款节点');
    const previous=state.reviews[request.id];
    if(previous||currentStatus==='已关闭')state.reviews[request.id]={revision:previous?.revision||0};
    if(state.payments[request.id]?.state==='关闭')delete state.payments[request.id];
    const handoffs=s.cruisePaymentHandoffs||={groups:[],requests:[]};
    const clean={...request,cruiseVoyage:voyage,approvalNo:request.status==='草稿'?'':approvalNo(request,(previous?.revision||0)+1),approvalNode:request.status==='草稿'?'未提交':'财务复核',submittedAt:clock(),items:P.clone(request.items)};
    handoffs.groups=[P.clone(group),...handoffs.groups.filter(item=>item.id!==group.id)];
    handoffs.requests=[clean,...handoffs.requests.filter(item=>item.groupId!==group.id||item.cruisePayable&&status(item,s)==='已付款')];
    P.write(s);
    if(clean.approvalNo)saveApprovalTask(clean,clean.approvalNo,'待财务复核');
    return clean;
  }
  function requireRequest(id,s){
    const request=records(s).find(item=>item.id===id);
    if(!request)throw Error('当前会话没有该付款申请');
    return request;
  }
  function review(id,result,reason='') {
    const s=P.read(),request=requireRequest(id,s),state=finance(s);
    if(status(request,s)!=='待复核')throw Error('该付款申请已处理，请刷新后查看');
    if(!['提交审批','退回','关闭'].includes(result))throw Error('请选择有效复核结果');
    const prior=state.reviews[id], revision=(prior?.revision||0)+1;
    const node={status:result,revision,reason,at:clock()};
    if(result==='提交审批'){
      node.approvalNo=approvalNo(request,revision);
    }
    state.reviews[id]=node;
    P.write(s);
    if(node.approvalNo)saveApprovalTask(request,node.approvalNo,'待审批',reason);
    else if(request.approvalNo)saveApprovalTask(request,request.approvalNo,result==='退回'?'已退回':'已关闭',reason);
    return node;
  }
  function execute(id,result,account,reference,reason='') {
    const s=P.read(),request=requireRequest(id,s),ledger=finance(s);
    const old=ledger.payments[id]||{};
    if(!['登记实付','登记回单','重办','付款失败','关闭'].includes(result))throw Error('请选择有效付款结果');
    if(!['已通过','已付款'].includes(status(request,s)))throw Error('需先通过付款审批');
    if(old.paidAt&&result!=='登记回单')throw Error('该节点已登记付款，请勿重复登记');
    if(result==='登记回单'&&(!old.paidAt||old.receiptAt))throw Error('当前付款未等待回单');
    if(result==='重办'&&old.state!=='付款失败')throw Error('当前付款未失败，请重新核对状态');
    if((result==='付款失败'||result==='关闭')&&old.state==='关闭')throw Error('付款已关闭');
    if(result==='登记实付'){
      if(old.state==='付款失败')throw Error('请先在原单处理失败并重办');
      if(!account.trim()||!reference.trim()||/待确认|未知/.test(reference))throw Error('请填实际付款账户及成功交易号（演示）');
      if(Object.values(ledger.payments).some(p=>p.paidAt&&p.bankFlow===reference&&p.account===account&&p.entity===request.entity))throw Error('同一主体、付款账户和交易号已登记');
      const number=request.cruisePayable?'':prepayNo(request);
      ledger.payments[id]={no:paymentNo(request),entity:request.entity,state:'待回单',paidAt:clock(),account,bankFlow:reference,reason,prepayNo:number};
      if(number)ledger.prepays[number]={id:number,applyNo:id,paymentNo:paymentNo(request),contract:request.cruiseContract,voyage:request.cruiseVoyage||'',entity:request.entity,supplier:request.supplier,currency:request.currency,
        amount:request.amount,balance:request.amount,offset:0,uses:[],pending:null,history:[],paidAt:ledger.payments[id].paidAt,bankFlow:reference};
    } else if(result==='登记回单'){
      if(!reference.trim())throw Error('请填回单编号');
      ledger.payments[id]={...old,state:'已付款',receiptAt:clock(),receiptNo:reference};
    } else ledger.payments[id]={...old,no:paymentNo(request),state:result==='重办'?'待付款':result,reason,bankFlow:reference};
    P.write(s);
    return ledger.payments[id];
  }
  const prepays=(s=P.read())=>Object.values(finance(s).prepays);
  const sum=items=>round(items.reduce((total,item)=>total+Number(item||0),0));
  function payables(s=P.read()) {
    const model=root.CruiseCloseout;
    if(!model)return [];
    return model.all(s).flatMap(c=>{
      const shareRecord=model.get(c.key,s);
      return shareRecord.shares.map(share=>{
        const group=model.groupResult(c,shareRecord,share.id);
        const id=c.key+'|'+share.id;
        const confirmed=shareRecord.status==='已核对'&&group.costConfirmed;
        const offset=sum(prepays(s).flatMap(p=>p.uses.filter(use=>use.id===id).map(use=>use.offset)));
        const related=records(s).filter(item=>item.cruisePayable===id);
        const paid=sum(related.filter(item=>status(item,s)==='已付款').map(item=>item.amount));
        const reserved=sum(related.filter(item=>['待复核','审批中','已通过'].includes(status(item,s))).map(item=>item.amount));
        return {id,voyage:c.voyage,schedule:share.id,name:c.date+' / '+share.id+' · '+share.label,due:confirmed?Number(share.amount):0,
          label:share.label,contract:c.contractId,company:shareRecord.company,currency:shareRecord.currency,supplier:c.supplier,offset,paid,reserved,
          available:confirmed?round(Math.max(0,Number(share.amount)-offset-paid-reserved)):0,confirmed,payable:share.id+' · 船司采购应付'};
      });
    });
  }
  function targets(record,s=P.read()){
    return payables(s).filter(item=>item.contract===record.contract&&item.currency===record.currency&&item.supplier===record.supplier&&item.company===record.entity&&(!record.voyage||item.voyage===record.voyage));
  }
  function suggestAllocation(id,draft,version){
    const s=P.read(),record=finance(s).prepays[id];
    if(!record||record.pending||(record.version||0)!==version)throw Error('预付状态已变化，请重新打开核对');
    const cents=n=>Math.round(Number(n)*100);
    const scoped=targets(record,s),known=new Set(scoped.map(target=>target.id));
    const uses=new Map();
    for(const use of draft){
      const allocated=Number(use.allocated),offset=record.uses.find(saved=>saved.id===use.id)?.offset||0;
      if(uses.has(use.id)||!known.has(use.id)||!Number.isFinite(allocated)||allocated<offset)throw Error('请先核对已填写的用途分摊');
      uses.set(use.id,{...use,allocated,offset});
    }
    if(record.uses.some(use=>use.offset&&!uses.has(use.id)))throw Error('请保留已冲抵的团期');
    const earmarked=new Map();
    for(const p of prepays(s).filter(p=>p.id!==id))for(const use of p.uses){
      earmarked.set(use.id,(earmarked.get(use.id)||0)+cents(use.allocated-use.offset));
    }
    const eligible=scoped.filter(target=>target.confirmed).map(target=>{
      const use=uses.get(target.id);
      const capacity=cents(target.available)-(earmarked.get(target.id)||0)-(use?cents(use.allocated-use.offset):0);
      return {target,capacity};
    }).filter(row=>row.capacity>0);
    const balance=cents(record.balance)-[...uses.values()].reduce((total,use)=>total+cents(use.allocated-use.offset),0);
    const capacity=eligible.reduce((total,row)=>total+row.capacity,0);
    const amount=Math.min(balance,capacity);
    if(amount<=0)throw Error('当前没有可分摊的预付余额或已确认的团期应付');
    const plan=eligible.map(row=>{
      const exact=amount*row.capacity/capacity;
      const allocated=Math.floor(exact);
      return {...row,allocated,remainder:exact-allocated};
    }).sort((a,b)=>b.remainder-a.remainder||a.target.id.localeCompare(b.target.id));
    const undistributed=amount-plan.reduce((total,row)=>total+row.allocated,0);
    for(let i=0;i<undistributed;i++)plan[i].allocated++;
    for(const {target,allocated} of plan){
      if(!allocated)continue;
      const use=uses.get(target.id)||{id:target.id,item:'船票成本',allocated:0,offset:0};
      uses.set(target.id,{...use,allocated:(cents(use.allocated)+allocated)/100});
    }
    return [...uses.values()].filter(use=>use.allocated>0);
  }
  function ordinaryApplyNo(groupId){
    const submitted=records().filter(item=>item.groupId===groupId&&item.cruisePayable);
    return 'PAY-REQ-CRU-'+groupId.replace(/^cruise-payable-/,'')+'-'+(submitted.length+1);
  }
  function updatePrepay(id,operation,inputs,version) {
    const s=P.read(),record=finance(s).prepays[id];
    if(!record)throw Error('预付记录不存在，请重新打开');
    if(!['allocate','offset','confirm'].includes(operation))throw Error('请选择合同预付办理方式');
    if(version!==undefined&&version!==(record.version||0))throw Error('预付状态已变化，请重新打开核对');
    const scoped=targets(record,s);
    const targetId=inputs.id||record.pending?.id, target=scoped.find(t=>t.id===targetId), use=record.uses.find(u=>u.id===targetId);
    let entry;
    if(operation==='allocate'){
      if(record.pending)throw Error('先处理待确认冲抵');
      const seen=new Set();
      const uses=inputs.map(item=>{
        const target=scoped.find(t=>t.id===item.id), old=record.uses.find(use=>use.id===item.id);
        const allocated=Number(item.allocated), offset=old?.offset||0;
        if(!target||seen.has(item.id)||!Number.isFinite(allocated)||allocated<=0||allocated<offset)throw Error('请分配到本合同不同团期，并保留已冲抵金额');
        seen.add(item.id);
        return {id:item.id,voyage:target.voyage,schedule:target.schedule,item:item.item||'船票成本',name:target.name,allocated:round(allocated),offset};
      });
      if(record.uses.some(use=>use.offset&&!seen.has(use.id)))throw Error('请保留已冲抵的团期');
      if(sum(uses.map(use=>use.allocated-use.offset))>record.balance)throw Error('分摊合计超过可用合同预付');
      record.uses=uses;
      entry={action:'用途分摊',text:uses.map(use=>use.schedule+' '+amountText(use.allocated,record.currency)).join('、'),amount:0};
    } else if(operation==='offset'){
      if(record.pending)throw Error('已有待确认冲抵');
      const amount=round(inputs.amount);
      if(!target?.confirmed||!use||!Number.isFinite(amount)||amount<=0||amount>Math.min(round(use.allocated-use.offset),target.available,record.balance))throw Error('冲抵金额超过已确认的本团应付或可用预付');
      record.pending={id:target.id,amount,payable:target.payable};
      entry={action:'提交冲抵',text:target.payable,amount:0};
    } else {
      if(!record.pending)throw Error('当前没有待确认冲抵');
      const {amount,payable}=record.pending;
      if(inputs.confirm){
        if(!target?.confirmed||!use||amount>Math.min(round(use.allocated-use.offset),target.available,record.balance))throw Error('合同余额或本团应付已变化，请退回重核');
        use.offset=round(use.offset+amount);
        record.offset=round(record.offset+amount);
        record.balance=round(record.amount-record.offset);
      }
      record.pending=null;
      entry={action:inputs.confirm?'已冲抵':'退回冲抵',text:payable,amount:inputs.confirm?-amount:0};
    }
    record.history.push({...entry,at:clock(),balance:record.balance,sequence:record.history.length+1});
    record.version=(record.version||0)+1;
    P.write(s);
    return record;
  }
  function groupPayments(schedule){
    return prepays().flatMap(p=>p.uses.filter(use=>use.schedule===schedule).map(use=>({id:p.id,contract:p.contract,supplier:p.supplier,
      currency:p.currency,allocated:use.allocated,offset:use.offset,awaiting:p.pending?.id===use.id?p.pending.amount:0})));
  }
  root.CruiseContractPayments={amountText,applyNo,paymentNo,ordinaryApplyNo,saveApplication,businessState,rows,review,execute,prepays,targets,payables,suggestAllocation,updatePrepay,groupPayments};
})(window);
