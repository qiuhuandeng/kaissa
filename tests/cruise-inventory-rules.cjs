const assert=require('node:assert/strict');
require('../shared/cruise-purchase-model.js');require('../shared/cruise-inventory-model.js');
const M=globalThis.CaesarCruiseInventory,P=globalThis.CaesarCruisePurchase;let tests=0;
const reset=()=>M.write(M.seed());const run=(name,fn)=>{reset();fn();console.log('✓ '+name);tests++;};const first=()=>M.read().stocks[0];
const reserve=(extra={})=>M.reserve({stock:first().id,kind:'临时锁位',minutes:15,quantity:1,customer:'张建国',channel:'B2C',product:'BJ',origin:'北京',reason:'核验',...extra});
run('库存当前状态互斥，释放和取消仅作历史',()=>{const s=M.read(),n=M.count(s,s.stocks[0]);assert.deepEqual([n.total,n.hold,n.booked,n.sold,n.assigned,n.available],[20,3,0,2,0,15]);assert.equal(n.released,1);assert.equal(n.cancelled,1);});
run('新建和复制航次不生成舱位，重复船日不能建立',()=>{let s=M.read(),n=s.stocks.length;const v=M.saveVoyage({ship:'ideal',date:'2026-12-17',days:8,route:'west',contractId:'HT-YL-001',products:['BJ'],reason:'新增'});assert.equal(v.back,'2026-12-24');assert.equal(M.read().stocks.length,n);assert.throws(()=>M.changeStatus(v.id,'在售','核验'),/无可售/);assert.throws(()=>M.saveVoyage({...v,id:''}),/已有航次/);});
run('有订单的航次不直接取消，完结状态不再推进',()=>{const s=M.read();assert.throws(()=>M.changeStatus(s.voyages[0].id,'取消','核验'),/订单占用/);assert.throws(()=>M.changeStatus(s.voyages[5].id,'在售','核验'),/状态已改变/);});
run('库存预警区分紧张、售罄和超售，不截掉超售证据',()=>{const s=M.read();assert.ok(s.stocks.some(st=>M.warning(s,st)==='余量紧张'));assert.ok(s.stocks.some(st=>M.warning(s,st)==='售罄'));const st=s.stocks.find(st=>M.count(s,st).over);assert.equal(M.count(s,st).over,1);assert.equal(M.count(s,st).available,0);});
run('锁位以共享舱型余量为准，释放不能重复',()=>{const p=reserve();assert.equal(M.count(M.read(),first()).available,14);M.release(p.id,'取消');assert.equal(M.count(M.read(),first()).available,15);assert.throws(()=>M.release(p.id,'重复'),/只可释放/);assert.throws(()=>reserve({quantity:30}),/超过可售/);assert.equal(reserve({quantity:7,product:'GZ',origin:'广州'}).quantity,7);assert.equal(M.count(M.read(),first()).available,8);});
run('到期只释放临时锁位，保留手动锁位及已付款',()=>{const p=reserve(),s=M.read(),sold=M.count(s,first()).sold;assert.equal(M.expire(s,Date.now()+60*60000),true);assert.equal(s.positions.find(x=>x.id===p.id).status,'已释放');assert.equal(s.positions.find(x=>x.status==='手动锁定').status,'手动锁定');assert.equal(M.count(s,first()).sold,sold);const logs=s.logs.length;M.expire(s,Date.now()+90*60000);assert.equal(s.logs.length,logs);});
run('订单占用不能从锁位页释放',()=>{const s=M.read();assert.throws(()=>M.release(s.positions.find(p=>p.status==='订单占用').id,'核验'),/只可释放/);});
run('共享池不复制物理舱位，禁止重复启用池及超配额',()=>{let s=M.read(),pool=M.clone(s.pools[0]),total=s.stocks.reduce((n,st)=>n+st.total,0);pool.rule='按配额';pool.members.forEach(m=>m.quota=10);M.savePool(pool);assert.equal(M.read().stocks.reduce((n,st)=>n+st.total,0),total);assert.throws(()=>M.savePool({...pool,id:''}),/已有启用/);pool.members[0].quota=20;assert.throws(()=>M.savePool(pool),/合计超过/);});
run('历史共享配额和优先级只保留记录，所有产品查看相同舱型余量',()=>{
  const initial=M.read(),pool=M.clone(initial.pools[0]),stock=first();
  pool.rule='按配额';
  pool.members=[{key:'北京',quota:2,priority:1},{key:'上海',quota:18,priority:2}];
  M.savePool(pool);
  const firstBooking=reserve({quantity:2,product:'BJ'});
  assert.equal(firstBooking.quantity,2);
  pool.rule='按优先级';
  pool.members=[{key:'北京',quota:18,priority:1},{key:'上海',quota:2,priority:2}];
  M.savePool(pool);
  const s=M.read(),available=M.availability(s,stock,{product:'GZ',channel:'B2B',origin:'广州'});
  assert.equal(available.available,13);
  assert.equal(available.capacity,20);
  assert.equal(reserve({quantity:5,product:'SH',origin:'上海'}).quantity,5);
});
run('调拨待审不生效，通过后守恒且不能重复审核',()=>{const st=first(),q=st.quotas.channel.B2C;const t=M.submitTransfer({type:'渠道间调拨',reason:'核验',lines:[{stock:st.id,from:'B2C',to:'B2B',quantity:2}]});assert.equal(first().quotas.channel.B2C,q);M.decide(t.approvalNo,'通过','核验');assert.equal(first().quotas.channel.B2C,q-2);assert.equal(Object.values(first().quotas.channel).reduce((a,b)=>a+b),20);assert.throws(()=>M.decide(t.approvalNo,'通过','重复'),/已处理/);});
run('产品与出发地调拨各自守恒',()=>{for(const[type,from,to,dim]of[['产品间调拨','BJ','SH','product'],['出发地间调拨','北京','上海','origin']]){const st=first(),n=st.quotas[dim][from];const r=M.submitTransfer({type,reason:'核验',lines:[{stock:st.id,from,to,quantity:1}]});M.decide(r.approvalNo,'通过','核验');assert.equal(first().quotas[dim][from],n-1);}});
run('批量调拨累计超量原子拒绝，审批前供给变化再次检查',()=>{const st=first(),q=st.quotas.channel.B2C,make=n=>({stock:st.id,from:'B2C',to:'B2B',quantity:n});assert.throws(()=>M.submitTransfer({type:'渠道间调拨',lines:[make(4),make(4)]}),/额度不足/);assert.equal(first().quotas.channel.B2C,q);const r=M.submitTransfer({type:'渠道间调拨',lines:[make(5)]});reserve({quantity:2});assert.throws(()=>M.decide(r.approvalNo,'通过','核验'),/额度不足/);assert.equal(first().quotas.channel.B2C,q);});
run('替代舱型保留需求及采购量，仅移动订单占用',()=>{const s=M.read(),p=s.positions.find(x=>x.status==='已售'),target=s.stocks.find(st=>st.voyage===first().voyage&&st.code==='BC');const t=M.submitTransfer({type:'舱型替代',guestConfirmed:true,supplierConfirmed:true,difference:'差价另行核对',lines:[{stock:p.stock,position:p.id,targetStock:target.id,quantity:1}]});M.decide(t.approvalNo,'通过','核验');const after=M.read();assert.equal(after.stocks[0].total,20);assert.equal(after.stocks[1].total,6);assert.equal(after.positions.filter(x=>x.order===p.order).reduce((n,x)=>n+x.quantity,0),2);assert.equal(after.positions.find(x=>x.order===p.order&&x.stock===target.id).demand,'BA');});
run('未确认客人及船方不能办理替代',()=>{const s=M.read(),p=s.positions.find(x=>x.status==='已售');assert.throws(()=>M.submitTransfer({type:'舱型替代',guestConfirmed:false,supplierConfirmed:true,lines:[{stock:p.stock,position:p.id,targetStock:s.stocks[1].id,quantity:1}]}),/客人及船方/);});
const config={ship:'ideal',code:'BA',start:'2026-11-01',end:'2026-11-30',channel:'B2C零售价',asOf:'2026-10-24',days:30,field:'first',mode:'折扣',value:90,rule:'早鸟价'};
run('早鸟与尾单依提前天数筛选，季节节假日按范围生效',()=>{const s=M.read(),early=M.pricePreview(s,config);assert.equal(early.length,1);assert.ok(early[0].stock.includes('20261126'));const late=M.pricePreview(s,{...config,rule:'尾单价',days:20});assert.equal(late.length,1);assert.ok(late[0].stock.includes('20261112'));assert.equal(M.pricePreview(s,{...config,rule:'季节价'}).length,2);assert.equal(M.pricePreview(s,{...config,rule:'节假日加价',mode:'加价',value:1000})[0].after.first,29800);});
run('批量调价只处理选中航次，空选不扩大范围',()=>{const s=M.read(),id=s.voyages[0].id,d={...config,rule:'季节价',voyages:[id]};const rows=M.pricePreview(s,d);assert.equal(rows.length,1);assert.ok(rows.every(r=>s.stocks.find(st=>st.id===r.stock).voyage===id));assert.equal(M.pricePreview(s,{...d,voyages:[]}).length,0);const req=M.submitPrice(d);assert.ok(M.approvalRecords().find(a=>a.businessNo===req.id).sourceHref.startsWith('../cruise/inventory.html?id='));});
run('批量调价审核前保持原价、通过仅改指定渠道和项目',()=>{const old=first().prices['B2C零售价'];const r=M.submitPrice({...config,rule:'季节价'});assert.equal(first().prices['B2C零售价'].first,old.first);M.decide(r.approvalNo,'通过','核验');assert.equal(first().prices['B2C零售价'].first,25920);assert.equal(first().prices['B2B同业价'].first,27800);assert.equal(first().prices['B2C零售价'].port,old.port);});
run('审批时原价已改变不覆盖，退回保留原价',()=>{const r=M.submitPrice({...config,rule:'季节价'}),s=M.read();s.stocks[0].prices['B2C零售价'].first=30000;M.write(s);assert.throws(()=>M.decide(r.approvalNo,'通过','核验'),/原价已改变/);M.decide(r.approvalNo,'退回补充','核对');assert.equal(first().prices['B2C零售价'].first,30000);});
run('儿童年龄与两人舱容量约束保持',()=>{const s=M.read(),st=s.stocks[1],p=st.prices['B2C零售价'];assert.equal(p.third,0);assert.throws(()=>M.submitPriceDetail(st.id,'B2C零售价',{...p,third:100},'核验'),/仅支持2人/);assert.throws(()=>M.submitPriceDetail(first().id,'B2C零售价',{...first().prices['B2C零售价'],childMin:12,childMax:6},'核验'),/年龄区间/);});
run('促销试算只应用选中优惠，另收税费不参与折扣',()=>{const p=first().prices['B2C零售价'],q=M.quote(p,{type:'第2人折扣',value:80});assert.equal(q.discount,5760);assert.equal(q.tax,4800);assert.equal(q.total,56640);assert.equal(M.quote({...p,feeMode:'已含'},{type:'第2人折扣',value:80}).tax,0);});
run('入库来源只读承接且重复读取不加量',()=>{const s=M.read(),purchase=P.read(),c=purchase.contracts[0];purchase.receipts.push({id:'RULE-RK',status:'已入库',contractId:c.id,voyage:{date:'2027-02-11',back:'2027-02-18',port:'barcelona'},supplierRef:'规则核验',lines:[{code:'BA',accepted:7}]});assert.equal(M.importReceipts(s,purchase),true);assert.equal(M.importReceipts(s,purchase),false);assert.equal(s.stocks.find(st=>st.id.includes('20270211')).total,7);});
run('同航次入库按签约主体归集，专属舱位沿用原入库用途',()=>{
  const s=M.read(),purchase=P.read();
  const original=purchase.receipts.find(receipt=>receipt.id==='RK-YL-003');
  const added={...original,id:'RULE-RK-FJ',signingCompany:'福建凯撒',supplyUse:'指定订单订舱',salesOrder:'ORDER-FJ',lines:[{code:'BA',accepted:2}]};
  purchase.receipts.push(added);
  assert.equal(M.importReceipts(s,purchase),true);
  assert.equal(M.importReceipts(s,purchase),false);
  assert.equal(s.stocks[0].total,22);
  assert.deepEqual(M.stockOwnership(s.stocks[0],purchase).map(owner=>[owner.name,owner.total]),[
    [original.signingCompany,20],['福建凯撒',2]
  ]);
  assert.equal(s.positions.find(position=>position.receipt===added.id).order,'ORDER-FJ');
  assert.equal(M.count(s,s.stocks[0]).available,15);
});
run('南极90间10种舱型供四个产品共用，内舱按20间扣减',()=>{
  const s=M.read(),voyage=s.voyages.find(v=>v.id==='HC-ANTARCTIC-20270120'),stocks=s.stocks.filter(st=>st.voyage===voyage.id);
  assert.equal(stocks.length,10);
  assert.equal(stocks.reduce((total,st)=>total+st.total,0),90);
  assert.deepEqual(voyage.products,['AQ-BJ','AQ-SH','AQ-GZ','AQ-EXT']);
  const cabin=stocks.find(st=>st.code==='IA');
  assert.equal(M.availability(s,cabin,{product:'AQ-EXT'}).available,20);
  reserve({stock:cabin.id,quantity:10,product:'AQ-BJ'});
  reserve({stock:cabin.id,quantity:8,product:'AQ-SH',origin:'上海'});
  assert.equal(M.availability(M.read(),cabin,{product:'AQ-GZ'}).available,2);
  assert.throws(()=>reserve({stock:cabin.id,quantity:3,product:'AQ-GZ',origin:'广州'}),/超过可售/);
});
run('先建立可售航次再关联合同及确认舱位，同一间数不重复加量',()=>{
  const initial=M.saveVoyage({ship:'ideal',date:'2027-02-25',back:'2027-03-04',route:'west',
    products:['BJ','SH'],lines:[{code:'BA',quantity:8}],reason:'船方计划舱位'});
  assert.equal(initial.contractId,'');
  assert.equal(initial.back,'2027-03-04');
  M.changeStatus(initial.id,'在售','开始销售');
  reserve({stock:initial.id+'|BA',quantity:2});
  const linked=M.saveVoyage({id:initial.id,ship:initial.ship,date:initial.date,back:initial.back,route:initial.route,
    contractId:'HT-YL-001',reason:'补录采购来源'});
  assert.equal(linked.id,initial.id);
  assert.equal(linked.status,'在售');
  assert.deepEqual(linked.products,['BJ','SH']);
  const s=M.read(),purchase=P.read();
  purchase.receipts.push({id:'RK-PLAN-TEST',contractId:'HT-YL-001',ship:'ideal',status:'已入库',voyage:{date:initial.date,back:initial.back},
    lines:[{code:'BA',accepted:8}]});
  assert.equal(M.importReceipts(s,purchase),true);
  assert.equal(M.importReceipts(s,purchase),false);
  const stock=s.stocks.find(st=>st.id===initial.id+'|BA');
  assert.equal(stock.total,8);
  assert.equal(stock.confirmedQuantity,8);
  assert.equal(M.count(s,stock).available,6);
});
run('超售需求与实际占用分开，保留人工处理历史',()=>{
  const s=M.read(),stock=s.stocks.find(st=>st.id==='HC-ANTARCTIC-20270120|IA');
  s.positions.push({id:'ORDER-ROOMS',stock:stock.id,status:'订单占用',quantity:20,order:'ORDER-A',history:[]});
  s.positions.push({id:'ORDER-UNASSIGNED',stock:stock.id,status:'待协调',quantity:3,order:'ORDER-B',history:[]});
  M.write(s);
  const counts=M.count(M.read(),stock);
  assert.deepEqual([counts.used,counts.available,counts.over,counts.pending],[20,0,3,3]);
  const record=M.recordDisposition(stock.id,{way:'调其他航线',order:'ORDER-B',note:'待客人确认下一航线'});
  assert.equal(M.read().dispositions[0].id,record.id);
  assert.equal(M.read().positions.find(p=>p.id==='ORDER-UNASSIGNED').status,'待协调');
  const current=M.read(),expanded=current.stocks.find(st=>st.id===stock.id);
  expanded.total=23;
  assert.deepEqual([M.count(current,expanded).over,M.count(current,expanded).pending],[0,3]);
});
console.log('PASS '+tests+' groups');
