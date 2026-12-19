// 从项目根目录运行，可传本机预览网址。AIR_EVIDENCE 指定留图位置。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const base=new URL('merchant/tour/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
const proof=process.env.AIR_EVIDENCE;
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai'});
 const errors=[];p.setDefaultTimeout(4000);
 p.on('pageerror',e=>errors.push(e.message));
 const pass=s=>console.log('PASS '+s);
 const go=(page='air-changes.html?actor=other')=>p.goto(new URL(page,base).href);
 const action=(a,id)=>p.locator('[data-ab="'+a+'"]'+(id?'[data-id="'+id+'"]':'')+':visible').first().click();
 const input=n=>p.locator('#ab-drawer [name="'+n+'"]:visible').first();
 const db=()=>p.evaluate(()=>AirBusiness.load());
 const get=async id=>(await db()).changes.find(c=>c.id===id);
 const count=async()=>(await db()).changes.length;
 const shot=async name=>{
  if(!proof)return;
  fs.mkdirSync(proof,{recursive:true});
  await p.locator('#ab-toast').waitFor({state:'hidden',timeout:5000});
  await p.waitForTimeout(350);
  await p.screenshot({path:path.join(proof,name+'.png'),animations:'disabled'});
 };
 const fit=async()=>{
  for(const width of [1024,768,1440]){
   await p.setViewportSize({width,height:960});await p.waitForFunction(()=>document.querySelector('#ab-drawer .drawer-modal').getBoundingClientRect().right<=innerWidth+1);
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   assert.ok(await p.evaluate(()=>{
    const drawer=document.querySelector('#ab-drawer .drawer-modal'),box=drawer.getBoundingClientRect();
    return document.documentElement.scrollWidth<=innerWidth+1&&box.left>=-1&&box.right<=innerWidth+1&&
     [...drawer.querySelectorAll('.modal-body,.ab-receipt-rows,.ab-receipt-line,.modal-footer')].every(x=>x.scrollWidth<=x.clientWidth+1);
   }),'抽屉内容外溢 '+width);
  }
 };
 const start=async(term,type)=>{
  await p.fill('#ab-keyword',term);await action('search');
  await p.getByRole('button',{name:'新增申请'}).click();await action('new-type',type);
 };
 const close=async()=>{
  await action('close');assert.equal(await p.locator('#ab-confirm.show,#ab-drawer.show').count(),0);
 };
 const scope=p.locator('[data-scope-row] [name=scope]');
 const selected=()=>p.locator('[data-scope-row]:has(input:checked)').evaluateAll(rows=>rows.map(r=>r.dataset.ticket));
 const rows=p.locator('[data-result]'),picks=p.locator('[data-receipt-pick]');
 const first='9991216000101',order='HF12-T30';
 try{
  await go();const initial=await db();
  await start('999-1216000101','升舱');
  assert.equal(await input('changeOrder').inputValue(),order);assert.deepEqual(await selected(),[first]);
  await input('saleDelta').fill('1900');await input('costDelta').fill('1480');
  assert.match(await p.innerText('#ab-change-preview'),/420\.00/);
  await fit();await shot('01-estimate');
  await p.locator('#ab-change-preview').evaluate(el=>el.scrollIntoView({block:'center'}));await shot('01-amounts');await close();
  assert.deepEqual(await db(),initial);
  await start(first,'退票');
  await p.waitForFunction(()=>document.querySelector('#ab-drawer.show .drawer-modal')?.getBoundingClientRect().right<=innerWidth+1);
  await input('saleDelta').fill('-600');await p.keyboard.press('Escape');
  await p.locator('#ab-drawer.show').waitFor({state:'detached'});
  assert.equal(await p.locator('#ab-confirm.show,#ab-drawer.show').count(),0);
  await start('9990000099090','升舱');assert.equal(await p.locator('#ab-drawer.show').count(),0);
  assert.match(await p.innerText('#ab-page-error'),/没有找到/);assert.deepEqual(await db(),initial);
  pass('按带分隔符的票号带出有效原单，退票和升舱试算不留单，查无原票不选其他订单');
  await start(first,'升舱');
  for(const i of [0,2,3,4])await scope.nth(i).check();
  await input('evidence').fill('五人升舱委托 12-17');await input('rule').fill('CA-17 费用确认');
  await input('saleDelta').fill('1500');await input('costDelta').fill('1200');
  await action('submit-change');const c=(await db()).changes[0],id=c.id;
  assert.equal(c.state,'审批中');assert.equal(c.scope.length,5);assert.equal(c.evidence,'五人升舱委托 12-17');
  await action('close');await action('reset');
  for(let i=0;i<2;i++){
   await action('change',id);await action('review','change|'+id);
   assert.match(await p.innerText('#ab-drawer-body'),/五人升舱委托/);
   await action('decision','change|'+id+'|通过');
  }
  pass('选 5 人，审批可查授权依据和本次合计，主管与财务均通过后登记结果');
  await action('change',id);await action('business',id);
  assert.equal(await rows.count(),5);
  assert.ok(await p.locator('[data-ab=save-business]').isDisabled());
  await picks.nth(0).check();await picks.nth(1).check();
  await input('ref').fill('CA-UP-02');
  const modes=p.locator('[data-result] [name=ticketMode]');
  await modes.nth(0).selectOption('换开新票');await modes.nth(1).selectOption('换开新票');
  const ticket1='9998000712100',ticket2='9998000712101';
  const changed=p.locator('[data-result] [name=newTicket]');
  await changed.nth(0).fill(ticket1);await changed.nth(1).fill(ticket1);
  await action('save-business',id);assert.match(await p.innerText('#ab-drawer-error'),/新票号已被/);
  assert.deepEqual((await get(id)).results,c.results);
  await changed.nth(1).fill(ticket2);assert.ok(await p.locator('#ab-drawer-error').isHidden());await fit();await shot('02-common');
  await action('save-business',id);const partial=await get(id);
  assert.deepEqual(partial.results.map(r=>r.state),['成功','成功','未办理','未办理','未办理']);
  assert.deepEqual(partial.results.slice(0,2).map(r=>[r.ref,r.newTicket]),[['CA-UP-02',ticket1],['CA-UP-02',ticket2]]);
  assert.equal(partial.effective,false);assert.equal(await p.locator('#ab-drawer-footer a[href*="air-funds"]').count(),0);
  pass('同一回执只覆盖勾选的两人，换开各记新票，重复票号整次不写入，三人未办不生效');
  await action('business',id);assert.equal(await rows.count(),3);
  await input('receiptStyle').selectOption('分别登记');await p.locator('[data-receipt-all]').check();
  const perRow=async(i,state,ref)=>{
   await rows.nth(i).locator('[name=state]').selectOption(state);await rows.nth(i).locator('[name=ref]').fill(ref);
  };
  await perRow(0,'成功','CA-UP-03');await perRow(1,'失败','舱位不足');await perRow(2,'结果待查','CA-PENDING-05');
  await fit();await shot('03-individual');await action('save-business',id);
  const mixed=await get(id);assert.equal(mixed.effective,false);
  assert.deepEqual(mixed.results.map(r=>r.state),['成功','成功','成功','失败','结果待查']);
  assert.equal(await p.locator('.ab-receipt-history tbody tr').count(),5);
  await p.locator('.ab-receipt-history').evaluate(el=>el.scrollIntoView({block:'center'}));
  await shot('04-results');
  await action('close');
  await p.fill('#ab-keyword','9991216000109');await action('search');
  assert.equal(await p.locator('[data-ab=change]').count(),0);
  await p.fill('#ab-keyword','999-1216000101');await action('search');
  assert.equal(await p.locator('[data-ab=change]').count(),1);
  await p.fill('#ab-keyword','CA-UP-02');await action('search');
  assert.equal(await p.locator('[data-ab=change]').count(),1);assert.doesNotMatch(await p.innerText('.ab-table'),/ADM-DEMO/);await shot('04-progress');
  await action('change',id);await action('query-business',id);
  assert.equal(await rows.count(),1);assert.equal(await input('state').inputValue(),'结果待查');
  assert.ok((await p.innerText('#ab-business-form')).includes(mixed.results[4].request));
  await input('state').selectOption('成功');await input('ref').fill('CA-QUERY-05');await shot('05-query');
  await action('save-business',id);
  const checked=await get(id);assert.equal(checked.results[4].request,mixed.results[4].request);
  assert.equal(checked.results[4].attempts.at(-1).query,true);assert.equal(checked.effective,false);
  await action('business',id);assert.equal(await rows.count(),1);
  assert.equal(await rows.first().getAttribute('data-result'),mixed.results[3].key);
  await input('ref').fill('CA-RETRY-04');await action('save-business',id);
  const result=await get(id);
  assert.deepEqual(result.results.map(r=>r.attempts.length),[1,1,1,2,2]);
  assert.notEqual(result.results[3].request,mixed.results[3].request);
  assert.equal(result.effective,true);assert.equal(result.customer.amount,1500);assert.equal(result.supplier.amount,1200);
  assert.equal(await p.locator('#ab-drawer-footer a[href*="air-funds"]').count(),0);
  assert.match(await p.innerText('#ab-drawer-body'),/1,500/);
  assert.equal(await p.locator('[data-ab=business],[data-ab=query-business]').count(),0);
  pass('分别登记一人成功、一人失败、一人待查。沿原请求查证，仅失败人段重办。客户 1500、采购 1200 各计一次');
  await close();
  await p.fill('#ab-keyword','CA-PENDING-05');await action('search');
  assert.equal(await p.locator('[data-ab=change]').count(),1);
  for(const term of [first,ticket2]){
   await start(term,'退票');assert.deepEqual(await selected(),[ticket2]);await close();
  }
  assert.equal(await count(),initial.changes.length+1);
  pass('旧票号和新票号均定位当前有效票，只保留一张已办退改单');
  assert.deepEqual(errors,[]);
 }finally{await p.close()}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser)}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});

