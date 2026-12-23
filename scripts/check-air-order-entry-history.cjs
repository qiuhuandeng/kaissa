// 依据旧系统票务录单操作，复查本期机票订单与财务原入口。仅使用隔离会话和示例资料。
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { chromium } = require(process.env.CAESAR_PLAYWRIGHT_PATH || 'playwright');
const base = new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai'});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.setDefaultTimeout(3500);
 const go=async f=>{await p.goto(new URL(f,base).href);await p.waitForTimeout(160);assert.deepEqual(errors,[]);};
 const click=async s=>{await p.locator(s).first().click();await p.waitForTimeout(85);assert.deepEqual(errors,[]);};
 const act=k=>(a,id)=>click('[data-'+k+'="'+a+'"]'+(id?'[data-id="'+id+'"]':'')+':visible');
 const ao=act('ao'),af=act('af'),ad=act('ad');
 const read=(s='body')=>p.locator(s).first().innerText();
 const field=k=>'#ao-layer [data-field="'+k+'"]';
 const fill=(k,v)=>p.fill(field(k),String(v));
 const first=()=>p.evaluate(()=>AirDemand.orders()[0]);
 const orderList='tour/air-orders.html';
 const shot=async name=>{await p.waitForTimeout(330);if(process.env.CAESAR_SHOTS)await p.screenshot({path:path.join(process.env.CAESAR_SHOTS,name+'.png')});};
 try{
  await go(orderList);
  await ao('more-filters');
  for(const k of ['国内','国际']){
   await p.selectOption('#ao-region',k);await ao('search');
   assert.match(await read('#ao-order-rows'),/HF-D1222/);
  }
  await ao('reset-filter');await click('.ao-new-menu [data-row-more]');await ao('quick-new','team');
  await ao('team-mode','外部委托');
  if(await p.locator('#ao-confirm.show').count())await ao('confirm-ok');
  await fill('productName','华东参展专团');await fill('contactPhone','13800000008');
  await fill('contactEmail','team@example.org');await fill('externalGroup','TR-08688');
  await p.selectOption(field('clientCategory'),'展团');
  await fill('counts.adult',2);await fill('counts.child',1);
  await shot('base');await ao('work-save');
  const o=await first(),url='tour/air-order-detail.html?id='+o.id;
  assert.equal(o.requestedCount,3);assert.equal(o.group,'');assert.match(o.airGroup,/^HF-T-/);
  for(const q of [o.airGroup.slice(-7),'参展专团','13800000008','TR-08688']){
   await p.fill('#ao-q',q);await ao('search');
   assert.equal(await p.locator('#ao-order-rows tr').count(),1);
   assert.ok((await read('#ao-order-rows')).includes(o.id));
  }
  await ao('more-filters');await p.selectOption('#ao-category','展团');await p.selectOption('#ao-region','国内');
  await p.fill('#ao-from',o.departOn);await p.fill('#ao-to',o.departOn);
  await ao('search');assert.ok((await read('#ao-order-rows')).includes(o.id));await shot('list');
  await ao('detail',o.id);await ao('advance-new');
  assert.ok((await read('#af-body')).includes(o.airGroup));
  await p.fill('#af-body [name=amount]','760');await af('register');
  const receipt=await p.evaluate(()=>AirFunds.load().receipts[0]);
  assert.equal(receipt.sourceOrderId,o.id);assert.equal(receipt.purpose,'客户预收');
  assert.equal(await p.evaluate(()=>AirFunds.received(AirFunds.load(),AirDemand.orders()[0])),0);
  await af('close');await af('new-advance');await p.fill('[name=findOrder]',o.airGroup);
  assert.equal(await p.locator('#af-body tbody tr:visible').count(),1);
  await af('order-advance',o.id);assert.ok((await read('#af-body')).includes(o.airGroup));
  await af('close');await p.fill('#af-search',o.airGroup);await af('search');
  await af('advance');await af('advance-return');
  await p.selectOption('[name=advanceReturnSource]',receipt.id);
  await p.fill('[name=advanceRefundAmount]','60');await af('advance-refund-save');
  assert.equal(await p.evaluate(id=>{const db=AirFunds.load();return AirFunds.receiptAvailable(db,db.receipts.find(r=>r.id===id));},receipt.id),700);
  console.log('通过　团号、外团产品及日期、混合客票筛选、预收登记与部分退款');
  await go(url);
  for(const a of ['work-flight','work-save','work-roster','work-save','work-price'])await ao(a);
  await ao('fare-mode','1');
  assert.equal(await p.inputValue(field('fareLines.0.count')),'2');
  assert.equal(await p.inputValue(field('fareLines.1.count')),'1');
  await ao('fare-mode','0');await ao('confirm-ok');
  assert.equal(await p.inputValue(field('cost')),'4140');
  assert.equal(await p.inputValue(field('sale')),'4500');
  await ao('fare-mode','1');await ao('fare-add');assert.equal(await p.locator('.ao-fare-row').count(),3);
  await ao('fare-remove','1');assert.match(await read('#ao-margin'),/240/);await fill('fareLines.0.count',2);
  for(const [k,v] of Object.entries({fare:700,tax:100,cost:810,sale:1000,agency:35,service:50}))await fill('fareLines.1.'+k,v);
  assert.equal(await p.inputValue(field('cost')),'3570');
  assert.equal(await p.inputValue(field('sale')),'4000');
  assert.match(await read('#ao-margin'),/480/);await shot('price');
  await fill('fareLines.1.count',2);await ao('confirm-order');
  assert.match(await read('#ao-layer-error'),/人数/);await fill('fareLines.1.count',1);
  await ao('work-save');await ao('work-price');await ao('confirm-order');
  assert.equal((await first()).state,'待出票');
  const check=await p.evaluate(()=>{
   const o=AirDemand.orders()[0];
   const pair=t=>[t.sale,t.cost,t.passengerType];
   const single=AirDemand.tickets(o).map(pair);
   const child=o.tickets[2];
   o.tickets.push({...child,legId:'返回'});
   const split=AirDemand.tickets(o).slice(-2).map(pair);
   child.ticket=o.tickets.at(-1).ticket='9990000000010';
   return {single,split,joined:AirDemand.tickets(o).at(-1).sale};
  });
  assert.deepEqual(check,{single:[[1500,1380,'成人'],[1500,1380,'成人'],[1050,810,'儿童']],split:[[525,405,'儿童'],[525,405,'儿童']],joined:1050});
  await ao('tab','收付款');
  await click('a[href*="advance="]');await af('advance-allocate');
  for(const b of await p.locator('[data-advance-source]').all())await b.setChecked((await b.getAttribute('data-advance-source'))===receipt.id);
  await p.fill('[data-advance-order="'+o.id+'"]','700');await af('advance-use');
  assert.equal(await p.evaluate(()=>AirFunds.received(AirFunds.load(),AirDemand.orders()[0])),700);
  assert.equal(await p.evaluate(id=>AirFunds.load().receipts.filter(r=>r.sourceOrderId===id).length,o.id),1);
  await go(url);await ao('purchase');await ad('save');
  await go('finance/air-funds.html?tab=付款办理');await af('order-pay');
  await p.fill('[name=paySearch]',o.airGroup);assert.equal(await p.locator('#ad-modal tbody tr:visible').count(),1);
  await p.fill('[name=paySearch]','NOT-ON-FILE');assert.ok(await p.isVisible('[data-pay-empty]'));
  console.log('通过　分行报价、名单对应、多段单票和多票、按团号查付款');
  await go(url);await ao('settle');
  await p.waitForTimeout(300);
  for(const width of [768,1024,1440]){
   await p.setViewportSize({width,height:960});await p.waitForTimeout(200);
   const fits=await p.evaluate(()=>{
    const d=document.querySelector('#ao-layer .drawer-modal');
    return d.getBoundingClientRect().right<=innerWidth+1&&d.getBoundingClientRect().left>=-1&&
      d.querySelector('.modal-body').scrollWidth<=d.clientWidth+2;
   });
   assert.ok(fits,'结算抽屉超出可视区 '+width);
  }
  const prior=await p.evaluate(()=>AirBusiness.load().settlements.length);
  await p.fill('.ad-form [name=owner]','测试经办');await p.fill('.ad-form [name=department]','票务一部');
  await p.fill('.ad-form [name=memo]','第一批两人');await p.uncheck('.ad-form [name=take2]');
  await p.setInputFiles('.ad-form [name=attachment]',{name:'成本单.txt',mimeType:'text/plain',buffer:Buffer.from('演示')});
  await ad('draft');assert.equal(await p.evaluate(()=>AirBusiness.load().settlements.length),prior);
  await go(orderList);await p.selectOption('#ao-gap','结算暂存');await ao('search');
  assert.equal(await p.locator('#ao-order-rows tr').count(),1);
  await ao('detail',o.id);assert.match(await read(),/暂存待提交/);await ao('settle');
  assert.equal(await p.isChecked('.ad-form [name=take2]'),false);
  assert.equal(await p.inputValue('.ad-form [name=owner]'),'测试经办');
  assert.match(await read('[data-total]'),/3,000.00/);await shot('review');await ad('submit');
  const batch=await p.evaluate(()=>AirBusiness.load().settlements[0]);
  assert.equal(batch.submittedByOrder.memo,'第一批两人');assert.equal(batch.lines[0].cost,2760);assert.equal(batch.lines[0].received,700);
  assert.equal(await p.evaluate(()=>AirDemand.pending(AirDemand.orders()[0])[0].sale),1050);
  await go('approval/approvals.html?business=air');await click('[data-ab=review][data-id^="settlement|"]');
  for(const k of ['成本单.txt','票务一部','测试经办',o.airGroup,'team@example.org'])assert.ok((await read()).includes(k),k);
  await click('[data-ab=decision].btn-primary');
  await go('finance/air-settlement.html?id='+batch.id);assert.match(await read(),/第一批两人/);
  await go(orderList);await p.selectOption('#ao-gap','结算暂存');await ao('search');
  assert.equal(await p.locator('#ao-order-rows tr').count(),0);
  await ao('reset-filter');
  await click('.ao-new-menu [data-row-more]');await ao('quick-new','team');await ao('work-save');
  const inside=await first();assert.equal(inside.airGroup,'HF-'+inside.group);
  assert.ok(inside.productName&&inside.group&&inside.group!==inside.airGroup);
  await click('.ao-new-menu [data-row-more]');await ao('quick-new','team');await ao('team-mode','按销售订单');
  if(await p.locator('#ao-confirm.show').count())await ao('confirm-ok');
  await p.selectOption(field('copyOrder'),o.id);await ao('work-save');
  const duplicate=await first();
  assert.equal(duplicate.copyFrom,o.id);assert.notEqual(duplicate.airGroup,o.airGroup);
  assert.ok(!duplicate.paid&&!duplicate.fareLines&&!duplicate.externalGroup);
  assert.deepEqual(errors,[]);
  console.log('通过　预收转实收、内部团号保留、历史复制生成新团号');
  console.log('通过　结算暂存恢复、剩余单票金额、财务复核与结算详情');
 }catch(e){
  await shot('error');
  console.error(p.url(),errors,(await read()).slice(-460));throw e;
 }
}
(async()=>{const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
