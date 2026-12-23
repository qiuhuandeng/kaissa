// 可传本机或生产站点根地址，默认直接打开源码。仅在独立浏览器会话查阅原型。
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.CAESAR_PLAYWRIGHT_PATH || 'playwright');
const base = new URL('merchant/', process.argv[2] || pathToFileURL(process.cwd() + '/'));
const menus = {
  航服1: ['机票订单','团队供票','机位管理','出票核对','退改处理','业务结算','客户对账','采购对账','内部对账'],
  航服2: ['机票订单','退改处理','业务结算','BSP 大账单','内部成本接收']
};
async function check(browser) {
  const page = await browser.newPage({viewport:{width:1366,height:900},timezoneId:'Asia/Shanghai'});
  page.setDefaultTimeout(base.protocol === 'https:' ? 90000 : 30000);
  const errors = [];
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('response',r=>{ if (r.status()>=400 && !r.url().endsWith('/favicon.ico')) errors.push([r.status(),r.url()]); });
  const go = path=>page.goto(new URL(path,base).href);
  const ready = async (version,title) => {
    await page.locator('.nav-primary-item.current[title="'+version+'"]').waitFor();
    await page.locator('a.nav-item.active[title="'+title+'"]').waitFor();
    await page.locator('.main-area > .content:not(.caesar-content-loading) table:visible').first().waitFor();
    assert.equal(page.url().includes('/merchant/air1/'), version==='航服1');
    assert.equal(await page.locator('.breadcrumb .current').innerText(),title);
    assert.ok((await page.locator('.page-tab.active').innerText()).startsWith(version));
    assert.deepEqual(errors,[]);
  };
  const open = async (version,title) => {
    await page.locator('.nav-primary-item[title="'+version+'"]').click();
    const links=page.locator('.nav-secondary-panel a.nav-item');
    assert.deepEqual(await links.evaluateAll(a=>a.map(e=>e.title)),menus[version]);
    const link=page.locator('a.nav-item[title="'+title+'"]');
    if (!await link.isVisible()) await link.locator('xpath=ancestor::div[contains(@class,"nav-parent")][1]').locator(':scope > .nav-item').click();
    await link.click();
    await ready(version,title);
  };
  await go('tour/air-orders.html');
  const primary=await page.locator('.nav-primary-item .nav-label').allTextContents();
  const start=primary.indexOf('邮轮');
  assert.deepEqual(primary.slice(start,start+4),['邮轮','航服1','航服2','销售']);
  for (const [version,names] of Object.entries(menus)) {
    for (const name of names) {
      await open(version,name);
      if (name==='机票订单') {
        assert.equal(await page.locator('#ao-supplier,#ao-carrier,#ao-customer').count(),version==='航服1'?0:3);
        assert.equal(await page.evaluate(()=>!!window.AirDemand),version==='航服2');
      }
      if (name==='采购对账') assert.match(await page.innerText('.content'),/航司平台/);
      if (name==='BSP 大账单') assert.match(await page.innerText('.content'),/导入 IATA 大账单/);
    }
    console.log('通过',version,names.join('、'));
  }
  await open('航服1','机票订单');
  await open('航服2','机票订单');
  for (const version of ['航服1','航服2']) {
    await page.getByText(version+' · 机票订单',{exact:true}).click();
    await ready(version,'机票订单');
    assert.equal(await page.evaluate(()=>!!window.AirDemand),version==='航服2');
    const keys = await page.evaluate(()=>['caesar-air1-orders-v1','caesar-air-orders-v1'].map(key=>
      JSON.parse(sessionStorage.getItem(key)).orders.some(o=>o.id==='HF-D1223')));
    assert.deepEqual(keys,[false,true]);
  }
  for (const version of ['航服1','航服2']) {
    await open(version,'机票订单');
    await page.locator('#ao-order-rows [data-ao=detail][data-id=HF20261017001]').first().click();
    await page.locator('.ao-summary').waitFor();
    assert.equal(page.url().includes('/merchant/air1/'), version==='航服1');
  }
  for (const version of ['航服1','航服2']) {
    await page.locator('.page-tab-label').filter({hasText:version+' · 机票订单 · HF20261017001'}).click();
    await page.locator('.ao-summary').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('id'),'HF20261017001');
    await page.locator('[data-ao=back]').first().click();
    await ready(version,'机票订单');
  }
  await open('航服1','团队供票');
  await page.locator('.at-list tr').filter({hasText:'EU20270112030'}).locator('[data-at=open]').click();
  await page.click('[data-at=view][data-id=关联订单]');
  await page.locator('#air-teams a[href*="air-order-detail"]').first().click();
  await page.waitForURL('**/air1/tour/air-order-detail.html?**');
  await page.locator('#air-orders-app [data-ao=back]').first().click();
  await page.waitForURL('**/air1/tour/air-teams.html?**');
  await page.locator('.at-card').waitFor();
  assert.match(await page.innerText('.at-card'),/EU20270112030/);
  await page.reload();
  assert.equal(await page.innerText('.at-tab .active'),'关联订单');
  await go('tour/air-teams.html?role=sales');
  await ready('航服1','团队供票');
  assert.equal(new URL(page.url()).searchParams.get('role'),'sales');
  await page.evaluate(()=>window.caesarMerchantAppearance.save({navLayout:'t',theme:'blue'}));
  await open('航服2','机票订单');
  await open('航服1','团队供票');
  assert.deepEqual(errors,[]);
  console.log('通过 同名标签和数据隔离、团队供票查原单并返回、刷新、历史链接和顶部导航');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try { await check(browser); } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
