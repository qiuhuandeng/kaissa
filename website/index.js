(() => {
  const {main,icon,card,storeCard,esc,story,params}=Site;
  const previewIndex=rows=>CaissaCMS.preview?Math.max(0,rows.findIndex(r=>r.id===params.get('show'))):0;
  const {get,types}=CaissaCatalog;
  const {slides,tiles,themes,groups,stores,news,partners,layout,columns}=CaissaWebsite;
  const {picture,enabled,listURL,productURL}=CaissaCMS;
  const shops=stores.filter(r=>r.home);
  const stories=news.filter(r=>r.home);
  const controls=slides.length>1?`<button class="web-prev" aria-label="上一张">${icon('prev')}</button>
    <button class="web-next" aria-label="下一张">${icon('next')}</button>`:'';
  const sections={
    themes: themes.length&&[themes.length>4?`<button aria-label="上一组主题">${icon('prev')}</button><button aria-label="下一组主题">${icon('next')}</button>`:'','<div class="web-track"></div>'],
    groups:groups.length&&[`<div class="web-groups">${groups.map((r,i)=>`<button data-group="${i}">${esc(r.title)}</button>`).join('')}</div>`,
      `<div class="web-cards"></div><a class="web-more" href="products.html">查看更多路线 ${icon('arrow')}</a>`],
    stores:shops.length&&[`<select aria-label="所在城市"><option value="">全部城市</option>${[...new Set(shops.map(s=>s.city))].map(city=>`<option>${esc(city)}</option>`).join('')}</select>
      <a href="stores.html">${esc(columns.stores)} ${icon('next')}</a>`,'<div class="web-stores"></div>'],
    news:stories.length&&[`<a href="news.html">更多动态 ${icon('next')}</a>`,stories.map(story).join('')],
    partners:partners.length&&['',`<div class="web-partners">${partners.map(r=>`<img loading="lazy" src="${picture(r.image)}" alt="${esc(r.title)}">`).join('')}</div>`]
  };
  document.body.classList.toggle('web-no-slides',!slides.length);
  main.innerHTML=`
    ${slides.length?`<section class="web-hero" aria-label="精选行程轮播">
      <div class="web-slide"></div>${controls}
      <div class="web-dots">${slides.length>1?slides.map((s,i)=>`<button aria-label="${esc(s.title)}" data-slide="${i}"></button>`).join(''):''}</div>
    </section>`:''}
    <div class="web-discover"><div class="web-wrap">
      <form action="products.html" class="web-search" aria-label="查找旅行产品">
        <label>${icon('location')}<input type="search" name="q" placeholder="请输入目的地或产品名称" aria-label="目的地或产品名称"></label>
        <label>${icon('plane')}<input type="date" name="date" aria-label="出发日期"><span class="web-date-hint">请选择出发日期</span></label>
        <button>GO ${icon('next')}</button>
      </form>
      <div class="web-tiles">${tiles.map(r=>r.target==='chat'?
        `<button data-chat="${esc(r.title)}咨询">${esc(r.title)}${icon(r.icon)}</button>`:
        `<a href="${esc(listURL(r.target))}">${esc(r.title)}${icon(r.icon)}</a>`).join('')}</div>
    </div></div>
    <div class="web-wrap">
      <nav class="web-types" aria-label="产品品类">${types.map(t=>`<a href="products.html?type=${t}">${t}</a>`).join('')}</nav>
      ${layout.blocks.filter(r=>enabled(r)&&sections[r.id]).map(({id,title})=>{
        const [actions,body]=sections[id];
        return `<section class="web-section ${id==='themes'?'web-themes':''}" id="${id==='groups'?'hot':id}">
          <header><h2>${esc(title)}</h2>${actions}</header>${body}</section>`;
      }).join('')}
    </div>`;
  const date=main.querySelector('[name=date]');
  date.oninput=()=>date.classList.toggle('has-date',!!date.value);
  window.addEventListener('pageshow',date.oninput);
  const hero=main.querySelector('.web-hero');
  if(hero){
    let active=0,timer;
    function slide(index){
      active=(index+slides.length)%slides.length;
      const r=slides[active];
      hero.querySelector('.web-slide').innerHTML=`<img src="${picture(r.image)}" fetchpriority="high" alt="${esc(get(r.product).name)}">
        <div class="web-wrap"><a href="${esc(productURL(r))}"><span>${esc(r.en)}</span><h1>${esc(r.title)}</h1><p>${esc(r.text)}</p><strong>${esc(r.action)} ${icon('arrow')}</strong></a></div>`;
      hero.querySelectorAll('[data-slide]').forEach((b,i)=>b.setAttribute('aria-pressed',i===active));
    }
    function run(){
      clearInterval(timer);
      if(slides.length>1&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.hidden&&!hero.matches(':hover, :focus-within'))timer=setInterval(()=>slide(active+1),layout.seconds*1000);
    }
    if(slides.length>1){
      hero.querySelector('.web-prev').onclick=()=>slide(active-1);
      hero.querySelector('.web-next').onclick=()=>slide(active+1);
      hero.querySelectorAll('[data-slide]').forEach((b,i)=>b.onclick=()=>slide(i));
      for(const event of ['mouseenter','mouseleave','focusin','focusout'])hero.addEventListener(event,run);
      document.addEventListener('visibilitychange',run);
    }
    slide(previewIndex(slides));run();
  }
  const track=main.querySelector('.web-track');
  if(track){
    let first=0;
    function showThemes(delta){
      first=(first+delta+themes.length)%themes.length;
      track.innerHTML=Array.from({length:Math.min(4,themes.length)},(_,i)=>{
        const r=themes[(first+i)%themes.length];
        return `<a href="${esc(listURL(r.target))}"><img src="${picture(r.image)}" loading="lazy" alt=""><span>${esc(r.title)}</span></a>`;
      }).join('');
    }
    main.querySelectorAll('.web-themes button').forEach((b,i)=>b.onclick=()=>showThemes(i?1:-1));
    showThemes(0);
  }
  if(main.querySelector('#hot')){
    function hot(index){
      main.querySelectorAll('[data-group]').forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
      main.querySelector('#hot .web-cards').innerHTML=groups[index].items.map(p=>card(p)).join('');
      main.querySelector('.web-more').href=listURL(groups[index].target);
    }
    main.querySelectorAll('[data-group]').forEach((b,i)=>b.onclick=()=>hot(i));
    hot(previewIndex(groups));
  }
  const city=main.querySelector('#stores select');
  if(city){
    city.onchange=()=>main.querySelector('.web-stores').innerHTML=shops.filter(s=>!city.value||city.value===s.city).map(storeCard).join('');
    city.onchange();
  }
})();
