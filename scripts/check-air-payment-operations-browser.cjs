// 航服付款与预付，参数可传项目预览网址。默认打开本地原型。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/finance/air-funds.html',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5500);
 const go=(params={})=>p.goto(base.href+'?'+new URLSearchParams({tab:'付款办理',...params}));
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
 if(process.env.AIR_EVIDENCE)fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
 const current=async id=>(await loaded()).requests.find(r=>r.id===id);
 const changeAccount=()=>p.evaluate(()=>{
  const f=AirFunds.load(),a=AirFunds.accountRecords(f).find(a=>a.id==='AIR-ACC-HU-CNY');a.version++;
  AirFunds.save(f);
 });
 const approve=async()=>{await click('#af-footer a[href*="approvals"]');await af('review-yes');await click('#af-footer a[href*="air-funds.html"]');await p.locator('#af-footer [data-af=execute]').waitFor();};
 const bank=async(result,amount,ref)=>{
  await af('execute');await select('result',result);
  if(amount)await fill('executeAmount',amount);
  await fill('ref',ref);await af('save-execute');
 };
 try{
  await go({keyword:'AG-HF10'});await width(1440);await shot('01-due');
  await af('ap-apply','HF10-AP01');assert.equal(await value('amount'),'5000');assert.match(await value('basis'),/AG-HF10.*EU-HF10-01/);
  await has(/实付净额¥0.00.*已抵用¥3,000.00.*付款在途¥2,000.00.*可申请¥5,000.00/);
  assert.equal(await p.locator('#af-body select[name=source]').count(),0);await width(768);await width(1440);await shot('02-apply');await close();
  await click('[data-payable="HF10-AP02"] a[href*="prepayment-offset"]');
  await p.locator('#prepaymentDetailDrawer.show').waitFor();await click('#prepaymentDetailDrawer .modal-footer button');
  await click('[data-air-advance] [data-open-work]');assert.equal(await p.inputValue('#airAdvanceTo'),'HF10-AP02');
  assert.equal(await p.inputValue('#airAdvanceValue'),'2000');await shot('03-vendor');await click('#workSubmitButton');
  await go({keyword:'HF10-AP02'});await has(/含待抵¥2,000.00.*¥6,000.00/,'[data-payable="HF10-AP02"]');
  await click('[data-payable="HF10-AP02"] a[href*="prepayment-offset"]');
  await p.locator('#prepaymentDetailDrawer.show').waitFor();await click('#prepaymentDetailDrawer .modal-footer button');await click('[data-air-advance] [data-open-work]');
  assert.equal(await p.inputValue('#airAdvanceKind'),'确认抵用');await click('#workSubmitButton');
  await go({keyword:'HF10-AP02'});await has(/抵用¥2,000.00.*¥6,000.00/,'[data-payable="HF10-AP02"]');
  await click('a[href*="prepayment-offset.html?air="]');await p.locator('[data-air-advance]:visible').waitFor();
  assert.equal(await p.locator('#prepaymentRows tr:visible').count(),1);
  console.log('PASS 票代预付从第二团进入，待确认只占额度，抵用后不再扣一次，通用预付入口打开航服列表');
  const src='INVENTORY:AIR-204:1';
  await go({keyword:'AIR-204'});assert.equal(await p.locator('[data-payable="'+src+'"]').count(),1);
  await af('ap-apply',src);await has(/海南航空.*HU-CH-2026-01.*二押/);
  assert(!await visible('save-request'));await fill('amount',50000);await af('account');await width(768);await width(1024);
  assert.equal(await p.locator('select[name=accountId] option[value="AIR-ACC-HU-PENDING"]').count(),0);
  await shot('04-account');await af('select-account');assert.equal(await value('amount'),'50000');
  await af('save-request');const id=(await loaded()).requests.find(x=>x.source===src).id;
  await click('#af-footer a[href*="approvals"]');await has(/二押.*中国银行9012.*付款在途.*50,000.00.*78,000.00/);
  await width(768);await width(1440);await shot('05-approval');
  await changeAccount();await p.reload();assert(!await visible('review-yes'));await has(/审核版本已变化/);await af('review-no');
  await click('#af-footer a[href*="air-funds.html"]');await af('new-request',id);await af('account');await af('select-account');await af('save-request');
  await approve();await changeAccount();await p.reload();assert(!await visible('execute'));await click('#af-footer a[href*="approvals"]');
  await shot('06-changed');await af('return-payment');await af('confirm-yes');assert.equal((await current(id)).state,'退回补充');
  await click('#af-footer a[href*="air-funds.html"]');await af('new-request',id);await af('account');await af('select-account');await af('save-request');await approve();
  assert.equal((await loaded()).requests.filter(x=>x.source===src).length,1);
  console.log('PASS 机位与项目二押共用原依据，账户变更在审批、执行前复核，待审账户不可引用，原单退回重提');
  await bank('结果待查',18000,'BANK-Q12');
  await go({request:id});await af('execute');await width(768);await width(1440);
  assert.equal(await value('executeAmount'),'18000');assert(!await p.locator('[name=executeAccount]').isEditable());await has(/BANK-Q12/);await shot('07-query');
  await fill('ref','BANK-R12');await af('save-execute');
  await go({request:id});await bank('成功',32000,'BANK-R12');await has(/回执已存在/,'#af-error');assert.equal((await current(id)).executedAmount,18000);
  await fill('ref','BANK-R13');await af('save-execute');
  await go({request:id});await has(/BANK-R12.*BANK-Q12.*BANK-R13/);await af('ap-clear');await af('confirm-yes');await af('ap-clear');await af('confirm-yes');
  assert.equal(await p.locator('[data-af=ap-clear]').count(),0);await shot('08-slips');
  await close();await af('ap-view','requests');await p.fill('#af-search','BANK-R12');await af('search');
  assert.equal(await p.locator('#air-funds-app tbody tr').count(),1);await has(/50,000.00.*已完成/,'#air-funds-app tbody');
  console.log('PASS 待查金额与我方账户锁定，两个回单各核销一次，重复回单不入账，按首笔回单查原申请');
  await go({keyword:'AIR-204'});await p.evaluate(()=>{
   const rows=AirInventory.load();rows.find(r=>r.id==='AIR-204').agreement='OTHER';AirInventory.save(rows);
  });await p.reload();await has(/采购与项目资料不一致/,'[data-payable="INVENTORY:AIR-204:1"]');
  assert.equal(await p.locator('[data-payable="INVENTORY:AIR-204:1"] [data-af=ap-apply]').count(),0);
  await af('ap-reset');assert(await p.locator('[data-payable="HF10-AP01"] [data-af=ap-apply]').isVisible());
  await go({keyword:'HFCA10-01'});await af('ap-apply','HFCA10-01');await width(768);await width(1440);
  assert.deepEqual(errors,[]);console.log('PASS 原合同冲突只影响对应项目，普通票代和原团确认单可继续办理');
 }catch(e){
  console.error(p.url(),errors,(await text('body')).slice(-470));if(process.env.AIR_EVIDENCE)await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,'error.png')});throw e;
 }finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
