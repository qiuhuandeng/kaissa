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
const server = http.createServer((req,res) => {
  const name = decodeURIComponent(new URL(req.url,'http://local/').pathname);
  if (name === '/favicon.ico') return res.writeHead(204).end();
  const file = path.resolve(root,'.'+name);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  requests.push(name);
  if (failZip && name.includes('-jszip-')) {
    failZip = false;
    return res.writeHead(503).end();
  }
  const mime = {'.css':'text/css','.js':'application/javascript','.html':'text/html','.svg':'image/svg+xml'};
  res.writeHead(200,{'Content-Type':mime[path.extname(file)] || 'application/octet-stream','Cache-Control':policy(name)});
  fs.createReadStream(file).pipe(res);
});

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
    await page.goto(base+'finance/air-bills.html');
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
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
