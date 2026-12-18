const { run, assert, openReport } = require('./finance-report-browser-support.cjs');
const reports = [
  ['performance-reports', '经营总览', '[data-report-page="overview"]'],
  ['product-reports', '产品分析', '[data-report-page="products"]'],
  ['channel-reports', '渠道分析', '[data-channel-report]'],
  ['settlement-reports', '业务毛利', '[data-settlement-report]'],
  ['supplier-reports', '供应商分析', '[data-supplier-report]'],
  ['monthly-profit-reports', '月度损益', '[data-monthly-profit]'],
  ['order-report-details', '订单明细', '[data-report-page="orders"]'],
  ['return-report-details', '回团明细', '[data-report-page="returns"]'],
  ['cashflow-reports', '收付明细', '#finance-cashflow [data-fr-main]'],
  ['balance-reports', '往来账龄', '#finance-ar-summary [data-fr-main]'],
  ['prepayment-reports', '预款余额', '#finance-advance-balance'],
  ['fund-reports', '资金分析', '#finance-fund-accounts'],
  ['invoice-reports', '票款核对', '#finance-invoice-received'],
  ['accounting-reports', '核算核对', '#finance-accounting-flows [data-fr-main]'],
  ['budget-targets', '任务预算', '[data-budget-targets]'],
  ['report-management', '数据管理', '#report-check-summary [data-fr-main]']
];
run('report-navigation', async ({ page, url, shot, download, passed }) => {
  await page.goto(url('merchant/data/performance-reports.html'));
  for (const [file, title, ready] of reports) {
    await openReport(page, file);
    await page.locator(ready).waitFor();
    assert.match(await page.title(), new RegExp(title));
    assert.match(await page.locator('.nav-secondary-panel a.active').innerText(), new RegExp(title));
    assert.doesNotMatch(await page.locator('.content').innerText(), /加载失败|资料未加载/);
    assert.equal(await page.locator('[data-cf-history]').count(), 0);
    if (file === 'prepayment-reports' || file === 'fund-reports' || file === 'invoice-reports') {
      await page.reload();
      const report = page.locator(ready);
      // 资金和票款页打开即带演示数据，仍按当前筛选提交并核对实际结果。
      await report.locator('form').waitFor();
      await report.locator('button[type=submit]').click();
      assert.equal(await report.locator('.cf-error:visible').count(), 0);
      assert(await report.locator('[data-fr-main] tbody tr').count() > 0);
    }
    passed('菜单直达 ' + title);
  }
  // 逐项核定原十六页，保留后来独立增加的门店分润。
  const routes=await page.locator('.nav-secondary-panel a[data-route-href]').evaluateAll(links=>links.map(a=>a.dataset.routeHref));
  assert.deepEqual(routes.sort(),[...reports.map(([file])=>'data/'+file+'.html'),'data/store-profit-reports.html'].sort());
  assert.equal(await page.locator('[data-report-section=scenarios]').count(), 0);
  await openReport(page, 'balance-reports'); await page.locator('#finance-ar-summary [data-fr-main]').waitFor();
  // 两页在同一菜单分组，等往来账龄选中后直接点票款核对，避免展开过程中再次收起。
  await page.locator('.nav-secondary-panel a.active[data-route-href="data/balance-reports.html"]').waitFor();
  await page.locator('.nav-secondary-panel a[data-route-href="data/invoice-reports.html"]').click();
  await page.locator('#finance-invoice-received').waitFor();
  let tabs = await page.evaluate(() => JSON.parse(localStorage.getItem('caesar-merchant-tabs')));
  assert(tabs.some(t => t.href === 'data/balance-reports.html' && t.title === '往来账龄'));
  assert(tabs.some(t => t.href === 'data/invoice-reports.html' && t.title === '票款核对'));
  await page.goBack(); await page.locator('#finance-ar-summary [data-fr-main]').waitFor();
  await page.goForward(); await page.locator('#finance-invoice-received').waitFor();
  await page.reload(); await page.locator('#finance-invoice-received').waitFor();
  await shot('menus-desktop');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('menus-mobile');
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.setViewportSize({ width: 1440, height: 1000 });
  passed('独立页签、浏览器返回前进和刷新');
  const aliases = { cashflow: 'cashflow', receipt: 'cashflow', payment: 'cashflow', balances: 'balance', 'ar-ap': 'balance', prepayments: 'prepayment', prepay: 'prepayment', funds: 'fund', fund: 'fund', invoices: 'invoice', accounting: 'accounting', profit: 'monthly-profit' };
  for (const [old, file] of Object.entries(aliases)) {
    await page.goto(url('merchant/finance/finance-reports.html?report=' + old + '&company=A&start=2026-09-01'));
    await page.waitForURL('**/data/' + file + '-reports.html?**');
    assert.equal(new URL(page.url()).searchParams.get('company'), 'A');
    assert.equal(new URL(page.url()).searchParams.get('start'), '2026-09-01');
    if (['receipt', 'payment'].includes(old)) assert.equal(await page.locator('[data-report-tab="' + old + '"]').getAttribute('aria-selected'), 'true');
  }
  await page.goto(url('merchant/finance/finance-reports.html?report=fund&view=pool'));
  await page.waitForURL('**/finance/finance-fund-pool.html?**');
  assert.equal(await page.locator('.nav-secondary-panel a[href*="finance-reports.html"]').count(), 0);
  passed('十二种历史主题与参数承接，资金池仍归财务办理');
  await page.goto(url('merchant/data/return-report-details.html?mode=flows'));
  await page.locator('#finance-accounting-flows [data-fr-main]').waitFor();
  assert.match(page.url(), /accounting-reports/);
  assert.match(await page.locator('#finance-accounting-flows [data-fr-main] th').first().innerText(), /确认记录号/);
  assert.equal(await page.locator('[data-rf-mode=completion]').count(), 0);
  await page.goto(url('merchant/data/report-management.html?section=scenarios'));
  await page.locator('[data-report-scenarios] [data-fr-main]').waitFor();
  assert.match(page.url(), /report-scenarios/);
  passed('旧确认发生及验收场景入口承接');
  await page.goto(url('merchant/data/product-reports.html?section=resources'));
  const resources = page.locator('[data-resource-cost]');
  await resources.locator('[data-fr-main]').waitFor();
  await resources.locator('[name=product]').fill('地中海邮轮');
  await resources.locator('button[type=submit]').click();
  assert.equal(await resources.locator('[data-fr-main] tbody tr').count(), 1);
  assert.equal(await resources.locator('[data-fr-view=costs]').count(), 0);
  assert.equal(await resources.locator('[data-fr-sections] section').count(), 0);
  const csv = await download(resources.locator('[data-fr-export]'));
  assert.match(csv, /CABIN-01/); assert.doesNotMatch(csv, /AIR-01|RAIL-01|完整分配依据/);
  await shot('product-risk');
  passed('产品资源按明确归属筛选，完整台账不重复');
  await page.evaluate(() => localStorage.setItem('caesar-merchant-tabs', JSON.stringify([
    { href: 'finance/finance-reports.html?report=balances', title: '财务报表' },
    { href: 'finance/finance-reports.html?report=invoices', title: '财务报表' },
    { href: 'data/balance-reports.html', title: '旧账龄标题' },
    { href: 'data/monthly-profit-reports.html', title: '月度经营损益' },
    { href: 'data/supplier-reports.html', title: '供应商采购与返点' },
    { href: 'resource/resource-masterdata.html?type=hotel', title: '酒店库' }
  ])));
  await page.reload();
  tabs = await page.evaluate(() => JSON.parse(localStorage.getItem('caesar-merchant-tabs')));
  assert.equal(tabs.filter(t => t.href === 'data/balance-reports.html').length, 1);
  assert(tabs.some(t => t.href === 'data/invoice-reports.html'));
  assert(tabs.some(t => t.href === 'resource/resource-masterdata.html?type=hotel'));
  assert(tabs.some(t => t.href === 'data/monthly-profit-reports.html' && t.title === '月度损益'));
  assert(tabs.some(t => t.href === 'data/supplier-reports.html' && t.title === '供应商分析'));
  passed('旧页签迁移去重及短名更新，非报表页签参数不受影响');
}).catch(error => { console.error(error); process.exitCode = 1; });
