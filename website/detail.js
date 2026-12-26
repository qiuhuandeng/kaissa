(() => {
  const {main,params,icon,select,esc,card}=Site;
  const {products,get,money,choose,onDay,available,selection}=CaissaCatalog;
  const product=get(params.get('id'));
  if(!product){
    main.innerHTML='<section class="web-empty"><h1>该产品已下架或不存在</h1><a class="web-btn" href="products.html">查看全部产品</a></section>';
    return;
  }
  document.title=product.name+' - '+CaissaWebsite.brand.name;
  const list='products.html'+(params.has('filters')?'?'+new URLSearchParams(params.get('filters')):'?type='+product.type);
  const itinerary=product.service?'办理流程':product.type==='研学'?'课程安排':'行程安排';
  const related=products.filter(x=>x!==product&&(x.type===product.type||x.region===product.region||x.direction===product.direction));
  const label=product.type==='邮轮'?'航线':'线路';
  const multi=product.routes.length>1;
  main.innerHTML=`<div class="web-wrap">
    <nav class="web-crumb"><a href="index.html">首页</a> ${icon('next')} <a href="${esc(list)}">产品列表</a> ${icon('next')} ${product.name}</nav>
    <section class="web-product"></section>
    <nav class="web-sections"><a href="#intro">产品亮点</a><a href="#route">${itinerary}</a><a href="#fees">费用说明</a><a href="#notice">预订须知</a>
      <button></button></nav>
    <article class="web-description"></article>
    ${related.length?`<section class="web-section"><header><h2>相关推荐</h2><a href="${esc(list)}">返回产品列表 ${icon('next')}</a></header>
      <div class="web-cards">${related.slice(0,3).map(x=>card(x)).join('')}</div></section>`:''}
  </div>`;
  const area=main.querySelector('.web-product');
  const book=main.querySelector('.web-sections button');
  // 比较不同线路时，切回原线路仍能看到刚才选过的日期和舱型。
  const lastChoice=new Map();
  let current;
  function routeOptions(p){
    if(!multi)return '';
    return `<div class="web-option"><b>选择${label}</b><div class="web-lines" role="group" aria-label="选择${label}">
      ${product.routes.map(r=>{
        const prices=r.options.flatMap(x=>x.dates.filter(d=>d.left).map(d=>d.price));
        const option=r.preferred;
        return `<button data-route="${r.route}" aria-pressed="${p.route===r.route}" ${prices.length?'':'disabled'}>
          <strong>${option.routeName}</strong><small>${option.origin} <span>${prices.length?money(Math.min(...prices))+'起':'已满'}</span></small></button>`;
      }).join('')}</div></div>`;
  }
  function dates(line,p,slot){
    if(!line.days.length)return `<p>${p.notice}</p>`;
    return `<div class="web-option"><b>${p.dateLabel}</b><div class="web-days" role="group" aria-label="${p.dateLabel}">${line.days.map(day=>{
      const options=available(line,day);
      const d=onDay(p,day);
      const text=!options.length?'已满':p.cabin?money(Math.min(...options.map(o=>onDay(o,day).price)))+'起':money(d.price)+' · 余'+d.left+p.stockUnit;
      return `<button data-day="${day}" aria-pressed="${slot?.date===day}" ${options.length?'':'disabled'}>${day}<small>${text}</small></button>`;
    }).join('')}</div></div>`;
  }
  function cabins(line,p,slot,actions){
    return `<section class="web-cabins" aria-label="选择舱型">
      <div class="web-cabin-heading"><h2>选择舱型</h2><span>两人同住一舱 · 每人价格</span></div>
      <div class="web-cabin-grid">${line.options.map(option=>{
        const d=onDay(option,slot.date);
        return `<button data-cabin="${option.cabin}" aria-pressed="${p===option}" ${d?.left?'':'disabled'}>
          <strong>${option.plan}</strong><small>${option.feature}</small>
          <span>${d?.left?`<b>${money(d.price)}</b>余 ${d.left} 席`:d?'已满':'本航次不售'}</span></button>`;
      }).join('')}</div>${actions}</section>`;
  }
  function render(request){
    const next=choose(product,request);
    current=next||choose(product);
    const {line,offer:p,slot}=current;
    select(p,slot);
    const image2=product.featureImage||CaissaCMS.featurePhoto(p);
    const warning=!next?'原线路暂不可选，请核对当前线路。':
      request.schedule&&slot&&request.schedule!==slot.date?'原日期暂不可订，已选 '+slot.date+'，请核对。':
      request.cabin&&request.cabin!==p.cabin?'原舱型本航次不可订，已选'+p.plan+'，请核对。':'';
    const actions=`<div class="web-book">${slot?'<button class="web-btn" data-mobile>'+icon('code')+'小程序预订</button>':''}
      <button class="web-btn outline" data-chat>${icon('support')}在线客服</button></div>`;
    const showCabins=!!(p.cabin&&slot);
    area.innerHTML=`<div class="web-cover"><img src="${p.image}" alt="${p.routeName||p.name}"><span>${p.source} · ${p.type}</span></div>
      <div class="web-offer">
        <small>${p.origin}　 ·　 ${p.duration}　 ·　 <span>产品编号 ${p.code}</span></small>
        <h1>${p.name}</h1>
        <div class="web-tags">${p.tags.map(t=>`<span>${t}</span>`).join('')}</div>
        <p class="web-price" aria-live="polite">${p.service?'服务费':'参考价'} <strong>${slot||p.fee?money(slot?.price??p.fee):'暂不可订'}</strong> /${p.unit}
          ${showCabins?`<span>${p.plan} · 余 ${slot.left} 席</span>`:''}</p>
        ${routeOptions(p)}
        ${!p.cabin&&p.plan!==p.routeName?`<div class="web-option"><b>${p.planLabel}</b>${p.plan}</div>`:''}
        ${dates(line,p,slot)}
        ${warning?`<p class="web-unavailable" role="status">${warning}</p>`:''}
        ${showCabins?'':actions}
      </div>${showCabins?cabins(line,p,slot,actions):''}`;
    book.toggleAttribute('data-mobile',!!slot);
    book.toggleAttribute('data-chat',!slot);
    book.textContent=slot?'小程序预订':'咨询顾问';
    main.querySelector('.web-description').innerHTML=`
      <section id="intro"><h2>产品亮点</h2><p>${p.intro}</p>${image2?`<img loading="lazy" src="${CaissaCMS.picture(image2)}" alt="${p.routeName||p.plan}">`:''}</section>
      <section id="route"><h2>${itinerary}${multi?' · '+p.routeName:''}</h2>${p.itinerary.map(([day,title,text])=>`
        <div class="web-leg"><b>${p.service?'步骤 '+day:'D'+day}</b><div><h3>${title}</h3><p>${text}</p></div></div>`).join('')}</section>
      <section id="fees"><h2>费用说明</h2><p>${p.included}</p></section>
      <section id="notice"><h2>预订须知</h2><p>${p.notice}</p></section>`;
    if(slot){
      lastChoice.set(p.route,selection(p,slot.date));
      for(const key of ['route','cabin','schedule'])params.delete(key);
      for(const [key,value] of Object.entries(selection(p,slot.date)))params.set(key,value);
      history.replaceState(null,'','?'+params+location.hash);
    }
  }
  area.addEventListener('click',e=>{
    const button=e.target.closest('button[data-route],button[data-day],button[data-cabin]');
    if(!button||button.disabled)return;
    const {route,day,cabin}=button.dataset;
    const {offer,slot}=current;
    if(route&&route===offer.route)return;
    if(route)render(lastChoice.get(route)||{route,schedule:slot?.date});
    else render({route:offer.route,schedule:day||slot?.date,cabin:cabin||offer.cabin});
    area.querySelector(`[data-${route?'route':day?'day':'cabin'}][aria-pressed=true]`)?.focus({preventScroll:true});
  });
  render(Object.fromEntries(params));
  if(location.hash==='#consult')main.querySelector('[data-chat]').click();
})();
