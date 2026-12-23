// 先运行 node scripts/build-merchant-assets.cjs，再运行本文件。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {chromium} = require('playwright');
const config = require('../vercel.json');
const root = path.resolve(__dirname, '..', process.argv[2] || config.outputDirectory);
const rules = config.headers.map(rule => [new RegExp('^' + rule.source + '$'), rule.headers[0].value]);
function policy(name) {
  const matches = rules.filter(([re]) => re.test(name));
  assert.ok(matches.length <= 1, name);
  return matches[0]?.[1] || 'public, max-age=0, must-revalidate';
}
assert.doesNotMatch(policy('/shared/style.css'), /immutable/);
assert.doesNotMatch(policy('/shared/vendor/jszip-3.10.1.min.js'), /immutable/);
const checked = new Set();
for (const name of fs.readdirSync(path.join(root,'merchant'), {recursive:true})) {
  if (!name.endsWith('.html')) continue;
  const html = fs.readFileSync(path.join(root,'merchant',name),'utf8');
  if (!html.includes('nav-merchant.js')) continue;
  assert.doesNotMatch(html, /<script[^>]+vendor\/[^"]*(?:jszip|pdfjs|echarts)/);
  for (const [, resource] of html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="(?:\.\.\/)+(shared\/[^"]+\.(?:js|css)(?:\?[^"]*)?)"/g)) {
    if (checked.has(resource)) continue;
    assert.match(policy('/'+resource), /immutable/, name + ' ' + resource);
    const data = fs.readFileSync(path.join(root, resource));
    assert.ok(resource.includes('_v' + createHash('sha256').update(data).digest('hex').slice(0,16) + '-'));
    if (resource.endsWith('-style.css')) assert.doesNotMatch(data.toString(), /@import\b/);
    checked.add(resource);
  }
}
assert.ok(checked.size > 300);
console.log('PASS 发布文件内容版本、缓存规则及按需依赖', checked.size);
const requests = [];
let failZip = true;
let failOnce, held;
function holdResource(suffix) {
  const started = Promise.withResolvers();
  const gate = Promise.withResolvers();
  held = {suffix,gate,started};
  return {started:started.promise, release:()=>gate.resolve()};
}
const server = http.createServer(async (req,res) => {
  const name = decodeURIComponent(new URL(req.url,'http://local/').pathname);
  if (name === '/favicon.ico') return res.writeHead(204).end();
  const file = path.resolve(root,'.'+name);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  requests.push(name);
  if (held && name.endsWith(held.suffix)) {
    const wait = held;
    held = null;
    wait.started.resolve();
    await wait.gate.promise;
  }
  if (failOnce && name.includes(failOnce)) {
    failOnce = null;
    return res.writeHead(503).end();
  }
  if (failZip && name.includes('-jszip-')) {
    failZip = false;
    return res.writeHead(503).end();
  }
  const mime = {'.css':'text/css','.js':'application/javascript','.html':'text/html','.svg':'image/svg+xml'};
  res.writeHead(200,{'Content-Type':mime[path.extname(file)] || 'application/octet-stream','Cache-Control':policy(name)});
  fs.createReadStream(file).pipe(res);
});


async function checkMenuEntry(browser,base) {
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const go = async href => {
    await page.evaluate(url => window.caesarNavigateTo(url),base+href);
    assert.equal(new URL(page.url()).pathname, '/merchant/'+href.split('?')[0]);
    assert.equal(await page.locator('.route-error-panel,.caesar-toast-error').count(),0);
    assert.deepEqual(errors,[]);
  };
  const click = selector => page.locator(selector).first().evaluate(button=>button.click());
  const dialog = title => page.locator('[role=dialog]:visible,.drawer-modal:visible').filter({hasText:title}).first().waitFor();
  await page.goto(base+'channel/commission_rules.html');
  await page.waitForFunction(()=>!!window.CruisePaymentReminders);
  const previewStart = requests.length;
  const preview = page.waitForResponse(r=>r.url().endsWith('/merchant/product/products.html'));
  await page.locator('.nav-primary-item[title="产品中心"]').click();
  await (await preview).finished();
  assert.deepEqual(requests.slice(previewStart),['/merchant/product/products.html']);
  assert.ok(page.url().endsWith('channel/commission_rules.html'));
  await page.locator('.nav-item[title="自营产品"]').click();
  await page.waitForURL('**/product/products.html');
  await page.locator('.content:not(.caesar-content-loading)').first().waitFor();
  assert.equal(requests.slice(previewStart).filter(x=>x.endsWith('/product/products.html')).length,1);
  console.log('PASS 展开一级菜单只预取一个模板，点击后复用');
  const start = requests.length;
  const count = text => requests.slice(start).filter(name=>name.includes(text)).length;
  const views = {todo:43,mine:49,cc:8,overview:67};
  const approval = 'approval/approvals.html';
  // 阻塞 HTML 响应直到同页脚本已到服务器，避免按运行时长推断是否并行。
  const hold = holdResource('/merchant/'+approval);
  try {
    const script = page.waitForResponse(r=>r.url().endsWith('-approval-contracts.js'));
    const next = go(approval+'?view=todo');
    await Promise.all([hold.started,script]);
    assert.equal(await page.locator('#approvalHeadPanel').count(),0);
    hold.release();
    await next;
  } finally { hold.release(); }
  for (const [view,rows] of Object.entries(views)) {
    if (view!=='todo') await go(approval+'?view='+view);
    assert.equal(await page.locator('.content tbody tr').count(),rows);
    assert.equal(await page.locator('#approvalHeadPanel a[href*="business=air"]').count(),3);
  }
  assert.equal(count('/approval/approvals.html'),1);
  assert.equal(count('-air-'),0);
  for (const [key,text] of [['air','票务退改'],['airfunds','申请依据'],['airclose','票据类型']]) {
    await click('#approvalHeadPanel a[href$="business='+key+'"]');
    await page.waitForFunction(text=>document.querySelector('.content:not(.caesar-content-loading)')?.innerText.includes(text),text);
    await go(approval+'?view=todo');
  }
  assert.equal(count('/approval/approvals.html'),1);
  await go('air1/approval/approvals.html?business=airrecon');
  assert.match(await page.locator('.content').innerText(),/对账方/);
  console.log('PASS 页面和脚本并行下载，普通审批四种列表共用模板，航服2三项审批及航服1对账审批均可办理');

  const before = requests.length;
  await go('tour/schedules.html');
  assert.equal(await page.locator('.content tbody tr').count(),20);
  assert.ok(!requests.slice(before).some(file=>file.includes('-mice-')));
  await go('tour/schedules.html?mice=1');
  await page.locator('#mice-app.mice-activity-list tbody tr').first().waitFor();
  assert.equal(count('/tour/schedules.html'),1);
  await go('tour/schedules.html');
  assert.equal(await page.locator('#mice-app').count(),0);
  console.log('PASS 团期列表跳过会奖文件，同一地址进入项目团控并返回');

  const orders = 'air1/tour/air-orders.html', away = 'product/product-market.html';
  await go(orders);
  assert.equal(await page.locator('#air-orders-app tbody tr').count(),18);
  for(const file of ['air-import-flow-ui','air-documents-ui','air-customers-ui','qrcode-generator','jszip-'])assert.equal(count('-'+file),0,file);
  const daily = '[data-ati=open][data-id=daily]';
  failOnce = '-air-import-flow-ui.js';
  await click(daily);
  await page.locator('#ao-error').filter({hasText:'加载失败'}).waitFor();
  await click(daily);
  await dialog('导入BSP日报');
  await page.getByText('下一步：核对数据',{exact:true}).first().click();
  await dialog('确认导入');
  assert.equal(count('-air-import-flow-ui.js'),2);
  await go(away);
  await go(orders);
  const doc = holdResource('-air-documents-ui.js');
  try {
    const request = page.waitForRequest(r=>r.url().endsWith('-air-documents-ui.js'));
    await click('[data-ao=documents]');
    await request;
    await doc.started;
    await go(away);
    doc.release();
    await page.waitForFunction(()=>!document.querySelector('.caesar-content-loading'));
    assert.equal(await page.locator('[role=dialog]:visible').count(),0);
  } finally { doc.release(); }
  for(const [action,title] of [['documents','出票资料'],['issue','办理出票'],['start-change','核价与申请'],['collect-order','申请收款'],['work-base','新增客户条款']]) {
    await go(orders);
    await click('[data-ao="'+action+'"]');
    await dialog(title);
    await go(away);
  }
  await go(orders);
  const download = page.waitForEvent('download');
  await click('[data-ao=export-orders]');
  assert.match((await download).suggestedFilename(),/\.xlsx$/);
  await go('air1/tour/air-teams.html');
  assert.ok(await page.locator('#air-teams tbody tr').count()>0);
  await go('air1/finance/air-reconciliation.html');
  assert.ok(await page.locator('#air-reconciliation-app tbody tr').count()>0);
  for(const name of ['air-common','air-supply','air-client-data','air-order-source','air-document-data'])assert.equal(count('-'+name+'.js'),1,name);
  console.log('PASS 机票订单导入失败重试、预览、切页取消、资料、出票、退改、收款、客户条款、导出和跨菜单复用');

  await go('cruise/procurement-contracts.html');
  assert.equal(count('-cruise-closeout-ui.js'),0);
  await click('[data-cp=detail]');
  await dialog('采购合同详情');
  assert.equal(count('-cruise-closeout-ui.js'),1);
  await go('cruise/procurement-orders.html');
  await click('[data-ci=voyage-detail]');
  await dialog('采购合同溯源');
  await go('cruise/procurement-contracts.html?id=HT-YL-001');
  await dialog('HT-YL-001');
  console.log('PASS 邮轮合同首次查看详情才加载结算组件，航次和合同直达正常');

  const payments = 'finance/finance-payment-management.html';
  await go(payments);
  await page.frameLocator('[data-pm-frame=payments]').locator('[data-payment-no]').first().waitFor();
  assert.equal(count('/finance-payment-return.html'),0);
  await page.locator('[data-pm-tab=payments]').press('End');
  await page.waitForFunction(()=>document.querySelector('[data-pm-frame=returns]').contentDocument?.body?.innerText.trim());
  await page.locator('[data-pm-tab=returns]').press('Home');
  await page.locator('[data-pm-tab=returns]').click();
  assert.equal(count('/finance-payment-return.html'),1);
  await go(away);
  await go(payments+'?view=returns');
  assert.equal(await page.locator('[data-pm-frame=payments]').getAttribute('src'),null);
  assert.deepEqual(errors,[]);
  console.log('PASS 付款工作区只加载当前页，键盘切换、复用以及直接进入付款退回');
  await page.close();
}

(async () => {
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser = await chromium.launch({channel:'chrome',headless:true});
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    const base = 'http://127.0.0.1:' + server.address().port + '/merchant/';
    const ready = selector => page.locator('.content:not(.caesar-content-loading) ' + selector).first().waitFor();
    const menu = title => page.locator('a.nav-item[title="' + title + '"]');
    const count = text => requests.filter(name=>name.includes(text)).length;
    await page.goto(base+'air1/finance/air-bills.html');
    await ready('#air-bills tbody tr');
    await page.waitForFunction(()=>!!window.CruisePaymentReminders);
    const warm = page.waitForResponse(r=>r.url().endsWith('-air-reconciliation-view.js'));
    await menu('采购对账').hover();
    await warm;
    assert.equal(await page.evaluate(()=>!!window.AirReconSources),false);
    assert.ok(page.url().endsWith('air-bills.html'));
    await menu('采购对账').click();
    await ready('#air-reconciliation-app tbody tr');
    assert.equal(count('air-reconciliation.html'),1);
    assert.equal(count('-air-common.js'),1);
    assert.equal(count('-air-funds-model.js'),1);
    assert.equal(count('/vendor/'),0);
    assert.equal(await page.evaluate(()=>document.querySelector('[data-merchant-module]').nextElementSibling.hasAttribute('data-merchant-core')),true);
    await menu('客户对账').click();
    await ready('#air-bills tbody tr');
    const before = requests.length;
    await menu('采购对账').click();
    await ready('#air-reconciliation-app tbody tr');
    assert.deepEqual(requests.slice(before),[]);
    console.log('PASS 预取不执行业务脚本，首次进入复用公共脚本，重复切换无网络请求');

    const result = await page.evaluate(async()=>{
      const grid = [['航班','数量'],['CA123','45']];
      const csv = await AirOrdersExcel.readGrid(new File(['航班,数量\nCA123,45'],'订单.csv'));
      const noZip = !window.JSZip;
      const errors = await Promise.allSettled([1,2].map(()=>AirOrdersExcel.workbook([],null,grid)));
      const [a,b] = await Promise.all([1,2].map(()=>AirOrdersExcel.workbook([],null,grid)));
      const xlsx = await AirOrdersExcel.readGrid(new File([a],'订单.xlsx'));
      return {noZip, failed:errors.every(x=>x.status==='rejected'),same:JSON.stringify(csv)===JSON.stringify(xlsx),valid:b.size>0};
    });
    assert.deepEqual(result,{noZip:true,failed:true,same:true,valid:true});
    assert.equal(count('-jszip-'),2);
    assert.equal(count('-pdfjs-'),0);
    console.log('PASS CSV 不下载 Excel 组件，并发读写只请求一次，模拟 503 后可重试并读回表格');

    await page.goto(base+'member/behavior-tasks.html');
    assert.equal(count('-echarts-'),0);
    const chart = page.locator('[data-cx-action="behavior-chart"]').first();
    await chart.evaluate(button=>button.click());
    await page.locator('#cxBehaviorChart canvas').waitFor();
    await page.locator('#cxLayer [data-cx-action="close"]').first().click();
    await chart.evaluate(button=>button.click());
    await page.locator('#cxBehaviorChart canvas').waitFor();
    assert.equal(count('-echarts-'),1);
    assert.deepEqual(errors,[]);
    console.log('PASS 会员图表首次展示才加载，关闭重开复用同一组件');
    await checkMenuEntry(browser,base);
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
