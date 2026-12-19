/* 售后与退款执行共用原单。只有审批通过的退款可以进入执行列表。 */
(function(root){
 const M=root.CaesarCenters,cn=n=>Number(n||0).toLocaleString('zh-CN'),money=n=>'¥'+cn(n);
 function mount(body,finance){
  const s=M.load(undefined,true),index=new Map();
  for(const o of s.orders){
   const r=o.refundCase;
   if(r?.status!=='已通过'||!r.approval)continue;
   const p=r.portion,scope=p?'部分退订 · '+p.removed+' 人':'整单取消';
   const customer=s.users.find(u=>u.id===o.uid)?.name||o.uid,amount=money(r.approved),loss=money(r.loss),paid=money(o.paid),points=cn(p?p.points:o.pointsUsed)+' 分';
   const row=document.createElement('tr');
   const info={customer,product:o.name,schedule:o.schedule};
   const ref=r.number.replaceAll('-','');
   const detail=[['订单金额',money(o.amount)],['已用优惠券',money(o.couponDiscount)+' · 不计入扣损'],['积分抵现',cn(o.pointsUsed)+' 分抵 '+money(o.pointsDiscount)],['实收现金',paid],['现金扣损',loss],['原路退现金',amount],['积分处理',o.pointsUsed?(o.status==='已退款'||o.partialRefund?'已原路退回 ':'退款完成后退回 ')+points:'未抵扣积分']];
   const note=p?'已批退订现金 '+money(p.cash)+' · 券冲销 '+money(p.coupons.reduce((v,c)=>v+c.amount,0))+'，原券不重复恢复':'';
   if(p)detail.push(['退订范围',scope+'，保留 '+(r.passengers-p.removed)+' 人'],['核定明细',note],['积分口径','按审批退 '+points+'，扣损不扣积分']);
   index.set(o.id,{detail,points,note,cash:paid+' · 券 '+money(o.couponDiscount)+' · 积分抵 '+money(o.pointsDiscount),number:r.number,execution:o.refundExecution});
   const cell=(main,sub,style='')=>{
    const td=row.insertCell(),b=document.createElement('strong');b.textContent=main;b.className=style;
    if(sub===undefined){td.textContent=main;return;}
    const span=document.createElement('span');span.textContent=sub;span.className='text-muted';
    const wrap=document.createElement('div');wrap.className='table-cell-main';wrap.append(b,span);td.append(wrap);
   };
   if(finance){
    Object.assign(row.dataset,info,{memberRefund:'true',refundNo:r.number,approval:r.approval,order:o.id,source:p?'部分退订':'退团退款',company:'总部财务',method:'原路退回',check:'已校验',status:'待退款',approvedDate:M.TODAY,executeDate:'',approvedAmount:amount,received:paid,refunded:'¥0',amount,loss,destination:'微信支付原路退回',receiver:customer,bank:'微信支付',accountNo:'WX-ORIGINAL-'+ref,accountStatus:'原支付单可退',predeposit:'-',receivable:'SK'+ref,receivableAmount:paid,writeoff:paid,remainder:'¥0',receiptNo:'WX'+ref,matchNo:'RK'+ref,originalMethod:'微信支付',originalAccount:'微信支付商户号 100***026',payAccount:'线上支付清算户',remittanceNo:'-',bankFlow:'-',voucher:'未生成',nc:'未生成',riskNote:'实收扣损后退回，按审批退回 '+points,businessBasis:'名额已释放 / 扣损 '+loss+' / 已用券按原规则处理'});
    cell(r.number,'审批 '+r.approval);cell(o.id,o.name+' / '+o.schedule);cell(customer);cell(row.dataset.source,'审批通过 '+M.TODAY);cell(paid,'已收 '+paid+' / 已退 ¥0');cell(amount,'扣损 '+loss,'amount-strong');cell('原路退回','微信支付原路退回');cell('已校验','抵扣 '+points);
    const td=row.insertCell();td.className='sticky-action';td.innerHTML='<div class="table-action"><button class="table-action-primary" type="button" data-primary-action>退款</button><button type="button" data-open-detail>详情</button></div>';
   }else{
    Object.assign(row.dataset,info,{productType:'参团游',type:'退款',status:r.status,node:'财务处理',date:M.TODAY,serviceNo:r.service,orderNo:o.id,passengers:r.passengers+'人',reason:scope,amount:'退款 '+amount,deduction:'扣损 '+loss,resource:'已释放',contract:p?'原合同部分变更':'合同已解除',finance:r.number,owner:'周宁'});
    cell(r.service,'订单 '+o.id);cell(customer,p?scope:r.passengers+'人');cell(o.name,o.schedule);cell('退款 '+amount,'扣损 '+loss);cell(r.status);
    row.insertCell().innerHTML='<div class="table-action"><button class="table-action-primary" type="button" data-open-after-detail>详情</button></div>';
   }
   body.prepend(row);
  }
  return index;
 }
 root.MemberRefunds={mount};
})(globalThis);
