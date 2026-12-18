const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'/Users/qiu/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const out=process.env.AIR_EVIDENCE||fs.mkdtempSync(path.join(require('node:os').tmpdir(),'air-inventory-'));
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--allow-file-access-from-files']}),ctx=await b.newContext({viewport:{width:1440,height:1000},acceptDownloads:true}),p=await ctx.newPage(),errors=[],checks=[];
 p.setDefaultTimeout(7000);p.on('pageerror',e=>errors.push(e.message));await p.route(/^https?:\/\//,r=>process.argv[2]&&r.request().url().startsWith(process.argv[2])?r.continue():r.abort());
 const base=new URL('merchant/tour/resource-procurement-inventory.html',process.argv[2]||pathToFileURL(process.cwd()+path.sep)).href;
 const go=async kind=>{await p.goto(base+'?kind='+kind);await p.waitForTimeout(300);};
 const act=(a,id)=>p.locator('[data-air="'+a+'"]'+(id!==undefined?'[data-id="'+id+'"]':'')).first().click();
 const field=(name,v)=>p.locator('[data-field="'+name+'"]').fill(String(v)),sel=(name,v)=>p.locator('[data-field="'+name+'"]').selectOption(v);
 const pass=name=>{checks.push(name);console.log('PASS '+name);};
 const shot=async name=>{await p.screenshot({path:path.join(out,name+'.png'),fullPage:true});};
 const close=async()=>{await act('close');if(await p.locator('#air-confirm-overlay').isVisible())await act('confirm-yes');};
 try{
 await go('air');
 assert.equal(await p.locator('tr[data-record]').count(),await p.evaluate(()=>AirInventoryPage.records.length));
 assert.equal(await p.locator('a.nav-item[data-title="机位管理"]').count(),1);
 assert.equal(await p.locator('a.nav-item[data-title="机位申请"]').count(),0);await shot('list-1440');
 await act('create');await shot('create-1440');await sel('agreement','');
 await p.fill('[data-rowkey=price]','');await act('save-draft');
 await act('submit',await p.evaluate(()=>AirInventoryPage.records[0].id));assert.match(await p.innerText('#air-error'),/协议|单价/);
 await close();pass('可留草稿，缺项仍在原采购核对');
 await act('create');await field('evidence','CA供应确认书-2027');await field('internalBasis','产品确认20期');
 await p.fill('#air-generate-start','2027-01-15');await p.fill('#air-generate-count','20');await act('generate');
 assert.equal(await p.locator('[data-preview-select]').count(),20);await act('save-submit');
 await p.fill('#air-keyword','产品确认20期');await act('search');await act('tab','待确认');
 const ids=await p.evaluate(()=>AirInventory.load().filter(x=>x.internalBasis==='产品确认20期'&&x.status==='待确认').map(x=>x.id));
 assert.equal(ids.length,20);
 for(const id of ids){await act('review',id);await act('confirm-stock',id);await close();}
 await act('tab','执行中');await p.check('#air-select-all');await act('next');await p.check('#air-select-all');
 await p.locator('.air-list-bulk summary').click();await act('groups');
 const frame=p.frameLocator('.air-schedule-builder-host iframe');
 await frame.locator('#batchNextStep').click();await frame.locator('#batchNextStep').click();
 await p.waitForFunction(()=>AirInventory.load().filter(r=>r.internalBasis==='产品确认20期'&&r.groups?.length===1).length===20);
 assert.ok(await p.evaluate(()=>AirInventory.load().filter(r=>r.internalBasis==='产品确认20期').every(r=>AirInventory.stats(r).available===30)));
 pass('生成并入库 20 航期，跨页建 20 团，团期未认领时尚未扣量');
 await go('air');
 await act('reset');await act('tab','全部');await p.locator('#air-keyword').fill('AIR-BLK-20260618-001');await act('search');await act('allocate','AIR-BLK-20260618-001');await sel('parent','D1');await sel('name','日本产品部');await field('qty',21);await act('allocate-save');assert.match(await p.locator('#air-error').innerText(),/超出/);await field('qty',10);await act('allocate-save');assert.equal(await p.evaluate(()=>AirInventory.stats(AirInventoryPage.records.find(r=>r.id==='AIR-BLK-20260618-001')).allocated),60);pass('部门下分不重复扣减与超额阻断');
 await act('allocate','AIR-BLK-20260618-001');await sel('kind','团期使用');await sel('schedule','OTHERDATE');await act('allocate-save');assert.match(await p.locator('#air-error').innerText(),/日期或航段/);await sel('schedule','OTHERCOMPANY');await act('allocate-save');assert.match(await p.locator('#air-error').innerText(),/公司/);pass('团期日期与公司不符阻断');await close();
 await act('detail','AIR-BLK-20260618-001');await act('detail-tab','机位分配');await shot('allocation-quantities');await close();
 await p.locator('#air-rows details summary').click();await act('return','AIR-BLK-20260618-001');await p.selectOption('[name=stage]','待确认');await field('qty',21);await field('reason','销售计划调整');await act('simple-save');assert.match(await p.locator('#air-error').innerText(),/超过/);await field('qty',5);await act('simple-save');assert.equal(await p.evaluate(()=>AirInventory.stats(AirInventoryPage.records.find(r=>r.id==='AIR-BLK-20260618-001')).effective),80);const ret=await p.evaluate(()=>AirInventoryPage.records.find(r=>r.id==='AIR-BLK-20260618-001').returns.at(-1).id);await act('review-change',ret);await field('evidence','');await act('simple-save');assert.match(await p.locator('#air-error').innerText(),/依据/);await field('evidence','国航退位确认书TW-1017');await act('simple-save');assert.equal(await p.evaluate(()=>AirInventory.stats(AirInventoryPage.records.find(r=>r.id==='AIR-BLK-20260618-001')).effective),75);assert.equal(await p.evaluate(()=>AirInventoryPage.records.find(r=>r.id==='AIR-BLK-20260618-001').returns.at(-1).loss),null);pass('退位申请不扣库存，确认后扣减且不擅算损耗');await shot('return-confirmed');
 await act('detail-tab','付款安排');await act('payment','AIR-BLK-20260618-001');await p.waitForURL(/air-funds/);
 assert.equal(await p.evaluate(()=>AirInventory.load().find(r=>r.id==='AIR-BLK-20260618-001').payments[1].paid),0);pass('付款申请与实付分离');
 await go('air');await act('import');
 const downloading=p.waitForEvent('download');await act('template');const file=await downloading;
 const zip=await require('jszip').loadAsync(fs.readFileSync(await file.path()));
 const xml=await zip.file('xl/worksheets/sheet1.xml').async('string');
 assert.equal(xml.match(/<row /g).length,1);assert.match(xml,/内部确认依据/);
 const bytes=await p.evaluate(async()=>{
   const M=AirInventory,X=AirInventoryExcel;
   const rows=Array.from({length:20},(_,i)=>({...M.seed()[1],date:M.addDays('2028-01-15',7*i),returnDate:M.addDays('2028-01-21',7*i),requestDepartment:'日本产品部',requestOwner:'陈红',internalBasis:'确认件'+i}));
   rows[0].date='2028-02-30';rows[1].qty=-4;rows[2].price='';
   const old=new File([X.headers.slice(0,16).join(',')+'\n'+X.fields.slice(0,16).map(k=>rows[3][k]??'').join(',')],'old.csv');
   if((await X.read(old))[0].out!==rows[3].out)throw Error('旧模板不兼容');
   return [...new Uint8Array(await (await X.workbook(rows)).arrayBuffer())];
 });
 const upload=async()=>{
   await p.setInputFiles('#air-file',{name:'采购20期.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(bytes)});
   await p.waitForFunction(()=>AirInventoryPage.state.rows.length===20);await act('inventory-import-next');
   await p.fill('[data-row="0"][data-rowkey=date]','2028-01-15');await p.fill('[data-row="1"][data-rowkey=qty]','30');await p.fill('[data-row="2"][data-rowkey=price]','3200');
 };
 await upload();await act('expand-row',0);assert.equal(await p.inputValue('[data-rowkey=internalBasis]'),'确认件0');
 await p.fill('[data-rowkey=internalBasis]','修正确认件');await act('inventory-import-apply');
 assert.match(await p.innerText('#air-drawer-body'),/已提交 20 条/);
 assert.ok(await p.evaluate(()=>AirInventory.load().some(r=>r.internalBasis==='修正确认件'&&r.requestOwner==='陈红'&&r.requestDepartment==='日本产品部')));
 await act('inventory-import-finish');await act('import');await upload();await act('inventory-import-apply');
 assert.match(await p.innerText('#air-drawer-body'),/跳过 20 条/);await act('inventory-import-finish');
 pass('原 CSV 模板兼容，空白模板、实际工作簿、逐行修正、内部确认和重复导入校验');
 assert.equal(await p.locator('#air-role').count(),0);assert.ok(await p.locator('[data-air=create]').isEnabled());
 await act('reset');await p.setViewportSize({width:1024,height:900});await shot('list-1024');let metrics=await p.evaluate(()=>({vw:innerWidth,doc:document.documentElement.scrollWidth,cell:document.querySelector('#air-rows .air-actions').getBoundingClientRect().width,right:document.querySelector('#air-rows .air-actions').getBoundingClientRect().right}));assert.ok(metrics.doc<=metrics.vw+1,JSON.stringify(metrics));assert.ok(metrics.cell>0&&metrics.cell<260);assert.ok(metrics.right<=metrics.vw);await p.locator('#air-list-scroll').evaluate(el=>el.scrollLeft=el.scrollWidth);await shot('list-1024-scrolled');await act('create');await shot('create-1024');assert.ok(await p.locator('.air-drawer').evaluate(el=>el.scrollWidth<=el.clientWidth+1));pass('1440/1024列表容器滚动、操作列固定与抽屉边界');await close();
 // Shared page cruise/train regression via actual create and allocation controls.
 await p.setViewportSize({width:1440,height:1000});
 await go('cruise');await p.click('#openCreateContract');await p.waitForSelector('#cpDrawerTitle:visible');await shot('cruise-create');
 await go('train');await p.waitForURL('**/tour/schedules.html?type=train');assert.match(await p.innerText('body'),/专列/);pass('邮轮与专列沿用各自入口');
 assert.deepEqual(errors,[]);pass('全部操作无页面脚本错误');
 fs.writeFileSync(path.join(out,'browser-checks.json'),JSON.stringify({passed:checks.length,checks,errors,metrics},null,2));
 }catch(e){await shot('failure');fs.writeFileSync(path.join(out,'browser-failure.json'),JSON.stringify({checks,errors,error:e.stack},null,2));throw e;}finally{await b.close();}
})();
