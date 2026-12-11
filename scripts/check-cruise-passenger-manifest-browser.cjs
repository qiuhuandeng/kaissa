const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
const JSZip = require('../shared/vendor/jszip-3.10.1.min.js');

const base = process.env.CAISSA_PASSENGER_TEST_URL || pathToFileURL(path.resolve('merchant')+'/').href;
const voyage = 'HC-IDEAL-20261112', beijing = 'CZ20261112001', shanghai = 'CZ20261112002';
const manifest = `cruise/passenger-manifests.html?voyage=${voyage}`;
const firstPassport = {name:'北京护照.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n测试附件北京')};
const secondPassport = {name:'上海护照.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n测试附件上海')};

async function readDownload(page,action){
  const [download] = await Promise.all([page.waitForEvent('download'),action.click()]);
  const zip = await JSZip.loadAsync(await fs.readFile(await download.path()));
  const names = Object.keys(zip.files);
  return {title:download.suggestedFilename(),names,bytes:await Promise.all(names.map(name=>zip.file(name).async('nodebuffer')))};
}

(async()=>{
  const browser = await chromium.launch({channel:'chrome',headless:true});
  const page = await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true});
  const errors=[],checks=[];
  const go = url=>page.goto(base+url);
  const check = (label,value)=>{assert.ok(value,label);checks.push(label);console.log('✓ '+label);};
  const row = name=>page.locator('.crp-table tbody tr').filter({hasText:name}).first();
  page.setDefaultTimeout(6500);
  page.on('pageerror',error=>errors.push(error.message));
  try{
    const product=encodeURIComponent('理想号地中海西线8天·北京');
    await go(`sales/booking.html?type=cruise&from=quote&product=${product}&voyage=${voyage}&cruiseProduct=BJ&scheduleNo=${beijing}&date=2026-11-12`);
    await page.locator('#cruiseLeadPassenger').fill('名单验收客人');
    await page.locator('#orderRemark').fill('抵港后需与家人确认集合');
    await page.locator('#createOrder').click();
    await page.locator('#createdTitle:visible').waitFor();
    const order = await page.locator('#createdOrderNo').innerText();
    await go(`sales/orders-detail.html?type=cruise&orderNo=${order}&tab=travelers`);
    await page.locator('[data-cruise-roster-action=open]').click();
    const guest=page.locator('[data-cruise-guest]').first();
    await guest.locator('[name=visaType]').selectOption('自备签');
    await guest.locator('[name=passport]').fill('TEST0123456');
    await guest.locator('[name=passportFile]').setInputFiles(firstPassport);
    await guest.locator('[data-cruise-guest-preference][value=远离电梯]').check();
    await guest.locator('[name=preferenceText]').fill('避开儿童活动层');
    await page.locator('#saveTravelerDetail').click();
    await page.locator('#travelerDrawer.show').waitFor({state:'hidden'});
    const saved = await page.evaluate(order=>{
      const store=JSON.parse(localStorage.caesarOrderFinanceEvents);
      const value=store.orders[order];
      // 本脚本核对名单承接，沿用已确认订单作为接收前置资料。
      value.orderStatus='已确认';
      localStorage.caesarOrderFinanceEvents=JSON.stringify(store);
      return {remark:value.cruiseOrderRemark,guest:value.cruiseBookingDetails.rooms[0].rooms[0].people[0]};
    },order);
    check('销售建单备注、游客偏好与护照分开保存', saved.remark==='抵港后需与家人确认集合'&&saved.guest.preferences.includes('远离电梯')&&saved.guest.preferenceText==='避开儿童活动层'&&saved.guest.passportFile.name===firstPassport.name);

    await go(manifest);
    await page.getByRole('button',{name:'接收订单',exact:true}).click();
    await page.locator(`[data-rm=receive-order][data-id="${order}"]`).click();
    await page.getByRole('button',{name:'关闭',exact:true}).last().click();
    const central=await row('名单验收客人').innerText();
    check('集中名单按客人编号带出订单备注、偏好与护照状态',central.includes('P-'+order+'-0-0')&&central.includes('远离电梯、避开儿童活动层')&&central.includes(saved.remark)&&central.includes('护照已上传'));
    await row('名单验收客人').getByRole('button',{name:'资料',exact:true}).click();
    check('客人资料有原护照下载与可回查的自定义偏好',await page.locator(`a[download="${firstPassport.name}"]`).count()===1&&await page.locator('[data-field=preferenceText]').inputValue()==='避开儿童活动层');
    await page.locator('[data-field=preferenceText]').fill('避开泳池层');
    await page.locator('[data-rm=save-person]').click();
    await page.locator('.crp-drawer').waitFor({state:'hidden'});
    await go(`sales/orders-detail.html?type=cruise&orderNo=${order}&tab=travelers`);
    await page.locator('[data-cruise-roster-action=open]').click();
    check('销售补充资料时保留计调在集中名单维护的偏好',await page.locator('[name=preferenceText]').first().inputValue()==='避开泳池层');
    await go(manifest);

    await row('刘洋').getByRole('button',{name:'资料',exact:true}).click();
    await page.locator('#crmPassportFile').setInputFiles(secondPassport);
    await page.locator('[data-field=preferenceText]').fill('同行需要邻近房间');
    await page.locator('[data-rm=save-person]').click();
    await page.locator('.crp-drawer').waitFor({state:'hidden'});
    check('计调在集中客人资料补传护照和自定义偏好',/同行需要邻近房间[\s\S]*护照已上传/.test(await row('刘洋').innerText()));
    if(process.env.CAISSA_PASSENGER_SCREENSHOT)await page.screenshot({path:process.env.CAISSA_PASSENGER_SCREENSHOT});

    await page.locator('#crmQuery').fill('刘洋');
    await page.getByRole('button',{name:'搜索',exact:true}).click();
    const all=await readDownload(page,page.getByRole('button',{name:'下载护照',exact:true}));
    check('航次护照 ZIP 包含所有团期的实际附件，独立于关键词',all.names.length===2&&all.bytes.some(value=>value.equals(firstPassport.buffer))&&all.bytes.some(value=>value.equals(secondPassport.buffer)));

    await page.locator('#crmSchedule').selectOption(shanghai);
    const onlyShanghai=await readDownload(page,page.getByRole('button',{name:'下载护照',exact:true}));
    check('选择团期后只下载该团期，ZIP 内容与上传一致',onlyShanghai.title.startsWith(shanghai)&&onlyShanghai.names.length===1&&onlyShanghai.bytes[0].equals(secondPassport.buffer));

    await page.locator('#crmShip').selectOption('glory');
    await page.locator('#crmQuery').fill('');
    await page.getByRole('button',{name:'搜索',exact:true}).click();
    const scoped=await page.locator('.crp-table tbody').innerText();
    check('按邮轮汇总过滤航次和游客',scoped.includes('吴芳')&&!scoped.includes('刘洋')&&await page.locator('#crmVoyage').inputValue()==='');
    await page.getByRole('button',{name:'下载护照',exact:true}).click();
    await page.getByRole('status').filter({hasText:'暂无已上传的护照'}).waitFor();
    check('没有上传的护照时给出明确结果',true);

    await go(`tour/schedules-detail.html?type=cruise&scheduleNo=${beijing}&voyage=${voyage}&tab=roster`);
    await page.locator('#tab-roster').getByRole('button',{name:'导出',exact:true}).click();
    const onlyBeijing=await readDownload(page,page.getByRole('button',{name:'下载本团护照',exact:true}));
    check('原团期报名名单可直接下载本团护照',onlyBeijing.title.startsWith(beijing)&&onlyBeijing.names.length===1&&onlyBeijing.bytes[0].equals(firstPassport.buffer));

    await go('tour/schedules-detail.html?type=train&tab=roster');
    check('非邮轮团期保留原导出动作',await page.locator('[data-cf-export=passports]').count()===0&&await page.locator('[data-roster-export]').count()>0);
    check('浏览器页面异常为零',errors.length===0);
    console.log(JSON.stringify({passed:checks.length,errors}));
  }catch(error){
    console.error({url:page.url(),errors});
    throw error;
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
