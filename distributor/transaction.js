(() => {
  'use strict';
  const D=window.Dist, U=window.UI, C=window.Core;
  const {page,params,$,esc,url,icon,image,link,btn,badge,section,field,area,select,kv,tabs,empty,actionBar,shell,toast,sheet,closeSheet,onAction,copy,qr,pick,payURL,dateLabel}=U;
  const {s,money}=D;
  const order=params.has('id')?D.order(params.get('id')):null;
  const chosen=params.has('p')?D.product(params.get('p')):D.catalog[0];
  const orderLink=o=>C.orderURL(o);
  const getFallback=(test)=>params.has('id')?order:s.orders.find(test);
  const size=o=>o.adult+o.children;
  const orderActions={
    'copy-payment':b=>{const o=D.order(b.dataset.id);if(o&&!o.paid) C.showCopyPayment(o);},
    'copy-pay-url':b=>{const o=D.order(b.dataset.id);if(o) return copy(payURL(o),'已复制客户支付链接');}
  };
  function orderTitle(o) {
    const p=D.product(o.pid);
    return '<div class="order-item">'+image(p.image,p.to)+'<div><strong>'+esc(p.title)+'</strong><p>'+esc(o.date)+' 出发 · '+size(o)+' 人</p></div></div>';
  }
  function booking() {
    if (!chosen) return C.missing('产品暂不可售');
    const p=chosen, cid=params.get('c'), date=params.get('date');
    let d=D.draftFor(p,date,cid,params.get('new')==='1'), step=Math.min(3,Math.max(0,Number(params.get('step'))||0));
    D.storeDraft(d);
    const steps=['出行人','附加服务','联系人','价格确认'];
    function capture(){
      const take=(name,old)=>$('[name="'+name+'"]') ? pick(name) || old : old;
      d.travelers.forEach((t,i)=>{
        ['name','doc','number','phone','expiry'].forEach(key=>{t[key]=take(key+'-'+i,t[key]);});
      });
      for (const key of ['contact','phone','emergency','emergencyPhone','note']) if($('[name="'+key+'"]')) d[key]=pick(key);
      if ($('[name=markup]')) d.markup=Math.max(0,Number(pick('markup'))||0);
      if ($('[name=trip-date]')) d.date=pick('trip-date');
      D.storeDraft(d);
    }
    function countRow(label,key,min) {
      return '<div class="counter-row"><strong>'+label+'</strong><div>'+btn('','count','icon-button','minus','aria-label="减少'+label+'" data-key="'+key+'" data-delta="-1" '+(d[key]<=min?'disabled':''))+'<b>'+d[key]+'</b>'+btn('','count','icon-button','plus','aria-label="增加'+label+'" data-key="'+key+'" data-delta="1" '+(d.adult+d.children>=12?'disabled':''))+'</div></div>';
    }
    function adjustPeople(key,delta){
      capture();
      const old=d[key];
      const next=Math.max(key==='adult'?1:0,old+delta);
      if (old===next || d.adult+d.children+delta>12) return;
      const offset=key==='adult'?old:d.adult+old;
      d[key]=next;
      if(next>old) {
        const t=D.blankTraveler(offset,key==='children');
        if(p.line==='出境游') Object.assign(t,{doc:'护照',number:'DEMO-P00'+(offset+1)});
        d.travelers.splice(offset,0,t);
      } else d.travelers.splice(offset-1,1);
      D.storeDraft(d);
      render();
    }
    function travelerFields(t,i) {
      const docs=['身份证','护照','港澳通行证'];
      return '<details class="traveler-item" '+(i===0?'open':'')+'><summary><strong>'+(i<d.adult?'成人 ':'儿童 ')+(i<d.adult?i+1:i-d.adult+1)+'</strong><span>'+esc(t.name)+'</span>'+icon('down',16)+'</summary><div class="traveler-fields">'+
        field('姓名','name-'+i,t.name,'输入出行人姓名')+select('证件类型','doc-'+i,docs,t.doc)+field('证件号码','number-'+i,t.number,'输入证件号码')+field('手机号','phone-'+i,t.phone,'输入联系电话','tel')+
        (p.line==='出境游'?field('护照有效期','expiry-'+i,t.expiry,'选择护照有效期','date'):'')+'</div></details>';
    }
    function amounts(){
      const total=D.price(p,d.adult,d.children,d.extras,d.markup);
      return kv('成人 × '+d.adult,money(total.unit*d.adult))+(d.children?kv('儿童 × '+d.children,money(total.childUnit*d.children)):'')+kv('附加服务',money(total.serviceTotal))+
        kv('订单金额','<b class="large-money">'+money(total.total)+'</b>')+'<div class="commission-box"><span>预估佣金</span><strong>'+money(total.commission)+'</strong><small>基础 '+money(total.base)+' · 阶梯 '+money(total.tier)+' · 活动 '+money(total.bonus)+'</small></div>'+
        (total.unit<p.minimum?'<p class="warn">每位成人售价需达到 '+money(p.minimum)+'。支付页面会按最低成交价复核。</p>':'');
    }
    function render(){
      let content;
      if(step===0) content=section('人数与出发日期',select('出发日期','trip-date',p.dates,d.date)+countRow('成人','adult',1)+countRow('儿童','children',0))+
        section('出行人资料',btn('从我的客户选择','customer-pick','btn secondary','people')+d.travelers.map(travelerFields).join('')+(p.line==='出境游'?'<p class="muted">护照建议在返回日后仍有至少六个月有效期。</p>':''));
      if(step===1) content=section('附加服务',D.services.map(x=>'<label class="choice-row"><input type="checkbox" name="extra" value="'+x.id+'" '+(d.extras.includes(x.id)?'checked':'')+'><span>'+x.name+'</span><b>'+money(x.price)+'</b></label>').join('')+'<p class="muted">按单选购，可直接进入下一步。</p>');
      if(step===2) content=section('主联系人',field('姓名','contact',d.contact,'输入主联系人姓名')+field('电话','phone',d.phone,'输入手机号码','tel'))+
        section('紧急联系人',field('姓名','emergency',d.emergency,'输入紧急联系人姓名')+field('电话','emergencyPhone',d.emergencyPhone,'输入手机号码','tel')+area('特殊需求','note',d.note,'如饮食、房型或接送需求'));
      if(step===3) content=section('费用明细',field('销售加价 / 成人','markup',d.markup,'输入加价金额','number','min="0" step="0.01"')+'<p class="muted">我的底价 '+money(p.cost)+' · 最低成交价 '+money(p.minimum)+' / 成人</p><div id="amounts">'+amounts()+'</div>');
      const footer=step===3?actionBar('<div class="checkout-actions">'+btn('分销商代付','checkout','btn secondary','','data-mode="agency"')+btn('生成订单并发送支付链接给客户','checkout','btn primary','','data-mode="client"')+'</div>'):
        actionBar(step?btn('上一步','prev','btn secondary'):'',btn(step===1?'下一步 · 联系人与备注':step===2?'下一步 · 价格确认':'下一步 · 附加服务','next'));
      shell('<div class="stepper grid grid-cols-4">'+steps.map((label,i)=>'<div class="'+(i===step?'current':i<step?'done':'')+'"><span>'+(i<step?icon('check',14):i+1)+'</span><b>'+label+'</b></div>').join('')+'</div>'+
        '<div class="panel compact-summary">'+image(p.image,p.to)+'<div><strong>'+esc(p.title)+'</strong><p>'+esc(d.date)+' · '+(d.adult+d.children)+' 人</p></div></div>'+content,
        {title:'代客下单',back:url('product-detail',{p:p.id,c:d.cid,date:d.date}),foot:footer});
      $('#content').addEventListener('input',e=>{
        if (e.target.name==='markup') {capture();$('#amounts').innerHTML=amounts();}
        if (e.target.name==='extra') {d.extras=[...document.querySelectorAll('[name=extra]:checked')].map(n=>n.value);D.storeDraft(d);}
      });
      $('.mobile-header a').addEventListener('click',e=>{
        capture();
        if(!confirm('返回产品详情？当前草稿会保留。')) e.preventDefault();
      });
    }
    function passportMessage(){
      if(p.line!=='出境游') return '';
      const [year,month,day]=D.addDays(d.date,p.days-1).split('-').map(Number);
      const target=new Date(Date.UTC(year,month+5,1));
      const safeDay=Math.min(day,new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate());
      target.setUTCDate(safeDay);
      const min=target.toISOString().slice(0,10);
      return d.travelers.some(t=>t.doc!=='护照'||!t.expiry||t.expiry<min) ? '部分游客护照有效期需核对，至少应至 '+min+'。' : '';
    }
    function next(){
      capture();
      const warn=step===0?passportMessage():'';
      if(warn) d.passportWarning=warn;
      else if(step===0) delete d.passportWarning;
      D.storeDraft(d);
      step=Math.min(3,step+1);
      render();
      if(warn) toast(warn);
    }
    render();
    onAction({
      count:b=>adjustPeople(b.dataset.key,Number(b.dataset.delta)),next,prev:()=>{capture();step=Math.max(0,step-1);render();},
      'customer-pick':()=>{capture();sheet('从我的客户选择',s.customers.filter(c=>c.fullName).map(c=>btn(c.name+' · '+C.maskPhone(c.phone),'use-customer','customer-choice','','data-id="'+esc(c.id)+'"')).join('')||empty('暂无可选客户'));},
      'use-customer':b=>{const c=D.customer(b.dataset.id);if(!c)return;d.cid=c.id;d.travelers[0].name=c.fullName;d.travelers[0].phone=c.phone;d.contact=c.fullName;d.phone=c.phone;D.storeDraft(d);closeSheet();render();},
      checkout:b=>{capture();location.href=url('payment',{p:p.id,date:d.date,c:d.cid,mode:b.dataset.mode});}
    });
  }
  function payment() {
    const guest=params.get('view')==='guest';
    if(guest){
      if(!order) return C.missing('付款记录未找到','orders');
      function render(){
        shell('<div class="panel"><h2>订单付款</h2>'+orderTitle(order)+kv('订单编号',esc(order.id))+kv('订单金额','<b class="large-money">'+money(order.total)+'</b>')+
          '<p class="muted">'+(order.paid?'付款已记录，销售可继续办理合同签署。':'这是演示付款页。点击确认后在本浏览器更新订单结果。')+'</p></div>',
          {title:'客户在线支付',back:'',foot:actionBar(order.paid?link('返回销售端查看订单',orderLink(order)):btn('确认演示支付','guest-pay'))});
      }
      render();
      onAction({'guest-pay':()=>{if(order.paid)return;order.paid=true;order.status='待确认';order.paidAt=D.nowISO();D.save();render();toast('付款已完成');}});
      return;
    }
    if (!chosen) return C.missing('产品暂不可售');
    const p=chosen, d=D.draftFor(p,params.get('date'),params.get('c'));
    const amount=D.price(p,d.adult,d.children,d.extras,d.markup);
    const methods=['企业余额','企业授信','对公转账'];
    let mode=params.get('mode')==='agency'?'分销商代付':'客户在线支付', pay=methods[0], voucher='', submitted=false;
    function render(){
      const choice=(label,desc,key,current)=>'<button class="payment-choice '+(current===label?'selected':'')+'" data-act="'+key+'" data-value="'+label+'" type="button"><i></i><span><b>'+label+'</b><small>'+desc+'</small></span></button>';
      const agency=mode==='分销商代付';
      shell('<div class="panel"><h2>应付金额</h2><strong class="large-money">'+money(amount.total)+'</strong><p class="muted">'+esc(p.title)+' · '+(d.adult+d.children)+' 人</p></div>'+
        section('选择支付方式',choice('客户在线支付','生成支付链接与二维码，发给客户付款','mode',mode)+choice('分销商代付','余额、授信，或提交对公转账凭证','mode',mode))+
        (agency?section('代付方式',methods.map((m,i)=>choice(m,['可用余额 ¥50,000','可用授信 ¥100,000','财务核对凭证后确认收款'][i],'method',pay)).join('')+
          (pay===methods[2]?'<label class="upload"><span>'+icon('plus',17)+' '+esc(voucher||'上传转账凭证')+'</span><input type="file" name="voucher" accept="image/*,application/pdf"></label><p class="muted">演示可直接提交，收款仍为待核对。</p>':'')):'')+
        (d.passportWarning?'<div class="inline-note">'+esc(d.passportWarning)+'</div>':''),
        {title:'支付方式',back:url('booking',{p:p.id,c:d.cid,date:d.date,step:3}),foot:actionBar(btn(agency?'确认代付方式':'生成订单和支付链接','create'))});
      const upload=$('[name=voucher]');
      upload?.addEventListener('change',e=>{voucher=e.target.files[0]?.name||'';e.target.previousElementSibling.textContent=voucher||'上传转账凭证';});
    }
    render();
    onAction({
      mode:b=>{mode=b.dataset.value;render();},method:b=>{pay=b.dataset.value;render();},
      create:()=>{
        if(submitted)return;
        const method=mode==='分销商代付'?pay:mode;
        if(method===methods[0] && amount.total>50000) throw new Error('企业余额不足，请切换支付方式。');
        if(method===methods[1] && amount.total>100000) throw new Error('可用授信不足，请切换支付方式。');
        const o=D.createOrder(d,method,pay===methods[2]?(voucher||'演示转账凭证.pdf'):'');
        submitted=true;D.storeDraft(null);location.href=url('order-success',{id:o.id});
      }
    });
  }
  function orderSuccess() {
    const o=getFallback(()=>true);
    if(!o)return C.missing('订单未找到','orders');
    shell('<div class="result-box"><span class="success-icon">'+icon('check',34)+'</span><h1>订单提交成功</h1><p>'+esc(o.voucher?'对公转账凭证待财务核对':o.paid?'付款已记录，下一步签署旅游合同':'请将付款入口分享给客户，付款后办理签署')+'</p></div>'+
      '<div class="panel">'+orderTitle(o)+kv('订单号',esc(o.id))+kv('金额','<b class="large-money">'+money(o.total)+'</b>')+'</div><div class="button-stack">'+
      (o.payType==='客户在线支付'&&!o.paid?C.orderPay(o):'')+link('查看订单',orderLink(o),'btn '+(o.paid?'primary':'secondary'))+link('继续下单',url('products',{mode:'booking'}),'btn text-btn')+'</div>',
      {title:'下单结果',back:ordersLink()});
    onAction(orderActions);
  }
  function ordersLink(){return url('orders');}
  function card(o) {
    const action=o.status==='待付款'&&o.payType==='客户在线支付'?btn('催付','copy-payment','btn secondary small','','data-id="'+o.id+'"'):
      o.paid&&!o.signed?link('签署合同',C.signURL(o),'btn secondary small'):'';
    return '<article class="order-card"><div class="order-card-head"><span>'+esc(o.id)+'</span>'+badge(o.status,C.statusTone(o.status))+'</div><a href="'+orderLink(o)+'">'+orderTitle(o)+'</a><div class="order-meta"><span>'+D.mask(o.contact)+' · '+size(o)+' 人</span><span>佣金 <b>'+money(D.commission(o))+'</b></span></div><div class="order-card-foot"><strong>'+money(o.total)+'</strong><div>'+action+link('订单详情',orderLink(o),'btn secondary small')+'</div></div></article>';
  }
  function orders(){
    const labels=['全部',...D.statusList];
    let current=labels.includes(params.get('tab'))?params.get('tab'):'全部';
    const results=()=>{const data=s.orders.filter(o=>current==='全部'||o.status===current);$('#orders-list').innerHTML=data.length?data.map(card).join(''):empty('暂无'+current+'订单','可切换筛选查看其他订单');};
    shell('<div class="filter-card" id="order-tabs">'+tabs(labels,current,'order-tab')+'</div><div class="stack list-top" id="orders-list"></div>',{title:'订单管理',main:'orders'});
    results();
    onAction({...orderActions,'order-tab':b=>{current=labels[Number(b.dataset.index)];$('#order-tabs').innerHTML=tabs(labels,current,'order-tab');$('#order-tabs .active').scrollIntoView({block:'nearest',inline:'nearest'});results();}});
  }
  function orderDetail(){
    const o=getFallback(()=>true);
    if(!o)return C.missing('订单未找到','orders');
    const p=D.product(o.pid);
    const path=['待付款','待确认','已确认','待出行','出行中','已完成'];
    function render(){
      const phase=path.indexOf(o.status);
      const messages={'待付款':o.voucher?'财务正在核对转账凭证。':'请等待客户支付订单费用。','待确认':o.signed?'合同已签，等待计调确认。':'付款已记录，可签署旅游合同。','已确认':'资源已确认，后续将提供出团安排。','待出行':'请关注出发时间和出团资料。','出行中':'游客正在出行。','已完成':'已记录出行结束时间。','售后中':'售后由后台处理，可查看工单进度。'};
      const action=o.status==='待付款'&&o.payType==='客户在线支付'?btn('催付','copy-payment','btn primary','','data-id="'+o.id+'"'):
        o.paid&&!o.signed?link('签署合同',C.signURL(o)):
        o.signed?link('查看合同',url('contracts',{id:o.id}),'btn secondary'):'';
      const after=o.paid&&!o.ticket?btn('申请售后','show-aftersale','btn secondary'):'';
      shell('<div class="order-status"><strong>'+esc(o.status)+'</strong><p>'+messages[o.status]+'</p><small>'+esc(o.id)+'</small></div>'+
        section('订单进度','<ol class="timeline">'+path.map((t,i)=>'<li class="'+(i===phase?'current':i<phase?'done':'')+'"><i></i><span>'+t+'</span></li>').join('')+(o.ticket?'<li class="current"><i></i><span>'+esc(o.ticket.state)+'</span></li>':'')+'</ol>')+
        (o.ticket?section('售后工单',kv('工单编号',esc(o.ticket.id))+kv('申请类型',esc(o.ticket.type))+kv('当前进度',esc(o.ticket.state))+kv('申请日期',esc(o.ticket.created))+'<p>'+esc(o.ticket.reason)+'</p>'+(o.ticket.file?kv('凭证',esc(o.ticket.file)):'')):'')+
        section('产品信息',orderTitle(o)+kv('主联系人',D.mask(o.contact)+' · '+C.maskPhone(o.phone)))+
        section('出行人',o.travelers.map((t,i)=>kv(D.mask(t.name),esc(t.doc)+' · '+(i<o.adult?'成人':'儿童'))).join(''))+
        section('价格明细',kv('成人 × '+o.adult,money(o.unit*o.adult))+(o.children?kv('儿童 × '+o.children,money(o.childUnit*o.children)):'')+kv('附加服务',C.serviceNames(o.extras)||'无')+kv('订单金额',money(o.total)))+
        section('支付记录',kv('付款方式',esc(o.payType))+kv('付款状态',o.paid?'已付款':o.voucher?'待财务核对':'待付款')+(o.voucher?kv('转账凭证',esc(o.voucher)):'')+(o.refund?kv('已退款',money(o.refund)):''))+
        section('合同信息',kv('签署状态',o.signed?'已签署 · 已归档':o.paid?'待签署':'付款后办理'))+
        section('来源归因',kv('订单来源',esc(o.source))+kv('归属销售',esc(D.sellers[o.salesId]))+(o.clickedAt?kv('末次点击日',new Date(o.clickedAt).toLocaleDateString('zh-CN')):''))+
        section('佣金信息',kv(o.finished?'回团佣金':'预估佣金','<b class="commission">'+money(D.commission(o))+'</b>')+(o.finished?kv('可结算日期',D.addDays(o.finished,15)):'<p class="muted">行程结束后 15 天进入可结算。</p>'))+
        section('服务与分享','<div class="inline-actions">'+btn('再次分享','share-order','btn secondary','share')+btn('联系客服','service','btn secondary','phone')+'</div>')+
        (o.signed && phase>0 && phase<5 && !o.ticket?section('履约演示','<p class="muted">查看后台处理后的下一阶段。</p>'+btn('查看'+path[phase+1]+'结果','advance','btn secondary')):''),
        {title:'订单详情',back:ordersLink(),foot:action||after?actionBar(after,action):''});
    }
    render();
    onAction({...orderActions,
      'show-aftersale':()=>sheet('选择售后类型','<div class="button-stack">'+[
        ['申请改签','改签'],['申请退订','退订'],['提交投诉','投诉']
      ].map(([label,type])=>link(label,url('aftersale',{id:o.id,type}),'btn secondary')).join('')+'</div>'),
      'share-order':()=>sheet('再次分享','<p>'+esc(p.title)+'</p>'+btn('复制产品推荐链接','copy-order-product','btn primary','link')),
      'copy-order-product':()=>copy(U.shareURL(p,o.cid),'已复制推荐链接'),
      service:()=>sheet('联系旅行顾问','<p>当前订单由 '+esc(s.profile.name)+' 跟进。</p>'+link('拨打 '+s.profile.phone,'tel:'+s.profile.phone,'btn primary','phone')),
      advance:()=>{const i=path.indexOf(o.status);if(!o.signed||i<1||i>=5)return;o.status=path[i+1];if(o.status==='已完成')o.finished=D.addDays(o.date,p.days-1);D.save();render();toast('已显示'+o.status+'结果');}
    });
  }
  function contractSign(){
    const o=getFallback(o=>o.paid&&!o.signed);
    if(!o)return C.missing('暂无待签合同','contracts-pending');
    const p=D.product(o.pid);
    let step=0, read=false, checked=false, mode='游客手机验证码签', ink=false;
    const steps=['预览合同','核对确认','签署方式'];
    function render(){
      if(o.signed){
        shell('<div class="result-box"><span class="success-icon">'+icon('check',34)+'</span><h1>合同已签署归档</h1><p>'+esc(o.id)+' · '+esc(o.signedAt)+'</p></div><div class="button-stack">'+link('查看合同',url('contracts',{id:o.id}))+link('返回订单',orderLink(o),'btn secondary')+'</div>',{title:'签署结果',back:orderLink(o)});
        return;
      }
      if(!o.paid){C.missing('付款后可签署合同','orders');return;}
      let body, foot;
      if(step===0){
        body=section('旅游合同预览','<p class="muted">请滑动合同正文到底部。</p><div class="contract-paper" id="contract-scroll" tabindex="0" aria-label="合同正文">'+C.contractText(p,o)+'</div>');
        foot=btn('已阅读，下一步','contract-next','btn primary','',read?'':'disabled');
      } else if(step===1){
        body=section('确认合同条款',orderTitle(o)+kv('合同金额',money(o.total))+'<label class="choice-row"><input type="checkbox" id="confirm-contract" '+(checked?'checked':'')+'>我已阅读合同及行程附件，确认订单、出行与费用信息。</label>');
        foot=btn('选择签署方式','contract-next','btn primary','',checked?'':'disabled');
      } else {
        body=section('签署方式',select('方式','sign-method',['游客手机验证码签','现场手写签'],mode)+
          (mode==='现场手写签'?'<p class="muted">请游客在下方手写签名。</p><canvas id="signature" width="600" height="220" aria-label="手写签名区"></canvas>'+btn('清空签名','clear-sign','btn secondary'):
          kv('游客手机号',C.maskPhone(o.phone))+field('验证码','sign-code','123456','请输入游客收到的验证码')+btn('获取验证码','send-code','btn secondary')));
        foot=btn('确认签署','sign');
      }
      shell('<div class="stepper grid grid-cols-3">'+steps.map((t,i)=>'<div class="'+(i===step?'current':i<step?'done':'')+'"><span>'+(i+1)+'</span><b>'+t+'</b></div>').join('')+'</div>'+body,
        {title:'合同签署',back:orderLink(o),foot:actionBar(step?btn('上一步','contract-back','btn secondary'):'',foot)});
      $('#contract-scroll')?.addEventListener('scroll',e=>{
        const box=e.currentTarget;
        if(box.scrollTop+box.clientHeight>=box.scrollHeight-4){read=true;$('[data-act=contract-next]').disabled=false;}
      });
      $('#confirm-contract')?.addEventListener('change',e=>{checked=e.target.checked;$('[data-act=contract-next]').disabled=!checked;});
      $('[name=sign-method]')?.addEventListener('change',e=>{mode=e.target.value;ink=false;render();});
      const canvas=$('#signature');
      if(canvas){
        const ctx=canvas.getContext('2d');
        ctx.lineWidth=4;ctx.lineCap='round';ctx.strokeStyle='#18365d';
        const point=e=>{const r=canvas.getBoundingClientRect();return [(e.clientX-r.x)*canvas.width/r.width,(e.clientY-r.y)*canvas.height/r.height];};
        canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);ctx.beginPath();ctx.moveTo(...point(e));});
        canvas.addEventListener('pointermove',e=>{if(canvas.hasPointerCapture(e.pointerId)){ctx.lineTo(...point(e));ctx.stroke();ink=true;}});
      }
    }
    render();
    onAction({
      'contract-next':()=>{if(step===0&&!read||step===1&&!checked)return;step++;render();},
      'contract-back':()=>{step--;ink=false;render();},
      'send-code':()=>toast('演示验证码为 123456'),
      'clear-sign':()=>{const canvas=$('#signature');canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);ink=false;},
      sign:()=>{
        if(!checked||!read||o.signed||!o.paid)return;
        if(mode==='现场手写签'&&!ink)throw new Error('请先在签名区手写签名。');
        if(mode==='游客手机验证码签'&&pick('sign-code')!=='123456')throw new Error('请核对演示验证码。');
        o.signed=true;o.signedAt=D.nowISO().slice(0,10);o.signMode=mode;
        if(mode==='现场手写签')o.signature=$('#signature').toDataURL('image/png');
        D.save();render();
      }
    });
  }
  window.Trans={orderTitle,orderActions};
  ({booking,payment,'order-success':orderSuccess,orders,'order-detail':orderDetail,'contract-sign':contractSign})[page]?.();
})();
