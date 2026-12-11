const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const base=process.env.CRUISE_REVIEW_URL||pathToFileURL(path.resolve('merchant')+'/').href;
const output=process.env.CRUISE_REVIEW_EVIDENCE||fs.mkdtempSync(path.join(os.tmpdir(),'caissa-voyage-review-'));
fs.mkdirSync(output,{recursive:true});

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const browserContext=await browser.newContext({viewport:{width:1440,height:1000}});
  const page=await browserContext.newPage();
  const errors=[],checks=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',error=>errors.push(error.message));
  const voyagePage='cruise/procurement-orders.html';
  const polar='HC-ANTARCTIC-20270120';
  const go=url=>page.goto(base+url);
  const action=(name,id)=>page.locator('[data-ci="'+name+'"]'+(id===undefined?'':'[data-id="'+id+'"]')+':visible').last().click();
  const field=name=>page.locator('[data-f="'+name+'"]:visible');
  const read=()=>page.evaluate(()=>CaesarCruiseInventory.read());
  const check=(name,condition)=>{assert.ok(condition,name);checks.push(name);console.log('✓ '+name);};
  const currentBody=()=>page.locator('.cvi-layer .crp-body').innerText();
  const shipment=async (contract,date,back)=>{
    await action('new-voyage');
    if(contract)await field('contractId').selectOption(contract);
    await field('date').fill(date);
    await field('back').fill(back);
  };
  const stockRow=(state,voyage,code)=>state.stocks.find(s=>s.voyage===voyage&&s.code===code);

  try {
    await go('dashboard.html');
    await page.locator('.nav-primary-item').filter({hasText:'邮轮'}).click();
    await page.locator('.nav-secondary-panel a').filter({hasText:'航次管理'}).click();
    await page.waitForURL('**/'+voyagePage);
    check('从真实邮轮菜单进入船方航次列表',await page.locator('[data-ci="new-voyage"]').isVisible());
    await go(voyagePage+'?view=orders');
    check('同页保留采购订单入口',await page.getByRole('button',{name:'新建采购订单',exact:true}).isVisible());
    await go(voyagePage);

    await shipment('HT-YL-001','2027-02-18','2027-02-25');
    check('切舱合同自动带入舱型及间数',await field('lines.0.code').inputValue()==='BA'&&await field('lines.0.quantity').inputValue()==='15');
    await field('lines.0.quantity').fill('12');
    await action('add-voyage-line');
    await field('lines.1.code').selectOption('OV');
    await field('lines.1.quantity').fill('2');
    await action('remove-voyage-line','0');
    await action('save-voyage');
    let state=await read(),cut=state.voyages.find(v=>v.date==='2027-02-18');
    check('切舱明细的增删及独立返航日期保存',cut?.contractId==='HT-YL-001'&&cut.back==='2027-02-25'&&stockRow(state,cut.id,'OV')?.total===2&&!stockRow(state,cut.id,'BA'));

    await shipment('HT-YL-004','2027-03-04','2027-03-10');
    check('未签包船合同可关联且没有自动分舱',await field('lines.0.code').count()===0);
    await action('add-voyage-line');
    await field('lines.0.code').selectOption('BA');
    await field('lines.0.quantity').fill('4');
    await action('save-voyage');
    state=await read();
    const packaged=state.voyages.find(v=>v.date==='2027-03-04');
    check('包船手工明细成为该航次舱位',packaged?.contractId==='HT-YL-004'&&stockRow(state,packaged.id,'BA')?.total===4);

    await shipment('','2027-02-24','2027-03-03');
    await action('add-voyage-line');
    await field('lines.0.code').selectOption('BA');
    await field('lines.0.quantity').fill('1');
    await action('save-voyage');
    const pre=(await read()).voyages.find(v=>v.date==='2027-02-24');
    check('未建合同可开排并登记一间预售舱',pre&&!pre.contractId&&stockRow(await read(),pre.id,'BA')?.total===1);
    await go(voyagePage+'?id='+pre.id);
    await page.locator('[data-detail-tab="关联产品"]').click();
    await action('attach-products');
    await page.locator('[data-product="BJ"]').check();
    await page.locator('[data-product="SH"]').check();
    check('关联产品时没有舱型分配、配额或参考间数',!/(关联舱型|配额|参考间数)/.test(await currentBody()));
    await action('save-products');
    check('同航次的北京、上海产品共用航次',((await read()).voyages.find(v=>v.id===pre.id).products).includes('BJ')&&((await read()).voyages.find(v=>v.id===pre.id).products).includes('SH'));

    // Establish a known approved demo fare to isolate the sales and capacity behavior.
    await page.evaluate(id=>{
      const M=CaesarCruiseInventory,s=M.read();
      const row=s.stocks.find(st=>st.voyage===id&&st.code==='BA');
      row.priceReady={'B2C零售价':true};
      M.write(s);
    },pre.id);
    const bookingLink=async product=>{
      const name=product==='BJ'?'理想号地中海西线8天·北京':'理想号地中海西线8天·上海';
      await go(voyagePage+'?id='+pre.id+'&tab=products');
      return page.locator('.cvi-layer tr').filter({hasText:name}).getByRole('link',{name:'销售预订',exact:true}).evaluate(link=>link.href);
    };
    const beijingLink=await bookingLink('BJ'),shanghaiLink=await bookingLink('SH');
    const shanghai=await browserContext.newPage();
    shanghai.on('pageerror',error=>errors.push(error.message));
    await Promise.all([page.goto(beijingLink),shanghai.goto(shanghaiLink)]);
    await Promise.all([page,shanghai].map(async booking=>{
      await booking.locator('.cruise-room-table').waitFor();
      await booking.locator('#orderProcessMode').selectOption('pending');
    }));
    await shanghai.locator('#orderProcessMode').selectOption('draft');
    await shanghai.locator('#createOrder').click();
    await shanghai.locator('[data-edit-booking-draft]').waitFor();
    check('保存草稿不占用舱位或报名人数',await shanghai.evaluate(id=>{
      const A=CaesarCruiseSalesSupply,c=A.context({voyage:id,product:'SH'});
      return A.allowance(c,'BA').available===1&&A.passengerLimits(c).registered===0;
    },pre.id));
    await shanghai.locator('[data-edit-booking-draft]').click();
    await shanghai.locator('#orderProcessMode').selectOption('pending');
    await page.locator('#createOrder').click();
    await page.locator('#createdTitle').waitFor({state:'visible'});
    const first=await page.locator('#createdOrderNo').innerText();
    check('未关联合同可下单，待确认立即占用舱位与报名名额',Boolean(first)&&/已占用航次舱位和本产品报名名额/.test(await page.locator('#createdText').innerText()));
    const blocked=shanghai.waitForEvent('dialog').then(async dialog=>{
      const message=dialog.message();
      await dialog.dismiss();
      return message;
    });
    await shanghai.locator('#createOrder').click();
    check('另一产品打开较早的页面也会在提交时校验最新共享余量',/共享舱位余量不足.*0 间/.test(await blocked)&&!(await shanghai.locator('#createdTitle').isVisible()));
    check('北京占用不消耗上海报名人数，余量不足时不生成订单',await page.evaluate(({id,first})=>{
      const A=CaesarCruiseSalesSupply,M=CaesarCruiseInventory,s=M.read();
      const usage=product=>A.passengerLimits(A.context({voyage:id,product})).registered;
      const positions=s.positions.filter(p=>p.stock===id+'|BA');
      return usage('BJ')>0&&usage('SH')===0&&positions.length===1&&positions[0].order===first&&positions[0].status==='订单占用';
    },{id:pre.id,first}));
    await shanghai.close();

    // Reproduce an existing oversold order for the historical manual-resolution path.
    const second='KSCZ-HISTORY-SH';
    await page.evaluate(({id,order})=>{
      const M=CaesarCruiseInventory,s=M.read();
      s.positions.push({id:'SD-' + (++s.serial),stock:id+'|BA',quantity:1,status:'待协调',kind:'待协调',order,customer:'历史上海订单',product:'SH',origin:'上海',channel:'B2C',created:Date.now(),demand:'BA',reason:'历史先售补舱订单',history:[]});
      M.write(s);
    },{id:pre.id,order:second});
    state=await read();
    const beforeLink=state.positions.filter(p=>p.stock===pre.id+'|BA');
    check('一间物理舱位与超量需求有独立结果',await page.evaluate(id=>{
      const M=CaesarCruiseInventory,s=M.read(),stock=s.stocks.find(x=>x.voyage===id&&x.code==='BA');
      const figures=M.count(s,stock);
      return figures.total===1&&figures.available===0&&figures.over===1;
    },pre.id));

    await go(voyagePage);
    await action('edit-voyage',pre.id);
    await field('contractId').selectOption('HT-YL-001');
    await action('save-voyage');
    await go(voyagePage+'?id='+pre.id);
    await page.locator('[data-detail-tab="采购合同溯源"]').click();
    check('反向关联后可回查原采购合同',await page.locator('a[href$="procurement-contracts.html?id=HT-YL-001"]:visible').count()>0);
    state=await read();
    check('补合同后保留原航次、明细及已登记订单数量',state.voyages.some(v=>v.id===pre.id&&v.contractId==='HT-YL-001')&&stockRow(state,pre.id,'BA').total===1&&state.positions.filter(p=>p.stock===pre.id+'|BA').length===beforeLink.length);
    await page.locator('[data-detail-tab="订单列表"]').click();
    check('航次详情可查到上海待协调订单',await currentBody().then(text=>text.includes(second)&&text.includes('待协调')));

    await go('product/product-schedules.html?type=cruise&cruiseProduct=BJ');
    await page.locator('[data-schedule-code="'+pre.id+'"] [data-adjust-schedule]').click();
    await page.locator('#cruiseRegistrationLimit').fill('20');
    await page.locator('#cruiseFlightLimit').fill('16');
    await page.locator('#cruisePassengerLimit button[value="save"]').click();
    const limits=await page.evaluate(id=>{
      const supply=CaesarCruiseSalesSupply;
      return [supply.passengerLimits(supply.context({voyage:id,product:'BJ'})),
        supply.passengerLimits(supply.context({voyage:id,product:'SH'}))];
    },pre.id);
    check('产品分别维护报名和机票人数，上海产品沿用自身设置',limits[0].registration===20&&limits[0].flights===16&&limits[1].registration===null&&limits[1].flights===null&&stockRow(await read(),pre.id,'BA').total===1);
    const passengerCheck=await page.evaluate(id=>{
      const supply=CaesarCruiseSalesSupply;
      const beijing=supply.context({voyage:id,product:'BJ'});
      const shanghai=supply.context({voyage:id,product:'SH'});
      return [supply.passengerIssues(beijing,17),supply.passengerIssues(beijing,21),supply.passengerIssues(shanghai,21)];
    },pre.id);
    check('报名和机票人数各自执行本产品限制',passengerCheck[0][0].includes('机票人数上限')&&passengerCheck[1][0].includes('报名上限')&&passengerCheck[2].length===0);

    await go('cruise/inventory-pools.html');
    const polarRows=(await read()).stocks.filter(st=>st.voyage===polar);
    check('南极示例十种舱型合计九十间并关联四种产品',polarRows.length===10&&polarRows.reduce((n,st)=>n+st.total,0)===90&&(await read()).voyages.find(v=>v.id===polar)?.products.length===4);
    check('共享库存仍显示同航次合计且没有旧分配字段',!/关联舱型|参考间数|配额/.test(await page.locator('#cruiseInventoryPage').innerText()));
    await action('pool-detail',polar);
    check('南极共享详情四个产品都使用十种舱型',await currentBody().then(text=>['北京出发','上海出发','广州出发','巴塔哥尼亚延伸'].every(name=>text.includes(name))&&(text.match(/10 种/g)||[]).length>=4));
    await go('cruise/inventory.html?id='+encodeURIComponent(pre.id+'|BA'));
    check('库存详情显示该舱型的缺口',/超售|待协调/.test(await currentBody()));
    await page.locator('[data-stock-tab="超售处理"]').click();
    await action('new-disposition');
    check('历史超售可登记退团、减人数、调其他航线或与船方协调加舱',(await field('way').locator('option').allTextContents()).join('/')==='退团/减人数/调其他航线/与船方协调加舱');
    await field('way').selectOption('调其他航线');
    await field('order').selectOption(second);
    await field('note').fill('已登记改航线协商');
    await action('save-disposition');
    const disposition=(await read()).dispositions.find(row=>row.order===second);
    check('登记处理后可追溯方式和订单且保留待协调数量',disposition?.way==='调其他航线'&&await currentBody().then(text=>text.includes('已登记改航线协商')&&text.includes(second)&&text.includes('待协调')));
    await page.screenshot({path:path.join(output,'shortage.png'),animations:'disabled'});
    await page.goto(beijingLink);
    await page.evaluate(id=>{
      const M=CaesarCruiseInventory,A=CaesarCruiseSalesSupply,s=M.read();
      const voyage=s.voyages.find(row=>row.id===id);
      M.saveVoyage({...voyage,lines:voyage.lines.map(line=>({...line,quantity:3}))});
      A.savePassengerLimits(id,'BJ',{registration:0,flights:null});
    },pre.id);
    await page.reload();
    await page.locator('#orderProcessMode').selectOption('pending');
    const capped=page.waitForEvent('dialog').then(async dialog=>{
      const message=dialog.message();
      await dialog.dismiss();
      return message;
    });
    await page.locator('#createOrder').click();
    check('仍有可用房间时只停止报名上限已满的产品',/本产品报名上限为 0 人/.test(await capped)&&await page.evaluate(id=>{
      const A=CaesarCruiseSalesSupply,c=A.context({voyage:id,product:'SH'});
      return A.allowance(c,'BA').available>0&&A.passengerIssues(c,1).length===0;
    },pre.id));
    for(const width of [1440,1024]){
      await page.setViewportSize({width,height:1000});
      await go('cruise/inventory.html');
      await page.locator('[data-filter="ship"]').selectOption('antarctic');
      await page.locator('[data-filter="code"]').selectOption('IA');
      await page.locator('[data-filter="start"]').fill('2027-01-20');
      await page.locator('[data-filter="end"]').fill('2027-01-20');
      await action('search');
      check(width+' 宽度可按船、舱型和日期筛选',await page.locator('[data-ci-row]').count()===1);
      check(width+' 宽度保持页面内滚动',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    check('浏览器脚本异常为零',errors.length===0);
    fs.writeFileSync(path.join(output,'browser.json'),JSON.stringify({checks,errors,passed:checks.length},null,2));
  }catch(error){
    await page.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});
    fs.writeFileSync(path.join(output,'failure.json'),JSON.stringify({checks,errors,error:error.stack,url:page.url()},null,2));
    throw error;
  }finally{
    await browser.close();
    console.log('Evidence:',output);
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
