(() => {
  'use strict';
  const {icon,logo,esc}=window.UI;
  const prefix='distribution-preview';
  const groups=[
    {name:'首批 · 核心主流程',pages:[
      ['login','登录','user','微信或手机号登录，首次进入时绑定分销企业。'],
      ['home','首页','home','查看个人业绩，进入代客下单、营销活动和热销产品。'],
      ['products','产品列表','compass','按目的地、月份和产品类别查找授权产品。'],
      ['product-detail','产品详情','pin','选择团期，查看行程、费用及预估佣金。'],
      ['share','分享面板','share','选择小程序卡片、海报或复制推广链接。'],
      ['poster','海报生成','image','生成含销售名片和二维码的海报。'],
      ['booking','代客下单','order','按出行人、附加服务、联系信息和价格四步填写。'],
      ['payment','支付方式','card','客户在线支付，或使用分销商代付渠道。'],
      ['order-success','下单成功','check','核对订单编号和金额，查看订单或分享付款。'],
      ['contract-sign','合同签署','sign','阅读合同、核对条款并选择签署方式。'],
      ['orders','订单管理','case','按订单状态查找，打开订单续办。'],
      ['order-detail','订单详情','order','核对出行、支付、合同、售后和佣金记录。']
    ]},
    {name:'第二批 · 销售与个人服务',pages:[
      ['profile-setup','完善信息','user','补全头像、姓名和手机号，查看企业资料。'],
      ['contracts-pending','待签合同','sign','查找已付款、待签署的旅游合同。'],
      ['activities','活动中心','gift','查看进行中和即将开始的活动。'],
      ['activity-detail','活动详情','gift','核对活动规则、参与产品及额外佣金。'],
      ['aftersale','售后申请','order','为已付款订单发起改签、退订或投诉。'],
      ['me','个人中心','user','查看个人业绩和企业配置信息。'],
      ['customers','我的客户','people','新增客户、查看历史订单和登记跟进。'],
      ['commissions','我的佣金','coin','核对佣金明细和预计结算时间。'],
      ['contracts','我的合同','sign','查阅已归档合同、下载 PDF 或补发。'],
      ['favorites','我的收藏','heart','快速选用或移除已收藏产品。'],
      ['materials','素材库','image','查营销海报、推广图文、短视频和销售话术。'],
      ['messages','消息中心','bell','按分类读取订单、佣金、活动和系统通知。'],
      ['settings','设置','settings','管理个人通知偏好、反馈和登录。']
    ]}
  ];
  const pages=groups.flatMap(g=>g.pages);
  const start=new URLSearchParams(location.search).get('page');
  const initial=pages.find(x=>x[0]===start)||pages.find(x=>x[0]==='home');
  const entries=groups.map(g=>'<details class="preview-group" open><summary>'+g.name+icon('down',13)+'</summary><nav class="preview-list" aria-label="'+g.name+'">'+g.pages.map(([id,title,key])=>
    '<a href="'+id+'.html" target="phone-preview" data-preview="'+id+'">'+icon(key,15)+'<span>'+title+'</span><span>›</span></a>').join('')+'</nav></details>').join('');
  document.body.innerHTML='<header class="preview-header"><div class="preview-brand"><span class="brand-mark">'+logo+'</span><div><strong>凯撒旅业</strong><small>分销商工作台</small></div></div><div class="preview-header-actions">'+
    '<a class="muted" href="../index.html">集团业务系统</a><a id="open-standalone" class="btn secondary small" target="_blank" rel="noopener" href="'+initial[0]+'.html">打开独立页面 '+icon('external',14)+'</a></div></header>'+
    '<div class="preview-mobile"><label for="mobile-preview">选择页面</label><select id="mobile-preview">'+groups.map(g=>'<optgroup label="'+g.name+'">'+g.pages.map(([id,title])=>'<option value="'+id+'">'+title+'</option>').join('')+'</optgroup>').join('')+'</select></div>'+
    '<div class="preview-grid"><aside class="preview-rail"><div class="rail-heading"><h2>页面目录</h2><span>'+pages.length+' 页</span></div>'+entries+'</aside>'+
    '<main class="preview-stage"><figure class="preview-device"><iframe id="phone-preview" name="phone-preview" title="375×812 手机原型预览" src="'+initial[0]+'.html"></iframe></figure></main>'+
    '<aside class="preview-aside"><div><span class="badge blue">HTML 原型预览</span><h1>旅行社分销商<br>小程序</h1><p>用于分销销售的选品、客户推荐与订单办理。</p><div class="preview-meta">'+icon('scan',14)+' <b>375 × 812</b><span>iPhone X</span></div></div>'+
    '<div class="preview-context"><div class="choice-title"><span class="status-dot"></span>当前预览</div><h2 id="active-title" class="active-title"></h2><p id="active-description"></p></div>'+
    '<div class="preview-context"><div class="section-head"><h2>常用体验入口</h2></div>'+
    [['login','首次登录','user'],['product-detail','分享产品','share'],['booking','代客下单','order'],['aftersale','提交售后','sign']].map(([id,title,key])=>'<a class="menu-row" href="'+id+'.html" target="phone-preview" data-preview="'+id+'"><span class="menu-icon">'+icon(key,14)+'</span><strong>'+title+'</strong>'+icon('next',14)+'</a>').join('')+
    '</div></aside></div>';
  const frame=document.querySelector('#phone-preview');
  const standalone=document.querySelector('#open-standalone');
  const select=document.querySelector('#mobile-preview');
  function label(id,href){
    const item=pages.find(x=>x[0]===id);
    if(!item)return;
    document.querySelectorAll('.preview-list a').forEach(a=>a.setAttribute('aria-current',String(a.dataset.preview===id)));
    document.querySelector('#active-title').textContent=item[1];
    document.querySelector('#active-description').textContent=item[3];
    select.value=id;
    standalone.href=href||id+'.html';
  }
  document.querySelectorAll('[data-preview]').forEach(a=>a.addEventListener('click',()=>label(a.dataset.preview)));
  select.addEventListener('change',()=>{frame.src=select.value+'.html';label(select.value);});
  window.addEventListener('message',e=>{
    if(e.source!==frame.contentWindow || e.data?.type!==prefix) return;
    const href=new URL(e.data.href,location.href);
    if(href.origin!==location.origin || !href.pathname.startsWith(location.pathname.replace(/[^/]*$/,'')))return;
    label(e.data.page,href.href);
  });
  label(initial[0]);
})();
