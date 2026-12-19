// 账单经办实操，可另传预览地址。AIR_EVIDENCE 指定留图目录。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const url=new URL('merchant/finance/air-bills.html',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 const p=await browser.newPage({viewport:{width:1440,height:960},acceptDownloads:true,timezoneId:'Asia/Shanghai'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(6000);
 const go=(term='')=>p.goto(url.href+(term?'?keyword='+encodeURIComponent(term):''));
 const act=(name,id)=>p.locator('[data-bill="'+name+'"]'+(id?'[data-id="'+id+'"]':'')).first().click();
 const text=async(s='#air-bills')=>(await p.locator(s).first().innerText()).replace(/\s+/g,'');
 const count=s=>p.locator(s).count(),choose=value=>p.selectOption('[name=method]',value);
 const disputed=id=>p.locator('[name=disputed][value="HFZD09-'+id+'"]');
 const check=async()=>{
  for(const width of [768,1024,1440]){
   await p.setViewportSize({width,height:960});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
    [...document.querySelectorAll('#ab-drawer.show .modal-body,.bill-figures,.bill-preview')].every(el=>el.scrollWidth<=el.clientWidth+1)),'页面或抽屉越界 '+width);
  }
 };
 async function shot(name){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});await p.waitForTimeout(390);
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 async function download(action){
  const [file]=await Promise.all([p.waitForEvent('download'),act(action)]);
  return fs.readFileSync(await file.path(),'utf8');
 }
 try{
  await go('9990916000002');assert.equal(await count('.bill-list tbody tr'),1);
  await act('open');const billURL=p.url();
  await check();const original=await download('issue');
  assert.equal(original.split('\r\n').length,4);assert.doesNotMatch(original,/采购|成本|毛利|远航/);
  await act('confirm');assert.equal(await count('#bill-options input:visible'),0);
  assert.match(await text('#bill-reply'),/确认3笔¥12,000.00/);
  await check();await shot('02-whole');
  await choose('分行确认');assert.equal(await count('#bill-options :checked'),0);
  assert.ok(await p.isDisabled('[data-bill=save-confirm]'));
  await p.fill('#bill-find','王晓敏');assert.equal(await count('.bill-check-row:visible'),1);await disputed('T01').check();
  await p.fill('#bill-find','9990916000002');await disputed('P01').check();
  assert.match(await text('#bill-reply'),/确认1笔¥4,000.00争议2笔¥8,000.00/);
  await p.fill('#bill-find','查无此人');assert.ok(await p.isVisible('#bill-no-match'));
  await p.fill('#bill-find','JH-0916');assert.equal(await count('.bill-check-row:visible'),2);
  await choose('全部确认');assert.equal(await count('#bill-options :checked'),0);
  assert.equal(await count('#bill-dispute:visible'),0);assert.match(await text('#bill-reply'),/确认3笔¥12,000.00/);
  await choose('分行确认');await disputed('P01').check();await p.fill('[name=reason]','客户要求复核散客票价');
  assert.match(await text('#bill-reply'),/确认2笔¥10,000.00争议1笔¥2,000.00本版确认后可申请¥10,000.00/);
  await check();await shot('03-dispute');await act('save-confirm');
  assert.match(await text('.bill-figures'),/本期应收¥12,000.00客户已确认¥10,000.00争议金额¥2,000.00/);
  assert.match(await text('.bill-figures'),/未收余额¥12,000.00可申请收款¥10,000.00/);
  await shot('04-split');await act('disputes');assert.equal(await count('.bill-table tbody tr'),1);
  assert.match(await text('.bill-table'),/客户要求复核散客票价/);assert.equal(await count('a[href*="HFJS09-P01"]'),1);
  await act('back');assert.equal(await p.inputValue('#bill-search [name=keyword]'),'9990916000002');
  const csv=await download('export-list');assert.match(csv,/可申请收款/);assert.match(csv,/"12000","10000","1","有争议","2000"/);
  await act('reset');await shot('01-list');await p.goto(billURL);await act('prepare');
  assert.equal(await count('.bill-verify'),2);assert.doesNotMatch(await text('#bill-prepare'),/HFZD09-P01/);
  await check();await shot('05-request');await act('collect');
  assert.equal(await count('[data-bill=prepare]'),0);assert.equal(await count('a[href*="collection="]'),1);
  const second=await download('issue');assert.equal(second.split('\r\n').length,2);
  assert.ok(second.includes('HFZD09-P01'));assert.doesNotMatch(second,/HFZD09-T01|HFZD09-T02/);
  await act('confirm');assert.match(await text('#bill-reply'),/本版1笔¥2,000.00/);
  assert.equal(await count('[name=method] option[value=分行确认]'),0);
  await shot('06-reissue');await act('save-confirm');
  assert.match(await text('.bill-figures'),/客户已确认¥12,000.00.*可申请收款¥2,000.00/);
  await act('prepare');assert.equal(await count('.bill-verify'),1);await act('collect');
  assert.equal(await count('a[href*="collection="]'),2);await act('tab','确认版本');
  assert.equal(await count('.ab-version'),2);await p.locator('.ab-version summary').last().click();
  assert.match(await text(),/客户要求复核散客票价/);await shot('07-versions');
  await act('tab','账单明细');assert.equal(await count('a[href*="collection="]'),0);
  await act('tab','收款与分配');assert.equal(await count('a[href*="collection="]'),2);
  assert.deepEqual(await p.evaluate(()=>AirFunds.load().links.filter(r=>r.billContract==='JH-HF-09').map(r=>r.lines.map(l=>l.amount)).sort((a,b)=>a.length-b.length)),[[2000],[6000,4000]]);
  console.log('京华按团号、乘客、票号选争议，确认两笔 10,000 元，补出 2,000 元，两份申请分开反查');
  await go('YH-MONTH-01');await act('open');await download('issue');await act('confirm');
  assert.equal(await count('[name=method] option[value=分行确认]'),0);
  assert.match(await text('#bill-reply'),/确认2笔¥14,000.00.*可申请¥11,000.00/);
  await choose('整单退回');assert.match(await text('#bill-reply'),/争议2笔¥14,000.00.*可申请¥0.00/);
  await shot('08-return');await act('save-confirm');assert.equal(await count('[data-bill=prepare]'),0);
  await download('issue');await act('confirm');await act('save-confirm');await act('prepare');
  assert.match(await text('#bill-prepare'),/本次申请¥11,000.00/);
  await p.evaluate(()=>{
   const {bills,f}=AirBills.load(),b=bills.find(b=>b.contract==='YH-MONTH-01');
   AirBills.collect(f,b);AirFunds.save(f);
  });
  await act('collect');assert.match(await text(),/已有变化/);assert.equal(await count('[data-bill=prepare]'),0);
  assert.equal(await p.evaluate(()=>AirFunds.load().links.filter(r=>r.billContract==='YH-MONTH-01').length),1);
  console.log('远航整版确认或退回，扣除已收 3,000 元。打开抽屉后已有申请，不能重复请收');
  await go('BC-09');await act('open');await download('issue');await act('confirm');
  await p.evaluate(()=>{
   const db=AirBusiness.load(),s=db.settlements.find(x=>x.id==='HFJT09-H01');
   s.versions.push({...s.versions.at(-1),version:2});AirBusiness.save(db);
  });
  await act('save-confirm');assert.match(await text(),/原结算已变更/);assert.equal(await count('[data-bill=confirm]'),0);
  assert.equal(await count('[data-bill=prepare]'),0);
  await act('tab','确认版本');assert.match(await text('.ab-version'),/原单已变更/);
  await act('tab','账单明细');await download('issue');await act('confirm');
  assert.match(await text('#bill-reply'),/本版1笔¥300.00/);assert.deepEqual(errors,[]);
  console.log('原结算改版后旧抽屉失效，跨期补差与减免净额仍为 300 元，三档宽度通过');
 }catch(e){console.error(p.url(),(await text('body')).slice(-410),errors);throw e;}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
