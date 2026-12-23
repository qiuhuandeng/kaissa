'use strict';
/* 三类供票沿用各自的名单、机位和报价步骤，共用委托人选择及客户约定。 */
window.createAirCustomerEntry=function({field,esc,facts,section,amount,orders}){

  const A=window.AirCustomers,F=window.AirFunds,db=F.load();
  F.syncOrders(db,orders,window.AirBusiness.load());
  const customers=A.load(db);
  const candidates=o=>customers.filter(c=>c.type===o.customerType&&c.company===o.company);
  const key=(c,o)=>candidates(o).some(x=>x.name===c.name&&x.id!==c.id)?'@'+c.id:c.name;
  function customerField(o,charter=false){
    const rows=candidates(o),found=rows.find(c=>c.id===o.customerId);
    const values=[['','请选择结算客户']];
    if(o.customerType==='散客')values.push(['+personal','＋ 本次个人委托']);
    for(const c of rows){
      const v=A.current(c);
      const title=[c.name,key(c,o)===c.name?'':c.unit,c.currency,c.type==='内部'?'内部结算':v?.terms||'待约定'].filter(Boolean).join(' · ');
      values.push([key(c,o),title+(A.eligible(c,o.company,c.currency).length&&c.type!=='内部'?'（'+A.status(c)+'）':'')]);
    }
    const selected=o.personal?'+personal':found?key(found,o):o.customer;
    if(selected&&!values.some(([k])=>k===selected))values.push([selected,o.customer+'（原单）']);
    const html=field('结算客户 *','customer',selected,'text',values,'data-buyer');
    if(charter)return html.replace('data-field=','data-charter=');
    const tools=termsAction(o);
    return tools?'<div class="ao-customer-choice">'+html+tools+'</div>':html;
  }
  function select(o,value,clientId){
    if(value==='+personal'){A.individual(o);return;}
    const c=clientId?customers.find(x=>x.id===clientId):candidates(o).find(c=>key(c,o)===value);
    if(clientId&&!c)throw Error('未找到该客户条款');
    if(c&&c.type!=='内部'){
      const next={...o};
      if(!o.seat&&!o.charterSupply)next.currency=c.currency;
      A.bind(next,c);
      // 更换同一客户的条款不能覆盖本单另行指定的付款人和开票对象。
      if(c.id===o.customerId)for(const k of ['payer','invoiceTitle'])if(o[k]&&o[k]!==o.customer)next[k]=o[k];
      A.reset(o);Object.assign(o,next);
    }else{
      A.reset(o);
      o.customer=c?.name||'';
      o.terms=c?.type==='内部'?'账期':'现结';
    }
  }
  function start(o,id){
    const c=customers.find(c=>c.id===id);
    if(!c)throw Error('未找到购票关系，请核对客户条款');
    if(o.type==='团队票')window.AirOrders.teamSource.mode(o,'外部委托');
    if(o.type==='包机票'&&c.type==='散客')window.AirCharterOrder.init(o,'余位散卖');
    o.customerType=c.type;
    select(o,key(c,o));
    o.operator=c.operator;
  }
  function termsField(o){
    if(o.customerType==='内部')return field('客户结算条件','terms',o.terms,'text',['现结','预付','账期']);
    return field('客户结算条件','terms',o.clientTerms?.terms||(!o.customer?'待选择客户':o.terms==='账期'?'月结':o.terms),'text',null,'readonly');
  }
  const scopeError=o=>o.clientTerms&&(o.company!==o.clientTerms.company||o.currency!==o.clientTerms.currency||o.customerId!==o.clientTerms.customerId);
  function termsAction(o){
    if(!window.openAirCustomerTerms||o.teamIntake||o.customerType==='内部'||o.personal)return '';
    const btn=(label,id)=>'<button type="button" class="ao-link" data-ao="buyer-terms" data-id="'+esc(id)+'">'+label+'</button>';
    if(o.customerId)return btn('查看客户条款',o.customerId);
    return ['企业','同行'].includes(o.customerType)?btn('新增客户条款',''):'';
  }
  function view(o,id,use){
    window.openAirCustomerTerms({id,type:o.customerType,company:o.company,currency:o.currency,
      fixedCurrency:!!(o.seat||o.charterSupply),use,refresh:()=>{
        customers.splice(0,customers.length,...A.load(db));
        const current=document.querySelector('#ao-edit-form select[data-buyer]');
        if(!current)return;
        const template=document.createElement('template');
        template.innerHTML=customerField(o);
        current.replaceWith(template.content.querySelector('select[data-buyer]'));
      }});
  }
  function pending(o,value){
    const c=candidates(o).find(c=>key(c,o)===value);
    if(c&&c.type!=='内部'&&A.eligible(c,o.company,o.seat?o.currency:c.currency).length)return c.id;
  }
  function context(o){
    if(o.customerType==='内部')return o.customer?facts([['内部接收公司',o.customer],['供票公司',o.company]]):'';
    if(!o.customer&&!o.personal)return '';
    const v=o.clientTerms;
    const contact=o.personal?field('委托人姓名','personalName',o.personalName)+field('联系电话','contactPhone',o.contactPhone):
      o.charterVersion?'':field('联系人','contact',o.contact)+field('联系电话','contactPhone',o.contactPhone);
    const check=v?.terms==='月结'?F.creditCheck({...db,orders:db.orders.filter(x=>x.id!==o.id)},o,A.today()):null;
    const credit=check?[['信用额度 / 已占用',amount(v.limit,o.currency)+' / '+amount(check.credit.used,o.currency)],['可用额度',amount(check.available,o.currency)],['逾期金额',amount(check.credit.overdue||0,o.currency)]]:[];
    return section('委托与收款',facts([['供票公司',o.company],['签约客户',v?.customer||(!o.personal?o.customer:'本次个人委托')],
      ['收款条件',o.personal?'现结':(v?.terms||o.terms)+' · '+o.currency],...(v?[['条款依据',v.contract||v.basis],['到期日',v.until||'长期'],...(v.terms==='月结'?[['账期',v.cycle||'待核对'],...credit]:[])]:[])])+
      '<div class="ao-grid">'+contact+field('付款人','payer',o.payer||'','text','', 'placeholder="同结算客户"')+
      field('开票对象','invoiceTitle',o.invoiceTitle||'','text',null,'placeholder="同结算客户"')+'</div>');
  }
  function assessment(o){
    const reasons=[];
    if(scopeError(o))reasons.push('客户、供票公司或币种与客户约定不符，请核对所选机位和结算条件。');
    const v=o.clientTerms;
    if(v?.terms==='月结'){
      const test={...o,id:o.id||'__new__'};
      const check=F.creditCheck({...db,orders:db.orders.filter(r=>r.id!==test.id)},test,A.today());
      if(check.reasons.length)reasons.push(check.reasons.join('，')+'，请在收付款核验本单或申请例外。');
      reasons.push('本单按 '+v.cycle+' 办理，可用额度 '+amount(check.available,o.currency)+'。');
    }
    return reasons.join(' ');
  }
  function settlement(o){
    const sources=A.sources(db,o),supplier=(window.SupplierCompanyView||[]).find(s=>s.name===o.supplier);
    const agreements=window.AirAgreements.load().records.filter(r=>r.airline===o.carrier&&r.currency===o.currency);
    const selected=sources.find(s=>s.account===o.account&&F.accountReady(db,s));
    const clearing={BSP:'国际航协统一扣款','航司平台':'航司平台余额','第三方票代':'按票代协议付款','包机协议':'航司直付'}[o.source];
    return section('供票与清算',facts([['供票供应商',o.supplier||'待选'],['业务准入',supplier?.status||'待核对'],['承运航司',o.carrier||'待选'],
      ['采购渠道',o.source],['清算方式',clearing||'按协议核对'],['财务账户',selected?selected.account+' · 已核准':sources.some(s=>F.accountReady(db,s))?'有已核准账户，待选择':'待财务核准'],
      ['采购依据',o.agreement||selected?.agreement||'待核对'],['航司框架协议',agreements.map(r=>r.id+' · '+(r.state==='有效'&&r.end<A.today()?'已到期':r.state)+' · '+r.start+' 至 '+r.end+(r.previous?' · 续自 '+r.previous:'')).join('、')||'无对应协议']])+
      '<p class="ao-related">'+(supplier?'<a href="../../resource/supplier-detail.html?supplier='+encodeURIComponent(supplier.id)+'">供应商档案</a>　':'')+
      '<a href="../../resource/resource-flight-block.html">航司协议</a></p>')+
      (o.clientTerms?'<p class="ao-muted"><span id="ac-assess">'+esc(assessment(o))+'</span>'+termsAction(o)+'</p>':'');
  }
  function update(o){
    const message=document.getElementById('ac-assess');
    if(message)message.textContent=assessment(o);
  }
  function matchImported(o){
    if(o.clientTerms||!o.customer)return;
    const rows=candidates(o).filter(c=>c.name===o.customer&&c.currency===o.currency);
    if(rows.length===1&&!A.eligible(rows[0],o.company,o.currency).length)A.bind(o,rows[0]);
  }
  return {view,pending,matchImported,start,update,customerField,select,context,termsField,settlement,scopeError,reset:A.reset,finish:A.finish};
};
