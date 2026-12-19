/* 电脑和移动销售共用。试算仅修改副本，生成订单时再校验联系人和券状态。 */
(function(root){
 const M=root.CaesarCenters,E=root.CustomerPolicy,esc=E.esc;
 const money=v=>'¥'+Number(v).toLocaleString('zh-CN',{maximumFractionDigits:2});
 const exclusive=(s,w)=>s.activities.find(a=>a.id===w.activity)?.delivery?.scene==='专场';
 function options(s,phone,special){
  const u=s.users.find(u=>u.phone===phone);
  if(!u||u.status!=='正常')return [];
  return s.wallet.filter(w=>w.uid===u.id&&w.status==='已领取'&&(!special||exclusive(s,w))&&(!w.validFrom||M.minute(w.validFrom)<=M.businessNow())&&M.minute(M.couponValidUntil(s,w),true)>=M.businessNow());
 }
 function calculate(s,input,id){
  const {phone,contact,group,channel,org,company,retail,rooms,cut,stock,productName}=input;
  const orderKind=input.orderKind||'旅游';
  if(!['旅游','零售'].includes(orderKind)||input.items?.some(row=>row.orderKind&&row.orderKind!==orderKind)||orderKind==='零售'&&(input.rooms||input.cut||input.schedule||input.date))throw Error('旅游与零售请分别下单');
  if(id&&s.orders.some(o=>o.id===id))throw Error('订单已处理，不能重复核销');
  const rules=E.prices(stock),policy=s.productPolicies?.[productName]||s.productPolicies?.[input.policyKey];
  if(policy)rules.retail=policy.retail;
  const product=orderKind==='旅游'&&s.products.find(p=>p.name===productName),sch=s.schedules.find(t=>t.id===input.schedule&&t.product===product?.id)||s.schedules.find(t=>t.product===product?.id&&t.depart===input.date);
  const q=E.quote({group,channel,org,company,name:contact,phone,base:retail,rooms,cut,productName,schedule:sch?.id||input.schedule,sourceSchedule:input.schedule,date:input.date},rules);
  if(q.error)throw Error(q.error);
  if(group!=='个人会员'&&!E.all().some(x=>x.name===org&&x.company===company&&E.active(x)&&x.group===group))throw Error('请选择合作中的企业客户');
  if(!Number.isFinite(q.sale)||q.sale<=0)throw Error('请选择有价团期');
  const personal=group==='个人会员'||group==='集团客户';
  const uid=personal&&phone?M.profile(s,{phone,name:contact,source:input.source||'销售开单'}).id:'';
  const o={id:id||'PREVIEW',uid,orderKind,salesOrder:true,amount:q.sale,payable:q.sale,paid:0,name:productName,product:product?.id||input.product,schedule:sch?.id||input.schedule,
   depart:input.date,created:M.NOW,returned:'',status:'待支付',refund:0,pointStatus:'待履约',channel:channel==='门店零售'?'直营':channel,
   salesChannel:channel,company:input.salesCompany,store:input.store,enterpriseName:org,enterpriseCompany:company,employeeName:q.special?contact:'',customerGroup:group,settlement:q.cost,priceBasis:q.basis,retail,rate:q.rate,unit:q.unit,stock,charterRange:q.range,charterRequest:q.request,rooms,cut,external:input.external,
   special:q.special,policyKey:input.policyKey,hasNew:input.hasNew,advisor:input.advisor,childPrices:Array(+input.children||0).fill(0),adultPrices:Array(+input.adults||1).fill(0)};
  const totalCount=o.childPrices.length+o.adultPrices.length;
  o.childPrices.fill(q.sale/totalCount);o.adultPrices.fill(q.sale/totalCount);
  const available=options(s,phone,q.special),lines=[];
  s.orders.unshift(o);
  for(const key of input.coupons||[]){
   const w=available.find(w=>w.id===key);
   if(!personal||!w)throw Error('请核对联系人，仅可用本人已领取的券');
   const a=s.activities.find(x=>x.id===w.activity);
   if(exclusive(s,w)&&a.delivery.entry==='企业名单'&&(a.delivery.org!==org||a.delivery.orgCompany&&a.delivery.orgCompany!==company))throw Error('专场券与本单企业不符');
   if(exclusive(s,w)&&a.delivery.entry==='企业名单'&&!E.employee(E.findOrg(org,company),phone,contact))throw Error('员工资格已失效');
   const result=M.consumeCoupon(s,w.id,o.id,totalCount);
   lines.push({source:'优惠券',name:w.name,code:w.id,amount:result.amount,allocations:result.allocations,share:result.allocations.map(x=>x.label+'（'+x.subject+' '+x.percent+'%） '+money(x.amount)).join(' / '),status:'待财务确认'});
   if(exclusive(s,w))o.special=true;
  }
  if(input.points){
   if(!personal||policy?.points===false||o.special)throw Error('本单不允许使用积分');
   M.deductPoints(s,uid,o.id,+input.points);
   lines.push({source:'会员积分',name:'积分抵现',code:input.points+' 分',share:'个人积分',amount:o.pointsDiscount,status:'已抵扣'});
  }
  if(personal&&uid){
   const u=s.users.find(x=>x.id===uid);u.count=s.orders.filter(x=>x.uid===uid).length;u.store||=o.store;u.company||=o.company;
  }
  o.discountLines=lines;o.status='待支付';
  return {o,lines,input};
 }
 function prepare(input,id){return calculate(M.load(),input,id)}
 function save(result,id,status='已确认'){
  if(!result)return;
  const s=M.load();
  if(s.orders.some(x=>x.id===id))return;
  const fresh=calculate(s,result.input,id);
  const {o}=fresh;
  if(o.payable!==result.o.payable||o.settlement!==result.o.settlement||o.charterRequest!==result.o.charterRequest)throw Error('报价或优惠发生变化，请重新核对');
  // 新联系人在正式创建时才取得档案编号。待确认订单与档案必须引用同一次创建的结果。
  result.o=o;
  if(status==='已确认'){M.save(s);return;}
  const held=M.load(),user=held.users.find(u=>u.id===o.uid);
  if(o.uid&&!user){
    const created=s.users.find(u=>u.id===o.uid);
    if(!created)throw Error('找不到下单联系人档案');
    held.users.unshift(created);
  }
  if(user){user.count++;user.store||=o.store;user.company||=o.company;user.frozen+=o.pointsUsed||0;}
  const pending={...fresh.o,status,hold:{coupons:result.input.coupons||[],points:o.pointsUsed||0}};
  for(const w of held.wallet.filter(x=>pending.hold.coupons.includes(x.id))){w.status='已锁定';w.order=id;}
  held.orders.unshift(pending);M.save(held);
 }
 function settle(id,confirm){
  const s=M.load(),o=s.orders.find(x=>x.id===id);if(!o?.hold)return;
  const u=s.users.find(x=>x.id===o.uid),{points,coupons}=o.hold;
   if(confirm&&o.customerGroup==='集团客户'&&!E.employee(E.findOrg(o.enterpriseName,o.enterpriseCompany),u?.phone,o.employeeName))throw Error('员工资格已失效，请重新核价');
  if(u)u.frozen-=points;
  for(const key of coupons){
    const w=s.wallet.find(x=>x.id===key&&x.order===id&&x.status==='已锁定');if(!w)throw Error('锁定的券发生变化');
    w.order='';w.status='已领取';
  }
  delete o.hold;
  o.pointsUsed=o.pointsDiscount=o.couponDiscount=0;o.payable=o.amount;
  if(confirm){
   o.status='待支付';
   for(const key of coupons)M.consumeCoupon(s,key,id,o.childPrices.length+o.adultPrices.length);
   if(points)M.deductPoints(s,o.uid,id,points);
  }else{o.status='已取消';o.discountLines=[];}
  M.save(s);
 }
 function unavailable(s,w,input){
  if(w.status==='已发放')return '待客户本人确认领取';
  if(w.status==='已锁定')return '其他订单已锁定';
  if(w.validFrom&&M.minute(w.validFrom)>M.businessNow())return '尚未到用券时间';
  if(M.minute(M.couponValidUntil(s,w),true)<M.businessNow())return '已过有效期';
  if(input.group==='集团客户'&&!exclusive(s,w))return '员工专享价不叠加会员券';
  if(input.retail&&input.channel){
   try{
    // 仅复制试算会改变的记录，团期和模板沿用只读清单。
    const copy={...s,users:s.users.map(u=>u.id===w.uid?{...u}:u),orders:[...s.orders],wallet:s.wallet.map(x=>x.id===w.id?{...x}:x),couponFlows:[],logs:[]};
    const chosen=input.coupons||[];
    calculate(copy,{...input,coupons:chosen.includes(w.id)?[w.id]:chosen.concat(w.id),points:0});
   }
   catch(e){return e.message;}
  }
  return '';
 }
 function controls(s,input){
  const u=s.users.find(x=>x.phone===input.phone),list=[],reasons=[];
  const wallet=u?s.wallet.filter(w=>w.uid===u.id&&['已领取','已发放','已锁定'].includes(w.status)):[];
  for(const w of wallet){
   const reason=u.status==='正常'?unavailable(s,w,input):'账户不可用';
   if(reason)reasons.push('<div>'+esc(w.name)+' · '+esc(reason)+'</div>');else list.push(w);
  }
  const referral=wallet.some(w=>w.terms?.peopleRule==='老带新');
  const points=u?.member&&input.group==='个人会员'&&s.productPolicies?.[input.productName]?.points!==false&&s.productPolicies?.[input.policyKey]?.points!==false;
  return '<div class="order-wallet"><strong>客户已领券</strong> '+(u?esc(u.name):'')+
   (list.length?list.map(w=>'<label><input type="checkbox" data-sale-coupon value="'+esc(w.id)+'" '+(input.coupons?.includes(w.id)?'checked':'')+'> '+esc(w.name)+' · '+esc(M.priceSummary(w.terms))+'</label>').join(''):'<small>本单暂无可用券</small>')+
   (reasons.length?'<details><summary>不可用券（'+reasons.length+'）</summary>'+reasons.join('')+'</details>':'')+
   (referral?'<label><input type="checkbox" data-sale-new '+(input.hasNew?'checked':'')+'> 已核对同行新客</label>':'')+
   (points?'<label>积分抵现　可用 '+(u.balance-u.frozen)+' 分 <input type="number" step="10" min="0" data-sale-points value="'+(+input.points||0)+'"></label>':'')+
   '<small data-sale-preview></small></div>';
 }
 function selected(box){return {hasNew:!!box.querySelector('[data-sale-new]:checked'),coupons:[...box.querySelectorAll('[data-sale-coupon]:checked')].map(x=>x.value),points:+box.querySelector('[data-sale-points]')?.value||0};}
 function summary(result){const o=result.o;return o.priceBasis+' · '+(o.unit?'包船'+o.cut+' '+o.rooms+' 间 · '+o.charterRange+'档 · 每间 '+money(o.unit)+' · '+(o.charterRequest||'通用梯度价')+' · ':'')+'售价 '+money(o.amount)+(o.customerGroup==='个人会员'?'':' · '+(o.customerGroup==='同业客户'?'同业':'')+'结算价 '+money(o.settlement))+' · 优惠 '+money(o.amount-o.payable)+' · 需收 '+money(o.payable);}
 root.SalesMemberCheckout={unavailable,controls,selected,calculate,prepare,save,settle,summary};
})(globalThis);
