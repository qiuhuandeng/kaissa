const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const {chromium} = require('playwright');

const base = process.env.CRUISE_INTERNAL_PRICE_URL || pathToFileURL(path.resolve('.')+'/').href;
const voyage = 'HC-IDEAL-20261112', schedule = 'CZ20261112001';
const booking = 'merchant/sales/booking.html?'+new URLSearchParams({type:'cruise',from:'quote',voyage,
  product:'理想号地中海西线8天·北京',cruiseProduct:'BJ',scheduleNo:schedule,date:'2026-11-12'});
const priceUrl = 'merchant/cruise/inventory.html?action=price&voyage='+voyage;
const store = '软件园门店', distributor = '北京远行国际代理中心';

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:940}}), page=await context.newPage();
  const errors=[],checks=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(7000);
  const go=url=>page.goto(base+url), action=name=>page.locator(`[data-ci="${name}"]`).last();
  const field=name=>page.locator(`[data-f="${name}"]`);
  const check=(label,value)=>{assert.ok(value,label);checks.push(label);console.log('✓ '+label);};
  const order=no=>page.evaluate(no=>JSON.parse(localStorage.caesarOrderFinanceEvents).orders[no],no);
  async function editor(){await go(priceUrl);await action('settlement-prices').click();}
  async function configure({audience='store',target='',adult,single=1000,start='2025-01-01',end='',rebateRate,rebateBasis}){
    await field('audience').selectOption(audience);
    if(target){await field('specific').check();await field('target').fill(target);}
    await field('start').fill(start);
    await field('end').fill(end);
    for(const [key,amount] of Object.entries({adult,singleSettlement:single,thirdAdult:4000,thirdChild:3000,fourthAdult:2000,fourthChild:0})){
      if(await field('rates.'+key).count())await field('rates.'+key).fill(String(amount));
    }
    if(rebateRate!=null)await field('rebateRate').fill(String(rebateRate));
    if(rebateBasis)await field('rebateBasis').selectOption(rebateBasis);
    await field('reason').fill('演示结算价审批');
    await action('submit-settlement-price').click();
    return page.evaluate(()=>CaesarCruiseInventory.read().priceRequests[0]);
  }
  async function approve(request,verify=false){
    await go('merchant/approval/approvals.html?view=todo&approvalNo='+encodeURIComponent(request.approvalNo));
    await page.locator('#approvalSubmitBtn').waitFor({state:'visible'});
    if(verify)check('统一审批显示适用对象、日期、成人和单房差结算价',
      /门店默认[\s\S]*2025-01-01[\s\S]*9000[\s\S]*1000/.test(await page.locator('body').innerText()));
    await page.locator('#approvalOpinion').fill('已核对结算对象与有效期');
    await page.locator('#approvalSubmitBtn').click();
  }
  async function createOrder(options=''){
    await go(booking+options);
    await page.locator('#cruiseLeadPassenger').fill('结算测试客人');
    await page.locator('[data-cruise-remove-person][data-person="1"]').first().click();
    await page.locator('#createOrder').click();
    await page.locator('#createdTitle:visible').waitFor();
    return page.locator('#createdOrderNo').innerText();
  }
  try{
    await editor();
    const initial = await page.evaluate(v=>CaesarCruiseInventory.read().stocks.find(row=>row.voyage===v&&row.code==='BA').prices,voyage);
    await action('price-detail').click();
    const [publicFile] = await Promise.all([page.waitForEvent('download'),action('export-prices').click()]);
    const publicCsv=await fs.readFile(await publicFile.path(),'utf8');
    check('外卖价仅按舱型列出且不含内部或旧税费字段',publicFile.suggestedFilename().includes('外卖价')&&
      publicCsv.split('\r\n').filter(row=>row.startsWith('"'+voyage+'","BA"')).length===1&&!/结算价|价格渠道|税费方式|燃油费/.test(publicCsv));
    await action('settlement-prices').click();
    const defaultRule=await configure({adult:9000});
    check('待审批结算价尚未写入舱型规则',await page.evaluate(id=>!(CaesarCruiseInventory.read().stocks.find(row=>row.id===id).settlementRules||[]).length,defaultRule.rows[0].stock));
    await approve(defaultRule,true);
    await editor();
    check('审批后默认价可在原航次抽屉核对',/门店默认[\s\S]*9,000/.test(await page.locator('.cvi-layer').innerText()));
    await configure({target:store,adult:8700,single:800,rebateRate:10});
    check('返点设置要求明确扣除基数',/选择返点扣除基数/.test(await page.locator('.crp-error').innerText()));
    await field('rebateBasis').selectOption('all');
    await action('submit-settlement-price').click();
    await approve(await page.evaluate(()=>CaesarCruiseInventory.read().priceRequests[0]));
    await editor();
    await approve(await configure({audience:'channel',adult:8400,single:700}));
    await editor();
    await approve(await configure({audience:'channel',target:distributor,adult:8250,single:600}));
    await editor();
    await approve(await configure({target:'观音山门店',adult:8100,single:500,start:'2025-01-01',end:'2025-01-31'}));
    await editor();
    const [download] = await Promise.all([page.waitForEvent('download'),action('export-settlement-prices').click()]);
    check('结算价导出沿用原航次抽屉并包含批准返点',download.suggestedFilename().includes('门店与渠道结算价')&&/"10","船票、单房差及附加费"/.test(await fs.readFile(await download.path(),'utf8')));
    await configure({adult:1234});
    check('同一对象重叠的生效时间不能提交',/有效期重叠/.test(await page.locator('.crp-error').innerText()));
    check('结算价审批没有修改原对客销售报价',await page.evaluate(({id,initial})=>JSON.stringify(CaesarCruiseInventory.read().stocks.find(row=>row.id===id).prices)===JSON.stringify(initial),{id:defaultRule.rows[0].stock,initial}));
    const a=await createOrder();
    const original=await order(a),fare=original.cruiseBookingDetails.internalSettlement.fares[0];
    check('新单保存具体门店专价、单房差及审批依据',fare.rule.target===store&&fare.rule.rates.adult===8700&&fare.rule.rates.singleSettlement===800&&fare.rule.request);
    await go('merchant/sales/orders-detail.html?type=cruise&orderNo='+a+'&tab=receivable');
    check('下单即显示按批准口径扣返点的内部结算',/8,550\.00/.test(await page.locator('#cruiseOrderServices').innerText()));
    const fallback=(await order(await createOrder('&loginStore='+encodeURIComponent('观音山门店')))).cruiseBookingDetails.internalSettlement.fares[0];
    check('过期门店专价回到门店默认价',fallback.rule.target===''&&fallback.rule.rates.adult===9000);
    const channelOrder=await order(await createOrder('&loginStore='+encodeURIComponent('文灶门店')+'&loginChannel='+encodeURIComponent('分销')));
    const channel=channelOrder.cruiseBookingDetails.internalSettlement.fares[0];
    check('指定渠道取精确分销商结算价',channel.rule.target===distributor&&channel.rule.rates.adult===8250&&!channel.conflict);
    check('分销和门店的订单同用公开外卖价',channelOrder.amountValue===original.amountValue);
    const competing=(await order(await createOrder('&loginChannel='+encodeURIComponent('分销')))).cruiseBookingDetails.internalSettlement.fares[0];
    check('门店与渠道专价冲突时保留提示依据并采用渠道默认价',competing.conflict&&competing.rule.target===''&&competing.rule.rates.adult===8400);
    await go(booking);
    await page.evaluate(id=>CaesarCruiseScheduleAddons.saveAddon(id,{name:'接机结算验收',salePrice:300,settlementPrice:200}),schedule);
    await go('merchant/sales/orders-detail.html?type=cruise&orderNo='+a+'&tab=travelers');
    await page.locator('[data-cruise-roster-action=open]').click();
    await page.locator('[data-cruise-roster-choice]').first().check();
    await page.locator('#saveTravelerDetail').click();
    await page.locator('#travelerDrawer.show').waitFor({state:'hidden'});
    await page.locator('[data-tab=receivable]').first().click();
    check('上名单后结算即时包含附加费返点与单房差',/8,730\.00/.test(await page.locator('#cruiseOrderServices').innerText())&&
      await page.evaluate(a=>{const quote=CruiseOrderServices.settlement(CruiseOrderMainflow.get(a));return quote.gross===9700&&quote.rebate===970&&quote.total===8730;},a));
    check('对客应收沿原外卖价增加，内部结算没有改写成交金额',(await order(a)).amountValue===original.amountValue+300);
    await page.evaluate(no=>{
      CruiseOrderMainflow.conditions(no,{supply:'已确认',reference:'船方核舱记录',confirmationMode:'无需先付款',signingMode:'按付款节点'});
      CruiseOrderMainflow.confirm(no);
    },a);
    await go('merchant/finance/finance-channel-settlement.html');
    await page.getByRole('link',{name:'邮轮订单结算',exact:true}).click();
    await page.locator('#cruiseChannelKeyword').fill(a);
    await page.locator('#cruiseChannelFilters').getByRole('button',{name:'搜索'}).click();
    check('已确认订单在渠道结算明细列出返点前、返点和公司到手',/9,700\.00[\s\S]*970\.00[\s\S]*8,730\.00[\s\S]*可结算/.test(await page.locator('#cruiseChannelRows').innerText()));
    const [settlementFile] = await Promise.all([page.waitForEvent('download'),page.locator('#exportCruiseChannel').click()]);
    check('结算导表金额可核对且含返点依据',/"9700","970","8730","10% · 船票、单房差及附加费/.test(await fs.readFile(await settlementFile.path(),'utf8')));
    await editor();
    const editStore=await page.evaluate(({id,store})=>CaesarCruiseInventory.read().stocks.find(row=>row.id===id).settlementRules.find(rule=>rule.target===store).id,
      {id:defaultRule.rows[0].stock,store});
    await page.locator(`[data-ci="settlement-price-edit"][data-id="${editStore}"]`).click();
    await field('rates.adult').fill('8650');
    await field('reason').fill('复核更新门店专价');
    await action('submit-settlement-price').click();
    await approve(await page.evaluate(()=>CaesarCruiseInventory.read().priceRequests[0]));
    check('新政策批准后原订单仍保留前次成交费率',(await order(a)).cruiseBookingDetails.internalSettlement.fares[0].rule.rates.adult===8700&&
      (await order(await createOrder())).cruiseBookingDetails.internalSettlement.fares[0].rule.rates.adult===8650);
    await go('client/order-detail.html?type=cruise&orderNo='+a);
    check('客户订单没有内部结算金额',!/(本单结算金额|9,700\.00|8,730\.00|成人结算价)/.test(await page.locator('body').innerText()));
    await go('merchant/sales/booking.html?type=train');
    check('非邮轮原有预订保持原入口',await page.locator('#cruiseLeadPassengerField').isHidden());
    check('页面脚本无异常',errors.length===0);
    console.log(JSON.stringify({passed:checks.length,errors}));
  }catch(error){console.error({url:page.url(),errors});throw error;}
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
