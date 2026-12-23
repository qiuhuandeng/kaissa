(function(){
  'use strict';
  const root=document.getElementById('air-customers'),F=window.AirFunds,C=window.AirCustomers;
  const embedded=root.hasAttribute('data-order-terms');
  let order;
  const db=F.load(),orders=window.AirOrders.load().orders;
  const business=window.AirBusiness.load();
  window.AirChangeFunds?.examples(db,business);
  F.syncOrders(db,orders,business);
  const bills=window.AirBills?.refresh(db,business,{orders}).bills||[];
  const list=C.load(db),archives=C.archive(window.EnterpriseProfiles);
  const query=new URLSearchParams(location.search);
  let client=list.find(x=>x.id===query.get('id')),day=C.today();
  const $=selector=>root.querySelector(selector);
  const E=s=>String(s??'').replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[t]));
  const money=n=>n==null?'待核':Number(n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const action=(title,key,primary=false)=>'<button type="button" class="btn btn-'+(primary?'primary':'secondary')+'" data-ac="'+key+'">'+title+'</button>';
  const link=(text,url,cls='')=>'<a class="'+cls+'" href="'+E(url)+'">'+E(text)+'</a>';
  const small=text=>'<small>'+E(text)+'</small>';
  const warning=text=>text?'<div class="ac-warn">'+E(text)+'</div>':'';
  const note=text=>'<p class="ac-note">'+E(text)+'</p>';
  const facts=pairs=>'<dl>'+pairs.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+E(v||'—')+'</dd></div>').join('')+'</dl>';
  const panel=(title,body,tools='')=>'<section class="ac-panel"><div class="ac-heading"><h2>'+title+'</h2>'+tools+'</div>'+body+'</section>';
  const table=(headers,rows,empty)=>'<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(row=>'<tr>'+row.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+
    (rows.length?'':'<div class="ac-empty">'+empty+'</div>')+'</div>';
  const options=(items,selected)=>items.map(item=>{
    const [v,t]=Array.isArray(item)?item:[item,item];
    return '<option value="'+E(v)+'"'+(v===selected?' selected':'')+'>'+E(t)+'</option>';
  }).join('');
  const pick=(key,label,items,value)=>'<select name="'+key+'" aria-label="'+label+'">'+options(items,value)+'</select>';
  const input=(label,key,v='',type='text',attrs='')=>'<label>'+label+'<input name="'+key+'" type="'+type+'" value="'+E(v)+'" '+attrs+'></label>';
  const select=(label,key,items,value)=>'<label>'+label+pick(key,label,items,value)+'</label>';
  const grid=html=>'<div class="ac-form">'+html+'</div>';
  const tabs=(items,key)=>'<div class="tab-bar">'+items.map(([v,n])=>'<button type="button" data-'+key+'="'+v+'" class="tab-item '+((query.get(key)||items[0][0])===v?'active':'')+'">'+v+(n!=null?'<span class="tab-count">'+n+'</span>':'')+'</button>').join('')+'</div>';
  const currencies=['CNY','USD','EUR'];
  const companies=[...new Set([F.company,...list.map(c=>c.company)])];
  const dates=v=>!v?'—':v.from==='1900-01-01'?'沿用原约定':v.from+' 至 '+(v.until||'长期');
  const contract=v=>v?.contract||v?.basis||'未签约';
  const terms=(c,v)=>c.type==='内部'?'内部结算':v?.terms||'待约定';
  function url(id='',view=''){
    const q=new URLSearchParams(query);
    q.delete('id');q.delete('view');
    if(id)q.set('id',id);
    if(view)q.set('view',view);
    return 'air-customers.html'+(q.size?'?'+q:'');
  }
  function returnTo(){
    const back=new URLSearchParams(query.get('returnQuery')||'');
    if(query.has('fromOrder')||query.has('fromBill')){
      const isOrder=query.has('fromOrder');
      back.set('id',query.get(isOrder?'fromOrder':'fromBill'));
      return (isOrder?'air-order-detail.html':'../finance/air-bills.html')+'?'+back;
    }
    back.delete('credits');
    return '../finance/air-funds.html'+(back.size?'?'+back:'');
  }
  function init(){
    if(embedded)root.replaceChildren();
    else if(query.has('id')&&!client)root.innerHTML=panel('未找到该客户',link('返回客户条款',url()));
    else if(client)detail(client);
    else overview();
    root.insertAdjacentHTML('beforeend','<div class="modal-overlay drawer-overlay" aria-hidden="true" data-static="true" data-drawer-title-ready="true" id="ac-layer"></div>');
  }
  function termLabel(c,v,state){
    if(c.type==='内部')return '内部结算'+small('按内部约定');
    const review=C.pending(c);
    if(review){
      const used=v&&(!v.until||v.until>=day);
      return (used?E(v.terms):'')+'<span class="ac-alert">'+(used?' · ':'')+E(review.terms)+'待复核</span>'+
        small(used?dates(v):'尚未生效');
    }
    if(!v){
      const next=c.versions.find(x=>x.status==='已复核'&&x.from>day);
      return next?E(next.terms)+small(next.from+' 生效'):c.versions[0]?.status==='已退回'?'待约定'+small('已退回补充'):'待约定';
    }
    return E(terms(c,v))+(state==='已到期'?'<span class="ac-alert"> · 已到期</span>':'')+small(dates(v));
  }
  function initialScope(){
    return {company:companies.find(x=>x===query.get('company'))||F.company,currency:currencies.find(x=>x===query.get('currency'))||'CNY'};
  }
  function overview(){
    const q=(query.get('q')||'').toLowerCase(),co=query.get('company'),ccy=query.get('currency'),filter=query.get('filter')||'全部';
    const data=list.filter(c=>(!co||co===c.company)&&(!ccy||ccy===c.currency)&&
      C.matchesName(c,q))
      .map(c=>({c,v:C.current(c),state:C.status(c),sum:C.summary(db,c)}));
    const filters={'全部':()=>true,'企业':r=>r.c.type==='企业','同行':r=>r.c.type==='同行','散客':r=>r.c.type==='散客','内部':r=>r.c.type==='内部','待复核':r=>r.state==='待复核','已到期':r=>r.state==='已到期','有逾期':r=>r.sum.overdue>0};
    function credit(c,v){
      if(v?.terms!=='月结')return '—';
      const info=F.creditCheck(db,{id:'',company:c.company,currency:c.currency,customer:c.name,customerId:c.id,originalBuyer:c.legacy,clientTerms:v,sale:0},day);
      return money(v.limit)+small('占用 '+money(info.credit.used));
    }
    const rows=data.filter(Object.hasOwn(filters,filter)?filters[filter]:filters['全部']).map(({c,v,state,sum})=>[
      E(c.name)+small(c.type+' · '+(c.unit.startsWith('LS-')?c.source:c.unit)),
      E(c.company)+small(c.currency),
      termLabel(c,v,state),credit(c,v),
      money(sum.paid),money(sum.remaining)+(sum.unknown?small(sum.unknown+' 单待核'):''),
      sum.overdue?'<span class="ac-alert">'+money(sum.overdue)+'</span>':'—',E(c.operator), link('详情',url(c.id))
    ]);
    const available=!data.length?C.lookup(list,archives,initialScope(),q):[];
    const empty=available.length===1?'未查到当前购票记录。点「新增条款」可引用 '+E(available[0].name)+' · '+E(available[0].unit):'没有符合条件的购票客户';
    root.innerHTML=window.AirList.html('<header class="list-page-head"><h1>客户条款</h1><div class="ab-actions">'+link('返回收款与退款',returnTo(),'btn btn-secondary')+action('新增条款','new',true)+'</div></header>'+
      '<section class="ab-surface"><div class="filter-card"><input aria-label="客户、联系人、单位编号或合同号" name="q" value="'+E(query.get('q'))+'" placeholder="客户、联系人、单位编号或合同号">'+
      pick('company','供票公司',[['','全部供票公司'],...companies],co)+pick('currency','币种',[['','全部币种'],...currencies],ccy)+
      action('搜索','search')+action('重置','reset')+'</div>'+tabs(Object.keys(filters).map(k=>[k,data.filter(filters[k]).length]),'filter')+
      table(['结算客户','供票公司 / 币种','结算条件 / 有效期','额度 / 已占用','已收','未收','逾期未收','经办','操作'],rows,empty)+
      '<div class="ab-foot">共 '+rows.length+' 项购票关系</div></section>');
  }
  function origin(c){
    if(embedded)return '';
    if(c.source==='企业档案')return link('查看企业档案','../../customer/enterprise-detail.html?customer='+encodeURIComponent(c.original));
    if(c.source==='同行分销')return link('查看分销渠道','../../channel/distributors.html?buyer='+encodeURIComponent(c.original));
    return '';
  }
  function supplier(c){
    if(embedded)return '';
    const s=window.SupplierCompanyView.find(x=>x.id===c.supplierId);
    if(!s)return '';
    const rows=C.sources(db,{company:c.company,currency:c.currency,source:'第三方票代',supplier:s.name}).map(r=>{
      const b=F.sourceBalance(db,r);
      return [E(r.agreement)+small(r.type+' · '+r.terms),E(r.account)+small(F.accountReady(db,r)?'财务已核准':'待财务核准'),money(r.total),money(b.paid),money(r.total-b.paid)];
    });
    return panel('采购往来 · '+E(s.name)+'（'+E(s.status)+'）',table(['供票协议','付款账户','应付','实付','未付'],rows,'本币种暂无采购款')+
      note('仅列向该单位采购的票款，未付金额单独核对。'),link('供应商档案','../../resource/supplier-detail.html?supplier='+encodeURIComponent(s.id)));
  }
  function versionFacts(v){
    const monthly=v.terms==='月结';
    return facts([['签约客户',v.customer],[monthly?'授信依据':'约定依据',v.basis],
      ...(monthly||v.contract?[['合同编号',v.contract]]:[]),...(monthly||v.file?[['合同附件',v.file]]:[]),
      ...(monthly?[['账期',v.cycle],['信用额度',money(v.limit)],['期初占用',money(v.used)],['期初逾期',money(v.overdue)],
        ['逾期处理',v.blockOverdue?'拦截':'不拦截'],['例外依据',v.exceptionBasis||'按单申请']]:[]),
      ...(v.operator?[['经办',v.operator]]:[]),...(v.reviewer?[['复核',v.reviewer+' · '+v.reviewed]]:[]),
      ...(v.comment?[[v.status==='已退回'?'退回原因':'复核意见',v.comment]]:[])]);
  }
  function cooperation(c){
    const v=C.current(c),review=C.pending(c);
    const editTools='<div class="ac-actions">'+origin(c)+(c.type==='内部'?'':action('修改资料','edit'))+'</div>';
    const base=panel('购票资料',facts([['资料来源',c.source],['单位编号',c.unit],['联系人',c.contact],['联系电话',c.phone],['票务经办',c.operator],
      ['曾用名',c.aliases.join('、')],...(c.type==='内部'?[['内部接收公司',c.name]]:[])]),editTools);
    if(c.type==='内部')return base+panel('内部结算',note('内部接收公司及来源单随原供票业务核对，收款按内部约定办理。'));
    const check=v?.terms==='月结'?F.creditCheck(db,{id:'',company:c.company,currency:c.currency,customer:c.name,customerId:c.id,originalBuyer:c.legacy,clientTerms:v,sale:0},day):null;
    const balance=check?note('已占用 '+money(check.credit.used)+'，可用额度 '+money(check.available)+' '+c.currency+'。'):'';
    const history=c.versions.filter(x=>x!==v&&x!==review).map(x=>
      '<details><summary>第 '+x.version+' 期　'+E(x.terms)+'　'+E(dates(x))+'　'+(x.status==='已退回'?'已退回':x.from>day?'待生效':'历史约定')+'</summary>'+versionFacts(x)+'</details>').join('');
    const returned=c.versions[0]?.status==='已退回'?c.versions[0]:null;
    const next=c.versions.find(x=>x.status==='已复核'&&x.from>day);
    const inactive=next?'第 '+next.version+' 期 · '+next.terms+' 将于 '+next.from+' 生效。':'可在首次接单前登记约定。';
    const title=v?'第 '+v.version+' 期 · '+E(v.terms)+'　'+E(dates(v)):'暂无生效条款';
    const tools=review?'':action(returned?'补充条款':v?'变更或续签':'登记条款','terms',true);
    const current=v?versionFacts(v)+balance:review||returned?'':note(inactive);
    const supplement=returned?warning('第 '+returned.version+' 期已退回 · '+(returned.comment||'请补充约定依据')):'';
    return base+(review?panel('待复核 · '+E(review.terms)+'　'+E(dates(review)),versionFacts(review),action('财务复核','review',true)):'')+
      (current||history||tools?panel(title,supplement+current+(history?'<div class="ac-versions">'+history+'</div>':''),tools):'')+supplier(c);
  }
  function statementHistory(c,s){
    const v=bills.filter(b=>b.buyer===AirBills.buyerKey(c.legacy?{...c,customer:c.legacy,customerId:''}:{...c,customer:c.name,customerId:c.id})||
      b.lines.some(l=>s.orders.some(o=>o.id===l.orderId))).map(b=>AirBills.view(db,b)).sort((a,b)=>b.b.period.localeCompare(a.b.period));
    if(!v.length&&!s.orders.some(F.monthly))return '';
    const older=F.sum(v.filter(x=>x.b.period<day.slice(0,7)).map(x=>x.remaining));
    return panel('客户账单　'+link('核对全部账期','../finance/air-bills.html?customer='+encodeURIComponent(c.id)),
      table(['账期','账单号','原合同','本期金额','已确认','已收','未收','状态'],v.map(x=>[
       E(x.b.period),link(x.b.id,'../finance/air-bills.html?id='+encodeURIComponent(x.b.id)),E(x.b.contract),
       money(x.total),money(x.confirmedAmount),money(x.paid),money(x.remaining),E(x.state)
      ]),'尚无有效月账单')+note('历史账单未收 '+money(older)+'。上方汇总包含现结、分次及尚未出账的订单。'));
  }
  function detail(c){
    const view=query.get('view')||'合作条款',s=C.summary(db,c);
    const problems=c.type==='内部'?[]:C.eligible(c,F.company,c.currency);
    const orderUrl=o=>orders.some(x=>x.id===o.id)?'air-order-detail.html?id='+encodeURIComponent(o.id):fundsUrl(o.id);
    const fundsUrl=id=>'../finance/air-funds.html?order='+encodeURIComponent(id);
    let body;
    if(view==='订单与团队'){
      body=panel('订单与团队',table(['订单号 / 结算客户','票种 / 团号','旅客','收款条件 / 依据','订单状态','已收','未收'],s.orders.map(o=>{
        const plan=F.collectible(o)?F.receivablePlan(db,o):null;
        return [link(o.id,orderUrl(o))+small(o.customer),E(window.AirOrders?.orderType(o)||o.type||'票款记录')+(o.type==='团队票'&&(o.externalGroup||o.group)?'<br>'+link(o.externalGroup||o.group,'air-teams.html?order='+encodeURIComponent(o.id)):small(o.group||'无团号')),
          E(o.people?.map(p=>p.name).join('、')||'—'),E(o.customerType==='内部'?'内部结算':F.credit(db,o).terms)+small(o.clientTerms?contract(o.clientTerms):'原单约定'),
          E(window.AirOrders?.orderStage(o)||o.state),plan?money(plan.paid):'—',plan?money(plan.remaining):'—'];
      }),'暂无关联机票订单'));
    }else if(view==='账单与款项'){
      body=panel('收款汇总 · '+c.currency,facts([['已收',money(s.paid)],['未收',money(s.remaining)],['其中逾期',money(s.overdue)],['金额或分配待核',s.unknown+' 单']]))+
        statementHistory(c,s)+panel('按订单核对收款',table(['原单','账期 / 节点','应收日期','应收','已收','待复核','未收','收款状态'],s.rows.map(r=>[
          link(r.orderId,fundsUrl(r.orderId))+(r.contract?small(r.contract):''),E(r.period||r.cycle||r.category)+small(r.node),E(r.date||(r.cycle?'待出账':'待明确')),money(r.amount),money(r.paid),money(r.pending),money(r.remaining),
          E(r.state)+(r.date&&r.date<day&&r.remaining>0&&!r.unresolved?small('已逾期'):'')
        ]),'暂无可收票款')+note('按原单的收款计划列示，已收只计已确认的款项。'));
    }else body=cooperation(c);
    root.innerHTML='<header class="ac-header"><div class="ac-actions">'+link('返回',query.has('fromOrder')||query.has('fromBill')?returnTo():url())+
      '<div><h1>'+E(c.name)+'</h1>'+small([c.type,c.company,c.currency].join('　·　'))+'</div></div></header>'+
      warning(view==='合作条款'&&!C.current(c)&&c.company===F.company?'':problems.join('。'))+tabs([['合作条款'],['订单与团队',s.orders.length],['账单与款项']],'view')+body;
  }
  let opened='',trigger;
  function drawer(key,title,body,footer){
    opened=key;
    trigger=document.activeElement;
    const layer=$('#ac-layer');
    layer.innerHTML='<section class="modal drawer-modal ac-drawer" role="dialog" aria-modal="true" aria-labelledby="ac-title">'+
      '<div class="modal-header"><h2 class="modal-title" id="ac-title">'+title+'</h2><button class="modal-close" type="button" data-ac="close" aria-label="关闭">×</button></div>'+
      '<div class="modal-body"><form novalidate>'+body+'</form><div id="ac-error" role="alert"></div></div>'+
      '<div class="modal-footer">'+action('取消','close')+footer+'</div></section>';
    layer.classList.add('show');layer.setAttribute('aria-hidden','false');
    layer.querySelector('form').onsubmit=e=>e.preventDefault();
    (layer.querySelector('form input,form select')||layer.querySelector('button')).focus();
  }
  function close(){
    const layer=$('#ac-layer');
    layer.classList.remove('show');layer.setAttribute('aria-hidden','true');layer.innerHTML='';
    termDrafts.clear();opened='';trigger?.focus();
  }
  const get=k=>$('#ac-layer [name="'+k+'"]')?.value.trim()||'';
  const values=()=>Object.fromEntries([...new FormData($('#ac-layer form'))].filter(([,v])=>typeof v==='string').map(([k,v])=>[k,v.trim()]));
  function contact(c){
    return input('联系人','contact',c.contact)+input('联系电话','phone',c.phone)+select('票务经办','operator',['孙丽','王芳','陈红'],c.operator);
  }
  const registrationScope=()=>({company:get('company'),currency:get('currency')});
  const reference=unit=>C.references(list,archives,registrationScope()).find(x=>x.unit===unit);
  function register(){
    const scope=embedded?order:{company:$('[name=company]').value||F.company,currency:$('[name=currency]').value||'CNY'};
    const keyword=embedded?'':$('[name=q]').value.trim(),hits=C.lookup(list,archives,scope,keyword);
    const sources=['企业档案','同行分销','直接委托','已有客户'];
    const match=hits.length===1?hits[0]:null;
    if(hits.length>1)sources.unshift('搜索结果');
    const source=match?.refSource||(embedded&&order.type==='同行'?'同行分销':keyword&&!hits.length?'直接委托':sources[0]);
    drawer('new','新增客户条款',
      '<h3 class="form-section-title">委托资料</h3>'+grid(select('资料来源','source',sources,source)+
        '<div id="ac-units"></div>')+'<div id="ac-direct"></div>'+
      grid(select('供票公司','company',companies,scope.company)+select('币种','currency',currencies,scope.currency))+
      '<div id="ac-same"></div><div id="ac-profile"></div><div id="ac-proposal"></div>','');
    profile(match?.unit);
  }
  function profile(preselect){
    const source=get('source'),direct=source==='直接委托',scope=registrationScope();
    const keyword=embedded?'':$('[name=q]').value.trim();
    const items=source==='搜索结果'?C.lookup(list,archives,scope,keyword):
      source==='已有客户'?C.references(list,archives,scope).filter(x=>x.refSource===source):archives.filter(x=>x.source===source);
    const options=items.map(x=>[x.unit,x.name+' · '+x.unit]);
    if(source==='搜索结果')options.unshift(['','请选择匹配单位（'+items.length+' 家）']);
    $('#ac-units').innerHTML=direct?'':select('引用单位','ref',options,preselect);
    const name=/公司|集团|旅行社|中心|学校/.test(keyword)?keyword:'星海票务服务有限公司';
    $('#ac-direct').innerHTML=direct?grid(input('结算客户','name',name)+input('单位编号','unit',F.id('WT').toUpperCase())):'';
    identify(true);
  }
  function selectedUnit(){return (get('source')==='直接委托'?get('unit'):get('ref')).toUpperCase();}
  function identify(refresh=false){
    const unit=selectedUnit(),scope=registrationScope(),ref=reference(unit);
    const same=C.relation(list,{unit,...scope}),direct=get('source')==='直接委托';
    const footer=$('#ac-layer .modal-footer'),section=$('#ac-profile'),proposal=$('#ac-proposal');
    const matched=$('#ac-same');
    const key=JSON.stringify([ref?.unit,scope.company,scope.currency]);
    const changed=refresh||section.dataset.key!==key;
    section.dataset.key=key;
    if(!direct&&!unit){
      matched.innerHTML=section.innerHTML=proposal.innerHTML='';
      footer.innerHTML=action('取消','close');
      return;
    }
    if(same){
      matched.innerHTML='<div class="ac-found"><strong>已有购票客户 · '+E(same.name)+'</strong>'+small(
        [same.unit,same.currency,same.contact,same.phone].filter(Boolean).join('　'))+
        termLabel(same,C.current(same),C.status(same))+'</div>';
      section.innerHTML=proposal.innerHTML='';
      footer.innerHTML=action('取消','close')+action('查看已有客户','save',true);
      return;
    }
    const similar=direct?C.references(list,archives,scope).filter(c=>c.unit!==unit&&[c.name,...(c.aliases||[])].includes(get('name'))):[];
    matched.innerHTML=similar.length?warning('有同名单位，请核对编号。同名但不同单位可分别登记。')+
      similar.map(c=>'<div class="ac-match">'+E(c.name+' · '+c.unit)+'<button type="button" data-ac="reuse" data-unit="'+E(c.unit)+'">引用资料</button></div>').join(''):'';
    if(!changed)return;
    const row=ref||{type:embedded&&order.type==='企业'?'企业':'同行',contact:'陈经理',phone:'139****9801'};
    section.innerHTML=ref?'<div class="ac-form ac-contacts">'+contact(row)+'</div>':
      grid(select('客户类型','type',['同行','企业'],row.type)+contact(row));
    if(ref&&direct)section.insertAdjacentHTML('afterbegin',note(ref.type+' · '+ref.name+' · '+ref.unit));
    proposal.innerHTML=agreementForm({versions:[]});
    updateTerms();
    footer.innerHTML=action('取消','close')+action('仅保存资料','save')+action('提交复核','propose',true);
  }
  const termDrafts=new Map();
  function agreementForm(c){
    termDrafts.clear();
    const last=c.versions[0],returned=last?.status==='已退回'?last:null;
    const mode=last?.terms||'现结',monthly=mode==='月结'?last:{};
    const end=new Date(Date.UTC(Number(day.slice(0,4))+1,Number(day.slice(5,7))-1,Number(day.slice(8))));
    const extras=monthly.used||monthly.overdue||monthly.blockOverdue===false;
    return (returned?warning('退回原因 · '+(returned.comment||'请补充约定依据')):'')+
      '<h3 class="form-section-title">收款约定</h3>'+grid(select('结算方式','terms',['现结','预付','月结'],mode)+
      '<div id="ac-basis"></div>'+input('生效日','from',returned?.from||day,'date')+
      input('到期日','until',returned?.until??end.toISOString().slice(0,10),'date'))+
      '<label class="ac-extra"><input type="checkbox" name="withContract">补充书面合同</label>'+
      '<div id="ac-contract" data-version="'+(c.versions.length+1)+'"></div>'+
      '<div id="ac-monthly"><h3 class="form-section-title">月结与信用</h3>'+grid(input('账期','cycle',monthly.cycle??'自然月结，次月 10 日前付款')+
      input('信用额度','limit',monthly.limit??50000,'number','min="0"'))+
      '<details class="ac-opening"'+(extras?' open':'')+'><summary>期初占用、逾期与例外约定</summary>'+grid(
      input('期初已占用','used',monthly.used??0,'number','min="0"')+input('期初逾期金额','overdue',monthly.overdue??0,'number','min="0"')+
      select('逾期处理','blockOverdue',['拦截','不拦截'],monthly.blockOverdue===false?'不拦截':'拦截')+
      input('例外依据','exceptionBasis',monthly.exceptionBasis??'按单提交例外审批'))+'</details></div>';
  }
  function updateTerms(){
    const mode=get('terms'),monthly=mode==='月结',box=$('#ac-contract'),basis=$('#ac-basis');
    const old=client?.versions[0],returned=old?.status==='已退回'&&old.terms===mode?old:null;
    const extra=$('[name=withContract]');
    if(basis.dataset.mode!==mode){
      // 同一客户切换结算方式时，分别暂存依据和附件，不能用月结合同替代现结委托。
      if(basis.dataset.mode){
        termDrafts.set(basis.dataset.mode,{basis:get('basis'),extra:extra.checked,contract:box.firstElementChild});
        box.replaceChildren();
      }
      const draft=termDrafts.get(mode);
      const defaults={'现结':'现结购票委托（演示）','预付':'预付购票约定（演示）','月结':'购票合作约定及信用审批记录（演示）'};
      basis.dataset.mode=mode;
      basis.innerHTML=input(monthly?'授信依据':'约定依据','basis',draft?.basis??returned?.basis??defaults[mode]);
      extra.checked=draft?.extra??(!monthly&&!!(returned?.contract||returned?.file));
      if(draft?.contract)box.append(draft.contract);
    }
    $('.ac-extra').hidden=monthly;
    $('#ac-monthly').hidden=!monthly;
    box.hidden=!monthly&&!extra.checked;
    if(!box.hidden&&!box.childElementCount){
      const unit=opened==='new'?selectedUnit():client.unit;
      const code='HF-'+day.replaceAll('-','')+'-'+unit.replaceAll('*','').slice(-5)+'-'+box.dataset.version;
      box.innerHTML=grid(input('合同编号','contract',returned?.contract??code)+
        '<label>合同附件<input name="attachment" type="file" accept=".pdf,.png,.jpg,.doc,.docx"><small id="ac-file">'+
        E(returned?.file??(monthly?'购票合作约定（演示）.pdf':''))+'</small></label>');
    }
  }
  function conditions(c){
    const last=c.versions[0],title=last?.status==='已退回'?'补充条款':last?'变更或续签':'登记条款';
    drawer('terms',title,facts([['签约客户',c.name],['供票公司',c.company],['币种',c.currency]])+
      agreementForm(c),action('提交复核','save',true));
    updateTerms();
  }
  function proposal(d){
    const monthly=d.terms==='月结',contract=monthly||d.withContract;
    return {terms:d.terms,basis:d.basis,from:d.from,until:d.until,
      contract:contract?d.contract:'',file:contract?$('#ac-file').textContent:'',
      ...(monthly?{cycle:d.cycle,exceptionBasis:d.exceptionBasis,blockOverdue:d.blockOverdue==='拦截',
        limit:Math.max(0,Number(d.limit)),used:Math.max(0,Number(d.used)),overdue:Math.max(0,Number(d.overdue))}:{})};
  }
  // 从订单进入时复用同一条款、复核和版本记录。仅在明确选择生效版本后填写订单。
  function showClient(c){
    if(!embedded){location.href=url(c.id);return;}
    order.refresh();
    client=c;
    const problems=C.eligible(c,order.company,order.fixedCurrency?order.currency:c.currency);
    const use=problems.length||c.type==='内部'?'':action('使用生效条款','use',true);
    drawer('current','客户条款 · '+E(c.name),facts([['供票公司',c.company],['币种',c.currency]])+
      warning(problems.join('。'))+cooperation(c),use);
  }
  if(embedded)window.openAirCustomerTerms=options=>{
    order=options;
    client=list.find(c=>c.id===order.id);
    if(client)showClient(client);
    else register();
  };
  function persist(){
    C.save(list);
    close();
    if(embedded)showClient(client);
    else init();
  }
  function save(submit=false){
    const d=values();
    if(opened==='new'){
      const unit=selectedUnit(),ref=reference(unit),scope=registrationScope();
      const same=C.relation(list,{unit,...scope});
      if(same)return showClient(same);
      const c=C.add(list,{unit,...scope,name:ref?.name||d.name||'新购票单位',type:ref?.type||d.type,
        source:ref?.source||d.source,original:ref?.original||ref?.name||d.name,supplierId:ref?.supplierId,
        contact:d.contact,phone:d.phone,operator:d.operator});
      if(submit)C.propose(c,proposal(d));
      C.save(list);return showClient(c);
    }
    if(opened==='edit')C.edit(list,client,d);
    if(opened==='terms')C.propose(client,proposal(d));
    persist();
  }
  function search(){
    for(const key of ['company','currency','q']){
      const value=$('[name="'+key+'"]').value.trim();
      if(value)query.set(key,value);else query.delete(key);
    }
    refresh();
  }
  function refresh(){history.replaceState(null,'','?'+query);init();}
  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-ac],[data-filter],[data-view]');
    if(!b)return;
    for(const key of ['filter','view'])if(b.dataset[key]){query.set(key,b.dataset[key]);refresh();return;}
    try{
      switch(b.dataset.ac){
        case 'use':order.use(client.id);close();break;
        case 'search':search();break;
        case 'reset':for(const k of ['q','company','currency','filter'])query.delete(k);refresh();break;
        case 'new':register();break;
        case 'edit':drawer('edit','修改购票资料',grid(input('结算客户','name',client.name)+input('单位编号','unit',client.unit,'text','readonly')+contact(client))+
          (client.aliases.length?note('曾用名　'+client.aliases.join('、')):''),action('保存','save',true));break;
        case 'terms':conditions(client);break;
        case 'reuse':{
          const ref=reference(b.dataset.unit);
          $('[name=source]').value=ref.refSource;profile(ref.unit);break;
        }
        case 'propose':save(true);break;
        case 'save':save();break;
        case 'review':{
          const v=C.pending(client);
          drawer('review','财务复核',facts([['供票公司',client.company],['币种',client.currency],['有效期',dates(v)]])+'<h3 class="form-section-title">第 '+v.version+' 期 · '+v.terms+'</h3>'+
            versionFacts(v)+'<h3 class="form-section-title">复核意见</h3>'+grid(input('办理说明','comment',v.terms==='月结'?'已核对合同、账期及授信依据':'已核对单位和收款约定')),
            action('退回补充','reject')+action('复核通过','approve',true));break;
        }
        case 'approve':case 'reject':{
          const accept=b.dataset.ac==='approve',comment=get('comment');
          C.review(client,C.pending(client).version,accept,!accept&&comment.startsWith('已核对')?'请补充收款约定依据':comment);
          persist();break;
        }
        case 'close':close();break;
      }
    }catch(e){
      const box=$('#ac-error')||root;
      box.innerHTML=warning(e.message);box.scrollIntoView({block:'nearest'});
    }
  });
  root.addEventListener('input',e=>{if(opened==='new'&&['unit','name'].includes(e.target.name))identify();});
  root.addEventListener('change',e=>{
    const key=e.target.name;
    if(opened==='new'&&key==='source')profile();
    if(opened==='new'&&key==='ref'&&get('source')==='搜索结果'&&get('ref')){
      const ref=reference(get('ref'));
      $('[name=source]').value=ref.refSource;profile(ref.unit);
    }else if(opened==='new'&&['ref','company','currency'].includes(key))identify(true);
    if(key==='terms'||key==='withContract')updateTerms();
    if(key==='attachment'&&e.target.files[0]){
      $('#ac-file').textContent=e.target.files[0].name;
      $('#ac-file').hidden=true;
    }
  });
  document.addEventListener('keydown',e=>{
    if(opened&&e.key==='Escape')close();
    if(!embedded&&!opened&&e.key==='Enter'&&e.target.name==='q')search();
  });
  init();
})();
