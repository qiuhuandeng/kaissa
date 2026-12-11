/* Cruise procurement prototype: one browser session, shared with the existing approval center. */
(function (root) {
  'use strict';
  const KEY='caissa.cruise.purchase.v1';
  const clone=x=>JSON.parse(JSON.stringify(x));
  const sum=(rows,key)=>rows.reduce((n,r)=>n+Number(r[key]||0),0);
  const money=n=>Number(n||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const esc=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const types=['包船','切舱'];
  const scopes=['单航次采购','多航次打包','整季／整年框架'];
  const states={contracts:['草稿','待审批','已退回','待签订','已签订'],orders:['草稿','待审批','已退回','待执行','部分入库','已入库'],receipts:['待入库','异常待处理','待审核','已退回','已入库']};
  const pages={contracts:'procurement-contracts.html',orders:'procurement-orders.html',receipts:'procurement-receipts.html'};
  const matters={contracts:'邮轮采购合同',orders:'邮轮采购订单',receipts:'邮轮舱位确认'};
  let memory;
  function now(){return new Date().toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'});}
  function log(row,text){(row.history||(row.history=[])).push({at:now(),text,user:'当前用户'});}
  function uid(s,prefix){s.serial=(s.serial||100)+1;return prefix+'-'+s.serial;}
  function find(s,kind,id){const row=s[kind].find(r=>r.id===id);if(!row)throw Error('未找到对应单据');return row;}
  const billable = line => Number((line.basis==='按人'?line.people:line.quantity)||0);
  const charge = (lines,key) => lines.reduce((n,line)=>n+billable(line)*Number(line[key]||0),0);
  function total(lines){return ['price','tax','fuel','other'].reduce((amount,key)=>amount+charge(lines,key),0);}
  function costSummary(c){
    const packageCost=c.costMode==='package';
    const factor=c.scope===scopes[2]?Number(c.maxVoyages||1):Math.max(1,c.voyages.length);
    const cabins=packageCost?Number(c.totalCabins||0):sum(c.lines,'quantity')*factor;
    const ticket=packageCost?Number(c.ticketTotal||0):charge(c.lines,'price')*factor;
    const tax=packageCost?Number(c.taxTotal||0):charge(c.lines,'tax')*factor;
    const fuel=packageCost?Number(c.fuelTotal||0):charge(c.lines,'fuel')*factor;
    const other=packageCost?Number(c.otherTotal||0):charge(c.lines,'other')*factor;
    return {cabins,ticket,tax,fuel,other,total:ticket+tax+fuel+other};
  }
  function contractTotal(c){return costSummary(c).total;}
  function normalizeContract(c){
    const {currency,guarantee,shortfall,guaranteeRule,...terms}=clone(c);
    const lines=(terms.lines||[]).map(l=>({basis:'按间',note:'',...l}));
    const oldPackage=!terms.costMode&&c.type==='包船';
    const base={...terms,lines,voyages:terms.voyages||[]};
    const oldCost=oldPackage?costSummary(base):null;
    const normalized={
      ...base,
      type:c.type==='散位代理'||terms.archivedAgency?'—':c.type==='包船'?'包船':'切舱',
      archivedAgency:Boolean(terms.archivedAgency||c.type==='散位代理'),
      legacyGuarantee:terms.legacyGuarantee||(c.type==='保底切舱'?{guarantee,shortfall,guaranteeRule}:null),
      costMode:terms.costMode||(oldPackage?'package':'detail'),
      totalCabins:terms.totalCabins??oldCost?.cabins??0,
      ticketTotal:terms.ticketTotal??oldCost?.ticket??0,
      taxTotal:terms.taxTotal??oldCost?.tax??0,
      fuelTotal:terms.fuelTotal??oldCost?.fuel??0,
      otherTotal:terms.otherTotal??oldCost?.other??0,
      costNote:terms.costNote||'',
      signingCompany:terms.signingCompany||'上海凯撒',
      creator:terms.creator||'王强',
      approver:terms.approver||'采购负责人',
      reminderDays:terms.reminderDays??5,
      reminderRecipients:[...new Set((terms.reminderRecipients||[]).map(name=>String(name).trim()).filter(Boolean))],
      payments:(terms.payments||[]).map((p,i)=>({...p,id:p.id??(terms.id?String(i):undefined)})),
      penalties:terms.penalties||[],
      attachments:terms.attachments||[]
    };
    if(normalized.effective)normalized.effective=normalizeContract(normalized.effective);
    return normalized;
  }
  function activeContract(c){return c?.effective||c;}
  function voyageContractOptions(s=read()){
    return s.contracts.map(activeContract).filter(contract=>!contract.archivedAgency);
  }
  function scheduleContractOptions(voyage,s=read()){
    if(!voyage)return [];
    return voyageContractOptions(s).filter(c=>{
      if(c.status!=='已签订')return false;
      const ordered=s.orders.some(order=>order.contractId===c.id&&order.status!=='草稿'&&order.status!=='待审批'&&order.status!=='已退回'&&
        (order.ship||c.ship)===voyage.ship&&order.voyage?.date===voyage.date);
      return ordered||c.ship===voyage.ship&&(c.id===voyage.contractId||
        c.voyages.some(v=>v.date===voyage.date)||
        (c.scope===scopes[2]&&c.start&&c.end&&voyage.date>=c.start&&voyage.date<=c.end));
    });
  }
  function linkedSchedules(){
    try{
      return Object.values(JSON.parse(root.localStorage?.getItem('caissa.cruise.sales-schedules.v1')||'{}'))
        .filter(row=>row.departure&&row.voyage&&row.cruiseContract&&row.cruiseCostCompany);
    }catch{return [];}
  }
  function voyagePurchaseLines(contract){
    if(!contract||contract.type!=='切舱'||contract.costMode==='package')return [];
    return clone(contract.lines);
  }
  function canEditContract(c){return !c.archivedAgency&&['草稿','已退回','待签订','已签订'].includes(c.status);}
  function requiresOrder(c){return c.scope===scopes[2]||c.costMode==='package'||c.archivedAgency;}
  function orderVoyage(c){
    if(c.scope!==scopes[2]&&c.voyages.length)return clone(c.voyages[0]);
    const date=c.start||'2026-12-24',back=new Date(date+'T00:00:00Z');
    back.setUTCDate(back.getUTCDate()+7);
    return {date,back:back.toISOString().slice(0,10),port:'barcelona',endPort:'rome'};
  }
  function orderLines(c){
    if(c.costMode!=='package')return clone(c.lines);
    return [{code:'BA',category:'阳台',quantity:Number(c.totalCabins)||0,price:0,tax:0,fuel:0,other:0,basis:'按间',note:''}];
  }
  function freshContract(){return normalizeContract({id:'',title:'地中海邮轮舱位采购',type:'切舱',company:'地中海邮轮',ship:'ideal',supplier:'地中海邮轮中国销售中心',scope:scopes[0],start:'2026-12-24',end:'2027-12-31',
    voyages:[{date:'2026-11-26',back:'2026-12-03',port:'barcelona',endPort:'rome'}],lines:[{code:'BA',category:'阳台',quantity:15,price:20000,tax:1600,fuel:400,other:0}],
    payments:[{name:'大额定金',amount:66000,due:'2026-10-30'},{name:'尾款',amount:264000,due:'2026-11-12'}],settlement:'按船方确认舱位及费用账单核对，已付定金冲抵尾款。',
    penalties:[{days:45,rate:0},{days:30,rate:30},{days:14,rate:100}],upgrade:'同航次升舱须船方确认并补差；降舱不自动退差。',roster:'2026-11-12',attachments:[{name:'船方采购合同（示例）.pdf',example:true}],status:'草稿',history:[]});}
  function source(s,r){return find(s,r.sourceKind,r.sourceId);}
  function contractFor(s,r,kind){return kind==='contracts'?r:activeContract(find(s,'contracts',r.contractId));}
  function receiptUse(s,r){
    const c=contractFor(s,r,'receipts'),o=r.sourceKind==='orders'?source(s,r):null;
    const dedicated=Boolean(r.supplyUse==='指定订单订舱'||c.archivedAgency);
    return {dedicated,salesOrder:r.salesOrder||o?.salesOrder||'',label:dedicated?'指定订单订舱':'航次共享舱位',signingCompany:r.signingCompany||c.signingCompany};
  }
  function ensureReceipts(s,kind,id){
    const obj=find(s,kind,id),c=activeContract(contractFor(s,obj,kind));
    if(kind==='contracts'&&(requiresOrder(c)||c.status!=='已签订'))return;
    const voyages=kind==='contracts'?c.voyages:[obj.voyage];
    voyages.forEach(v=>{
      const related=s.receipts.filter(r=>r.sourceKind===kind&&r.sourceId===id&&r.voyage.date===v.date);
      if(related.some(r=>r.status!=='已入库'))return;
      const lines=(kind==='contracts'?c.lines:obj.lines).map(l=>{const received=related.reduce((n,r)=>n+sum(r.lines.filter(x=>x.code===l.code),'accepted'),0);const remaining=Math.max(0,Number(l.quantity)-received);return {...clone(l),quantity:remaining,received:remaining,receivedCode:l.code,accepted:0};}).filter(l=>l.quantity>0);
      if(!lines.length)return;
      const receipt={id:uid(s,'RK-YL'),sourceKind:kind,sourceId:id,contractId:c.id,ship:obj.ship||c.ship,signingCompany:obj.signingCompany||c.signingCompany,voyage:clone(v),lines,status:'待入库',supplierRef:'船方舱位确认单（示例）',resolution:'',history:[]};log(receipt,'采购已确定，等待舱位核对');s.receipts.unshift(receipt);
    });
  }
  function request(s,kind,row){
    row.status=kind==='receipts'?'待审核':'待审批';
    row.approvalNo=uid(s,'APR-YL');
    const {effective,...review}=clone(row);
    s.approvals.push({id:row.approvalNo,kind,sourceId:row.id,status:'待审批',submitted:now(),opinion:'',review,revision:Boolean(effective)});log(row,'提交'+matters[kind]+'审批');
  }
  function seed(){
    const s={version:1,serial:100,contracts:[],orders:[],receipts:[],approvals:[],pools:[],voyages:[]};
    const soon=new Date();soon.setDate(soon.getDate()+3);
    const c1={...freshContract(),id:'HT-YL-001',title:'地中海冬季框架协议',scope:scopes[2],start:'2026-11-01',end:'2027-03-31',maxVoyages:10,status:'已签订'};
    const c2={...freshContract(),id:'HT-YL-002',title:'日韩线10航次×15间',signingCompany:'福建凯撒',ship:'glory',scope:scopes[1],status:'已签订',legacyGuarantee:{guarantee:80,shortfall:60,guaranteeRule:'未达保底间数 × 每间船票成本 × 补差比例，最终以双方结算为准。'},reminderRecipients:['李敏'],voyages:Array.from({length:10},(_,i)=>{let d=new Date('2026-11-12T00:00:00Z');d.setUTCDate(d.getUTCDate()+7*i);let b=new Date(d);b.setUTCDate(b.getUTCDate()+6);return {date:d.toISOString().slice(0,10),back:b.toISOString().slice(0,10),port:'shanghai',endPort:'shanghai'};})};
    c2.payments[1].due=soon.toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
    const c3={...freshContract(),id:'HT-YL-003',title:'地中海西线已采购舱位',status:'已签订',voyages:[{date:'2026-11-12',back:'2026-11-19',port:'barcelona',endPort:'rome'}],lines:[{code:'BA',category:'阳台',quantity:20,price:22000,tax:0,fuel:0,other:0},{code:'BC',category:'阳台',quantity:6,price:20000,tax:0,fuel:0,other:0}]};
    const c4={...freshContract(),id:'HT-YL-004',title:'暑期整船采购（示例）',type:'包船',costMode:'package',lines:[],totalCabins:1060,ticketTotal:19000000};
    const c5={...freshContract(),id:'HT-YL-005',title:'春节航次切舱采购'};
    s.contracts=[c1,c2,c3,c4,c5];s.contracts.forEach(c=>log(c,'合同资料示例'));request(s,'contracts',c5);
    const o1={id:'PO-YL-001',contractId:c1.id,voyage:{date:'2026-12-03',back:'2026-12-10',port:'barcelona',endPort:'rome'},lines:clone(c1.lines),status:'待执行',supplierRef:'MSC-DEC03-15',salesOrder:'',history:[],changes:[]};log(o1,'采购订单已通过，等待船方舱位入库');
    const o2={...clone(o1),id:'PO-YL-002',voyage:{...o1.voyage,date:'2026-12-10',back:'2026-12-17'},history:[]};s.orders=[o1,o2];request(s,'orders',o2);ensureReceipts(s,'orders',o1.id);ensureReceipts(s,'contracts',c2.id);
    const exception=s.receipts.find(r=>r.sourceId===c2.id);exception.lines[0].received=13;exception.lines[0].receivedCode='OV';exception.status='异常待处理';log(exception,'船方确认13间海景，与采购15间阳台不符');
    s.receipts.unshift({id:'RK-YL-003',sourceKind:'contracts',sourceId:c3.id,contractId:c3.id,voyage:clone(c3.voyages[0]),lines:c3.lines.map(l=>({...l,received:l.quantity,receivedCode:l.code,accepted:l.quantity})),status:'已入库',supplierRef:'MSC-MED-1112',resolution:'',legacyNo:'CRU-BLK-20261112-005',poolIds:[],history:[{at:'2026-10-23 10:00',user:'邮轮采购',text:'已入库；原共同使用与独立分配记录保留'}]});
    return s;
  }
  function normalizeState(s){
    s.contracts=s.contracts.map(normalizeContract).filter(c=>!c.archivedAgency||
      s.orders.some(o=>o.contractId===c.id)||s.receipts.some(r=>r.contractId===c.id)||s.approvals.some(a=>a.kind==='contracts'&&a.sourceId===c.id));
    for(const a of s.approvals)if(a.kind==='contracts'&&a.review)a.review=normalizeContract(a.review);
    for(const r of [...s.orders,...s.receipts]){
      const contract=activeContract(s.contracts.find(c=>c.id===r.contractId));
      if(contract){r.signingCompany||=contract.signingCompany;r.ship||=contract.ship;}
    }
    return s;
  }
  function read(){
    try{const data=JSON.parse(root.sessionStorage.getItem(KEY));if(data?.version===1)return normalizeState(data);}catch(e){}
    if(!memory)memory=seed();
    return normalizeState(clone(memory));
  }
  function write(s){
    memory=clone(s);
    try{root.sessionStorage.setItem(KEY,JSON.stringify(s));}catch(e){}
    if(root.CustomEvent)root.dispatchEvent?.(new root.CustomEvent('caissa:cruise-purchase-change'));
    return s;
  }
  function effectiveTerms(row){
    const {effective,history,...terms}=row;
    return clone(terms);
  }
  function saveContract(s,row,data){
    const prepared=normalizeContract(data);
    const prior=row.effective||(['待签订','已签订'].includes(row.status)?effectiveTerms(row):null);
    const {id,history,approvalNo,signedRef,signedDate,creator}=row;
    const knownPayments=new Set((row.payments||[]).map(p=>p.id));
    // Existing legacy nodes have numeric IDs. New nodes always receive their own reference.
    const payments=(data.payments||[]).map(p=>({...p,id:knownPayments.has(p.id)&&p.id!=null?p.id:uid(s,'PLAN')}));
    Object.assign(row,prepared,{id,history,approvalNo,signedRef,signedDate,creator:creator||prepared.creator,
      status:'草稿',effective:prior,payments});
    log(row,prior?'保存补充协议草稿':'保存采购合同');
  }
  function preserveOrderCosts(s,o,previousLines=[]){
    const c=activeContract(find(s,'contracts',o.contractId));
    const packaged=c.costMode==='package';
    o.lines=o.lines.map(l=>{
      const limit=packaged?null:c.lines.find(x=>x.code===l.code);
      const prior=previousLines.find(x=>x.code===l.code);
      const base=prior||limit;
      const people=base?.basis==='按人'?Number(l.people||0):undefined;
      return {...l,basis:base?.basis||'按间',people,price:base?.price||0,tax:base?.tax||0,
        fuel:base?.fuel||0,other:base?.other||0,note:base?.note||''};
    });
    o.ship||=c.ship;
    o.signingCompany||=c.signingCompany;
  }
  function edit(kind,data,submit){
    const s=read();let row=data.id?s[kind].find(r=>r.id===data.id):null;
    if(row&&!(kind==='contracts'?canEditContract(row):['草稿','已退回'].includes(row.status)))throw Error('当前状态不能编辑，请查看原单');
    if(!row){row={id:uid(s,kind==='contracts'?'HT-YL':'PO-YL'),history:[],status:'草稿'};s[kind].unshift(row);}
    if(kind==='contracts')saveContract(s,row,data);
    else{
      const {id,history}=row;
      if(find(s,'contracts',data.contractId).archivedAgency&&(!data.id||row.contractId!==data.contractId))throw Error('历史合同仅可查看原采购订单');
      Object.assign(row,clone(data),{id,history,status:'草稿'});
      preserveOrderCosts(s,row);
      log(row,'保存采购订单');
    }
    if(submit){
      if(kind==='orders')validateOrder(s,row);
      request(s,kind,row);
    }
    write(s);
    return clone(row);
  }
  function validateOrder(s,row){
    const lines=row.lines;
    if(!lines.length||lines.some(l=>!Number.isInteger(Number(l.quantity))||Number(l.quantity)<=0))throw Error('请核对实际舱位数量');
    if(new Set(lines.map(l=>l.code)).size!==lines.length)throw Error('同一采购明细内舱型重复，请合并数量');
    const c=activeContract(find(s,'contracts',row.contractId));
    if(c.status!=='已签订')throw Error('仅已签订合同可拆采购订单');
    if(!requiresOrder(c))throw Error('已有具体航次舱型约定，不能重复拆单');
    if(row.voyage.back<row.voyage.date)throw Error('返航日期早于出发日期');
    if(c.scope===scopes[2]&&(row.voyage.date<c.start||row.voyage.date>c.end))throw Error('航次日期超出合同有效期');
    if(c.scope!==scopes[2]&&!c.archivedAgency&&!c.voyages.some(v=>row.voyage.date===v.date&&row.voyage.back===v.back))throw Error('请选择合同已约定的航次');
    const others=s.orders.filter(x=>x.id!==row.id&&x.contractId===c.id&&!['草稿','已退回'].includes(x.status));
    const dates=new Set(others.map(x=>x.voyage.date).concat(row.voyage.date));
    if(c.scope===scopes[2]&&Number(c.maxVoyages)>0&&dates.size>Number(c.maxVoyages))throw Error('采购航次数超过框架约定');
    if(c.costMode==='package'){
      const used=others.reduce((quantity,o)=>quantity+sum(o.lines,'quantity'),0);
      const direct=s.receipts.filter(r=>r.sourceKind==='contracts'&&r.sourceId===c.id);
      const directCabins=direct.reduce((n,r)=>n+sum(r.lines,r.status==='已入库'?'accepted':'quantity'),0);
      if(used+directCabins+sum(lines,'quantity')>c.totalCabins)throw Error('采购间数超过合同总间数');
      return;
    }
    lines.forEach(l=>{
      const limit=c.lines.find(x=>x.code===l.code);
      if(!limit)throw Error('舱型未在合同范围内');
      const used=others.filter(x=>x.voyage.date===row.voyage.date).reduce((n,x)=>n+sum(x.lines.filter(y=>y.code===l.code),'quantity'),0);
      if(used+Number(l.quantity)>Number(limit.quantity))throw Error('本航次采购间数超过合同约定，不能重复拆单');
    });
  }
  function submit(kind,id){const s=read(),r=find(s,kind,id);if(!['草稿','已退回'].includes(r.status))throw Error('该单据已提交或完成');if(kind==='orders')validateOrder(s,r);request(s,kind,r);write(s);return r;}
  function sign(id,reference,date){const s=read(),c=find(s,'contracts',id);if(c.status!=='待签订')throw Error('请先完成合同审批');c.status='已签订';c.signedRef=reference;c.signedDate=date;log(c,'登记双方签订：'+reference);ensureReceipts(s,'contracts',id);write(s);return c;}
  function remove(kind,id){const s=read(),r=find(s,kind,id);if(r.status!=='草稿'||s.approvals.some(a=>a.kind===kind&&a.sourceId===id))throw Error('仅从未提交审批的草稿可删除，已有审批记录须保留');s[kind]=s[kind].filter(x=>x.id!==id);write(s);}
  function changeOrder(id,lines,reason){const s=read(),o=find(s,'orders',id);if(o.status!=='待执行')throw Error('仅未入库采购订单可变更');const related=s.receipts.filter(r=>r.sourceKind==='orders'&&r.sourceId===id);if(related.some(r=>r.status==='待审核'||r.status==='已入库'||s.approvals.some(a=>a.kind==='receipts'&&a.sourceId===r.id)))throw Error('入库已有审核记录，不能覆盖采购变更，请先核对原入库事项');const before=clone(o.lines);o.lines=clone(lines);preserveOrderCosts(s,o,before);validateOrder(s,o);o.changes.push({at:now(),reason,before,after:clone(o.lines)});s.receipts=s.receipts.filter(r=>!related.includes(r));request(s,'orders',o);log(o,'提交采购变更：'+reason);write(s);return o;}
  function receive(id,rows,reference,resolution){const s=read(),r=find(s,'receipts',id);if(!['待入库','异常待处理','已退回'].includes(r.status))throw Error('该入库单已提交或完成');
    r.lines.forEach((l,i)=>{l.received=Number(rows[i].received);l.receivedCode=rows[i].receivedCode;l.accepted=0;});r.supplierRef=reference;r.resolution=resolution;
    const diff=r.lines.some(l=>l.received!==Number(l.quantity)||l.receivedCode!==l.code);
    if(r.lines.some(l=>!Number.isInteger(l.received)||l.received<0||l.received>Number(l.quantity)||l.receivedCode!==l.code)||!r.lines.some(l=>l.received>0)||diff&&!resolution){r.status='异常待处理';log(r,'登记入库差异，原采购及库存不变');write(s);return r;}
    if(diff)log(r,'处理差异：'+resolution+'；差额保持待入库');request(s,'receipts',r);write(s);return r;
  }
  function book(s,r){
    if(r.status==='已入库')throw Error('该入库单已经完成，不能重复增加库存');
    const c=contractFor(s,r,'receipts'),use=receiptUse(s,r);r.poolIds=[];r.supplyUse=use.label;r.salesOrder=use.salesOrder;
    if(!s.voyages)s.voyages=[];
    const ship=r.ship||c.ship, signingCompany=use.signingCompany;
    let voyage=s.voyages.find(v=>v.ship===ship&&v.date===r.voyage.date);
    if(!voyage){voyage={...clone(r.voyage),ship,id:'HC-'+ship.toUpperCase()+'-'+r.voyage.date.replaceAll('-','')};s.voyages.push(voyage);}
    r.voyageNo=voyage.id;
    r.lines.forEach(l=>{l.accepted=Number(l.received);if(!l.accepted)return;const key=[ship,r.voyage.date,l.code,signingCompany].join('|');let pool=s.pools.find(p=>p.key===key||!p.signingCompany&&p.key===[ship,r.voyage.date,l.code].join('|')&&signingCompany==='上海凯撒');if(!pool){pool={id:uid(s,'CW-YL'),key,ship,signingCompany,date:r.voyage.date,code:l.code,category:l.category,quantity:0,receipts:[]};s.pools.push(pool);}if(!pool.receipts.includes(r.id)){pool.quantity+=l.accepted;pool.receipts.push(r.id);}r.poolIds.push(pool.id);});
    r.status='已入库';r.legacyNo='CRU-RK-'+r.id;log(r,'审核通过，生成航次 '+r.voyageNo+' 及舱位库存');
    if(r.sourceKind==='orders'){const o=source(s,r),received=s.receipts.filter(x=>x.sourceKind==='orders'&&x.sourceId===o.id&&x.status==='已入库').reduce((n,x)=>n+sum(x.lines,'accepted'),0);o.status=received>=sum(o.lines,'quantity')?'已入库':'部分入库';log(o,'入库 '+r.id+'：'+sum(r.lines,'accepted')+'间');}
    ensureReceipts(s,r.sourceKind,r.sourceId);
  }
  function approveContract(s,c){
    const prior=c.effective;
    c.status=prior?.status==='已签订'?'已签订':'待签订';
    delete c.effective;
    if(c.status!=='已签订')return;
    const fulfillmentTerms=row=>JSON.stringify([row.ship,row.signingCompany,row.scope,row.costMode,row.voyages,row.lines]);
    if(fulfillmentTerms(prior)===fulfillmentTerms(c))return;
    // 船方已有核对或审批的记录保留。尚未办理的预置确认按生效约定更新。
    s.receipts=s.receipts.filter(r=>r.sourceKind!=='contracts'||r.sourceId!==c.id||r.status!=='待入库'||
      s.approvals.some(a=>a.kind==='receipts'&&a.sourceId===r.id));
    ensureReceipts(s,'contracts',c.id);
  }
  function decide(no,decision,opinion){
    const s=read(),a=s.approvals.find(x=>x.id===no);
    if(!a||a.status!=='待审批')throw Error('该审批已处理');
    const r=find(s,a.kind,a.sourceId);
    if(r.approvalNo!==no||!['待审批','待审核'].includes(r.status))throw Error('来源单据状态已改变');
    if(decision==='通过'){
      if(a.kind==='contracts')approveContract(s,r);
      if(a.kind==='orders'){validateOrder(s,r);r.status='待执行';ensureReceipts(s,'orders',r.id);}
      if(a.kind==='receipts')book(s,r);
      a.status='已通过';
    }else{r.status='已退回';a.status='已退回';}
    a.opinion=opinion||'资料已核对（原型）';log(r,a.status+'：'+a.opinion);write(s);return r;
  }
  function approvalRecords(){
    const s=read();
    return s.approvals.map(a=>{
      const live=find(s,a.kind,a.sourceId),r=a.review||live,c=contractFor(s,r,a.kind),contract=a.kind==='contracts';
      const owner=contract?c.approver:'采购负责人';
      const impact=contract?'船票成本总价 '+money(costSummary(c).ticket):sum(r.lines,a.kind==='receipts'?'received':'quantity')+' 间';
      const result=contract?(a.revision?'补充协议审批通过':'审批通过后登记签订'):a.kind==='orders'?'审批通过后进入待确认':'审核通过后生成航次与舱位库存';
      return {no:a.id,cruisePurchase:true,matter:matters[a.kind],source:'邮轮中心',scopes:['todo','mine','overview'],status:a.status,
        applicant:c.creator,applicantRole:'邮轮采购',businessTitle:c.title,businessNo:r.id,context:c.signingCompany+' / '+c.company,impact,
        risk:'',riskLevel:'normal',node:a.status==='待审批'?(contract?'业务负责人 · '+owner:owner):'已处理',
        due:a.status==='待审批'?'待处理':'已完成',appliedAt:a.submitted.slice(0,10),
        sourceHref:'../cruise/'+(a.kind==='receipts'?pages.orders+'?receipt=':pages[a.kind]+'?id=')+encodeURIComponent(r.id),
        detail:[['采购合同',c.id],['签约主体',c.signingCompany],['采购范围',c.scope],['采购类型',c.type],['关联单据',r.id],['生效结果',result]],
        flow:live.history.map(h=>[h.at,h.text]),opinion:a.opinion||'资料已核对（原型）'};
    });
  }
  function attachmentStore(mode,run){
    return new Promise((resolve,reject)=>{
      const request=root.indexedDB.open('caissa.cruise.purchase-files',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('files',{autoIncrement:true});
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result,tx=db.transaction('files',mode);
        const operation=run(tx.objectStore('files'));
        tx.oncomplete=()=>{db.close();resolve(operation.result);};
        tx.onabort=()=>{db.close();reject(tx.error||operation.error);};
      };
    });
  }
  async function storeAttachment(file){
    const id=await attachmentStore('readwrite',store=>store.add(file));
    return {id,name:file.name,size:file.size,type:file.type};
  }
  function openAttachment(id){return attachmentStore('readonly',store=>store.get(Number(id)));}
  async function downloadAttachment(link){
    const file=await openAttachment(link.dataset.cruiseAttachment);
    if(!file)throw Error('附件无法读取');
    const url=root.URL.createObjectURL(file);
    const download=root.document.createElement('a');
    download.href=url;
    download.download=link.getAttribute('download');
    root.document.body.append(download);
    download.click();
    download.remove();
    root.setTimeout(()=>root.URL.revokeObjectURL(url),1000);
  }
  if(root.document&&!root.document.documentElement.dataset.cruiseAttachmentDownload){
    root.document.documentElement.dataset.cruiseAttachmentDownload='enabled';
    root.document.addEventListener('click',event=>{
      const link=event.target.closest?.('a[data-cruise-attachment]');
      if(!link)return;
      event.preventDefault();
      downloadAttachment(link).catch(()=>{
        const message=root.document.createElement('span');
        message.textContent='附件无法读取';
        message.setAttribute('role','status');
        link.after(message);
      });
    });
  }
  function attachmentHtml(attachment,className=''){
    const name=esc(attachment.name);
    if(Number.isInteger(attachment.id)){
      return '<a class="'+esc(className)+'" href="#" data-cruise-attachment="'+attachment.id+'" download="'+name+'">'+name+'</a>';
    }
    if(/^data:[\w.+/-]+;base64,[A-Za-z0-9+/=]+$/.test(attachment.data||'')){
      return '<a class="'+esc(className)+'" href="'+esc(attachment.data)+'" download="'+name+'">'+name+'</a>';
    }
    return name+(attachment.example?'（示例）':'');
  }
  function approvalTable(headers,rows){
    return '<div class="table-wrap"><table><thead><tr>'+headers.map(cell=>'<th>'+esc(cell)+'</th>').join('')+
      '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+esc(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  }
  function approvalHtml(item){
    const s=read(),a=s.approvals.find(x=>x.id===item.no);
    if(!a)return '';
    const r=a.review||find(s,a.kind,a.sourceId),c=contractFor(s,r,a.kind);
    if(a.kind==='contracts'){
      const cost=costSummary(c);
      const dates=c.scope===scopes[2]?
        '<p>协议期间 '+esc(c.start)+' 至 '+esc(c.end)+'</p>':
        approvalTable(['出发日期','返航日期'],c.voyages.map(v=>[v.date,v.back]));
      const details=c.costMode==='package'?'':
        approvalTable(['舱型','间数','计价类型','船票单价','港务税','燃油税','备注'],
          c.lines.map(l=>[l.category+' '+l.code,l.quantity,l.basis,money(l.price),l.tax?money(l.tax):'—',l.fuel?money(l.fuel):'—',l.note||'—']));
      return '<p>业务负责人 '+esc(c.approver)+'</p>'+dates+
        '<p>总间数 '+cost.cabins+' · 船票成本总价 '+money(cost.ticket)+
        (cost.tax?' · 港务税 '+money(cost.tax):'')+(cost.fuel?' · 燃油税 '+money(cost.fuel):'')+
        (c.costNote?' · '+esc(c.costNote):'')+'</p>'+details+
        '<p>船方名单截止日 '+esc(c.roster||'—')+' · 调舱规则 '+esc(c.upgrade||'—')+'</p>'+
        (c.penalties.length?approvalTable(['船方退改节点','退舱罚金'],c.penalties.map(p=>[p.days+' 天',p.rate+'%'])):'')+
        approvalTable(['付款节点说明','截止日期','计划金额'],c.payments.map(p=>[p.name,p.due,money(p.amount)]))+
        '<p>'+esc(c.settlement||'')+'</p>'+
        '<h4>合同附件</h4>'+(c.attachments.length?'<ul>'+c.attachments.map(file=>'<li>'+attachmentHtml(file)+'</li>').join('')+'</ul>':'<p>暂无附件</p>');
    }
    const receipt=a.kind==='receipts';
    return approvalTable(['舱型','采购间数','本次接收','计价类型','船票单价'],r.lines.map(l=>[l.category+' '+l.code,l.quantity,receipt?l.received:'—',l.basis||'按间',money(l.price)]))+
      '<p>'+esc(receipt?'船方确认：'+r.supplierRef+'；差异处理：'+(r.resolution||'数量与舱型一致'):'结算条件：'+c.settlement)+'</p>';
  }
  // New receipts are operated in the voyage inventory center; the old page retains its historical records.
  function inventory(){return [];}
  root.CaesarCruisePurchase={KEY,read,write,clone,esc,money,sum,billable,total,costSummary,contractTotal,types,scopes,states,pages,matters,freshContract,normalizeContract,activeContract,voyageContractOptions,scheduleContractOptions,linkedSchedules,voyagePurchaseLines,canEditContract,requiresOrder,orderVoyage,orderLines,contractFor,receiptUse,storeAttachment,openAttachment,attachmentHtml,edit,submit,sign,remove,changeOrder,receive,decide,approvalRecords,approvalHtml,inventory};
})(typeof window==='undefined'?globalThis:window);
