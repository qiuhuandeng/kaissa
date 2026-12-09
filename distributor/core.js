(() => {
  'use strict';
  const D = window.Dist;
  const U = window.UI;
  const {page,params,$,esc,url,icon,logo,image,avatar,link,btn,badge,section,subhead,field,area,select,kv,tabs,empty,actionBar,shell,toast,sheet,closeSheet,onAction,copy,shareNative,download,qr,pick,shareURL,payURL,dateLabel}=U;
  const {s,money}=D;
  const pid = params.get('p');
  const cid = params.get('c') || '';
  const p = pid ? D.product(pid) : D.catalog[0];
  const ordersLink = url('orders');
  const productURL = (product=p,extra={}) => url('product-detail',{p:product.id,c:cid,...extra});
  const bookingURL = (product=p,extra={}) => url('booking',{p:product.id,c:cid,...extra});
  const orderURL = o => url('order-detail',{id:o.id});
  const signURL = o => url('contract-sign',{id:o.id});
  const statusTone = status => ({'待付款':'orange','待确认':'orange','已确认':'blue','待出行':'blue','出行中':'green','已完成':'green','售后中':'orange'}[status] || '');
  const serviceNames = extras => D.services.filter(service=>extras?.includes(service.id)).map(service=>service.name).join('、');
  const pageOrder = fallback => params.has('id') ? D.order(params.get('id')) : s.orders.find(fallback || (()=>true));
  const optionList = (name,values,cur,label) => '<select name="'+name+'" aria-label="'+label+'">'+values.map(v=>'<option'+(cur===v?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
  const missing = (title='暂未找到该记录',back='products') => shell(empty(title,'可返回列表选择其他记录','search'),{title,back:url(back)});
  const orderPay = (o,action='copy-payment') => btn('分享支付链接',action,'btn primary','share','data-id="'+esc(o.id)+'"');
  const personTag = '<span class="level">◆ '+esc(s.profile.level)+'</span>';
  const maskPhone = phone => (phone || '').replace(/^(\d{3})\d{4}(\d{4})$/,'$1****$2') || '未留电话';
  const showCopyPayment = o => {
    const address = payURL(o);
    sheet('客户付款入口','<div class="qr-panel"><img src="'+qr(address,4)+'" alt="付款入口二维码"><strong>'+money(o.total)+'</strong><p>'+esc(o.id)+'</p></div><input class="link-box" readonly aria-label="支付链接" value="'+esc(address)+'">'+
      '<div class="button-stack">'+btn('复制支付链接','copy-pay-url','btn primary','link','data-id="'+o.id+'"')+link('打开客户付款页',address,'btn secondary','external')+'</div>');
  };

  function login() {
    let phoneMode=false, binding=false, sent=false, phone=s.profile.phone;
    function render() {
      shell('<div class="login-cover">'+image('winter')+'<div class="login-shade"></div><div class="login-brand"><span class="brand-mark">'+logo+'</span><strong>凯撒旅业</strong></div><div class="login-title"><h1>旅行社分销商</h1><p>选品、推广与代客下单</p></div></div>'+
        '<div class="login-body"><h2>'+ (binding?'绑定分销企业':phoneMode?'手机号登录':'欢迎登录')+'</h2>'+
        (binding?'<p>输入企业提供的邀请码，绑定后即可使用。</p>'+field('企业邀请码','invite','CAISSA2026','输入企业邀请码')+btn('扫码录入邀请码','scan-invite','btn secondary','scan')+btn('确认绑定','bind'):
          phoneMode?field('手机号','phone',phone,'输入手机号','tel')+'<div class="form-inline">'+field('验证码','code','123456','输入 6 位验证码','text','inputmode="numeric"')+btn(sent?'重新获取':'获取验证码','sms','btn secondary')+'</div>'+btn('登录','phone-login')+btn('切换微信登录','toggle-login','btn text-btn'):
          '<p>登录后可查看企业授权的旅游产品。</p>'+btn('微信一键登录','wechat','btn wechat','chat')+btn('手机号验证码登录','toggle-login','btn secondary','phone'))+
        '<small class="login-demo">原型体验 · 微信与短信使用演示账号</small></div>',{cls:'login-device'});
    }
    function enter(){
      s.profile.phone=phone || s.profile.phone;
      D.save();
      if (!s.bound) {binding=true;render();return;}
      s.signedIn=true;D.save();
      location.href=url(s.completedProfile?'home':'profile-setup');
    }
    render();
    onAction({
      'toggle-login':()=>{phoneMode=!phoneMode;render();}, wechat:enter,
      sms:()=>{phone=pick('phone');sent=true;render();toast('演示验证码为 123456');},
      'phone-login':()=>{phone=pick('phone');enter();},
      'scan-invite':()=>{$('[name=invite]').value='CAISSA2026';toast('已读取演示企业邀请码');},
      bind:()=>{const code=pick('invite');if(code && code.toUpperCase()!=='CAISSA2026'){toast('未找到该企业，请核对邀请码。');return;}s.bound=true;s.signedIn=true;D.save();location.href=url(s.completedProfile?'home':'profile-setup');}
    });
  }
  function hot(p) {
    return '<a class="hot-card" href="'+productURL(p)+'"><div class="hot-img">'+image(p.image,p.to)+badge(p.type)+'</div><div class="hot-body"><strong>'+esc(p.title)+'</strong><div class="hot-prices"><span><small>底价</small> '+money(p.cost)+'</span><del>'+money(p.retail)+'</del></div><small class="commission">预估佣金 '+money(D.price(p,1,0,[],p.minimum-p.cost).commission)+'</small></div></a>';
  }
  function performance() {
    const month=D.nowISO().slice(0,7);
    const extra=s.orders.filter(o=>o.created.startsWith(month) && o.paid && !o.sample);
    return {amount:128560+extra.reduce((n,o)=>n+o.total,0),commission:8640+extra.reduce((n,o)=>n+D.commission(o),0),count:26+extra.length};
  }
  function performanceCard() {
    const perf=performance();
    return '<a href="'+url('me',{view:'performance'})+'" class="performance"><div class="performance-head"><span>'+icon('calendar',15)+' 本月业绩</span><strong>查看明细 '+icon('next',14)+'</strong></div><div class="grid grid-cols-3"><div><b>'+money(perf.amount)+'</b><small>成交金额</small></div><div><b>'+money(perf.commission)+'</b><small>佣金</small></div><div><b>'+perf.count+'</b><small>订单数</small></div></div></a>';
  }
  function campaignCard(a) {
    return '<a href="'+url('activity-detail',{a:a.id})+'" class="campaign">'+image(a.image,'')+'<div class="campaign-shade"></div><div class="campaign-copy">'+badge(a.type)+'<strong>'+esc(a.title)+'</strong><span>'+esc(a.sub)+'</span><small>'+esc(a.period)+' '+icon('next',12)+'</small></div></a>';
  }
  function home() {
    const actions = [['代客下单','order','products?mode=booking','blue'],['我的客户','people','customers','indigo'],['素材库','image','materials','teal'],['营销活动','gift','activities','orange'],['合同签署','sign','contracts-pending','purple'],['扫码选品','scan','','sky']];
    const activeCampaigns=D.activities.filter(a=>a.ongoing);
    const shortcuts=actions.map(([label,ico,route,color]) => {
      const contents='<span class="shortcut-icon '+color+'">'+icon(ico,22)+'</span><span>'+label+'</span>';
      return route?'<a href="'+route.replace(/\?(.+)/,'.html?$1')+(route.includes('?')?'':'.html')+'">'+contents+'</a>':'<button type="button" data-act="scan">'+contents+'</button>';
    }).join('');
    shell('<header class="identity"><a href="'+url('me')+'" class="person">'+avatar()+'<span><small>凯撒旅业 · 分销工作台</small><span class="person-name">'+esc(s.profile.name)+' '+personTag+'</span></span></a><a class="icon-button message-bell" aria-label="消息中心" href="'+url('messages')+'">'+icon('bell',22)+(s.readMessages.length<6?'<i></i>':'')+'</a></header>'+
      performanceCard()+'<section class="shortcuts grid grid-cols-3" aria-label="快捷功能">'+shortcuts+'</section>'+
      subhead('营销活动',link('全部活动',url('activities'),'text-link',''))+'<div id="campaign">'+campaignCard(activeCampaigns[0])+'</div><div class="carousel-dots" aria-label="切换活动">'+activeCampaigns.map((a,i)=>btn('','slide','dot'+(i===0?' active':''),'','aria-label="'+a.title+'" data-index="'+i+'" aria-pressed="'+(i===0)+'"')).join('')+'</div>'+
      subhead('热销产品',link('选看全部',url('products'),'text-link'))+'<div class="hot-rail flex gap-3">'+D.catalog.slice(0,5).map(hot).join('')+'</div>',{main:'home',cls:'home-screen'});
    onAction({
      scan:()=>sheet('扫码选品','<div class="qr-panel"><span class="success-icon">'+icon('scan',36)+'</span><p>输入线路编码，或从二维码读取产品信息。</p></div>'+field('线路编码','scan-id','dali','例如 dali')+btn('打开产品','scan-open')+btn('演示扫码','demo-scan','btn secondary')),
      'demo-scan':()=>{$('[name=scan-id]').value='japan';toast('已读取产品二维码');},
      'scan-open':()=>{const value=pick('scan-id');let id=value;try {id=new URL(value).searchParams.get('p')||value;}catch{}const item=D.product(id);if(item) location.href=productURL(item);else toast('未找到该线路，请核对编码');},
      slide:b=>{$('#campaign').innerHTML=campaignCard(activeCampaigns[Number(b.dataset.index)]);document.querySelectorAll('.dot').forEach(dot=>{dot.classList.toggle('active',dot===b);dot.setAttribute('aria-pressed',String(dot===b));});}
    });
  }
  function productCard(item, mode='', customerId=cid) {
    const available=item.dates.some(d=>D.stockFor(item,d)>0);
    const amount=D.price(item,1,0,[],item.minimum-item.cost).commission;
    const to=mode==='booking' && available?bookingURL(item,{c:customerId}):productURL(item,{c:customerId});
    return '<a class="product-card" href="'+to+'"><div class="product-thumb">'+image(item.image,item.to)+badge(available?'有位':'售罄',available?'green':'muted-badge')+'</div>'+
      '<div class="product-copy"><strong>'+esc(item.title)+'</strong><p>'+icon('pin',13)+esc(item.from)+' → '+esc(item.to)+' · '+item.days+'天</p><div><small>我的底价</small> <b>'+money(item.cost)+'</b> <del>'+money(item.retail)+'</del></div><span class="commission">预估佣金 '+money(amount)+'</span></div>'+icon('next',15)+'</a>';
  }
  const types=['全部','跟团游','自由行','当地玩乐','机票酒店','签证'];
  function products() {
    const campaign=D.activities.find(a=>a.id===params.get('a'));
    const customer=D.customer(cid);
    const booking=params.get('mode')==='booking';
    const filters={keyword:params.get('q')||'',type:'全部',to:'全部目的地',month:'全部月份'};
    const title=booking?'选择下单产品':campaign?'活动适用产品':'产品中心';
    const list = () => {
      const results=D.catalog.filter(item=>
        (!campaign || campaign.products.includes(item.id))&&
        (filters.type==='全部'||filters.type===item.type)&&
        (filters.to==='全部目的地'||filters.to===item.to)&&
        (filters.month==='全部月份'||item.dates.some(date=>date.startsWith(filters.month)))&&
        [item.title,item.from,item.to,item.id].join(' ').toLowerCase().includes(filters.keyword.toLowerCase()));
      $('#product-count').textContent=results.length+' 个产品';
      $('#product-results').innerHTML=results.length?results.map(item=>productCard(item,booking?'booking':'')).join(''):empty('未找到符合条件的产品','试试更换关键词或清除筛选','search')+btn('清除筛选','clear-filter','btn secondary');
    };
    function render(){
      const destinations=['全部目的地',...new Set(D.catalog.map(item=>item.to))];
      const months=['全部月份',...new Set(D.catalog.flatMap(item=>item.dates.map(d=>d.slice(0,7))))].sort((a,b)=>a==='全部月份'?-1:b==='全部月份'?1:a.localeCompare(b));
      shell('<div class="filter-card"><label class="searchbox">'+icon('search',18)+'<input name="keyword" placeholder="搜索目的地、线路名称" aria-label="搜索产品" value="'+esc(filters.keyword)+'"></label>'+
        '<div class="filter-row">'+optionList('dest',destinations,filters.to,'目的地')+optionList('month',months,filters.month,'出发月份')+optionList('kind',types,filters.type,'产品类型')+'</div>'+
        '<div id="product-tabs">'+tabs(types,filters.type,'type')+'</div></div>'+
        (customer?'<div class="inline-note">正在为 <b>'+esc(customer.name)+'</b> 选品，分享链接会关联此客户。</div>':'')+
        '<div class="result-count" id="product-count"></div><div class="stack" id="product-results"></div>',
        {title,back:campaign?url('activity-detail',{a:campaign.id}):booking||customer?url(customer?'customers':'home',{id:customer?.id}):'',main:!campaign&&!booking&&!customer?'products':''});
      const tabBox=$('#product-tabs');
      const updateType=()=>{tabBox.innerHTML=tabs(types,filters.type,'type');tabBox.querySelector('.active').scrollIntoView({block:'nearest',inline:'nearest'});};
      $('[name=keyword]').addEventListener('input',e=>{filters.keyword=e.target.value.trim();list();});
      $('[name=dest]').addEventListener('change',e=>{filters.to=e.target.value;list();});
      $('[name=month]').addEventListener('change',e=>{filters.month=e.target.value;list();});
      $('[name=kind]').addEventListener('change',e=>{filters.type=e.target.value;updateType();list();});
      list();
    }
    render();
    onAction({type:b=>{filters.type=types[Number(b.dataset.index)];$('[name=kind]').value=filters.type;$('#product-tabs').innerHTML=tabs(types,filters.type,'type');$('#product-tabs .active').scrollIntoView({block:'nearest',inline:'nearest'});list();},
      'clear-filter':()=>{Object.assign(filters,{keyword:'',type:'全部',to:'全部目的地',month:'全部月份'});render();}});
  }
  function shareOptions() {
    return '<div class="share-actions grid grid-cols-3">'+[
      ['小程序卡片','chat','preview-card','green'],['产品海报','image','make-poster','orange'],['复制短链和文案','link','copy-product','blue']
    ].map(([label,ico,key,color])=>'<button type="button" data-act="'+key+'"><span class="shortcut-icon '+color+'">'+icon(ico,24)+'</span>'+label+'</button>').join('')+'</div><p class="muted share-note">分享链接含销售归因，有效期 30 天。</p>';
  }
  function productCopy(p) { return p.title+'｜'+p.feature+'｜建议零售价 '+money(p.retail)+' 起'; }
  function shareHandlers() {
    return {
      'preview-card':()=>sheet('小程序卡片预览','<div class="share-preview">'+image(p.image,p.to)+'<h3>'+esc(p.title)+'</h3><p>'+esc(p.feature)+'</p><span>凯撒旅业 · 旅行产品</span></div><div class="button-stack">'+btn('分享给微信好友或群','native-product','btn primary','chat')+link('打开游客预览',shareURL(p,cid),'btn secondary','external')+'</div>'),
      'make-poster':()=>{location.href=url('poster',{p:p.id,c:cid});},
      'copy-product':()=>copy(productCopy(p)+'\n'+shareURL(p,cid),'已复制产品链接和文案'),
      'native-product':()=>shareNative(p.title,productCopy(p),shareURL(p,cid))
    };
  }
  function productDetail(onlyShare=false) {
    if (!p) return missing('产品暂不可售');
    let date=params.get('date') || D.defaultDate(p), slide=0, month=date.slice(0,7);
    const guest=params.get('view')==='guest';
    const visitor=guest && params.get('ref')?D.recordShare(p.id,params.get('ref'),U.visitId(),cid):null;
    const seller=D.sellers[params.get('ref')] || D.sellers.S1001;
    const photos=[p.image,...(p.id==='dali'?['winter']:[]),...(p.id==='sanya'?['vietnam']:[])];
    const details=p.stops.map((stop,i)=>'<details '+(i===0?' open':'')+'><summary><b>第 '+(i+1)+' 天</b><span>'+esc(stop)+'</span>'+icon('down',16)+'</summary><p>'+esc(stop)+'。当天具体安排以出团资料为准。</p></details>').join('');
    const photo = () => image(photos[slide],p.to)+'<span class="photo-count">'+(slide+1)+' / '+photos.length+'</span>'+(photos.length>1?btn('','next-photo','icon-button photo-next','next','aria-label="下一张产品图"'):'');
    const price = () => {
      const c=D.price(p,1,0,[],p.minimum-p.cost);
      return guest ? '<div class="detail-price"><div><small>建议零售价</small><strong>'+money(p.retail)+'<small> 起</small></strong></div></div>':
        '<div class="detail-price"><div><small>我的底价 / 成人</small><strong>'+money(p.cost)+'</strong></div><div><small>建议零售价</small><del>'+money(p.retail)+'</del></div><div><small>预估佣金</small><b>'+money(c.commission)+'</b></div></div>';
    };
    const months=[...new Set(p.dates.map(d=>d.slice(0,7)))];
    function dayChoices() {
      return '<div class="calendar-month">'+optionList('calendar-month',months,month,'团期月份')+'<span>选择出发日</span></div><div class="date-options">'+p.dates.filter(d=>d.startsWith(month)).map(d=>{
        const n=D.stockFor(p,d);
        return '<button type="button" data-act="date" data-date="'+d+'" aria-pressed="'+(date===d)+'" class="'+(date===d?'selected':'')+'" '+(!n?'disabled':'')+'><b>'+dateLabel(d)+'</b><small>'+(n?'余 '+n+' 位':'已满')+'</small></button>';
      }).join('')+'</div>';
    }
    function foot(){
      if (guest) return actionBar(btn('咨询 '+seller,'consult','btn primary','chat'));
      const stock=D.stockFor(p,date);
      return actionBar(btn('','favorite','btn square'+(s.favorites.includes(p.id)?' liked':''),'heart','aria-label="'+(s.favorites.includes(p.id)?'取消收藏':'收藏')+'"'),
        stock?link('代客下单',bookingURL(p,{date}),'btn secondary'):btn('暂无库存','no-stock','btn secondary','','disabled'),btn('分享','share','btn orange-btn','share'));
    }
    shell('<div class="product-hero" id="product-hero">'+photo()+'</div><div class="panel item-summary">'+badge(p.type,'blue')+'<h1>'+esc(p.title)+'</h1><p class="muted">'+esc(p.from)+'出发 · '+p.days+'天</p>'+price()+'</div>'+
      section('出发日期','<div id="dates">'+dayChoices()+'</div>')+section('核心卖点','<div class="feature-tags">'+p.feature.split(' · ').map(t=>badge(t,'blue')).join('')+'</div>')+
      section('行程安排','<div class="itinerary">'+details+'</div>')+
      section('费用说明','<p><b>费用包含</b> '+(p.type==='签证'?'签证代办及资料审核':'行程列明的住宿、交通及游览项目')+'。</p><p><b>费用不含</b> 个人消费、可选服务及行程外项目。</p>')+
      section('预订须知','<p>出行前请核对证件有效期和出发地点。名额及实际确认以订单为准。</p>')+
      section('签约文件',btn('预览旅游合同','preview-file','btn secondary','sign')),
      {title:guest?'旅行产品':onlyShare?'分享面板':'产品详情',back:guest?'':url('products',{c:cid}),foot:foot(),cls:'detail-screen'});
    function refreshFoot(){ $('.action-bar').outerHTML=foot(); }
    $('#dates').addEventListener('change',e=>{if(e.target.name==='calendar-month'){month=e.target.value;$('#dates').innerHTML=dayChoices();}});
    function openShare(){sheet('分享产品',shareOptions());}
    if(onlyShare) openShare();
    onAction({...shareHandlers(),
      'next-photo':()=>{slide=(slide+1)%photos.length;$('#product-hero').innerHTML=photo();},
      date:b=>{date=b.dataset.date;$('#dates').innerHTML=dayChoices();refreshFoot();},
      favorite:()=>{const found=s.favorites.includes(p.id);s.favorites=found?s.favorites.filter(id=>id!==p.id):[...s.favorites,p.id];D.save();refreshFoot();toast(found?'已移除收藏':'已收藏产品');},
      share:openShare,
      'preview-file':()=>sheet('签约文件预览','<div class="contract-paper">'+contractText(p)+'</div>'),
      consult:()=>sheet('咨询 '+seller,field('称呼','visitor-name',visitor?.fullName || '张雨桐','输入姓名')+field('联系电话','visitor-phone',visitor?.phone || '13800138021','输入手机号','tel')+area('出行需求','visitor-note','想了解 '+p.title+' 的出发安排。','填写出行需求')+btn('提交咨询','send-consult')),
      'send-consult':()=>{const person=visitor || D.upsertCustomer(pick('visitor-name'),pick('visitor-phone'),'分享访客');const name=pick('visitor-name');Object.assign(person,{name:D.mask(name),fullName:name,phone:pick('visitor-phone')});person.follow.unshift({date:D.nowISO().slice(0,10),text:'游客咨询 · '+pick('visitor-note')});s.consultations.unshift({pid:p.id,cid:person.id,salesId:params.get('ref')||'S1001'});D.save();sheet('咨询已提交','<div class="result-box"><span class="success-icon">'+icon('check',28)+'</span><h2>已登记出行需求</h2><p>'+esc(seller)+' 可在客户页查看此次咨询。</p></div><div class="button-stack">'+link('查看销售侧客户记录',url('customers',{id:person.id}),'btn secondary')+btn('返回产品','close-sheet','btn primary')+'</div>');}
    });
  }

  function contractText(item,order=null) {
    return '<h3>团队境内／出境旅游合同</h3><p>旅行社：'+esc(s.profile.company)+'</p><p>游客：'+esc(order?.travelers?.map(t=>t.name).join('、') || '以订单为准')+'</p><p>产品：'+esc(item.title)+'</p><p>出发日期：'+esc(order?.date || '以订单为准')+'</p>'+
      (order?'<p>订单编号：'+esc(order.id)+' · 费用 '+money(order.total)+'</p>':'')+
      ['合同范围：双方以本合同、订单明细及行程附件为依据。旅游服务范围、收费项目和服务标准以双方确认的版本为准。','费用支付：游客按确认订单支付费用，旅行社应提供对应付款记录。游客自愿购买的服务以明细列示。','出行资料：游客应提供准确的证件、健康信息及联系资料，按出团通知的地点和时间集合。','行程调整：发生不可抗力或履约变更时，旅行社应及时通知游客并说明替代安排。','退出和退费：游客申请变更或取消后，旅行社根据合同约定及实际支出核算应退费用。','争议处理：双方可协商处理，也可以依法申请调解或向有管辖权的法院提起诉讼。'].map((t,i)=>'<h4>第 '+(i+1)+' 条</h4><p>'+t+'</p>').join('')+
      '<strong>合同正文与行程附件阅读完毕</strong>';
  }
  window.Core = {productCard,campaignCard,performanceCard,performance,orderURL,signURL,statusTone,contractText,maskPhone,missing,showCopyPayment,orderPay,serviceNames};

  if (page==='login') login();
  if (page==='home') home();
  if (page==='products') products();
  if (page==='product-detail') productDetail();
  if (page==='share') productDetail(true);
})();
