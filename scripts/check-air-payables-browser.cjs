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
 const af=action('af'),ab=action('ab');
 const text=async(s='body')=>(await p.locator(s).first().innerText()).replace(/\s/g,'');
 const fill=(k,v)=>p.locator('[name="'+k+'"]').fill(String(v));
 const byName=label=>p.getByText(label,{exact:true}).first().click();
 const entry='finance/air-funds.html?tab=付款办理',group='EU20261014001',detail='finance/air-settlement.html?id=HFJS20261017001',src='HFCA10-01';
 const row='[data-payable="HF10-AP01"]';
 async function shot(name,selector){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  if(selector)await p.locator(selector).first().evaluate(e=>e.scrollIntoView({block:'center'}));
  await p.waitForTimeout(340);
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 const state=()=>p.evaluate(()=>{
  const f=AirFunds.load(),s=f.sources.find(s=>s.id==='HFCA10-01'),v=AirPayables.view(f,s);
  return [v.paid,v.occupied,v.available,v.requests.length,v.slips.filter(e=>e.cleared).length];
 });
 const execute=async(result,amount,ref)=>{
  await af('execute');await p.locator('[name=result]').selectOption(result);
  if(amount)await fill('executeAmount',amount);
  else assert.ok(await p.locator('[name=executeAmount]').evaluate(e=>e.readOnly));
  await fill('ref',ref);await af('save-execute');
 };
 try{
  await go(detail);
  await ab('submit-settlement');await go('approval/approvals.html?business=air&kind=settlement&id=HFJS20261017001');
  await click('[data-ab=decision][data-id$="通过"]');await ab('review','settlement|HFJS20261017001');
  await click('[data-ab=decision][data-id$="通过"]');await byName('返回原结算');
  await ab('send');await ab('send-confirm');
  await go('tour/fulfillment-cost.html?tab=internal-air&group='+group+'&supply=HFJS20261017001');await p.locator('#aic-checked').check();await click('[data-aic=accept]');
  await byName('返回航服原单核对');await ab('tab','收付明细');await go('finance/air-funds.html?due=1&settlement=HFJS20261017001');
  await af('due-collect');await af('collection-submit');await af('pay-result');await af('save-pay');
  await go(detail);await ab('tab','收付明细');assert.match(await text('#ab-drawer-body'),/实收¥81,000.00未收¥0.00/);
  assert.equal(await p.locator('#ab-drawer a[href*="due=1"]').count(),0);
  await go(entry+'&keyword=HFCA10-01');await p.locator('[data-payable="HFCA10-01"]').waitFor();
  assert.equal(await p.locator('[data-payable]').count(),1);
  await af('ap-reset');assert.equal((await text('a.nav-item.active')),'付款与预付');
  for(const width of [1440,1024,768]){
   await p.setViewportSize({width,height:960});
   assert.ok(await p.locator(row).evaluate(tr=>{
    const tail=tr.cells[8],wrap=tr.closest('.table-wrap'),right=wrap.getBoundingClientRect().right;
    return document.documentElement.scrollWidth<=innerWidth+1&&getComputedStyle(tail).position==='sticky'&&
     tail.getBoundingClientRect().width>=138&&tail.querySelector('button:last-child').getBoundingClientRect().right<=right;
   }),'固定列 '+width);
  }
  await p.setViewportSize({width:1440,height:960});
  assert.match(await text(row),/10,000.00.*3,000.00.*2,000.00.*2,000.00.*5,000.00/);await shot('01-due');
  await p.selectOption('[data-ap-filter=due]','有款退回');await af('ap-search');assert.match(await text('.af-due-table'),/退回¥500/);
  await af('ap-reset');await p.fill('#af-search',group);await af('ap-search');
  const [exported]=await Promise.all([p.waitForEvent('download'),af('export')]);
  const data=fs.readFileSync(await exported.path(),'utf8');assert.match(data,/EU20261014001/);assert.doesNotMatch(data,/AG-HF10/);
  await af('ap-apply',src);assert.equal(await p.locator('[name=amount]').inputValue(),'40000');
  assert.deepEqual(await p.locator('[data-confirmation-allocation]').evaluateAll(xs=>xs.map(x=>x.value)),['20000','20000']);
  await shot('02-request','[data-confirmation-allocation]');await af('save-request');
  const rid=await p.evaluate(()=>AirFunds.load().requests.find(x=>x.source==='HFCA10-01').id);
  assert.deepEqual(await state(),[40000,40000,0,1,0]);
  await click('#af-footer a[href*="approvals"]');await af('review-yes');await click('#af-footer a[href*="air-funds.html"]');await p.locator('#af-footer [data-af=execute]').waitFor();
  assert.deepEqual(await state(),[40000,40000,0,1,0]);
  await execute('结果待查',25000,'QUERY-HF10');await af('request',rid);
  assert.match(await text('#af-footer'),/查询结果/);assert.deepEqual(await state(),[40000,40000,0,1,0]);
  await execute('成功',null,'HF10-BANK-1');
  assert.deepEqual(await state(),[65000,15000,0,1,0]);await af('request',rid);
  await af('ap-clear');await af('confirm-yes');
  await execute('失败',15000,'银行未扣款');assert.deepEqual(await state(),[65000,0,15000,1,1]);
  await af('request',rid);await execute('成功',15000,'HF10-BANK-2');
  assert.deepEqual(await state(),[80000,0,0,1,1]);await af('request',rid);
  await af('ap-clear');await af('confirm-yes');assert.deepEqual(await state(),[80000,0,0,1,2]);
  assert.equal(await p.locator('[data-af=ap-clear]').count(),0);
  await shot('03-slips','#af-body table:last-of-type tr:has-text("HF10-BANK-1")');
  await go(entry+'&purchase='+src);assert.match(await text('#af-body'),/HF10-BANK-1.*HF10-BANK-2/);
  assert.equal(await p.locator('[data-af=purchase-pay]').count(),0);
  await go(detail);await ab('tab','收付明细');assert.match(await text('#ab-drawer-body'),/实付¥80,000.00未付¥0.00/);
  assert.equal(await p.locator('#ab-drawer a[href*="air-funds"]').count(),0);
  assert.match(await text('#ab-drawer-body'),/HF10-BANK-1.*HF10-BANK-2/);await shot('04-cleared');
  for(const key of ['HF20261017S01','HF20261017S02']){
   await ab('order-view',key);
   const result=await text('#ab-drawer-body');assert.match(result,/当前实付¥40,000.00/);assert.match(result,/HF10-BANK-1/);
   assert.equal(result.includes('HF10-BANK-2'),key.endsWith('2'));await p.keyboard.press('Escape');
  }
  await ab('tab','结算记录');assert.match(await text(),/审批时实付¥40,000.00/);await shot('05-version');
  await go('tour/air-teams.html');await p.locator('.at-list tr').filter({hasText:group}).locator('[data-at=open]').first().click();
  await click('[data-at=view][data-id="收付款"]');assert.match(await text(),/HF10-BANK-1.*HF10-BANK-2/);
  await shot('06-team');
  console.log('三档宽度、筛选导出、原确认单合并、未知查询、分次执行、失败恢复、两笔回单核销、原审批版本和团队余额通过');
  await go(entry);await click(row+' a[href*="prepayment-offset"]');await p.locator('#prepaymentDetailDrawer.show').waitFor();
  assert.match(await text('#prepaymentDetailDrawer'),/PP-HF10-01/);
  await click('#prepaymentDetailDrawer .modal-footer button');
  const work=async(kind,n,shotName)=>{
   await click('[data-air-advance] [data-open-work]');await p.selectOption('#airAdvanceKind',kind);
   if(n)await p.fill('#airAdvanceValue',String(n));
   if(shotName)await shot(shotName,'#airAdvanceValue');
   await click('#workSubmitButton');await p.locator('#prepaymentWorkDrawer.show').waitFor({state:'hidden'});
  };
  await work('分摊',500);await work('转团',1000,'07-transfer');await work('冲抵',1000,'08-offset');
  await work('确认抵用');await work('退回',500);
  await click('[data-air-advance] [data-open-detail]');await click('[data-detail-tab="balance"]');
  assert.match(await text('#prepaymentDetailDrawer'),/转出.*转入/);if(process.env.AIR_EVIDENCE)await p.waitForTimeout(2700);await shot('09-advance','#balanceRows');
  await go(entry);assert.match(await text(row),/抵用¥4,000\.00¥500\.00¥2,000\.00¥4,000\.00/);
  assert.deepEqual(await p.evaluate(()=>{const f=AirFunds.load(),v=AirPayables.balance(f,f.vendorAdvances[0]);return [v.applied,v.returned,v.remaining,v.unassigned]}),[4000,500,5500,2000]);
  console.log('原集团供应商预付抽屉完成分摊、转团、冲抵及确认、登记退回，付款页可申请余额同步为 4,000');
  await go('finance/air-funds.html?tab=平台预付');await af('platform','P10');
  const t=await text('#af-body');
  assert.match(t,/净票款¥3,500.00期末余额¥5,500.00/);assert.match(t,/原扣款CA-PAY-10/);
  await shot('10-platform');await shot('11-movements','#af-body tr:has-text("CA-RF-10")');
  await af('movement');await p.selectOption('[name=kind]','退款回余额');await fill('amount',100);
  await af('save-movement');assert.match(await text('#af-body'),/净票款¥3,400.00期末余额¥5,600.00/);
  await af('movement');await p.selectOption('[name=kind]','退回银行');await fill('amount',100);await af('save-movement');
  assert.match(await text('#af-body'),/净票款¥3,400.00期末余额¥5,500.00/);
  assert.deepEqual(errors,[]);console.log('平台四类合计和原扣款反查通过，退回银行不改变净票款');
 }catch(error){console.error(p.url(),(await text()).slice(-390));throw error;}
 finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
