const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const base = process.env.CRUISE_TEST_BASE || pathToFileURL(path.resolve('.') + '/').href;
const output = process.env.CAISSA_EVIDENCE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'caissa-cruise-groups-'));
fs.mkdirSync(output, { recursive: true });

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const checks = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(6000);
  const go = (file = 'service-groups', query = '') => page.goto(base + 'merchant/cruise/' + file + '.html' + query);
  const action = (name, id) => page.locator('[data-rm="' + name + '"]' + (id ? '[data-id="' + id + '"]' : '')).last();
  const check = (message, result) => {
    assert.ok(result, message);
    checks.push(message);
    console.log('✓ ' + message);
  };
  const currentTeams = () => page.evaluate(() => CaesarCruiseRooms.read().teams);
  const importState = file => page.locator('.crm-layer .crp-note').filter({ hasText: file }).first().waitFor();
  const workbook = async (grid, name) => {
    const bytes = await page.evaluate(async data => {
      const blob = await AirOrdersExcel.workbook([], null, data);
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    }, grid);
    return { name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(bytes) };
  };
  const upload = async file => {
    await page.locator('#crmTourFile').setInputFiles(file);
    await importState(typeof file === 'string' ? path.basename(file) : file.name);
  };

  try {
    await go();
    check('邮轮分组只开放分团与分领队，分团以 Excel 为主入口', await page.locator('#cruiseRoomPage [data-tab]').allTextContents().then(tabs => tabs.join('/') === '分团/分领队')
      && await page.locator('a[href*="lifeboat-groups"],a[href*="dining-assignments"]').count() === 0 && await action('new-team').count() === 0);

    await page.locator('#crmSchedule').selectOption('CZ20261112001');
    const pending = page.waitForEvent('download');
    await action('group-export').click();
    const filename = path.join(output, '分团模板.xlsx');
    await (await pending).saveAs(filename);
    await action('tour-import').click();
    check('右侧导入抽屉带入已有名单并区分文件来源', await page.locator('.crm-layer [role=dialog]').isVisible()
      && await action('save-tour-import').isEnabled() && (await page.locator('.crm-layer').innerText()).includes('尚未读取文件'));
    const beforeFile = JSON.stringify(await currentTeams());
    await action('save-tour-import').click();
    check('未读取文件时只核对已有分团，保存来源不变', JSON.stringify(await currentTeams()) === beforeFile
      && (await page.locator('.crm-toast').innerText()) === '当前分团已核对');
    await action('tour-import').click();

    const real = fs.readFileSync(filename);
    const grid = await page.evaluate(async bytes => AirOrdersExcel.readGrid(new File([new Uint8Array(bytes)], '分团模板.xlsx')), [...real]);
    check('团期筛选下仍导出该航次全量游客，XLSX 含订单、人名及所属团期', grid.length === 8
      && new Set(grid.slice(1).map(row => row[2])).size === 2 && grid[0].join() === '订单号,客人姓名,团期编号,客人编号');
    await upload(filename);
    check('未在 Excel 加两列时指出缺失列', await action('save-tour-import').isDisabled()
      && (await page.locator('.crm-layer [role=alert]').innerText()).includes('分团名称、每团最大人数'));

    const complete = [
      [...grid[0], '分团名称', '每团最大人数'],
      ...grid.slice(1).map((row, index) => [...row, index === 0 || index === 3 ? '海陆 A 团' : '海陆 B 团', index === 0 || index === 3 ? 4 : 10])
    ];
    const capacityFailed = complete.map(row => [...row]);
    capacityFailed[1][5] = 1;
    capacityFailed[4][5] = 1;
    const before = JSON.stringify(await currentTeams());
    await upload(await workbook(capacityFailed, '超限分团.xlsx'));
    check('预览明确标出超限团名、人数、上限及超出数，且原安排不变', await action('save-tour-import').isDisabled()
      && await page.locator('.crm-layer tr').filter({ hasText: '海陆 A 团' }).filter({ hasText: '超出 1 人' }).count() === 3
      && JSON.stringify(await currentTeams()) === before);

    const mismatch = complete.map(row => [...row]);
    mismatch[1][1] = '别的客人';
    mismatch[2][0] = mismatch[3][0];
    mismatch[5][5] = 5;
    await upload(await workbook(mismatch, '匹配异常.xlsx'));
    check('同名凭订单及客人匹配，改名或错单将拒绝，组内上限不一致另有提示', await action('save-tour-import').isDisabled()
      && (await page.locator('.crm-layer').innerText()).includes('订单号与客人姓名未匹配')
      && (await page.locator('.crm-layer').innerText()).includes('同一分团的每团最大人数不一致'));

    const repeated = complete.slice(0, -1).concat([complete[1]]);
    await upload(await workbook(repeated, '重复游客.xlsx'));
    check('同一人重复或从全量名单遗漏时不可保存', await action('save-tour-import').isDisabled()
      && (await page.locator('.crm-layer').innerText()).includes('同一客人重复')
      && (await page.locator('.crm-layer').innerText()).includes('表格遗漏 1 位游客'));

    check('同一订单两位同名游客保留编号后能分别匹配', await page.evaluate(() => {
      const state = CaesarCruiseRooms.seed();
      state.people.find(guest => guest.id === 'CRP-02').name = state.people.find(guest => guest.id === 'CRP-01').name;
      const voyage = CaesarCruiseRooms.V;
      const snapshot = CaesarCruiseGroupImport.roster(state, voyage);
      const grid = CaesarCruiseGroupImport.currentGroups(state, voyage, snapshot.rows);
      const withId = CaesarCruiseGroupImport.preview(snapshot, grid);
      const withoutId = CaesarCruiseGroupImport.preview(snapshot, grid.map(row => row.filter((_, column) => column !== 3)));
      return withId.rows.every(row => !row.issues.length) && withoutId.rows[0].issues.some(issue => issue.includes('同名客人'));
    }));

    await upload(await workbook(complete, '修正分团.xlsx'));
    await action('save-tour-import').click();
    await page.locator('.crm-layer').waitFor({ state: 'detached' });
    const after = await currentTeams();
    const a = after.find(team => team.name === '海陆 A 团');
    const b = after.find(team => team.name === '海陆 B 团');
    check('修正后一次确认两团，并允许同一订单的两个人分到不同团', a.members.join() === 'CRP-01,CRP-04'
      && b.members.includes('CRP-02') && a.capacity === 4 && b.capacity === 10);
    check('分团导入保持分领队记录', after.find(team => team.id === 'L1').members.includes('CRP-01'));

    await action('tour-import').click();
    await upload(await workbook(complete, '相同分团设置.xlsx'));
    await action('save-tour-import').click();
    check('相同分团重传沿用小组编号，出团通知关联可延续', (await currentTeams()).find(team => team.name === a.name).id === a.id);
    await action('tour-members', a.id).click();
    await action('move-tour', 'CRP-01').click();
    await page.locator('[data-field=tourTarget]').selectOption(b.id);
    await action('save-tour-move').click();
    const adjusted = await currentTeams();
    check('名单内逐人调团，原团及目标团只变更所选游客', adjusted.find(team => team.id === a.id).members.join() === 'CRP-04'
      && adjusted.find(team => team.id === b.id).members.includes('CRP-01'));

    await page.locator('[data-tab=leader]').click();
    await page.locator('#crmSchedule').selectOption('');
    await page.locator('[data-group-view=pending]').click();
    await action('assign-pending', 'CRP-04').click();
    await page.locator('[data-field=teamTarget]').selectOption('L1');
    await action('save-team').click();
    check('分领队保留原待分配抽屉及已分配客人', (await currentTeams()).find(team => team.id === 'L1').members.includes('CRP-04')
      && (await currentTeams()).find(team => team.id === a.id).members.join() === 'CRP-04');

    await page.evaluate(() => {
      localStorage.setItem('caesarOrderFinanceEvents', JSON.stringify({ orders: {
        'CS-待补名单': {
          orderNo: 'CS-待补名单', orderStatus: '已确认', sourceNo: 'CZ20261112001',
          cruiseBookingDetails: { supply: { voyage: 'HC-IDEAL-20261112' }, rooms: [{ spec: '阳台 BA', rooms: [{ people: [{ name: '齐名' }, { name: '' }] }] }] }
        }
      } }));
    });
    await page.locator('[data-tab=tour]').click();
    await action('tour-import').click();
    check('已确认订单仍有未填姓名则阻止进入文件导入', await page.locator('#crmTitle').innerText() === '航次名单待补'
      && (await page.locator('.crm-layer').innerText()).includes('CS-待补名单 · 1 位游客缺少姓名') && await page.locator('#crmTourFile').count() === 0);
    await action('close').click();

    await page.evaluate(() => {
      const state = CaesarCruiseRooms.read();
      const source = CaesarCruiseFulfillment.sources(state, CaesarCruiseRooms.V).find(order => order.no === 'CS-待补名单');
      CaesarCruiseFulfillment.accept(state, source);
      state.people.find(guest => guest.id === 'P-CS-待补名单-0-1').name = '在名单页补齐';
      CaesarCruiseRooms.write(state);
    });
    await action('tour-import').click();
    check('在航次名单补齐姓名即解除阻止，订单草存姓名不会覆盖', await page.locator('#crmTourFile').isVisible()
      && (await page.locator('.crm-layer').innerText()).includes('在名单页补齐'));
    await action('close').click();

    await go('dining-assignments', '?voyage=HC-GLORY-20261119');
    await page.waitForURL('**/service-groups.html?*');
    check('旧分组链接回到新入口并保留航次', await page.locator('#crmVoyage').inputValue() === 'HC-GLORY-20261119');
    await action('tour-import').click();
    check('换航次后预览不混入其他航次名单', (await page.locator('.crm-layer').innerText()).includes('周伟')
      && !(await page.locator('.crm-layer').innerText()).includes('在名单页补齐'));
    check('未分团客人等待业务填写分团，预览不自动编组', await action('save-tour-import').isDisabled()
      && (await page.locator('.crm-layer').innerText()).includes('请填写分团名称'));
    await page.setViewportSize({ width: 1024, height: 900 });
    check('1024 宽度下预览可读，页面无横向溢出', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth
      && document.querySelector('.crm-layer .crp-body').scrollWidth <= document.querySelector('.crm-layer .crp-body').clientWidth));
    check('本次浏览器未发现页面异常', errors.length === 0);
    fs.writeFileSync(path.join(output, 'browser.json'), JSON.stringify({ passed: checks.length, checks, errors }, null, 2));
    console.log(output);
  } catch (error) {
    await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true });
    console.error({ output, errors, url: page.url() });
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
