const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const base = process.env.CAISSA_CRUISE_PROJECT_URL || pathToFileURL(path.resolve('merchant')+'/').href;
const report = 'data/settlement-reports.html?tab=voyages';
const cost = 'tour/fulfillment-cost.html';
const beijing = 'CZ20261112001', shanghai = 'CZ20261112002';

(async()=>{
  const browser = await chromium.launch({channel:'chrome',headless:true});
  const page = await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});
  const errors=[],checks=[];
  const go = url=>page.goto(base+url);
  const check = (label,value)=>{assert.ok(value,label);checks.push(label);console.log('✓ '+label);};
  const fields = page.locator('#settlementBasicInfo');
  const filter = page.locator('[data-cruise-profit] form');
  const rows = page.locator('[data-cc-results] .cc-section');
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(6000);

  async function projectMode(){
    await filter.getByRole('combobox',{name:'汇总维度'}).selectOption('project');
    await filter.getByRole('button',{name:'查询'}).click();
  }
  async function openSettlement(id){
    await page.evaluate(id=>ProjectSettlementPage.open(id,true),id);
    await page.locator('#settlementBasisDrawer.show').waitFor();
  }
  async function setProject(code,name){
    await fields.locator('[data-project-edit]').click();
    await fields.locator('[name=project-code]').fill(code);
    await fields.locator('[name=project-name]').fill(name);
    await fields.locator('[data-project-save]').click();
  }
  async function closeSettlement(){
    await page.locator('#settlementBasisDrawer .modal-close').click();
    await page.locator('#settlementBasisDrawer').waitFor({state:'hidden'});
  }

  try{
    await go(report);
    check('进入原业务毛利仍默认按航次查询',await filter.getByRole('combobox',{name:'汇总维度'}).inputValue()==='voyage'&&await rows.first().innerText().then(text=>text.includes('航次经营核对')));
    await filter.getByRole('combobox',{name:'汇总维度'}).selectOption('contract');
    await filter.getByRole('button',{name:'查询'}).click();
    const contract=await rows.first().locator('tbody tr').filter({hasText:'HT-YL-003'}).locator('td').allTextContents();
    check('采购合同汇总重复使用同一航次的两个团，按合同原币分摊合计80万',contract[1]==='上海凯撒 / CNY'&&contract[2]==='1'&&contract[3]==='2'&&contract[6].includes('800,000.00'));
    const [contractDownload]=await Promise.all([page.waitForEvent('download'),filter.getByRole('button',{name:'导出'}).click()]);
    const contractCsv=await fs.readFile(await contractDownload.path(),'utf8');
    check('按合同导出保留独立团号和本合同承担',contractDownload.suggestedFilename()==='邮轮采购合同汇总.csv'&&contractCsv.includes(beijing)&&contractCsv.includes(shanghai)&&contractCsv.includes('480,000.00')&&contractCsv.includes('320,000.00'));
    await projectMode();
    const project = await rows.first().locator('tbody tr').first().locator('td').allTextContents();
    check('同项目汇总两团，仅把上海已结的收入45万和成本32万纳入',project.slice(2).join('|')==='2|1|1|450,000.00|320,000.00|130,000.00');
    const details=await rows.nth(1).locator('tbody tr').allTextContents();
    check('项目明细保留京沪不同团号与结算状态',details.some(text=>text.includes(beijing)&&text.includes('成本复核中'))&&details.some(text=>text.includes(shanghai)&&text.includes('已结算')));

    await go(cost);
    await openSettlement(beijing);
    const original = await page.locator('#settlementSummaryRows').innerText();
    await setProject('MED-NEW-202612','海陆产品财务演练');
    check('从本团原总览调整管理报表项目，原单金额不变',await fields.locator('[data-cruise-project-value]').innerText().then(text=>text.includes('MED-NEW-202612'))&&original===await page.locator('#settlementSummaryRows').innerText());
    await closeSettlement();
    await openSettlement(shanghai);
    await setProject('MED-NEW-202612','不同的项目名');
    check('同项目编号对应不同名称时保留原归属',await fields.getByRole('alert').innerText().then(text=>text.includes('已有名称')));
    await fields.locator('[name=project-name]').fill('海陆产品财务演练');
    await fields.locator('[data-project-save]').click();
    await closeSettlement();
    await openSettlement('CZ20260912001');
    await page.locator('[data-settlement-doc-tab=prepay]').click();
    await page.locator('#cruiseSettlementPayment:visible').click();
    await page.locator('#paymentKeyword:visible').waitFor();
    check('原邮轮团内付款区带团号进入既有付款申请',await page.locator('#paymentKeyword').inputValue()==='CZ20260912001');

    await go(report);
    await projectMode();
    await filter.getByRole('combobox',{name:'报表项目'}).selectOption('MED-NEW-202612');
    await filter.getByRole('button',{name:'查询'}).click();
    const groupRows=await rows.nth(1).locator('tbody tr').allTextContents();
    check('重新打开报表保留改后的项目归属，筛出跨两地团期',groupRows.length===2&&groupRows.every(text=>text.includes('海陆产品财务演练')));
    const [download]=await Promise.all([page.waitForEvent('download'),filter.getByRole('button',{name:'导出'}).click()]);
    const csv=await fs.readFile(await download.path(),'utf8');
    check('项目 CSV 可复核本团状态与金额，待确认返点未参与计算',download.suggestedFilename()==='邮轮项目结算汇总.csv'&&csv.includes('130,000.00')&&csv.includes(beijing)&&csv.includes(shanghai)&&csv.includes('待财务确认'));
    const isolated=await page.evaluate(()=>{
      const project={code:'P',name:'隔离示例'},base={project,settlement:'已结算',costConfirmed:true,income:200,cost:90};
      return CruiseSettlementProjects.summarize([{...base,company:'A',currency:'CNY'},{...base,company:'A',currency:'USD'},{...base,company:'B',currency:'CNY'},{...base,company:'A',currency:'CNY',settlement:'待提交'}]);
    });
    check('同项目分公司、分币种列示，未结团计入团数但金额不重复',isolated.length===3&&isolated.every(row=>row.profit===110)&&isolated.find(row=>row.company==='A'&&row.currency==='CNY').groups.length===2);

    await page.setViewportSize({width:1024,height:850});
    check('窄屏横向滚动留在报表内',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.locator('[data-report-tab=tours]').click();
    check('原团期毛利页签保留且不显示邮轮项目条件',await page.locator('[data-settlement-report]').isVisible()&&!(await filter.isVisible()));
    await go(cost);
    await openSettlement('EU20260818001');
    check('其他类型团期保持原结算总览',await fields.locator('[data-cruise-project-value]').count()===0&&await page.locator('#settlementSummaryRows tr').count()>0);
    await closeSettlement();
    const demo='CZ-PROJ-ORDER-NEW';
    await page.evaluate(id=>{
      const source=CruiseCloseout.all().find(candidate=>candidate.kind==='contracts'&&candidate.contractId==='HT-YL-002'&&candidate.date==='2026-11-12'&&!candidate.legacy);
      const common={sourceNo:id,orderType:'邮轮',productName:'本团试算',customer:'本团试算',businessOwnership:{productCompany:source.company},
        salesSnapshot:{peopleCount:1},cruiseBookingDetails:{supply:{voyage:source.voyage}}};
      CruiseOrderMainflow.write({...common,orderNo:'CHECK-CRUISE-GROUP-A',orderStatus:'已确认',customerPayable:'¥11,300',received:'¥3,000',receivableCurrency:'CNY'});
      CruiseOrderMainflow.write({...common,orderNo:'CHECK-CRUISE-GROUP-B',orderStatus:'待确认',customerPayable:'¥50,000',receivableCurrency:'CNY'});
      CruiseCloseout.saveShares(source.key,CruiseCloseout.attach(source.key,CruiseCloseout.get(source.key),id).shares);
    },demo);
    await go(cost);
    await openSettlement(demo);
    const current=await page.locator('#settlementSummaryRows tr').filter({hasText:'订单应收'}).innerText();
    await page.locator('[data-settlement-doc-tab=orders]').click();
    const orders=await page.locator('#settlementOrderRows').innerText();
    check('邮轮团可核对真实已确认订单应收和已认款，待确认订单未纳入结算依据',current.includes('11,300')&&orders.includes('CHECK-CRUISE-GROUP-A')&&orders.includes('3,000')&&!orders.includes('CHECK-CRUISE-GROUP-B'));
    check('全部页无脚本异常',errors.length===0);
    console.log(JSON.stringify({passed:checks.length,errors}));
  }catch(error){console.error({url:page.url(),checks,errors});throw error;}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
