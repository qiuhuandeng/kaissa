// 独立会话复验原件复用、凭单随结和按期对账。仅使用本地原型。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const base=pathToFileURL(path.resolve(__dirname,'../merchant')+path.sep);
const tickets='tour/air-import.html?tab=票号回填',platform='finance/air-reconciliation.html?kind=平台订单',
  docs='tour/air-import.html?tab=供应商确认单',suppliers='finance/air-reconciliation.html?kind=供应商账单';
async function check(browser,scenario){
 const p=await browser.newPage({viewport:{width:scenario==='随结'?768:1440,height:960},timezoneId:'Asia/Shanghai'});
 p.setDefaultTimeout(4500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const go=file=>p.goto(new URL(file,base).href);
 const act=kind=>name=>p.locator('[data-'+kind+'="'+name+'"]:visible').first().click();
 const ai=act('ai'),ar=act('ar'),ad=act('ad'),rec=act('rec-action');
 const text=async selector=>(await p.locator(selector).first().innerText()).replace(/\s/g,'');
 const upload=async(selector,name,body)=>p.setInputFiles(selector,{name,mimeType:'application/octet-stream',buffer:body});
 try{
  if(['随结','另行对账'].includes(scenario)){
   await go(docs);await ad('start');await ad('review');
   await p.selectOption('#ad-form [name=settlementUse]',scenario);
   await p.fill('#ad-form [name=number]','QR-TEST-1');
   await ad('confirm');
   const doc=await p.evaluate(()=>AirDocuments.load().confirmations[0]);
   assert.equal(doc.total,2760);
   await go(suppliers);
   const before=await p.evaluate(()=>airSupplierScope().session.list().length);
   if(scenario==='随结'){
     assert.match(await text('.rec-list'),/QR-TEST-1.*凭单随结/);
     await p.locator('[data-rec-open="'+doc.id+'"]').click();
     assert.match(await text('.rec-body'),/2,760.00.*9998241000010.*9998241000011/);
     assert.equal(await p.locator('.rec-footer button').count(),1);
     await p.reload();await p.waitForSelector('.rec-overlay.show');await rec('close');await p.waitForTimeout(300);
     await rec('air-sources');
     assert.equal(await p.locator('[data-air-pick="'+doc.id+'"]').count(),0);
     assert.equal(await p.evaluate(()=>airSupplierScope().session.list().length),before);
   }else{
     await rec('air-sources');
     assert.match(await text('#recAirLines'),/QR-TEST-1.*9998241000010.*2,760.00/);
     assert.equal(await p.locator('[data-air-pick]:checked').count(),1);
     assert.equal(await p.locator('#recAirFile:visible').count(),0);
     await rec('submit');assert.match(await text('.rec-body'),/待供应商确认.*QR-TEST-1/);
     await rec('respond');assert.match(await text('.rec-body'),/已确认/);
     assert.equal(await p.evaluate(()=>airSupplierScope().session.list().length),before+1);
     await p.reload();await p.waitForSelector('.rec-overlay.show');await rec('close');await p.waitForTimeout(300);
     await rec('air-sources');await p.selectOption('#recAgreement','供应商确认单');
     assert.equal(await p.locator('[data-air-pick="'+doc.id+'"]').count(),0);
   }
   assert.equal(await p.evaluate(()=>AirFunds.load().sources.filter(x=>x.confirmationGroup).length),0);
  }else{
   await go(tickets);
   const rows=await p.evaluate(()=>{
     const o=AirOrders.load().orders.find(x=>x.id==='HF20261017001'),l=o.legs[0];
     const header=['订单号','乘客姓名','证件号码','航班号','出行日期','出发机场','到达机场','票号','订座编号','航司订单号','出票日期','交易号','交易类型','交易日期','金额','航司','账户','币种'];
     return [header,...o.people.slice(0,2).map((v,i)=>[o.id,v.name,v.docNo,l.flight,l.date,l.from,l.to,'999125600000'+i,'CA1234','CA-HF10-01','2026-07-01','CA-PAY-10','出票',AirFunds.today(),'4000','中国国际航空','P10','CNY'])];
   });
   const noTicket=()=>p.evaluate(()=>AirOrders.load().orders.find(o=>o.id==='HF20261017001').tickets.every(t=>!t.ticket));
   const noSheet=()=>p.evaluate(()=>!AirReconciliation.load().sheets.some(s=>s.account==='P10'));
   if(scenario==='回票在先'){
     await ai('new');await upload('#ai-file','联合回票.csv',Buffer.from(rows.map(r=>r.join(',')).join('\n')));
     await p.waitForFunction(()=>document.querySelector('#ai-source').innerText.includes('联合回票.csv'));
     await ai('next');await ai('apply');assert(await noSheet());
     await go(platform);await ar('new');
     assert.match(await text('#ar-batch'),/联合回票.csv.*可新增1笔/);
     assert.equal(await p.inputValue('[name=coverage]'),'分批补充');
     await ar('apply-import');
   }else{
     const bytes=await p.evaluate(async rows=>[...new Uint8Array(await (await AirOrdersExcel.workbook([],null,rows)).arrayBuffer())],rows);
     await go(platform);await ar('new');
     await upload('#ar-file','联合回票.xlsx',Buffer.from(bytes));
     await p.waitForFunction(()=>document.querySelector('#ar-file-note').innerText.includes('含回票资料'));
     await ar('apply-import');assert(await noTicket());
     await go(tickets);await ai('new');assert.match(await text('#ai-source'),/联合回票.xlsx.*2行/);
     await ai('next');await ai('apply');
     await go(tickets);await ai('new');assert.equal(await p.locator('[name=ticketSource]').count(),0);
   }
   const check=await p.evaluate(()=>{
     const sheet=AirReconciliation.load().sheets.find(s=>s.account==='P10');
     const o=AirOrders.load().orders.find(x=>x.id==='HF20261017001');
     return [o.tickets.filter(t=>t.ticket).length,o.cost,sheet.external.length,sheet.external[0].amount,sheet.system.length];
   });
   assert.deepEqual(check,[2,16000,1,4000,4]);
  }
  assert.deepEqual(errors,[]);console.log('PASS',scenario);
 }catch(e){console.error(scenario,errors,(await text('body')).slice(-500));throw e;}
 finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{for(const scenario of ['回票在先','流水在先','随结','另行对账'])await check(browser,scenario);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
