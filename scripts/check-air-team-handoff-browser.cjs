// 从项目根目录运行，可传 HTTP 预览根地址。只操作独立浏览器内的原型记录。
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai'});
 const errors=[],teams='tour/air-teams.html';
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
 const go=file=>p.goto(new URL(file,base).href);
 const at=a=>p.locator('[data-at="'+a+'"]').first().click();
 const batch=label=>p.locator('.at-batch').filter({hasText:label});
 const handle=label=>batch(label).locator('[data-at=handoff]').click();
 const shoot=async name=>{
   if(!process.env.AIR_EVIDENCE)return;
   fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});await p.waitForTimeout(350);
   await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png')});
 };
 try{
   await go(teams);
   const roster=()=>p.evaluate(()=>AirOrders.load().teamRequests.find(x=>x.customerType==='内部'&&x.sources.length===2));
   const {group,sources:[a,b]}=await roster();
   await go(teams+'?group='+group+'&view=名单与出票');
   await p.locator('[name=source][value="'+b.orderNo+'"]').uncheck();
   assert.match(await p.innerText('.at-count'),/1 笔 · 2 人/);
   await handle('待计调核对');assert.ok(!(await p.innerText('#at-drawer')).includes(b.orderNo));
   await p.selectOption('[name=receiver]','王芳');await at('submit-source');
   assert.deepEqual((await roster()).sources.map(s=>s.state),['待票务接收','待计调核对']);
   await handle('待计调核对');await p.selectOption('[name=receiver]','孙丽');await at('submit-source');
   assert.equal(await p.locator('.at-batch').count(),2);
   await shoot('10-separate');await handle('王芳');await at('submit-source');
   assert.deepEqual((await roster()).sources.map(s=>s.state),['已接收','待票务接收']);
   console.log('只勾选一单，分交两位票务，一人接收不影响另一人');
   await go('sales/orders-detail.html?orderNo='+a.orderNo);await p.click('[data-tab=travelers]');
   const bar=p.locator('.ao-handoff-toolbar');
   assert.match(await bar.innerText(),/查看团队名单/);assert.doesNotMatch(await bar.innerText(),/提交名单更新/);
   await p.click('#travelerTableRows [data-ot-edit="0"]');
   const doc=p.locator('#travelerDetailForm [name=docNo]'),old=await doc.inputValue();
   await doc.fill('E99009905');await p.click('#saveTravelerDetail');
   await bar.getByText('提交名单更新',{exact:true}).click();
   assert.ok((await p.innerText('#as-body')).includes(old));assert.match(await p.innerText('#as-body'),/E99009905/);
   await p.click('[data-as=queue]');await p.click('#as-footer [data-as=close]');
   assert.match(await bar.innerText(),/第 2 版/);assert.doesNotMatch(await bar.innerText(),/提交名单更新/);
   await bar.locator('a').click();await p.waitForURL('**/air-teams.html?**');
   assert.equal(await p.locator('.at-batch').count(),1);await at('clear-sale');
   assert.equal(await p.locator('.at-batch').count(),2);
   await handle('名单变更');const diff=await p.innerText('#at-drawer');
   assert.ok(diff.includes(old)&&diff.includes('E99009905')&&!diff.includes(b.orderNo));
   await shoot('11-revised');await at('submit-source');
   assert.deepEqual((await roster()).sources.map(s=>[s.version,s.receiver]),[[2,'王芳'],[1,'孙丽']]);
   console.log('销售原版只查看。已接收名单换证，原销售单单独回到核对，保留另一单版本与接收人');
   await go(teams);
   assert.equal(await p.locator('[data-at=new],[data-at=register],[data-at=direct]').count(),0);
   const no='WT-DIRECT-06',field=k=>p.locator('#ao-edit-form [data-field="'+k+'"]'),client='远行同业旅行社';
   await go('tour/air-orders.html');await p.click('.ao-new-menu .table-more-toggle');
   await p.click('.ao-new-menu a[href*="type=team"]');
   await p.click('[data-ao=team-mode][data-id=外部委托]');
   await field('externalGroup').fill(no);await field('customer').selectOption(client);
   assert.equal(await field('externalGroup').inputValue(),no);
   assert.ok((await field('customer').inputValue()).includes(client));
   assert.equal(await p.evaluate(n=>AirOrders.load().teamRequests.some(r=>r.externalGroup===n),no),false);
   await p.click('.tab-bar [data-id="行程与机位"]');
   await field('seat').selectOption({index:1});
   const seat=await p.evaluate(()=>AirOrders.seats.find(s=>s.id===document.querySelector('[data-field=seat]').value));
   for(const flight of [seat.flight,seat.backFlight])assert.ok((await p.innerText('#ao-edit-form')).includes(flight));
   await p.click('.tab-bar [data-id="乘客"]');await p.click('[data-ao=entry-person-new]');
   const person=k=>p.locator('#ao-entry-person-form [data-field="'+k+'"]');
   await person('name').fill('陈晓雨');await person('docType').selectOption('护照');await person('docNo').fill('E90215178');
   await person('english').fill('CHEN/XIAOYU');await person('birth').fill('1992-10-20');await person('expiry').fill('2035-10-21');
   await p.click('[data-ao=entry-person-save]');await p.click('.tab-bar [data-id="价格与结算"]');
   await field('account').selectOption('国航平台 P01');
   for(const [k,v] of Object.entries({fare:3100,tax:200,cost:3300,sale:3550,priceBasis:'外部团报价确认'}))
     await field(k).fill(String(v));
   await p.click('[data-ao=submit-edit]');
   await p.waitForURL('**/air-order-detail.html?**');
   const order=await p.evaluate(n=>AirOrders.load().orders.find(o=>o.externalGroup===n),no);
   assert.equal(order.type,'团队票');assert.equal(order.customerId,'WT-002');assert.equal(order.state,'待确认');assert.equal(order.people.length,1);
   assert.equal(order.tickets.length,2);assert.equal(order.group,'');
   await p.getByText('查看全团供票',{exact:true}).click();await p.waitForURL('**/air-teams.html?**');
   assert.match(await p.innerText('#air-teams'),/WT-DIRECT-06/);assert.match(await p.innerText('#air-teams'),/旅客与航段（1 人）/);
   await shoot('12-direct');
   console.log('机票订单新建外部团，选客户与往返机位，新增一位旅客形成两个航段，不额外登记委托');
   assert.deepEqual(errors,[]);
 }catch(e){console.error(errors,p.url(),(await p.innerText('body')).slice(-450));throw e;}
 finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
