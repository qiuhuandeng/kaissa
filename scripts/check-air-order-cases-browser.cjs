// 原型演示。使用独立会话，检查原订单、退改、采购、结算的实际操作。
const assert=require('node:assert/strict');
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function check(browser){
 const page=await browser.newPage({viewport:{width:1366,height:890},timezoneId:'Asia/Shanghai'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.stack));
 page.setDefaultTimeout(4100);
 const id='HF-D1223',detail='tour/air-order-detail.html?id='+id;
 const go=async (target=detail)=>{await page.goto(new URL(target,base).href);await page.waitForTimeout(160);assert.deepEqual(errors,[]);};
 const click=async s=>{await page.locator(s).first().click();await page.waitForTimeout(90);};
 const action=k=>v=>click('[data-'+k+'="'+v+'"]:visible');
 const ao=action('ao'),ad=action('ad'),ab=action('ab'),ais=action('ais');
 const input=name=>'[name="'+name+'"]',fill=(name,value)=>page.fill(input(name),value),pick=(name,value)=>page.selectOption(input(name),value);
 const more=async name=>{await click('.ad-ops [data-row-more]');await ao(name);};
 const order=()=>page.evaluate(id=>AirDemand.orders().find(o=>o.id===id),id);
 const text=sel=>page.locator(sel).first().innerText();
 const fresh=async()=>{await page.evaluate(()=>sessionStorage.clear());await go();};
 const fit=async selector=>{
  for(const width of [1024,768,1366]){
   await page.setViewportSize({width,height:890});await page.waitForTimeout(85);
   const v=await page.locator(selector).first().evaluate(el=>[el.clientWidth,el.scrollWidth,document.documentElement.scrollWidth,innerWidth]);
   assert.ok(v[1]-v[0]<3&&v[2]-v[3]<3,selector+' 超宽 '+v);
  }
 };
 await go();
 await more('cancel-order');await fit('#ao-layer .modal-body');
 await fill('retained0','180');await ao('save-cancel');
 assert.equal((await order()).cancellation.state,'待定损');
 await ao('cancel-order');assert.equal(await page.inputValue(input('retained0')),'180');
 await page.fill('[data-field=cancelSale]','230');await ao('save-cancel');
 assert.equal((await order()).cancellation.refunds[0].due,720);
 await ao('settle');assert.match(await text('#ao-layer'),/取消罚金/);await ad('submit');
 assert.deepEqual(await page.evaluate(()=>{const s=AirBusiness.load().settlements[0];return [s.state,s.lines[0].sale,s.lines[0].cost];}),['审核中',230,180]);
 await ao('end-record');await click('#ao-layer [href*="lossOrder"]');await ad('save');
 assert.ok((await order()).cancellation.refunds[0].received);
 console.log('通过　两笔定金、暂缓定损、罚金送审、供应商退回');
 await fresh();await more('reduce-order');
 await page.selectOption('[data-field=reduceState]','已确认');await fill('retained0','60');await ao('save-reduce');
 assert.equal((await order()).people.length,2);assert.equal((await order()).reductions[0].loss,60);
 await ao('issue');assert.equal(await page.locator('[data-issue-select]').count(),2);
 console.log('通过　减人定损后其余旅客可出票');
 await fresh();await ao('purchase');await click('[data-part=add]');await fit('#ao-layer .modal-body');
 await fill('flight','MU501');await click('.ac-panel:has(.ac-people) summary');await page.locator('[name=included]').last().check();
 await click('[data-part="0"]');await click('[data-part="1"]');assert.equal(await page.inputValue(input('flight')),'MU501');
 await ad('save');const split=(await order()).purchase.parts;
 assert.equal(split.length,2);assert.equal(split[1].keys.length,1);assert.equal(split[0].cost+split[1].cost,3600);
 await go('finance/air-funds.html?tab=付款办理&payOrder='+id);await click('[data-part="1"]');await ad('save');
 const updated=await order();assert.equal(updated.paid,900+split[1].cost);assert.equal(updated.purchase.parts[0].plan[3].paid,0);
 await go();await ao('settle');assert.match(await text('#ao-layer'),/采购明细/);
 await click('.ac-panel:has([name=rebate]) summary');await fill('rebate','30');await ad('draft');await ao('settle');
 assert.equal(await page.inputValue(input('rebate')),'30');
 console.log('通过　拆分采购、切换保留、分笔付款及前返暂存');
 await fresh();await more('add-item');assert.equal(await page.inputValue(input('feeItem')),'团组延时费');
 await ab('submit-change');
 const fee=await page.evaluate(id=>{
  const b=AirBusiness,db=b.load(),c=db.changes.find(v=>v.orderId===id);
  while(c.state==='审批中')b.review(db,'change',c.id,'通过','同意','superadmin');
  if(!c.effective)b.recordBusiness(db,c,[{key:'order',state:'成功',ref:'DEMO',date:AirDemand.day()}],'superadmin');
  b.save(db);return [c.feeItem,c.effective,+c.saleDelta,+c.costDelta];
 },id);
 assert.deepEqual(fee,['团组延时费',true,200,0]);
 await go();await ao('settle');assert.match(await text('#ao-layer'),/其他收支/);await ad('submit');
 assert.equal(await page.evaluate(()=>AirBusiness.load().settlements[0].lines[0].sale),4250);
 assert.equal((await order()).tickets.length,3);
 console.log('通过　单独增加收入、按原单送审、未生成新客票');
 await fresh();await ao('issue');await click('.ac-booking summary');await fit('#ao-layer .modal-body');
 await page.locator('[data-bsp-ticket]').last().uncheck();await ais('pick-group');await ais('save');await click('#ao-layer-footer [data-ao=close]');
 assert.equal((await order()).tickets.filter(t=>t.ticket).length,2);
 await ao('settle');await ad('submit');await ao('settle');await click('[data-ad^=correct]');await fill('number','999-1111111177');await ad('save');
 assert.equal((await order()).tickets[0].ticket,'9991111111177');
 assert.deepEqual(await page.evaluate(()=>{const s=AirBusiness.load().settlements[0];return [s.state,s.lines[0].ticketRows[0].ticket,s.corrections.length];}),['审核中','9991111111177',1]);
 await click('[role=tab]:has-text("名单出票")');assert.match(await text('#air-orders-app'),/已重新送审/);
 console.log('通过　同一订座部分出票、在审票号更正及重提');
 await ao('start-change');await click('[data-flight-select]');await fit('#ab-drawer .modal-body');
 assert.equal(await page.locator('[name=scope]:checked').count(),2);
 await page.locator('[name=scope]:checked').last().uncheck();await pick('customerWhen','行程结束后');
 assert.equal(await page.inputValue(input('customerDue')),'2027-02-05');
 await click('details:has([name=refundDoc]) summary');await fill('refundDoc','REF-123');await ab('submit-change');
 await page.evaluate(id=>{
  const b=AirBusiness,db=b.load(),c=db.changes.find(v=>v.orderId===id);
  b.review(db,'change',c.id,'通过','同意','superadmin');
  b.recordBusiness(db,c,[{key:c.scope[0],state:'成功',ref:'DEMO',date:AirDemand.day()}],'superadmin');
  b.save(db);
 },id);
 await go('finance/air-funds.html?tab=客户退款');await page.selectOption('#af-schedule','未到期');await click('[data-af=search]');
 assert.match(await text('#air-funds-app'),/HF-D1223/);
 await go();await click('[role=tab]:has-text("退改记录")');assert.match(await text('#air-orders-app'),/行程结束后/);
 assert.deepEqual(errors,[]);
 console.log('通过　同航班选人、回团后退款、客户和供应商分别办理、按期查找');
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{await check(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
