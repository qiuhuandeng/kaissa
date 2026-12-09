(() => {
  'use strict';
  const D=window.Dist,U=window.UI,C=window.Core;
  const {page,params,$,esc,url,icon,logo,image,avatar,link,btn,badge,section,field,kv,tabs,empty,actionBar,shell,toast,sheet,onAction,copy,shareNative,download,qr,shareURL}=U;
  const {s,money}=D;

  function loadImage(source){
    return new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>resolve(img);
      img.onerror=()=>reject(new Error('图片暂时无法读取'));
      img.src=source;
    });
  }
  function cover(ctx,img,x,y,w,h){
    const factor=Math.max(w/img.width,h/img.height);
    const sw=w/factor,sh=h/factor;
    ctx.drawImage(img,(img.width-sw)/2,(img.height-sh)/2,sw,sh,x,y,w,h);
  }
  function write(ctx,text,x,y,size,color,max,bold=false){
    ctx.fillStyle=color;
    ctx.font=(bold?'700 ':'500 ')+size+'px "PingFang SC", sans-serif';
    if(max)ctx.fillText(text,x,y,max);
    else ctx.fillText(text,x,y);
  }
  async function renderPoster(item,theme,destination){
    const canvas=document.createElement('canvas');
    canvas.width=600;canvas.height=760;
    const ctx=canvas.getContext('2d');
    const [picture,seller,code]=await Promise.all([
      loadImage('assets/'+item.image+'.webp'),loadImage(s.profile.avatar||'assets/sales-avatar.webp'),loadImage(qr(destination,5))
    ]);
    const looks=[
      {background:'#ffffff',accent:'#145cd0',ink:'#123151',img:[0,0,600,385],brandY:35,title:452,footer:593},
      {background:'#0e2346',accent:'#ffb35f',ink:'#ffffff',img:[26,64,548,315],brandY:28,title:454,footer:595},
      {background:'#fff4e8',accent:'#a14920',ink:'#4c3024',img:[0,82,600,350],brandY:24,title:502,footer:614}
    ];
    const v=looks[theme];
    ctx.fillStyle=v.background;ctx.fillRect(0,0,600,760);
    cover(ctx,picture,...v.img);
    if(theme===0){ctx.fillStyle='#0c285dbe';ctx.fillRect(18,16,288,43);}
    const brandColor=theme===0?'#fff':v.ink;
    ctx.fillStyle=theme===2?'#bd641f':'#1677ff';ctx.fillRect(28,v.brandY-13,24,24);
    ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(33,v.brandY+5);ctx.lineTo(48,v.brandY-8);ctx.lineTo(42,v.brandY+7);ctx.lineTo(39,v.brandY+2);ctx.closePath();ctx.fill();
    write(ctx,s.profile.company,62,v.brandY+6,20,brandColor,245,true);
    write(ctx,item.title,28,v.title,38,v.ink,544,true);
    write(ctx,item.sub,28,v.title+40,22,v.accent,544);
    if(item.price) write(ctx,money(item.price)+' 起',28,v.title+85,35,v.accent,360,true);
    ctx.save();
    ctx.beginPath();ctx.arc(62,v.footer+35,32,0,2*Math.PI);ctx.clip();
    cover(ctx,seller,30,v.footer+3,64,64);
    ctx.restore();
    write(ctx,s.profile.name,108,v.footer+28,25,v.ink,220,true);
    write(ctx,s.profile.phone,108,v.footer+57,19,v.ink,220);
    ctx.imageSmoothingEnabled=false;ctx.drawImage(code,449,v.footer-9,113,113);
    write(ctx,'扫码查看详情',450,v.footer+123,15,v.ink,116);
    return canvas;
  }
  function poster(){
    const a=D.activities.find(x=>x.id===params.get('a'));
    const p=params.has('p')?D.product(params.get('p')):D.catalog[0];
    if(!a&&!p)return C.missing('产品暂不可售');
    const cid=params.get('c');
    const item=a?{title:a.title,image:a.image,sub:a.sub}:{title:p.title,image:p.image,sub:p.feature,price:p.retail};
    const destination=a?U.absolute('activity-detail',{a:a.id,ref:'S1001',c:cid}):shareURL(p,cid);
    const themes=['清新图文','深蓝商务','暖色旅行'];
    let theme=0, current=null, pending=0;
    shell('<div class="poster-stage"><img id="poster-image" alt="带销售名片与二维码的海报预览"><p id="poster-status" class="muted" role="status">正在生成海报</p></div>'+
      section('选择模板','<div class="template-picker grid grid-cols-3">'+themes.map((t,i)=>btn(t,'template','template t'+i+(i===0?' selected':''),'','data-index="'+i+'" aria-pressed="'+(i===0)+'"')).join('')+'</div>'),
      {title:a?'活动海报':'生成产品海报',back:a?url('activity-detail',{a:a.id}):url('product-detail',{p:p.id,c:cid}),foot:actionBar(btn('保存到相册','save-poster','btn secondary','download'),btn('分享给微信好友','share-poster','btn primary','chat'))});
    async function paint(){
      const id=++pending;
      current=null;
      $('#poster-status').textContent='正在生成海报';
      try {
        const canvas=await renderPoster(item,theme,destination);
        if(id!==pending)return;
        current=canvas;
        $('#poster-image').src=canvas.toDataURL('image/png');
        $('#poster-status').textContent='';
      } catch (e) {$('#poster-status').textContent=e.message;}
    }
    paint();
    onAction({
      template:b=>{theme=Number(b.dataset.index);document.querySelectorAll('.template').forEach(t=>{t.classList.toggle('selected',t===b);t.setAttribute('aria-pressed',String(t===b));});return paint();},
      'save-poster':()=>{if(!current)throw new Error('请等待海报生成');download(current.toDataURL(),'旅行海报-'+item.title+'.png');toast('已下载海报图片');},
      'share-poster':async()=>{
        if(!current)throw new Error('请等待海报生成');
        const blob=await new Promise(resolve=>current.toBlob(resolve));
        const file=new File([blob],'旅行海报.png',{type:'image/png'});
        if(navigator.canShare?.({files:[file]})){
          try {await navigator.share({title:item.title,files:[file]});return;}
          catch(e){if(e.name==='AbortError')return;}
        }
        sheet('分享旅行海报','<p>可下载图片后在微信中发送，也可复制海报里的访问链接。</p>'+btn('复制推广链接','copy-poster','btn primary','link')+btn('下载海报图片','save-poster','btn secondary','download'));
      },
      'copy-poster':()=>copy(destination,'已复制推广链接')
    });
  }

  function activities(){
    let current='进行中';
    const labels=['进行中','即将开始'];
    function render(){
      shell('<div class="filter-card">'+tabs(labels,current,'campaign-tab')+'</div><div class="stack list-top">'+D.activities.filter(x=>x.ongoing===(current===labels[0])).map(a=>
        '<article class="campaign-card">'+C.campaignCard(a)+'<div><span>'+esc(a.dates)+'</span><strong>'+esc(a.sub)+'</strong></div></article>').join('')+'</div>',{title:'活动中心',back:url('home')});
    }
    render();
    onAction({'campaign-tab':b=>{current=labels[Number(b.dataset.index)];render();}});
  }
  function activityDetail(){
    const a=D.activities.find(x=>x.id===(params.get('a')||'winter'));
    const cid=params.get('c')||'';
    const ref=params.get('ref');
    if(!a)return C.missing('活动已下架','activities');
    if(D.sellers[ref]){
      const guestRows=a.products.map(id=>{
        const p=D.product(id);
        return '<a class="product-card" href="'+url('product-detail',{p:id,ref,c:cid,view:'guest'})+'"><div class="product-thumb">'+image(p.image,p.to)+'</div>'+
          '<div class="product-copy"><strong>'+esc(p.title)+'</strong><p>'+esc(p.feature)+'</p><b>'+money(p.retail)+' 起</b></div>'+icon('next',15)+'</a>';
      }).join('');
      shell(C.campaignCard(a)+section('活动时间','<p>'+esc(a.dates)+'</p>','list-top')+
        '<div class="section-head"><h2>活动线路</h2></div><div class="stack">'+guestRows+'</div>',{title:'旅行活动'});
      return;
    }
    shell(C.campaignCard(a)+section('活动规则',kv('活动时间',esc(a.dates))+'<p>'+esc(a.rules)+'</p>','list-top')+
      section('佣金调整',a.products.map(id=>{const p=D.product(id);return kv(p.title,p.bonus&&a.ongoing?'每单加奖 '+money(p.bonus):'按基础佣金');}).join(''))+
      '<div class="section-head"><h2>适用产品</h2></div><div class="stack">'+a.products.map(id=>C.productCard(D.product(id),'',cid)).join('')+'</div>',
      {title:'活动详情',back:url('activities'),foot:actionBar(link('查看适用产品',url('products',{a:a.id,c:cid}),'btn secondary'),link('生成活动海报',url('poster',{a:a.id,c:cid})))});
  }
  function materials(){
    const groups=['产品海报','图文素材','短视频','话术模板'];
    const assets=[
      {id:'m1',group:0,title:'云南大理丽江双飞 6 日游 · 海报',image:'dali',p:'dali',uses:36,text:'洱海骑行、丽江古城与玉龙雪山，六天看尽云南好风光。'},
      {id:'m2',group:0,title:'日本本州经典 7 日游 · 海报',image:'japan',p:'japan',uses:22,text:'富士山、京都与东京，一次走访本州经典路线。'},
      {id:'m3',group:1,title:'亚龙湾度假攻略',image:'sanya',p:'sanya',uses:13,text:'亚龙湾适合亲子海滨度假，行程包含往返机票和海景酒店。出发日期可按出行需要选择。'},
      {id:'m4',group:2,title:'云南山海 · 目的地短片',image:'dali',p:'dali',uses:17,text:'洱海边迎风骑行，远望玉龙雪山。'},
      {id:'m5',group:3,title:'节假日跟团游推荐话术',image:'thai',p:'thai',uses:9,text:'您好，这条线路覆盖主要景点。我可以先帮您核对出发日期、同行人数和费用明细。'}
    ];
    let current=0;
    const get=b=>assets.find(asset=>asset.id===b.dataset.id);
    const count=a=>a.uses+(s.materialUses[a.id]||0);
    const used=a=>{
      s.materialUses[a.id]=(s.materialUses[a.id]||0)+1;
      D.save();
      const label=$('[data-uses="'+a.id+'"]');
      if(label)label.textContent='使用 '+count(a)+' 次';
    };
    function render(){
      const rows=assets.filter(a=>a.group===current).map(a=>{
        const data='data-id="'+a.id+'"';
        return '<article class="panel material-card"><div class="material-heading">'+image(a.image,'')+'<div><strong>'+esc(a.title)+'</strong><p data-uses="'+a.id+'">使用 '+count(a)+' 次</p></div></div><div class="inline-actions">'+
          btn('预览','preview','btn secondary small','',data)+btn('一键转发','forward','btn secondary small','',data)+btn('保存到本地','save-material','btn secondary small','',data)+btn('复制文案','copy-material','btn secondary small','',data)+'</div></article>';
      }).join('');
      shell('<div class="filter-card">'+tabs(groups,groups[current],'material-tab')+'</div><div class="list-top">'+rows+'</div>',{title:'素材库',back:url('me')});
    }
    render();
    onAction({
      'material-tab':b=>{current=Number(b.dataset.index);render();},
      preview:b=>{
        const a=get(b),p=D.product(a.p);
        const preview=a.group===2?'<video src="assets/yunnan-preview.webm" poster="assets/dali.webp" controls playsinline preload="metadata"></video>':image(a.image,p.to);
        sheet(a.title,'<div class="material-preview">'+preview+'<p>'+esc(a.text)+'</p></div>'+(a.group===0?link('用我的名片生成海报',url('poster',{p:a.p})):''));
      },
      forward:b=>{const a=get(b);used(a);return shareNative(a.title,a.text,shareURL(D.product(a.p)));},
      'save-material':b=>{
        const a=get(b);used(a);
        if(a.group===3){download('data:text/plain;charset=utf-8,'+encodeURIComponent(a.text),a.title+'.txt');return;}
        if(a.group===0){location.href=url('poster',{p:a.p});return;}
        download(a.group===2?'assets/yunnan-preview.webm':'assets/'+a.image+'.webp',a.title+(a.group===2?'.webm':'.webp'));toast('已启动素材下载');
      },
      'copy-material':b=>{const a=get(b);used(a);return copy(a.text,'已复制素材文案');}
    });
  }
  window.MediaTools={loadImage,cover,write};
  ({poster,activities,'activity-detail':activityDetail,materials})[page]?.();
})();
