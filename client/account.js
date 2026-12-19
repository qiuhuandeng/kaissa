/* 个人账户与商户后台复用同一份浏览器演示资料。 */
(()=>{
 const M=CaesarCenters,B=CaesarBenefits,E=CustomerPolicy,esc=E.esc,root=document.querySelector('#personalAssets');
 const params=new URLSearchParams(location.search),key='kaissa.myPhone',phone=()=>sessionStorage.getItem(key)||'13820000000';
 const me=s=>s.users.find(x=>x.phone===phone())||s.users[0],mask=n=>n.replace(/(\d{3})\d{4}/,'$1****');
 const tab=()=>location.hash.slice(1)||(params.has('gift')?'points':'coupons');
 const set=(selector,text)=>{const el=document.querySelector(selector);if(el)el.textContent=text};
 const {icon,open,close,notify,sheet}=CaesarMobile;
 const num=n=>Number(n||0).toLocaleString('zh-CN');
 const money=n=>'¥'+num(n);
 const val=id=>document.getElementById(id).value.trim();
 const button=(a,label,id='',cls='')=>`<button type="button" class="m-btn ${cls}" data-account="${a}" data-id="${esc(id)}">${esc(label)}</button>`;
 const action=(a,k,label)=>`<button type="button" data-account="${a}"><i>${icon(k)}</i>${label}</button>`;
 const row=(title,note,end='')=>`<article class="m-row"><div><b>${esc(title)}</b><small>${esc(note)}</small></div>${end}</article>`;
 const field=(id,label,value='',type='text',attr='')=>`<label class="m-field">${label}<input id="${id}" type="${type}" value="${esc(value)}" ${attr}></label>`;
 const section=(title,body,extra='')=>`<section class="m-block"><div class="m-heading"><h3>${title}</h3>${extra}</div>${body}</section>`;
 const empty=txt=>`<p class="m-empty">${txt}</p>`;
 const hint=(txt,k='info')=>`<p class="m-hint">${icon(k)}<span>${txt}</span></p>`;
 const expiringUntil=new Date(Date.parse(M.businessNow()+'Z')+30*86400000).toISOString().slice(0,10)+'T23:59';
 const giftURL=a=>new URL('member-benefits.html?gift='+encodeURIComponent(a.target),location.href).href;
 const available=u=>u.balance-u.frozen;
 const isOpen=a=>!a.claimed&&['审批中','已通过'].includes(a.status);
 const transfers=(s,u)=>s.approvals.filter(a=>M.isTransfer(a)&&(a.uid===u.id||a.payload.recipient===u.id));
 const summary=pairs=>`<dl class="m-summary">${pairs.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
 let flow='全部',draft={};
 function pass(u,count,rights,orders){
  const path=root?'':'member-benefits.html';
  const card=document.querySelector('.m-pass');
  card.innerHTML=`<div><a href="${path}#benefits">${icon('grade')}${esc(u.grade)}${u.member?'会员':''}${icon('right')}</a>
   <a href="${path}#orders">全部订单 · ${orders}${icon('right')}</a></div>
   <a href="${path}#points"><strong>${num(available(u))}</strong>可用积分</a>
   <div><a href="${path}#coupons">优惠券 <b>${count}</b></a>
    <a href="${path}#benefits">可领权益 <b>${rights}</b></a>
    ${root?`<a href="#login">${u.member?'12 个月消费 '+money(u.spend):'实名获得蓝卡'}</a>`:'<a href="#favorites">收藏线路 <b>8</b></a>'}</div>`;
 }
 function ledger(s,u){
  const filters=['全部','收入','支出'].map(x=>`<button data-account="filter" data-id="${x}" aria-pressed="${x===flow}">${x}</button>`).join('');
  const entries=s.pointFlows.filter(f=>f.uid===u.id&&(flow==='全部'||(flow==='收入'?f.qty>0:f.qty<0))).sort((a,b)=>b.time.localeCompare(a.time));
  return section('积分明细',entries.map(f=>row(f.type,f.time+'　余额 '+num(f.balance),`<strong class="${f.qty>0?'m-credit':''}">${f.qty>0?'+':''}${num(f.qty)}</strong>`)).join('')||empty('暂无'+(flow==='全部'?'积分':flow)+'记录'),`<div class="m-filters">${filters}</div>`);
 }
 function records(s,u){
  const items=transfers(s,u).map(a=>{
   const sent=a.uid===u.id,other=s.users.find(x=>x.id===(sent?a.payload.recipient:a.uid));
   const note=[a.kind+' · '+(other?.name||''),a.time?.slice(0,10),isOpen(a)&&a.expires?'领取至 '+a.expires:'',a.closedAt?'解除冻结 '+a.closedAt:''].filter(Boolean).join(' · ');
   const actions=!isOpen(a)?'':sent?button('revoke','撤回',a.target,'subtle')+button('share','分享链接',a.target):a.status==='已通过'?button('receive','领取',a.target):'';
   return `<div class="m-record">${row((sent?'赠出 ':'收到 ')+num(a.payload.qty)+' 积分',note,'<span>'+esc(a.claimed?'已领取':a.status)+'</span>')}${actions?'<div>'+actions+'</div>':''}</div>`;
  });
  open('转赠与继承记录',items.join('')||empty('还没有转赠或继承记录'));
 }
 function points(s,u){
  const gift=s.approvals.find(x=>M.isTransfer(x)&&x.target===params.get('gift'));
  const pending=transfers(s,u).filter(isOpen);
  const incoming=gift?section(gift.kind==='积分继承'?'指定继承':'好友赠送',row(num(gift.payload.qty)+' 积分',gift.claimed?'已领取':gift.status,gift.status==='已通过'&&!gift.claimed?button('receive','领取',gift.target):''),'<a class="m-link" href="#login">核对领取手机号</a>'):'';
  const actions=u.member?`<div class="m-actions">${action('send','gift','积分转赠')}${action('inherit','family','指定继承')}${action('swap','trade','积分互换')}${action('records','history','转赠记录')}</div>`:'<a class="m-link" href="#login">完成实名，开通会员服务 '+icon('right')+'</a>';
  const notice=pending.length?`<button class="m-notice" data-account="records">${icon('history')}${pending.length} 笔转赠或继承进行中${u.frozen?' · 已冻结 '+num(u.frozen)+' 积分':''}${icon('right')}</button>`:'';
  return incoming+'<section class="m-block">'+actions+notice+'</section><div id="ledger">'+ledger(s,u)+'</div>';
 }
 function transfer(inherit,u){
  const label=inherit?'继承人':'接收人';
  const tabs=['赠送好友','指定继承'].map((x,i)=>`<button data-account="mode" data-id="${i}" aria-pressed="${i===Number(inherit)}">${x}</button>`).join('');
  draft.inherit=inherit;
  open('积分转赠与继承',`<div class="m-segments">${tabs}</div>
   ${field('friend',label+'手机号',draft.friend,'tel','inputmode="numeric" maxlength="11" autocomplete="off"')}
   ${inherit?`<div id="familyDetails">${field('relationship','与本人的关系',draft.relationship)}${field('evidence','材料说明',draft.evidence)}</div>`:''}
   <div class="m-amount"><label for="amount">${inherit?'继承':'赠送'}积分</label><small>可用 ${num(available(u))}</small>
    <div>${icon('coin')}<input id="amount" inputmode="numeric" value="${esc(draft.amount)}" autocomplete="off">${button('all','全部','','text')}</div></div>
   ${hint(inherit?'运营将人工核对关系和材料。仅转移积分，优惠券和等级保留在本人账户。':'审批通过后，仅指定好友可领取。优惠券和会员等级不会转移。','lock')}`,button('review','核对信息','','primary'));
 }
 function collect(){
  draft.friend=val('friend');draft.amount=val('amount');
  if(draft.inherit){draft.relationship=val('relationship');draft.evidence=val('evidence');}
 }
 function review(s,u){
  collect();
  const {friend,amount,inherit,relationship,evidence}=draft;
  const to=s.users.find(x=>x.phone===friend);
  if(!to?.member||to.status!=='正常'||to.id===u.id)throw Error('请指定另一位正常会员的手机号');
  if(!Number.isSafeInteger(+amount)||+amount<=0||+amount>available(u))throw Error('请在可用范围内输入正整数积分');
  if(inherit&&(!relationship||!evidence))throw Error('请填写关系和材料说明');
  const info=[[inherit?'继承人':'接收人',to.name+' · '+mask(friend)],...(inherit?[['与本人的关系',relationship],['材料说明',evidence]]:[]),['提交后可用',num(available(u)-amount)+' 积分']];
  open(inherit?'确认指定继承':'确认赠送',`<div class="m-total">本次冻结积分<strong>${num(amount)}</strong></div>${summary(info)}${hint('审批通过后，请分享链接给指定人。领取期暂按 7 天演示，撤回或到期未领会解除冻结。','lock')}`,button('gift','本人确认并提交审批','','primary'),`<button aria-label="返回修改" data-account="edit">${icon('back')}</button>`);
 }
 function swap(u,partner='商场',qty='100'){
  const choices=['商场','银行'].map(x=>`<button data-account="partner" data-id="${x}" aria-pressed="${partner===x}">${x}</button>`).join('');
  open('积分互换',`<div class="m-segments">${choices}</div>${summary([['凯撒可用',num(available(u))+' 积分'],[partner+'可转回',num(u.exchange?.[partner])+' 积分']])}
    ${field('swapQty','互换积分',qty,'text','inputmode="numeric"')}${hint('按等额互换演示，未接入外部平台。')}`,
    button('in','转回凯撒',partner,'subtle')+button('out','转出至'+partner,partner,'primary'));
 }
 function benefits(s,u){
  const parts=[];
  parts.push(section(esc(u.grade)+'权益',B.gradeRights(s).filter(x=>!x.grades||x.grades.includes(u.grade)).map(x=>row(x.name,x.values?.[u.grade]||x.description)).join('')||empty('实名后查看等级权益')));
  const events=s.ownEvents.filter(e=>e.status==='开放邀请'&&e.grades.includes(u.grade)&&e.deadline>=M.NOW.slice(0,16));
  parts.push(section('会员活动',events.map(e=>{const r=s.invitations.find(x=>x.event===e.id&&x.uid===u.id),fee=e.entryPoints??100;return row(e.name,e.time+' · '+fee+' 积分',!r||r.status==='已邀请'?button('join','报名',e.id):esc(r.status))}).join('')||empty('暂无可报名活动')));
  parts.push(section('合作权益',s.benefits.filter(b=>b.grades.includes(u.grade)).map(b=>{const why=B.claimReason(s,b,u);return row(b.name,why||(b.points?b.points+' 积分':'免费领取'),why?'':button('redeem','兑换',b.id))}).join('')||empty('暂无适用权益'),button('swap','积分互换','','text')));
  const exchanges=(s.exchangeRecords||[]).filter(x=>x.uid===u.id);
  if(exchanges.length)parts.push(section('互换记录',exchanges.map(r=>row(r.partner+(r.direction==='in'?'转回 ':'转出 ')+r.qty+' 分 · '+r.status,[r.id,r.time,r.reason,r.attempts>1?'已尝试 '+r.attempts+' 次':''].filter(Boolean).join(' · '),r.status==='失败'?button('retry-exchange','重试',r.id):'')).join('')));
  return parts.join('');
 }
 function coupons(s,u,wallet,valid,view){
   const parts=[];
   const list=wallet.filter(w=>view==='used'?!valid(w):valid(w)&&(view!=='expiring'||M.minute(M.couponValidUntil(s,w),true)<=expiringUntil));
   const filters=[['coupons','可用'],['expiring','即将过期'],['used','已用及失效']].map(([v,x])=>`<a href="#${v}" aria-current="${view===v?'page':'false'}">${x}</a>`).join('');
   const tickets=list.map(w=>`<div class="m-ticket ${valid(w)?'':'old'}">${row(M.priceSummary(w.terms),w.name,w.status==='已发放'&&valid(w)?button('accept','确认领取',w.id):'<span>'+esc(w.status)+'</span>')}<small>有效期至 ${esc(M.couponValidUntil(s,w))}</small></div>`);
   const walletBlock=section('我的优惠券',`<div class="m-filters">${filters}</div>${tickets.join('')||empty('暂无对应优惠券')}`,`<button class="m-link" data-account="redeem-code">${icon('code')}兑换券码</button>`);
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
   if(params.has('activity')||params.has('promotion'))parts.push(walletBlock);else parts.unshift(walletBlock);
   return parts.join('');
 }
 function render(message=''){
  const s=M.load(),u=me(s),wallet=s.wallet.filter(w=>w.uid===u.id),valid=w=>['已领取','已发放'].includes(w.status)&&M.minute(M.couponValidUntil(s,w),true)>=M.businessNow();
  B.ensure(s);
  const orders=s.orders.filter(o=>o.uid===u.id),count=wallet.filter(valid).length;
  pass(u,count,s.benefits.filter(b=>!B.claimReason(s,b,u)).length,orders.length);
  if(!root){
   set('#coupons em',count+'张可用');set('a[href$="#membership"] em',u.grade);
   set('#account h2',u.nickname||u.name);set('#account div > div > span','已授权 · '+mask(u.phone));set('#account p',u.channel);return;
  }
  const view=tab(),current=['points','orders','benefits','login'].includes(view)?view:'coupons';
  document.querySelector('.client-member-benefits-footer').hidden=current!=='coupons'||view==='used';
  document.querySelectorAll('.client-member-benefits-tabs a').forEach(a=>{
   const active=a.hash==='#'+current;a.classList.toggle('active',active);a.setAttribute('aria-current',active?'page':'false');
  });
  if(current==='login'){
   root.innerHTML=section('当前账户',row(u.name,mask(u.phone)+' · '+u.grade,!u.member?button('verify','完成实名'):'')+summary([['来源渠道',u.channel],['近 12 个月消费',money(u.spend)]]))+
    section('手机号授权登录',field('nickname','微信昵称',u.nickname||u.name)+field('loginPhone','授权手机号',u.phone,'tel','inputmode="numeric" maxlength="11"')+button('login','确认授权登录','','primary')+hint('相同手机号共用一份会员档案。演示时不发送短信。','lock'));
  }else if(current==='orders'){
   root.innerHTML=section('全部订单',orders.map(o=>`<div class="m-order"><small>${esc(o.store||o.channel||'')}<span>${esc(o.refundRequested?'退款申请已提交':o.status)}</span></small>
    <b>${esc(o.name)}</b><small>${esc(o.id)}</small><div><strong>${money(o.payable??o.amount)}</strong>${o.clientBooking?`<a class="m-link" href="order-detail.html?order=${encodeURIComponent(o.id)}">订单详情${icon('right')}</a>`:''}</div></div>`).join('')||empty('暂无订单'),`<small>共 ${orders.length} 笔</small>`);
  }else if(current==='points')root.innerHTML=points(s,u);
  else if(current==='benefits')root.innerHTML=benefits(s,u);
  else root.innerHTML=coupons(s,u,wallet,valid,view);
  if(message)notify(message);
 }
 if(root)document.addEventListener('click',async event=>{
  const el=event.target.closest('[data-account]');if(!el)return;
  const {account:a,id}=el.dataset,s=M.load(),u=me(s);B.ensure(s);
  try{
   if(a==='filter'){flow=id;document.getElementById('ledger').innerHTML=ledger(s,u);return;}
   if(a==='send'||a==='inherit'){
    draft={friend:'13820001137',relationship:'家人',evidence:'家庭关系证明待核对',amount:'100'};
    return transfer(a==='inherit',u);
   }
   if(a==='mode'){collect();return transfer(id==='1',u);}
   if(a==='all'){document.getElementById('amount').value=available(u);return;}
   if(a==='edit')return transfer(draft.inherit,u);
   if(a==='review')return review(s,u);
   if(a==='records')return records(s,u);
   if(a==='revoke'){
    const r=transfers(s,u).find(x=>x.target===id);
    return open('确认撤回',hint('撤回后，领取链接将失效，'+num(r.payload.qty)+' 积分将解除冻结。'),button('records','返回','','subtle')+button('cancel-gift','确认撤回',id,'primary'));
   }
   if(a==='swap')return swap(u);
   if(a==='partner')return swap(u,id,val('swapQty'));
   if(a==='redeem-code')return open('兑换券码',field('code','合作渠道券码','','text','placeholder="请输入或粘贴券码" autocapitalize="characters"')+hint('兑换成功后，优惠券将存入当前账户。'),button('code','确认领取','','primary'));
   if(a==='join'||a==='redeem'){
    const join=a==='join',x=(join?s.ownEvents:s.benefits).find(x=>x.id===id);
    const title=join?'确认报名':'确认兑换';
    return open(title,summary([['项目',x.name],['消耗积分',num(join?(x.entryPoints??100):x.points)],['当前可用',num(available(u))]]),button(join?'event':'benefit',title,id,'primary'));
   }
   if(a==='share'){
    const url=giftURL(transfers(s,u).find(x=>x.target===id));
    if(navigator.share){await navigator.share({title:'领取指定积分',url});close();return;}
    try{await navigator.clipboard.writeText(url);close();notify('领取链接已复制，请分享给指定人');}
    catch{return open('分享领取链接',field('shareLink','长按复制，分享给指定人',url,'text','readonly onclick="this.select()"'));}
    return;
   }
   let msg='办理成功';
   if(a==='login'){const p=val('loginPhone');if(!/^1\d{10}$/.test(p))throw Error('请核对手机号');M.profile(s,{nickname:val('nickname'),phone:p});sessionStorage.setItem(key,p);msg='已登录';}
   if(a==='verify'){M.profile(s,{phone:u.phone,verified:true});msg='已完成实名';}
   if(a==='gift'){
    const {friend,amount,inherit,relationship,evidence}=draft;
    const r=M.gift(s,u.id,friend,+amount,inherit?{relationship,evidence}:null);
    M.save(s);render();
    return open('已提交审批',hint('已冻结 '+num(amount)+' 积分。审批通过后，指定人可通过链接领取。','check'),button('records','查看记录','','subtle')+button('share','分享链接',r.target,'primary'));
   }
   if(a==='cancel-gift'){M.closeGift(s,id,u.id);msg='已撤回，积分已解除冻结';}
   if(a==='receive'){M.receiveGift(s,id,u.id);msg='领取成功，积分已存入账户';}
   if(a==='promo')M.claimPromotion(s,id,u.id);
   if(a==='activity'||a==='confirm-activity'){
    const ref=JSON.parse(id),{t,tier}=M.resolveCouponOffer(s,ref);
    if(a==='activity'&&M.isPoints(t))return open('确认兑换',summary([['优惠券',t.name],['消耗积分',num(tier.points)],['当前可用',num(available(u))]]),button('confirm-activity','确认兑换',id,'primary'));
    M.acquireCoupon(s,ref,u.id,M.isPoints(t)?'积分兑换':'公开领取');}
   if(a==='claim')M.claimCouponEntry(s,id,u.id);
   if(a==='accept'){const w=s.wallet.find(x=>x.uid===u.id&&x.id===id&&x.status==='已发放');if(!w||M.minute(M.couponValidUntil(s,w),true)<M.businessNow())throw Error('该券当前不可领取');w.status='已领取';w.issuedAt??=w.claimed;w.claimed=M.NOW;
    s.couponFlows.unshift({id:M.id(s,'QL'),time:M.NOW,type:'本人确认',coupon:w.id,name:w.name,uid:u.id,task:w.task,activity:w.activity,amount:0,points:0,order:'',entry:'小程序'});
    M.audit(s,w.id,'本人确认领取',u.id);}
   if(a==='code'){const code=val('code').toUpperCase(),r=s.promotionCodes?.find(x=>x.id===code);if(!r)throw Error('券码无效');M.claimPromotion(s,r.batch,u.id,code);}
   if(a==='benefit')B.claim(s,id,u.id,'本人确认兑换');
   if(a==='event'){const e=s.ownEvents.find(x=>x.id===id);if(!s.invitations.some(r=>r.uid===u.id&&r.event===id))B.invite(s,id,[u.id],'小程序消息','本人报名');B.respond(s,s.invitations.find(r=>r.uid===u.id&&r.event===id).id,'已接受','本人确认报名');if(e.entryPoints!==0)M.spend(s,u.id,e.entryPoints??100,'会员活动',id);}
   if(['in','out','retry-exchange'].includes(a)){
    const rec=M.exchange(s,u.id,id,a,a==='retry-exchange'?0:+val('swapQty'),a==='retry-exchange'?id:'');
    msg=rec.status==='成功'?'兑换成功':rec.reason+'，余额未变动';
    if(rec.status==='失败'&&tab()==='points'){
     M.save(s);render();
     return open('互换未完成',hint(esc(msg)),button('swap','重新填写','','subtle')+button('retry-exchange','重试',rec.id,'primary'));
    }
   }
   if(['code','claim','promo','accept'].includes(a))msg='领取成功，已存入我的优惠券';
   M.save(s);close();render(msg);
   if(a==='login'&&params.has('gift'))location.hash='points';
  }catch(e){if(e.name!=='AbortError')notify(e.message,true);}
 });
 window.addEventListener('hashchange',()=>{
  close();flow='全部';document.querySelector('.mobile-content').scrollTop=0;render();
 });
 window.addEventListener('pageshow',e=>{if(e.persisted)render()});render();
})();
