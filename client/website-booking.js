// 只处理官网带入的商品。保留小程序原有页面、选购层、订单步骤和非官网入口。
(() => {
  const params=new URLSearchParams(location.search);
  if(params.get('from')!=='website')return;
  const {get,money,mobile,selection,choose,onDay,available}=CaissaCatalog;
  const $=selector=>document.querySelector(selector);
  const all=selector=>[...document.querySelectorAll(selector)];
  const text=(selector,value)=>$(selector).textContent=value;
  const detail=!!$('.client-detail-page');
  const product=get(params.get(detail?'id':'product'));
  const initial=choose(product,Object.fromEntries(params));
  // 旧链接未传线路时仍可预订默认方案。指定了日期和舱型就必须逐一匹配，避免自动换价。
  if(!initial?.slot || initial.slot.date!==params.get('schedule') ||
    (params.has('cabin')&&initial.offer.cabin!==params.get('cabin'))){
    const back=product?'../website/detail.html?id='+product.id:'../website/products.html';
    $('.mobile-frame').innerHTML=`<section class="client-detail-card"><h2>所选产品或日期暂不可订</h2><a href="${back}">重新选择</a></section>`;
    return;
  }
  let {line,offer:p,slot}=initial;
  let count=!p.pair&&params.get('adult')==='1'?1:2;
  const lineLabel=p.type==='邮轮'?'航线':'线路';
  const consult=()=>'../website/detail.html?'+new URLSearchParams({id:p.id,...selection(p,slot.date)})+'#consult';
  const countText=()=> (p.service?'申请人':'出行人')+count+'人';
  const summary=()=>[slot.date,p.choice,p.origin,countText()].join(' · ');
  const amount=()=>slot.price*(p.unit==='单'?1:count);
  const baseLabel=p.service?'代办服务费':'产品费用';
  const query=()=>new URLSearchParams({from:'website',product:p.id,...selection(p,slot.date),adult:count});
  const productLink=()=>mobile(p,slot.date)+'&adult='+count;
  const setImage=img=>{img.src=p.image;img.alt=p.name;};
  if(detail){
    $('.client-detail-page').classList.add('client-website-entry');
    document.title=p.name+' - 凯撒优选';
    if(p.id!=='nordic-iceland'){
      $('#route-reviews').remove();
      $('a[href="#route-reviews"]').remove();
    }
    if(p.service){
      text('.client-detail-nav span','服务详情');
      text('a[href="#route-itinerary"]','流程');
      text('#route-itinerary h2','办理流程');
      text('.client-detail-primary','选择办理日期');
    }
    $('.client-detail-ai-button').href='ai-chat.html?scene=product&id='+p.id;
    text('#booking-panel-title',p.name);
    const multi=product.routes.length>1;
    text('.client-booking-head span',multi?'选择'+lineLabel+'和日期':'选择'+p.dateLabel);
    if(!p.service)text('.client-detail-primary',multi?'选'+lineLabel+'和日期':'选择'+p.dateLabel);
    const blocks=all('.client-booking-block');
    const stepper=$('.client-booking-stepper');
    all('.client-booking-people-row').slice(1).forEach(row=>row.remove());
    text('.client-booking-people-row strong',p.service?'申请人':'出行人');
    if(multi){
      blocks[0].insertAdjacentHTML('beforebegin',`<section class="client-booking-block" aria-label="选择${lineLabel}">
        <div class="client-booking-block-title"><h3>${lineLabel}</h3><span role="status"></span></div>
        <div class="client-booking-city-grid client-website-lines"></div></section>`);
    }
    function change(request){
      const next=choose(product,request);
      if(!next?.slot)return;
      ({line,offer:p,slot}=next);
      if(p.pair)count=2;
      if(multi)text('.client-booking-block [role=status]',request.schedule!==slot.date?'已切换至 '+slot.date:
        request.cabin&&request.cabin!==p.cabin?'已改选'+p.plan:'');
      history.replaceState(null,'',productLink()+location.hash);
      render();
    }
    function render(){
      $('.client-detail-qa').innerHTML=`<article><h3>预订时需要注意什么？</h3><p>${p.notice}</p></article>`;
      setImage($('.client-detail-hero img'));
      text('.client-detail-hero-copy span',p.source+' · '+p.type);
      text('.client-detail-hero-copy strong',p.name.replace(' '+p.duration,''));
      if(!p.service)text('.client-detail-hero-copy span',p.source+' · '+p.duration);
      text('.client-detail-hero-copy p',p.tags.join(' · '));
      text('#route-overview h1',p.name);
      text('#route-overview > p',p.intro);
      $('.client-detail-summary-head').innerHTML=[p.type,p.origin,p.routeName||p.source].map(v=>`<span>${v}</span>`).join('');
      $('.client-detail-meta-grid').innerHTML=[p.duration,p.dateLabel,p.city].map(v=>`<span>${v}</span>`).join('');
      text('.client-detail-highlights h2',p.service?'服务内容':'产品亮点');
      text('.client-detail-highlights .client-detail-section-title span',p.source);
      $('.client-detail-highlight-grid').innerHTML=`<span><b>${p.planLabel}</b><em>${p.plan}</em></span><span><b>${p.service?'服务特色':'行程特色'}</b><em>${p.tags.join(' · ')}</em></span>`;
      text('#route-itinerary .client-detail-section-title span',p.duration);
      $('.client-detail-timeline').innerHTML=p.itinerary.map(([day,title,desc])=>`<article><i>${day}</i><div><h3>${title}</h3><p>${desc}</p></div></article>`).join('');
      text('#route-fees .client-detail-section-title span',p.plan);
      $('.client-detail-fee-list').innerHTML=`<span>${p.included}</span>`;
      [p.dateLabel,p.planLabel,p.service?'受理地':'出发地','人数'].forEach((name,i)=>{
        blocks[i].setAttribute('aria-label','选择'+name);
        blocks[i].querySelector('h3').textContent=name;
        blocks[i].querySelector('.client-booking-block-title span').textContent=['2027 年',p.type,p.origin,p.pair?'双人同行':''][i];
      });
      if(multi){
        $('.client-website-lines').innerHTML=product.routes.map(r=>`<button data-route="${r.route}" class="${r===line?'active':''}" aria-pressed="${r===line}"
          ${r.days.some(d=>available(r,d).length)?'':'disabled'}>${r.preferred.routeName}</button>`).join('');
        all('.client-website-lines button').forEach(b=>b.onclick=()=>{
          if(b.dataset.route!==p.route)change({route:b.dataset.route,schedule:slot.date});
        });
      }
      $('.client-booking-date-grid').innerHTML=line.days.map(day=>{
        const d=onDay(p,day);
        const open=available(line,day);
        return `<button data-date="${day}" ${open.length?'':'disabled'}><strong>${day.slice(5).replace('-','月')}日</strong>
          <span>${d?.left?'余'+d.left+p.stockUnit:open.length?'需换舱型':'已满'}</span>
          <em>${d?.left?money(d.price):open.length?money(Math.min(...open.map(o=>onDay(o,day).price)))+'起':'不可选'}</em></button>`;
      }).join('');
      blocks[1].hidden=p.plan===p.routeName;
      $('.client-booking-plan-list').innerHTML=line.options.map(o=>{
        const d=onDay(o,slot.date);
        return `<button class="${p===o?'active':''}" aria-pressed="${p===o}" ${o.cabin?'data-cabin="'+o.cabin+'"':''} ${d?.left?'':'disabled'}>
          <span><strong>${o.plan}</strong><em>${o.feature?o.feature+(d?.left?' · 余 '+d.left+' 席':''):o.tags.join(' · ')}</em></span>
          <b>${d?.left?money(d.price):'已满'}</b></button>`;
      }).join('');
      all('[data-cabin]').forEach(b=>b.onclick=()=>change({route:p.route,cabin:b.dataset.cabin,schedule:slot.date}));
      blocks[2].querySelector('.client-booking-city-grid').innerHTML=`<button class="active">${p.city}</button>`;
      $('.client-detail-price-row strong').innerHTML='<b>'+money(slot.price)+'</b>/'+p.unit;
      $('.client-detail-actionbar a.client-detail-action-icon').href=consult();
      text('.client-detail-price-row > span',slot.date+' · 余'+slot.left+p.stockUnit);
      $('#schedule-options').innerHTML=`<div class="client-detail-section-title"><h2>${p.dateLabel}</h2><span>2027 年</span></div>`+
        p.dates.filter(d=>d.left).map(d=>`<a href="#booking-panel" data-date="${d.date}" class="client-detail-schedule-row ${slot===d?'active':''}"><span><b>${d.date} · ${money(d.price)}</b><em>${p.choice}</em></span><strong>余 ${d.left} ${p.stockUnit}</strong></a>`).join('');
      all('[data-date]').forEach(b=>{
        b.classList.toggle('active',b.dataset.date===slot.date);
        b.onclick=()=>change({route:p.route,cabin:p.cabin,schedule:b.dataset.date});
      });
      update();
    }
    function update(){
      text('.client-booking-people-row em',p.pair?'双人入住':money(slot.price)+' / '+p.unit);
      stepper.querySelector('b').textContent=count;
      stepper.querySelectorAll('button').forEach((b,i)=>{
        b.disabled=p.pair||(i?count>=Math.min(slot.left,2):count<=1);
        b.setAttribute('aria-label',i?'增加人数':'减少人数');
        b.onclick=()=>{count+=i?1:-1;update();};
      });
      const lines=all('.client-booking-summary-line strong');
      lines[0].textContent=summary();lines[1].textContent=money(slot.price)+(p.unit==='单'?' × 1 单':' × '+count);
      text('.client-booking-footer strong',money(amount()));
      $('.client-booking-footer a').href='booking-travelers.html?'+query();
      all('.client-booking-head a,.client-booking-backdrop').forEach(a=>a.href=productLink());
    }
    render();
    return;
  }

  const base=amount();
  const back=$('.client-order-header a');
  const next=$('.client-order-footer a');
  setImage($('.client-order-summary img'));
  text('.client-order-summary h2',p.name);
  text('.client-order-summary p',summary());
  text('.client-order-summary strong',baseLabel+' '+money(base));
  text('.client-order-footer strong',money(base));
  $('.client-order-service-link').href=consult();
  if($('.client-traveler-card')){
    back.href=productLink()+'#booking-panel';
    next.href='booking-addons.html?'+query();
    text('.client-order-card-title span',count+'/'+count+' 已填写');
    text('.client-order-footer span','已填写 '+count+'/'+count);
    text('.client-order-alert span',p.notice);
    if(count===1)all('.client-traveler-card')[1].remove();
    if(p.service){
      text('.client-order-header h1','填写申请人');
      text('.client-order-card-title h2','申请人信息');
      text('.client-order-summary div span','已选办理日期');
      all('.client-traveler-head div span').forEach((s,i)=>s.textContent='申请人 '+(i+1));
    }
    return;
  }
  // 附加服务金额仅从已有选项计算，不接受链接传入的单价。
  const options=query();
  const groups=['insurance','transfer','room'];
  groups.forEach(key=>{
    const value=params.get(key);
    if(!p.service && ['1','2'].includes(value))options.set(key,value);
  });
  const fees=()=>{
    const charges=[[baseLabel,base]];
    if(options.get('insurance')==='1')charges.push(['升级安心保障',199*count]);
    if(options.has('transfer'))charges.push([options.get('transfer')==='1'?'送机':'接机',480]);
    if(options.get('room')==='2')charges.push(['单房差',6800]);
    return charges;
  };
  const total=()=>fees().reduce((n,row)=>n+row[1],0);
  if($('.client-addon-section')){
    back.href='booking-travelers.html?'+query();
    function refresh(){
      $('.client-addon-fee-card').innerHTML=fees().map(([label,value])=>`<div><span>${label}</span><strong>${money(value)}</strong></div>`).join('');
      text('.client-order-footer strong',money(total()));
      next.href='booking-confirm.html?'+options;
    }
    if(p.service){
      all('.client-addon-section').slice(0,3).forEach(section=>section.remove());
      text('.client-order-alert span',p.itinerary[0][2]);
    }else{
      const insurance=$('[aria-label="升级安心保障"]');
      insurance.checked=options.get('insurance')==='1';
      text('.client-addon-option.selected b','+'+money(199*count));
      if(p.direction!=='出境游')text('.client-addon-option.locked strong','基础旅游险');
      insurance.onchange=()=>{
        if(insurance.checked)options.set('insurance','1');else options.delete('insurance');
        insurance.closest('label').classList.toggle('selected',insurance.checked);
        text('.client-addon-section-head > span',insurance.checked?'已选升级保障':'按需选择');
        refresh();
      };
      insurance.onchange();
      for(const [selector,key] of [['.client-addon-chip-grid','transfer'],['.client-addon-room-list','room']]){
        const buttons=all(selector+' button');
        buttons.forEach((btn,i)=>btn.onclick=()=>{
          buttons.forEach(b=>b.classList.toggle('active',b===btn));
          if(i)options.set(key,String(i));else options.delete(key);
          refresh();
        });
        buttons[Number(options.get(key)||0)].click();
      }
    }
    $('.client-addon-note').value='';
    $('.client-addon-note').placeholder=p.service?'可填写其他办理要求':'可填写饮食偏好或其他需求';
    refresh();
    return;
  }
  back.href='booking-addons.html?'+options;
  const routeRows=p.routeName&&p.plan!==p.routeName?[[lineLabel,p.routeName]]:[];
  $('.client-confirm-grid').innerHTML=[[p.dateLabel,slot.date],...routeRows,[p.planLabel,p.plan],[p.service?'受理地':'出发地',p.city],['人数',count+' 人']]
    .map(([key,value])=>`<span><b>${key}</b><em>${value}</em></span>`).join('');
  text('[aria-label="出行人核对"] .client-order-card-title span',count+'人');
  if(count===1)all('.client-confirm-person-list>div')[1].remove();
  const extra=fees().slice(1);
  if(options.get('room')==='1')extra.push(['大床优先',0]);
  text('[aria-label="附加服务核对"] .client-order-card-title span','已选'+extra.length+'项');
  $('.client-confirm-line-list').innerHTML=extra.map(([label,value])=>`<div><span>${label}</span><strong>${money(value)}</strong></div>`).join('');
  text('[aria-label="退改规则"] .client-order-card-title span',p.type);
  $('.client-confirm-rule-list').innerHTML='<span><b>变更及取消</b><em>需核对已发生费用和供应商确认结果，具体以预订协议为准。</em></span>';
  if(p.service){
    text('.client-confirm-status strong','办理资料待复核');
    text('.client-confirm-status span',p.notice);
    text('[aria-label="出行人核对"] h2','申请人');
  }
  window.websiteOrder={product:p.id,productName:p.name,retail:total(),adults:count,schedule:slot.number,date:slot.date,
    website:{route:p.route,cabin:p.cabin,choice:p.choice,query:options.toString(),image:p.image,summary:summary(),source:p.source,type:p.type,fees:fees(),service:p.service}};
})();
