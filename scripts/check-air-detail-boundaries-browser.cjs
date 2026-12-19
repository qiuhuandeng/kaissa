// 在项目根目录运行，可选参数为 HTTP 预览根地址。
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.CAESAR_PLAYWRIGHT_PATH || 'playwright');
const base = new URL('merchant/', process.argv[2] || pathToFileURL(process.cwd() + path.sep));

async function check(browser, width) {
  const p = await browser.newPage({viewport:{width,height:900},timezoneId:'Asia/Shanghai'});
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('popup', page => { errors.push('打开了浏览器窗口'); page.close(); });
  const go = file => p.goto(new URL(file,base).href);
  const click = selector => p.locator(selector).first().click();
  const text = async selector => (await p.innerText(selector)).replace(/\s/g,'');
  const tab = id => p.locator('.page-tab').filter({hasText:id});
  const wait = selector => p.locator(selector).first().waitFor();
  const checkOrder = async id => {
    await p.waitForURL(url => url.pathname.endsWith('/air-order-detail.html') && url.searchParams.get('id') === id);
    await wait('#air-orders-app .ao-track');
    assert.ok((await text('#air-orders-app')).includes(id));
    assert.equal(await tab(id).count(),1);
    assert.equal(await p.locator('#ao-layer.show').count(),0);
    assert.doesNotMatch(await text('#air-orders-app'),/查看资金记录|核对本单账期|核对应结业务|修改资料/);
  };
  const team = async q => {
    await p.fill('[name=q]',q);
    await click('[data-at=search]');
    await click('[data-at=open]');
    await click('[data-at=view][data-id="费用与结算"]');
  };
  const checkTeam = async () => {
    await wait('.at-body');
    assert.equal(await text('.at-tab .active'),'费用与结算');
    assert.match(await text('.at-body'),/HF-TM-030¥96,000¥90,000¥6,000未提结算/);
    assert.doesNotMatch(await text('#air-teams'),/业务结算|核对待结订单|查看原结算/);
    assert.equal(new URL(p.url()).searchParams.get('q'),'上海联运');
  };
  try {
    await go('tour/air-teams.html');
    await team('上海联运');
    await checkTeam();
    const order = '.at-body a[href*="id=HF-TM-030"]';
    await p.locator(order).evaluate(n => n.scrollIntoView({block:'center'}));
    const top = await p.locator('.content').evaluate(n => n.scrollTop);
    if (width === 768) assert.ok(top > 0);
    await click(order);
    await checkOrder('HF-TM-030');
    await click('[data-ao=tab][data-id="收付款"]');
    await tab('EU20270108030').click();
    await checkTeam();
    await p.waitForFunction(y => document.querySelector('.content').scrollTop === y,top);
    await tab('HF-TM-030').click();
    await checkOrder('HF-TM-030');
    assert.equal(await text('#air-orders-app .tab-item.active'),'收付款');
    await tab('EU20270108030').click();
    await click(order);
    await checkOrder('HF-TM-030');

    await go('finance/air-bills.html');
    await click('[data-bill=open]');
    await click('.bill-details a[href*="id=HFZD09-T01"]');
    await checkOrder('HFZD09-T01');
    assert.equal(await tab('HF-TM-030').count(),1);
    await tab('HFZD09-T01').locator('.page-tab-close').click();
    await wait('.bill-details');
    assert.match(await text('.bill-customer'),/JH-HF-09/);
    assert.equal(await tab('HFZD09-T01').count(),0);
    await tab('HF-TM-030').click();
    await checkOrder('HF-TM-030');
    await tab('EU20270108030').click();
    await checkTeam();
    await click('[data-at=back]');
    assert.equal(await p.inputValue('[name=q]'),'上海联运');
    await team('EU20261014001');
    assert.match(await text('.at-body'),/HF20261017S01.*HF20261017S02/);
    assert.equal(await p.locator('.at-body a:has-text("HF20261017S01")').count(),0);
    await click('.at-body a[href*="id=HFJS20261017001"]');
    await wait('#ab-drawer.show');
    assert.match(p.url(),/air-settlement\.html.*HFJS20261017001/);
    assert.doesNotMatch(await text('#ab-drawer'),/办理剩余收款|查看待付依据|查看审批|核算准备/);

    await go('tour/air-import.html?batch=DR20261017001');
    await click('[data-ai=filter][data-id=已处理]');
    await click('[data-ai=row-view]');
    await click('#ao-layer a[href*="HF20261017007"]');
    await checkOrder('HF20261017007');
    await tab('DR20261017001').click();
    await wait('#ao-layer.show');
    assert.equal(await text('#ao-layer-title'),'查看导入记录');
    assert.equal(new URL(p.url()).searchParams.get('batchFilter'),'已处理');
    assert.doesNotMatch(await text('#ao-layer'),/核原单|办理原票退改|进入付款申请/);

    await go('tour/resource-procurement-inventory.html?kind=air');
    const record = 'AIR-BLK-20260618-001';
    await p.fill('#air-keyword',record);
    await click('[data-air=search]');
    await click('[data-air=detail]');
    await click('[data-air=detail-tab][data-id=付款安排]');
    assert.equal(await p.locator('[data-air=payment]').count(),0);
    await go('finance/air-reconciliation.html?id=HFDZ20261017001');
    await click('[data-ar=line]');
    assert.doesNotMatch(await text('#ar-body'),/关联办理|核对应结业务|查平台流水/);
    await click('#ar-footer [data-ar=close]');
    await tab(record).click();
    await wait('#air-overlay.show');
    assert.equal(await p.inputValue('#air-keyword'),record);
    assert.equal(await text('#air-drawer-body .active'),'付款安排');

    await go('tour/air-changes.html?id=HFTG20261018F10');
    await wait('#ab-drawer.show');
    assert.doesNotMatch(await text('#ab-drawer'),/业务结算|核对变更凭证|核对退改后开票|核对客户账单|原单收付/);
    await go('tour/air-order-detail.html?id=NO-SUCH-ORDER');
    await wait('#air-orders-app .ao-empty');
    assert.doesNotMatch(await text('#air-orders-app'),/HF20261017001|HF-TM-030/);
    assert.deepEqual(errors,[]);
    console.log('PASS', width, '团队费用、订单标签切换与关闭、账单、历史团、结算、批次原行、机位、采购对账、退改和缺失原单');
  } finally {
    await p.close();
  }
}

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--allow-file-access-from-files']});
  try {
    for(const width of [1440,768]) await check(browser,width);
  } finally {
    await browser.close();
  }
})().catch(e => {console.error(e);process.exitCode=1;});
