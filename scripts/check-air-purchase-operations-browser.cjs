// 航服采购对账。项目根目录执行，首个参数为可选预览网址。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
const desk='finance/air-reconciliation.html';
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,420));});
 p.setDefaultTimeout(6000);
 const go=async file=>{await p.goto(new URL(file,base).href);assert.deepEqual(errors,[]);};
 const click=s=>p.locator(s).first().click();
 const ar=a=>click('[data-ar="'+a+'"]:visible');
 const link=name=>p.getByText(name,{exact:true}).first().click();
 const text=async(s='body')=>(await p.locator(s).first().innerText()).replace(/\s/g,'');
 const has=async(regex,selector)=>assert.match(await text(selector),regex);
 const close=()=>click('#ar-footer [data-ar=close]');
 const fill=(k,v)=>p.locator('[name="'+k+'"]:visible').first().fill(String(v));
 const row=ref=>click('tr:has-text("'+ref+'") [data-ar=line]');
 const visible=async action=>(await p.locator('#ar-footer [data-ar="'+action+'"]').isVisible());
 const result=key=>p.selectOption('#ar-line-filter',key);
 const width=async w=>{
  await p.setViewportSize({width:w,height:960});await p.waitForTimeout(250);
  assert.deepEqual(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('#ar-drawer.show :is(.modal-body,.modal-footer,.ab-table-wrap,.ab-field,td,.ab-grid,.ab-facts dd)')].filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>[x.tagName,x.className,x.clientWidth,x.scrollWidth])),[]);
 };
 async function shot(name){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  await p.waitForTimeout(450);
  await p.locator('#ar-toast:visible,#ab-toast:visible,#ao-toast:visible').first().waitFor({state:'hidden'});
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 try{
  await go(desk+'?kind=平台订单');await ar('new');
  await width(768);await width(1440);await shot('01-import');await ar('apply-import');
  await has(/本批自动对应4笔.*本期待处理1行/,'#ar-body');await ar('open-sheet');
  await has(/1,000.00.*10,000.00.*4,000.00.*500.00.*3,500.00.*2,000.00.*5,500.00/);
  await shot('02-balance');
  for(const ref of ['BANK-HF10-PT','BANK-RETURN-10','CA-RF-10']){
   await row(ref);assert(!await visible('resolve'));assert(!await visible('match'));
   if(ref==='CA-RF-10'){await has(/原扣款CA-PAY-10.*退回平台余额/,'#ar-body');await shot('03-refund');}
   await close();
  }
  await result('未提结算');await p.fill('#ar-line-search','ca-hf10-01');await ar('find-line');
  assert.equal(await p.locator('[data-ar=line]').count(),1);await ar('line');
  assert(!await visible('resolve'));await has(/尚无已提交/,'#ar-body');await shot('04-unsubmitted');
  assert.doesNotMatch(await text('#ar-body'),/核对应结业务/);
  const backToSheet=p.url();
  await close();await go('finance/air-settlement.html?order=HFPT10-01');await click('[data-ab=create-settlement]');
  await has(/EU-PT10/);await has(/3,500.00/);
  const sid=new URL(p.url()).searchParams.get('id');assert(sid);
  await go(backToSheet);await ar('line');assert(!await visible('resolve'));
  assert.equal(await p.inputValue('#ar-line-filter'),'未提结算');
  assert.equal(await p.inputValue('#ar-line-search'),'ca-hf10-01');
  await close();await go('finance/air-settlement.html?id='+sid);await click('[data-ab=submit-settlement]');
  await has(/审核中/);await shot('05-submitted');
  await go(backToSheet);await ar('line');
  assert((await text('#ar-body')).includes(sid));await shot('06-back');
  await ar('resolve');assert.equal(await p.locator('[data-ar=line]').count(),0);
  await ar('reset-line');await row('CA-PAY-10');await has(/结算资料已补/,'#ar-body');await close();
  await ar('submit');await has(/审批中/);
  await go('data/order-report-details.html?business=air&report=platform');await has(/平台资金/,'#air-reports-app');
  assert((await text('#air-reports-app')).includes(sid));
  console.log('PASS 平台扣退、资金免填、漏提筛选、草稿仍待提、原结算返回和只读报表');
  // 另起演示账套，保留日报原票，清空同一期的预置对账结果。
  await p.evaluate(()=>{const R=AirReconciliation,d=R.seed();d.sheets=d.sheets.filter(x=>x.kind!=='BSP账单');R.save(d);});
  await go(desk);await ar('new');
  await click('[data-ar=amend]');await fill('amount',1480);await ar('amended');await ar('apply-import');await ar('open-sheet');
  await row('9991234567899');await has(/对应候选.*1,380.00.*100.00/,'#ar-body');
  await width(768);await width(1024);await width(1440);await ar('match');
  await has(/金额差异/,'#ar-body');assert(await visible('resolve'));await close();
  await result('待处理');await p.fill('#ar-line-search','HF20261017007');await p.press('#ar-line-search','Enter');await ar('line');
  assert.equal(await p.locator('#ar-body a:has-text("核对原票")').count(),0);
  await has(/原票复查/,'#ar-body');await fill('proofRef','GZ-BSP-100');await shot('07-original');
  await ar('resolve');assert.equal(await p.locator('[data-ar=line]').count(),0);
  assert.equal(await p.inputValue('#ar-line-search'),'HF20261017007');
  await ar('reset-line');await row('9991234567899');await has(/原票复查结果.*GZ-BSP-100/,'#ar-body');await shot('08-proof');await close();
  await has(/1,480.00.*1,380.00.*100.00.*GZ-BSP-100/);
  const download=p.waitForEvent('download');await ar('export-detail');
  assert.match(fs.readFileSync(await(await download).path(),'utf8'),/GZ-BSP-100.*HF20261017007/);
  await ar('line');await ar('unmatch');await has(/历次差异依据.*GZ-BSP-100/);
  console.log('PASS 同票差额人工确认、原地登记原票凭据、筛选返回、导出及撤销后留痕');
  await p.evaluate(()=>{const R=AirReconciliation,d=R.load();d.sheets=d.sheets.filter(x=>x.account!=='P10');R.save(d);});
  await go(desk+'?kind=平台订单');await ar('new');
  await click('[data-ar=amend][data-id="1"]');await fill('ref','CA-ALT');await ar('amended');await ar('apply-import');await ar('open-sheet');
  await row('CA-ALT');await has(/同订单流水号不同.*CA-PAY-10/,'#ar-body');await ar('match');await has(/金额一致/);
  await ar('back');await link('供应商账单');await click('[data-rec-action=air-sources]');
  await p.waitForSelector('.rec-overlay.show');await shot('09-contracts');
  await p.fill('#recAirFind','ag-hf10');
  assert.equal(await p.locator('.rec-air-source:visible').count(),3);
  await p.fill('#recAirFind','EU-HF10-01');
  assert.equal(await p.locator('.rec-air-source:visible').count(),1);
  await p.fill('#recAirFind','无此依据');await p.waitForSelector('#recAirEmpty:visible');
  await p.fill('#recAirFind','hf10-ap01');
  await click('.rec-line-card [data-rec-open="HFGYDZ003"]');await has(/HF10-AP01/,'.rec-body');
  await has(/HFGYDZ003/,'.rec-body');assert.deepEqual(errors,[]);
  console.log('PASS 同订单异流水人工核对、从协议节点直接查原对账单');
 }catch(e){
  console.error(p.url(),(await text()).slice(-480));if(process.env.AIR_EVIDENCE)await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,'error.png')});throw e;
 }finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
