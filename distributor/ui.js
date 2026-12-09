(() => {
  'use strict';

  const D = window.Dist;
  const params = new URLSearchParams(location.search);
  const page = document.body.dataset.page;
  const $ = (selector, root = document) => root.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const url = (file, values = {}) => {
    const q = new URLSearchParams(Object.entries(values).filter(([,v]) => v !== undefined && v !== null && v !== ''));
    return file+'.html'+(q.size?'?'+q:'');
  };
  const absolute = (file, values) => new URL(url(file,values),location.href).href;
  const icons = {
    back:'<path d="m15 18-6-6 6-6"/>', next:'<path d="m9 18 6-6-6-6"/>', down:'<path d="m6 9 6 6 6-6"/>',
    home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/>',
    compass:'<circle cx="12" cy="12" r="9"/><path d="m15.9 8.1-2.3 5.5-5.5 2.3 2.3-5.5z"/>',
    order:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 9h6m-6 4h6m-6 4h4"/>',
    user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
    people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 4v2"/>',
    image:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.5"/><path d="m4 17 5-4 4 3 4-5 4 5"/>',
    gift:'<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M3 9h18m-9 0v11m0-11S5 9 6 5c.5-2 5-1 6 4Zm0 0s7 0 6-4c-.5-2-5-1-6 4Z"/>',
    sign:'<path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M8 8h4m-4 4h2m-2 5h4m2-3 1-4 5-5 2 2-5 5-3 1Z"/>',
    scan:'<path d="M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4m0 6v4a1 1 0 0 1-1 1h-4m-6 0H5a1 1 0 0 1-1-1v-4m0-3h16"/>',
    bell:'<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8m-8 12a2 2 0 0 0 4 0"/>',
    search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
    filter:'<path d="M4 6h16M7 12h10m-7 6h4"/><circle cx="8" cy="6" r="1.5" fill="currentColor"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
    pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    heart:'<path d="M20.8 5.5a5 5 0 0 0-7 0L12 7.2l-1.8-1.7a5 5 0 0 0-7 7l1.8 1.8 7 6.7 7-6.7 1.8-1.8a5 5 0 0 0 0-7Z"/>',
    share:'<path d="M12 15V3m-4 4 4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
    chat:'<path d="M21 11a8.5 8.5 0 0 1-9 8 9.5 9.5 0 0 1-3-.5L4 21l1-4a7.5 7.5 0 0 1-2-6 9 9 0 0 1 18 0Z"/><path d="M8 11h.1m3.9 0h.1m3.9 0h.1"/>',
    link:'<path d="M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"/>',
    coin:'<circle cx="12" cy="12" r="9"/><path d="m9 7 3 4 3-4m-6 5h6m-6 3h6m-3-4v6"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="m9 3-1 3-3 1v3l-2 2 2 2v3l3 1 1 3h6l1-3 3-1v-3l2-2-2-2V7l-3-1-1-3z"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>', check:'<path d="m5 12 4 4L19 6"/>', plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>',
    download:'<path d="M12 3v12m-4-4 4 4 4-4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    card:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 10h18m-14 5h3"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    dots:'<path d="M5 12h.01m7 0h.01m7 0h.01" stroke-width="3"/>',
    case:'<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 7V5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m-13 7h18"/>',
    play:'<path d="m8 5 12 7-12 7z"/>', phone:'<path d="M7 3H4c-3 9 8 20 17 17v-3l-5-3-2 2a11 11 0 0 1-6-6l2-2z"/>',
    external:'<path d="M14 4h6v6m0-6-9 9m8 0v6H5V5h6"/>'
  };
  const icon = (name, size=22) => '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+(icons[name]||icons.compass)+'</svg>';
  const logo = '<svg width="25" height="25" viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M4 19 24 5l-6.2 19-4.6-7.4L4 19Z" fill="currentColor"/><path d="m13 17 4.8-4.4" stroke="#1677ff" stroke-width="1.3" stroke-linecap="round"/></svg>';
  const image = (key, alt='', cls='') => '<img class="'+cls+'" src="assets/'+esc(key)+'.webp" alt="'+esc(alt)+'" decoding="async">';
  const avatar = (name=D.s.profile.name, size='', photo=name===D.s.profile.name) => '<span class="avatar '+size+'">'+(photo ? '<img src="'+esc(D.s.profile.avatar || 'assets/sales-avatar.webp')+'" alt="" onerror="this.remove()">' : '')+'<span>'+esc(name.slice(0,1))+'</span></span>';
  const link = (label,to,cls='btn primary',ico='') => '<a class="'+cls+'" href="'+esc(to)+'">'+(ico?icon(ico,17):'')+esc(label)+'</a>';
  const btn = (label,key,cls='btn primary',ico='',extra='') => '<button type="button" class="'+cls+'" data-act="'+key+'" '+extra+'>'+(ico?icon(ico,17):'')+esc(label)+'</button>';
  const badge = (label,cls='') => '<span class="badge '+cls+'">'+esc(label)+'</span>';
  const section = (title,body,extra='') => '<section class="panel '+extra+'"><h2>'+esc(title)+'</h2>'+body+'</section>';
  const subhead = (title,after='') => '<div class="section-head"><h2>'+esc(title)+'</h2>'+after+'</div>';
  const field = (label,name,value='',placeholder=label,type='text',extra='') => '<label class="field"><span>'+label+'</span><input name="'+name+'" type="'+type+'" value="'+esc(value)+'" placeholder="'+esc(placeholder)+'" '+extra+'></label>';
  const area = (label,name,value='',placeholder=label) => '<label class="field"><span>'+label+'</span><textarea name="'+name+'" placeholder="'+esc(placeholder)+'" rows="3">'+esc(value)+'</textarea></label>';
  const select = (label,name,options,current,extra='') => '<label class="field"><span>'+label+'</span><select name="'+name+'" '+extra+'>'+options.map(o=>'<option'+(o===current?' selected':'')+'>'+esc(o)+'</option>').join('')+'</select></label>';
  const kv = (key,value) => '<div class="kv"><span>'+esc(key)+'</span><strong>'+value+'</strong></div>';
  const tabs = (labels,current,action) => '<div class="tabs" role="group" aria-label="筛选">'+labels.map((v,i)=>btn(v,action,'tab'+(v===current?' active':''),'','data-index="'+i+'" aria-pressed="'+(v===current)+'"')).join('')+'</div>';
  const empty = (title,detail='',ico='order') => '<div class="empty"><span>'+icon(ico,30)+'</span><strong>'+esc(title)+'</strong>'+(detail?'<p>'+esc(detail)+'</p>':'')+'</div>';
  const row = (name,ico,to,badgeText='') => '<a class="menu-row" href="'+esc(to)+'"><span class="menu-icon">'+icon(ico,18)+'</span><strong>'+esc(name)+'</strong>'+(badgeText?'<small>'+esc(badgeText)+'</small>':'')+icon('next',16)+'</a>';
  const actionBar = (...html) => '<div class="action-bar">'+html.join('')+'</div>';

  function nav(current) {
    return '<nav class="tabbar" aria-label="主导航">'+[
      ['首页','home','home'],['产品','products','compass'],['订单','orders','order'],['我的','me','user']
    ].map(([label,f,key]) => '<a href="'+url(f)+'"'+(current===f?' class="active" aria-current="page"':'')+'>'+icon(key,22)+'<span>'+label+'</span></a>').join('')+'</nav>';
  }
  function shell(content,{title='',back='',main='',sub='',foot='',cls=''}={}) {
    $('#app').innerHTML = '<div class="device '+cls+'"><div class="statusbar" aria-hidden="true"><b>9:41</b><span><i class="signal"></i><i class="wifi"></i><i class="battery"></i></span></div>'+
      (title?'<header class="mobile-header">'+(back?'<a href="'+esc(back)+'" aria-label="返回">'+icon('back',23)+'</a>':'<span></span>')+'<h1>'+esc(title)+'</h1>'+(sub||'<span></span>')+'</header>':'')+
      '<main class="scroller" id="content">'+content+'</main>'+(main?nav(main):foot)+'<div class="home-indicator" aria-hidden="true"></div><div id="layer"></div><output id="toast" role="status"></output></div>';
  }
  let toastTimer;
  function toast(message) {
    const dialog = $('#layer dialog[open]');
    let box = dialog ? $('.sheet-toast',dialog) : $('#toast');
    if (!box) {
      box = document.createElement('output');
      box.className = 'sheet-toast';
      box.setAttribute('role','status');
      dialog.append(box);
    }
    box.textContent = message;
    box.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(()=>box.classList.remove('show'),2500);
  }
  let activeTrigger;
  function sheet(title,body) {
    activeTrigger = document.activeElement;
    $('#layer').innerHTML = '<dialog class="sheet" aria-labelledby="sheet-title"><header><h2 id="sheet-title">'+esc(title)+'</h2><button class="icon-button" type="button" data-act="close-sheet" aria-label="关闭">'+icon('close',20)+'</button></header><div class="sheet-body">'+body+'</div></dialog>';
    const dialog = $('#layer dialog');
    dialog.showModal();
    dialog.addEventListener('click',e=>{if(e.target === dialog) closeSheet();});
    dialog.addEventListener('cancel',e=>{e.preventDefault();closeSheet();});
  }
  function closeSheet() {
    const dialog = $('#layer dialog');
    if (!dialog) return;
    dialog.close();
    $('#layer').replaceChildren();
    activeTrigger?.focus();
  }
  function onAction(map) {
    document.addEventListener('click',async e=>{
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      if (b.dataset.act==='close-sheet') {closeSheet();return;}
      const action = map[b.dataset.act];
      if (action) {
        try {await action(b,e);}
        catch (error) {toast(error.message || '暂时无法完成，请重试');}
      }
    });
  }
  async function copy(value,note='已复制') {
    try { await navigator.clipboard.writeText(value); }
    catch {
      const temp=document.createElement('textarea');
      temp.value=value;
      (document.querySelector('dialog[open]') || document.body).append(temp);
      temp.select();
      const done=document.execCommand('copy');
      temp.remove();
      if (!done) throw new Error('复制未完成，请长按链接复制');
    }
    toast(note);
  }
  async function shareNative(title,text,href) {
    if (navigator.share && location.protocol !== 'file:') {
      try {await navigator.share({title,text,url:href});return;}
      catch(error) {if(error.name==='AbortError') return;}
    }
    return copy(href ? text+'\n'+href : text,'已复制，可粘贴至微信');
  }
  function download(content,name) {
    const a = document.createElement('a'); a.href=content; a.download=name; a.click();
  }
  function qr(text,cell=3) {
    try {
      const code=window.qrcode(0,'M');
      code.addData(text);
      code.make();
      return code.createDataURL(cell,cell*3);
    } catch { return ''; }
  }
  const pick = (name,from=document) => from.querySelector('[name="'+name+'"]')?.value.trim() || '';
  const visitId = () => {
    let stored;
    try {stored=localStorage.getItem('dist-visitor');} catch {}
    if (!stored) {
      stored=D.uid();
      try {localStorage.setItem('dist-visitor',stored);} catch {}
    }
    return stored;
  };
  const shareURL = (p,cid) => absolute('product-detail',{p:p.id,ref:'S1001',c:cid,view:'guest'});
  const payURL = o => absolute('payment',{id:o.id,view:'guest'});
  const dateLabel = d => d ? d.slice(5).replace('-','月')+'日' : '待定';
  function reportPage(){
    if (window.parent!==window) window.parent.postMessage({type:'distribution-preview',page,href:location.href},'*');
  }
  window.addEventListener('pageshow',reportPage);
  window.UI={page,params,$,esc,url,absolute,icon,logo,image,avatar,link,btn,badge,section,subhead,field,area,select,kv,tabs,empty,row,actionBar,shell,toast,sheet,closeSheet,onAction,copy,shareNative,download,qr,pick,visitId,shareURL,payURL,dateLabel};
})();
