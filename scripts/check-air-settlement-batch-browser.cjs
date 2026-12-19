// 主页面混合送审、原结算与异常回查。默认本地文件，也可传入项目预览网址。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/finance/air-settlement.html',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai'});
 p.setDefaultTimeout(5500);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const go=(suffix='')=>p.goto(base.href+suffix);
 const click=s=>p.locator(s).first().click();
 const act=a=>click('[data-ab="'+a+'"]:visible');
 const text=async s=>(await p.locator(s).first().innerText()).replace(/\s/g,'');
 const body=()=>text('#ab-drawer-body');
 const saved=()=>p.evaluate(()=>AirBusiness.load().settlements);
 const rows='.as-due tbody tr',row=k=>p.locator(rows).filter({hasText:k});
 const selectAll=()=>p.check('#as-check-all');
 const preview=()=>act('batch-preview');
 const close=()=>click('#ab-drawer-footer [data-ab=close]');
 async function width(w){
  await p.setViewportSize({width:w,height:960});
  await p.waitForTimeout(150);
  const widths=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('#ab-drawer.show .modal-body,.as-batch,.as-batch-totals dd,.as-due .ab-sticky')].filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.clientWidth,e.scrollWidth]));
  assert.deepEqual(widths,[],'宽度 '+w+' 发生横向溢出 '+JSON.stringify(widths));
 }
 async function shot(name){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  await p.waitForTimeout(350);
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled',style:'#ab-toast{visibility:hidden}'});
 }
 try{
  await go();await click('[data-ab=ledger-view][data-id=due]');
  const before=await saved();
  assert.ok(await p.locator('[data-ab=batch-preview]').isDisabled());
  assert.equal(await row('HF20261018F10').locator('input').count(),0);
  await row('吴芳').locator('input').check();assert.ok(await p.locator('#as-check-all').evaluate(e=>e.indeterminate));
  await p.fill('#ab-keyword','HFS08-WT02');await act('ledger-search');
  assert.equal(await p.locator('[data-as-check]:checked').count(),0);
  assert.equal(await p.locator(rows).count(),1);await selectAll();await preview();
  assert.match(await body(),/2笔订单.*1张结算单.*9,000\.00.*8,350\.00.*650\.00/);
  await click('.as-batch summary');assert.match(await body(),/HFS08-WT01.*HFS08-WT02/);
  await shot('01-team');await close();
  assert.equal(await p.locator('[data-as-check]:checked').count(),1);
  assert.equal((await saved()).length,before.length);
  await act('ledger-reset');await click('[data-ab=ledger-view][data-id=due]');
  await p.selectOption('[name=reason]','待核对');await act('ledger-search');
  assert.equal(await row('吴芳').count(),0);
  await selectAll();await preview();assert.equal(await p.locator('[data-ab=batch-submit]').count(),0);
  assert.match(await body(),/缺成本金额.*未生效退改.*出票结果未齐/);await close();
  await p.selectOption('[name=reason]','可批量提交');await act('ledger-search');
  assert.equal(await row('吴芳').count(),1);assert.equal(await row('HFS08-PAY').count(),0);
  await act('ledger-reset');await selectAll();
  for(const w of [768,1024,1440])await width(w);
  await shot('02-list');await preview();
  const ready=await p.locator('[data-as-view=ready] tbody tr').count(),blocked=await p.locator('.as-blocked tbody tr').count();
  assert.ok(ready>3&&blocked>2);assert.equal(ready+blocked,await p.locator('[data-as-check]:checked').count());
  await click('.as-batch summary');
  for(const w of [768,1024,1440])await width(w);
  await shot('03-preview');await click('[data-as-panel=blocked]');await shot('04-blocked');
  assert.equal((await saved()).length,before.length);
  await act('batch-submit');
  await p.locator('#ab-drawer-title').filter({hasText:'结算提交结果'}).waitFor();
  assert.equal(await p.locator('[data-ab=batch-submit]').count(),0);
  assert.equal(await p.locator('[data-as-view=ready] tbody tr').count(),ready);
  const pending=(await saved()).filter(s=>s.state==='审核中');
  const find=id=>pending.filter(s=>s.lines.some(l=>l.orderId===id));
  assert.equal(find('HF20261017S02')[0].id,'HFJS20261017001');assert.equal(find('HF20261017S01').length,1);
  assert.equal(find('HFS08-WT02')[0].lines.length,2);assert.equal(find('HFS08-WT03')[0].lines.length,1);
  assert.notEqual(find('HF20261017TG07')[0].id,find('HF20261017TG05')[0].id);
  for(const id of ['HF20261017S05','HF20261017TG03','HF20261017003','HFS08-PAY'])assert.equal(find(id).length,0);
  assert.equal(pending.filter(x=>x.review.at===0).length,ready);
  await shot('05-sent');
  await click('[data-as-panel=blocked]');
  await p.locator('.as-blocked tr').filter({hasText:'HF20261017003'}).locator('[data-ab=batch-check]').click();
  assert.match(await text('.as-review'),/李梅.*CA1501.*失败/);await shot('06-repair');
  await act('back');assert.equal(await row('吴芳').locator('input').count(),0);
  await click('[data-ab=ledger-view][data-id=records]');assert.equal(await p.locator('[data-ab=batch-preview]').count(),0);
  assert.match(await text('.as-list'),/审核中/);
  await p.locator('.as-list tr').filter({hasText:'HFJS20261017001'}).locator('[data-ab=settlement]').click();
  assert.equal(await p.locator('#ab-drawer-footer a[href*="approvals.html"]').count(),0);
  const approvalId=new URL(p.url()).searchParams.get('id');assert.ok(approvalId);
  await p.goto(new URL('../approval/approvals.html?business=air&kind=settlement&id='+encodeURIComponent(approvalId),p.url()).href);await click('[data-ab=decision][data-id$="通过"]');
  const reviews=(await saved()).filter(s=>s.state==='审核中');
  assert.equal(reviews.find(s=>s.id==='HFJS20261017001').review.at,1);
  assert.equal(reviews.filter(s=>s.review.at===0).length,ready-1);
  console.log('PASS 主列表筛选与全选、同团收齐、取消无写入、异常独立、逐张进审批',ready,'张送审，',blocked,'个待核对');
  await p.evaluate(()=>sessionStorage.clear());await go('?keyword=HF20261017TG0');
  await selectAll();await preview();
  await p.evaluate(()=>{
   const db=AirBusiness.load();AirBusiness.order(db,'HF20261017TG07').cost+=100;
   AirBusiness.save(db);
  });
  await act('batch-submit');await click('[data-as-panel=blocked]');
  assert.match(await body(),/吴芳.*明细已变化/);
  const changed=await saved();
  assert.equal(changed.some(s=>s.lines.some(l=>l.orderId==='HF20261017TG07')),false);
  assert.equal(changed.filter(s=>s.state==='审核中').length,3);
  await p.locator('.as-blocked tr').filter({hasText:'吴芳'}).locator('[data-ab=batch-check]').click();
  assert.equal(await p.locator(rows).count(),1);
  assert.match(await text('.as-due'),/2,900.00/);
  await row('吴芳').locator('[data-ab=ledger-start]').click();
  assert.equal(await p.locator('#ab-drawer.show [data-as-main]').count(),1);
  assert.match(await text('.ab-summary'),/2,900.00/);
  assert.deepEqual(errors,[]);
  console.log('PASS 确认前单笔改价，跳过原预览的该笔，其他三笔正常提交。列表结算直达原业务');
 }catch(e){console.error(p.url(),errors,(await text('body')).slice(-460));await shot('error');throw e;}
 finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
