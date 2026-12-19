/* 个人账户与商户后台复用同一份浏览器演示资料。 */
(()=>{
 const M=CaesarCenters,B=CaesarBenefits,E=CustomerPolicy,esc=E.esc,root=document.querySelector('#personalAssets');
 const params=new URLSearchParams(location.search),key='kaissa.myPhone',phone=()=>sessionStorage.getItem(key)||'13820000000';
 const me=s=>s.users.find(x=>x.phone===phone())||s.users[0],mask=n=>n.replace(/(\d{3})\d{4}/,'$1****');
 const tab=()=>location.hash.slice(1)||(params.has('gift')?'points':'coupons');
 const set=(selector,text)=>{const el=document.querySelector(selector);if(el)el.textContent=text};
 const button=(a,label,id='',cls='')=>'<button class="'+cls+'" data-account="'+a+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
 const row=(title,note,end='')=>'<article><div><b>'+esc(title)+'</b><small>'+esc(note)+'</small></div>'+end+'</article>';
 const field=(id,label,value='',type='text')=>'<label>'+esc(label)+'<input id="'+id+'" type="'+type+'" value="'+esc(value)+'"></label>';
 const section=(title,body)=>'<section><h3>'+esc(title)+'</h3>'+body+'</section>';
 const giftURL=a=>new URL('member-benefits.html?gift='+encodeURIComponent(a.target),location.href).href;
 function render(message=''){
  const s=M.load(),u=me(s),wallet=s.wallet.filter(w=>w.uid===u.id),balance=u.balance-u.frozen,valid=w=>['已领取','已发放'].includes(w.status)&&M.minute(M.couponValidUntil(s,w),true)>=M.businessNow();
  const head=root?'#membership':'#member',orders=s.orders.filter(o=>o.uid===u.id);
  set(head+' h2',balance.toLocaleString()+' 积分');set(head+' p',u.member?'近 12 个月消费 ¥'+u.spend.toLocaleString()+' · '+orders.length+' 笔订单':'实名后可获得蓝卡身份');
  set(head+' div:first-child > span',u.grade);set(head+' a[href$="#points"] strong',balance.toLocaleString());set(head+' a[href$="#coupons"] strong',wallet.filter(valid).length);
  const progress=document.querySelector(head+' [class*="progress"]');if(progress)progress.hidden=true;
  if(!root){set('#coupons em',wallet.filter(valid).length+'张可用');set('a[href$="#membership"] em',u.grade);set('#account h2',u.nickname||u.name);set('#account div > div > span','已授权 · '+mask(u.phone));set('#account p',u.channel);return;}
  B.ensure(s);
  const view=tab(),parts=[];
  document.querySelector('.client-member-benefits-footer').hidden=!['coupons','expiring','used'].includes(view);
  document.querySelectorAll('.client-member-benefits-tabs a').forEach(a=>a.classList.toggle('active',a.hash==='#'+view));
  set('#membership a[href$="#benefits"] strong',s.benefits.filter(b=>!B.claimReason(s,b,u)).length);
  if(view==='login'){
   parts.push(section('手机号授权登录',row(u.name,mask(u.phone)+' · '+u.grade)+field('nickname','微信昵称',u.nickname||u.name)+field('loginPhone','授权手机号',u.phone,'tel')+button('login','确认授权登录')+(!u.member?button('verify','完成实名','','subtle'):'')+'<small>原型演示，不发送短信。账户按手机号合并。</small>'));
  }else if(view==='orders'){
   parts.push(section('全部订单 · '+orders.length,orders.map(o=>row(o.name,(o.store||o.channel||'')+' · '+o.id+' · '+o.status,'<b>¥'+Number(o.payable??o.amount).toLocaleString()+'</b>')).join('')||'暂无订单'));
  }else if(view==='points'){
   const gift=s.approvals.find(x=>x.kind==='积分转赠'&&x.target===params.get('gift'));
   if(gift)parts.push(section('好友赠送',row(gift.payload.qty+' 积分',gift.claimed?'已领取':gift.status,gift.claimed?'':button('receive','领取',gift.target))+'<a href="#login">核对领取手机号</a>'));
   if(u.member)parts.push(section('积分转赠',field('friend','指定好友手机号','13820001137','tel')+field('amount','赠送积分（可用 '+balance+'）',100,'number')+button('gift','本人确认并提交审批')+'<small>审批通过后仅指定好友可领取，待领取的积分暂时冻结。</small>'));
   const gifts=s.approvals.filter(a=>a.kind==='积分转赠'&&a.uid===u.id);
   if(gifts.length)parts.push(section('转赠记录',gifts.map(a=>row(a.payload.qty+' 积分',a.claimed?'已领取':a.status,a.claimed||a.status==='已驳回'?'':button('share','分享链接',a.target))+(!a.claimed&&a.status!=='已驳回'?'<a class="copy" href="'+esc(giftURL(a))+'">'+esc(giftURL(a))+'</a>':'')).join('')));
   parts.push(section('积分流水',s.pointFlows.filter(f=>f.uid===u.id).map(f=>row(f.type,f.time+' · 余额 '+f.balance,'<b>'+(f.qty>0?'+':'')+f.qty+'</b>')).join('')||'暂无流水'));
  }else if(view==='benefits'){
   parts.push(section('等级权益 · '+u.grade,B.gradeRights(s).filter(x=>!x.grades||x.grades.includes(u.grade)).map(x=>row(x.name,x.values?.[u.grade]||x.description)).join('')||'实名后查看等级权益'));
   const events=s.ownEvents.filter(e=>e.status==='开放邀请'&&e.grades.includes(u.grade)&&e.deadline>=M.NOW.slice(0,16));
   parts.push(section('会员活动',events.map(e=>{const r=s.invitations.find(x=>x.event===e.id&&x.uid===u.id),fee=e.entryPoints??100;return row(e.name,e.time+' · '+fee+' 积分',!r||r.status==='已邀请'?button('event','报名',e.id):esc(r.status))}).join('')||'暂无可报名活动'));
   parts.push(section('三方权益',s.benefits.filter(b=>b.grades.includes(u.grade)).map(b=>{const why=B.claimReason(s,b,u);return row(b.name,why||(b.points?b.points+' 积分':'免费领取'),why?'':button('benefit','确认兑换',b.id))}).join('')||'暂无适用权益'));
   parts.push(section('合作积分互换 · 试算',field('swapQty','兑换积分（示例等额）',100,'number')+'<select id="partnerChoice"><option>商场</option><option>银行</option></select> '+button('out','转出')+' '+button('in','转回','','subtle')+'<small>本次演示可转回商场 '+(u.exchange?.商场||0)+' 分，银行 '+(u.exchange?.银行||0)+' 分。未接入外部平台。</small>'));
  }else{
   const promos=[];
   for(const a of s.activities.filter(x=>x.status==='上线'&&x.delivery)){
    if(a.delivery.entry==='专属链接 / 二维码'&&params.get('activity')!==a.id)continue;
    try{M.checkActivityEligibility(s,a.id,u.id,params.get('invite'));M.checkDelivery(s,a.id,u.id,M.businessNow());}catch{continue}
    for(const offer of a.couponOffers)for(const tier of offer.templateSnapshot.tiers.filter(t=>offer.tierIds.includes(t.id))){
     const ref={template:offer.template,tier:tier.id,activity:a.id,invite:params.get('invite')};
     try{M.resolveCouponOffer(s,ref);M.checkCouponAudience(s,offer.templateSnapshot,u.id)}catch{continue}
     promos.push(row(a.name,M.priceSummary(tier)+(tier.points?' · '+tier.points+' 积分':''),button('activity','领取',JSON.stringify(ref))));
    }
   }
   const promo=s.promotionBatches?.find(b=>b.id===params.get('promotion')&&b.kind==='link'&&b.channel&&b.status==='投放中');
   if(promo)promos.unshift(row(promo.name,promo.channel,button('promo','领取',promo.id)));
   if(promos.length)parts.push(section('可参与活动',promos.join('')));
   const claims=s.publicClaims.filter(c=>!c.activity&&c.status==='生效中'&&!c.needsReview&&c.remaining>0&&M.minute(c.start)<=M.businessNow()&&M.minute(c.end,true)>=M.businessNow()).filter(c=>{try{const {t}=M.resolveCouponOffer(s,c);M.checkCouponAudience(s,t,u.id);return !M.isPoints(t)}catch{return false}});
   if(claims.length)parts.push(section('领券中心',claims.map(c=>row(c.name,c.end+' 前领取',button('claim','领取',c.id))).join('')));
   parts.push(section('兑换券码',field('code','合作渠道券码')+button('code','确认领取')));
   const list=wallet.filter(w=>view==='used'?!valid(w):valid(w)&&(view!=='expiring'||w.expires<='2026-11-21'));
   parts.push(section('我的优惠券','<a href="#coupons">可用</a>　<a href="#expiring">即将过期</a>　<a href="#used">已用及失效</a>'+(list.map(w=>row(w.name,M.priceSummary(w.terms)+' · '+w.expires+' 到期',w.status==='已发放'&&valid(w)?button('accept','确认领取',w.id):esc(w.status))).join('')||'<p>暂无优惠券</p>')));
  }
  root.innerHTML='<div id="feedback" role="status">'+esc(message)+'</div>'+parts.join('');
 }
 if(root)root.addEventListener('click',async event=>{
  const el=event.target.closest('[data-account]');if(!el)return;
  const {account:a,id}=el.dataset,s=M.load(),u=me(s),val=n=>document.getElementById(n).value.trim();B.ensure(s);
  try{
   let msg='办理成功';
   if(a==='login'){const p=val('loginPhone');if(!/^1\d{10}$/.test(p))throw Error('请核对手机号');M.profile(s,{nickname:val('nickname'),phone:p});sessionStorage.setItem(key,p);msg='已登录';}
   if(a==='verify')M.profile(s,{phone:u.phone,verified:true});
   if(a==='gift'){M.gift(s,u.id,val('friend'),+val('amount'));msg='已提交审批，可分享给指定好友';}
   if(a==='receive')M.receiveGift(s,id,u.id);
   if(a==='share'){const url=giftURL(s.approvals.find(x=>x.target===id));if(navigator.share)await navigator.share({title:'领取好友赠送的积分',url});else await navigator.clipboard.writeText(url);render('请将领取链接分享给指定好友');return;}
   if(a==='promo')M.claimPromotion(s,id,u.id);
   if(a==='activity'){const ref=JSON.parse(id),{t}=M.resolveCouponOffer(s,ref);M.acquireCoupon(s,ref,u.id,M.isPoints(t)?'积分兑换':'公开领取');}
   if(a==='claim')M.claimCouponEntry(s,id,u.id);
   if(a==='accept'){const w=s.wallet.find(x=>x.uid===u.id&&x.id===id&&x.status==='已发放');if(!w||M.minute(M.couponValidUntil(s,w),true)<M.businessNow())throw Error('该券当前不可领取');w.status='已领取';w.claimed=M.NOW;M.audit(s,w.id,'本人确认领取',u.id);}
   if(a==='code'){const code=val('code').toUpperCase(),r=s.promotionCodes?.find(x=>x.id===code);if(!r)throw Error('券码无效');M.claimPromotion(s,r.batch,u.id,code);}
   if(a==='benefit')B.claim(s,id,u.id,'本人确认兑换');
   if(a==='event'){const e=s.ownEvents.find(x=>x.id===id);if(!s.invitations.some(r=>r.uid===u.id&&r.event===id))B.invite(s,id,[u.id],'小程序消息','本人报名');B.respond(s,s.invitations.find(r=>r.uid===u.id&&r.event===id).id,'已接受','本人确认报名');if(e.entryPoints!==0)M.spend(s,u.id,e.entryPoints??100,'会员活动',id);}
   if(a==='in'||a==='out'){
    const qty=+val('swapQty'),k=val('partnerChoice');if(!Number.isInteger(qty)||qty<=0)throw Error('请输入正整数积分');u.exchange??={};u.exchange[k]??=0;
    if(a==='in'){if(u.exchange[k]<qty)throw Error('可转回积分不足');M.award(s,u.id,qty,k+'转入',M.id(s,'DH'));u.exchange[k]-=qty;}
    else{M.spend(s,u.id,qty,k+'转出',M.id(s,'DH'));u.exchange[k]+=qty;}
   }
   M.save(s);render(msg);
  }catch(e){set('#feedback',e.message)}
 });
 window.addEventListener('hashchange',()=>render());window.addEventListener('pageshow',()=>render());render();
})();