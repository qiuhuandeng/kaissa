(() => {
  const {main,params,storeCard,esc}=Site;
  const {stores}=CaissaWebsite;
  const info=main.querySelector('#store-info');
  const shop=stores.find(s=>s.id===params.get('store'));
  if(shop){
    document.title=shop.name+' - '+document.title;
    info.innerHTML=`<div class="web-column-action">
      <div><h2>${esc(shop.name)}</h2><p>${esc(shop.address)}</p><strong>${esc(shop.phone)}</strong></div>
      <button class="web-btn" data-chat="${esc(shop.name)}咨询">咨询门店</button>
      <a href="stores.html">全部门店</a></div>`;
  }else if(params.has('store')){
    info.innerHTML='<p class="web-column-body" role="status">未找到这家门店，请在下方查询其他门店。</p>';
  }
  const form=main.querySelector('form');
  const {city,q}=form.elements;
  for(const name of new Set(stores.map(s=>s.city)))city.add(new Option(name,name));
  city.value=params.get('city')||'';
  q.value=params.get('q')||'';
  function filter(){
    const term=q.value.trim().toLowerCase();
    const result=stores.filter(s=>(!city.value||city.value===s.city)&&(s.name+s.address).toLowerCase().includes(term));
    main.querySelector('.web-stores').innerHTML=result.length?result.map(storeCard).join(''):
      '<div class="web-empty"><p>未找到符合条件的门店</p><a class="web-btn" href="stores.html">查看全部门店</a></div>';
  }
  city.onchange=filter;
  q.oninput=filter;
  filter();
})();
