const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.CAESAR_PLAYWRIGHT_PATH || '/tmp/wechat-style-tools/node_modules/playwright-core');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CAESAR_CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: ['--allow-file-access-from-files']
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  try {
    await page.goto(pathToFileURL(path.resolve(__dirname, '../merchant/finance/finance-supplier-bills.html')).href);
    await page.locator('.nav-primary-item[data-title="履约中心"]').click();
    await page.locator('.nav-scroll a[href$="tour/supplier-reconciliation.html"]').click();
    await page.locator('[data-rec-action="create"]').click();
    await page.locator('[data-rec-select="C04"]').check();
    assert.ok((await page.locator('#recSelectionTotal').innerText()).includes('6,000.00'));
    console.log('PASS 独立菜单进入后对账脚本可用，选中费用保留预付冲抵6000');

    await page.locator('[data-rec-action="submit"]').click();
    assert.equal(await page.locator('.rec-list [data-rec-id]').count(), 6);
    console.log('PASS 独立菜单进入后可由我方提交对账');

    await page.locator('[data-rec-open="DZ20260926003"]').click();
    await page.locator('.rec-related a').filter({ hasText: '付款申请' }).click();
    await page.waitForURL(url => url.pathname.endsWith('/fulfillment-cost.html') && url.searchParams.get('view') === 'payment');
    await page.locator('#paymentApplyPanel:visible').waitFor();
    assert.equal(await page.locator('.nav-item.active').innerText(), '付款申请');
    assert.equal(await page.locator('[data-settlement-work-tab="reconciliation"]').isVisible(), false);
    assert.match(await page.locator('#paymentApplyPanel').innerText(), /DZ20260926003/);
    assert.equal(new URL(page.url()).searchParams.get('revision'), '1');
    console.log('PASS 履约供应商对账进入付款申请，保留原对账单和版本');

    assert.deepEqual(errors, []);
    console.log('完成3组独立菜单及承接检查，脚本异常0');
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
