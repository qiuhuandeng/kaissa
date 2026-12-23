/* 购票关系与条款。只保存客户资料，不把查询时汇总的订单写回资金或业务账。 */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./air-funds-model.js'));
  else root.AirCustomers=factory(root.AirFunds);
})(typeof window==='undefined'?globalThis:window,function(F){
  'use strict';
  const storageKey='caesar-air1-customers-v1';
  const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
  const norm=v=>String(v||'').trim().toUpperCase();
  const distinct=(a,b)=>a.company!==b.company||a.currency!==b.currency;
  const archive=(profiles={})=>[
    ...Object.entries(profiles).map(([name,p])=>({name,unit:p.unit,contact:p.contact,phone:p.phone,type:'企业',source:'企业档案'})),
    // 分销原型的资料在静态行中。用相同单位编号引用，回归逐行核对渠道名称和联系人。
    ...[['北京远行国际代理中心','张建国','138****4521','FX-001'],['广州邮轮联盟分销中心','赵明','150****3391','FX-002']]
      .map(([name,contact,phone,unit])=>({name,unit,contact,phone,type:'同行',source:'同行分销'}))
  ];
  const relation=(list,d)=>list.find(c=>c.unit===norm(d.unit)&&!distinct(c,d));
  const matchesName=(c,q)=>[c.unit,c.name,c.contact,c.phone,...(c.aliases||[]),...(c.versions||[]).map(v=>v.contract)]
    .some(v=>norm(v).includes(norm(q)));
  // 企业和分销档案只提供单位资料。同一单位有多份约定时优先找当前供票公司、币种的经办资料。
  function references(list,archives,scope){
    const units=new Map();
    for(const c of list){
      if(!['企业','同行'].includes(c.type))continue;
      if(!units.has(c.unit)||!distinct(c,scope))units.set(c.unit,{...c,refSource:'已有客户'});
    }
    for(const row of archives)if(!units.has(row.unit))units.set(row.unit,{...row,refSource:row.source});
    return [...units.values()];
  }
  function lookup(list,archives,scope,keyword){
    if(!norm(keyword))return [];
    const hits=[...list,...archives].filter(c=>['企业','同行'].includes(c.type)&&matchesName(c,keyword));
    const exact=hits.find(c=>norm(c.unit)===norm(keyword));
    const units=new Set((exact?[exact]:hits).map(c=>c.unit));
    return references(list,archives,scope).filter(c=>units.has(c.unit));
  }
  function add(list,input){
    const d=F.copy(input);
    d.unit=norm(d.unit)||F.id('WT');
    const unit=list.find(c=>c.unit===d.unit);
    const found=relation(list,d);
    if(found)return found;
    const c={...d,id:d.id||F.id('KH'),name:unit?.name||d.name,type:unit?.type||d.type,aliases:unit?.aliases.slice()||[],
      operator:d.operator||'孙丽',versions:d.versions||[],original:d.original||d.name};
    list.unshift(c);
    return c;
  }
  function edit(list,c,d){
    for(const row of list.filter(x=>x.unit===c.unit)){
      if(d.name&&d.name!==row.name){
        row.aliases=[...new Set([...row.aliases,row.name])];
        row.name=d.name;
      }
    }
    for(const key of ['contact','phone','operator'])if(d[key]!=null)c[key]=d[key];
  }
  function current(c,day=today()){
    // 新一期生效后，已替换的条款不因新合同到期自动恢复。
    return c.versions.find(v=>v.status==='已复核'&&v.from<=day)||null;
  }
  const pending=c=>c.versions.find(v=>v.status==='待复核');
  function status(c,day=today()){
    const v=current(c,day);
    if(pending(c))return '待复核';
    if(!v)return c.versions.some(x=>x.status==='已复核')?'待生效':'待约定';
    return v.until&&v.until<day?'已到期':'生效中';
  }
  function propose(c,d){
    if(pending(c))throw Error('请先办理待复核条款');
    const version=c.versions.length+1;
    const v={...F.copy(d),version,customerId:c.id,customer:c.name,company:c.company,currency:c.currency,
      status:'待复核',valid:false,operator:c.operator,created:today()};
    if(v.terms!=='月结')Object.assign(v,{cycle:'',exceptionBasis:'',limit:0,used:0,overdue:0,blockOverdue:false});
    c.versions.unshift(v);
    return v;
  }
  function review(c,version,accept,comment){
    const v=pending(c);
    if(!v||v.version!==version)throw Error('本期已办理，请查看审批记录');
    if(accept&&(!F.date(v.from)||(v.until&&(!F.date(v.until)||v.until<v.from))||
        (v.terms==='月结'&&(!v.contract||!v.file||!v.until||!v.cycle||!v.basis))))
      throw Error('月结需核实合同、附件、账期和授信依据，有效期需前后相符。可退回补充。');
    Object.assign(v,{valid:accept,status:accept?'已复核':'已退回',reviewer:'李梅',reviewed:today(),comment});
  }
  function eligible(c,company,currency,day=today()){
    const v=current(c,day),reasons=[];
    if(c.company!==company)reasons.push('供票公司不符，请选择对应公司的购票关系');
    if(c.currency!==currency)reasons.push('币种不符，请核对机位或改选同币种条款');
    if(!v)reasons.push(pending(c)?'条款待财务复核':'尚无生效条款，请核对生效日或登记约定');
    else if(v.until&&day>v.until)reasons.push('合同已到期，请续签并复核');
    return reasons;
  }
  function reset(o){
    for(const k of ['customerId','originalBuyer','clientTerms','personal','contact','contactPhone','payer','invoiceTitle','personalName','receiver','clientUnit'])delete o[k];
  }
  function bind(o,c,day=today()){
    const reasons=eligible(c,o.company,o.currency,day);
    if(reasons.length)throw Error(reasons.join('。'));
    reset(o);
    const v=F.copy(current(c,day));
    Object.assign(o,{customerId:c.id,clientUnit:c.unit,originalBuyer:c.legacy||'',customer:c.name,customerType:c.type,clientTerms:{...v,accepted:day},
      terms:v.terms==='月结'?'账期':v.terms,contact:c.contact||'',contactPhone:c.phone||'',payer:c.name,invoiceTitle:c.name});
  }
  function individual(o){
    reset(o);
    Object.assign(o,{personal:true,personalName:'陈晓',customer:'陈晓',contact:'陈晓',contactPhone:'138****2618',terms:'现结',customerType:'散客'});
  }
  function finish(o){
    if(o.personal){
      o.customer=o.contact=o.personalName?.trim()||'陈晓';
      o.customerId||=F.id('GR');
      o.clientUnit=o.customerId;
      o.clientTerms={company:o.company,currency:o.currency,customer:o.customer,customerId:o.customerId,accepted:o.clientTerms?.accepted||today(),terms:'现结',valid:true,used:0,limit:0,basis:'本次个人委托'};
      o.terms='现结';
    }
    if(o.customerType==='内部')o.receiver=o.customer;
    if(o.clientTerms){
      o.terms=o.clientTerms.terms==='月结'?'账期':o.clientTerms.terms;
      o.payer=o.payer?.trim()||o.customer;
      o.invoiceTitle=o.invoiceTitle?.trim()||o.customer;
    }
  }
  const matches=(c,o)=>!distinct(c,o)&&(o.customerId?o.customerId===c.id:c.legacy===o.customer);
  function complete(list,db){
    // 旧单只有名称。仅原始关系承接这批历史单，后来登记的同名单位不得认入。
    const rows=db.orders.filter(o=>o.customer&&o.customer!=='待补结算客户');
    for(const o of rows){
      if(list.some(c=>matches(c,o)))continue;
      if(o.customerId&&!o.personal)continue;
      const typed=rows.find(r=>!distinct(r,o)&&r.customer===o.customer&&r.customerType&&!r.customerId)||o;
      const type=typed.customerType||(o.customer.includes('旅行社')?'同行':'企业');
      const id=o.customerId||'LS-'+[o.company,o.customer,o.currency].join('-');
      const c=add(list,{id,unit:o.clientUnit||'LS-'+o.customer,type,name:o.customer,company:o.company,currency:o.currency,
        source:o.personal?'个人委托':'历史订单',legacy:o.customerId?'':o.customer,contact:o.contact||'',phone:o.contactPhone||'',operator:typed.operator});
      const old=F.credit(db,typed);
      // 不把单笔预付款或无授权的历史月结推定为今后的授信。
      const modes=new Set(rows.filter(x=>matches(c,x)).map(x=>F.credit(db,x).terms));
      if(type==='内部'||!old.terms||modes.size>1||(old.terms==='月结'&&!old.valid))continue;
      c.versions.push({...F.copy(old),from:old.terms==='月结'?old.from:'1900-01-01',until:old.terms==='月结'?old.until:'',
        version:1,status:'已复核',origin:true,valid:true,basis:old.basis||'沿用原收款条件',customerId:id});
    }
    for(const [unit,name] of [['SUP-AIR-003','北京环球票务'],['WT-002','远行同业旅行社']]){
      if(list.some(c=>c.unit===unit))continue;
      const c=add(list,{unit,id:unit,name,company:F.company,currency:'CNY',type:'同行',source:'直接委托',
        supplierId:unit==='SUP-AIR-003'?unit:'',contact:'王经理',phone:'136****5231'});
      c.versions.push({version:1,status:'已复核',terms:'现结',company:c.company,customerId:c.id,currency:c.currency,customer:name,
        from:'2026-01-01',until:'',valid:true,basis:'购票委托书',used:0,limit:0});
    }
    return list;
  }
  function load(db){
    let list=[];
    try{list=JSON.parse(sessionStorage.getItem(storageKey)||'[]');}catch(_){}
    return complete(list,db);
  }
  function save(list){sessionStorage.setItem(storageKey,JSON.stringify(list));}
  function summary(db,c,day=today()){
    const orders=db.orders.filter(o=>matches(c,o));
    const plans=orders.filter(F.collectible).map(o=>F.receivablePlan(db,o));
    const rows=plans.flatMap(p=>F.planRows(db,p).map(r=>({...r,cycle:p.order.clientTerms?.cycle,contract:p.order.clientTerms?.contract,unresolved:!p.valid||!!p.unassigned})));
    const overdue=F.sum(rows.filter(r=>!r.unresolved&&r.date&&r.date<day&&r.remaining>0).map(r=>r.remaining));
    return {orders,rows,paid:F.sum(plans.map(p=>p.paid)),remaining:F.sum(plans.map(p=>p.remaining||0)),overdue,
      unknown:plans.filter(p=>p.remaining===null||!p.valid||p.unassigned).length};
  }
  function sources(db,o){
    return db.sources.filter(s=>!distinct(s,o)&&s.type===o.source&&(o.source==='BSP'||s.supplier===o.supplier));
  }
  return {relation,matchesName,references,lookup,add,edit,archive,load,save,complete,current,status,pending,propose,review,eligible,bind,individual,finish,reset,matches,summary,sources,today};
});
