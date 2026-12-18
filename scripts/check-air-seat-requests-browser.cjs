// 从项目根目录执行，可传入 HTTP 预览根地址。AIR_EVIDENCE 指定验收截图目录。
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const base=new URL('merchant/tour/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 p.setDefaultTimeout(4000);
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e);});
 const go=async file=>{await p.goto(new URL(file,base).href);assert.deepEqual(errors,[]);};
 const click=selector=>p.locator(selector).first().click();
 const air=(act,id)=>click('[data-air="'+act+'"]'+(id?'[data-id="'+id+'"]':''));
 const shot=async name=>{
   if(!process.env.AIR_EVIDENCE)return;
   fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
   await p.waitForTimeout(450);
   await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png')});
 };
 const inventory='resource-procurement-inventory.html?kind=air';
 const check=()=>p.evaluate(()=>{
   const M=AirInventory,r=M.load().find(r=>r.requestId);
   return {...M.stats(r),departments:r.allocations.filter(a=>a.kind==='部门额度').map(a=>[a.name,M.free(r,a.id)]),payment:r.payments.map(x=>x.amount),status:r.status};
 });
 try{
  await go('../product/products.html');
  assert.equal(await p.locator('.dropdown-item[data-seat-request]').count(),0);
  await go(inventory);
  assert.equal(await p.locator('[data-air=history],a.nav-item[href*="air-seat-requests"]').count(),0);
  assert.equal(await p.evaluate(()=>AirSeatRequests.load().length),0);
  await shot('01-inventory');
  // 模拟升级前已经保存的申请，验证旧地址及未完成的业务仍可处理。
  const old=await p.evaluate(()=>{
    const q=AirSeatRequests,r=q.create(q.defaults()),open=q.create(q.defaults('JP'));
    q.submit([r],'旧受理凭证');q.reply(r,q.replyDefaults(r));q.save([r,open]);return r.id;
  });
  await go('air-seat-requests.html?id='+old);await p.waitForSelector('[name=keep]');
  await go('../product/products.html');
  await click('.product-route-plan-cell a[data-seat-request=EU]');
  await p.waitForSelector('[name=keep]');assert.equal(await p.inputValue('[name=keep]'),'80');
  await p.fill('[name=keep]','60');await air('history-result');
  await p.waitForSelector('[data-air=confirm-stock]');
  const contract=await p.evaluate(()=>AirInventory.load()[0].id);
  assert.equal((await check()).original,60);
  await air('history',old);assert.equal(await p.locator('[data-air=history-result]').count(),0);
  await air('history-stop',old);await air('confirm-yes');assert.match(await p.innerText('#air-drawer-body'),/已办结/);
  await click('#air-drawer-body [data-air=detail]');
  assert.equal((await check()).status,'待确认');assert.deepEqual((await check()).payment,[18000,30000,144000]);
  await air('confirm-stock');await air('close');
  console.log('旧单批 80 留 60 只转一次，候补结束不影响采购，保留原三笔付款计划');
  for(const [name,qty] of [['欧洲一部',40],['欧洲二部',20]]){
    await air('allocate',contract);
    await p.selectOption('[name=name]',name);await p.fill('[name=qty]',String(qty));await air('allocate-save');
  }
  await air('detail',contract);await air('detail-tab','机位分配');
  const group=await p.locator('a[href^="schedules-detail"]').first().getAttribute('href');
  await click('a[href^="schedules-detail"]');await click('#scheduleAirSeats [data-claim]');
  await p.fill('#seatClaimDrawer input','31');await click('[data-confirm-seat]');
  assert.match(await p.innerText('#seatClaimDrawer [role=alert]'),/上限/);
  await p.fill('#seatClaimDrawer input','30');await click('[data-confirm-seat]');
  assert.match(await p.innerText('#scheduleAirSeats'),/10 席/);
  assert.equal(await p.locator('#scheduleAirSeats [data-claim]').count(),0);await shot('03-schedule');
  const after=await check();
  assert.deepEqual(after.departments,[['欧洲一部',10],['欧洲二部',20]]);
  assert.deepEqual([after.available,after.claimed,after.occupied,after.issued],[0,30,0,0]);
  await click('#scheduleAirSeats a[href*="contractNo="]');
  await p.waitForSelector('[data-air=proxy]');await shot('04-allocations');
  await air('proxy');await air('close');assert.equal((await check()).claimed,30);
  await air('proxy');await p.setInputFiles('[name=proof]',{name:'境外授权.pdf',mimeType:'application/pdf',buffer:Buffer.from('demo')});
  await air('proxy-save');assert.match(await p.innerText('#air-drawer-body'),/境外授权.pdf/);
  assert.equal((await check()).claimed,50);await p.locator('#air-drawer-body').evaluate(el=>el.scrollTop=el.scrollHeight);
  await shot('05-proxy');
  const child=await p.evaluate(()=>AirInventory.load()[0].allocations.find(x=>x.claim?.proxy).id);
  await air('release',child);await p.fill('[name=qty]','20');await air('simple-save');
  assert.deepEqual(await check(),after);
  console.log('分配 40+20，认领 30，代办 20 后释放回部门，公共 0、一部 10、二部 20，订单占用与出票各 0');
  await air('close');
  await p.check('[data-select="'+contract+'"]');await click('.air-list-bulk summary');await air('groups');
  await air('group-start');const frame=p.frameLocator('.air-schedule-builder-host iframe');
  await frame.locator('#batchNextStep').click();await frame.locator('#batchNextStep').click();
  await p.waitForFunction(()=>AirInventory.load()[0].groups?.length);
  const created=await p.evaluate(()=>AirInventory.load()[0].groups[0]);
  assert.deepEqual(await check(),after);assert.equal(created.department,'欧洲一部');
  assert.ok(!group.includes(created.no));console.log('原抽屉创建筹备团，额度保持不变',created.no,created.qty);
  await go(inventory+'&contractNo='+contract+'&view=allocation');
  await click('a[href*="'+created.no+'"]');await p.waitForSelector('[data-claim]');
  assert.match(await p.innerText('#scheduleAirSeats'),new RegExp(created.no));
  await go('../product/products.html');await click('.product-route-plan-cell a[href*="view=payments"]');
  await p.waitForSelector('[data-air=payment]');assert.match(await p.innerText('#air-drawer-body'),/18,000.00/);
  await air('payment',contract);await p.waitForURL(/air-funds\.html/);
  assert.equal(new URL(p.url()).searchParams.get('source'),'INVENTORY:'+contract+':0');
  console.log('产品端一押提醒回原采购，按原节点进入财务付款申请');
  await go(inventory);
  const original='AIR-202',stats=()=>p.evaluate(()=>AirInventory.stats(AirInventory.load().find(x=>x.id==='AIR-202')));
  for(const result of ['已拒绝','已撤回','已确认']){
    await click('tr[data-record=AIR-202] summary');await air('return',original);
    await p.selectOption('[name=stage]','待确认');assert.equal(await p.locator('[name=evidence]').isVisible(),false);await p.fill('[name=qty]','40');await air('simple-save');
    const reserved=await stats();assert.deepEqual([reserved.effective,reserved.pendingReturn,reserved.available],[40,40,0]);
    await air('close');await air('allocate',original);await p.fill('[name=qty]','1');await air('allocate-save');
    assert.match(await p.innerText('#air-error'),/超出/);assert.equal((await stats()).allocated,0);
    await air('close');if(await p.locator('#air-confirm-overlay').isVisible())await air('confirm-yes');
    await air('detail',original);await air('detail-tab','变更记录');await air('review-change');
    await p.selectOption('[name=outcome]',result);
    if(result==='已确认')await p.fill('[name=loss]','0');
    await air('simple-save');
    const resolved=await stats();assert.equal(resolved.available,result==='已确认'?0:40);
    assert.equal(resolved.effective,resolved.available);
    if(result==='已确认'){
      assert.match(await p.innerText('#air-drawer-body'),/0\.00 CNY/);await shot('06-returns');
    }
    await air('close');
  }
  console.log('待退 40 再分 1 被拒绝，拒绝、撤回分别恢复 40，确认后有效数为 0 并保留零损失');
  await air('create');await p.waitForSelector('#air-preview');await p.selectOption('[name=preDept]','日本产品部');
  await p.fill('[name=preQty]','10');await air('save-submit');
  await p.waitForSelector('#air-overlay',{state:'hidden'});
  const direct=await p.evaluate(()=>AirInventory.load()[0].id);await air('review',direct);await air('confirm-stock');
  assert.equal(await p.evaluate(()=>AirInventory.stats(AirInventory.load()[0]).available),20);
  await air('close');await air('import');await air('inventory-import-next');await air('inventory-import-apply');
  assert.match(await p.innerText('#air-drawer-body'),/导入结果/);await air('inventory-import-finish');
  console.log('直接采购 30 预分 10，入库余 20，原 Excel 抽屉无文件直接核对并查看结果');
  await go('schedules-detail.html?type=group&tab=resource&scheduleNo=EU20260715001');
  assert.match(await p.innerText('#scheduleAirSupply'),/HF20261017001/);
  assert.match(await p.innerText('#resourceRows'),/CA937/);
  for(const selector of ['#scheduleAirSupply','.traffic-resource-summary','#resourceRows','#openTrafficTicket'])assert.ok(await p.locator(selector).isVisible());
  assert.equal(await p.locator('#tab-resource > [hidden]').count(),0);
  await shot('07-traffic');
  await click('#openTrafficTicket');await p.waitForSelector('#trafficTicketDrawer.show');
  assert.match(await p.innerText('#trafficTicketDrawer'),/KS202607030025/);
  await p.locator('#trafficTicketDrawer [data-ticket-no]').first().fill('DEMO-OTHER-01');
  await click('#saveTrafficTicket');
  assert.match(await p.innerText('#trafficTicketRows'),/DEMO-OTHER-01/);
  assert.doesNotMatch(await p.innerText('#scheduleAirSupply'),/DEMO-OTHER-01/);
  await click('#successModal [data-close-success]');
  await click('[data-seat-inventory]');await p.waitForSelector('[name=groupNo]');
  assert.equal(await p.inputValue('[name=groupNo]'),'EU20260715001');
  assert.equal(await p.inputValue('[name=route]'),'CA937 / CA938');
  const capacity=Number(await p.inputValue('[name=qty]'));
  await p.fill('[name=qty]',String(capacity+1));await air('save-submit');assert.match(await p.innerText('#air-error'),/名额/);
  await p.fill('[name=qty]',String(capacity-1));await p.locator('[name=qty]').blur();
  assert.ok(await p.locator('#air-error').isHidden());
  await shot('02-single');
  await air('save-submit');await p.waitForSelector('#air-overlay',{state:'hidden'});
  const single=await p.evaluate(()=>AirInventory.load()[0].id);
  await air('review',single);assert.match(await p.innerText('#air-drawer-body'),/单团位/);
  await air('confirm-stock');await air('close');
  assert.equal(await p.evaluate(()=>AirInventory.load()[0].allocations.length),1);
  assert.equal(await p.evaluate(()=>AirInventory.load()[0].allocations[0].qty),capacity-1);
  await go('schedules-detail.html?type=group&tab=resource&scheduleNo=EU20260715001');
  assert.match(await p.innerText('#scheduleAirSeats'),new RegExp(single));
  assert.match(await p.innerText('#scheduleAirSupply'),/HF20261017001/);
  assert.match(await p.innerText('#resourceRows'),/CA937/);
  for(const [type,text] of [['train',/专列包铺/],['cruise',/邮轮包舱/]]){
    await go('schedules-detail.html?type='+type+'&tab=resource');
    assert.match(await p.innerText('#resourceRows'),text);assert.equal(await p.locator('#scheduleAirSeats').count(),0);
    await click('#openTrafficTicket');await p.waitForSelector('#trafficTicketDrawer.show');
    await go('resource-procurement-inventory.html?kind='+type);assert.equal(await p.locator('#air-inventory').count(),0);
  }
  console.log('原团供票与其他交通并存，单团采购至原团待认领，专列、邮轮保留确认与采购入口');
  await go('air-seat-requests.html?new=JP');await p.waitForSelector('[name=requestDepartment]');
  assert.equal(await p.inputValue('[name=requestDepartment]'),'日本产品部');
  await air('close');
  await go(inventory);await air('history');await air('history',await p.evaluate(()=>AirSeatRequests.load()[1].id));
  await air('history-create');await p.fill('[data-rowkey=qty]','12');await air('save-submit');
  await p.waitForSelector('#air-overlay',{state:'hidden'});
  assert.equal(await p.evaluate(()=>AirSeatRequests.load()[1].directPurchase===AirInventory.load()[0].id),true);
  await go(inventory);await air('create');
  await p.selectOption('[name=requestDepartment]','日本产品部');await p.fill('[name=requestOwner]','陈红');
  await p.fill('[name=internalBasis]','产品确认书JP-60');await p.fill('[name=evidence]','CA-60');
  await p.fill('[data-rowkey=date]','2027-05-05');await p.fill('[data-rowkey=returnDate]','2027-05-11');
  await p.fill('[data-rowkey=qty]','60');await p.fill('[name=preQty]','40');await p.selectOption('[name=preDept]','日本产品部');
  await air('save-submit');await p.waitForSelector('#air-overlay',{state:'hidden'});
  const id=await p.evaluate(()=>AirInventory.load()[0].id);
  await air('review',id);assert.match(await p.innerText('#air-drawer-body'),/产品确认书JP-60/);await shot('08-confirmed');
  await air('confirm-stock');await air('close');
  const read=()=>p.evaluate(()=>{const M=AirInventory,r=M.load()[0];return {...M.stats(r),last:r.returns.at(-1),review:r.paymentReview};});
  assert.equal((await read()).available,20);
  const more=async a=>{await click('tr[data-record="'+id+'"] summary');await air(a,id);};
  await more('return');await p.fill('[name=qty]','5');await p.fill('[name=evidence]','退位回执 TW05');await shot('09-return');
  await air('simple-save');const result=await read();
  assert.deepEqual([result.effective,result.pendingReturn,result.available,result.last.loss,result.last.evidence],[55,0,15,null,'退位回执 TW05']);
  await air('confirm-loss');await p.fill('[name=loss]','0');await air('simple-save');assert.equal((await read()).last.loss,0);
  await air('close');await more('change');await p.fill('[name=qty]','62');await air('simple-save');
  assert.deepEqual([(await read()).effective,(await read()).review],[57,true]);
  await air('close');await more('change');await p.selectOption('[name=stage]','待确认');await air('simple-save');
  await air('review-change');await p.selectOption('[name=outcome]','已拒绝');await air('simple-save');
  assert.equal((await read()).effective,57);await air('close');
  await p.fill('#air-keyword','产品确认书JP-60');await air('search');assert.equal(await p.locator('tr[data-record]').count(),1);
  for(const width of [1440,1024,768]){
    await p.setViewportSize({width,height:930});await p.waitForTimeout(150);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'页面横向溢出 '+width);
  }
  console.log('直接采购 60，预分 40，已退 5 待定损再补零，变更至 62 有效 57，拒绝变更不改数。三种宽度无页面横向滚动');
  if(base.protocol!=='file:'){
    // 仅为测试增加同团混合交通场景，直接使用原页面的专列、邮轮资源与名单。
    const original=fs.readFileSync(path.resolve('merchant/tour/schedules-detail.html'),'utf8');
    const mixed=original.replace('      applyInboundScheduleFacts();',`
      for(const typeKey of ['train','cruise']){
        activeDetailConfig.trafficResources.push(...trafficResourceData({typeKey}));
        activeDetailConfig.trafficTickets.push(...trafficTicketData({typeKey}));
      }
      applyInboundScheduleFacts();`);
    await p.route('**/schedules-detail.html?**',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:mixed}),{times:1});
    await p.setViewportSize({width:1440,height:960});
    await go('schedules-detail.html?type=group&tab=resource&scheduleNo=EU20260715001');
    assert.match(await p.innerText('#scheduleAirSupply'),/HF20261017001/);
    const traffic=await p.innerText('#resourceRows');
    for(const text of ['专列包铺','邮轮包舱','CA937'])assert.ok(traffic.includes(text),text);
    await click('#openTrafficTicket');
    const tickets=await p.innerText('#trafficTicketDrawer');
    for(const text of ['软卧下铺','阳台舱','经济舱G舱座位'])assert.ok(tickets.includes(text),text);
    console.log('混合交通测试数据下，同团航服订单、原机位、列车卧铺与邮轮舱房同时可查，原确认抽屉保留三种交通');
  }
  assert.deepEqual(errors,[]);
 }catch(e){
  console.log('停留页面',p.url(),(await p.innerText('body')).slice(-500));
  await p.screenshot({path:path.join(require('os').tmpdir(),'air05-error.png')});throw e;
 }finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
