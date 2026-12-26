/* 小程序下单沿用销售端的计价、用券及积分规则。支付前保留本页选择，成功后才记入账户。 */
(()=>{
 const M=CaesarCenters,E=CustomerPolicy,S=SalesMemberCheckout;
 const key='kaissa.myPhone',current=s=>s.users.find(x=>x.phone===(sessionStorage.getItem(key)||'13820000000'));
 const page=location.pathname.split('/').pop(),params=new URLSearchParams(location.search),orderId=params.get('order');
 const $=selector=>document.querySelector(selector),all=selector=>[...document.querySelectorAll(selector)];
 const money=n=>(n<0?'−':'')+'¥'+Math.abs(n).toLocaleString('zh-CN',{maximumFractionDigits:2});
 const state=M.load(),me=current(state),esc=E.esc;
 const route=(file,id)=>file+'.html?order='+encodeURIComponent(id);
 const label=(k,v)=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>';
 const feeRows=items=>items.map(([name,price])=>label(name,money(price))).join('');
 const showPhone=n=>n.slice(0,3)+'****'+n.slice(-4);
 function unavailable(msg){
  const container=$('.mobile-frame');
  container.innerHTML='<section class="client-confirm-card" style="margin:72px 16px"><h2>请重新核对订单</h2><p>'+esc(msg)+'</p><a href="member-benefits.html#orders">返回我的订单</a></section>';
 }
 if(page==='booking-travelers.html'){
  if(me)all('.client-contact-card>span').forEach((el,i)=>el.lastChild.textContent=i?showPhone(me.phone):me.name);
  return;
 }
 if(page==='booking-confirm.html'){
  if(params.get('from')==='website'&&!window.websiteOrder)return;
  if(!me)return unavailable('请先登录下单账户');
  const box=$('#clientWallet'),enterprise=$('#clientCompany'),bill=$('.client-confirm-price-list'),pay=$('.client-order-footer a');
  const terms={contact:me.name,phone:me.phone,product:'nordic-iceland',productName:$('.client-confirm-hero h2').textContent,retail:104396,adults:2,children:0,
   schedule:'KY-NORDIC-20270718',date:'2027-07-18',store:'',salesCompany:'亿步',source:'凯撒优选小程序',...window.websiteOrder};
  $('#orderContact').textContent=me.name+' · '+showPhone(me.phone);
  const orgs=E.all().filter(e=>E.employee(e,me.phone,me.name));
  for(const e of orgs)enterprise.add(new Option(e.name+' · '+e.company,e.name+'｜'+e.company));
  enterprise.closest('label').hidden=!orgs.length;
  function read(){
   const [org,company]=enterprise.value.split('｜');
   return {...terms,channel:org?'大客户渠道':'小程序',group:org?'集团客户':'个人会员',org,company,...S.selected(box)};
  }
  function renderWallet(keep=false){
   const data=read();
   if(!keep)Object.assign(data,{points:0,coupons:[],hasNew:false});
   const s=M.load(),user=current(s);
   box.innerHTML=S.controls(s,data);
   const title=box.querySelector('strong');
   if(title.nextSibling?.nodeType===3)title.nextSibling.textContent='';
   title.textContent='我的优惠券';
   // 复用销售端筛选后的可用券及其原选框，手机端整行可点。
   for(const input of box.querySelectorAll('[data-sale-coupon]')){
    const w=s.wallet.find(x=>x.id===input.value);
    const label=input.closest('label');
    label.className='client-coupon';
    const copy=document.createElement('span');
    copy.innerHTML=`<b>${esc(M.priceSummary(w.terms))}</b><small>${esc(w.name)}</small>`;
    label.replaceChildren(copy,input);
   }
   const pts=box.querySelector('[data-sale-points]');
   if(pts){
    const ratio=s.pointVersions.find(x=>x.status==='生效中').ratio;
    const available=user.balance-user.frozen;
    const wrap=document.createElement('div');
    wrap.className='client-deduction';
    wrap.innerHTML=`<label for="clientPoints">积分抵现<small>可用 ${available.toLocaleString()} 分 · ${ratio} 分抵 ¥1</small></label>
     <div><button type="button" data-use-points>全部使用</button></div>`;
    pts.closest('label').replaceWith(wrap);
    pts.id='clientPoints';pts.inputMode='numeric';pts.step=ratio;
    wrap.lastElementChild.prepend(pts);
    wrap.querySelector('button').onclick=()=>{
     pts.value=+pts.value>0?0:Math.floor(available/ratio)*ratio;
     preview();
    };
    pts.onfocus=()=>{pts.select();pts.scrollIntoView({block:'center'});};
   }
   const info=box.querySelector('[data-sale-preview]');
   info.setAttribute('role','status');
   if(data.org){
    title.textContent='企业专享';
    box.querySelector('.order-wallet > small:not([data-sale-preview])')?.remove();
   }
  }
  function preview(){
   const info=box.querySelector('[data-sale-preview]');
   let result=null;
   try{
    if(current(M.load())?.id!==me.id)throw Error('登录账户已变更，请刷新确认订单');
    result=S.prepare(read());
    const saved=terms.retail-result.o.payable;
    info.textContent=result.o.special?'已按企业协议计价，不叠加个人会员权益。':'';
    if(saved>0){
     const discount=document.createElement('b');
     discount.textContent='本单已优惠 '+money(saved);info.append(discount);
    }
    info.style.color='';
   }catch(e){info.textContent=e.message;info.style.color='#b64226';}
   const points=box.querySelector('[data-sale-points]');
   if(points)box.querySelector('[data-use-points]').textContent=+points.value>0?'不使用':'全部使用';
   const o=result?.o;
   const total=o?money(o.payable):'待核对';
   bill.innerHTML=feeRows(terms.website?.fees||[['基础团费',103998],['升级安心保障',398]])+
    (o?.special?label('协议价调整',money(o.amount-terms.retail)):'')+
    (result?.lines.map(x=>label(x.name,'−'+money(x.amount))).join('')||label('优惠 / 积分抵扣','−¥0'))+
    '<div class="total"><span>应付金额</span><strong>'+total+'</strong></div>';
   $('.client-order-footer strong').textContent=total;$('.client-confirm-hero strong').textContent='应付 '+total;
   pay.setAttribute('aria-disabled',String(!o));return result;
  }
  enterprise.onchange=()=>{renderWallet();preview();};
  box.oninput=e=>{if(e.target.matches('[data-sale-new]'))renderWallet(true);preview();};
  pay.onclick=e=>{
   e.preventDefault();const result=preview();
   if(!result){box.scrollIntoView({block:'center'});return;}
   const id=M.id(state,'KYC');
   sessionStorage.setItem('kaissa.payment.'+id,JSON.stringify({uid:me.id,input:result.input,expected:result.o.payable,settlement:result.o.settlement}));
   location.href=route('booking-pay',id);
  };
  renderWallet();preview();
  window.addEventListener('pageshow',e=>{if(e.persisted){renderWallet(true);preview();}});
  return;
 }
 function syncSelection(){
  for(const input of all('input[type=radio]')){
   const choice=input.closest('label');
   if(!choice)continue;
   choice.classList.toggle(input.name==='reason'?'active':'selected',input.checked);
   if(input.name==='payMethod')choice.querySelector('b').textContent=input.disabled?'不可用':input.checked?'已选':'可用';
  }
 }
 if(page==='booking-pay.html'||page==='refund.html'){
  document.addEventListener('change',syncSelection);syncSelection();
 }
 // 无参数及旧订单仍可查看原有的历史案例。
 if(!orderId||orderId==='KY20260718001')return;
 const owned=state.orders.find(x=>x.id===orderId&&x.uid===me?.id&&x.clientBooking);
 const token='kaissa.payment.'+orderId;
 if(page==='booking-pay.html'){
  if(owned){location.replace(route('booking-success',orderId));return;}
  const draft=JSON.parse(sessionStorage.getItem(token)||'null');
  if(!draft||!me||me.id!==draft.uid)return unavailable('请核对当前登录账户或返回确认页重新选券');
  const types=all('[name=payType]'),method=()=>$('[name=payMethod]:checked').getAttribute('aria-label');
  if(draft.input.website){
   $('.client-order-header a').href='booking-confirm.html?'+draft.input.website.query;
   if(draft.expected<=20000||draft.input.website.service)types[1].closest('label').remove();
  }
  const amount=()=>types[1].checked?Math.min(20000,draft.expected):draft.expected;
  const link=$('.client-pay-footer a'),note=$('.client-pay-amount-card p');
  $('.client-pay-order-no em').textContent=orderId;
  $('.client-pay-mode b').textContent=money(draft.expected);types[1].closest('label').querySelector('b').textContent=money(Math.min(20000,draft.expected));
  function render(){
   note.style.color='';
   $('.client-pay-amount-card > strong').textContent=$('.client-pay-footer strong').textContent=money(amount());
   $('.client-pay-footer span').textContent=method();
   note.textContent=[draft.input.productName,draft.input.website?.choice,draft.input.date].filter(Boolean).join(' · ')+(draft.input.website?.service?' 办理':' 出发');
   if(amount()<draft.expected){
    const balance=document.createElement('strong');
    balance.textContent='待付尾款 '+money(draft.expected-amount())+' · 出发前 30 天补齐';note.append(balance);
   }
  }
  document.addEventListener('change',render);render();
  link.onclick=e=>{
   e.preventDefault();
   try{
    const s=M.load();
    if(current(s)?.id!==draft.uid)throw Error('账户已切换，请重新确认');
    if(s.orders.some(o=>o.id===orderId))throw Error('订单已支付，请查看我的订单');
    if(s.users.find(x=>x.id===draft.uid)?.phone!==draft.input.phone)throw Error('联系人手机号已变更');
    const {o}=S.calculate(s,draft.input,orderId);
    if(o.uid!==draft.uid||o.payable!==draft.expected||o.settlement!==draft.settlement)throw Error('报价已变化，请返回重新确认');
    if(draft.input.website)o.website=draft.input.website;
    Object.assign(o,{clientBooking:true,paid:amount(),payment:method(),status:amount()===o.payable?'待出行':'待付尾款'});
    M.save(s);sessionStorage.removeItem(token);location.replace(route('booking-success',orderId));
   }catch(error){note.textContent=error.message+'。请返回确认页核对。';note.style.color='#b64226';note.scrollIntoView({block:'center'});}
  };
  return;
 }
 if(!owned){if(/^KYC[A-Z0-9]+$/.test(orderId))unavailable('该订单不在本账户中');return;}
 const o=owned,balance=o.payable-o.paid;
 function replaceText(root,from,to){
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  while(walk.nextNode()){const n=walk.currentNode;if(n.data.includes(from))n.data=n.data.replaceAll(from,to);}
 }
 const frame=$('.mobile-frame');
 replaceText(frame,'KY20260718001',o.id);replaceText(frame,'2026-07-18',o.depart);replaceText(frame,'2026-06-24','2027-06-24');
 replaceText(frame,'¥104,396',money(o.paid));replaceText(frame,'¥104396',money(o.paid));
 for(const a of all('a[href*="KY20260718001"]'))a.href=a.href.replaceAll('KY20260718001',encodeURIComponent(o.id));
 if(o.website){
  const product=$('.client-success-product,.client-order-detail-product,.client-refund-summary');
  if(product){
   product.querySelector('img').src=o.website.image;
   product.querySelector('img').alt=product.querySelector('h2').textContent=o.name;
   product.querySelector('p').textContent=o.website.summary;
   product.querySelector('span,em').textContent=(page==='refund.html'?o.id:o.website.source)+' · '+o.website.type;
  }
  if($('.client-order-detail-next')){
   $('.client-order-detail-next strong').textContent='核对材料';
   $('.client-order-detail-next em').textContent='请按所订产品要求核对资料。';
  }
 }
 if(page==='booking-success.html'){
  $('.client-success-hero p').textContent=balance?'已付定金，剩余 '+money(balance)+' 请于出发前 30 天补齐。':'已付清，合同与出行材料可在订单详情办理。';
 }
 if(page==='order-detail.html'){
  replaceText(frame,'2026-07-07 11:36 · 微信支付',o.created+' · '+o.payment);
  if(balance)replaceText(frame,'已付清','待付尾款 '+money(balance));
  if(o.refundRequested)replaceText(frame,'申请退款','查看退款申请');
  const bill=$('.client-order-detail-price');
  const priceLines=(o.discountLines||[]).map(x=>label(x.name,'−'+money(x.amount))).join('');
  bill.innerHTML=feeRows(o.website?.fees||[['基础团费',o.retail-398],['升级安心保障',398]])+(o.special?label(o.enterpriseName+' 协议价',money(o.amount)):'')+priceLines+
    label('订单应付',money(o.payable))+label(o.payment,money(o.paid))+'<div class="total"><span>订单实付</span><strong>'+money(o.paid)+'</strong></div>';
 }
 if(page==='refund.html'){
  const days=Math.round((Date.parse(o.depart)-Date.parse(M.TODAY))/86400000);
  const loss=Math.min(o.paid,Math.round(o.paid*(days>=30?0:days>=15 ? .30 : .80)*100)/100),cash=Math.round((o.paid-loss)*100)/100;
  replaceText(frame,'¥86,998',money(cash));if(!loss)replaceText(frame,'-¥15,600','¥0');replaceText(frame,'-¥1,798','¥0');replaceText(frame,'¥15,600',money(loss));replaceText(frame,'¥1,798','¥0');
  replaceText(frame,'还有 11 天','还有 '+days+' 天');replaceText(frame,'出发前 11 天申请','出发前 '+days+' 天申请');
  $('.client-refund-rule p').textContent='按下单时退改说明试算，已发生费用待复核。损失仅扣实付现金，原路退回 '+(o.pointsUsed||0)+' 积分，优惠券按原规则处理。';
  replaceText(frame,'原路退回微信支付账户','原路退回'+o.payment+'账户');
  const submit=$('.client-order-footer a:last-child');
  const submitted=reason=>{
   $('.client-refund-hero span').textContent='退款申请已提交';
   $('.client-refund-reasons').textContent=reason;
   $('[aria-label="退款原因"] .client-order-card-title span').textContent='已提交';
   $('[aria-label="退款进度"] .client-order-card-title span').textContent='待客服复核';
   submit.textContent='已提交复核';submit.setAttribute('aria-disabled','true');$('.client-refund-rule p').textContent='申请已提交，待客服复核。回单确认前，优惠券和积分保持原状态。';submit.removeAttribute('href');submit.onclick=e=>e.preventDefault();};
  if(o.refundRequested)submitted(o.refundRequested.reason);
  else submit.onclick=e=>{
   e.preventDefault();const s=M.load(),item=s.orders.find(x=>x.id===o.id&&x.uid===current(s)?.id);
   if(!item||item.refundRequested)return;
   item.refundRequested={time:M.NOW,reason:$('[name=reason]:checked').closest('label').innerText.trim(),estimate:cash};
   M.save(s);submitted(item.refundRequested.reason);$('.client-order-scroll').scrollTop=0;
  };
 }
})();
