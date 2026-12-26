const Site = (() => {
  const {money,best,selection:bookingParams,mobile} = CaissaCatalog;
  const {columns} = CaissaWebsite;
  const params = new URLSearchParams(location.search);
  const page = document.body.dataset.page;
  const main = document.getElementById('site-main');
  const popup = document.getElementById('site-popup');
  const paths = {
    phone:'M7 3H4a1 1 0 0 0-1 1c0 9 8 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a16 16 0 0 1-7-7l2-2z',
    mobile:'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1ZM11 19h2',
    next:'m9 5 7 7-7 7', prev:'m15 5-7 7 7 7', arrow:'M3 12h18m-7-7 7 7-7 7',
    location:'M19 10a7 7 0 1 0-14 0q0 4 7 11 7-7 7-11ZM9.5 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0Z',
    plane:'m2 13 8 1 9-10c3-3 5 0 2 3l-6 6-1 8-2 1-1-7-5 3-2 2-2-1 1-3z M10 13 4 7l2-1 8 3',
    calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
    home:'M2 10 12 3l10 7H2Zm3 1v7m5-7v7m4-7v7m5-7v7M2 21h20',
    medal:'M5 9a7 7 0 1 0 14 0A7 7 0 1 0 5 9Zm3 6-3 7 5-2 2 2 2-2 5 2-3-7M9 9l2 2 4-4',
    diamond:'M2 9 6 4h12l4 5-10 12L2 9Zm0 0h20M8 9l4 12 4-12-4-5z',
    ship:'M3 17l-1-5 10-4 10 4-1 5M5 10V5h14v5M10 5V2h4v3m-2 3v9M2 20q2 2 5 0 2 2 5 0 2 2 5 0 2 2 5 0',
    pen:'M4 3h10M3 3v18h16v-9M7 8h4M7 12h2m1 5 1-4L21 3l2 2-10 11z',
    passport:'M4 3h15v18H4zM8 10a3.5 3.5 0 1 0 7 0 3.5 3.5 0 0 0-7 0ZM8 17h7M8 10h7m-3-3v6',
    world:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0Zm0 0h20M12 2q-9 10 0 20 9-10 0-20Z',
    code:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M2 12h20',
    support:'M3 13v-2a9 9 0 0 1 18 0v5a5 5 0 0 1-5 5h-3M3 11h4v6H4a1 1 0 0 1-1-1zm18 0h-4v6h3M11 21h2',
    top:'M12 21V4m-8 8 8-8 8 8',close:'m5 5 14 14M5 19 19 5',search:'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0Zm12 5 6 6'
  };
  const icon = key => `<svg aria-hidden="true" class="web-icon" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
  const {pages,brand,contact,nav,news}=CaissaWebsite;
  const {picture,enabled,productURL,preview,esc}=CaissaCMS;
  const name=brand.name;
  const links=position=>pages.filter(r=>r[position]).map(r=>({title:r.title,path:r.id+'.html'}));
  const logo=`<a class="web-logo" href="index.html"><img src="${picture(brand.image)}" alt="${esc(name)}"></a>`;
  const current=page==='index'?'index.html':columns[page]?page+'.html':'products.html'+(params.has('direction')?'?direction='+params.get('direction'):'');
  const link=({title,path})=>`<a href="${esc(path)}" ${current===path?'aria-current="page"':''}>${esc(title)}</a>`;
  document.getElementById('site-header').innerHTML=`
    <div class="web-wrap">
      <div class="web-brand">${logo}<span class="web-stock">${esc(brand.stock)}</span>
        <button data-mobile>${icon('mobile')}手机端</button>
        <a class="web-hotline" href="contact.html#hotline">${icon('phone')}${esc(contact.phone)} <small>${esc(contact.hours)}</small></a>
      </div>
      <nav aria-label="主导航">${[...nav.links.filter(enabled),...links('header')].map(link).join('')}</nav>
    </div>`;
  const foot=links('footer');
  document.getElementById('site-footer').innerHTML=`<div class="web-wrap"><div>${logo}<nav>${[
    ...foot.filter(i=>!links('header').some(h=>h.path===i.path)),...nav.links.filter(i=>i.path==='products.html'&&enabled(i)),
    ...foot.filter(i=>links('header').some(h=>h.path===i.path))
  ].map(link).join('')}</nav></div>
    <p>${[brand.copyright,brand.icp,brand.license].map(esc).join('　')}</p></div>`;
  document.getElementById('site-actions').innerHTML = `<button data-mobile aria-label="小程序">${icon('code')}</button>
    <button data-chat aria-label="在线客服">${icon('support')}</button><button data-top aria-label="返回顶部">${icon('top')}</button>`;
  function story(r){
    return `<a class="web-news" href="${esc(productURL(r))}"><img loading="lazy" src="${picture(r.image)}" alt="${esc(r.title)}">
      <div><h2>${esc(r.title)}</h2><p>${esc(r.text)}</p><span>${esc(r.action)} ${icon('arrow')}</span></div></a>`;
  }
  const column=pages.find(r=>r.id===page);
  if(column){
    const hero=main.querySelector('.web-column-hero');
    hero.querySelector('h1').textContent=column.title;
    hero.querySelector('p').textContent=column.deck;
    hero.querySelector('img').src=picture(column.image);
    main.querySelector('.web-crumb').lastChild.textContent=' / '+column.title;
    document.title=column.title+' - '+name;
    if(page==='news'){
      main.querySelector('.web-column-body').innerHTML=news.map(story).join('')||'<p>暂无动态</p>';
    }else{
      const nodes=main.querySelectorAll(':is(.web-column-grid,.web-column-body,.web-column-action) :is(h2,p,summary):not(#hotline *)');
      column.copy.forEach(([,text],i)=>{if(nodes[i])nodes[i].textContent=text;});
    }
    if(page==='contact'){
      main.querySelector('#hotline strong').textContent=contact.phone;
      main.querySelector('#hotline p').textContent='服务时间　'+contact.hours;
    }
  }
  if(page==='index')document.title=name+'官网';
  if(page==='products')document.title='旅游产品 - '+name;
  if(page==='detail')document.title='产品详情 - '+name;
  if(preview){
    document.body.insertAdjacentHTML('beforeend','<aside class="web-preview-mark">官网草稿预览</aside>');
    // 草稿只跟随官网内的浏览，不能污染独立打开的正式入口或小程序地址。
    document.addEventListener('click',e=>{
      const a=e.target.closest('a[href]');
      if(!a||!/^([a-z]+)\.html/.test(a.getAttribute('href')))return;
      const url=new URL(a.href);
      url.searchParams.set('preview','draft');
      a.href=url.pathname.split('/').pop()+url.search+url.hash;
    },true);
    document.addEventListener('submit',e=>{
      if(!e.target.querySelector('[name=preview]'))e.target.insertAdjacentHTML('beforeend','<input type="hidden" name="preview" value="draft">');
    },true);
  }
  function show(title,content,kind) {
    popup.className = 'web-'+kind;
    popup.innerHTML = `<header><strong id="site-popup-name">${title}</strong><button aria-label="关闭" data-close>${icon('close')}</button></header>${content}`;
    popup.showModal();
  }
  let selection;
  const select = (product, slot) => {selection = {product,slot};};
  function openMobile() {
    const {product:p,slot} = selection || {};
    const active = p && slot;
    const path = active ? mobile(p,slot.date) : '../client/index.html';
    const prompt = active ? '打开小程序预订' : '打开小程序';
    const href = new URL(path,location.href).href;
    const qr = qrcode(0,'M');
    qr.addData(href);
    qr.make();
    show(active?'小程序预订':esc(name)+'小程序',`<div class="web-mobile-body">
      ${active?`<strong>${p.name}</strong><p>${slot.date} · ${p.choice} · ${money(slot.price)}/${p.unit}</p>`:''}
      <a href="${esc(path)}" target="_blank" rel="noopener" aria-label="${prompt}">
        <img alt="${esc(active?p.name:name)}二维码" src="${qr.createDataURL(5)}">
      </a>
      <p>${prompt}</p></div>`,'mobile');
  }
  function storeCard({id,name,address,phone}) {
    return `<article><a href="stores.html?store=${id}">
      <h3>${esc(name)}${icon('next')}</h3><span>${icon('phone')}${esc(phone)}</span>
      <span>${icon('location')}${esc(address)}</span></a></article>`;
  }
  function openChat(topic) {
    const {product,slot}=selection||{};
    const shop=page==='stores' && CaissaWebsite.stores.find(s=>s.id===params.get('store'));
    const subject=topic || shop?.name || (product && [product.name,product.choice,slot?.date].filter(Boolean).join(' · ')) || columns[page] || '旅游咨询';
    const options = product ? ['费用包含什么','预订须知',slot?'日期和余位':'如何办理'] :
      shop ? ['门店地址','门店电话','如何预订'] : ['如何预订','查找门店','服务时间'];
    const greeting = product ? contact.productGreeting :
      (topic?'您好，请告诉我您的'+topic.replace(/咨询$/,'')+'需求。':contact.greeting);
    show('在线客服',`<div class="web-chat-info"><strong>${esc(subject)}</strong><small>本地模拟对话，消息仅在本页显示</small></div>
      <div class="web-messages" role="log" aria-label="咨询记录"></div>
      <div class="web-questions">${options.map(q=>`<button>${q}</button>`).join('')}</div>
      <form class="web-chat-form"><input type="text" aria-label="咨询内容" autocomplete="off" placeholder="请输入您的问题"><button class="web-btn">发送</button></form>`,'chat');
    const log=popup.querySelector('.web-messages');
    const input=popup.querySelector('input');
    function message(text,visitor=false){
      const row=document.createElement('p');
      row.className=visitor?'web-question':'web-answer';
      row.textContent=text;
      log.append(row);
      log.scrollTop=log.scrollHeight;
    }
    function answer(q){
      if(shop && /地址|位置|电话|营业|到店/.test(q))return shop.name+'位于'+shop.address+'，联系电话 '+shop.phone+'。到店前请先确认接待时间。';
      if(/电话|热线|时间段|营业|服务时间/.test(q))return '咨询热线 '+contact.phone+'，服务时间为 '+contact.hours+'。';
      if(/门店|地址|位置/.test(q))return '可在全国门店按城市、店名或地址查询。到店前请核对门店电话与地址。';
      if(product){
        if(/费用|价格|多少钱|报价/.test(q))return money(slot?.price??product.fee)+' / '+product.unit+'。'+product.included;
        if(/须知|材料|注意|办理|退改/.test(q))return product.notice;
        if(/行程|安排|路线/.test(q))return product.itinerary.map(([,name])=>name).join(' → ');
        if(!slot)return '这项服务由顾问受理。'+product.notice;
        if(/日期|余位|出发|名额|哪天/.test(q))return product.dates.filter(d=>d.left).map(d=>d.date+' 余 '+d.left+' '+product.stockUnit).join('，')+'。';
        return '您已选择 '+slot.date+' 的'+product.choice+'。关闭咨询后可点击“小程序预订”，核对人数与费用。';
      }
      if(/会议|会展|参展/.test(subject))return '请准备活动城市、日期、人数、会场和用车需求，便于顾问安排会场、住宿和接送。';
      if(/加入|岗位|招聘/.test(subject))return '请在“加入凯撒”查看岗位方向和工作内容。具体招聘安排可向当地门店咨询。';
      if(/定制|海外/.test(subject))return '可先确定目的地、出发城市、人数、日期和预算，再与顾问核对交通和住宿偏好。';
      return '请在“全部产品”搜索目的地，查看详情并选择日期，再点“小程序预订”。如仅显示在线客服，请联系门店办理。';
    }
    function ask(question){
      const q=question.trim();
      if(!q)return;
      message(q,true);
      message(answer(q));
      if(/门店|地址|位置/.test(q)){
        const a=document.createElement('a');
        a.href='stores.html';a.textContent='查看全国门店';
        log.lastElementChild.append(a);log.scrollTop=log.scrollHeight;
      }
    }
    message(greeting);
    popup.querySelectorAll('.web-questions button').forEach(btn=>btn.onclick=()=>ask(btn.textContent));
    popup.querySelector('form').onsubmit=e=>{e.preventDefault();ask(input.value);input.value='';input.focus();};
  }
  popup.addEventListener('close',()=>popup.replaceChildren());
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(b?.hasAttribute('data-mobile'))openMobile();
    if(b?.hasAttribute('data-chat'))openChat(b.dataset.chat);
    if(b?.hasAttribute('data-top'))window.scrollTo({top:0,behavior:'smooth'});
    if(b?.hasAttribute('data-close')||e.target===popup)popup.close();
  });
  function card(product,match=best(product),back='') {
    if(!match)return '';
    const {offer:p,slot}=match;
    const lineCount=product.routes.length;
    const query=new URLSearchParams({id:p.id,...(slot&&bookingParams(p,slot.date))});
    if(back)query.set('filters',back);
    return `<a class="web-card" href="detail.html?${esc(query)}">
      <div><img src="${picture(product.cardImage||p.image)}" alt="${p.name}"><small>${p.type}${lineCount>1?' · '+lineCount+'条'+(p.type==='邮轮'?'航线':'线路'):''}</small></div>
      <section><h3>[${p.origin}] ${p.name}</h3>
      ${product.summary?`<p class="web-card-choice">${esc(product.summary)}</p>`: ''}
      ${lineCount>1?`<p class="web-card-choice">${p.choice}</p>`:''}
      <div class="web-tags">${p.tags.map(t=>`<span>${t}</span>`).join('')}</div>
      <footer><span>${slot?slot.date.slice(5)+' '+p.dateLabel.slice(0,2):'顾问办理'}</span>
      <span><b>${money(slot?.price??p.fee)}</b> /${p.unit}${slot?'起':''}</span></footer></section></a>`;
  }
  return {main,params,icon,esc,select,card,storeCard,story};
})();
