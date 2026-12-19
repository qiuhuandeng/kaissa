/* 手机页共用的图标、底部面板和可读反馈。每次仅打开一个面板。 */
window.CaesarMobile=(()=>{
 const shapes={
  back:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',down:'m6 9 6 6 6-6',close:'M6 6l12 12M18 6 6 18',check:'M4 12l5 5L20 6',
  grade:'M7 4h10l5 6-10 11L2 10zM2 10h20M7 4l5 17 5-17M9 10l3-6 3 6',
  service:'M3 14v-3a9 9 0 0 1 18 0v5a5 5 0 0 1-5 5h-4M3 12h4v6H5a2 2 0 0 1-2-2zM21 12h-4v6h2a2 2 0 0 0 2-2z',
  gift:'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C2 8 5 1 8 3c2 1 4 5 4 5Zm0 0c10 0 7-7 4-5-2 1-4 5-4 5Z',
  family:'M12 20S2.5 14 2.5 8.4C2.5 3 9 1 12 6c3-5 9.5-3 9.5 2.4C21.5 14 12 20 12 20ZM8 11h2l2-3 2 6 1-3h2',
  trade:'M3 8h17l-5-5M21 16H4l5 5M6 5 3 8M18 19l3-3',
  history:'M4 5v5h5M4 10a8.5 8.5 0 1 1 0 5M12 7v5l3 2',
  coin:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7l1.4 3.5L17 12l-3.6 1.4L12 17l-1.4-3.6L7 12l3.6-1.5Z',
  person:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  code:'M4 8V4h4m8 0h4v4M4 16v4h4m8 0h4v-4M3 12h18M8 8v8m4-8v8m4-8v8',
  ticket:'M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6ZM15 5v2m0 4v2m0 4v2',
  arrow:'M4 12h16m-6-6 6 6-6 6',share:'M8 12c1-3 4-5 7-5h1V3l6 6-6 6v-4h-2c-2 0-4 1-6 4ZM9 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  case:'M5 7h14a2 2 0 0 1 2 2v10H3V9a2 2 0 0 1 2-2ZM8 7V4h8v3M7 10v5m10-5v5M7 19v2m10-2v2',
  calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 15h3',
  info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v5M12 8v.1',
  add:'M5 12h14M12 5v14',minus:'M5 12h14',filter:'M3 6h18M6 12h12M9 18h6'
 };
 const icon=k=>`<svg class="m-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="${shapes[k]}"/></svg>`;
 const esc=CustomerPolicy.esc;
 const sheet=document.createElement('dialog');
 sheet.className='m-sheet';sheet.setAttribute('aria-labelledby','mSheetTitle');
 document.querySelector('.mobile-frame').append(sheet);
 let lastFocus=null,timer;
 const close=()=>{if(sheet.open)sheet.close();};
 function open(title,content,footer='',back=''){
  if(!sheet.open)lastFocus=document.activeElement;
  sheet.innerHTML=`<div class="m-handle"></div><header>${back||'<span></span>'}<h2 id="mSheetTitle">${esc(title)}</h2><button type="button" aria-label="关闭" data-sheet-close>${icon('close')}</button></header>
   <div class="m-scroll">${content}</div><div role="alert" class="m-alert"></div>${footer?'<footer>'+footer+'</footer>':''}`;
  if(!sheet.open)sheet.showModal();
  sheet.querySelector('[data-sheet-close]').focus({preventScroll:true});
  sheet.querySelector('.m-scroll').scrollTop=0;
  return sheet;
 }
 sheet.addEventListener('click',e=>{
  if(e.target.closest('[data-sheet-close]')||(e.target===sheet&&e.clientY<sheet.getBoundingClientRect().top))close();
 });
 // 拖动标题区关闭面板，内容区域仍可上下滚动。
 let drag=null;
 sheet.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||e.target.closest('button')||!e.target.closest('.m-handle,header'))return;
  drag={id:e.pointerId,y:e.clientY};
  sheet.setPointerCapture(e.pointerId);
 });
 sheet.addEventListener('pointermove',e=>{
  if(drag?.id===e.pointerId)sheet.style.transform='translateY('+Math.max(0,e.clientY-drag.y)+'px)';
 });
 function endDrag(e){
  if(drag?.id!==e.pointerId)return;
  if(e.type==='pointerup'&&e.clientY-drag.y>=72)close();
  sheet.style.transform='';drag=null;
 }
 sheet.addEventListener('pointerup',endDrag);
 sheet.addEventListener('pointercancel',endDrag);
 sheet.addEventListener('lostpointercapture',endDrag);
 sheet.addEventListener('input',()=>{sheet.querySelector('.m-alert').textContent='';});
 sheet.addEventListener('close',()=>{
  if(sheet.open)return;
  sheet.replaceChildren();
  if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});
 });
 function notify(msg,error=false){
  if(sheet.open&&error){sheet.querySelector('.m-alert').textContent=msg;return;}
  const el=document.getElementById('feedback');
  if(!el)return;
  clearTimeout(timer);el.hidden=false;el.textContent=msg;
  timer=setTimeout(()=>{el.hidden=true;el.textContent='';},3000);
 }
 function fit(){
  if(!window.visualViewport)return;
  const v=window.visualViewport;
  sheet.style.setProperty('--visible-height',v.height+'px');
  sheet.style.setProperty('--kbd',Math.max(0,innerHeight-v.height-v.offsetTop)+'px');
  if(sheet.open&&sheet.contains(document.activeElement)&&document.activeElement.matches('input,textarea'))document.activeElement.scrollIntoView({block:'nearest'});
 }
 window.visualViewport?.addEventListener('resize',fit);fit();
 return {icon,sheet,open,close,notify};
})();
