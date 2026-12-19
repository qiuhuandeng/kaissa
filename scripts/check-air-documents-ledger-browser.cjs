// 项目根目录执行，可传本地网页预览地址，AIR_EVIDENCE 指定截图目录。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 const errors=[];
 p.on('requestfailed',r=>{if(r.url().includes('supplier-company-agreements'))console.error('supplier load',r.url(),r.failure());});
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message,p.url(),e.stack.slice(0,420));});p.setDefaultTimeout(4800);
 const go=async file=>{await p.goto(new URL(file,base).href);assert.deepEqual(errors,[]);};
 const click=s=>p.locator(s).first().click();
 const action=prefix=>(a,k)=>click('[data-'+prefix+'="'+a+'"]'+(k?'[data-id="'+k+'"]':''));
 const text=async(s='body')=>(await p.locator(s).first().innerText()).replace(/\s/g,'');
 const fill=(k,v)=>p.locator('[name="'+k+'"]').fill(String(v));
 const byName=async label=>{await p.getByText(label,{exact:true}).first().click();await p.waitForLoadState();};
 async function shot(name,selector){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  if(selector)await p.locator(selector).first().evaluate(e=>e.scrollIntoView({block:'center'}));
  await p.waitForTimeout(460);
  await p.locator('#az-toast:visible,#ab-toast:visible,#ao-toast:visible,#af-toast:visible').first().waitFor({state:'hidden',timeout:6500});
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 const ab=action('ab'),ao=action('ao');
 const select=(name,value)=>p.locator('[name="'+name+'"]').first().selectOption(value);
 const db=async()=>{await p.waitForLoadState();return p.evaluate(()=>AirBusiness.load());};
 const entry=async id=>(await db()).changes.find(c=>c.id===id);
 const fit=async()=>{
  for(const width of [1024,768,1440]){
   await p.setViewportSize({width,height:960});
   await p.waitForTimeout(550);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('.drawer-overlay.show .drawer-modal')].every(e=>e.getBoundingClientRect().right<=innerWidth+1)), '页面宽度 '+width);
  }
 };
 async function approve(kind,key,reject=false){
  await go('approval/approvals.html?business=air&kind='+kind+'&id='+key);
  await ab('decision',kind+'|'+key+'|'+(reject?'退回':'通过'));
  if(!reject){
   await ab('review',kind+'|'+key);
   await ab('decision',kind+'|'+key+'|通过');
  }
  await byName(kind==='change'?'返回原退改':'返回原结算');
 }
 async function business(id,result='成功',exchange=false){
  await ab('business',id);
  if(exchange)await select('ticketMode','换开新票');
  await select('state',result);
  await ab('save-business',id);
  const c=await entry(id);
  assert.equal(c.results[0].state,result);
  return c;
 }
 async function create(type,orderId){
  await go(page);await click('[data-row-more]');await ab('new-type',type);
  if(await p.locator('[name=changeOrder]').inputValue()!==orderId)await select('changeOrder',orderId);
  await ab('submit-change');
  const c=(await db()).changes[0];assert.equal(c.orderId,orderId);assert.equal(c.type,type);assert.equal(c.state,'审批中');
  await approve('change',c.id);
  return c.id;
 }

 const az=action('az'),ap=action('ap'),page='tour/air-changes.html';
 const inv='finance/finance-invoice.html?business=airclose',nc='finance/finance-nc.html?business=airclose';
 const bal=id=>p.evaluate(id=>AirClose.invoiceBalance(AirClose.load(),id),id);
 const close=()=>click('#az-drawer .modal-close');
 const save=()=>click('#az-drawer [data-az="save"]');
 const read=async()=>{await p.waitForFunction(()=>!!window.AirClose);return p.evaluate(()=>AirClose.load());};
 async function approveInvoice(no,via){
  if(via)await byName('前往审批');
  await az('review');await save();
  if(via)await go(inv+'&id='+(await read()).invoices[0].id);
  else await az('invoice');
  await az('begin-invoice');await az('invoice-result');await fill('no',no);await save();
  assert.equal((await read()).invoices[0].no,no);
 }
 async function makeVoucher(){
  await ap('edit');await click('#ap-confirm button[type=submit]');await ap('generate');
  await ap('create');assert.match(await text('#ap-error'),/演示规则/);
  await p.selectOption('#ap-rule',{index:1});await ap('create');
  await byName('查看凭证任务');await p.locator('#az-drawer.show').waitFor();
  assert.equal((await read()).vouchers[0].state,'待校验');
 }
 async function result(state,no){
  await az('voucher-result');await select('result',state);
  if(no)await fill('no',no);
  await save();
 }
 try{
  await go('tour/air-order-detail.html?id=HF13-01');await ao('tab','收付款');await go(inv+'&order=HF13-01');
  await az('request');
  await p.locator('[data-source="ORDER-HF13-02"] [type=checkbox]').check();
  assert.match(await text('#az-summary'),/已选2单合计5,000.00CNY/);await shot('01-combine');await save();
  const blue=(await read()).invoices[0];
  assert.equal(blue.amount,5000);assert.deepEqual(blue.items.map(x=>x.amount),[2000,3000]);
  await az('invoice',blue.id);await approveInvoice('FP-XP-01',true);
  console.log('PASS 按订单合开 2,000 和 3,000，审批中心复核后回填同一号码');
  const cid=await create('退票','HF13-02'),c=await business(cid);
  assert.equal(c.saleDelta,-500);assert.equal(c.effective,true);
  await go(inv+'&order=HF13-02');await az('source');await az('invoice',blue.id);await az('red');
  assert.equal(await p.locator('[data-source="ORDER-HF13-01"] [data-amount]').isDisabled(),true);
  assert.equal(await p.locator('[data-source="ORDER-HF13-02"] [data-amount]').inputValue(),'500');
  await fit();await shot('02-red');await save();
  assert.equal((await bal('ORDER-HF13-02')).redPending,500);
  await approveInvoice('FP-XP-02',true);await go(inv+'&order=HF13-02');
  assert.equal((await bal('ORDER-HF13-01')).issued,2000);
  const net=await bal('ORDER-HF13-02');
  assert.deepEqual([net.limit,net.issued,net.excess,net.available],[2500,2500,0,0]);
  await az('source');await shot('03-net');await close();
  console.log('PASS 原票退 500 后仅冲第二单，已开净额 2,000 和 2,500');
  await go(inv+'&purchase=SF01');await az('receive');
  const src='PURCHASE-SF01';
  await p.locator('[data-source="'+src+'"] [data-amount]').fill('8000');
  await fill('no','CG-13-A');await save();
  assert.equal((await bal(src)).issued,8000);
  await az('receive');await fill('no','CG-13-A');await save();assert.match(await text('#az-error'),/重复/);
  await fill('no','CG-13-B');await save();
  assert.equal((await bal(src)).issued,20000);
  await az('invoice');await az('return-receipt');await save();assert.equal((await bal(src)).issued,8000);
  await az('invoice');await click('#az-footer [data-az=receive]');await save();
  assert.equal((await bal(src)).issued,20000);
  await az('tab','待开收票');await az('source');assert.match(await text('#az-body'),/已收齐/);
  assert.equal((await read()).sources.find(x=>x.id===src).paid,5000);
  await shot('04-receipt');await byName('查看采购款票');await p.getByText(/已核收票/).first().waitFor();
  assert.match(await text(),/20,000/);
  console.log('PASS 分次收回 8,000 和 12,000，拦截重复、退回再补正，已付仍为 5,000');
  const settlement='HFJS20261017002';
  await go('finance/air-settlement.html?id='+settlement);await ab('tab','结算记录');await go(nc+'&source=settlement%3A'+settlement);
  await makeVoucher();
  const v=(await read()).vouchers[0];
  assert.equal(v.source,settlement);assert.equal(v.entries[0].amount,8100);
  await az('validate');await az('push');await result('失败');
  await az('edit-voucher');await save();await az('validate');await az('push');await result('待查');
  assert.equal(await p.locator('[data-az=push]').count(),0);
  await shot('05-unknown');await result('成功','NC-HF13-001');
  await p.reload();await p.waitForLoadState();
  assert.equal(await p.locator('[data-az=push]').count(),0);
  const final=(await read()).vouchers[0];
  assert.deepEqual([final.id,final.no,final.state,final.attempt],[v.id,'NC-HF13-001','已成功',2]);
  await shot('06-success');await byName('查看核算准备');await byName('查看来源结算');await ab('tab','结算记录');await p.getByText(/NC-HF13-001/).first().waitFor();assert.match(await text(),/NC-HF13-001/);
  console.log('PASS 本单待配置、生成、失败修订、待查、成功，原版本查回执，成功不重推');
  await go(nc+'&scope=funds&keyword=HF13-01');await ap('source');await makeVoucher();
  const cash=(await read()).vouchers[0];assert.equal(cash.ref,'BANK-HF13-01');assert.equal(cash.entries.length,2);
  await az('validate');await az('push');await result('成功','NC-HF13-002');
  await byName('查看核算准备');await byName('查看原收付单');await p.getByText(/NC-HF13-002/).first().waitFor();assert.match(await text(),/NC-HF13-002/);
  await byName('按回单核对凭证');await fit();await shot('07-funds');
  console.log('PASS 实收回单独立制证，来源反查、窄屏和桌面');
  await go('finance/air-settlement.html?id=HFJS12-T30');
  const internal=async()=>(await db()).settlements.find(s=>s.id==='HFJS12-T30');
  const delivery=(await internal()).delivery;
  assert.equal(delivery.state,'已送达');assert.equal((await internal()).pushed,false);
  await ab('tab','结算记录');await go(nc+'&source=settlement%3AHFJS12-T30');await makeVoucher();
  await az('validate');assert.match(await text('#az-error'),/内部/);
  await az('edit-voucher');await select('internal','已核对');await save();
  await az('validate');await az('push');await result('成功','NC-HF13-003');
  assert.deepEqual((await internal()).delivery,delivery);assert.equal((await internal()).pushed,true);
  await byName('查看核算准备');await shot('08-internal','#air-accounting-app .ap-track .ab-section:nth-of-type(3)');
  await go(inv+'&order=HF12-T30');await az('source');
  assert.match(await text('#az-body'),/内部供票开票政策待财务确认/);
  assert.equal(await p.locator('[data-az=request-source]').count(),0);
  console.log('PASS 内部送达独立于凭证，须核内部往来，成功后供票送达记录原样保留');
  await go('finance/air-reconciliation.html');await byName('供应商账单');
  await click('[data-rec-open="HFGYDZ003"]');await click('[data-rec-action="respond"]');
  assert.equal(await p.getByText('核对成本票',{exact:true}).count(),0);await go(inv+'&purchase=HF10-AP01');await az('source');assert.match(await text('#az-body'),/HFGYDZ003已确认/);
  await az('receive-source');await p.locator('[data-source="PURCHASE-HF10-AP01"] [data-amount]').fill('6000');await save();
  await go('finance/air-reconciliation.html');
  await byName('供应商账单');
  assert.equal(await text('.nav-item.active'),'采购对账');
  assert.match(await text('.breadcrumb'),/航服中心.*结算与对账.*采购对账$/);
  assert.equal(await p.locator('.page-tab[href*="supplier-reconciliation.html?air=1"]').count(),0);
  await click('[data-rec-open="HFGYDZ003"]');
  assert.match(await text('.rec-overlay.show'),/部分收回.*6,000.00.*4,000.00/);
  await shot('09-statement','.rec-related');
  await go('finance/air-funds.html?tab=付款办理&keyword=HF10-AP01');await click('[data-af=ap-detail][data-id="HF10-AP01"]');
  assert.match(await text(),/部分收回/);
  console.log('PASS 确账结果、收票 6,000 元与原付款依据，余 4,000 元');
  await go(nc+'&scope=funds&keyword=BANK-HF10-PAY');await ap('source');await makeVoucher();
  const outgoing=(await read()).vouchers[0];assert.equal(outgoing.entries[0].amount,2500);
  await az('validate');await az('push');await result('成功','NC-HF13-004');
  await byName('查看核算准备');await byName('查看原收付单');await p.getByText(/NC-HF13-004/).first().waitFor();
  await go(nc+'&scope=funds&keyword=BANK-HF10-RETURN');await ap('source');
  assert.match(await text('#air-accounting-app'),/付款退回.*500.00/);
  console.log('PASS 已付 2,500 元及退回 500 元分笔查看，原付款查凭证号');
  await go(inv+'&order=HF20261017007');await az('source');await az('policy');await save();
  await az('request-source');await save();assert.equal((await read()).invoices[0].amount,1550);
  console.log('PASS 单笔申请含服务费 1,550 元，旧订单按单核对开票约定');
  for(const file of ['finance/finance-nc.html','finance/finance-invoice.html','approval/approvals.html']){
   await go(file);assert.equal(await p.locator('#air-close-app:visible,#air-accounting-app:visible').count(),0);
  }
  assert.deepEqual(errors,[]);console.log('PASS 通用财务及审批默认入口保留');

 }catch(e){console.error(p.url(),(await text()).slice(-336));throw e;}
 finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
