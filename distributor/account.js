(() => {
  'use strict';
  const D=window.Dist,U=window.UI,C=window.Core,T=window.Trans;
  const {page,params,$,esc,url,icon,logo,image,avatar,link,btn,badge,section,field,area,select,kv,tabs,empty,row,actionBar,shell,toast,sheet,closeSheet,onAction,copy,download,pick}=U;
  const {s,money}=D;
  const queryId=params.get('id');
  const orderLink=C.orderURL;

  function profileSetup(){
    let photo=s.profile.avatar;
    shell(section('销售头像','<div class="profile-edit">'+avatar(s.profile.name,'large')+'<label class="upload"><span>选择头像</span><input name="avatar" type="file" accept="image/*"></label></div>')+
      section('基本信息',field('真实姓名','name',s.profile.name,'输入姓名')+field('手机号','phone',s.profile.phone,'输入手机号','tel'))+
      section('企业资料',kv('所属企业',esc(s.profile.company))+kv('所属门店',esc(s.profile.store))+kv('销售等级',esc(s.profile.level))+
      '<div class="feature-tags">'+D.productLines.map(line=>badge(line)).join('')+'</div>'),
      {title:'完善个人信息',back:url('login'),foot:actionBar(btn('保存并进入首页','save-profile'))});
    $('[name=avatar]').addEventListener('change',async e=>{
      const file=e.target.files[0];
      if(!file)return;
      const source=URL.createObjectURL(file);
      try {
        const img=await MediaTools.loadImage(source);
        const canvas=document.createElement('canvas');canvas.width=canvas.height=144;
        MediaTools.cover(canvas.getContext('2d'),img,0,0,144,144);
        photo=canvas.toDataURL('image/jpeg',.85);
        $('.profile-edit .avatar img').src=photo;
      } catch { toast('请选用可读取的图片'); }
      finally {URL.revokeObjectURL(source);}
    });
    onAction({'save-profile':()=>{s.bound=true;s.signedIn=true;s.completedProfile=true;Object.assign(s.profile,{avatar:photo,name:pick('name')||s.profile.name,phone:pick('phone')||s.profile.phone});D.save();location.href=url('home');}});
  }
  function me(){
    const current=params.get('view')==='performance';
    if(current){
      const perf=C.performance();
      shell(section('2026 年 12 月',kv('成交金额',money(perf.amount))+kv('预估佣金',money(perf.commission))+kv('成交订单',perf.count+' 笔'))+
        section('业绩明细',s.orders.filter(o=>o.paid).slice(0,4).map(o=>'<a class="object-row" href="'+orderLink(o)+'">'+T.orderTitle(o)+'<strong>'+money(o.total)+'</strong></a>').join('')),
        {title:'个人业绩',back:url('home')});
      return;
    }
    shell('<div class="profile-panel"><div class="person">'+avatar(s.profile.name,'large')+'<div><h1>'+esc(s.profile.name)+'</h1><p>'+esc(s.profile.company)+' · '+esc(s.profile.store)+'</p></div>'+badge(s.profile.level,'orange')+'</div><div class="feature-tags">'+
      D.productLines.map(line=>badge(line)).join('')+'</div></div>'+C.performanceCard()+
      '<div class="panel menu-list list-top">'+[
        ['我的客户','people','customers'],['我的佣金','coin','commissions'],['我的合同','sign','contracts'],['我的收藏','heart','favorites'],
        ['素材库','image','materials'],['消息中心','bell','messages'],['设置','settings','settings']
      ].map(([t,i,f])=>row(t,i,url(f))).join('')+'</div>',{title:'我的',main:'me'});
  }
  function pending(){
    const records=s.orders.filter(o=>o.paid&&!o.signed);
    shell(records.length?'<div class="stack">'+records.map(o=>'<article class="order-card"><div class="order-card-head"><span>'+esc(o.id)+'</span>'+badge('待签署','orange')+'</div>'+
      T.orderTitle(o)+kv('游客姓名',o.travelers.map(t=>D.mask(t.name)).join('、'))+kv('订单金额',money(o.total))+kv('签署截止',D.addDays(o.date,-1)+' 18:00')+
      link('办理签署',C.signURL(o),'btn primary small')+'</article>').join('')+'</div>':empty('没有待签合同','已签文件可在我的合同查看','sign')+link('查看我的合同',url('contracts'),'btn secondary'),
      {title:'待签合同',back:url('home')});
  }
  function aftersale(){
    const o=queryId?D.order(queryId):s.orders.find(o=>o.status==='已确认');
    if(!o)return C.missing('订单未找到','orders');
    if(o.ticket){location.replace(orderLink(o));return;}
    if(!o.paid)return C.missing('该订单暂无可申请的售后','orders');
    let file='';
    const mode=params.get('type');
    shell('<div class="panel">'+T.orderTitle(o)+kv('订单编号',esc(o.id))+'</div>'+section('申请信息',
      select('售后类型','type',['改签','退订','投诉'],mode||'改签')+area('申请原因','reason','游客行程有变，希望调整出行日期。','说明售后原因')+
      '<label class="upload"><span>'+icon('plus',16)+' 上传凭证</span><input name="proof" type="file" accept="image/*,application/pdf"></label><p class="muted">工单提交后由后台处理，在订单详情查看进度。</p>'),
      {title:'售后申请',back:orderLink(o),foot:actionBar(btn('提交售后申请','send-case'))});
    $('[name=proof]').addEventListener('change',e=>{file=e.target.files[0]?.name||'';e.target.previousElementSibling.textContent=file||'上传凭证';});
    onAction({'send-case':()=>{if(o.ticket)return;o.ticket={id:'SH'+D.nowISO().slice(0,10).replaceAll('-','')+String(Date.now()).slice(-6),type:pick('type'),reason:pick('reason')||'游客申请售后，待后台核对。',file,state:'后台处理中',created:D.nowISO().slice(0,10)};o.status='售后中';D.save();location.href=orderLink(o);}});
  }
  function customers(){
    let selected=D.customer(queryId),keyword='';
    const ordersFor=c=>s.orders.filter(o=>o.cid===c.id);
    const booked=c=>ordersFor(c).filter(o=>o.paid);
    function results(){
      const list=s.customers.filter(c=>(c.name+c.fullName+c.phone+c.tag).includes(keyword));
      $('#customer-list').innerHTML=list.length?list.map(c=>{
        const past=booked(c);
        const latest=past.map(o=>o.created).sort().at(-1);
        return '<a class="customer-card" href="'+url('customers',{id:c.id})+'">'+avatar(c.name,'mini',false)+'<div><strong>'+esc(c.name)+'</strong> '+badge(c.tag)+'<p>'+C.maskPhone(c.phone)+'</p><p>累计 '+money(past.reduce((n,o)=>n+o.total-(o.refund||0),0))+' · 最近成交 '+esc(latest||'暂无')+'</p></div>'+icon('next',15)+'</a>';
      }).join(''):empty('暂无匹配客户','可新增客户或调整搜索条件','people');
    }
    function render(){
      if(selected){
        const c=selected;
        const attribution=D.attribution(c.id);
        shell('<div class="panel"><div class="person">'+avatar(c.name,'large',false)+'<div><h1>'+esc(c.name)+'</h1><p>'+C.maskPhone(c.phone)+'</p></div>'+badge(c.tag)+'</div>'+
          (attribution?kv('分享归属',esc(D.sellers[attribution.salesId])):'')+'</div>'+
          section('历史订单',ordersFor(c).map(o=>'<a class="object-row" href="'+orderLink(o)+'">'+T.orderTitle(o)+badge(o.status,C.statusTone(o.status))+'</a>').join('')||empty('暂无历史订单','可选择产品为客户下单'))+
          section('沟通记录',c.follow.map(note=>'<div class="follow-note"><small>'+esc(note.date)+'</small><p>'+esc(note.text)+'</p></div>').join('')||empty('暂无跟进记录','','chat'))+
          '<div class="inline-actions">'+btn('添加跟进','follow','btn secondary','plus')+'</div>',
          {title:'客户详情',back:url('customers'),foot:actionBar(link('推荐产品',url('products',{c:c.id}),'btn secondary'),link('新建订单',url('products',{c:c.id,mode:'booking'})))});
        return;
      }
      shell('<div class="flex gap-3"><label class="searchbox grow">'+icon('search',17)+'<input name="customer-search" aria-label="搜索客户" placeholder="搜索姓名、手机号或标签" value="'+esc(keyword)+'"></label>'+btn('新增','new-customer','btn primary','plus')+'</div>'+
        '<div class="stack list-top" id="customer-list"></div>',{title:'我的客户',back:url('me')});
      $('[name=customer-search]').addEventListener('input',e=>{keyword=e.target.value.trim();results();});
      results();
    }
    render();
    onAction({
      'new-customer':()=>sheet('新增客户',field('姓名','new-name','赵晨','输入客户姓名')+field('手机号','new-phone','13500135044','输入手机号','tel')+field('标签','new-tag','亲子出游','输入客户标签')+btn('保存客户','store-customer')),
      'store-customer':()=>{const c=D.upsertCustomer(pick('new-name')||'赵晨',pick('new-phone')||'13500135044',pick('new-tag')||'新客户');location.href=url('customers',{id:c.id});},
      follow:()=>sheet('添加跟进',area('跟进内容','follow-note','已确认计划出发月份，待核对同行人数。','输入沟通记录')+btn('保存跟进','save-follow')),
      'save-follow':()=>{const value=pick('follow-note');if(!value)return;selected.follow.unshift({date:D.nowISO().slice(0,10),text:value});D.save();closeSheet();render();toast('已保存跟进');}
    });
  }
  function commissions(){
    let current='待结算';
    const labels=['待结算','已结算'];
    function render(){
      const all=s.orders.filter(o=>o.paid);
      const sum=list=>list.reduce((n,o)=>n+D.commission(o),0);
      const settled=all.filter(o=>o.settled);
      const waiting=all.filter(o=>!o.settled);
      const eligible=o=>o.finished&&D.addDays(o.finished,15)<=D.nowISO().slice(0,10)&&!o.ticket;
      const month=D.nowISO().slice(0,7);
      const rows=(current===labels[0]?waiting:settled).map(o=>{
        const p=D.product(o.pid);
        const expected=D.addDays(o.finished||D.addDays(o.date,p.days-1),15);
        return '<a class="panel commission-row" href="'+orderLink(o)+'"><div><small>'+esc(o.id)+'</small><strong>'+esc(p.title)+'</strong><p>成交 '+money(o.total)+' · 基础比例 '+Math.round(p.rate*100)+'%</p><p>'+(!o.settled?(eligible(o)?'可结算 · ':'预计结算 ')+expected:'已结算 · '+(o.settledAt||expected))+(o.refund?' · 已按实收重算':'')+'</p></div><b>'+money(D.commission(o))+'</b></a>';
      }).join('');
      shell('<div class="commission-summary"><div><small>可提现金额</small><strong>'+money(sum(settled))+'</strong></div><div class="grid grid-cols-3">'+
        [['待结算金额',sum(waiting)],['本月已结算',sum(settled.filter(o=>o.settledAt?.startsWith(month)))],['累计佣金',sum(all)]].map(([label,n])=>'<span><small>'+label+'</small><b>'+money(n)+'</b></span>').join('')+
        '</div></div><p class="fund-note">出行结束 T+15 天进入可结算。提现由企业主或财务在 Web 后台办理。</p>'+
        '<div class="filter-card">'+tabs(labels,current,'commission-tab')+'</div><div class="list-top">'+(rows||empty('暂无佣金记录'))+'</div>',
        {title:'我的佣金',back:url('me')});
    }
    render();
    onAction({'commission-tab':b=>{current=labels[Number(b.dataset.index)];render();}});
  }

  async function contractPDF(o,p){
    const title='旅游合同 '+o.id;
    const canvas=document.createElement('canvas');canvas.width=920;canvas.height=1300;
    const ctx=canvas.getContext('2d');
    const plain=document.createElement('div');plain.innerHTML=C.contractText(p,o);
    ctx.fillStyle='#fff';ctx.fillRect(0,0,920,1300);
    MediaTools.write(ctx,title,65,76,38,'#1a3251',790,true);
    let y=124;
    for(const line of plain.children){
      if(y>1150)break;
      MediaTools.write(ctx,line.textContent,65,y,line.tagName==='H4'?20:19,'#233650',790,line.tagName==='H4');
      y+=37;
    }
    if(o.signature){
      const sign=await MediaTools.loadImage(o.signature);
      MediaTools.write(ctx,'游客签名',65,1030,20,'#233650',200,true);
      ctx.drawImage(sign,65,1038,290,106);
    }
    MediaTools.write(ctx,'签署时间：'+o.signedAt+'      签署方式：'+(o.signMode||'游客手机验证码签')+'      原型演示合同',65,1220,18,'#28465f',790);
    const jpg=atob(canvas.toDataURL('image/jpeg',.88).split(',')[1]);
    let pdf='%PDF-1.4\n', offsets=[0];
    const add=(object)=>{offsets.push(pdf.length);pdf+=offsets.length-1+' 0 obj\n'+object+'\nendobj\n';};
    add('<< /Type /Catalog /Pages 2 0 R >>');
    add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Doc 4 0 R >> >> /Contents 5 0 R >>');
    add('<< /Type /XObject /Subtype /Image /Width 920 /Height 1300 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n'+jpg+'\nendstream');
    const draw='q 595 0 0 842 0 0 cm /Doc Do Q';
    add('<< /Length '+draw.length+' >>\nstream\n'+draw+'\nendstream');
    const xref=pdf.length;
    pdf+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+
      'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
    const blob=new Blob([Uint8Array.from(pdf,c=>c.charCodeAt(0))],{type:'application/pdf'});
    const address=URL.createObjectURL(blob);
    download(address,title+'.pdf');
    setTimeout(()=>URL.revokeObjectURL(address),1500);
  }
  function contracts(){
    const id=queryId;
    const o=id?D.order(id):null;
    let keyword='';
    function render(){
      if(id){
        if(!o?.signed)return C.missing('已签合同未找到','contracts');
        const p=D.product(o.pid);
        shell(section('合同档案',kv('订单号',esc(o.id))+kv('签署日期',esc(o.signedAt))+kv('签署状态','已归档')+
          '<div class="contract-paper" tabindex="0">'+C.contractText(p,o)+'</div>'+(o.signature?'<div class="signature-record"><strong>游客签名</strong><img src="'+esc(o.signature)+'" alt="游客手写签名"></div>':'')),
          {title:'合同详情',back:url('contracts'),foot:actionBar(btn('下载 PDF','download-contract','btn secondary','download'),btn('补发给游客','send-contract','btn primary','share'))});
        return;
      }
      shell('<label class="searchbox">'+icon('search',18)+'<input name="contract-search" aria-label="搜索合同" placeholder="搜索订单号、产品名或游客" value="'+esc(keyword)+'"></label><div id="contract-list" class="list-top stack"></div>',
        {title:'我的合同',back:url('me')});
      function list(){
        const rows=s.orders.filter(o=>o.signed && (o.id+D.product(o.pid).title+o.contact+D.mask(o.contact)).includes(keyword));
        $('#contract-list').innerHTML=rows.length?rows.map(o=>'<a class="panel contract-record" href="'+url('contracts',{id:o.id})+'">'+T.orderTitle(o)+kv('订单号',esc(o.id))+kv('签署日期',esc(o.signedAt))+badge('已归档','green')+'</a>').join(''):empty('暂无相符合同','可切换关键词或前往待签合同','sign');
      }
      $('[name=contract-search]').addEventListener('input',e=>{keyword=e.target.value.trim();list();});
      list();
    }
    render();
    onAction({
      'download-contract':()=>contractPDF(o,D.product(o.pid)),
      'send-contract':()=>sheet('补发合同给游客','<p>请核对接收人 '+D.mask(o.contact)+' · '+C.maskPhone(o.phone)+'。</p>'+btn('复制档案链接','copy-contract','btn primary','link')+btn('下载 PDF 文件','download-contract','btn secondary','download')),
      'copy-contract':()=>copy(U.absolute('contracts',{id:o.id}),'档案链接已复制，可补发给游客')
    });
  }
  function favorites(){
    const current=s.favorites.map(D.product).filter(Boolean);
    shell(current.length?'<div class="stack">'+current.map(p=>'<div>'+C.productCard(p)+btn('移除收藏','remove-favorite','btn text-btn small','','data-id="'+p.id+'"')+'</div>').join('')+'</div>':
      empty('暂无收藏产品','收藏常用产品，方便快速推荐','heart')+link('去选品',url('products'),'btn secondary'),{title:'我的收藏',back:url('me')});
  }
  function messages(){
    const labels=['订单消息','佣金通知','营销活动','系统公告'];
    const records=[
      ['M1',0,'客户已支付订单','日本本州经典7日游订单款已到账，可办理合同签署。','12-09 10:30',orderLink(s.orders.find(o=>o.pid==='japan'&&!o.signed)||s.orders[0])],
      ['M2',0,'出发前资料已更新','三亚亚龙湾5日自由行已更新出发安排。','12-08 16:20',url('orders',{tab:'待出行'})],
      ['M3',1,'佣金可在个人中心查看','已完成订单佣金及预估日期已更新。','12-08 11:00',url('commissions')],
      ['M4',2,'冬日山海旅行季进行中','推广指定线路，每单活动加奖 ¥80 起。','12-07 09:15',url('activity-detail',{a:'winter'})],
      ['M5',3,'分销企业授权已更新','请在个人档案中核对可销售的产品线。','12-05 09:00',url('me')],
      ['M6',3,'服务时间公告','客服每日 09:00 至 20:00 可联系。','12-01 12:10','']
    ];
    let current=0;
    function render(){
      shell('<div class="filter-card">'+tabs(labels,labels[current],'message-tab')+'</div><div class="stack list-top">'+records.filter(m=>m[1]===current).map(([id,,title,text,date])=>
        '<button type="button" class="panel message-card" data-act="read-message" data-id="'+id+'"><strong>'+(!s.readMessages.includes(id)?'<i></i>':'')+title+'</strong><p>'+text+'</p><small>'+date+'</small></button>').join('')+'</div>',
        {title:'消息中心',back:url('home')});
    }
    render();
    onAction({'message-tab':b=>{current=Number(b.dataset.index);render();},'read-message':b=>{
      const [id,,title,text,date,href]=records.find(m=>m[0]===b.dataset.id);
      if(!s.readMessages.includes(id))s.readMessages.push(id);
      D.save();render();
      sheet(title,'<p>'+text+'</p><small class="muted">'+date+'</small>'+(href?'<div class="button-stack">'+link('查看相关信息',href)+'</div>':''));
    }});
  }
  function settings(){
    shell('<div class="panel menu-list">'+[
      ['账号与安全','user','security'],['通知偏好','bell','notify'],['关于我们','compass','about'],['意见反馈','chat','feedback']
    ].map(([t,i,key])=>btn(t,key,'menu-row',i)).join('')+'</div><div class="button-stack">'+btn('退出登录','logout','btn secondary')+'</div>',
    {title:'设置',back:url('me')});
    onAction({
      security:()=>sheet('账号与安全',kv('绑定企业',esc(s.profile.company))+kv('已绑定手机号',C.maskPhone(s.profile.phone))+kv('登录方式','微信 / 手机验证码')),
      notify:()=>{
        sheet('通知偏好',[['orders','订单通知'],['commissions','佣金通知'],['campaigns','活动通知']].map(([key,label])=>'<label class="choice-row switch">'+label+'<input type="checkbox" name="'+key+'" '+(s.notifications[key]?'checked':'')+'></label>').join('')+btn('保存通知偏好','save-notify'));
      },
      'save-notify':()=>{Object.keys(s.notifications).forEach(k=>{s.notifications[k]=$('.sheet [name="'+k+'"]').checked;});D.save();closeSheet();toast('通知偏好已保存');},
      about:()=>sheet('关于我们','<div class="person"><span class="brand-mark">'+logo+'</span><div><strong>凯撒旅业 · 旅行社分销商</strong><p>产品推荐及代客预订工作台</p></div></div>'),
      feedback:()=>sheet('意见反馈',area('反馈内容','feedback-text','希望在产品中心增加出行日期排序。','填写问题或建议')+btn('提交反馈','save-feedback')),
      'save-feedback':()=>{const feedback=pick('feedback-text');if(!feedback)return;s.feedback.push({text:feedback,date:D.nowISO()});D.save();closeSheet();toast('反馈已提交');},
      logout:()=>sheet('退出登录','<p>退出后可使用已绑定企业的账号再次登录。</p>'+btn('确认退出','do-logout')),
      'do-logout':()=>{s.signedIn=false;D.save();D.storeDraft(null);location.href=url('login');}
    });
  }
  const handlers={'profile-setup':profileSetup,me,'contracts-pending':pending,aftersale,customers,commissions,contracts,messages,settings};
  if(page==='favorites'){
    favorites();
    onAction({'remove-favorite':b=>{s.favorites=s.favorites.filter(id=>id!==b.dataset.id);D.save();favorites();toast('已移除收藏');}});
  } else handlers[page]?.();
})();
