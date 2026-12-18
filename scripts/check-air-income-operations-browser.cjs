// 航服收款与退款，参数可传项目预览网址。默认打开本地原型。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/finance/air-funds.html',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5500);
 const go=(params={})=>p.goto(base.href+'?'+new URLSearchParams(params));
 const click=s=>p.locator(s).first().click();
 const af=(a,id)=>click('[data-af="'+a+'"]'+(id?'[data-id="'+id+'"]':'')+':visible');
 const close=()=>click('#af-footer [data-af=close]');
 const select=(name,v)=>p.selectOption('#af-body [name="'+name+'"]',v);
 const fill=(name,v)=>p.fill('#af-body [name="'+name+'"]',String(v));
 const value=name=>p.inputValue('#af-body [name="'+name+'"]');
 const text=async(s='#af-body')=>(await p.locator(s).first().innerText()).replace(/\s/g,'');
 const has=async(regex,selector)=>assert.match(await text(selector),regex);
 const visible=a=>p.locator('#af-footer [data-af="'+a+'"]').isVisible();
 async function width(width){
  await p.setViewportSize({width,height:960});await p.waitForTimeout(300);
  const overflow=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('#af-drawer.show :is(.modal-body,.modal-footer,.ab-field,.ab-grid,.ab-facts dd,td)')].filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>[x.tagName,x.className,x.clientWidth,x.scrollWidth]));
  assert.deepEqual(overflow,[],width+'px 超宽 '+JSON.stringify(overflow));
 }
 async function shot(name){
  assert.deepEqual(errors,[]);
  if(!process.env.AIR_EVIDENCE)return;
  await p.waitForTimeout(350);
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled',style:'#af-toast{visibility:hidden}'});
 }
 const loaded=()=>p.evaluate(()=>AirFunds.load());
 const refundId=async()=> (await loaded()).refunds[0].id;
 if(process.env.AIR_EVIDENCE)fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
 try{
  await go({tab:'到账认款',receipt:'HFSKDEMO-UNKNOWN'});await width(768);
  assert.equal(await value('receiptCustomer'),'');assert(!await visible('receipt-handle'));
  assert.equal(await p.locator('[data-allocate]').count(),0);
  await select('receiptCustomer','华远科技有限公司');
  assert(await p.locator('#af-payer-proof').isVisible());assert(!await visible('receipt-handle'));
  await af('fill-allocation');await width(1024);await shot('01-payer');
  await af('receipt-handle');await has(/代付依据/);
  const assigned=(await loaded()).claims.find(c=>c.receipt==='HFSKDEMO-UNKNOWN');
  assert(assigned.thirdProof);assert(assigned.lines[0].amount>0);
  console.log('PASS 未明来款保留原流水，确认客户与代付关系后认款');
  await go({collection:'HFZFDEMO-F03'});await af('receipt-for-collection');await fill('amount',12000);await fill('ref','HF11-PART');await af('register');
  assert.equal(await p.inputValue('[data-allocate]'),'12000');assert(!await p.locator('#af-payer-proof').isVisible());
  await click('#af-footer [data-af=pay]');await has(/到账待分¥12,000.00.*尚缺来款¥8,000.00/);await width(1440);await shot('02-arrived');
  await af('receipt-for-collection');assert.equal(await value('amount'),'8000');await close();
  await go({collection:'HFZFDEMO-F03'});await click('#af-body [data-af=receipt]');await af('receipt-handle');await has(/一押/);
  await click('#af-footer [data-af=pay]');await af('receipt-for-collection');await fill('amount',9000);await fill('ref','HF11-OVER');await af('register');
  await has(/本次认领¥8,000.00.*原款剩余¥1,000.00/);await af('receipt-handle');
  const saved=await loaded(),origin=saved.receipts.find(r=>r.ref==='HF11-OVER');
  assert.equal(saved.links.find(x=>x.id==='HFZFDEMO-F03').received,20000);
  assert(!saved.claims.find(c=>c.receipt===origin.id).thirdProof);
  await close();await p.fill('#af-search','hf11-over');await af('search');assert.equal(await p.locator('#air-funds-app tbody tr').count(),1);
  const [file]=await Promise.all([p.waitForEvent('download'),af('export')]);
  const csv=fs.readFileSync(await file.path(),'utf8');assert.match(csv,/HF11-OVER/);assert(!csv.includes('HF11-PART'));
  await af('receipt',origin.id);await af('receipt-return');assert.equal(await value('amount'),'1000');
  assert.deepEqual(await p.locator('[name=orderId] option').evaluateAll(nodes=>nodes.map(n=>n.value)),['','HF20261017F03']);
  await select('orderId','HF20261017F03');assert.equal(await value('amount'),'8000');await fill('amount',600);
  await width(768);await width(1024);await shot('03-refund');await af('save-refund');
  const id=await refundId();await click('#af-footer a[href*="approvals"]');
  await has(/HF11-OVER/);await width(768);await width(1440);await shot('04-approval');
  await af('review-yes');await click('#af-footer a[href*="refund="]');await af('execute');await has(/HF11-OVER/);
  await select('result','结果待查');await fill('executeAmount',200);await af('save-execute');
  await af('refund',id);await af('execute');assert.equal(await value('executeAmount'),'200');assert(await p.locator('[name=executeAmount]').isEditable()===false);
  await af('save-execute');await af('refund',id);await has(/实际已退¥200.00/);
  await af('receipt');await af('receipt-return');await select('orderId','HF20261017F03');await has(/¥200.00\/¥400.00/);assert.equal(await value('amount'),'7400');
  await close();await af('confirm-yes');await af('refund',id);await af('execute');assert.equal(await value('executeAmount'),'400');await af('save-execute');
  await af('refund',id);assert(!await visible('execute'));await has(/实际已退¥600.00/);await shot('05-finished');await close();
  console.log('PASS 一押分两笔到账，退款分开 1000 余款与 8000 原单实收，退 600 分两次执行，原请求待查与审批后返回原单');
  await go({collection:'HFZFDEMO-F04'});await af('pay-result');await p.fill('[data-allocate]','650');await select('result','结果待查');await af('save-pay');
  await p.reload();await af('pay-result');assert.equal(await value('amount'),'650');assert(!await p.locator('[data-allocate]').isEditable());
  await af('save-pay');assert.equal((await loaded()).links.find(x=>x.id==='HFZFDEMO-F04').received,650);
  console.log('PASS 扫码收款待查 650，重新打开后按原金额确认');
  await go({tab:'到账认款'});await af('new-receipt');
  const company='远航商旅有限公司（演示）';await fill('customer',company);await fill('payer',company);await fill('amount',3600);await fill('ref','HF11-STAGE');await af('register');
  await select('receiptMode','保留客户预收');await af('receipt-handle');await close();await af('tab','客户预收');
  await p.fill('#af-search','HF11-STAGE');await af('search');await af('advance');await af('advance-allocate');
  await p.selectOption('tr:has([data-advance-order="HFYSDEMO-STAGE"]) select','balance');
  await width(768);await width(1440);await shot('06-stage');const count=(await loaded()).receipts.length;await af('advance-use');
  const after=await loaded();assert.equal(after.receipts.length,count);assert.equal(after.claims[0].lines[0].nodeKey,'balance');
  assert.equal(after.claims[0].lines[0].orderId,'HFYSDEMO-STAGE');assert.equal(after.claims[0].lines[0].amount,3600);
  assert.deepEqual(errors,[]);console.log('PASS 客户预收 3600 核销团队尾款，原一押二押不动，现金不增加');
 }catch(e){
  console.error(p.url(),errors,(await text('body')).slice(-380));if(process.env.AIR_EVIDENCE)await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,'error.png')});throw e;
 }finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
