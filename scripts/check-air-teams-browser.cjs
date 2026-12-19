// 在项目根目录运行。可传 HTTP 预览地址，AIR_EVIDENCE 指定截图目录。
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 const errors=[],teams='tour/air-teams.html';
 p.on('pageerror',e=>{errors.push(e.message);console.error(e);});p.setDefaultTimeout(4500);
 const go=async file=>{await p.goto(new URL(file,base).href);assert.deepEqual(errors,[]);};
 const click=s=>p.locator(s).first().click(),at=(a,id)=>click('[data-at="'+a+'"]'+(id?'[data-id="'+id+'"]':''));
 const open=term=>p.locator('.at-list tr').filter({hasText:term}).locator('[data-at=open]').first().click();
 async function shot(name){
   if(!process.env.AIR_EVIDENCE)return;
   fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});await p.waitForTimeout(360);
   await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png')});
 }
 const txt=(selector='#air-teams')=>p.locator(selector).innerText();
 const handoff=async()=>{await at('handoff');await at('submit-source');};
 async function build(){
   await at('build');await at('draft');const teamUrl=p.url();assert.match(teamUrl,/air-teams/);
   const draft=await p.evaluate(()=>AirOrders.load().orders[0]);assert.equal(draft.state,'草稿');
   assert.ok((await txt('.at-body')).includes(draft.id));
   await go('tour/air-orders.html?order='+encodeURIComponent(draft.id));await click('[data-ao=edit]');
   await click('[data-ao=submit-edit]');await p.waitForURL('**/air-order-detail.html?**');
   const order=await p.evaluate(()=>AirOrders.load().orders.find(x=>x.id===new URL(location.href).searchParams.get('id')));
   assert.equal(order.id,draft.id);assert.equal(order.state,'待确认');await go(teamUrl);await at('view','名单与出票');
   return order;
 }
 try{
   await go(teams);
   const readLinks=()=>p.locator('a.nav-item[data-route-href]').evaluateAll(a=>a.map(x=>[x.title,x.href]));
   const air=await readLinks();
   const groups=await p.locator('.nav-parent > .nav-item').evaluateAll(a=>a.map(x=>x.dataset.title));
   assert.deepEqual(groups,['航服业务','结算与对账']);
   assert.deepEqual(air.map(x=>x[0]),['机票订单','团队供票','机位管理','出票核对','退改处理','业务结算','客户对账','采购对账','内部对账']);
   await click('.nav-parent:not(.open) > .nav-item[data-title="结算与对账"]');
   assert.equal(await p.locator('a.nav-item:visible').count(),9);
   await shot('01-menu');
   await go('finance/air-funds.html');
   const finance=await p.locator('.nav-parent:has(> [data-title="航服财务"]) a.nav-item').evaluateAll(a=>a.map(x=>[x.title,x.href]));
   assert.deepEqual(finance.map(x=>x[0]),['收款与退款','付款与预付','银行对账','发票管理','凭证核对']);
   for(const [name,url] of [...air,...finance]){
     await go(url);assert.deepEqual(await p.locator('a.nav-item.active').allTextContents(),[name]);
     const index=air.findIndex(x=>x[0]===name);
     assert.equal(await p.locator('.nav-primary-item.current').getAttribute('data-title'),index<0?'财务管理':'航服中心');
     const prefix=index<0?'财务/航服财务':index<5?'航服中心/航服业务':'航服中心/结算与对账';
     assert.equal((await p.locator('.breadcrumb').innerText()).replace(/\s/g,''),prefix+'/'+name);
     assert.ok(await p.locator('tbody tr:visible').count(),name);
     const tab={'付款与预付':'付款办理','采购对账':'BSP账单','收款与退款':'收款申请','发票管理':'开票申请','凭证核对':'结算来源'}[name];
     if(tab)assert.ok((await p.locator('.tab-item.active:visible').allTextContents()).includes(tab),name);
   }
   console.log('航服九项与财务下航服财务五项均有业务内容，页签及导航高亮正确');
   await go(teams);
   for(const width of [1440,1024,768]){
     await p.setViewportSize({width,height:960});
     const check=await p.evaluate(()=>{
       const td=document.querySelector('.at-list td:last-child'),wrap=document.querySelector('.air-list-table');
       if(document.querySelector('.breadcrumb').getBoundingClientRect().height>50)return ['导航文字超出顶栏'];
       return [document.documentElement.scrollWidth<=innerWidth,getComputedStyle(td).position,td.getBoundingClientRect().right<=wrap.getBoundingClientRect().right+1,document.querySelectorAll('#air-teams h1').length];
     });
     assert.deepEqual(check,[true,'sticky',true,0]);
   }
   await shot('02-narrow');await p.setViewportSize({width:1440,height:960});
   const keyword=p.locator('input[name=q]');await keyword.fill('上海联运');await at('search');await open('上海联运');await at('gap');
   assert.match(await txt(),/29 \/ 30/);assert.match(await txt(),/旅客与航段（1 人）/);await shot('03-connection');
   await at('export');await p.locator('[name=version0]').selectOption('2026.2');
   const pending=p.waitForEvent('download');await at('download');const zip=await pending;
   const names=await p.evaluate(async b=>{
     const zip=await JSZip.loadAsync(b,{base64:true});
     const rows=[];
     for(const name of Object.keys(zip.files)){
       const file=new File([await zip.files[name].async('uint8array')],name);
       rows.push([name,(await AirOrdersExcel.readGrid(file)).length]);
     }
     return rows;
   },fs.readFileSync(await zip.path()).toString('base64'));
   assert.equal(names.length,2);assert.match(names[0][0],/PEK-28人-2026.2/);assert.match(names[1][0],/SHA-2人-2026.2/);
   assert.deepEqual(names.map(x=>x[1]),[29,5]);await shot('04-files');await at('close');
   assert.equal(await p.getByText('办理出票',{exact:true}).count(),0);
   await p.locator('.at-body a[href*="id=HF-TM-030"]').first().click();
   await p.waitForURL('**/air-order-detail.html?**');assert.equal(await p.locator('#ao-layer.show').count(),0);
   await click('[data-ao=issue]');assert.match(await txt('#ao-layer'),/已选 1 人段/);
   await click('[data-ais=save]');await click('#ao-layer-footer [data-ao=close]');await click('[data-ao=back]');
   await p.waitForSelector('.at-body:visible');
   assert.match(await txt(),/30 \/ 30/);assert.match(await txt(),/旅客与航段（0 人）/);
   await at('view','费用与结算');assert.doesNotMatch(await txt('.at-body'),/业务结算|核对待结订单/);
   assert.match((await txt('.at-body')).replace(/\s/g,''),/HF-TM-030.*96,000.*90,000.*6,000/);
   await at('back');assert.equal(await keyword.inputValue(),'上海联运');await at('reset');
   console.log('三档宽度及固定列正常，28 与 2 人两份工作簿逐项读回，只补联运缺段 29→30，保留原团、筛选及费用');
   await open('EU20261014001');await at('view','收付款');await at('unpaid');
   for(const amount of ['81,000','80,000','31,000','40,000'])assert.ok((await txt()).includes(amount));
   await shot('05-funds');await at('back');
   console.log('历史团按订单查收付，收入 81000、成本 80000、未收 31000、未付 40000');
   const group=await p.evaluate(()=>AirOrders.teamSource.availableGroups()[0].id);
   await open(group);assert.match(await txt(),/旅客与航段（4 人）/);
   assert.equal(await p.locator('[name=source]:checked').count(),2);
   await shot('01-sources');await at('handoff');
   assert.match(await txt('#at-drawer'),/确认名单 · 2 笔 4 人/);await shot('02-confirm');await at('submit-source');
   assert.equal(await p.locator('[name=source]:checked').count(),2);
   await handoff();
   const receipts=await p.evaluate(group=>AirOrders.load().teamRequests.find(x=>x.group===group).sources.map(s=>s.log.slice(-2)),group);
   assert.deepEqual(receipts.map(pair=>pair.map(x=>x.action)),[['确认名单','接收名单'],['确认名单','接收名单']]);
   for(const i of [0,1]){
     assert.ok(receipts[0][i].batch);assert.equal(receipts[0][i].batch,receipts[1][i].batch);
     for(const a of receipts)assert.ok(a[i].who&&a[i].version===1&&a[i].peopleIds.length===2);
   }
   assert.equal(await p.locator('[data-at=handoff]').count(),0);
   console.log('内部两单四人，计调一次、票务一次，按来源保留四条核对记录');
   await shot('06-sources');
   const order=await build(),[a,b]=order.sourceOrders;
   assert.equal(order.people.length,4);assert.ok(a&&b);
   for(const source of [a,b]){
     await go('sales/orders-detail.html?orderNo='+source);await click('[data-tab=travelers]');
     assert.equal(await p.locator('#travelerTableRows tr[data-ot-person]').count(),2);
     await click('.ao-handoff-toolbar a');await p.waitForSelector('.at-card');
     assert.match(await txt(),/旅客与航段（2 人）/);assert.ok((await txt()).includes(source));assert.ok(!(await txt()).includes(source===a?b:a));
   }
   await go('sales/orders-detail.html?orderNo='+a);await click('[data-tab=travelers]');await click('#travelerTableRows [data-ot-edit="0"]');
   const doc=p.locator('#travelerDetailForm [name=docNo]');
   await click('[data-ot-ocr=open]');await p.locator('#otOcrKind').selectOption({label:'识别失败'});await click('[data-ot-ocr=parse]');
   assert.equal(await doc.inputValue(),order.people[0].docNo);
   await p.locator('#otOcrKind').selectOption({label:'缺字样例'});await click('[data-ot-ocr=parse]');
   await click('[data-ot-ocr=apply]');assert.match(await txt('#travelerFormError'),/逐项复核/);
   await p.locator('#otOcrReviewed').check();await click('[data-ot-ocr=apply]');assert.match(await txt('#travelerFormError'),/补齐识别缺字/);
   await p.locator('#ot-ocr-docNo').fill('E10000001');await click('[data-ot-ocr=apply]');assert.equal(await doc.inputValue(),'E10000001');
   await doc.fill('E99009901');await click('#saveTravelerDetail');
   await click('.ao-handoff-toolbar button');await p.locator('[data-as-order] [data-as-select]').first().check();await click('[data-as=submit]');
   assert.match(await txt('#as-demand-dialog'),/待计调核对/);
   await go(teams+'?group='+group);await at('view','关联订单');
   await p.locator('.at-body a').filter({hasText:order.id}).first().click();
   await click('[data-row-more]');await click('[data-ao=source-review]');
   for(const action of ['review','accept']){
     await p.locator('[data-as-field=opinion]').fill('核对本次证件');await click('[data-as='+action+']');
   }
   assert.match(await txt('#as-demand-dialog'),/已接收/);
   const changed=await p.evaluate(id=>AirOrders.load().orders.find(x=>x.id===id),order.id);
   assert.deepEqual(changed.people.map(x=>x.docNo),['E99009901',...order.people.slice(1).map(x=>x.docNo)]);
   assert.deepEqual(changed.people.slice(2),order.people.slice(2));assert.equal(changed.tickets.length,8);
   await shot('07-correction');
   await go('tour/schedule-orders-detail.html?orderNo='+a);await click('[data-tab=travelers]');
   assert.ok((await txt('.ao-handoff-toolbar')).includes(order.id));
   console.log('双来源各两人同单反查，销售更新一人护照，经计调确认和票务接收，乙单两人完整保留，八个人段未变');
   await go(teams);
   assert.equal(await p.locator('[data-at=new],[data-at=register],[data-at=direct]').count(),0);
   // 留存的外部名单可以修正、交接和转团。空委托不显示。
   await p.evaluate(()=>{
     const M=AirOrders,T=AirTeams,data=M.load(),start=AirInventory.addDays(M.businessDay(),25);
     const r={company:M.company,currency:'CNY',customer:'远行同业旅行社',customerId:'WT-002',customerType:'同行',externalGroup:'WT-1208',group:'',
       start,end:AirInventory.addDays(start,5),route:'CA927',returnFlight:'CA928',operator:'王芳',sources:[]};
     const pending={...r,externalGroup:'WT-BROWSER',sources:[]};
     data.teamRequests.push(r,pending,{...r,externalGroup:'WT-EMPTY',sources:[]});
     T.importList(r,[{...T.examplePerson(0,'OLD'),name:''},{...T.examplePerson(1,'OLD'),name:''}],'历史名单.xlsx');
     T.importList(pending,[{...T.examplePerson(2,'OLD'),name:'赵明'}],'客户名单.xlsx',{receiver:'孙丽'});
     M.save(data);
   });
   await p.reload();assert.doesNotMatch(await txt(),/WT-EMPTY/);
   await open('WT-1208');await at('resume-import');
   await p.locator('[data-row="0"][name=name]').fill('王林');await p.locator('[data-row="1"][name=name]').fill('王明');
   await p.locator('[data-row="1"][name=docNo]').fill('E72100001');await at('apply-import');
   assert.match(await txt('#at-drawer'),/已接收 1 人 · 待修正 1 人/);
   await shot('03-import');await at('close');await p.reload();await at('resume-import');
   assert.equal(await p.locator('[data-row][name=docNo]').count(),1);
   await p.locator('[data-row="0"][name=docNo]').fill('E72100002');await at('apply-import');await at('build-import');
   assert.equal(await p.locator('[name=traveler]').count(),2);assert.equal(await p.locator('[name=traveler]:checked').count(),1);
   assert.match(await p.locator('tr').filter({has:p.locator('[name=traveler]:checked')}).innerText(),/E72100002/);
   await at('close');assert.equal(await p.locator('[data-at=import],[data-at=resume-import]').count(),0);
   const ext=await build();assert.equal(ext.externalGroup,'WT-1208');assert.equal(ext.group,'');assert.equal(ext.people.length,2);assert.equal(ext.customerId,'WT-002');
   await shot('08-external');
   await at('back');await open('WT-BROWSER');
   assert.equal(await p.locator('[data-at=build]').count(),0);await handoff();await build();
   assert.ok((await txt()).includes('赵明'));
   await at('move');await p.locator('[name=newNo]').fill('WT-RENAMED');await at('apply-move');
   assert.match(await txt(),/WT-RENAMED/);await at('move');await p.locator('[name=orderId]').selectOption({index:1});await p.locator('[name=newNo]').fill('WT-TRANSFER');await at('apply-move');
   await click('.at-history summary');assert.match(await txt(),/转入/);await at('back');await open('WT-RENAMED');await click('.at-history summary');assert.match(await txt(),/转出/);
   console.log('空委托不显示，历史外团名单按批次修正、交接、建单，改号及转入转出有记录');
   await go(teams);
   // 通过上一环节的认领记录进入，不借用任何同号历史机位。
   await p.evaluate(()=>{
     const I=AirInventory,rows=I.load(),r=I.seed()[0];
     r.id='AIR-CLAIM-06';r.date=I.addDays(AirOrders.businessDay(),35);r.returnDate=I.addDays(r.date,6);
     r.allocations=[{...r.allocations[0],id:'D06',qty:40}];rows.push(r);
     const group={no:'JP-CLAIM-06',capacity:30,company:r.company,productId:'JP',department:'日本产品部',date:r.date,returnDate:r.returnDate,out:r.out,back:r.back};
     I.claimSeats(rows,r,'D06',group,30);I.save(rows);
   });
   await go(teams+'?group=JP-CLAIM-06');
   await at('claim');await at('receive');await handoff();await handoff();
   const claimed=await build();assert.equal(claimed.tickets.length,60);
   await at('view','机位使用');
   const seats=await p.evaluate(()=>AirInventory.load().find(x=>x.id==='AIR-CLAIM-06').allocations.find(x=>x.name==='JP-CLAIM-06'));
   assert.deepEqual([seats.qty,seats.occupied,seats.issued],[30,30,0]);await shot('09-claim');
   console.log('机位已领 30，委托交接后进入原建单，提交往返 60 个人段仅占 30，已出票为 0');
   await p.evaluate(()=>{
     const M=AirOrders,data=M.load(),o=M.seed().orders[1];
     o.id='OLD-EXPORT';o.people=['PEK','SHA','CAN','CTU','SZX','HGH','XIY'].map((origin,i)=>({...M.person('F'+i,'同名旅客'),origin}));
     o.legs=Array.from({length:8},(_,i)=>M.leg('L'+i));M.syncTickets(o);data.orders.push(o);M.save(data);
   });
   await go('tour/air-order-detail.html?id=OLD-EXPORT&template=1&templateVersion=2026.1');
   const old=p.waitForEvent('download');await click('[data-ao=template-download]');const download=await old;
   const sizes=await p.evaluate(async b=>{
     const zip=await JSZip.loadAsync(b,{base64:true});
     return Promise.all(Object.keys(zip.files).filter(x=>x.endsWith('.xlsx')).map(async name=>(await AirOrdersExcel.readGrid(new File([await zip.files[name].async('uint8array')],name))).length-1));
   },fs.readFileSync(await download.path()).toString('base64'));
   assert.deepEqual(sizes,Array(7).fill(8));
   console.log('原订单导出 7 个始发地、8 段，下载读回 7 份共 56 行。浏览器无脚本错误');
   assert.deepEqual(errors,[]);
 }catch(err){console.error(p.url(),(await txt('body')).slice(-400));throw err;}
 finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

