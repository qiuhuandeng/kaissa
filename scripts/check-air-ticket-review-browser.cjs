// 从项目根目录运行。可传入本机预览地址，用 AIR_EVIDENCE 指定截图目录。
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const base=new URL('merchant/tour/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
const id='HF20261017002',ticket='9998811200001';
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:950},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 p.setDefaultTimeout(4000);
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e);});
 const go=async file=>{await p.goto(new URL(file,base).href);assert.deepEqual(errors,[]);};
 const click=(key,a,v)=>p.locator('[data-'+key+'="'+a+'"]'+(v==null?'':'[data-id="'+v+'"]')+':visible').last().click();
 const ao=(a,v)=>click('ao',a,v),ai=(a,v)=>click('ai',a,v),ad=(a,v)=>click('ad',a,v),ais=a=>click('ais',a);
 const af=a=>p.locator('#af-drawer [data-af="'+a+'"]').click();
 const read=id=>p.evaluate(id=>AirOrders.load().orders.find(x=>x.id===id),id);
 const layer=()=>p.innerText('#ao-layer-body');
 const pass=s=>console.log('PASS '+s);
 const shot=async name=>{
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  await p.locator('#ao-toast').waitFor({state:'hidden',timeout:6000});
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 };
 const upload=async (name,rows,day=false)=>{
  const {headers,fields}=await p.evaluate(day=>day?{headers:AirOrdersExcel.headers,fields:AirOrdersExcel.fields}:{headers:AirImportFlow.refillHeaders,fields:AirImportFlow.refillFields},day);
  const grid=[headers,...rows.map(r=>fields.map(k=>r[k]??''))];
  const csv=name.endsWith('.csv');
  const buffer=csv?Buffer.from('\uFEFF'+grid.map(x=>x.join(',')).join('\n')):Buffer.from(await p.evaluate(async grid=>Array.from(new Uint8Array(await (await AirOrdersExcel.workbook([],null,grid)).arrayBuffer())),grid));
  await p.setInputFiles('#ai-file',{name,mimeType:csv?'text/csv':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer});
  await p.waitForSelector('.ao-import-selected:has-text("'+name+'")');
  await ai('next');
 };
 const download=async action=>{
  const [file]=await Promise.all([p.waitForEvent('download'),action()]);
  const raw=fs.readFileSync(await file.path());assert.ok(raw.length>100);return raw;
 };
 const refill='air-import.html?tab='+encodeURIComponent('票号回填');
 const cash={orderId:id,name:'王强',docNo:'110101198805200011',flight:'CA1501',date:'2026-11-21',from:'PEK',to:'SHA',ticket,pnr:'TR1234',airlineNo:'CA009999',issuedDate:'2026-11-20',bookingCode:'Y'};
 try{
  await go('air-orders.html?role=sales');await ao('issue',id);await ais('save');
  assert.match(await layer(),/现结收款尚未满足/);assert.equal((await read(id)).tickets[0].state,'未出票');
  await go(refill);await ai('new');
  await p.setInputFiles('#ai-file',{name:'损坏.xlsx',mimeType:'application/octet-stream',buffer:Buffer.from('broken')});
  await p.waitForSelector('#ai-source [role=alert]');assert.match(await layer(),/未解析.*演示资料/);
  await upload('CA.csv',[cash]);assert.match(await layer(),/导入后 已出票待核款/);
  assert.equal((await read(id)).tickets[0].ticket,'');await ai('apply');
  const original=p.url();assert.match(await layer(),/待核款 ¥1,550/);
  assert.equal((await read(id)).tickets[0].ticket,ticket);await shot('01-cash');
  const pending=await download(()=>ai('errors'));
  const rows=await p.evaluate(async bytes=>AirOrdersExcel.readGrid(new File([Uint8Array.from(bytes)],'待处理.xlsx')),[...pending]);
  assert.match(rows[1].at(-1),/现结收款/);
  await ao('close');await p.fill('#ai-query',ticket);await ai('search');
  assert.equal(await p.locator('.ai-batches tbody tr').count(),1);
  assert.match(await p.innerText('.ai-batches tbody'),/2026-11-20[\s\S]+待核对/);
  pass('未读文件保留预置资料，正常出票拦截，真实回票保留票号和欠款，按客票检索及下载待处理原因');
  await go('air-orders.html');await p.selectOption('#ao-gap','已出票待核款');await ao('search');
  assert.equal(await p.locator('#ao-order-rows tr').count(),1);await ao('detail',id);await ao('tab','名单出票');
  assert.match(await p.innerText('#air-orders-app'),/已出票待核款/);
  assert.equal(await p.locator('[data-ao=issue],[data-ad=order]').count(),0);await shot('02-held');
  await go(refill);await ai('new');await upload('重复.xlsx',[cash]);await ai('apply');
  assert.match(await layer(),/重复跳过/);await p.getByRole('button',{name:'原批次',exact:true}).click();
  assert.equal(p.url(),original);assert.equal(await p.locator('.ai-records a').getByText('核款',{exact:true}).count(),0);
  await p.locator('.ai-records a').getByText(id,{exact:true}).first().click();
  await p.waitForURL(/air-order-detail/);await ao('tab','收付款');await ao('collect-order');await p.selectOption('#af-drawer [name=collectionMethod]','二维码');
  await af('collection-submit');
  const collection=await p.locator('#af-body dt:text-is("申请单号") + dd').innerText();
  await go('../finance/air-funds.html?collection='+encodeURIComponent(collection));
  await p.waitForURL(/air-funds.html/);await af('pay-result');await af('save-pay');
  await p.locator('[data-original-order="'+id+'"]').click();await p.waitForURL(/air-order-detail/);
  await ao('tab','名单出票');assert.doesNotMatch(await p.innerText('#air-orders-app'),/已出票待核款/);
  assert.equal((await read(id)).tickets[0].ticket,ticket);await ad('order',id);await ad('deliver');
  const docs=await p.evaluate(()=>AirDocuments.load().documents);assert.equal(docs[0].self,true);
  const file=await download(()=>ad('download',docs[0].id+'|0'));assert.match(file.toString(),new RegExp(ticket));
  await go(original);assert.match(await layer(),/待处理 0/);
  assert.equal(await p.evaluate(()=>AirOrders.load().transactions.filter(x=>x.row.ticket==='9998811200001').length),1);
  pass('跨批重复返回原记录，原单二维码收款后复核，外部订单交付下载，实票只有一笔');
  await go(refill);await ai('new');
  const bad={...cash,name:'同名错人',ticket:'9998811200002'};
  const o=await read('HF20261017003'),person=o.people[1],leg=o.legs[0];
  const valid={...cash,orderId:o.id,name:person.name,docNo:person.docNo,flight:leg.flight,date:leg.date,from:leg.from,to:leg.to,ticket:'9998811200003',pnr:'TR9999',airlineNo:'CA9001'};
  await upload('乱序.xlsx',[bad,valid]);await ai('apply');const batch=p.url();
  assert.equal((await read(o.id)).tickets[1].ticket,valid.ticket);
  await ai('filter','待处理');assert.equal(await p.locator('.ai-records tbody tr').count(),1);
  await ai('row','0');await p.fill('#ai-row [name=name]',cash.name);await p.fill('#ai-row [name=ticket]',cash.ticket);await ai('save-row');
  assert.equal(p.url(),batch);assert.equal(await p.locator('[data-ai=filter][data-id="待处理"]').getAttribute('aria-selected'),'true');
  await p.reload();assert.match(await layer(),/后续已处理/);await shot('03-retry');
  await p.getByRole('button',{name:'后续批次'}).click();assert.match(await layer(),/重复跳过/);
  pass('真实 XLSX 乱序回填，错行留批，纠错返回原筛选，重新进入可查后续批次');
  await go('air-orders.html');const team='HF20261017001';
  // 准备两张来源销售单，同名同航班，分别用旅客证件识别。
  await p.evaluate(team=>{
   const d=AirOrders.load(),o=d.orders.find(o=>o.id===team);
   o.sourceOrder='';o.sourceOrders=['KS20260704001','KS20260704002'];
   o.people.forEach((p,i)=>{p.name='张建国';p.sourceOrder=o.sourceOrders[i];});
   o.roster.pending=AirOrders.copy(o.people);AirOrders.save(d);
  },team);await p.reload();
  await ao('issue',team);await ais('roster');await ao('review-roster',team);await ao('claim',team);await ao('accept',team);await ao('layer-back');
  const states=p.locator('[data-issue-field=state]:visible');
  await states.nth(1).selectOption('失败');await states.nth(2).selectOption('结果待查');
  await ais('save');const partial=await read(team);
  assert.deepEqual(partial.tickets.map(t=>t.state),['已出票','失败','结果待查','已出票']);
  await ais('query');assert.equal(await states.count(),1);
  assert.equal(await p.locator('[data-issue-field=pnr]:visible').getAttribute('readonly'),'');
  assert.match(await layer(),/原请求/);await shot('04-query');await states.first().selectOption('已出票');await ais('save');
  await ais('issue');assert.equal(await states.count(),1);await ais('save');
  const done=await read(team);assert.equal(done.state,'已出票');
  assert.equal(done.tickets[0].ticket,partial.tickets[0].ticket);assert.equal(done.tickets[3].ticket,partial.tickets[3].ticket);
  assert.equal(done.tickets[2].requestNo,partial.tickets[2].requestNo);assert.notEqual(done.tickets[1].requestNo,partial.tickets[1].requestNo);
  pass('同名旅客四个航段，成功两项，查证沿用原请求，重办只处理失败项');
  await ais('documents');await ad('source-group','KS20260704002');
  assert.equal(await p.locator('[data-ad-ref]:checked').count(),2);await ad('deliver');
  await ad('source-group','KS20260704001');await ad('deliver');
  const sources=await p.evaluate(()=>['KS20260704001','KS20260704002'].map(id=>AirDocuments.forSource(AirDocuments.load(),id)));
  for(const [i,docs] of sources.entries()){
   assert.equal(docs.length,1);assert.equal(docs[0].refs.length,2);
   assert.ok(docs[0].refs.every(t=>t.personId===done.people[i].id));
  }
  // 以已审核的换开结果作为资料交付的上游条件。
  await p.evaluate(team=>{
   const db=AirBusiness.load(),t=AirOrders.load().orders.find(o=>o.id===team).tickets[0];
   db.changes.unshift({id:'HFC-TEST',orderId:team,approved:true,type:'改签',flight:'CA901',date:'2026-12-21',from:'PEK',to:'FRA',results:[{key:t.personId+'|'+t.legId,state:'成功',oldTicket:t.ticket,newTicket:'9998811288888'}]});
   AirBusiness.save(db);
  },team);
  await go('air-order-detail.html?id='+team+'&tab='+encodeURIComponent('名单出票'));
  await ad('order',team);await ad('source-group','KS20260704001');await ad('deliver');
  const versions=await p.evaluate(()=>AirDocuments.forSource(AirDocuments.load(),'KS20260704001'));
  assert.equal(versions.length,2);const latest=versions.find(d=>d.version===2);
  assert.equal(latest.previous,sources[0][0].id);assert.equal(latest.refs[0].ticket,'9998811288888');
  await p.locator('.ad-drawer .ad-section').last().scrollIntoViewIfNeeded();await shot('05-versions');
  pass('原旅客两张来源单分别交付，换开自动保留原文件和新票第二版');
  await go('air-import.html');assert.equal(await p.inputValue('#ai-status'),'待核对');
  await click('ati','open','daily');
  const first={...cash,orderId:'',type:'出票',ticket:'9998811200011',name:'梁飞',docNo:'E9188888',fare:'1200',tax:'180',cost:'1380',sale:'1550',currency:'CNY',customer:'华远科技有限公司',amountScope:'整票',carrier:'中国国际航空'};
  const back={...first,date:'2026-11-29',flight:'CA1502',from:'SHA',to:'PEK'};
  const missing={...first,name:'刘子扬',docNo:'E9177001',ticket:'9998811200012',sale:''};
  await upload('BSP.xlsx',[first,back,missing],true);await ai('apply');
  const day=p.url();assert.match(await layer(),/草稿待补/);
  await ai('row','2');await p.fill('#ai-complete [name=sale]','1660');await ai('complete');
  assert.doesNotMatch(await p.innerText(".ai-records"),/草稿待补/);
  await ao('batch-prepare',new URL(day).searchParams.get('batch'));
  const group=p.locator('.ao-batch-table tbody tr').filter({hasText:first.ticket});
  assert.equal(await group.count(),1);assert.match(await group.innerText(),/1,380/);assert.match(await group.innerText(),/1,550/);await shot('06-whole');
  // 用完整企业名称再次打开同一核对批次，检查列表和抽屉的横滚范围。
  const longName='北京华远国际科技发展集团有限公司华东地区企业差旅服务中心';
  await p.evaluate(name=>{
   const d=AirOrders.load(),order=d.orders.find(x=>x.importTicket?.ticket==='9998811200012');
   order.customer=name;AirOrders.save(d);
  },longName);
  await go('air-import.html');await p.fill('#ai-query','中国国际航空');await p.selectOption('#ai-type','退票');await ai('search');
  assert.doesNotMatch(await p.innerText('.ai-batches'),/BSP.xlsx/);
  await p.selectOption('#ai-type','出票');await ai('search');assert.match(await p.innerText('.ai-batches'),/BSP.xlsx/);
  for(const width of [1440,1024,768]){
   await p.setViewportSize({width,height:950});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   if(width===1440)await shot('07-list');
   await ai('process',new URL(day).searchParams.get('batch'));
   assert.ok((await layer()).includes(longName));
   await p.waitForFunction(()=>{
    const r=document.querySelector('#ao-layer.show .drawer-modal')?.getBoundingClientRect();
    return r&&r.left>=-1&&r.right<=innerWidth+1;
   });
   assert.ok(await p.locator('#ao-layer .modal-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await ao('close');
   assert.equal(await p.inputValue('#ai-query'),'中国国际航空');
  }
  pass('日报按航司和交易类型筛选，补售价、同票往返一次核单，三种宽度页面无外溢');
  await p.setViewportSize({width:1440,height:950});
  const price={...first,...cash,customer:(await read(id)).customer};
  await go('air-import.html');await click('ati','open','daily');
  await upload('已有回票.xlsx',[price],true);await p.selectOption('#ai-business','核对采购额');
  assert.match(await p.innerText('.ai-records'),/核对采购额/);await ai('apply');
  assert.match(await layer(),/核对采购额 1 行/);assert.match(await layer(),/回填 0 人段/);
  await shot('08-priced');
  const cost=()=>p.evaluate(id=>{const d=AirOrders.load();return AirOrders.dailyCosts(d,d.orders.find(o=>o.id===id)).amount;},id);
  assert.equal(await cost(),1380);
  await go('air-import.html');await click('ati','open','daily');await upload('重复日报.xlsx',[price],true);await ai('apply');
  assert.match(await layer(),/重复跳过/);assert.equal(await cost(),1380);
  pass('回票后日报只核采购额，预览分类及结果相符，重复日报不重复计款');
  await go('air-orders.html');await p.getByRole('button',{name:'导入建单',exact:true}).click();
  assert.deepEqual(await p.locator('.dropdown-item:is([data-ati=open],[data-ad=start])').allTextContents(),['订座资料建单','BSP日报导入','供应商确认单']);
  await go('air-import.html');
  assert.equal(await p.locator('[data-ai=category][data-id="PDF账单"],[data-ati=open][data-id=pdf]').count(),0);
  assert.equal(await p.getByRole('link',{name:'BSP账单对账',exact:true}).count(),0);
  const source=kind=>click('ati','source',kind);
  await go('air-import.html?assist=screen');
  assert.match(await layer(),/未连接真实白屏/);await p.keyboard.press('Escape');
  await p.locator('#ao-layer.show').waitFor({state:'detached'});
  await go('air-import.html?assist=1');
  assert.match(await p.inputValue('#ati-form textarea'),/QWERTY/);await ao('close');
  await go('air-import.html');
  const size=()=>p.evaluate(()=>AirOrders.load().orders.length),n=await size();
  await click('ati','open','pnr');await shot('09-sources');
  assert.equal(await p.locator('[data-ati=source]').count(),3);
  await p.fill('#ati-form textarea','PNR: ALPHA1');await source('screen');
  await p.selectOption('#ati-form [name=system]','Amadeus');await p.fill('#ati-form [name=pnr]','TEST04');
  await source('image');
  await p.setInputFiles('#ati-file',{name:'订座原件.png',mimeType:'image/png',buffer:await p.screenshot()});
  assert.match(await layer(),/未自动识别/);
  await source('pnr');assert.equal(await p.inputValue('#ati-form textarea'),'PNR: ALPHA1');
  await source('screen');assert.equal(await p.inputValue('#ati-form [name=system]'),'Amadeus');
  assert.equal(await p.inputValue('#ati-form [name=pnr]'),'TEST04');
  await source('image');assert.match(await layer(),/订座原件.png/);
  await click('ati','next');await p.fill('#ati-form [name=pnr]','TEST04');
  await p.fill('#ati-values [name=sale]','4000');await click('ati','previous');
  await source('screen');await source('image');await click('ati','next');
  assert.equal(await p.inputValue('#ati-values [name=sale]'),'4000');
  assert.equal(await p.inputValue('#ati-form [name=pnr]'),'TEST04');
  for(const width of [768,1024,1440]){
   await p.setViewportSize({width,height:950});
   assert.ok(await p.locator('#ao-layer .modal-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await p.waitForTimeout(350);await shot('10-review');await click('ati','save');assert.equal(await size(),n+1);
  const draft=await p.evaluate(()=>AirOrders.load().orders.find(x=>x.bookingPnr==='TEST04'));
  assert.equal(draft.state,'草稿');assert.ok(draft.tickets.every(t=>t.state==='未出票'&&!t.ticket));
  await click('ati','finish');await click('ati','open','pnr');await source('screen');assert.match(await layer(),/未连接真实白屏/);
  await p.fill('#ati-form [name=pnr]','test04');await click('ati','next');await click('ati','save');
  assert.equal(await size(),n+1);assert.ok((await layer()).includes(draft.id));assert.equal((await read(draft.id)).sale,4000);
  pass('单一建单入口切换三种来源，截图人工修订、白屏及文本各自保留，同一订座只建一张草稿');
  const count=()=>p.evaluate(()=>AirOrders.load().transactions.length),transactions=await count();
  await go('air-import.html?tab='+encodeURIComponent('PDF账单'));
  assert.match(await p.innerText('#air-orders-app'),/暂无符合条件的历史预核记录/);
  assert.equal(await p.getByRole('link',{name:'BSP账单对账',exact:true}).count(),0);
  const record=await p.evaluate(({ticket,id})=>{
   const d=AirOrders.load(),r={kind:'pdf',version:2,id:'IATA-20261017',meta:{period:'2026年10月第2期',account:'BSP结算账户',currency:'CNY'},
    savedAt:'2026-10-17T05:00:00Z',time:'2026/10/17 13:00',file:'账期.pdf',fileNote:'文件未解析，按页面资料预核',
    rows:[{ticket,order:id,currency:'CNY',amount:1400,systemCurrency:'CNY',systemCost:1380,delta:20,result:'金额差异'}]};
   (d.ticketIntakes||=[]).unshift(r);AirOrders.save(d);return r;
  },{ticket,id});
  await go('air-import.html');await ai('category','PDF账单');
  for(const q of ['NO-SUCH-ITEM',id,ticket]){
   await p.fill('#ai-query',q);await ai('search');
   assert.equal(await p.locator('[data-ai=statement]').count(),q==='NO-SUCH-ITEM'?0:1);
  }
  assert.match(await p.innerText('.ai-batches'),/文件未解析/);await ai('statement');
  assert.match(await layer(),/文件未解析/);assert.match(await layer(),/金额差异/);
  assert.equal(await p.locator('#ao-layer input,[data-ati=save]').count(),0);
  await shot('11-history');await click('ati','finish');assert.equal(await p.inputValue('#ai-query'),ticket);
  assert.deepEqual(await p.evaluate(()=>AirOrders.load().ticketIntakes[0]),record);assert.equal(await count(),transactions);
  await ai('statement');assert.equal(await p.locator('#ao-layer-footer a').count(),0);await click('ati','finish');
  await p.goto(new URL('../finance/air-reconciliation.html?kind=BSP账单',p.url()).href);
  assert.equal(new URL(p.url()).searchParams.get('kind'),'BSP账单');
  await click('ar','detail','HFDZ20261017001');await click('ar','import');
  assert.equal(await p.locator('#ar-body input[type=file]').count(),1);
  pass('历史预核只读且不跳页，正式账单仅在采购对账导入');
  assert.deepEqual(errors,[]);
 }finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
