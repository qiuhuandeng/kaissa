// 从实际商户端导航获取地址。用独立浏览器和临时 HTTP 端口，不访问线上环境。
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..', process.argv[2] || '.');
const originalPath = name => name.replace(/\/_v[0-9a-f]{16}-/, '/');
let releaseConfig, releasePricing, failPricing = false;
const config = new Promise(resolve => { releaseConfig = resolve; });
const pricing = new Promise(resolve => { releasePricing = resolve; });
const server = http.createServer(async (req, res) => {
  const name = new URL(req.url, 'http://local/').pathname;
  if (name === '/favicon.ico') return res.writeHead(204).end();
  if (originalPath(name) === '/shared/demo-config.js') await config;
  if (name === '/merchant/product/product-pricing.html') {
    if (failPricing) return res.writeHead(503).end();
    await pricing;
  }
  const file = path.resolve(root, '.' + decodeURIComponent(name));
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  try {
    const data = await fs.readFile(file);
    const mime = {'.css':'text/css','.js':'application/javascript','.html':'text/html','.svg':'image/svg+xml'};
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Cache-Control', originalPath(name) !== name ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate');
    res.end(data);
  } catch { res.writeHead(404).end(); }
});

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/merchant/';
  let browser;
  try {
    browser = await chromium.launch({ channel:'chrome', headless:true });
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(8000);
    const errors = [], documents = [], requests = [];
    page.on('pageerror', e => errors.push([page.url(), e.message]));
    page.on('request', r => {
      // 付款管理内部原有两个独立业务子页，单独记录顶层文档的资源。
      if (r.frame() !== page.mainFrame()) return;
      if (r.isNavigationRequest()) documents.push(r.url());
      requests.push(originalPath(new URL(r.url()).pathname));
    });
    const ready = sel => page.locator('.main-area > .content:not(.caesar-content-loading) ' + sel).first().waitFor();
    const menu = name => page.locator('.nav-secondary-panel a.nav-item[title="' + name + '"]');
    await page.goto(base + 'channel/commission_rules.html', { waitUntil:'domcontentloaded' });
    await ready('.commission-rules-page');
    assert.ok(await page.locator('.sidebar').isVisible());
    assert.equal(await page.evaluate(() => window.CAESAR_DEMO_CONFIG_LOADED), undefined);
    await page.evaluate(() => {
      const selectors = ['.layout','.sidebar','.nav-primary-rail','.nav-primary-item','.topbar','.page-tabs'];
      const shell = selectors.map(s => document.querySelector(s));
      window.checkShell = () => selectors.every((s,i) => shell[i] === document.querySelector(s) && shell[i].isConnected);
      const observer = new MutationObserver(() => {
        if (!window.checkShell()) window.lostShell = true;
      });
      observer.observe(document.body, {childList:true,subtree:true});
    });
    releaseConfig();
    await page.waitForLoadState('load');
    console.log('PASS 配置响应前已显示导航和佣金政策');
    const pending = page.waitForRequest('**/product-pricing.html');
    await menu('定价策略').click();
    await pending;
    assert.ok(await page.locator('.commission-rules-page').isVisible());
    await menu('退改规则').click();
    await ready('#ruleKeyword');
    releasePricing();
    await page.locator('.page-tab').filter({hasText:'佣金政策'}).click();
    await ready('.commission-rules-page');
    assert.equal(await page.locator('.page-tab').filter({hasText:'定价策略'}).count(), 0);
    failPricing = true;
    await menu('定价策略').click();
    await page.locator('.caesar-toast-error').waitFor();
    assert.equal(page.url(), base + 'channel/commission_rules.html');
    await ready('.commission-rules-page');
    failPricing = false;
    for (let i=0; i<3; i++) {
      await menu('定价策略').click();
      await ready('#pricingStrategyRows tr');
      await page.click('[data-category-tab="邮轮"]');
      assert.ok(await page.locator('[data-category-tab="邮轮"].active').count());
      await page.click('#openPricingDrawer');
      await page.locator('#pricingDrawer.show').waitFor();
      await page.locator('#pricingDrawer .modal-close').click();
      await menu('佣金政策').click();
      await ready('.commission-rules-page');
      await page.click('[data-commission-tab="分销商"]');
      assert.equal(await page.getAttribute('[data-commission-tab="分销商"]','aria-selected'),'true');
    }
    await page.goBack();
    await ready('#pricingStrategyRows tr');
    await page.goForward();
    await ready('.commission-rules-page');
    await page.click('.topbar-notify');
    assert.equal(await page.getAttribute('.topbar-notify','aria-expanded'), 'true');
    await page.click('.topbar-left');
    assert.equal(await page.getAttribute('.topbar-notify','aria-expanded'), 'false');
    console.log('PASS 慢响应、连续点击、失败重试、分类、抽屉、标签、前进和后退');
    await page.evaluate(() => window.caesarNavigateTo('product/product-study-edit.html'));
    await page.fill('#projectName', '未保存的研学产品');
    page.once('dialog', d => d.dismiss());
    await menu('定价策略').click();
    assert.equal(await page.inputValue('#projectName'), '未保存的研学产品');
    page.once('dialog', d => d.accept());
    await menu('定价策略').click();
    await ready('#pricingStrategyRows tr');
    console.log('PASS 取消离开保留编辑，确认离开后切换');
    const buttons = page.locator('.nav-primary-item');
    const seen = new Set();
    for (let i=0; i<await buttons.count(); i++) {
      const primary = buttons.nth(i);
      const single = await primary.evaluate(b => b.tagName === 'A');
      if (!single) await primary.click();
      const links = single ? primary : page.locator('.nav-secondary-panel a.nav-item[data-route-href]');
      for (let j=0; j<await links.count(); j++) {
        const link = links.nth(j);
        const href = await link.getAttribute('href');
        if (seen.has(href)) continue;
        seen.add(href);
        const expected = new URL(href);
        if (expected.pathname.endsWith('/fulfillment-payment-apply.html')) expected.pathname = '/merchant/tour/fulfillment-cost.html';
        // 触发真实链接的 click，包括折叠分组内的链接，跳过滚动动画。
        await link.evaluate(a => a.click());
        await page.waitForFunction(pathname => location.pathname === pathname &&
          document.querySelector('.main-area > .content:not(.caesar-content-loading)'), expected.pathname);
        const result = await page.evaluate(() => ({
          shell: window.checkShell() && !window.lostShell,
          text: document.querySelector('.main-area > .content').innerText.trim().length,
          active: document.querySelector('.nav-item.active')?.href,
          error: document.querySelector('.route-error-panel,.cx-error')?.innerText
        }));
        assert.ok(result.shell && result.text && !result.error, JSON.stringify({href,result}));
        if (!single) assert.equal(result.active,href);
        assert.deepEqual(errors, []);
      }
    }
    assert.ok(seen.size >= 150);
    assert.equal(documents.length, 1, documents.join('\n'));
    assert.equal(requests.filter(name => name === '/shared/nav-merchant.js').length, 1);
    assert.equal(requests.filter(name => name === '/shared/style.css').length, 1);
    assert.deepEqual(errors, []);
    console.log('PASS ' + seen.size + ' 个不同菜单地址，主窗口文档、导航脚本和公共样式各加载一次');

    // 直达页和从菜单进入时都应只保留本页事件。订单编号和游客不能串到另一单。
    const session = await page.context().newCDPSession(page);
    const clickCount = async () => {
      const {result} = await session.send('Runtime.evaluate',{expression:'document',objectGroup:'menu-check'});
      const {listeners} = await session.send('DOMDebugger.getEventListeners',{objectId:result.objectId});
      return listeners.filter(item => item.type === 'click').length;
    };
    for (const file of ['sales/orders','sales/orders-detail','tour/schedule-orders-detail']) {
      const url = base + file + '.html' + (file.endsWith('detail') ? '?type=cruise&orderNo=KS202407010018&voyage=HC-IDEAL-20261112' : '');
      await page.goto(url);
      const count = await clickCount();
      for (let i=0; i<2; i++) {
        await page.evaluate(() => window.caesarNavigateTo('channel/commission_rules.html'));
        await page.evaluate(u => window.caesarNavigateTo(u), url);
        assert.equal(await clickCount(),count,file);
        if (file.endsWith('detail')) {
          assert.equal(await page.innerText('#orderNo'),'KS202407010018');
          assert.equal(await page.locator('#travelerTableRows > tr').count(),2);
        } else {
          await page.click('#openAdvancedOrderFilter');
          await page.waitForSelector('#advancedOrderFilterDrawer.show');
        }
      }
    }
    assert.deepEqual(errors, []);
    console.log('PASS 订单管理、销售订单和团期订单详情往返，原抽屉、单号、游客和点击事件数量正确');
  } finally {
    releaseConfig();
    releasePricing();
    await browser?.close();
    server.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
