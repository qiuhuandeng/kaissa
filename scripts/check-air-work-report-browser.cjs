// 项目根目录执行，可传本地网页预览地址，AIR_EVIDENCE 指定截图目录。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message,p.url(),e.stack.slice(0,420));});p.setDefaultTimeout(4800);
 const go=async file=>{await p.goto(new URL(file,base).href);assert.deepEqual(errors,[]);};
 const click=s=>p.locator(s).first().click();
 const text=async(s='body')=>(await p.locator(s).first().innerText()).replace(/\s/g,'');
 const fill=(k,v)=>p.locator('#air-work [name="'+k+'"],#air-reports-app [name="'+k+'"]').fill(String(v));
 async function shot(name,selector){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  if(selector)await p.locator(selector).first().evaluate(e=>e.scrollIntoView({block:'center'}));
  await p.waitForTimeout(460);
  await p.locator('#az-toast:visible,#ab-toast:visible,#ao-toast:visible,#af-toast:visible').first().waitFor({state:'hidden',timeout:6500});
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }

 const nav=async(title,tab)=>{
  assert.equal(await text('.nav-child.active'),title);
  const isFinance=['收款与退款','付款与预付','银行对账','发票管理','凭证核对'].includes(title);
  assert.equal(await p.locator('.nav-primary-item.current').getAttribute('data-title'),isFinance?'财务管理':'航服中心');
  assert.ok((await text('.breadcrumb')).includes(title));
  assert.equal((await p.title()).split(' - ')[0],tab||title);
 };
 const group='EU20261014001',customer='北京凯撒国际旅行社',work='dashboard.html?business=air',reports='#air-reports-app';
 const workTab=k=>click('#air-work [data-kind="'+k+'"]');
 const workItem=k=>click('#air-work [data-work-id="'+k+'"]');
 const source=async()=>{
  for(const q of ['#ab-drawer.show [data-ab=back]','#air-overlay [data-air=close]:visible','#af-footer [data-af=close]:visible'])if(await p.locator(q).count())await click(q);
  await click('#air-work-return');
 };
 const button=t=>p.getByText(t,{exact:true}).first().click();
 const type=k=>click('[data-aq=tab][data-kind="'+k+'"]');
 const report=k=>'data/'+k+'-reports.html?business=air';
 const search=()=>click(reports+' [type=submit]');
 async function download(){
  const [d]=await Promise.all([p.waitForEvent('download'),click('[data-aq=export]')]);
  return fs.readFileSync(await d.path(),'utf8').split('\r\n');
 }
 const noOverflow=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),p.url());
 try{
  await go('dashboard.html');
  assert.equal(await p.locator('a[href="dashboard.html?business=air"]:visible').count(),1);
  await click('a[href="dashboard.html?business=air"]');
  await p.locator('#air-work').waitFor();
  assert.equal(await p.locator('#air-work').count(),1);
  const initial=await p.evaluate(()=>AirWork.tasks(AirWork.read()).map(x=>x.kind));
  for(const name of ['名单截止','押金到期','待核票号','已出未提','已付未提','退回','逾期','退位期限'])assert.equal(await p.locator('#air-work [data-kind="'+name+'"]').count(),1);
  assert.ok(initial.includes('名单截止')&&initial.includes('已付未提'));
  await workTab('已付未提');await shot('01-paid');
  await workItem('HFS08-PAY');assert.match(await text('.as-list'),/HFS08-PAY.*1,200/);
  await source();assert.match(await text('#air-work .tab-item.active'),/已付未提/);
  await workTab('押金到期');const deposit=await p.locator('#air-work [data-work-id]').first().getAttribute('data-work-id');
  await workItem(deposit);assert.equal(await p.inputValue('#af-search'),deposit);assert.equal(await p.locator('.af-due-table tbody tr').count(),1);
  await source();await workTab('待核票号');await workItem('HF20261017003');
  await p.locator('[data-ao=tab][data-id="名单出票"][aria-selected=true]').waitFor();
  assert.match(await text(),/名单出票/);
  await source();await workTab('名单截止');const roster=await p.locator('#air-work [data-work-id]').first().getAttribute('data-work-id');
  await workItem(roster);await p.waitForSelector('.at-card');assert.ok((await text()).includes(roster));assert.match(await text(),/交名单截止.*确认名单/);
  await source();await workTab('待定损');await workItem('AIR-BLK-20260618-001');assert.match(await text(),/采购变更与供应商退位/);
  await source();await workTab('逾期');await workItem('HF20261017F03');assert.match(await text('#af-due-results'),/HF20261017F03/);
  await source();await workTab('已出未提');await fill('keyword',group);await click('#air-work button[type=submit]');
  assert.equal(await p.locator('#air-work tbody tr').count(),2);
  await workItem('HF20261017S01');await click('[data-ab=settlement]');await click('[data-ab=submit-settlement]');await source();
  assert.equal(await p.inputValue('#air-work [name=keyword]'),group);assert.match(await text('#air-work'),/当前范围暂无待办/);
  await p.evaluate(()=>{const B=AirBusiness,b=B.load();B.review(b,'settlement','HFJS20261017001','退回','补依据','superadmin');B.save(b);});
  await click('[data-reset=clear]');await workTab('退回');await workItem('HFJS20261017001');await p.waitForSelector('#ab-drawer.show');assert.match(await text(),/退回补充/);
  await click('[data-ab=submit-settlement]');await source();assert.doesNotMatch(await text('#air-work tbody'),/HFJS20261017001/);
  console.log('PASS 工作台按原号打开名单、定损、押金、票号、逾期、已付未提，双订单提交退出及退回重提交，保留筛选');
  await go('tour/air-order-detail.html?id=HF12-T30');
  assert.match(await text(),/30人.*80,000.00.*81,000.00.*1,000.00/);
  await go('tour/air-teams.html');
  await p.locator('.at-list tr').filter({hasText:'EU-HF12-030'}).locator('[data-at=open]').first().click();
  await click('[data-at=view][data-id="费用与结算"]');assert.match(await text(),/HF12-T30.*81,000.*80,000.*1,000.*HFJS12-T30/);
  await go('tour/air-customers.html');await p.locator('tbody tr').filter({hasText:customer}).first().locator('a').click();
  await p.getByText('订单与团队',{exact:false}).last().click();
  assert.match(await text(),/HF12-T30.*EU-HF12-030.*81,000.00/);
  await go(report('settlement')+'&report=overview');await fill('q','HF12-T30');await search();
  assert.match(await text(reports+' tbody'),/HF12-T30.*EU-HF12-030.*81,000.00.*80,000.00.*1,000.00.*HFJS12-T30/);
  assert.ok(await p.locator(reports+' tbody tr').first().evaluate(e=>e.offsetHeight<125));
  await shot('02-overview');await click('[data-aq=reset]');
  const count=await p.evaluate(()=>AirReports.build('overview',AirWork.read()).filter(x=>x.company===AirReports.company).length);
  await click('[data-aq=next]');await fill('q','草拟条件未查询');
  const csv=await download();assert.equal(csv.length,count+3);assert.ok(csv[1].includes('分组合计'));assert.ok(!csv[1].includes('草拟条件'));
  await search();assert.match(await text(reports),/暂无记录/);assert.equal((await download()).length,3);
  await click('[data-aq=reset]');await fill('group',group);await search();
  const grouped=await download();assert.equal(grouped.length,5);assert.match(grouped[1],/收入 81000.*成本 80000.*已收 50000.*已付 40000/);
  assert.match(grouped[3]+grouped[4],/HF20261017S01.*HF20261017S02/);
  await p.selectOption('[name=axis]','出票日');await p.selectOption('[name=dateState]','日期待核');await search();
  assert.equal((await download()).length,5);
  await type('changes');await type('overview');assert.equal(await p.inputValue(reports+' [name=group]'),group);
  console.log('PASS HF12-T30 订单、团队、客户及全览，双订单收入 81000、成本 80000、已收 50000、已付 40000，已查全量 '+count+' 条及空集下载');
  await go(report('cashflow'));
  await p.evaluate(()=>{
   const {F,f,P}=AirWork.read(),r=f.receipts.find(x=>x.ref==='DEMO-PARTIAL-1000'),d=F.transferChoices(f,r);
   F.transferReceipt(f,r.id,{from:d.sources[0].key,to:d.targets[0].key,amount:100,basis:'票款差异更正'},'superadmin');
   P.advance(f,'PP-HF10-01',{kind:'转团',from:'HF10-AP01',to:'HF10-AP02',amount:500});F.save(f);
  });
  await type('transfer');assert.equal(await p.locator(reports+' tbody tr').count(),2);await shot('03-transfer');
  const trans=await download();assert.ok(trans[4].includes('"-500"')&&trans[4].includes('"500"')&&trans[4].includes('"0"'));
  const sources=()=>p.evaluate(()=>Object.fromEntries(Object.entries(sessionStorage).filter(([k])=>/air[-.]/.test(k)&&!k.includes('report-navigation'))));
  const saved=await sources();
  let views=0;
  for(const key of ['order-report-details','settlement-reports','balance-reports','accounting-reports','invoice-reports','product-reports','cashflow-reports','prepayment-reports']){
   const file='data/'+key+'.html';
   await go(file);assert.equal(await p.locator('.az-entry:visible').count(),1);
   await click('.az-entry');await p.locator(reports+' table').waitFor();
   assert.equal(await p.locator('.report-navigation-shell:visible,#finance-cashflow:visible').count(),0);
   const tabs=await p.locator('[data-aq=tab]').evaluateAll(a=>a.map(t=>t.dataset.kind));
   for(const k of tabs.length?tabs:['']){
    if(k)await type(k);await search();await noOverflow();
    assert.equal(await p.locator(reports+' tbody :is(a,button,input,select,[onclick])').count(),0);
    const n=Number((await text('.az-page-controls')).match(/共(\d+)行/)[1]);
    assert.ok(n>0,key+' '+k);
    assert.equal((await download()).length,n+3);
    if(k==='overdue')await shot('04-overdue');
    if(k==='platform')await shot('05-platform');
    views++;
   }
   await p.setViewportSize({width:1024,height:768});await noOverflow();
   await p.setViewportSize({width:1440,height:960});await click(reports+' a');await p.locator('.az-entry:visible').waitFor();
  }
  assert.equal(views,16);assert.deepEqual(await sources(),saved);
  console.log('PASS 数据中心 8 页 16 项，旅游查询往返、无下钻、筛选全量导出、窄屏、业务原单不改写');

  const links=selector=>p.locator(selector+' a.nav-child').evaluateAll(a=>a.map(x=>[x.title,x.href]));
  await go('tour/air-orders.html');
  const air=await links('.nav-parent');
  await go('finance/air-funds.html');
  const finance=await links('.nav-parent:has(> [data-title="航服财务"])');
  assert.equal(air.length,9);assert.equal(finance.length,5);
  for(const [title,url] of [...air,...finance]){
   await go(url);await nav(title);
   assert.ok(await p.locator('tbody tr:visible').count(),title);await noOverflow();
  }
  await go('finance/air-funds.html?tab=付款办理&role=sales');
  await p.fill('#af-search','HF10-AP02');await click('[data-af=ap-search]');await button('到账认款');await nav('收款与退款');
  assert.equal(await p.inputValue('#af-search'),'');await button('付款办理');await nav('付款与预付');
  await p.reload();assert.equal(await p.inputValue('#af-search'),'HF10-AP02');assert.equal(await p.locator('.af-due-table tbody tr').count(),1);
  await go('finance/air-funds.html?tab=收款认领');await nav('收款与退款');assert.match(await text('.tab-item.active'),/到账认款/);
  await go('finance/air-funds.html?receipt=HFSK20261017001');await nav('收款与退款');assert.match(await text('#af-drawer'),/HFSK20261017001/);
  await go('finance/air-reconciliation.html');assert.equal(await p.locator('[data-ar=tab][data-id="银行流水"]').count(),0);
  await go('finance/air-reconciliation.html?kind=银行流水');await nav('银行对账');
  assert.equal(await p.locator('[data-ar=tab]').count(),0);
  await p.fill('#ar-search','HFDZ20261017003');await click('[data-ar=search]');await click('[data-ar=detail]');
  await p.reload();await click('[data-ar=back]');assert.equal(await p.inputValue('#ar-search'),'HFDZ20261017003');
  await go('finance/air-reconciliation.html');await button('航司平台');await nav('采购对账');assert.equal(await p.inputValue('#ar-search'),'');
  await go('finance/air-reconciliation.html?id=HFDZ20261017003');await nav('银行对账');await click('[data-ar=back]');await shot('06-bank');
  console.log('PASS 航服 9 项和财务 5 项，原收付款、银行与采购对账视图、旧地址、详情返回及检索条件');
  await go('tour/schedule-orders.html');
  for(const name of ['参团游','邮轮','专列','自由行','单项服务']){
   await p.selectOption('#productType',name);await click('#searchOrders');
   assert.ok(await p.locator('tbody tr:visible').count(),name);assert.match(await text('tbody'),new RegExp(name));
  }
  for(const file of ['mice/projects.html','channel/distribution-orders.html','finance/finance-invoice.html','finance/finance-nc.html']){
   await go(file);await p.locator('tbody tr:visible').first().waitFor();
  }
  await go('finance/finance-payment-management.html');await p.frameLocator('iframe[data-pm-frame=payments]').locator('tbody tr').first().waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS 原团期订单五类产品、会奖项目、分销记录、共享发票、凭证和付款执行');
 }catch(e){console.error(p.url(),(await text()).slice(-215));throw e;}
 finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
