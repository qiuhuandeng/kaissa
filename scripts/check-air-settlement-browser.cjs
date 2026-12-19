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
 const ab=(a,k)=>click('[data-ab="'+a+'"]'+(k?'[data-id="'+k+'"]':'')),link=label=>p.getByText(label,{exact:true}).first().click();
 const text=async selector=>p.locator(selector||(await p.locator('#ab-drawer.show').count()?'#ab-drawer-body':'#air-business-app')).first().innerText(),count=s=>p.locator(s).count();
 const id='HFJS20261017001',group='EU20261014001',entry='finance/air-settlement.html',detail=entry+'?id='+id;
 const source=()=>p.evaluate(id=>AirBusiness.load().settlements.find(s=>s.id===id),id);
 async function shot(name,selector){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  if(selector)await p.locator(selector).first().evaluate(e=>e.scrollIntoView({block:'center'}));
  await p.waitForTimeout(450);
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 const send=async result=>{
  await ab('send');assert.match(await text('#ab-drawer'),/81,000\.00/);
  assert.equal(await count('[name=sendResult]'),0);
  if(await count('[name=sendNote]'))await p.fill('[name=sendNote]','已核原旅客、通行号与批准金额');
  // 由测试端模拟通信异常，票务界面没有手选回执。
  if(result!=='已送达')await p.evaluate(result=>{
   const dispatch=AirBusiness.dispatch;
   AirBusiness.dispatch=(db,s,d,r)=>{AirBusiness.dispatch=dispatch;return dispatch(db,s,{...d,result},r);};
  },result);
  await ab('send-confirm');
 };
 const approve=async key=>{
  await ab('submit-settlement');await go('approval/approvals.html?business=air&kind=settlement&id='+key);
  await click('[data-ab=decision][data-id$="通过"]');
  await ab('review','settlement|'+key);
  await click('[data-ab=decision][data-id$="通过"]');
  await link('返回原结算');await p.locator('.ab-summary').waitFor();
 };
 try{
  await go(entry);await ab('ledger-view','due');
  assert.match(await text(),/已结后新增/);
  for(const width of [1440,1024,768]){
   await p.setViewportSize({width,height:960});
   assert.ok(await p.evaluate(()=>{
    const t=document.querySelector('.as-list'),wrap=t.parentElement;
    wrap.scrollLeft=0;
    const end=t.rows[1].querySelector('td.ab-sticky:last-child').getBoundingClientRect();
    return document.documentElement.scrollWidth<=innerWidth+1&&end.right<=wrap.getBoundingClientRect().right+1&&end.width>70;
   }),'列表操作列 '+width);
  }
  await p.setViewportSize({width:1440,height:960});await shot('01-due');
  for(const [key,date] of [['start','2026-12-16'],['end','2026-12-22'],['trade','2026-12-08']]){
   await p.locator('#as-search [name=dateType]').selectOption(key);
   for(const side of ['from','to'])await p.locator('#as-search [name='+side+']').fill(date);
   await p.locator('#ab-keyword').fill('HFS08-');await ab('ledger-search');
   assert.equal(await count('.as-list tbody tr'),4);assert.match(await text(),/取消定损/);
  }
  await ab('ledger-reset');await p.locator('#as-search [name=reason]').selectOption('新增费用');await ab('ledger-search');
  assert.match(await text(),/已结后新增/);await ab('ledger-reset');await ab('ledger-view','records');
  assert.match(await text(),/HFJS20261017001/);
  console.log('应结业务、结算记录、三档宽度、三种日期及费用筛选通过');
  await go('tour/air-teams.html');
  await p.locator('.at-list tr').filter({hasText:group}).locator('[data-at=open]').first().click();
  await click('[data-at=view][data-id="费用与结算"]');await link(id);assert.match(await text(),/HFJS20261017001/);
  for(const arg of ['order=HF20261017S01','teamOrder=HF20261017S02']){
   await go(entry+'?'+arg);assert.match(await text(),/HFJS20261017001/);
  }
  await approve(id);assert.equal((await source()).state,'待结算推送');await shot('02-approved');
  await go('tour/fulfillment-cost.html?tab=internal-air&group='+group+'&supply='+id);assert.match(await text('#aic-body'),/已审批，待航服结算推送/);
  assert.equal(await count('[data-aic=accept]'),0);await link('返回航服原单核对');
  await send('结果待查');assert.equal(await text('[data-ab=send]'),'查询回执');
  const first=await source();await send('未送达');assert.equal((await source()).delivery.attempt,first.delivery.attempt);
  assert.equal(await text('[data-ab=send]'),'重新推送');
  await send('已送达');assert.equal(await count('[data-ab=send]'),0);
  await go('tour/fulfillment-cost.html?tab=internal-air&group='+group+'&supply='+id);await p.locator('#aic-note').fill('核对旅客与通行号');await click('[data-aic=reject]');
  assert.equal(await count('[data-aic=accept]'),0);await link('返回航服原单核对');
  assert.equal(await text('[data-ab=send]'),'核对重送');await send('已送达');
  await go('tour/fulfillment-cost.html?tab=internal-air&group='+group+'&supply='+id);await p.locator('#aic-checked').check();await click('[data-aic=accept]');
  assert.equal(await count('[data-aic=accept]'),0);assert.match(await text('#aic-body'),/已接收成本记录/);
  assert.equal(await p.evaluate(()=>AirInternalCost.load().receipts[0].accepted.amount),81000);
  await p.reload();assert.equal(await count('[data-aic=accept]'),0);await shot('03-accepted');
  await link('返回航服原单核对');assert.match(await text(),/已接收/);
  console.log('原两人团只提交一次，主管和财务通过后仍不可接收，未知先查、未送达重试、退回核对及重送后只接收 81,000');
  await ab('tab','收付明细');assert.equal(await count('#ab-drawer a[href*="due=1"]'),0);await go('finance/air-funds.html?due=1&settlement='+id);
  assert.match(await text('#af-due-selection'),/已选 2 笔订单.*31,000/);
  for(const [keyword,n] of [[group,2],['HF20261017S01',1],['北京凯撒国际旅行社',null],[id,2]]){
   await p.locator('[name=dueKeyword]').fill(keyword);await af('due-search');
   const rows=p.locator('#af-due-results tr:has([data-due-select])');
   if(n)assert.equal(await rows.count(),n,keyword);
   else{
    assert.equal(await rows.filter({hasText:id}).count(),2);
    for(const row of await rows.allInnerTexts())assert.ok(row.includes(keyword),row);
   }
  }
  await go(detail);await ab('tab','收付明细');assert.equal(await count('#ab-drawer a[href*="due=1"]'),0);await go('finance/air-funds.html?due=1&settlement='+id);await shot('04-due-orders','#af-due-results');
  await af('due-collect');await af('collection-submit');assert.match((await text('#af-drawer')).replace(/\s/g,''),/已到账认款¥0\.00未认款¥31,000\.00.*暂无到账记录/);
  await af('pay-result');await af('save-pay');assert.match(await text('#af-drawer'),/已收齐/);
  await go(detail);await ab('tab','收付明细');
  const compact=async()=>(await text()).replace(/\s/g,'');
  assert.match(await compact(),/实收¥81,000.00未收¥0.00/);assert.match(await compact(),/实付¥40,000.00未付¥40,000.00/);
  assert.equal((await source()).versions.length,1);await shot('05-current');
  await ab('tab','结算记录');assert.match(await compact(),/审批时实收¥50,000.00/);await shot('06-version');
  console.log('按团号、订单、客户和结算号查询，通过原申请按 15,500 各补一笔，实收 81,000，未付 40,000，原审批实收 50,000');
  await go(entry+'?order=HFS08-WT01');
  assert.equal(await count('[name=ab-order]:checked'),1);assert.equal(await count('[data-included]:visible'),2);await ab('create-settlement');
  assert.match(await text(),/8,350.00/);const teamId=new URL(p.url()).searchParams.get('id');assert.ok(teamId);
  await go(entry+'?order=HFS08-WT02');assert.equal(new URL(p.url()).searchParams.get('id'),teamId);
  await approve(teamId);assert.match(await text(),/已结算/);assert.equal(await count('[data-ab=send]'),0);
  assert.doesNotMatch(await text(),/查看接收费用/);await shot('07-external');
  await go(entry+'?order=HFS08-WT03');assert.equal(await count('[name=ab-order]:checked'),1);
  const created=new Set();
  for(const key of ['HF20261017003','HF20261017007']){
   const order='tour/air-order-detail.html?id='+key;
   await go(order);await link('结算日志');await go(entry+'?order='+key);await ab('create-settlement');
   await p.locator('.ab-summary').waitFor();const original=new URL(p.url()).searchParams.get('id');assert.ok(original);created.add(original);
   await go(order);await link('结算日志');await link(original);await p.locator('.ab-summary').waitFor();
   assert.equal(new URL(p.url()).searchParams.get('id'),original);
  }
  assert.equal(created.size,2);
  await go('tour/air-teams.html?group='+group);await click('[data-at=view][data-id="费用与结算"]');
  assert.match(await text('#air-teams'),/已接收/);assert.match(await text('#air-teams'),/81,000/);
  await go(entry+'?id=HFJS20261017010');assert.match(await text(),/已结后新增费用/);
  await ab('second-settlement');assert.match(await text(),/二次结算金额/);
  await p.reload();assert.match(await text(),/二次结算金额/);assert.deepEqual(errors,[]);
  console.log('外部同客户两单合结 9,000，同号不同客户分开，两笔散客各建一单，回原订单查结算单号，页面脚本错误为零');
 }catch(e){console.error(p.url(),(await text('body')).slice(-390));throw e;}
 finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
