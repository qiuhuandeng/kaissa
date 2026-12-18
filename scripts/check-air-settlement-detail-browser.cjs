// 单笔业务结算。可传本地预览网址，AIR_EVIDENCE 指定截图目录。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/finance/air-settlement.html',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 const p=await b.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai'});
 p.setDefaultTimeout(5000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const go=(params='')=>p.goto(base.href+params);
 const drawer=p.locator('#ab-drawer.show');
 const act=(action,key)=>p.locator('[data-ab="'+action+'"]'+(key?'[data-id="'+key+'"]':'')+':visible').first().click();
 const detail=()=>drawer.locator('[data-as-main]').innerText();
 const summary=()=>drawer.locator('.ab-summary').innerText();
 const id=()=>new URL(p.url()).searchParams.get('id');
 const record=()=>p.evaluate(k=>AirBusiness.load().settlements.find(s=>s.id===k),id());
 const noPopup=async()=>assert.equal(await p.locator('#ab-confirm.show,.modal-overlay.show:not(.drawer-overlay)').count(),0);
 async function shot(name){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  await p.waitForTimeout(380);
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 async function fit(){
  for(const width of [768,1024,1440]){
   await p.setViewportSize({width,height:960});
   await drawer.evaluate(d=>Promise.allSettled(d.querySelector('.drawer-modal').getAnimations().map(a=>a.finished)));
   assert.ok(await drawer.evaluate(d=>{
    const rect=d.querySelector('.drawer-modal').getBoundingClientRect();
    return document.documentElement.scrollWidth<=innerWidth+1&&rect.left>=-1&&rect.right<=innerWidth+1&&
     [...d.querySelectorAll('.modal-body,.modal-footer,.ab-summary')].every(e=>e.scrollWidth<=e.clientWidth+1);
   }),'抽屉溢出 '+width);
  }
 }
 try{
  await go();await p.fill('#ab-keyword','EU20261014001');await p.press('#ab-keyword','Enter');
  const row=p.locator('.as-list tbody tr').filter({hasText:'EU20261014001'}).first();
  await row.getByText('结算',{exact:true}).click();
  assert.equal(id(),'HFJS20261017001');await noPopup();await fit();
  assert.equal(await drawer.locator('.as-orders').count(),0);
  assert.match((await summary()).replace(/\s/g,''),/供票收入¥81,000.00采购成本¥80,000.00毛利¥1,000.00毛利率1.23%/);
  assert.match(await detail(),/81,000.00 手动推送为团期成本/);
  assert.equal(await drawer.locator('a[href*="air-funds"]').count(),0);
  assert.ok(await drawer.locator('[data-ab=submit-settlement]').isEnabled());await shot('01-internal');
  assert.match(await detail(),/未收\s*¥31,000.00/);assert.match(await detail(),/未付\s*¥40,000.00/);
  assert.match(await detail(),/本单可先提交结算/);
  await act('tab','业务明细');assert.equal(await drawer.locator('.as-orders tbody tr').count(),2);
  await act('tab','收付明细');
  assert.equal(await drawer.locator('a[href*="air-funds"]').count(),0);await shot('02-cash');
  await act('order-view','HF20261017S01');await p.keyboard.press('Escape');
  assert.equal(await drawer.locator('.as-tabs [aria-pressed=true]').innerText(),'收付明细');assert.ok(await drawer.locator('.as-cash').count());
  await act('back');assert.equal(await drawer.count(),0);
  assert.equal(await p.inputValue('#ab-keyword'),'EU20261014001');assert.equal(id(),null);
  console.log('内部团两单合结，区分团期接收价和采购成本，收付款就地核对，返回保留页签及筛选');
  await go('?keyword=HF20261017S05');await act('ledger-start');
  const single=id();assert.ok(single);
  assert.ok(await drawer.locator('[data-ab=submit-settlement]').isDisabled());await act('edit-settlement');
  await p.fill('[name=cost]','2650');await p.fill('[name=basis]','航司采购确认单 05');await p.selectOption('[name=confirmed]','1');
  assert.doesNotMatch(await drawer.locator('#ab-settlement-form h2').innerText(),/待补/);
  assert.ok(await drawer.locator('[name=estimate]').isHidden());
  assert.match(await summary(),/350.00/);assert.match(await summary(),/11.67%/);await fit();await shot('03-maintain');
  await drawer.locator('#ab-drawer-footer [data-ab=close]').click();await noPopup();
  await drawer.locator('.as-prompt [data-ab=confirm-cancel]').click();assert.equal(await p.inputValue('[name=cost]'),'2650');
  await act('save-settlement');assert.equal(id(),single);assert.equal((await record()).lines[0].cost,2650);
  await act('edit-settlement');await p.fill('[name=cost]','2600');await p.keyboard.press('Escape');
  await drawer.locator('.as-prompt [data-ab=confirm-ok]').click();assert.match(await summary(),/350.00/);await noPopup();
  await act('submit-settlement');assert.equal((await record()).state,'审核中');assert.equal(id(),single);
  assert.equal(await drawer.locator('[data-ab=submit-settlement]').count(),0);await shot('04-review');
  await act('withdraw-settlement');await act('void-settlement');await noPopup();
  await drawer.locator('.as-prompt [data-ab=confirm-cancel]').click();assert.equal((await record()).state,'草稿');
  console.log('散客补成本试算、取消退出、保存、放弃修改、提交及撤回均在同一抽屉，作废可取消');
  await go('?keyword=HF20261017003');await act('ledger-start');
  assert.match(await detail(),/李梅 · CA1501 · 失败/);await shot('05-missing');
  await act('tab','客票明细');assert.match(await detail(),/李梅/);assert.match(await detail(),/CA1501/);await fit();
  await go('?keyword=HFS08-WT02');await act('ledger-start');assert.equal((await record()).lines.length,2);
  assert.match(await detail(),/月结 · 客户账单核收/);assert.match(await summary(),/650.00/);await shot('06-monthly');
  await noPopup();assert.deepEqual(errors,[]);console.log('客票缺项及外部委托团月结，三档宽度和页面脚本检查通过');
 }catch(e){console.error(p.url(),errors);throw e;}
 finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
