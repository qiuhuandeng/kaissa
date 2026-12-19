// 项目根目录执行，可传本地网页预览地址，AIR_EVIDENCE 指定截图目录。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});p.setDefaultTimeout(4800);
 const go=async file=>{await p.goto(new URL(file,base).href);assert.deepEqual(errors,[]);};
 const click=s=>p.locator(s).first().click();
 const action=prefix=>(a,k)=>click('[data-'+prefix+'="'+a+'"]'+(k?'[data-id="'+k+'"]':''));
 const text=async(s='body')=>(await p.locator(s).first().innerText()).replace(/\s/g,'');
 const fill=(k,v)=>p.locator('[name="'+k+'"]').fill(String(v));
 const byName=label=>p.getByText(label,{exact:true}).first().click();
 async function shot(name,selector){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  if(selector)await p.locator(selector).first().evaluate(e=>e.scrollIntoView({block:'center'}));
  await p.waitForTimeout(340);
  await p.locator('#ar-toast').waitFor({state:'hidden'});
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 const ar=action('ar'),rec=action('rec-action'),url='finance/air-reconciliation.html';
 const has=async (regex,s='body')=>assert.match(await text(s),regex);
 const close=()=>click('#ar-footer [data-ar=close]');
 const file=async(name,buffer)=>{
   await p.setInputFiles('#ar-file',{name,mimeType:name.endsWith('pdf')?'application/pdf':'text/csv',buffer:Buffer.from(buffer)});
   await p.waitForFunction(n=>document.querySelector('#ar-file-note')?.textContent.includes(n),name);
 };
 const noOverflow=async()=>{
   const sizes=await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
   assert.equal(sizes[0],sizes[1]);
 };
 try{
  await go(url+'?actor=ticket');
  for(const width of [1440,1100,800]){
    await p.setViewportSize({width,height:900});await noOverflow();
    assert.equal(await p.locator('td.ar-sticky').first().evaluate(e=>getComputedStyle(e).position),'sticky');
  }
  await shot('narrow');
  await p.setViewportSize({width:1440,height:960});
  await p.fill('#ar-search','1017001');await ar('search');await ar('detail');
  await ar('import');await has(/重复交易/,'#ar-body');
  const dl=p.waitForEvent('download');await ar('template');const template=fs.readFileSync(await(await dl).path(),'utf8').trim();
  assert.equal(template.split('\n').length,1);assert.match(template,/航司订单号/);
  await ar('apply-import');await has(/纳入核对0笔重复跳过3笔/);await close();
  await ar('suggest');await has(/92,500.00.*93,000.00.*-500.00/);await shot('bsp');
  await p.selectOption('#ar-line-filter','系统缺记录');await ar('line');
  await p.selectOption('#ar-body [name=result]',{label:'原单调整已核实'});
  await has(/9997000000001.*ACM1017/,'#ar-body');await shot('original');
  await fill('proofRef','GZ-ACM-1017');
  await p.locator('.page-tab').first().evaluate(link=>link.click());
  await has(/当前内容未保存/,'#ar-confirm');await ar('confirm-no');
  assert.equal(await p.inputValue('#ar-body [name=proofRef]'),'GZ-ACM-1017');
  await fill('proofDelta',-499);await ar('resolve');await p.locator('#ar-error:visible').waitFor();
  await fill('proofDelta',-500);await ar('resolve');assert.equal(await p.inputValue('#ar-line-filter'),'系统缺记录');
  await p.selectOption('#ar-line-filter','');await click('tr:has-text("ACM1017") [data-ar=line]');
  await has(/原票复查结果.*GZ-ACM-1017/,'#ar-body');await shot('return');await close();
  const detailFile=p.waitForEvent('download');await ar('export-detail');
  const csv=fs.readFileSync(await (await detailFile).path(),'utf8');assert.match(csv,/GZ-ACM-1017/);assert.match(csv,/ACM1017/);
  const review=async()=>{await ar('submit');assert.equal(await p.getByText('进入复核',{exact:true}).count(),0);
    await go('approval/approvals.html?business=airrecon&id=HFDZ20261017001');await ar('review');};
  await review();await ar('reject');
  await has(/退回补充/);await byName('返回本期对账');await review();await ar('approve');
  await byName('返回本期对账');await ar('payment');await has(/本期账单¥92,500.00.*原核对差额¥-500.00/,'#ar-body');
  await ar('connect-payment');assert.match(p.url(),/air-reconciliation/);await ar('payment');await has(/SF05/,'#ar-body');
  assert.equal(await p.locator('[data-ar=connect-payment]').count(),0);await go('finance/air-funds.html?tab=付款办理&keyword=SF05');
  await has(/92,500.00/);assert.equal(await p.locator('[data-payable="SF05"]').count(),1);
  console.log('PASS 正式账单与系统原差额 -500，原行核实更正凭据，退回重提，原 SF05 唯一，重复三笔跳过、空模板');
  await go(url);await ar('calendar');await ar('calendar-edit');await fill('debit','2026-10-24');await ar('calendar-save');
  await has(/已用于付款/,'#ar-error');await ar('close');await ar('confirm-yes');
  await ar('calendar');await click('[data-ar=calendar-edit][data-id=""]');await ar('calendar-save');
  await ar('calendar');await has(/2027-01-06/,'#ar-body');await p.locator('tr:has-text("2027-01-06") [data-ar=calendar-edit]').first().click();
  await fill('debit','2027-01-07');await ar('calendar-save');await ar('calendar');await p.locator('tr:has-text("2027-01-07") [data-ar=calendar-edit]').first().click();await has(/调整前.*2027-01-06/);await close();
  // 另起演示账套，保留日报原票，清空同一期的预置对账结果。
  await p.evaluate(()=>{const R=AirReconciliation,d=R.seed();d.sheets=d.sheets.filter(x=>x.kind!=='BSP账单');R.save(d);});
  await go(url);await ar('new');
  await p.setViewportSize({width:800,height:900});await noOverflow();
  await p.setViewportSize({width:1440,height:960});await has(/9991234567899.*1380/,'#ar-body');
  await file('invalid.pdf','invalid');await has(/未读入invalid.pdf.*保留默认演示资料/);
  await file('missing.pdf',pdf(['Page 1/2','9991234567899 TICKET 2026-10-17 1380']));
  await has(/缺第2页/);await ar('apply-import');await has(/尚未建单.*纳入核对0笔/);await ar('retry');
  await file('daily.pdf',pdf(['Page 1/1','9991234567899 TICKET 2026-10-17 1380','UNRECOGNIZED']));
  await has(/未识别/,'#ar-preview');await shot('pdf');
  await ar('apply-import');await has(/纳入核对1笔/);await ar('open-sheet');await ar('submit');await has(/补齐待核账单/);await ar('import');
  await click('[data-ar=amend][data-id="1"]');await fill('ref','RF-1');await fill('date','2026-10-17');
  await p.selectOption('#ar-body [name=kind]','退票');await fill('original','9991234567899');await fill('amount','-100');await fill('originalDate','2026-09-09');
  await ar('amended');await ar('apply-import');await has(/纳入核对1笔重复跳过1笔/);await close();await ar('suggest');await has(/退款跨期/);
  await ar('import');await file('other.csv',template+'\n9991234567899,出票,2026-10-17,1380');
  await has(/重复交易/);await ar('apply-import');await close();
  await ar('sources');await has(/HF20261017007/);await ar('sync');
  await ar('back');await p.fill('#ar-search','9991234567899');await ar('search');await noOverflow();
  assert.equal(await p.locator('[data-ar=detail]').count(),1);await ar('detail');
  console.log('PASS 年度日历跨年调整、已用保护，已核原票 1380，真实文件 PDF 缺页、未识别行修正、退款跨期、CSV 重复与读取失败');
  await go(url+'?kind=平台订单');await ar('new');await ar('apply-import');await ar('open-sheet');await ar('suggest');
  await has(/1,000.00.*10,000.00.*3,500.00.*2,000.00.*5,500.00/);await has(/已付未提结算/);await shot('platform');
  await click('tr:has-text("CA-RF-10") [data-ar=line]');assert.equal(await p.getByText('查平台流水',{exact:true}).count(),0);
  await has(/CA-PAY-10/,'#ar-body');
  await has(/CA-RF-10/,'#ar-body');await close();await ar('back');await p.evaluate(()=>{const R=AirReconciliation,d=R.load();d.sheets=d.sheets.filter(x=>x.account!=='P10');R.save(d);});await go(url+'?kind=平台订单');await ar('new');
  await click('[data-ar=amend][data-id="2"]');await fill('original','WRONG');await ar('amended');await ar('apply-import');await ar('open-sheet');await ar('suggest');
  await has(/原扣款不符/);await click('tr:has-text("CA-RF-10") [data-ar=line]');await has(/同号记录不符.*CA-PAY-10/);await close();
  console.log('PASS 平台期末 5500，净消耗 3500，已付未提，原地核对原扣款，错扣款同额不匹配');
  await go(url+'?kind=银行流水');await ar('detail');await ar('suggest');await has(/多笔候选/);await click('tr:has-text("BANK-A02") [data-ar=line]');
  await p.locator('#ar-body [name=match]').nth(2).check();await p.locator('.ar-amount').nth(2).fill('4000');await ar('match');
  await has(/2,000.00.*部分未达/);await shot('bank','#ar-line-filter');await ar('back');await ar('new');await ar('create');
  await has(/DEMO-PARTIAL-1000/);await ar('import');await ar('apply-import');await close();await ar('suggest');
  await click('tr:has-text("DEMO-PARTIAL-1000") [data-ar=line]');await has(/HF20261017F02/,'#ar-body');await close();
  await go(url+'?kind=内部供票');await ar('detail','HFDZ20261017005');await ar('suggest');await has(/80,000.00.*81,000.00.*-1,000.00/);await ar('line');await p.check('[name=match]');await ar('match');await has(/金额差异/);
  console.log('PASS 银行多候选人工分配 4000 后余 2000，到账认款查原订单，内部已接少 1000');
  await go(url);await byName('供应商账单');await p.waitForSelector('[data-rec-open]');await rec('air-sources');await p.waitForSelector('.rec-overlay.show');await has(/HF10-AP01/);await rec('close');
  await click('[data-rec-open="HFGYDZ003"]');await p.selectOption('[data-rec-result]','dispute');await rec('respond');await p.waitForSelector('.rec-overlay.show');await has(/供应商主张/);
  await rec('resubmit');await rec('respond');await p.waitForSelector('.rec-overlay.show');await has(/预付冲抵¥3,000.00.*申请在途¥2,000.00.*剩余可申请¥5,000.00/);await shot('supplier','.rec-related');
  assert.equal(await p.getByText('按原单请款',{exact:true}).count(),0);
  await go('finance/air-funds.html?tab=付款办理&keyword=HF10-AP01&fromSupplier=HFGYDZ003');await p.waitForSelector('[data-payable="HF10-AP01"]');await has(/5,000.00/);await byName('返回供应商对账');await p.waitForSelector('.rec-overlay.show');
  await has(/第2版/);await rec('close');await click('[data-rec-open="HFGYDZ001"]');await rec('respond');await p.waitForSelector('.rec-overlay.show');await has(/净实付¥128,000.00.*剩余可申请¥0.00/);
  assert.equal(await p.locator('.rec-related a:has-text("请款")').count(),0);
  assert.equal(await p.getByText('查看原付款',{exact:true}).count(),0);
  await go('finance/air-funds.html?tab=付款办理&keyword=INVENTORY%3AAIR-204%3A0');await p.waitForSelector('[data-payable="INVENTORY:AIR-204:0"]');await has(/已结清/);
  console.log('PASS 票代异议重提第 2 版，已抵 3000、在途 2000，原单可请 5000，包机已清 128000 不重付');
  await go('tour/supplier-reconciliation.html');assert.equal(await p.locator('[data-rec-id]').count(),5);
  await rec('create');await p.check('[data-rec-select="C04"]');await has(/6,000.00/,'#recSelectionTotal');await rec('submit');
  assert.equal(await p.locator('.rec-list [data-rec-id]').count(),6);
  await click('[data-rec-open="DZ20260926003"]');await click('.rec-related a:has-text("付款申请")');
  await p.waitForURL(/fulfillment-cost.html.*view=payment/);await has(/DZ20260926003.*11,000.00/);
  assert.deepEqual(errors,[]);console.log('PASS 普通供应商对账五张原单及原付款申请页，三档宽度，脚本无异常');
 }catch(e){console.error(p.url(),(await text()).slice(-260));throw e;}finally{await p.close();}
}
function pdf(lines){
 const content='BT /F1 12 Tf 42 750 Td '+lines.map(l=>'('+l+') Tj').join(' 0 -20 Td ')+' ET\n';
 const objs=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
 '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
 '<< /Length '+content.length+' >>\nstream\n'+content+'endstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 let s='%PDF-1.4\n',xref='0000000000 65535 f \n';
 for(const [i,o] of objs.entries()){xref+=String(s.length).padStart(10,'0')+' 00000 n \n';s+=(i+1)+' 0 obj\n'+o+'\nendobj\n';}
 return Buffer.from(s+'xref\n0 6\n'+xref+'trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n'+s.length+'\n%%EOF');
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
