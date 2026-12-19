const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const out=process.env.AIR_EVIDENCE||fs.mkdtempSync(path.join(require('node:os').tmpdir(),'air-inventory-'));
fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true,args:['--allow-file-access-from-files']}),ctx=await b.newContext({viewport:{width:1440,height:1000}}),p=await ctx.newPage(),checks=[],errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(9000);await p.route(/^https?:\/\//,r=>process.argv[2]&&r.request().url().startsWith(process.argv[2])?r.continue():r.abort());
 await p.clock.setFixedTime(new Date('2026-10-19T12:00:00+08:00'));
 const url=new URL('merchant/tour/resource-procurement-inventory.html',process.argv[2]||pathToFileURL(process.cwd()+path.sep)).href;
 const go=async k=>{await p.goto(url+'?kind='+k);await p.waitForTimeout(350);};const act=(a,id)=>p.locator('[data-air="'+a+'"]'+(id!==undefined?'[data-id="'+id+'"]':'')).first().click();const fill=(k,v)=>p.locator('[data-field="'+k+'"]').fill(String(v)),sel=(k,v)=>p.locator('[data-field="'+k+'"]').selectOption(v);const pass=n=>{checks.push(n);console.log('PASS '+n);};const shot=n=>p.screenshot({path:path.join(out,n+'.png'),fullPage:true});const close=async()=>{await act('close');if(await p.locator('#air-confirm-overlay').isVisible())await act('confirm-yes');};
 try{
 await go('air');
 const charter=await p.evaluate(()=>window.caesarAirCharterEnabled);
 for(const type of charter?['系列位','单团位','包机位']:['系列位','单团位']){
  await act('create');
  assert.equal(await p.locator('[data-field=type] option[value="包机位"]').count(),charter?1:0);
  await sel('type',type);await sel('supplier',type==='包机位'?'海南航空':'北京华远航空服务');await sel('agreement',type==='包机位'?'HU-CH-2026-01':'BJ-JP-2026-02');if(type==='包机位'){
    assert.equal(await p.locator('[data-flight-key=flight]').first().inputValue(),'HU7995');
    await fill('charter','马累2027冬季第2航次');
    assert.equal(await p.locator('[name=internalBasis]').count(),0);
    assert.equal(await p.locator('[data-paykey=amount]').count(),2);
  }else{
    await p.locator('[data-rowkey=price]').fill('4000');await act('add-payment');
    await p.locator('[data-paykey=date]').fill('2026-12-01');await p.locator('[data-paykey=amount]').fill('20000');
  }
  await fill('evidence','采购确认书-'+type);
  await sel('preDept',type==='包机位'?'包机经营部':'日本产品部');await fill('preQty',10);await fill('preOwner','陈红');if(type!=='包机位')await sel('preProduct','JP');await act('save-submit');assert.ok(await p.locator('#air-overlay').isHidden());const id=await p.evaluate(()=>AirInventoryPage.records[0].id);await act('review',id);await act('confirm-stock',id);assert.equal(await p.evaluate(id=>AirInventoryPage.records.find(r=>r.id===id).allocations[0].qty,id),10);assert.equal(await p.evaluate(id=>AirInventoryPage.records.find(r=>r.id===id).payments[0].paid,id),0);await close();pass(type+'实际建档、付款计划、前置分配与确认入库');
 }
 await act('allocate','AIR-BLK-20260618-001');await sel('kind','外部分销');await sel('name','北京远行旅行社');await fill('qty',10);await act('allocate-save');let a=await p.evaluate(()=>AirInventoryPage.records.find(r=>r.id==='AIR-BLK-20260618-001').allocations.at(-1).id);await act('detail','AIR-BLK-20260618-001');await act('detail-tab','机位分配');await act('release',a);await fill('qty',11);await act('simple-save');assert.match(await p.locator('#air-error').innerText(),/不足/);await fill('qty',10);await act('simple-save');assert.equal(await p.evaluate(()=>AirInventory.stats(AirInventoryPage.records.find(r=>r.id==='AIR-BLK-20260618-001')).effective),80);assert.equal(await p.evaluate(()=>AirInventory.stats(AirInventoryPage.records.find(r=>r.id==='AIR-BLK-20260618-001')).available),20);await close();pass('外部分销分配、超额释放阻断及释放回库不减采购');
 // 建团后认领才扣量。拆分超额与跨公司仍由 air-inventory.test.cjs 校验。
 const bid='AIR-202';
 await act('allocate',bid);await fill('qty',20);await act('allocate-save');
 assert.equal(await p.evaluate(()=>AirInventory.stats(AirInventory.load().find(x=>x.id==='AIR-202')).available),20);
 await p.locator('[data-record="'+bid+'"] summary').click();await act('change',bid);await p.selectOption('[name=stage]','待确认');await fill('qty',10);await fill('reason','供应商调整');await act('simple-save');assert.match(await p.locator('#air-error').innerText(),/已分配/);await fill('qty',35);await act('simple-save');const cid=await p.evaluate(id=>AirInventoryPage.records.find(r=>r.id===id).changes.at(-1).id,bid);assert.equal(await p.evaluate(id=>AirInventoryPage.records.find(r=>r.id===id).qty,bid),40);await act('review-change',cid);await fill('evidence','供应商变更确认书 BG-001');await act('simple-save');assert.equal(await p.evaluate(id=>AirInventoryPage.records.find(r=>r.id===id).qty,bid),35);await act('detail-tab','付款安排');assert.match(await p.locator('#air-drawer-body').innerText(),/待财务复核/);await shot('purchase-change-payment-review');await close();pass('采购变更申请、确认生效与付款计划保护');
 await act('create');await fill('evidence','未保存的修改');await p.keyboard.press('Escape');assert.ok(await p.locator('#air-confirm-overlay').isVisible());await act('confirm-cancel');assert.equal(await p.locator('[data-field="evidence"]').inputValue(),'未保存的修改');await close();pass('Escape未保存确认、取消放弃保留内容');
 await act('tab','草稿');const draft=await p.evaluate(()=>AirInventoryPage.records.find(r=>r.status==='草稿').id);await act('detail',draft);await act('cancel-record',draft);await act('confirm-yes');await act('tab','已取消');assert.equal(await p.locator('#air-rows [data-air="detail"]').count(),1);assert.equal(await p.locator('#air-rows [data-air="edit"]').count(),0);pass('草稿取消保留记录并按主状态收敛操作');
 await p.setViewportSize({width:1024,height:900});await act('create');await p.waitForTimeout(400);await shot('drawer-shared-1024');assert.equal(await p.locator('.air-drawer').evaluate(el=>Math.round(el.getBoundingClientRect().right)),1024);await close();await p.setViewportSize({width:1440,height:1000});
 await go('cruise');await p.click('#openCreateContract');await p.waitForSelector('#cpDrawerTitle:visible');
 assert.equal(await p.locator('#air-inventory').count(),0);pass('邮轮合同原抽屉可打开');
 await go('train');await p.waitForURL('**/tour/schedules.html?type=train');assert.equal(await p.locator('#air-inventory').count(),0);pass('专列旧地址到团期管理');
 // File URL backcompat and menu uniqueness, pjax navigation should load the air branch.
 await p.goto(url+'?contractNo=AIR-BLK-20260618-001');await p.waitForSelector('#air-drawer-title');assert.ok(await p.locator('#air-overlay').isVisible());await close();const links=await p.locator('a.nav-item[data-title="机位管理"]').count();assert.equal(links,1);pass('旧采购编号链接可开详情且航空菜单唯一');
 assert.deepEqual(errors,[]);pass('补充场景页面脚本错误0');fs.writeFileSync(path.join(out,'browser-extra-checks.json'),JSON.stringify({passed:checks.length,checks,errors},null,2));
 }catch(e){await shot('extra-failure');fs.writeFileSync(path.join(out,'browser-extra-failure.json'),JSON.stringify({checks,errors,error:e.stack},null,2));throw e;}finally{await b.close();}
})();
