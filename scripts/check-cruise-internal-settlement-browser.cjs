const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const M = require('../shared/cruise-internal-settlement.js');

const base = process.env.CAISSA_CRUISE_INTERNAL_TEST_URL || pathToFileURL(path.resolve('merchant') + '/').href;

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  const page = await browser.newPage({viewport:{width:1360,height:900}});
  const errors = [];
  const results = [];
  const check = (name,condition) => {assert.ok(condition,name); results.push(name); console.log('✓ ' + name);};
  const app = page.locator('.ics-scope');
  const action = name => app.locator('button[value="' + name + '"]');
  const at = name => page.waitForURL('**/' + name + '.html?**');
  const go = url => page.goto(base + url);
  const appText = () => app.innerText();
  const record = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)),M.KEY);
  const sourceLink = root => root.getByRole('link',{name:'公司间对账',exact:true});
  page.setDefaultTimeout(7000);
  page.on('pageerror',error=>errors.push(error.stack || error.message));
  try {
    await go('tour/fulfillment-cost.html?scheduleNo=' + M.source.schedule);
    const panel = page.locator('[data-settlement-doc-panel=cost]');
    await panel.waitFor();
    check('原团期结算成本明细含独立确认过的示例成本及来源',/青岛接送与地面服务[\s\S]*20,000/.test(await panel.locator('#settlementCostRows').innerText()));
    await sourceLink(panel).click();
    await at('finance-intercompany-reconciliation');
    check('对账沿原公司间对账入口打开，未确认时无付款入口',page.url().includes('finance-intercompany-reconciliation.html') &&
      (await appText()).includes(M.source.schedule) && await app.getByRole('link',{name:'进入付款申请',exact:true}).count() === 0);
    await action('confirm').click();
    check('山东确认后，青岛仍待确认',await action('confirm').count()===0 && /青岛分（演示）[\s\S]*待确认/.test(await appText()));
    await app.locator('[name=workCompany]').selectOption(M.source.payee);
    await app.locator('[name=workRole]').selectOption('销售');
    await action('confirm').click();
    await app.getByRole('link',{name:'查看本公司应收',exact:true}).click();
    await at('finance-receivable');
    check('青岛以销售工作视角查看同编号内部应收，双方确认才生成独立单据',page.url().includes('finance-receivable.html') &&
      (await appText()).includes('YS-IC-CRU-20261112-001') && await app.locator('[name=workRole]').inputValue() === '销售' &&
      await app.getByRole('link',{name:'进入付款申请',exact:true}).count() === 0);
    await app.locator('[name=workCompany]').selectOption(M.source.payer);
    await at('finance-payable');
    await app.getByRole('link',{name:'进入付款申请',exact:true}).click();
    await at('finance-payment-apply');
    check('山东切回本公司应付，实际造单仍在原付款申请页',page.url().includes('finance-payment-apply.html') &&
      (await appText()).includes('YF-IC-CRU-20261112-001'));
    await app.locator('[name=workRole]').selectOption('计调');
    await app.locator('[name=amount]').fill('22000');
    await action('request').click();
    check('超过应付款余额不能提交',/超过本单可申请/.test(await appText()) && !(await record()).payments.length);
    await app.locator('[name=amount]').fill('12000');
    await action('request').click();
    check('部分申请保留待复核，申请不改变已付', (await record()).payments[0].amount===1200000 && !(await record()).payments[0].approved &&
      (await appText()).includes('¥8,000.00'));
    await action('approve').click();
    await app.getByRole('link',{name:'FK-IC-CRU-20261112-001',exact:true}).click();
    await at('finance-payment');
    await app.locator('[name=reference]').fill('TEST-SD-BANK-01');
    await action('pay').click();
    check('付款执行使用回单，青岛的实际已收仍为零',page.url().includes('finance-payment.html') &&
      (await record()).payments[0].bankReference==='TEST-SD-BANK-01' && !(await record()).payments[0].receiptReference);
    await app.locator('[name=workCompany]').selectOption(M.source.payee);
    await at('finance-receivable');
    await app.getByRole('link',{name:'进入到账认款',exact:true}).click();
    await at('finance-matching');
    check('青岛认款收到对方同一笔待匹配付款及回单',page.url().includes('finance-matching.html') &&
      /TEST-SD-BANK-01[\s\S]*¥12,000\.00[\s\S]*待认款/.test(await appText()));
    await app.locator('[name=reference]').fill('TEST-QD-RECEIPT-01');
    await action('receive').click();
    check('认款后两边剩余 8000，同一笔付款不再显示认款按钮',/¥8,000\.00/.test(await appText()) && await action('receive').count()===0 &&
      (await record()).payments[0].receiptReference==='TEST-QD-RECEIPT-01');
    await app.locator('[name=workCompany]').selectOption(M.source.payer);
    await at('finance-payable');
    await app.getByRole('link',{name:'进入付款申请',exact:true}).click();
    await at('finance-payment-apply');
    await action('request').click();
    await action('approve').click();
    await app.getByRole('link',{name:'FK-IC-CRU-20261112-002',exact:true}).click();
    await at('finance-payment');
    await app.locator('[name=reference]').fill('TEST-SD-BANK-02');
    await action('pay').click();
    await app.locator('[name=workCompany]').selectOption(M.source.payee);
    await at('finance-receivable');
    await app.getByRole('link',{name:'进入到账认款',exact:true}).click();
    await at('finance-matching');
    await app.locator('[name=reference]').fill('TEST-QD-RECEIPT-01');
    await action('receive').click();
    check('第二笔付款不能复用首笔到账流水',/到账流水已认领/.test(await appText()) && !(await record()).payments[1].receiptReference);
    await app.locator('[name=reference]').fill('TEST-QD-RECEIPT-02');
    await action('receive').click();
    check('第二笔到账，原关系完整结清',M.ledger(await record()).payerBalance===0 && M.ledger(await record()).payeeBalance===0);
    await app.getByRole('link',{name:'查看来源团期',exact:true}).click();
    await at('fulfillment-cost');
    check('原团期据实际两笔付款显示已付 2 万、未付 0',/已付 ¥20,000[\s\S]*未付 ¥0/.test(await page.locator('#settlementCostRows').innerText()));
    await go('finance/finance-payment.html');
    check('普通付款入口保留原有页结构和数据',await app.count()===0 && await page.locator('.finance-payment-list-surface').isVisible());
    await go('finance/finance-intercompany-reconciliation.html');
    check('普通公司间对账仍使用原列表，邮轮场景零页面异常',await app.count()===0 && await page.locator('#icRows').isVisible() && errors.length===0);
    console.log(JSON.stringify({checked:results.length, errors}));
  } catch (error) {
    console.error({url:page.url(),errors});
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
