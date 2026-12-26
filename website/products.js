(() => {
  const {main,card,icon}=Site;
  const {types,products,best}=CaissaCatalog;
  const groups=[
    ['type','产品品类',types],['direction','出游方向',['出境游','入境游','国内游']],
    ['region','目的地区域',['欧洲','亚洲','中国','中东非','澳美新']],
    ['source','产品系列',['凯撒自营','凯撒甄选']]
  ];
  const options=(name,label,values)=>`<select name="${name}" aria-label="${label}"><option value="">${label}</option>${values.map(v=>`<option>${v}</option>`).join('')}</select>`;
  main.innerHTML=`<div class="web-wrap">
    <nav class="web-crumb"><a href="index.html">首页</a> ${icon('next')} 全部产品</nav>
    <form class="web-filters" aria-label="产品搜索">
      <div><input type="search" name="q" placeholder="搜索目的地、产品或主题" aria-label="目的地或产品">
      ${options('city','出发地',[...new Set(products.flatMap(p=>p.routes.map(r=>r.preferred.city)))])}
      <label>出发日期 <input type="date" name="date" aria-label="出发日期"></label>
      ${options('price','价格范围',['5000元以下','5000至10000元','10000至20000元','20000元以上'])}
      <button class="web-btn">${icon('search')} 搜索</button><a href="products.html">重置</a></div>
      ${groups.map(([key,label,values])=>`<fieldset><legend>${label}</legend>${['',...values].map(v=>`<label><input type="radio" name="${key}" value="${v}"><span>${v||'全部'}</span></label>`).join('')}</fieldset>`).join('')}
    </form>
    <div class="web-result-head"><h1></h1><span aria-live="polite"></span>
      <select aria-label="排序"><option value="">综合推荐</option><option value="asc">价格从低到高</option><option value="desc">价格从高到低</option><option value="soon">最近出发</option></select>
    </div><div class="web-cards"></div></div>`;
  const form=main.querySelector('form');
  const sort=main.querySelector('.web-result-head select');
  function restore(){
    const q=new URLSearchParams(location.search);
    for(const el of form.elements) {
      if(!el.name)continue;
      const value=q.get(el.name)||'';
      if(el.type==='radio')el.checked=value===el.value;
      else el.value=value;
    }
    for(const [name] of groups)if(!form.elements[name].value)form.elements[name][0].checked=true;
    sort.value=q.get('sort')||'';
    render(false);
  }
  function render(save=true){
    const filter=new URLSearchParams();
    for(const [key,value] of new FormData(form))if(value.trim())filter.set(key,value.trim());
    if(sort.value)filter.set('sort',sort.value);
    if(save){
      const link=new URLSearchParams(filter);
      if(CaissaCMS.preview)link.set('preview','draft');
      history.replaceState(null,'','products.html'+(link.size?'?'+link:''));
    }
    const f=Object.fromEntries(filter);
    for(const a of document.querySelectorAll('#site-header nav a')){
      if(decodeURI(new URL(a.href).pathname.split('/').pop()+a.search)===('products.html'+(f.direction?'?direction='+f.direction:'')))a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    const word=(f.q||'').toLowerCase().replace('跟团游','参团游').replace('邮轮游','邮轮');
    const results=[];
    for(const product of products){
      const match=best(product,(p,slot,price)=>{
        if([...groups.map(g=>g[0]),'city'].some(k=>f[k]&&p[k]!==f[k]))return false;
        if(f.date&&slot?.date!==f.date)return false;
        if(f.price&&f.price!==(price<5000?'5000元以下':price<10000?'5000至10000元':price<20000?'10000至20000元':'20000元以上'))return false;
        return !word||[p.name,p.code,p.choice,p.feature,p.intro,p.city,p.region,p.direction,p.type,p.source,...p.tags,...p.itinerary.flat()].join(' ').toLowerCase().includes(word);
      },f.sort==='soon');
      if(match)results.push({product,...match});
    }
    if(f.sort==='soon')results.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
    if(['asc','desc'].includes(f.sort))results.sort((a,b)=>(a.price-b.price)*(f.sort==='asc'?1:-1));
    main.querySelector('h1').textContent=f.type||f.direction||f.region||'全部产品';
    main.querySelector('.web-result-head span').textContent='共 '+results.length+' 个产品';
    main.querySelector('.web-cards').innerHTML=results.map(result=>card(result.product,result,filter.toString())).join('')||
      `<section class="web-empty"><h2>暂时没有符合条件的产品</h2><p>换个出发日期或目的地试试</p><a class="web-btn" href="products.html">查看全部产品</a> <button data-chat>在线咨询</button></section>`;
  }
  form.onsubmit=e=>{e.preventDefault();render();};
  form.onchange=()=>render();
  sort.onchange=()=>render();
  window.addEventListener('popstate',restore);
  restore();
})();
