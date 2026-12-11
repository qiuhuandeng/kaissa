/* 将合同付款业务单据接到原财务清单和抽屉。 */
(function(root){
  'use strict';
  const M=root.CruiseContractPayments, E=root.CaesarCruisePurchase.esc;
  const dash='—';
  const q=id=>document.getElementById(id);
  function cell(row,index,main,sub=''){
    row.children[index].innerHTML='<div class="table-cell-main"><strong>'+E(main)+'</strong>'+(sub?'<span>'+E(sub)+'</span>':'')+'</div>';
  }
  function newRow(size){
    const row=document.createElement('tr');
    for(let i=0;i<size;i++)row.insertCell();
    row.lastElementChild.className='sticky-action';
    return row;
  }
  function common(data){
    const {request,review,payment}=data;
    const amount=M.amountText(request.amount,request.currency);
    const ordinary=!!request.cruisePayable;
    return {cruiseContractApply:request.id,cruiseOrdinary:ordinary?'yes':'',applyNo:request.id,approvalNo:review?.approvalNo||request.approvalNo||'-',applyType:ordinary?'普通付款':'预付款',basisType:ordinary?'团期成本':'合同节点',basisNo:request.cruiseSchedule||request.cruiseContract,
      payableNo:'-',billNo:'-',payee:request.supplier,payeeType:'船司',businessType:'邮轮航次',company:request.entity,business:request.items[0]?.route||'邮轮采购',businessNo:request.cruiseSchedule||request.cruiseVoyage||request.cruiseContract,
      originalAmount:amount,currency:request.currency,rate:request.currency==='CNY'?'1.0000':'待财务核定',localAmount:request.currency==='CNY'?amount:dash,
      planDate:request.expectedDate||'',contractNo:request.cruiseBasis||request.cruiseContract,costSource:ordinary?'已确认团期船司成本':'签订采购合同付款节点',nc:'未生成',note:request.remark||(ordinary?'按团期应付余额申请':'按采购合同付款节点申请'),
      originalApprovalState:data.status,paymentStatus:payment?.state||(data.status==='已通过'?'待付款':'未生成付款单')};
  }
  function paintReview(row,data){
    const base=common(data),{request,review,payment}=data;
    const approved=['已通过','已付款'].includes(data.status);
    const prepay=payment?.prepayNo&&M.prepays().find(entry=>entry.id===payment.prepayNo);
    Object.assign(row.dataset,base,{
      paymentNo:approved?M.paymentNo(request):'-',status:data.status==='已付款'?'已通过':data.status,basisName:request.node,
      payableAmount:dash,paid:payment?.paidAt?base.originalAmount:dash,pendingPay:payment?.paidAt?M.amountText(0,request.currency):base.originalAmount,
      available:dash,currentApply:base.originalAmount,currentLimit:dash,node:request.node,applicant:'采购经办',applyDate:request.submittedAt?.slice(0,10)||request.expectedDate,
      approvalStatus:approved?'已通过':data.status,returnReason:review?.reason||'-',paymentAccount:request.account,
      remittance:payment?.receiptNo||'未登记',prepayBalance:prepay?M.amountText(prepay.balance,request.currency):dash,prepayOffset:M.amountText(0,request.currency),
      prepayAction:request.cruisePayable?'按本团已确认未付金额付款':'先按合同支付，团期应付确认后再抵用',prepayResult:request.cruisePayable?'冲抵后余额付款':payment?.prepayNo||'登记实付后生成合同预付',afterOffset:base.originalAmount,attachment:base.contractNo+' · '+request.node
    });
    cell(row,0,request.id,base.applyType+' / '+base.basisType);cell(row,1,base.payee,base.company);cell(row,2,base.basisNo,request.node);
    cell(row,3,request.cruisePayable?base.business:'合同预付',request.cruiseSchedule||request.cruiseVoyage||'未关联团期');cell(row,4,request.cruisePayable?'计调经办':'采购经办',row.dataset.applyDate);cell(row,5,dash,request.cruisePayable?'本团应付':'按采购合同');
    cell(row,6,base.originalAmount,base.currency);cell(row,7,payment?.paidAt?base.originalAmount:'待实际付款',request.cruisePayable?'普通付款':payment?.prepayNo||'登记实付后记预付');
  }
  function paintExecution(row,data){
    const base=common(data),{request,payment}=data;
    Object.assign(row.dataset,base,{
      paymentNo:M.paymentNo(request),status:payment?.state==='关闭'?'已关闭':payment?.state||'待付款',feeItem:request.node,
      prepayNo:request.cruisePayable?'-':payment?.prepayNo||'待生成',method:request.paymentMethod,payAccount:payment?.account||'原型付款账户（待登记）',payBalance:dash,
      receiveAccount:request.account,accountStatus:'按已复核申请',check:payment?.state==='付款失败'?'付款失败':'原型核对',
      risk:payment?.paidAt?'已登记原型实付':'请从原付款单登记演示结果',paymentNode:request.node,executeDate:payment?.paidAt||'',
      prepayAction:request.cruisePayable?'本次为已确认团期应付付款':'登记实付后生成合同预付',prepayResult:request.cruisePayable?'不增加合同预付':payment?.prepayNo||'待付款',remittance:payment?.receiptAt?'已登记':payment?.paidAt?'待回单':'未登记',
      bankFlow:payment?.bankFlow||'-',voucher:'未生成',exception:payment?.state==='付款失败'?payment.reason||'待说明':'-'
    });
    cell(row,0,row.dataset.paymentNo,request.id);cell(row,1,base.payee,base.company);cell(row,2,base.basisNo,request.node);
    cell(row,3,request.cruisePayable?base.business:'合同预付',request.cruiseSchedule||request.cruiseVoyage||'未关联团期');cell(row,4,base.originalAmount);cell(row,5,base.currency,base.localAmount);
    cell(row,6,row.dataset.payAccount);cell(row,7,request.account);
  }
  function mount(mode){
    const review=mode==='review',list=q(review?'applyRows':'paymentRows');
    const data=M.rows().filter(row=>review?!['草稿','已撤销','已撤回'].includes(row.status):['已通过','已付款'].includes(row.status)||row.payment);
    data.reverse().forEach(item=>{
      const row=newRow(review?10:11);
      (review?paintReview:paintExecution)(row,item);
      list.prepend(row);
    });
    const upper=q('dateEnd');
    if(upper&&upper.value&&data.length){
      const dates=data.flatMap(item=>[item.request.submittedAt?.slice(0,10),item.request.expectedDate]).filter(Boolean).sort();
      if(dates.at(-1)>upper.value)upper.value=dates.at(-1);
    }
  }
  function refresh(row,mode){
    const data=M.rows().find(item=>item.request.id===row.dataset.applyNo);
    if(data)(mode==='review'?paintReview:paintExecution)(row,data);
  }
  const manages=row=>!!row?.dataset.cruiseContractApply;
  function review(row,result){
    const stage=/提交审批/.test(result)?'提交审批':/退回/.test(result)?'退回':'关闭';
    const details=[q('workRemark').value.trim()];
    if(stage==='退回')details.push(q('reviewReturnReason').value);
    if(stage==='关闭')details.push(q('reviewCloseReason').value);
    M.review(row.dataset.applyNo,stage,details.filter(Boolean).join(' · '));
    refresh(row,'review');
  }
  function execute(row,result){
    const stage=/实付/.test(result)?'登记实付':/回单/.test(result)?'登记回单':/重办/.test(result)?'重办':/失败/.test(result)?'付款失败':'关闭';
    M.execute(row.dataset.applyNo,stage,q('workPayAccount').value.trim(),q('workBankFlow').value.trim(),q('workRemark').value.trim());
    refresh(row,'execute');
    return stage;
  }
  const executionOptions=action=>action==='remittance'?['登记回单']:action==='failed'?['重办原付款','关闭付款单']:['登记演示实付','登记付款失败','关闭付款单'];
  root.CruiseContractPaymentUI={mount,manages,review,execute,executionOptions,refresh};
})(window);
