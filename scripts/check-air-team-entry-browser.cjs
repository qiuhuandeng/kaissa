// 从订单进入，验证客户条款和外部团分批名单共用原单。
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 p.setDefaultTimeout(4500);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const go=f=>p.goto(new URL(f,base).href);
 const ao=(a,id)=>p.locator('[data-ao="'+a+'"]'+(id?'[data-id="'+id+'"]':'')).first().click();
 const ac=a=>p.click('[data-ac="'+a+'"]');
 const f=k=>p.locator('#ac-layer [name="'+k+'"]');
 const field=k=>p.locator('#ao-edit-form [data-field="'+k+'"]');
 const open=async()=>{
   await go('tour/air-orders.html');await p.click('.ao-new-menu .table-more-toggle');await p.click('.ao-new-menu a[href*=team]');
   await ao('team-mode','外部委托');await field('externalGroup').fill('WT-1220');
 };
 const text=async selector=>(await p.innerText(selector)).replace(/\s/g,'');
 const check=async name=>{
   await p.waitForTimeout(320);assert.deepEqual(errors,[]);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,name);
   if(process.env.AIR_EVIDENCE){
     fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
     await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
   }
 };
 const save=async()=>{
   await ao('save-draft');await p.waitForURL(/air-order-detail.html/);await p.waitForSelector('.ao-summary');
   return p.evaluate(()=>AirOrders.load().orders.find(x=>x.id===new URL(location.href).searchParams.get('id')));
 };
 const close=()=>p.click('#ao-layer-footer [data-ao=close]');
 const team=async()=>{await p.getByText('查看全团供票',{exact:true}).click();await p.waitForSelector('.at-card');};
 try{
   await open();await field('customerType').selectOption('企业');
   const source=p.url();
   await ao('buyer-terms');await f('ref').selectOption('QY-002');
   assert.equal(await f('contact').inputValue(),'王主任');await f('terms').selectOption('月结');
   await f('contract').fill('QY-TEAM-1220');await f('limit').fill('50000');await p.click('.ac-opening summary');await f('used').fill('3000');
   await check('01-terms');await ac('propose');assert.equal(await p.locator('[data-ac=use]').count(),0);
   assert.match(await text('#ac-layer'),/待复核/);await ac('close');
   assert.equal(await field('customer').inputValue(),'');
   await field('customer').selectOption('华北医疗集团');
   assert.equal(await p.locator('[data-ac=use]').count(),0);await ac('review');await ac('approve');await ac('use');
   assert.equal(p.url(),source);assert.equal(await field('externalGroup').inputValue(),'WT-1220');
   assert.equal(await field('customer').inputValue(),'华北医疗集团');
   assert.match(await text('#ao-edit-form'),/QY-TEAM-1220.*可用额度¥47,000.00/);
   await ao('buyer-terms');await ac('close');
   await p.locator('#ao-edit-form').evaluate(el=>el.scrollIntoView({block:'end'}));await check('02-team-client');
   await ao('edit-tab','行程与机位');await field('seat').selectOption({index:1});
   await ao('edit-tab','乘客');await ao('roster-open');
   const download=p.waitForEvent('download');await ao('roster-template');
   const bytes=fs.readFileSync(await (await download).path()).toString('base64');
   const template=await p.evaluate(async data=>{
     const zip=await JSZip.loadAsync(data,{base64:true});
     const xml=await zip.file('xl/worksheets/sheet1.xml').async('string');
     const sheet=new DOMParser().parseFromString(xml,'text/xml');
     return [sheet.querySelectorAll('row').length,sheet.querySelectorAll('c').length];
   },bytes);
   assert.deepEqual(template,[1,11]);
   const csv=await p.evaluate(()=>[AirCharterOrder.importHeaders.join(','),
     '赵明,ZHAO/MING,护照,E77001888,1988-05-20,2035-05-20,中国,PEK,普通餐,男,',
     '赵明,ZHAO/MING,护照,e77001888,1988-05-20,2035-05-20,中国,PEK,普通餐,男,',
     '王梅,WANG/MEI,护照,,1987-05-20,2035-05-20,中国,PEK,普通餐,女,'].join('\n'));
   await p.setInputFiles('#ao-team-file',{name:'首批.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
   await p.getByText('证件重复',{exact:true}).waitFor();assert.match(await text('#ao-layer'),/首批.csv.*可导入1人.*待修正2行/);
   await check('03-import');await ao('roster-skip');await close();
   const draft=await save();
   assert.equal(draft.people.length,1);assert.equal(draft.rosterBatches[0].pending.length,1);
   assert.equal(draft.rosterBatches[0].excluded,1);assert.equal(draft.clientTerms.contract,'QY-TEAM-1220');
   assert.ok(await p.evaluate(()=>!AirOrders.load().teamRequests?.some(t=>t.externalGroup==='WT-1220')));
   assert.equal(await p.locator('#air-orders-app a[href*="air-teams.html"]').count(),1);
   await team();
   assert.deepEqual(await p.locator('.at-tab [data-at=view]').allTextContents(),['名单与出票','机位使用','关联订单','费用与结算','收付款']);
   assert.match(await text('#air-teams'),/草稿1单.*首批.csv.*1行/);
   await check('04-repair');
   await p.getByText('继续编辑',{exact:true}).first().click();await p.waitForSelector('#ao-edit-form');
   await ao('roster-open',draft.rosterBatches[0].id);
   assert.equal(await p.locator('[name=docNo]').count(),1);
   await p.fill('[name=docNo]','E77001889');await ao('roster-apply');await close();
   await ao('roster-open');await ao('roster-apply');await close();
   const updated=await save();assert.equal(updated.id,draft.id);assert.equal(updated.people.length,4);
   assert.equal(updated.tickets.length,8);assert.equal(updated.rosterBatches[0].pending.length,0);
   assert.equal(await p.locator('#air-orders-app a[href*="air-teams.html"]').count(),0);
   await ao('back');await p.waitForSelector('.at-card');assert.match(await text('#air-teams'),/旅客与航段（4人）/);
   await p.click('[data-at=view][data-id=关联订单]');assert.match(await text('#air-teams'),new RegExp(draft.id));
   await open();await field('customer').selectOption('远行同业旅行社');const other=await save();
   assert.notEqual(draft.id,other.id);
   await go('tour/air-teams.html?q=WT-1220');assert.equal(await p.locator('.at-list tbody tr').count(),2);
   assert.equal(await p.locator('.at-list tbody tr').filter({hasText:'草稿'}).count(),2);
   await check('05-teams');await p.setViewportSize({width:768,height:940});await check('06-narrow');
   await go('tour/air-teams.html?order='+draft.id+'&view='+encodeURIComponent('款项与票据'));
   assert.equal(await text('.at-tab .active'),'收付款');assert.doesNotMatch(await text('.at-body'),new RegExp(draft.id));
   console.log('PASS 外团单内复核月结、客户与币种、名单模板、CSV 修正续办、两批四人八人段、同号分客、历史入口');
   await go('finance/air-funds.html');await p.click('[data-af=credits]');await p.waitForURL(/air-customers/);
   await check('07-narrow');await p.setViewportSize({width:1440,height:960});await check('07-finance');assert.match(await text('.breadcrumb'),/航服财务.*收款与退款.*客户条款/);
   const client=p.locator('#air-customers tbody tr').filter({hasText:'华北医疗集团'});
   assert.equal(await client.count(),1);await client.getByText('详情').click();
   await p.click('[data-view="订单与团队"]');assert.match(await text('#air-customers'),new RegExp(draft.id));
   await p.click('.ac-header a');await p.getByText('返回收款与退款',{exact:true}).click();await p.waitForURL(/air-funds.html/);
   await go('tour/air-order-edit.html?type=bsp');await field('customer').selectOption('+personal');
   assert.equal(await p.locator('[data-ao=buyer-terms]').count(),0);
   await field('customerType').selectOption('企业');await field('customer').selectOption('华北医疗集团');
   await ao('buyer-terms');assert.match(await text('#ac-layer'),/QY-TEAM-1220/);await ac('close');
   await check('08-bsp');assert.deepEqual(errors,[]);
   console.log('PASS 财务客户条款原路返回、单据反查、个人现结与企业散客复用');
 }catch(e){console.error(p.url(),errors,(await text('body')).slice(-290));throw e;}
 finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
