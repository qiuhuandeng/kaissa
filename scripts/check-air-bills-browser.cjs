// 项目根目录执行。传入预览地址可重复 HTTP 验收，AIR_EVIDENCE 指定截图目录。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});p.setDefaultTimeout(4000);
 const go=async file=>{await p.goto(new URL(file,base).href);assert.deepEqual(errors,[]);};
 const click=s=>p.locator(s).first().click(),af=a=>click('[data-af="'+a+'"]');
 const root='#air-bills',entry='finance/air-bills.html',ids=['HFZD09-T01','HFZD09-T02','HFZD09-P01'];
 const act=(a,id)=>click('[data-bill="'+a+'"]'+(id?'[data-id="'+id+'"]':'')),tab=id=>act('tab',id);
 const text=(selector=root)=>p.locator(selector).first().innerText(),exists=s=>p.locator(s).count();
 const link=label=>p.getByRole('link',{name:label,exact:true}).first().click();
 const open=name=>p.locator('.bill-list tr').filter({hasText:name}).first().locator('[data-bill=open]').click();
 const fill=(key,v)=>p.locator('[name="'+key+'"]').fill(String(v));
 const allocate=(i,n)=>p.locator('[data-allocate="'+ids[i]+'"]').fill(String(n));
 const select=(name,v)=>p.locator('[name="'+name+'"]').selectOption(v);
 const result=()=>p.evaluate(()=>{
  const f=AirFunds.load(),b=f.bills.find(x=>x.contract==='JH-HF-09'),v=AirBills.view(f,b);
  return {state:v.state,paid:v.paid,left:v.rows.map(r=>r.remaining),requests:v.requested.length,original:v.b.versions[0]?.rows[0].paid};
 });
 async function shot(name){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  await p.waitForTimeout(350);await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 async function issue(){
  const [exported]=await Promise.all([p.waitForEvent('download'),act('issue')]);
  return fs.readFileSync(await exported.path(),'utf8');
 }
 async function confirm(method='全部确认'){
  await act('confirm');await select('method',method);
  if(method!=='分行确认')await p.locator('[name=file]').setInputFiles({name:'客户确账回函.txt',mimeType:'text/plain',buffer:Buffer.from('原型演示')});
  if(method==='分行确认'){
   assert.equal(await exists('#bill-options input:checked'),0);
   await p.locator('#bill-options input[value="HFZD09-P01"]').check();
   await shot('08-partial');
  }
  await act('save-confirm');await p.locator('#ab-drawer.show').waitFor({state:'hidden'});
 }
  async function customerAccount(){
   assert.equal(await p.getByText('客户全部账款',{exact:true}).count(),0);
   const customer=await p.evaluate(()=>{
    const {f,bills}=AirBills.load(),b=bills.find(b=>b.id===new URL(location.href).searchParams.get('id'));
    const id=AirBills.view(f,b).rows[0].orderId;
    return AirCustomers.load(f).find(c=>AirCustomers.matches(c,f.orders.find(o=>o.id===id))).id;
   });
   await go('tour/air-customers.html?id='+encodeURIComponent(customer)+'&view='+encodeURIComponent('账单与款项'));
  }
  async function collect(){await act('prepare');await act('collect');}
 async function bank(amount){
  assert.equal(await p.getByText('办理收款',{exact:true}).count(),0);await tab('收款与分配');
  const record=p.locator('.bill-details a[href*="collection="]').first();
  const request=await record.innerText();await record.click();await p.waitForSelector('#af-layer.show,#af-body:visible');
  assert.equal(await p.locator('[data-af=receipt-for-collection]').count(),0);
  await go('finance/air-funds.html?collection='+encodeURIComponent(request));await af('receipt-for-collection');await fill('amount',amount);
  if(amount===7000)await fill('payer','京华会务代付单位（演示）');
  await af('register');await p.locator('#af-allocation-summary').waitFor();
 }
 async function back(){await af('pay');await link('返回客户账单');await p.locator('.bill-customer').waitFor();}
 async function reset(){await p.evaluate(()=>sessionStorage.clear());await go(entry);}
 try{
  await go('finance/air-funds.html?due=1&keyword=HFYSDEMO-MONTH');
  assert.equal(await exists('#af-due-results [data-due-select]:disabled'),2);
  assert.equal(await exists('[data-af=due-collect]'),0);
  await af('due-order');assert.equal(await exists('[data-af=due-collect-one]'),0);
  await click('#af-body a[href*="air-bills.html"]');await open('YH-MONTH-01');
  assert.match(await text(),/11,000.00/);assert.equal(await exists('[data-bill=prepare]'),0);
  await issue();await confirm('整单退回');assert.match(await text(),/有争议/);
  assert.equal(await exists('[data-bill=prepare]'),0);
  await issue();await confirm();await tab('确认版本');assert.match(await text(),/整单退回/);assert.match(await text(),/客户确账回函.txt/);
  const [file]=await Promise.all([p.waitForEvent('download'),act('proof')]);
  assert.equal(fs.readFileSync(await file.path(),'utf8'),'原型演示');
  await shot('09-versions');await collect();
  assert.deepEqual(await p.evaluate(()=>AirFunds.load().links.find(p=>p.billContract==='YH-MONTH-01').lines.map(l=>l.amount)),[5000,6000]);
  console.log('原月结 5,000 与 6,000 从清单、详情都无法直接申请，整单退回后第二版确认，按余额生成申请');
  await reset();
  assert.equal(await exists('a.nav-item[data-route-href]'),9);
  assert.equal((await text('a.nav-item.active')).trim(),'客户对账');
  for(const width of [1440,1024,768]){
   await p.setViewportSize({width,height:960});
   assert.ok(await p.evaluate(()=>{
    const t=document.querySelector('.bill-list'),wrap=t.parentElement;
    wrap.scrollLeft=0;const end=t.rows[1].cells[t.rows[1].cells.length-1].getBoundingClientRect();
    return document.documentElement.scrollWidth<=innerWidth+1&&end.right<=wrap.getBoundingClientRect().right+1&&end.width>70;
   }),'列表宽度 '+width);
  }
  await p.setViewportSize({width:1440,height:960});await shot('01-list');
  await select('range','历史未清');await act('search');assert.equal(await exists('.bill-list tbody tr'),1);assert.match(await text(),/3,600.00/);
  await act('reset');await open('BC-09');assert.match((await text('.bill-progress')).replace(/\s/g,''),/二次结算增加¥500.00二次结算减少¥200.00/);assert.match(await text(),/原票补差/);assert.match(await text(),/服务费减免/);await shot('07-adjustment');
  await customerAccount();await p.locator('#air-customers .ac-header').waitFor();assert.match(await text('#air-customers'),/3,900.00/);assert.match(await text('#air-customers'),/历史账单未收 3,600.00/);
  await go(entry);await fill('keyword','JH-0916');await act('search');assert.equal(await exists('.bill-list tbody tr'),1);
  await open('JH-HF-09');assert.equal(await exists('.bill-table tbody tr'),3);
  assert.equal(await exists('a[href*="air-settlement.html?id=HFJS09-T01"]'),2);
  const csv=await issue();assert.equal(csv.split('\r\n').length,4);assert.doesNotMatch(csv,/采购成本|北辰|远航/);
  for(const id of [...ids,'9990916000000','HFJS09-T01','HFJS09-P01'])assert.ok(csv.includes(id));
  assert.equal(await exists('[data-bill=prepare]'),0);await shot('02-issued');
  await confirm();await tab('确认版本');assert.match(await text(),/客户确账回函.txt/);
  assert.equal(await exists('[data-bill=confirm]'),0);await collect();
  assert.equal(await exists('[data-bill=prepare]'),0);assert.match(await text(),/12,000.00/);
  await bank(7000);assert.deepEqual(await p.locator("[data-allocate]").evaluateAll(rows=>rows.map(x=>Number(x.value))),[0,0,0]);await allocate(0,6000);await allocate(1,0);await allocate(2,1000);
  assert.match(await text('#af-body'),/JH-0916/);assert.match(await text('#af-allocation-summary'),/7,000.00/);
  await shot('03-allocation');await af('receipt-handle');
  assert.match(await text('#af-body'),/京华会务代付单位/);await back();
  assert.deepEqual(await result(),{state:'收款中',paid:7000,left:[0,4000,1000],requests:1,original:0});
  await tab('账单明细');await shot('04-balance');await customerAccount();await p.locator('#air-customers .ac-header').waitFor();
  assert.match(await text('#air-customers'),/5,000.00/);await shot('05-customer');
  await click('#air-customers a[href*="air-bills.html?id="]');await link(ids[2]);await p.locator('#air-orders-app a[href*="air-bills.html?id="]').waitFor();
  assert.match((await text('#air-orders-app')).replace(/\s/g,''),/未收金额¥1,000.00/);
  await click('#air-orders-app a[href*="air-bills.html?id="]');await bank(5000);await af('receipt-handle');await back();
  assert.deepEqual(await result(),{state:'已收清',paid:12000,left:[0,0,0],requests:1,original:0});
  await p.reload();assert.equal(await exists('[data-bill=prepare]'),0);assert.equal(await exists('[data-bill=collect]'),0);
  assert.equal(await exists('a[href*="air-funds.html?receipt="]'),4);await shot('06-cleared');
  await customerAccount();await p.locator('#air-customers .ac-header').waitFor();assert.match((await text('#air-customers')).replace(/\s/g,''),/已收12,000.00未收0.00/);
  for(const id of ids){
   await go('tour/air-order-detail.html?id='+id+'&tab='+encodeURIComponent('收付款'));
   assert.match((await text('#air-orders-app')).replace(/\s/g,''),/未收金额¥0.00/);
   assert.equal(await exists('#air-orders-app a[href*="air-bills.html?id="]'),1);
  }
  await go('finance/air-settlement.html?id=HFJS09-T01');await click('[data-ab=tab][data-id=收付明细]');assert.equal(await p.getByText('查看客户账单',{exact:true}).count(),0);assert.match(await text('#ab-drawer-body'),/HFZD09-T02/);
  await go(entry+'?keyword=JH-0916');await p.locator('.bill-list').waitFor();assert.equal(await exists('.bill-list tbody tr'),1);
  console.log('客户导出三行、两份结算，第三方到账 7,000 分给团队 6,000 和散客 1,000，余 4,000 与 1,000 再收清，客户和原订单余额一致');
  await reset();await open('JH-HF-09');await issue();await confirm('分行确认');await collect();
  assert.equal(await p.evaluate(()=>AirFunds.load().links.find(p=>p.billContract==='JH-HF-09').lines.length),2);
  await bank(6500);await allocate(0,6000);await allocate(1,0);await af('receipt-handle');
  assert.match((await text('#af-body')).replace(/\s/g,''),/可处理余额¥500.00/);
  await af('transfer');await fill('transferAmount',1000);await af('transfer-confirm');
  assert.match(await text('#af-body'),/收款转入/);assert.match(await text('#af-body'),/收款转出/);
  await back();assert.deepEqual((await result()).left,[1000,3000,2000]);await shot('10-transfer');
  const corrected=await issue();assert.equal(corrected.split('\r\n').length,2);assert.ok(corrected.includes(ids[2]));
  await confirm();await collect();assert.equal((await result()).requests,2);
  assert.deepEqual(errors,[]);console.log('争议行单独再出账，原款保留 500 元，转团一进一出不增现金，三档宽度、账期过滤及原单反查通过');
 }catch(error){console.error(p.url(),(await text('body')).slice(-380));throw error;}
 finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
