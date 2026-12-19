// 按票务经办 → 审批 → 结算去向验收。可传本地 HTTP 地址，AIR_EVIDENCE 可选截图目录。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/finance/air-settlement.html',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 const p=await b.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
 const go=(params='')=>p.goto(base.href+params);
 const click=selector=>p.locator(selector).first().click();
 const act=(a,id)=>click('[data-ab="'+a+'"]'+(id?'[data-id="'+id+'"]':''));
 const text=(where='#ab-drawer-body')=>p.locator(where).innerText();
 const source=id=>p.evaluate(id=>AirBusiness.load().settlements.find(s=>s.id===id),id);
 const key=()=>new URL(p.url()).searchParams.get('id');
 async function shot(name){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  await p.waitForTimeout(330);
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 async function checkWidths(){
  for(const width of [768,1024,1440]){
   await p.setViewportSize({width,height:960});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
    [...document.querySelectorAll('#ab-drawer.show .modal-body,#ab-drawer .ab-summary')].every(e=>e.scrollWidth<=e.clientWidth+1)),'页面或抽屉溢出 '+width);
  }
 }
 const approve=async id=>{
  await p.goto(new URL('../approval/approvals.html?business=air&kind=settlement&id='+id,base).href);
  assert.equal(await p.inputValue('#ab-opinion'),'');
  await click('[data-ab=decision][data-id$="通过"]');await act('review','settlement|'+id);
  await click('[data-ab=decision][data-id$="通过"]');await p.getByText('返回原结算',{exact:true}).click();
  await p.locator('.ab-summary').waitFor();
 };
 try{
  await go();await checkWidths();await shot('01-due');
  const project=p.locator('#air-business-app a[href*="business=aircharter"]');
  assert.equal(await project.count(),0);
  await act('ledger-view','records');assert.equal(await project.count(),0);await act('ledger-view','due');
  assert.equal(await p.locator('[data-ab=new-settlement]').count(),0);
  await p.fill('#ab-keyword','委托-1216');await act('ledger-search');
  assert.equal(await p.locator('.as-due tbody tr').count(),2);
  await checkWidths();await shot('02-choice');
  for(const order of ['HFS08-WT03','HFS08-WT02']){
   await p.fill('#ab-keyword',order);await act('ledger-search');
   assert.equal(await p.locator('.as-due tbody tr').count(),1);
   assert.match(await text('.as-due'),order.endsWith('03')?/1 笔订单/:/2 笔订单/);
  }
  await act('ledger-start');const ext=key();
  assert.deepEqual((await source(ext)).lines.map(l=>l.orderId),['HFS08-WT01','HFS08-WT02']);
  assert.match(await text(),/月结 · 客户账单核收/);await checkWidths();await shot('03-team');
  await act('edit-settlement');assert.equal(await p.locator('[name=policy]').count(),0);
  assert.equal(await p.locator('[data-line][open]').count(),0);await act('close');
  await act('submit-settlement');await approve(ext);
  assert.equal((await source(ext)).state,'已结算');assert.equal(await p.locator('[data-ab=send]').count(),0);
  await act('tab','收付明细');await p.goto(new URL('air-bills.html?keyword='+ext,base).href);
  assert.match(await text('#air-bills'),/环游同行旅行社/);assert.match(await text('#air-bills'),/9,000\.00/);await shot('04-bill');
  console.log('同号不同客户分开，筛一张带齐两张，月结团两单一结，客户账单只收 9,000');
  await go('?order=HF20261017003');await act('create-settlement');const single=key();
  assert.equal((await source(single)).lines.length,1);assert.match(await text(),/散客订单/);assert.match(await text(),/3,100\.00/);await act('tab','业务明细');assert.match(await text('.ab-section:has(h2:text-is("按费用项目拆分")) table'),/服务费/);await act('tab','结算总览');
  assert.match(await text('.as-review'),/李梅 · CA1501 · 失败/);await shot('05-missing');
  assert.ok(await p.isDisabled('[data-ab=submit-settlement]'));assert.equal((await source(single)).state,'草稿');
  await click('.as-review a[href*="id=HF20261017003"]');await p.waitForSelector('#air-orders-app .ao-track');
  assert.equal(await p.locator('#ao-layer.show').count(),0);
  await p.goto(new URL('../tour/air-orders.html?order=HF20261017003',base).href);
  await click('[data-ao=issue][data-id="HF20261017003"]');await click('[data-ais=save]');
  await go('?id='+single);await p.locator('.ab-summary').waitFor();
  assert.equal(key(),single);assert.doesNotMatch(await text('.as-review'),/出票结果未齐/);
  await act('edit-settlement');assert.equal(await p.inputValue('[name=basis]'),'');
  await checkWidths();await shot('05-single');
  await p.fill('[name=basis]','两位乘客整单采购确认单 03');await p.selectOption('[name=confirmed]','1');await act('save-submit');
  assert.equal((await source(single)).state,'审核中');
  await p.goto(new URL('../approval/approvals.html?business=air&kind=settlement&id='+single,base).href);
  assert.match(await text('#ab-drawer'),/两位乘客整单采购确认单 03/);await shot('06-review');
  await click('[data-ab=decision][data-id$="退回"]');assert.match(await text('#ab-drawer-error'),/退回原因/);
  await p.fill('#ab-opinion','补采购件编号');await click('[data-ab=decision][data-id$="退回"]');
  await p.getByText('返回原结算',{exact:true}).click();assert.match(await text('.as-review'),/补采购件编号/);
  await act('edit-settlement');
  await p.fill('[name=basis]','采购件 03-01 已核');await act('save-submit');await approve(single);
  assert.equal((await source(single)).versions.length,1);assert.doesNotMatch(await text(),/查看客户账单|推送团期成本/);
  console.log('两位乘客一张散单，含服务费 3,100，销售报价不代替采购凭据。退回可见原因，原单重提一次通过');
  await go('?id=HFJS20261017001');assert.equal(await p.locator('#ab-drawer a[href*="business=aircharter"]').count(),0);await shot('07-internal');
  await act('submit-settlement');await approve('HFJS20261017001');await act('send');
  assert.equal(await p.locator('[name=sendResult],[name=sendNote]').count(),0);
  assert.match(await text('#ab-drawer'),/81,000\.00/);assert.doesNotMatch(await text('#ab-drawer'),/80,000\.00/);
  await shot('08-send');await act('send-confirm');assert.match(await text(),/待接收/);
  console.log('内部供票审批后经办主动推送 81,000，送达后才等待接收');
  await go('?order=HFS08-PAY');await act('create-settlement');assert.match(await text('.as-review'),/出票结果未齐/);
  assert.ok(await p.isDisabled('[data-ab=submit-settlement]'));assert.equal((await source(key())).state,'草稿');
  await go('?order=HF20261017S05');await act('create-settlement');assert.match(await text('.ab-summary'),/金额或凭据待确认/);
  await act('edit-settlement');await p.fill('[name=cost]','2650');await p.fill('[name=basis]','航司报价待正式确认');
  await p.check('[name=estimate]');await act('save-submit');assert.match(await text('#ab-drawer-error'),/暂估提交须填写原因/);
  await p.fill('[name=note]','航司补单待核');await act('save-submit');assert.equal((await source(key())).policy,'estimate');
  assert.match(await text('.ab-summary'),/金额或凭据待确认/);
  assert.deepEqual(errors,[]);console.log('已付款未出票不可误结，缺金额不算零，暂估保留原因和待确认毛利');
 }catch(e){console.error(p.url(),(await text('body')).slice(-350),errors);throw e;}
 finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
