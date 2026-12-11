const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const code=fs.readFileSync('shared/cruise-purchase-model.js','utf8');let checks=0;
function fresh(){const ctx={};vm.runInNewContext(code,ctx);return ctx.CaesarCruisePurchase;}
function pass(name,fn){fn();checks++;console.log('✓ '+name);}
pass('采购成本按间，港口税与燃油单列汇总',()=>{const m=fresh();assert.equal(m.total(m.freshContract().lines),330000);assert.equal(m.contractTotal(m.read().contracts[0]),3300000);});
pass('合同提交、退回重提、签订生成待入库',()=>{const m=fresh(),d=m.freshContract();let c=m.edit('contracts',d,true);assert.ok(c.id);assert.equal(c.status,'待审批');assert.throws(()=>m.sign(c.id,'x','2026-10-24'));m.decide(c.approvalNo,'退回','完善条款');c=m.edit('contracts',m.read().contracts.find(x=>x.id===c.id),true);m.decide(c.approvalNo,'通过');m.sign(c.id,'signed','2026-10-24');assert.equal(m.read().receipts.filter(r=>r.sourceId===c.id).length,1);assert.throws(()=>m.sign(c.id,'repeat','2026-10-24'));});
pass('多航次合同按航次生成待入库，框架先拆单',()=>{const m=fresh(),d=m.freshContract();d.scope=m.scopes[1];d.voyages.push({...d.voyages[0],date:'2026-12-03',back:'2026-12-10'});let c=m.edit('contracts',d,true);m.decide(c.approvalNo,'通过');m.sign(c.id,'x','2026-10-24');assert.equal(m.read().receipts.filter(r=>r.sourceId===c.id).length,2);d.id='';d.scope=m.scopes[2];c=m.edit('contracts',d,true);m.decide(c.approvalNo,'通过');m.sign(c.id,'x','2026-10-24');assert.equal(m.read().receipts.filter(r=>r.sourceId===c.id).length,0);});
pass('草稿可保存，提交防止同航次重复拆单超额',()=>{const m=fresh(),o=m.read().orders[0];o.id='';const saved=m.edit('orders',o,false);assert.equal(saved.status,'草稿');assert.throws(()=>m.submit('orders',saved.id),/超过/);o.voyage.date='2026-12-24';o.voyage.back='2026-12-31';const submitted=m.edit('orders',o,true);m.decide(submitted.approvalNo,'通过');assert.equal(m.read().receipts.filter(r=>r.sourceId===submitted.id).length,1);});
pass('变更重新审批且保留修改前后数量',()=>{const m=fresh(),o=m.read().orders[0],lines=m.clone(o.lines);lines[0].quantity=12;const changed=m.changeOrder(o.id,lines,'减少3间');assert.equal(changed.changes[0].before[0].quantity,15);assert.equal(changed.changes[0].after[0].quantity,12);assert.equal(m.read().receipts.filter(r=>r.sourceId===o.id).length,0);m.decide(changed.approvalNo,'通过');assert.equal(m.read().receipts.find(r=>r.sourceId===o.id).lines[0].quantity,12);});
pass('错舱型、超收与零数量不增加库存',()=>{const m=fresh(),r=m.read().receipts.find(r=>r.sourceId==='PO-YL-001');for(const [received,receivedCode]of[[15,'OV'],[16,'BA'],[0,'BA']]){assert.equal(m.receive(r.id,[{received,receivedCode}],'ship','已核对').status,'异常待处理');assert.equal(m.read().pools.length,0);}});
pass('部分接收经审核生成航次与库存、余量继续待入库',()=>{const m=fresh(),r=m.read().receipts.find(r=>r.sourceId==='PO-YL-001');let submitted=m.receive(r.id,[{received:12,receivedCode:'BA'}],'ship','分批交付');assert.equal(m.read().pools.length,0);m.decide(submitted.approvalNo,'通过');let s=m.read();assert.equal(s.pools[0].quantity,12);assert.equal(s.voyages.length,1);assert.equal(s.orders.find(o=>o.id==='PO-YL-001').status,'部分入库');const pending=s.receipts.find(x=>x.sourceId==='PO-YL-001'&&x.status==='待入库');assert.equal(pending.lines[0].quantity,3);submitted=m.receive(pending.id,pending.lines,'ship','');m.decide(submitted.approvalNo,'通过');s=m.read();assert.equal(s.pools.length,1);assert.equal(s.voyages.length,1);assert.equal(s.pools[0].quantity,15);assert.equal(s.orders.find(o=>o.id==='PO-YL-001').status,'已入库');assert.equal(m.inventory().length,0);assert.equal(s.receipts.filter(r=>r.sourceId==='PO-YL-001'&&r.status==='已入库').length,2);assert.throws(()=>m.decide(submitted.approvalNo,'通过'));assert.throws(()=>m.receive(pending.id,pending.lines,'ship',''));assert.equal(m.read().pools[0].quantity,15);});
pass('退回入库不动库存，可修正后重提',()=>{const m=fresh(),r=m.read().receipts.find(r=>r.sourceId==='PO-YL-001');let a=m.receive(r.id,r.lines,'ship','');m.decide(a.approvalNo,'退回','核对');assert.equal(m.read().pools.length,0);a=m.receive(r.id,r.lines,'ship2','');m.decide(a.approvalNo,'通过');assert.equal(m.read().pools[0].quantity,15);});
pass('待审核/已入库采购禁止覆盖变更',()=>{const m=fresh(),r=m.read().receipts.find(r=>r.sourceId==='PO-YL-001');m.receive(r.id,r.lines,'ship','');assert.throws(()=>m.changeOrder('PO-YL-001',r.lines,'变更'),/审核记录/);});
pass('审批记录保存本次申请内容；已完成单据禁止编辑和删除',()=>{const m=fresh(),c=m.read().contracts.find(c=>c.status==='待审批'),no=c.approvalNo;m.decide(no,'退回');c.lines[0].quantity=20;m.edit('contracts',c,true);const html=m.approvalHtml({no});assert.match(html,/<td>15<\/td>/);assert.ok(m.canEditContract(m.read().contracts.find(c=>c.id==='HT-YL-001')));assert.throws(()=>m.remove('contracts','HT-YL-001'));});
pass('退回改为草稿后仍保留历史，不允许删除审批来源',()=>{const m=fresh(),c=m.read().contracts.find(x=>x.status==='待审批');m.decide(c.approvalNo,'退回');const d=m.edit('contracts',m.read().contracts.find(x=>x.id===c.id),false);assert.throws(()=>m.remove('contracts',d.id),/审批记录/);assert.ok(m.approvalRecords().length);});
pass('已有退回入库审核时采购变更不会删除审核来源',()=>{const m=fresh(),r=m.read().receipts.find(x=>x.sourceId==='PO-YL-001');const a=m.receive(r.id,r.lines,'ship','');m.decide(a.approvalNo,'退回');assert.throws(()=>m.changeOrder('PO-YL-001',r.lines,'更改'),/审核记录/);assert.ok(m.approvalRecords().some(x=>x.no===a.approvalNo));});
pass('固定航次舱型明细合同不重复拆采购订单',()=>{
  const m=fresh(),o={...m.read().orders[0],id:'',contractId:'HT-YL-003'};
  assert.throws(()=>m.edit('orders',o,true),/重复拆单/);
});
pass('合同首次批准后仍可修改，补充协议通过后依原流程签订',()=>{
  const m=fresh(),d=m.freshContract();
  let c=m.edit('contracts',d,true);
  c=m.decide(c.approvalNo,'通过');
  c=m.edit('contracts',{...c,settlement:'补充：核对船方金额后结款'},true);
  assert.equal(m.activeContract(c).status,'待签订');
  assert.throws(()=>m.sign(c.id,'未完成补充审批','2026-12-11'),/审批/);
  c=m.decide(c.approvalNo,'通过');
  assert.equal(c.status,'待签订');
  assert.match(c.settlement,/核对船方金额后结款/);
  assert.equal(m.read().receipts.filter(r=>r.sourceId===c.id).length,0);
});
pass('已签订合同修改后重提，退回保留旧约，审批通过保留签订和原附件',()=>{
  const m=fresh(),d=m.freshContract();
  d.attachments=[{name:'原采购合同.pdf',data:'data:application/pdf;base64,SGVsbG8='}];
  d.approver='刘芳';
  let c=m.edit('contracts',d,true);
  const id=c.id,originalApproval=c.approvalNo;
  assert.match(m.approvalHtml({no:originalApproval}),/download="原采购合同.pdf"/);
  assert.match(m.approvalRecords().find(r=>r.no===originalApproval).node,/刘芳/);
  m.decide(originalApproval,'通过');
  c=m.sign(id,'原签订编号','2026-12-11');
  const paymentId=c.payments[0].id;
  const originalReceipts=m.read().receipts.filter(r=>r.sourceId===id).map(r=>r.id);
  c.title='补充合同';
  c.attachments=[{name:'补充协议.pdf',data:'data:application/pdf;base64,SGVsbG8='}];
  c=m.edit('contracts',c,false);
  assert.equal(m.activeContract(c).title,d.title);
  assert.equal(m.activeContract(c).status,'已签订');
  c=m.edit('contracts',c,true);
  m.decide(c.approvalNo,'退回');
  c=m.read().contracts.find(r=>r.id===id);
  assert.equal(m.activeContract(c).title,d.title);
  c=m.edit('contracts',c,true);
  c=m.decide(c.approvalNo,'通过');
  assert.equal(c.status,'已签订');
  assert.equal(c.title,'补充合同');
  assert.equal(c.signedRef,'原签订编号');
  assert.equal(c.payments[0].id,paymentId);
  assert.deepEqual(m.read().receipts.filter(r=>r.sourceId===id).map(r=>r.id),originalReceipts);
  assert.match(m.approvalHtml({no:originalApproval}),/原采购合同.pdf/);
  assert.match(m.approvalHtml({no:c.approvalNo}),/补充协议.pdf/);
  assert.throws(()=>m.remove('contracts',id));
});
pass('采购类型仅为标签，总价采购按实际舱型确认且锁定基础成本',()=>{
  const m=fresh();
  for(const type of m.types){
    const d={...m.freshContract(),type,ship:'ideal',signingCompany:'福建凯撒',costMode:'package',
      totalCabins:8,ticketTotal:88000,taxTotal:600,fuelTotal:0,costNote:'含船方押金',lines:[]};
    let c=m.edit('contracts',d,true);
    m.decide(c.approvalNo,'通过');
    c=m.sign(c.id,'合同签订','2026-12-11');
    assert.equal(m.contractTotal(c),88600);
    assert.equal(m.requiresOrder(c),true);
    assert.equal(m.read().receipts.filter(r=>r.sourceId===c.id).length,0);
    const o=m.edit('orders',{contractId:c.id,voyage:m.orderVoyage(c),lines:[{...m.orderLines(c)[0],quantity:3,price:500}]},true);
    assert.equal(o.lines[0].price,0);
    m.decide(o.approvalNo,'通过');
    const r=m.read().receipts.find(r=>r.sourceId===o.id);
    assert.equal(r.lines[0].quantity,3);
    assert.equal(m.receiptUse(m.read(),r).signingCompany,'福建凯撒');
    assert.equal(m.receiptUse(m.read(),r).dedicated,false);
    assert.throws(()=>m.edit('orders',{contractId:c.id,voyage:m.orderVoyage(c),lines:m.orderLines(c)},true),/超过合同总间数/);
  }
});
pass('按人计价取计价人数，采购订单沿用合同基础单价',()=>{
  const m=fresh(),d=m.freshContract();
  d.type='包船';
  d.lines[0]={...d.lines[0],basis:'按人',people:20,price:1000,tax:10,fuel:0,note:'小费另付'};
  assert.equal(m.costSummary(d).cabins,15);
  assert.equal(m.costSummary(d).ticket,20000);
  assert.equal(m.contractTotal(d),20200);
  assert.equal(m.requiresOrder(d),false);
  const o={...m.read().orders[0],id:''};
  o.voyage.date='2027-01-07';o.voyage.back='2027-01-14';o.lines[0].price=500;
  assert.equal(m.edit('orders',o,true).lines[0].price,20000);
});
pass('旧保底合入切舱并保留历史约定，币种移出合同',()=>{
  const m=fresh(),c=m.normalizeContract({...m.freshContract(),type:'保底切舱',currency:'USD',guarantee:80,guaranteeRule:'按实际结算'});
  assert.equal(c.type,'切舱');
  assert.equal(c.legacyGuarantee.guarantee,80);
  assert.equal(c.currency,undefined);
  assert.equal(m.read().contracts.some(row=>row.type==='散位代理'),false);
});
console.log(JSON.stringify({passed:checks}));
