// 从项目根目录运行。可选首参为项目预览地址，默认使用本地文件。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+require('node:path').sep));

async function check(browser,width){
 const page=await browser.newPage({viewport:{width,height:960},timezoneId:'Asia/Shanghai'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(5500);
 const purchase='finance/air-reconciliation.html',settlement='finance/air-settlement.html';
 const go=path=>page.goto(new URL(path,base).href);
 const click=selector=>page.locator(selector+':visible').first().click();
 const text=async selector=>(await page.locator(selector).first().innerText()).replace(/\s/g,'');
 const tabs=()=>page.locator('.air-list-tabs:visible .tab-item').allInnerTexts();
 const procurement=key=>click('[data-ar=tab][data-id="'+key+'"]');
 const ledger=key=>click('[data-ab=ledger-view][data-id="'+key+'"]');
 const sheet=key=>click('[data-ar=detail][data-id="'+key+'"]');
 const results=key=>click('[data-ar=result][data-id="'+key+'"]');
 const samePage=()=>page.evaluate(()=>window.testDocument);
 const layout=async()=>{
   const info=await page.evaluate(()=>{
     const t=Array.from(document.querySelectorAll('.air-list-table table')).find(n=>n.offsetWidth);
     const operation=t?.rows[1]?.cells[t.rows[1].cells.length-1];
     return {overflow:document.documentElement.scrollWidth-innerWidth,
       pinned:operation&&getComputedStyle(operation).position,
       tableOverflow:t&&t.scrollWidth-t.parentElement.clientWidth};
   });
   assert.ok(info.overflow<=1,JSON.stringify(info));
   if(info.pinned)assert.equal(info.pinned,'sticky');
   if(width>=1440&&info.pinned)assert.ok(info.tableOverflow<=1,JSON.stringify(info));
 };
 try{
  await go(purchase);
  await page.evaluate(()=>window.testDocument='采购对账');
  assert.deepEqual(await tabs(),['BSP账单','航司平台','供应商账单']);
  assert.doesNotMatch(await text('#air-reconciliation-app'),/外采对账|银行流水|内部供票/);
  assert.match(await text('.air-list-table'),/应缴日.*92,500.00.*93,000.00.*-500.00.*2026-10-23/);
  await layout();
  await sheet('HFDZ20261017001');await results('已核对');
  assert.equal(await page.locator('[data-ar=line]').count(),2);
  await click('[data-ar=line]');await click('[data-ar=unmatch]');await page.reload();
  assert.equal(await page.locator('[data-ar=line]').count(),1,'已撤销的对应关系不可自动恢复');
  await click('[data-ar=back]');await page.evaluate(()=>window.testDocument='采购对账');
  await procurement('平台订单');await layout();
  assert.match(await text('.air-list-table'),/平台净票款系统净票款.*36,000.00.*40,000.00.*-4,000.003笔未提结算1笔资金待核1笔/);
  await sheet('HFDZ20261017002');
  assert.doesNotMatch(await text('.ar-detail'),/NaN|¥-0\.00/);
  assert.match(await text('.ar-balance'),/待补¥50,000.00¥38,000.00¥2,000.00¥36,000.00¥0.00—/);
  assert.deepEqual(await page.locator('.ar-results button').evaluateAll(nodes=>nodes.map(n=>n.firstChild.nodeValue)),['全部明细','金额差异','系统缺记录','对方缺记录','未提结算','已核对']);
  for(const [key,count] of [['金额差异',0],['系统缺记录',2],['对方缺记录',1],['未提结算',1],['已核对',0],['',5]]){
    await results(key);
    assert.equal(await page.locator('[data-ar=line]').count(),count,key);
    await layout();
  }
  await results('系统缺记录');await page.fill('#ar-line-search','ca-r1003');await click('[data-ar=find-line]');
  assert.equal(await page.locator('[data-ar=line]').count(),1);
  await click('[data-ar=back]');await procurement('供应商账单');await layout();
  assert.equal(await samePage(),'采购对账');
  await page.fill('#recKeyword','AG-HF10');await click('[data-rec-action=search]');
  assert.equal(await page.locator('[data-rec-open]').count(),1);
  await procurement('BSP账单');assert.equal(await page.inputValue('#ar-search'),'');
  await procurement('供应商账单');assert.equal(await page.inputValue('#recKeyword'),'AG-HF10');
  await click('[data-rec-open=HFGYDZ003]');await click('[data-rec-action=respond]');
  await page.reload();await page.waitForSelector('.rec-overlay.show');
  assert.match(await text('.rec-list'),/10,000.00.*3,000.00.*2,000.00.*5,000.00.*双方已确认/);
  await click('.rec-footer [data-rec-action=close]');
  assert.equal(new URL(page.url()).searchParams.has('statement'),false);
  assert.equal(await page.inputValue('#recKeyword'),'AG-HF10');
  await go('tour/supplier-reconciliation.html?air=1&statement=HFGYDZ003');
  await page.waitForSelector('.rec-overlay.show');
  assert.ok(page.url().includes(purchase));
  assert.equal(await text('.nav-item.active'),'采购对账');
  assert.equal(await page.locator('.page-tab[href*="supplier-reconciliation.html"]').count(),0);
  await go(settlement);await page.evaluate(()=>window.testDocument='业务结算');
  assert.deepEqual(await tabs(),['应结业务','结算记录']);
  await ledger('records');await ledger('due');
  assert.equal(await samePage(),'业务结算');
  assert.equal(await page.locator('.as-scopes:visible').count(),1);
  const internal=purchase+'?kind=内部供票';
  await click('a.nav-item[title="内部对账"]');
  await page.waitForSelector('[data-ar=internal-start]');
  assert.equal(await page.locator('.breadcrumb').textContent(),'航服中心/结算与对账/内部对账');
  assert.match(await text('.breadcrumb'),/内部对账$/);
  assert.deepEqual(await tabs(),[]);await layout();
  assert.equal(await page.locator('[data-ar=new]').count(),0);
  assert.match(await text('#air-reconciliation-app'),/EU-HF12-030.*HFJS12-T30.*81,000.00待接收—.*待发起.*跨法人.*81,000.00.*80,000.00.*-1,000.00.*同法人/);
  const count=()=>page.evaluate(()=>AirReconciliation.load().sheets.length);
  const before=await count();
  await page.fill('#ar-search','HFJS12-T30');await click('[data-ar=search]');
  assert.equal(await page.locator('#air-reconciliation-app tbody tr').count(),1);
  await click('[data-ar=internal-start]');await click('#ar-footer [data-ar=close]');
  await page.reload();assert.equal(await count(),before);
  // 履约接收后重新打开，列表应按同一通行号展示双方原值，不产生额外对账单。
  await page.evaluate(()=>{
    const k=AirInternalCost.load(),b=AirBusiness.load(),original=AirInternalCost.source(b,'HFJS12-T30');
    AirInternalCost.decide(k,b,original.id,original.stamp,'接收','供票费用核实','superadmin');AirInternalCost.save(k);
  });
  await page.reload();assert.match(await text('.air-list-table'),/81,000.00¥81,000.00¥0.00/);
  await click('[data-ar=internal-start]');
  assert.equal(await page.inputValue('[name=relation]'),'');
  await page.selectOption('[name=relation]','同法人');
  assert.equal(await page.inputValue('[name=buyerLegal]'),await page.inputValue('[name=sellerLegal]'));
  await page.selectOption('[name=relation]','跨法人');
  await click('[data-ar=internal-create]');
  assert.match(await text('.ar-detail'),/双方结算.*跨法人.*金额一致/);
  assert.equal(await count(),before+1);
  const created=new URL(page.url()).searchParams.get('id');
  await click('[data-ar=submit]');assert.match(await text('.ar-detail'),/审批中/);
  await go('approval/approvals.html?business=airrecon&id='+created);
  await click('[data-ar=review]');await click('[data-ar=approve]');
  await click('a:has-text("返回本期对账")');await page.waitForSelector('.ar-detail');
  assert.equal(await text('.nav-item.active'),'内部对账');
  assert.match(await text('.ar-detail'),/已确认/);
  await go(internal+'&keyword=HFJS12-T30');
  assert.equal(await page.locator('[data-ar=internal-start]').count(),0);
  assert.equal(await page.locator('[data-ar=detail]').count(),1);
  assert.equal(await count(),before+1);
  for(const url of [internal+'&id=HFDZ20261017005',purchase+'?id=HFDZ20261017005',settlement+'?kind=内部供票&id=HFDZ20261017005']){
    await go(url);await page.waitForSelector('#air-reconciliation-app .ar-detail');
    assert.ok(page.url().includes(purchase));
    assert.equal(await text('.nav-item.active'),'内部对账');
    assert.match(await text('.ar-detail'),/HFDZ20261017005.*双方结算/);
  }
  await go(purchase+'?kind=银行流水');await layout();
  assert.equal(await text('.nav-item.active'),'银行对账');assert.deepEqual(await tabs(),[]);
  assert.match(await text('#air-reconciliation-app'),/工商银行/);
  await go('finance/air-bills.html');await layout();assert.equal(await text('.nav-item.active'),'客户对账');
  assert.match(await text('.bill-list'),/本期应收客户已确认已收金额未收\/可申请争议金额/);
  await click('.bill-list tr:has-text("BC-09") [data-bill=open]');
  assert.match(await text('.bill-figures'),/本期应收¥300.00/);
  assert.match(await text('.bill-progress'),/二次结算增加¥500.00二次结算减少¥200.00/);
  await layout();
  // 同一订单横跨原账期和二次结算账期。退款只反映在原水单实际分配的那期。
  const original=await page.evaluate(()=>{
    const f=AirFunds.load(),bill=f.bills.find(x=>x.contract==='BC-09'&&x.lines[0].original);
    const line=AirBills.view(f,bill).rows[0],receipt=f.receipts.find(t=>t.id===line.receipts[0]);
    const refund=AirFunds.refund(f,{receipt:receipt.id,orderId:line.orderId,payee:receipt.payer,
      account:'原付款账户',basis:'已批退票',amount:100},'superadmin');
    AirFunds.review(f,'refunds',refund.id,true,'同意','superadmin');
    AirFunds.execute(f,'refunds',refund.id,{result:'成功',ref:'BC-09-DEMO'},'superadmin');
    AirFunds.save(f);return bill.id;
  });
  await page.reload();await click('[data-bill=tab][data-id=收款与分配]');
  assert.doesNotMatch(await text('.bill-details'),/原款退款记录/);
  await go('finance/air-bills.html?id='+original+'&tab=收款与分配');
  assert.match(await text('.bill-details'),/已收款¥1,100.00未收余额¥3,700.00.*原款退款记录.*HFZD09-H01¥100.00已完成/);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'采购三页签、差异筛选、供应商余额、旧链接、内部供票、银行独立及二次结算增减');
 }catch(e){console.error(page.url(),errors);throw e;}
 finally{await page.close();}
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--allow-file-access-from-files']});
 try{for(const width of [1440,1024,768])await check(browser,width);}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
