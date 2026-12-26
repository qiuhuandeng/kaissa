// 官网运营只修改本机展示内容，不改产品、团期及小程序计价。
(() => {
  const {read,save,labels,assets,lists,picture,esc,enabled,defaults}=CaissaCMS;
  const {get,products,types}=CaissaCatalog;
  const $=s=>document.querySelector(s);
  const drawer=$('#cms-drawer'), body=drawer.querySelector('.modal-body'), footer=drawer.querySelector('.modal-footer');
  const modal=$('#cms-confirm'), keyword=$('#cms-keyword'), status=$('#cms-state');
  const clone=o=>JSON.parse(JSON.stringify(o));
  const toast=(message,type='success')=>window.caesarUI.toast(message,{type});
  const icons={plane:'飞机',home:'建筑',medal:'奖章',diamond:'钻石',ship:'邮轮',pen:'定制',passport:'签证',world:'地球',calendar:'日历',location:'地点'};
  const createLabel={slides:'轮播',groups:'分组',themes:'主题',tiles:'入口',news:'动态',stores:'门店',partners:'合作伙伴'};
  const headings={
    slides:['轮播图与文案','关联产品'],groups:['推荐分组','首页产品'],products:['产品与封面','展示位置'],
    themes:['主题与配图','关联列表'],tiles:['快捷入口','点击去向'],pages:['栏目与配图','导航位置'],
    news:['动态与配图','关联产品'],stores:['门店与地址','联系电话'],partners:['品牌与标志','展示位置'],settings:['设置项','当前内容']
  };
  const term=new URLSearchParams(location.search).get('section');
  let section=Object.hasOwn(labels,term)?term:'slides';
  let state=read(),draft=state.draft||state.live.data;
  let editing,dirty=false;
  const current=()=>draft[section];
  const rowTitle=r=>r.title||r.name;
  const activeProduct=id=>draft.products.find(p=>p.id===id&&!p.hidden);
  const targetName=q=>q==='chat'?'定制游咨询':lists.find(([,v])=>v===q)?.[0]||'全部产品';
  const changed=()=>Object.keys(labels).filter(k=>JSON.stringify(state.live.data[k])!==JSON.stringify(draft[k]));
  let previewItem;
  function previewURL(){
    const path=section==='stores'?'stores.html':section==='news'?'news.html':section==='products'?'products.html':'index.html';
    const url=new URL('../../website/'+path,location.href);
    url.searchParams.set('preview','draft');
    if(['slides','groups'].includes(section)&&previewItem)url.searchParams.set('show',previewItem);
    if(section==='groups')url.hash='hot';
    if(['themes','partners'].includes(section))url.hash=section;
    return url.href;
  }
  const imagePath=r=>r.image||(section==='products'?get(r.id)?.image:'');
  const thumb=(image,title='')=>`<img class="cms-thumb" src="${picture(image)}" alt="${esc(title)}">`;
  function persist(next,message){
    try{
      if((read().revision||0)!==(state.revision||0)){
        toast('其他窗口已更新配置，请刷新后再编辑','error');
        return false;
      }
      next.revision=(state.revision||0)+1;
      save(next);
    }catch{
      toast('浏览器没有保存成功，请检查本地存储空间或换用较小图片','error');
      return false;
    }
    state=next;draft=state.draft||state.live.data;
    render();
    toast(message);
    return true;
  }
  function saveRows(rows){
    const data={...draft,[section]:rows};
    const next={...state,draft:JSON.stringify(data)===JSON.stringify(state.live.data)?null:data};
    return persist(next,next.draft?'草稿已保存，发布后在本机官网显示':'已与当前发布版本一致');
  }
  function move(array,from,to){
    const result=array.slice();
    result.splice(to,0,result.splice(from,1)[0]);
    return result;
  }
  function toggleLayer(el,visible){
    clearTimeout(el.closeTimer);
    if(visible){
      el.classList.remove('closing');
      window.caesarUI.openLayer(el);
      el.querySelector('.modal-body').scrollTop=0;
    }else{
      el.classList.remove('show');el.classList.add('closing');
      el.setAttribute('aria-hidden','true');
      el.closeTimer=setTimeout(()=>{el.hidden=true;el.classList.remove('closing');},el===drawer?260:170);
    }
  }
  function confirmAction(title,message,action,label='确定'){
    $('#cms-confirm-title').textContent=title;
    modal.querySelector('.modal-body').textContent=message;
    $('#cms-accept').textContent=label;
    $('#cms-accept').onclick=()=>{toggleLayer(modal,false);action();};
    toggleLayer(modal,true);
  }
  function closeDrawer(){
    dirty=false;editing=null;toggleLayer(drawer,false);
  }
  function cancel(){
    if(dirty)confirmAction('放弃本次修改？','本次尚未保存，已保存的草稿不受影响。',closeDrawer,'放弃修改');
    else closeDrawer();
  }
  drawer.onclick=e=>{if(e.target===drawer||e.target.closest('[data-close]'))cancel();};
  modal.onclick=e=>{if(e.target===modal||e.target.closest('[data-close]'))toggleLayer(modal,false);};
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    if(modal.classList.contains('show'))toggleLayer(modal,false);
    else if(drawer.classList.contains('show'))cancel();
  });
  function show(title,content,actions){
    $('#cms-title').textContent=title;
    drawer.querySelector('.drawer-modal').setAttribute('data-drawer-title-fixed',title);
    body.innerHTML=content;
    footer.innerHTML=actions;
    toggleLayer(drawer,true);
  }
  const action=(key,title,attrs='')=>`<button type="button" class="cms-link" data-do="${key}" ${attrs}>${title}</button>`;
  function orderControls(i,total){
    return `<div class="cms-position"><span>${i+1}</span><div>
      ${action('up','↑',`aria-label="上移" title="上移" ${i?'':'disabled'}`)}
      ${action('down','↓',`aria-label="下移" title="下移" ${i+1<total?'':'disabled'}`)}
    </div></div>`;
  }
  function description(r){
    const product=get(r.product);
    const route=product?.routes.find(l=>l.route===r.route)?.preferred.routeName;
    switch(section){
      case 'slides':case 'news':
        return [r.text,product?.name||'产品不可用',[!activeProduct(r.product)&&'产品已隐藏',r.route&&route,r.home&&'首页推荐'].filter(Boolean).join(' · ')];
      case 'groups':{
        const names=r.items.filter(activeProduct).map(id=>get(id).name);
        return ['查看更多 · '+targetName(r.target),names.length+' 款产品',names.join('、')||'暂无可展示产品'];
      }
      case 'products':{
        const p=get(r.id);
        const positions=[draft.slides.some(x=>enabled(x)&&x.product===p.id)&&'首页轮播',
          ...draft.groups.filter(g=>enabled(g)&&g.items.includes(p.id)).map(g=>g.title),
          draft.news.some(x=>enabled(x)&&x.product===p.id)&&'凯撒动态'].filter(Boolean);
        return [[p.type,p.source,p.code].join(' · '),r.hidden?'已从官网隐藏':['产品列表',...positions].join('、'),r.summary];
      }
      case 'themes':return ['主题游',targetName(r.target)];
      case 'tiles':return ['图标 · '+icons[r.icon],targetName(r.target)];
      case 'pages':return [r.deck,[r.header&&'主导航',r.footer&&'页脚'].filter(Boolean).join('、')||'站内链接'];
      case 'stores':return [r.address,r.phone,r.home?'首页推荐 · 全国门店':'全国门店'];
      case 'partners':return ['合作伙伴','官网首页'];
      case 'settings':return ['',({layout:()=>r.blocks.filter(enabled).map(x=>x.title).join('、'),brand:()=>r.name+' · '+r.icp,
        contact:()=>r.phone+' · '+r.hours,nav:()=>r.links.filter(enabled).map(x=>x.title).join('、')})[r.id]()];
    }
  }
  function render(){
    $('.website-admin').dataset.section=section;
    const diff=changed(), rows=current();
    const canAdd=createLabel[section]&&!(section==='tiles'&&rows.length>=8);
    $('#cms-create').hidden=!canAdd;
    $('#cms-create').textContent='新增'+(createLabel[section]||'');
    $('#cms-publish').disabled=!diff.length;
    $('#cms-history').textContent='版本记录 · V'+state.live.number;
    $('#cms-preview').href=previewURL();
    $('#cms-tabs').innerHTML=Object.entries(labels).map(([id,name])=>
      `<button class="tab-item ${section===id?'active':''}" data-section="${id}" aria-pressed="${section===id}">${name}${diff.includes(id)?'<i class="cms-changed" title="有待发布的修改"></i>':''}</button>`).join('');
    keyword.placeholder=({products:'产品名称、编号、品类',stores:'门店名称、城市、地址',groups:'分组或产品名称'})[section]||'搜索标题或内容';
    const fixed=['pages','settings'].includes(section);
    $('#cms-state-field').hidden=fixed;
    $('#cms-table thead tr').innerHTML=[section==='settings'?'序号':'顺序',...headings[section],'状态','操作'].map(v=>'<th>'+v+'</th>').join('');
    let html='';
    rows.forEach((r,i)=>{
      const original=state.live.data[section].find(x=>x.id===r.id);
      const pending=original!==state.live.data[section][i]||JSON.stringify(original)!==JSON.stringify(r);
      const suppressed=(r.product&&!activeProduct(r.product))||(r.items&&!r.items.some(activeProduct));
      const label=pending?'待发布':r.hidden||suppressed?'已隐藏':'展示中';
      const [sub,detail,more]=description(r);
      const title=rowTitle(r),image=imagePath(r);
      if(status.value&&label!==status.value)return;
      if(![title,sub,detail,more,r.city,r.en].join(' ').toLowerCase().includes(keyword.value.trim().toLowerCase()))return;
      const controls=section==='settings'?i+1:orderControls(i,rows.length);
      const pageLink=section==='pages'?r.id+'.html':section==='products'?'detail.html?id='+r.id:'';
      const preview=pageLink&&!r.hidden?`<a class="cms-link" href="../../website/${pageLink}${pageLink.includes('?')?'&':'?'}preview=draft" target="_blank" rel="noopener">预览</a>`:'';
      html+=`<tr data-id="${r.id}" data-tab-status="${label}">
        <td>${controls}</td>
        <td><div class="cms-entry">${image?thumb(image,title):''}<div><strong>${esc(title)}</strong>${sub?`<small title="${esc(sub)}">${esc(sub)}</small>`:''}</div></div></td>
        <td><div class="cms-detail" title="${esc(detail)}">${esc(detail)}</div>${more?`<small title="${esc(more)}">${esc(more)}</small>`:''}</td>
        <td><span class="tag tag-${pending?'orange':r.hidden||suppressed?'gray':'green'}">${label}</span>${pending&&(r.hidden||suppressed)?'<small>将隐藏</small>':''}</td>
        <td><div class="cms-actions">${action('edit',section==='groups'?'选品':fixed?'配置':'编辑')}
          ${fixed?'':action('toggle',r.hidden?'显示':'隐藏')}${preview}
          ${createLabel[section]?action('remove','删除'):''}</div></td>
      </tr>`;
    });
    $('#cms-table tbody').innerHTML=html;
    $('.website-admin .list-empty-state').hidden=!!html;
  }
  function reset(){status.value='';keyword.value='';render();}
  $('#cms-tabs').onclick=e=>{
    const b=e.target.closest('[data-section]');if(!b)return;
    section=b.dataset.section;previewItem=null;
    history.replaceState(null,'','?section='+section);
    reset();
  };
  $('#cms-search').onclick=render;$('#cms-reset').onclick=reset;
  status.onchange=render;
  keyword.onkeydown=e=>{if(e.key==='Enter')render();};
  $('#cms-create').onclick=()=>edit();
  $('#cms-table').onclick=e=>{
    const b=e.target.closest('[data-do]');if(!b||b.disabled)return;
    const rows=current(),id=b.closest('tr').dataset.id,i=rows.findIndex(r=>r.id===id),r=rows[i];
    switch(b.dataset.do){
      case 'up':return saveRows(move(rows,i,i-1));
      case 'down':return saveRows(move(rows,i,i+1));
      case 'edit':return edit(r);
      case 'toggle':{
        const verb=r.hidden?'显示':'隐藏';
        const impact=section==='products'&&!r.hidden?'关联的首页推荐、轮播与动态将一同隐藏，业务端销售状态保持不变。':'发布后在本机官网生效。';
        return confirmAction(verb+rowTitle(r)+'？',impact,()=>saveRows(rows.map(x=>x===r?{...r,hidden:!r.hidden}:x)),verb);
      }
      case 'remove':return confirmAction('删除'+rowTitle(r)+'？','从草稿移除，发布前不影响官网。',()=>saveRows(rows.filter(x=>x!==r)),'删除');
    }
  };
  const block=(title,content)=>`<section class="cms-block"><h3>${title}</h3>${content}</section>`;
  const pair=(...fields)=>`<div class="cms-pair">${fields.join('')}</div>`;
  const field=(title,control)=>`<label class="cms-field"><span>${title}</span>${control}</label>`;
  const input=(key,title,value,limit=60)=>field(title,`<input name="${key}" class="form-control" maxlength="${limit}" value="${esc(value)}">`);
  const multiline=(key,title,value)=>field(title,`<textarea class="form-control" name="${key}" rows="3" maxlength="800">${esc(value)}</textarea>`);
  const options=(rows,value)=>rows.map(([label,id])=>`<option value="${esc(id)}" ${id===value?'selected':''}>${esc(label)}</option>`).join('');
  const select=(key,title,rows,value)=>field(title,`<select class="form-control" name="${key}">${options(rows,value)}</select>`);
  const check=(key,title,value)=>`<label class="cms-check"><input type="checkbox" name="${key}" ${value?'checked':''}>${title}</label>`;
  function photo(key,title,value,fallback,ratio='横图'){
    const src=value||fallback;
    return `<section class="cms-photo" data-photo="${key}">
      <div class="cms-photo-title"><b>${esc(title)}</b><span>${ratio}</span></div>
      <div class="cms-media"><img ${src?`src="${picture(src)}"`:'hidden'} alt="${esc(title)}"><span ${src?'hidden':''}>未设置配图</span><div>
        <button class="btn btn-secondary" type="button" data-gallery>选择图片</button>
        <label class="btn btn-secondary">上传图片<input type="file" accept="image/jpeg,image/png,image/webp" class="sr-only"></label>
        ${fallback||key==='feature'?`<button type="button" class="cms-link" data-original>${fallback?'沿用产品图':'清除配图'}</button>`:''}
        <small>JPG、PNG、WebP</small></div></div>
      <input type="hidden" name="${key}" value="${esc(value)}" data-fallback="${esc(fallback)}">
      <div class="cms-gallery" hidden></div>
    </section>`;
  }
  function association(r){
    return block('点击去向',select('product','关联产品',draft.products.map(x=>[x.title+(x.hidden?'（已隐藏）':''),x.id]),r.product)+
      '<div id="cms-line">'+lineSelect(r.product,r.route)+'</div>');
  }
  function lineSelect(id,route){
    const p=get(id);
    return p.routes.length>1?select('route',p.type==='邮轮'?'关联航线':'关联线路',
      [['产品默认线路',''],...p.routes.map(l=>[l.preferred.routeName+' · '+l.preferred.origin,l.route])],route||''):'';
  }
  function settings(r){
    if(r.id==='layout')return block('首页轮播',select('seconds','自动切换间隔',[5,7,9,12,15].map(n=>[n+' 秒',n]),r.seconds))+
      block('首页栏目','<div id="cms-ordered"></div>');
    if(r.id==='nav')return block('主导航','<div id="cms-ordered"></div>');
    if(r.id==='contact')return block('咨询热线',pair(input('phone','电话号码',r.phone,18),input('hours','服务时间',r.hours,22)))+
      block('在线客服',multiline('greeting','通用欢迎语',r.greeting)+multiline('productGreeting','产品咨询欢迎语',r.productGreeting));
    return block('品牌资料',pair(input('name','官网名称',r.name,18),input('stock','股票信息',r.stock,20))+photo('image','品牌标志',r.image,'','透明底横版'))+
      block('页脚信息',input('copyright','版权信息',r.copyright,130)+input('icp','备案号',r.icp)+input('license','经营许可证',r.license));
  }
  function content(r){
    const title=(caption,limit)=>input('title',caption,r.title,limit);
    const target=select('target','点击去向',section==='tiles'?[...lists,['定制游咨询','chat']]:lists,r.target);
    switch(section){
      case 'slides':return block('轮播内容',pair(title('主标题',9),input('en','英文标题',r.en,32))+
        input('text','副标题',r.text,38)+input('action','按钮文案',r.action,10)+photo('image','轮播配图',r.image,'','建议 1920 × 760'))+association(r);
      case 'groups':return block('推荐分组',pair(title('分组名称',10),select('target','查看更多路线',lists,r.target)))+
        block('已选产品','<div id="cms-picked"></div>')+block('选择产品',
          `<div class="cms-pick-filter"><input class="form-control" id="cms-query" type="search" placeholder="搜索产品名称、编号"><select class="form-control" id="cms-type">${options([['全部品类',''],...types.map(t=>[t,t])],'')}</select></div><div id="cms-choices"></div>`);
      case 'products':{
        const p=get(r.id);
        return block('官网商品',`<strong>${esc(p.name)}</strong><p class="cms-muted">${p.code} · ${p.type} · ${p.source}</p>`+
          input('summary','推荐语',r.summary,35)+photo('image','列表与推荐封面',r.image,p.image,'建议 980 × 600'))+
          block('详情主图',p.routes.map(l=>photo('cover-'+(l.route||'default'),l.preferred.routeName||'产品主图',r.covers[l.route||'default'],l.preferred.image,'建议 1200 × 800')).join(''))+
          block('产品亮点',photo('feature','亮点配图',r.feature,CaissaCMS.featurePhoto(p),'建议 1440 × 480'));
      }
      case 'themes':return block('主题游',pair(title('主题名称',12),target)+photo('image','主题配图',r.image,'','建议 640 × 790'));
      case 'tiles':return block('快捷入口',pair(title('入口名称',6),select('icon','图标',Object.entries(icons).map(([k,v])=>[v,k]),r.icon))+target);
      case 'pages':return block('栏目资料',title('栏目名称',10)+input('deck','栏目导语',r.deck,90)+
        pair(check('header','放在主导航',r.header),check('footer','放在页脚',r.footer))+photo('image','栏目头图',r.image,'','建议 1600 × 460'))+
        (r.copy.length?block('栏目正文',r.copy.map(([tag,value],i)=>tag==='p'?multiline('copy-'+i,'正文',value):input('copy-'+i,tag==='h2'?'小标题':'条目标题',value)).join('')):'');
      case 'news':return block('动态内容',title('动态标题',50)+multiline('text','内容摘要',r.text)+
        input('action','链接文案',r.action,12)+check('home','首页推荐',r.home)+photo('image','动态配图',r.image,'','建议 900 × 480'))+association(r);
      case 'stores':return block('门店资料',pair(input('name','门店名称',r.name),input('city','所在城市',r.city,12))+
        input('address','详细地址',r.address,140)+input('phone','联系电话',r.phone,25)+check('home','首页推荐',r.home));
      case 'partners':return block('合作伙伴',title('合作伙伴名称')+photo('image','品牌标志',r.image,'','建议 480 × 240'));
      case 'settings':return settings(r);
    }
  }
  function edit(row){
    const r=clone(row||defaults[section][0]);
    if(!row){
      r.id=section+Date.now();
      if(section==='groups'){r.title='新推荐';r.items=[];}
      if(section==='stores')Object.assign(r,{name:'新门店',home:false});
      if(section==='tiles')r.title='全部产品';
    }
    const fixed=section==='settings';
    editing={row:r,existing:!!row};
    dirty=false;
    const rank=field('展示顺序',`<input class="form-control" type="number" name="rank" min="1" max="${current().length+(row?0:1)}" value="${row?current().indexOf(row)+1:current().length+1}">`);
    const position=fixed?'':block('展示设置',pair(rank,section==='pages'?'':check('visible','在官网展示',!r.hidden)));
    const caption=fixed?r.title:section==='groups'&&row?'配置推荐产品':(row?'编辑':'新增')+(createLabel[section]||labels[section]);
    show(caption,content(r)+position,'<button class="btn btn-secondary" data-close>取消</button><button class="btn btn-primary" id="cms-save">保存草稿</button>');
    if(section==='groups')renderPicks();
    if($('#cms-ordered'))renderOrdered();
    $('#cms-save').onclick=saveEditor;
  }
  function saveEditor(){
    const {row:r,existing}=editing;
    for(const el of body.querySelectorAll('[name]')){
      const k=el.name,v=el.type==='checkbox'?el.checked:el.value.trim();
      if(k==='rank')continue;
      if(k==='visible'){if(v)delete r.hidden;else r.hidden=true;}
      else if(k.startsWith('copy-'))r.copy[+k.slice(5)][1]=v;
      else if(k.startsWith('cover-')){
        const route=k.slice(6);
        if(v)r.covers[route]=v;else delete r.covers[route];
      }
      else if(k==='seconds')r.seconds=Number(v);
      else if(k==='feature'&&!v)delete r.feature;
      else if(k==='route'&&!v)delete r.route;
      else if(v!==''||['summary','stock','text','deck','en','image','icp','license','copyright','target','feature'].includes(k))r[k]=v;
    }
    if(['slides','news'].includes(section)&&!body.querySelector('[name=route]'))delete r.route;
    const rows=current().slice();
    const from=existing?rows.findIndex(x=>x.id===r.id):rows.length;
    const rank=body.querySelector('[name=rank]');
    const to=rank?Math.max(0,Math.min(rows.length,Math.floor(Number(rank.value)||from+1)-1)):from;
    rows[from]=r;
    previewItem=r.id;
    if(saveRows(move(rows,from,to)))closeDrawer();
  }
  function renderOrdered(){
    const row=editing.row;
    const rows=row.links||row.blocks;
    $('#cms-ordered').innerHTML=rows.map((r,i)=>`<div class="cms-sort" data-i="${i}">${orderControls(i,rows.length)}
      <input type="text" aria-label="栏目名称" class="form-control" maxlength="12" value="${esc(r.title)}">
      <label class="cms-check"><input type="checkbox" ${enabled(r)?'checked':''}>显示</label></div>`).join('');
  }
  function renderPicks(){
    const picked=editing.row.items;
    const q=$('#cms-query').value.trim().toLowerCase(),type=$('#cms-type').value;
    function productRow(id,i){
      const p=get(id),selected=picked.includes(id);
      return `<div class="cms-sort" data-product="${id}" data-i="${i}">${selected?orderControls(i,picked.length):''}
        ${thumb(draft.products.find(row=>row.id===id).image||p.image)}
        <div class="cms-pick-name"><b>${p.name}</b><small>${p.type} · ${p.code}${activeProduct(id)?'':' · 已隐藏'}</small></div>
        ${selected?action('unpick','移除'):action('pick','添加')}</div>`;
    }
    $('#cms-picked').innerHTML=picked.map(productRow).join('')||'<p class="cms-muted">请从下方选择产品</p>';
    $('#cms-choices').innerHTML=products.filter(p=>!picked.includes(p.id)&&activeProduct(p.id)&&(!type||p.type===type)&&(p.name+p.code).toLowerCase().includes(q))
      .map((p,i)=>productRow(p.id,i)).join('')||'<p class="cms-muted">没有可添加的产品</p>';
  }
  body.oninput=e=>{
    if(!editing)return;
    const el=e.target;
    if(el.matches('#cms-query,#cms-type')){renderPicks();return;}
    dirty=true;
    const sorted=el.closest('#cms-ordered .cms-sort');
    if(sorted){
      const item=(editing.row.links||editing.row.blocks)[Number(sorted.dataset.i)];
      if(el.type==='checkbox')item.hidden=!el.checked;
      else if(el.value.trim())item.title=el.value.trim();
    }
  };
  body.onchange=e=>{
    if(!editing)return;
    const el=e.target;
    if(el.name==='product')$('#cms-line').innerHTML=lineSelect(el.value);
    if(el.type==='file'&&el.files[0])upload(el);
  };
  function replaceImage(box,path){
    const el=box.querySelector('[type=hidden]');
    el.value=path;
    const img=box.querySelector('img'),src=path||el.dataset.fallback;
    if(src)img.src=picture(src);else img.removeAttribute('src');
    img.hidden=!src;
    box.querySelector('.cms-media>span').hidden=!!src;
    box.querySelector('.cms-gallery').hidden=true;
    dirty=true;
  }
  async function upload(el){
    const file=el.files[0], editor=editing, box=el.closest('[data-photo]');
    const saveButton=$('#cms-save');
    const previous=box.querySelector('input[type=hidden]').value;
    const url=URL.createObjectURL(file);
    editor.busy=(editor.busy||0)+1;
    saveButton.disabled=true;
    try{
      if(!['image/jpeg','image/webp','image/png'].includes(file.type))throw Error();
      const img=new Image();img.src=url;await img.decode();
      const scale=Math.min(1,1600/img.width,1100/img.height);
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(img.width*scale));
      canvas.height=Math.max(1,Math.round(img.height*scale));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      const data=canvas.toDataURL('image/webp',0.8);
      if(data.length>1500000){toast('图片过大，请选用尺寸更小的图片','error');return;}
      if(editing===editor&&previous===box.querySelector('[type=hidden]').value)replaceImage(box,data);
    }catch{toast('无法读取图片，请选择 JPG、PNG 或 WebP','error');}
    finally{URL.revokeObjectURL(url);el.value='';saveButton.disabled=--editor.busy>0;}
  }
  body.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-restore')){restore(+b.dataset.restore);return;}
    if(!editing)return;
    const box=b.closest('[data-photo]');
    if(box){
      const gallery=box.querySelector('.cms-gallery');
      if(b.hasAttribute('data-gallery')){
        gallery.hidden=!gallery.hidden;
        if(!gallery.hidden)gallery.innerHTML=assets.map(([src,title],i)=>`<button data-image="${i}" aria-label="${title}">${thumb(src)}<span>${title}</span></button>`).join('');
      }
      if(b.hasAttribute('data-original'))replaceImage(box,'');
      if(b.hasAttribute('data-image'))replaceImage(box,assets[Number(b.dataset.image)][0]);
      return;
    }
    const row=b.closest('.cms-sort');
    if(!row||b.disabled)return;
    dirty=true;
    const i=Number(row.dataset.i),r=editing.row;
    const key=r.items?'items':r.links?'links':'blocks';
    if(b.dataset.do==='unpick')r.items.splice(i,1);
    else if(b.dataset.do==='pick')r.items.push(row.dataset.product);
    else r[key]=move(r[key],i,i+(b.dataset.do==='up'?-1:1));
    if(r.items)renderPicks();else renderOrdered();
  };
  function publish(){
    const diff=changed();
    if(!diff.length)return;
    const summary=diff.map(k=>labels[k]).join('、');
    const unavailable=[...draft.slides,...draft.news].filter(r=>enabled(r)&&!activeProduct(r.product)).length;
    const warnings=[
      unavailable&&('有 '+unavailable+' 条轮播或动态关联了隐藏产品，将不再显示。'),
      !draft.slides.some(r=>enabled(r)&&activeProduct(r.product))&&'首页将不显示轮播。',
      draft.groups.some(g=>enabled(g)&&!g.items.some(activeProduct))&&'没有可展示产品的分组将自动隐藏。'
    ].filter(Boolean);
    confirmAction('发布官网 V'+(state.live.number+1)+'？',
      ['本次更新 '+summary+'。',...warnings,'发布后刷新本机官网即可查看。'].join('\n'),()=>{
        const live={number:state.live.number+1,when:new Date().toLocaleString('zh-CN',{hour12:false}),data:draft,summary};
        persist({...state,live,draft:null,history:[state.live,...state.history].slice(0,3)},'官网已发布至本机 · V'+live.number);
      },'确认发布');
  }
  function restore(n){
    const version=[state.live,...state.history].find(v=>v.number===n);
    confirmAction('将 V'+n+' 恢复为草稿？','将替换当前草稿。发布前，游客仍看到原版本。',()=>{
      if(persist({...state,draft:n===state.live.number?null:version.data},'已恢复 V'+n+' 的内容'))closeDrawer();
    },'确认恢复');
  }
  $('#cms-history').onclick=()=>{
    const versions=[state.live,...state.history].map((v,i)=>`<div class="cms-version">
      <div><strong>V${v.number} ${i?'':' · 当前版本'}</strong><small>${esc(v.when)}</small><p>${esc(v.summary)}</p></div>
      ${i||state.draft?`<button class="btn btn-secondary" data-restore="${v.number}">${i?'恢复为草稿':'撤销草稿'}</button>`:''}</div>`).join('');
    show('版本记录',(state.draft?block('待发布',changed().map(k=>labels[k]).join('、')):'')+block('最近发布',versions),
      '<button class="btn btn-secondary" data-close>关闭</button><a class="btn btn-primary" href="../../website/index.html" target="_blank" rel="noopener">查看官网</a>');
  };
  $('#cms-publish').onclick=publish;
  render();
})();
