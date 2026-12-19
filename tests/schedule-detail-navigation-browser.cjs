const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const checks = [];
const errors = [];
const check = (name, value) => { assert.ok(value, name); checks.push(name); console.log('PASS ' + name); };
const query = new URLSearchParams({
  type: 'cruise', scheduleNo: 'CZ20261112002', voyage: 'HC-IDEAL-20261112', cruiseProduct: 'SH',
  product: '理想号地中海西线8天·上海', package: '理想号地中海西线 / 上海出发',
  plannedDepart: '2026-11-12', plannedReturn: '2026-11-19',
  executionStatus: '未出团', saleStatus: '开放报名', settlementStatus: '未结算', planner: '王强'
});
const detail = 'merchant/tour/schedules-detail.html?' + query;

async function checkTabs(page, name) {
  const tabs = await page.locator('.detail-tabs-card [data-tab]:visible').evaluateAll(nodes => nodes.map(n => n.dataset.tab));
  assert.ok(tabs.length >= 8, name + '保留原页签');
  for (const tab of tabs) {
    await page.locator('.detail-tabs-card [data-tab="' + tab + '"]').click();
    assert.equal(await page.locator('.detail-tab-panel.active').count(), 1);
    assert.equal(await page.locator('.detail-tab-panel.active').getAttribute('id'), 'tab-' + tab);
    assert.ok(await page.locator('#tab-' + tab).isVisible());
  }
  check(name + '全部页签切换内容', true);
}

(async () => {
  const server = http.createServer((request, response) => {
    try {
      const file = path.resolve(root, '.' + decodeURIComponent(new URL(request.url, 'http://local').pathname));
      assert.ok(file.startsWith(root + path.sep));
      response.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' })[path.extname(file)] || 'application/octet-stream');
      response.end(fs.readFileSync(file));
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(7000);
    page.on('pageerror', error => errors.push(error.message));
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    // 切换内容不会触发下一次 window.load，须等目标页的脚本和业务内容就绪。
    const ready = selector => page.locator('.main-area > .content:not(.caesar-content-loading) ' + selector).first().waitFor();
    // Start on the list without the cruise-only head dependencies, then use the real row link.
    await page.goto(base + 'merchant/tour/schedules.html');
    await page.locator('#scheduleRows a.table-main-link').filter({ hasText: 'CZ20261112002' }).click();
    await page.waitForURL('**/schedules-detail.html?**');
    await ready('#detailPageTitle');
    check('列表进入上海邮轮团期正确初始化', await page.locator('#detailPageTitle').textContent() === '邮轮团期详情');
    check('保留团期和航次参数', new URL(page.url()).searchParams.get('scheduleNo') === query.get('scheduleNo') && new URL(page.url()).searchParams.get('voyage') === query.get('voyage'));
    check('显示本团名称与日期', (await page.locator('.schedule-detail-page').innerText()).includes(query.get('product')) && (await page.locator('#summaryDepart').innerText()).includes('2026-11-12'));
    await checkTabs(page, '上海邮轮团期');
    await page.locator('.page-tabs a').filter({ hasText: '团期管理' }).click();
    await page.waitForURL('**/schedules.html');
    await ready('#scheduleRows tr[data-index]');
    check('顶部标签返回团期列表', await page.locator('#scheduleRows tr[data-index]').count() > 0);
    await page.goBack();
    await ready('#detailPageTitle');
    await checkTabs(page, '浏览器后退回详情');
    await page.goForward();
    await ready('#scheduleRows tr[data-index]');
    check('浏览器前进回列表', await page.locator('#scheduleRows tr[data-index]').count() > 0);

    // Navigation into the list must also load its own dependencies in order.
    await page.goto(base + 'merchant/dashboard.html');
    await page.evaluate(() => window.caesarNavigateTo('tour/schedules.html'));
    await page.waitForURL('**/schedules.html');
    await ready('#scheduleRows tr[data-index]');
    check('其他模块进入团期列表', await page.locator('#scheduleRows tr[data-index]').count() > 0);
    for (const [type, label] of [['group', '跟团游'], ['train', '专列'], ['study', '研学']]) {
      await page.locator('#scheduleRows a.table-main-link[href*="type=' + type + '"]').first().click();
      await page.waitForURL('**/schedules-detail.html?**');
      await ready('#detailPageTitle');
      check(label + '原详情正确初始化', await page.locator('#detailPageTitle').textContent() === label + '团期详情');
      await checkTabs(page, label);
      await page.getByRole('link', { name: '返回', exact: true }).click();
      await page.waitForURL('**/schedules.html');
      await ready('#scheduleRows tr[data-index]');
    }
    for (const protocol of ['http', 'file']) {
      const target = protocol === 'http' ? base + detail : pathToFileURL(path.join(root, 'merchant/tour/schedules-detail.html')).href + '?' + query;
      await page.goto(target);
      check(protocol + '直接打开用户地址', await page.locator('#detailPageTitle').textContent() === '邮轮团期详情');
      await checkTabs(page, protocol + '直接打开');
    }
    assert.deepEqual(errors, [], '无页面脚本异常');
    console.log(JSON.stringify({ passed: checks.length, checks, errors }, null, 2));
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(JSON.stringify({ checks, errors, failure: error.stack }, null, 2)); process.exitCode = 1; });
