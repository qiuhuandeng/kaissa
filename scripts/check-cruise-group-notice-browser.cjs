const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const base = new URL(process.env.CRUISE_NOTICE_URL || pathToFileURL(path.resolve(__dirname, '..') + '/'));
const voyage = 'HC-IDEAL-20261112';
const firstOrder = 'KS202407010018';
const secondOrder = 'KS202610240001';
const noticesUrl = order => new URL('client/order-detail.html?' + new URLSearchParams({ type: 'cruise', order }), base).href;
const groupUrl = new URL('merchant/cruise/service-groups.html?voyage=' + voyage, base).href;

async function run() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  context.setDefaultTimeout(8500);
  const errors = [];
  const checks = [];
  const check = (label, success) => { assert.ok(success, label); checks.push(label); console.log('✓ ' + label); };
  const newPage = async () => {
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    return page;
  };
  const page = await newPage();
  const client = await newPage();
  const drawer = page.locator('#cruiseGroupNoticeDrawer');
  const open = async team => {
    await page.locator('[data-cruise-notice-team="' + team + '"]').getByRole('button', { name: '出团通知' }).click();
    await drawer.waitFor();
  };
  const choose = async (name, data) => {
    await drawer.locator('input[type=file]').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(data) });
    await drawer.getByRole('button', { name: '上传附件' }).click();
    await drawer.getByRole('link', { name }).first().waitFor();
  };
  const close = async () => {
    await drawer.getByRole('button', { name: '关闭', exact: true }).first().click();
    await drawer.waitFor({ state: 'hidden' });
  };
  const verifyDownload = async (source, link, name, data) => {
    const waiting = source.waitForEvent('download');
    await link.click();
    const download = await waiting;
    return download.suggestedFilename() === name && await fs.readFile(await download.path(), 'utf8') === data;
  };

  try {
    await page.goto(groupUrl);
    await page.evaluate(() => {
      const rooms = CaesarCruiseRooms;
      const state = rooms.read();
      state.teams.find(team => team.id === 'T1').members = ['CRP-01', 'CRP-03'];
      state.teams.find(team => team.id === 'T2').members.push('CRP-02');
      rooms.write(state);
    });
    await page.reload();
    const tab = page.getByRole('tab', { name: '分团', exact: true });
    if (await tab.count() && await tab.getAttribute('aria-selected') !== 'true') await tab.click();
    await client.goto(noticesUrl(firstOrder));
    const inbox = client.locator('#clientCruiseGroupNotices');
    await inbox.waitFor();

    await open('T1');
    const publish = drawer.getByRole('button', { name: '推送至客户订单' });
    check('未上传真实文件时不可推送', await publish.isDisabled());
    const a = { name: 'A团通知.txt', body: 'A团 08:00 集合' };
    await choose(a.name, a.body);
    check('上传保存的附件可原样下载', await verifyDownload(page, drawer.getByRole('link', { name: a.name }), a.name, a.body));
    check('上传草稿不会提前进入客户订单', (await inbox.innerText()).includes('暂无已发布'));
    await publish.click();
    await inbox.getByRole('link', { name: /下载.*A团/ }).waitFor();
    check('按团推送后已打开的客户订单可下载真实通知', await verifyDownload(client, inbox.getByRole('link', { name: /下载.*A团/ }), a.name, a.body));
    check('客户仅见当前订单，未带入原北欧订单样例', !(await client.locator('main').innerText()).includes('北欧四国'));
    check('相同文件和名单不会重复推送', await drawer.getByRole('button', { name: '重新推送' }).isDisabled());
    await close();

    await open('T2');
    const b = { name: 'B团通知.txt', body: 'B团 09:30 集合' };
    await choose(b.name, b.body);
    await publish.click();
    await inbox.getByRole('link', { name: /下载.*B团/ }).waitFor();
    check('同一订单的两位游客分在两团时保留两组通知', await inbox.locator('a[download]').count() === 2);
    const other = await newPage();
    await other.goto(noticesUrl(secondOrder));
    await other.locator('#clientCruiseGroupNotices a').waitFor();
    check('其他订单仅见所属分团通知', await other.locator('#clientCruiseGroupNotices a').count() === 1 &&
      (await other.locator('#clientCruiseGroupNotices').innerText()).includes('B团通知.txt'));

    const revision = { name: 'B团更新通知.txt', body: 'B团集合改为 11:00' };
    await choose(revision.name, revision.body);
    check('新稿待推送时客户端仍可下载旧版', await verifyDownload(other, other.locator('#clientCruiseGroupNotices a'), b.name, b.body));
    await drawer.getByRole('button', { name: '重新推送' }).click();
    await other.locator('#clientCruiseGroupNotices [download="' + revision.name + '"]').waitFor();
    check('重新推送后客户下载替换文件且历史没有重复出现', await verifyDownload(other, other.locator('#clientCruiseGroupNotices a'), revision.name, revision.body));
    await close();

    await page.goto(new URL('merchant/tour/schedules-detail.html?type=cruise&scheduleNo=CZ20261112001&voyage=' + voyage + '&tab=files', base).href);
    const source = page.locator('#guestNoticePreparationRow');
    check('原邮轮出团准备汇总实际推送团数，并回到同航次分团', (await source.innerText()).includes('已推送 2 / 2 团') &&
      (await source.getByRole('link', { name: '查看分团通知' }).getAttribute('href')).includes(voyage));
    const original = await newPage();
    await original.goto(new URL('client/order-detail.html?order=KY20260718001', base).href);
    check('其他订单原详情不挂载邮轮通知', await original.locator('#clientCruiseGroupNotices').count() === 0 &&
      (await original.locator('.client-order-detail-product h2').innerText()).includes('北欧四国'));
    check('页面脚本无异常', errors.length === 0);
    console.log(JSON.stringify({ passed: checks.length, errors }));
  } finally { await browser.close(); }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
