// 从项目根目录运行。可传入本地预览地址，AIR_EVIDENCE 用于保存验收画面。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai'});
 p.setDefaultTimeout(4800);
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
 let now=Date.parse('2026-12-17T10:00:00+08:00');
 const tick=()=>p.clock.setFixedTime(new Date(now+=60000));
 const go=async dest=>{await tick();await p.goto(new URL(dest,base).href);};
 const edit='tour/air-order-edit.html?type=bsp',list='tour/air-orders.html';
 const click=s=>p.locator(s).first().click();
 const ao=(a,id)=>click('[data-ao="'+a+'"]'+(id?'[data-id="'+id+'"]':''));
 const tab=k=>click('.tab-bar [data-id="'+k+'"]'),last=()=>tab('价格与结算');
 const field=(k,part='#ao-edit-form')=>p.locator(part+' [data-field="'+k+'"]');
 const receipt=k=>field(k,'#ao-layer');
 const pageText=(sel='#air-orders-app')=>p.innerText(sel);
 const count=()=>p.evaluate(()=>AirOrders.load().orders.filter(o=>o.manualEntry).length);
 const current=async()=>{
   await p.waitForURL(/air-order-detail\.html/);
   await p.waitForSelector('.ao-summary');
   return p.evaluate(()=>AirOrders.load().orders.find(x=>x.id===new URL(location.href).searchParams.get('id')));
 };
 const confirm=async()=>{
   await ao('confirm-order');
   if(await p.locator('#ao-layer-error').isVisible())throw Error(await pageText('#ao-layer-error'));
   return current();
 };
 const review=async()=>{
   await ao('review-edit');
   if(await p.locator('#ao-error').isVisible())throw Error(await pageText('#ao-error'));
   await p.waitForSelector('#ao-layer.show [data-field=quoteProof]');
 };
 const pass=msg=>{assert.deepEqual(errors,[]);console.log('PASS '+msg);};
 async function shot(name){
   if(!process.env.AIR_EVIDENCE)return;
   fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
   await p.waitForTimeout(420);
   await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png')});
 }
 try{
   await go(list);await p.getByRole("button",{name:"新增订单",exact:true}).click();await click(".ao-new-menu a[href*=bsp]");await p.waitForSelector("#ao-edit-form");
   const n=await count();
   assert.equal(await p.locator('[data-ao=review-edit]').count(),0);
   await field('customer').selectOption('+personal');await field('personalName').fill('林晓');
   await tab('行程与机位');
   for(const k of ['carrier','supplier'])await field(k).selectOption('中国国际航空');
   await field('legs.0.flight').fill('CA1501');
   await field('legs.0.from').selectOption('PEK');await field('legs.0.to').selectOption('SHA');
   await field('legs.0.date').fill('2026-12-28');
   for(const [i,name] of ['林晓','林玥'].entries()){
     await tick();await tab('乘客');await ao('entry-person-new');
     const person=k=>field(k,'#ao-entry-person-form');
     await person('name').fill(name);await person('docType').selectOption('身份证');
     await person('docNo').fill('11010119880520001'+i);
     await ao('entry-person-save');
   }
   await last();await field('account').selectOption('BSP结算账户');
   const basis='两人含服务费确认单 QR-1208';
   for(const [k,v] of Object.entries({fare:5400,tax:200,cost:5600,sale:5900,service:100,priceBasis:basis,costBasis:'国航白屏 CA1501'}))
     await field(k).fill(String(v));
   await p.locator('#ao-edit-form h2').last().click();await p.evaluate(()=>scrollTo(0,0));
   assert.equal(await p.locator('[data-ao=review-edit]').evaluate(el=>el.getBoundingClientRect().top>=0),true);
   await shot('01-pricing');
   await review();assert.equal(await receipt('quoteContact').inputValue(),'林晓');
   assert.equal(await receipt('quoteProof').inputValue(),basis);
   assert.match(await pageText('#ao-layer'),/6,000\.00/);
   for(const width of [1280,1024,768,1440]){
     await p.setViewportSize({width,height:960});
     assert.ok(await p.evaluate(()=>{const el=document.querySelector('#ao-layer-body');return el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1;}),'抽屉越界 '+width);
   }
   await shot('02-review');
   await click('#ao-layer-footer [data-ao=close]');
   assert.equal(await count(),n);assert.equal(await field('sale').inputValue(),'5900');
   await field('quoteUntil').fill('2026-12-16');await review();await ao('confirm-order');
   assert.match(await pageText('#ao-layer-error'),/报价已失效/);assert.equal(await count(),n);
   await click('#ao-layer-footer [data-ao=close]');await field('quoteUntil').fill('2026-12-18');
   await review();await receipt('quoteContact').fill('林玥');
   const o=await confirm();
   assert.equal(await count(),n+1);
   assert.deepEqual([o.people.length,o.state,o.supplierConfirmed,o.quoteAccepted.sale,o.quoteAccepted.service,o.quoteAccepted.total,o.quoteAccepted.cost,o.quoteAccepted.proof,o.quoteAccepted.acceptedBy,o.quoteAccepted.operator],
     [2,'待出票',true,5900,100,6000,5600,basis,'林玥',o.operator]);
   assert.equal(new URL(p.url()).searchParams.get('tab'),'收付款');
   assert.equal(await p.locator('[data-ao=collect-order]').count(),1);await shot('03-payment');
   await tab('名单出票');assert.match(await pageText(),/现结收款尚未满足/);
   assert.equal(await p.locator('[data-ao=issue]').count(),0);
   await tab('订单资料');assert.match(await pageText(),/林玥/);assert.match(await pageText(),/国航白屏 CA1501/);
   assert.equal(await p.locator('[data-ao=reprice]').count(),1);await shot('04-original');
   await p.reload();assert.equal(await count(),n+1);
   pass('个人两人，报价 5900 加服务费 100，确认一次转收付款。关闭和过期不落单，缺款不能出票，原单可调价');
   await go(edit);await field('customerType').selectOption('内部');await ao('save-draft');
   const store=await current();assert.equal(store.state,'草稿');
   await go('tour/air-order-edit.html?id='+store.id);await last();
   assert.equal(await field('editReason').count(),0);
   await review();assert.equal(await receipt('quoteContact').inputValue(),'陈红');
   await receipt('quoteProof').fill('门店 MD-SK-001 接受回函');
   const a=await confirm();
   assert.equal(a.id,store.id);assert.equal(await count(),n+2);assert.equal(a.quoteAccepted.proof,'门店 MD-SK-001 接受回函');
   assert.equal(a.priceBasis,store.priceBasis);assert.equal(new URL(p.url()).searchParams.get('tab'),'名单出票');
   assert.match(await pageText(),/通行号待核/);
   pass('门店原草稿引用原委托，确认依据可替换，保留原价依据及编号，缺通行号不放行');
   await go(edit);await field('customerType').selectOption('内部');
   await field('sourceOrder').selectOption('HJ-SK-002');await ao('confirm-ok');await last();await ao('submit-edit');
   const call=await current();assert.equal(call.state,'待确认');assert.equal(call.quoteAccepted,undefined);
   await go(list+'?order='+encodeURIComponent(call.id));await ao('confirm-review',call.id);
   assert.equal(await receipt('quoteProof').inputValue(),call.priceBasis);
   assert.equal(await receipt('quoteContact').inputValue(),'王芳');
   await receipt('quoteProof').fill('');await ao('confirm-order');
   assert.match(await pageText('#ao-layer-error'),/确认依据/);
   await receipt('quoteProof').fill('呼叫中心最终确认件 002');await ao('confirm-order');
   await ao('detail',call.id);const pending=await current();assert.equal(pending.state,'待出票');
   assert.equal(pending.quoteAccepted.proof,'呼叫中心最终确认件 002');
   await tab('名单出票');assert.match(await pageText(),/可出票/);
   pass('原分步提交保留待确认，呼叫中心在列表沿用同一抽屉，空确认件不成交，订单核原通行号');
   await go('tour/air-customers.html');
   await p.locator('#air-customers tbody tr').filter({hasText:'华远科技有限公司'}).getByText('详情').click();
   await click('[data-view="合作条款"]');await click('[data-ac=terms]');await p.selectOption('#ac-layer [name=terms]','月结');
   await p.fill('#ac-layer [name=contract]','HF-QY-03');await p.fill('#ac-layer [name=limit]','80000');
   for(const k of ['save','review','approve'])await click('[data-ac='+k+']');
   await go(list);await p.getByText('导入建单',{exact:true}).click();await click('[data-ati=open][data-id=pnr]');
   await click('[data-ati=next]');await click('[data-ati=save]');await click('#ao-layer a[href*="air-order-edit"]');
   await last();await field('priceBasis').fill('企业差旅确认件 QWERTY');await review();
   assert.match(await pageText('#ao-layer'),/按约定后结/);await shot('05-monthly');
   const business=await confirm();
   assert.equal(new URL(p.url()).searchParams.get('tab'),'名单出票');
   assert.deepEqual([business.bookingPnr,business.clientTerms.terms,business.clientTerms.contract,business.quoteAccepted.proof],
      ['QWERTY','月结','HF-QY-03','企业差旅确认件 QWERTY']);
   assert.equal(await p.locator('.ar-ready').count(),4);
   pass('企业订座草稿直接接单，引用月结合同，原订座两人两段按额度核四个出票结果');
   if(await p.evaluate(()=>window.caesarAirCharterEnabled)){
     await go('tour/air-charters.html');
     const pid=await p.evaluate(()=>AirCharter.entryProjects()[0].id);
     await go('tour/air-charter-detail.html?id='+pid+'&view=sales');
     const sold=()=>p.evaluate(id=>AirCharter.totals(AirCharter.loadForEntry().projects.find(p=>p.id===id)).sold,pid);
     const before=await sold();await click('tr:has-text("纯票分销") a[href*="share="]');
     await last();await review();await click('#ao-layer-footer [data-ao=close]');assert.equal(await sold(),before);
     await review();const ch=await confirm();assert.equal(ch.supplyAcceptance.total,11000);
     assert.equal(await sold(),before+2);await p.reload();assert.equal(await sold(),before+2);
     pass('包机份额取消核对不扣位，确认后只增加 2 席、11000 元，刷新不重复成交');
    }
   await go(list);await click('.ao-new-menu .table-more-toggle');await click('.ao-new-menu a[href*=team]');
   await ao('team-mode','外部委托');await field('externalGroup').fill('WT-ORDER-3');await field('customer').selectOption('远行同业旅行社');
   await tab('行程与机位');await field('seat').selectOption({index:1});
   await tab('乘客');await ao('roster-open');await ao('roster-apply');
   assert.match(await pageText('#ao-layer'),/新增 2 人/);await click('#ao-layer-footer [data-ao=close]');
   await last();await field('account').selectOption('国航平台 P01');
   for(const [k,v] of Object.entries({fare:6200,tax:400,cost:6600,sale:7100,priceBasis:'外部团报价确认'}))await field(k).fill(String(v));
   await review();
   await receipt('quoteContact').fill('黄先生');const group=await confirm();
   assert.equal(group.externalGroup,'WT-ORDER-3');assert.equal(group.group,'');
   assert.equal(group.supplyAcceptance.acceptedBy,'黄先生');assert.equal(group.supplyAcceptance.proof,group.priceBasis);
   await tab('订单资料');assert.match(await pageText(),/黄先生/);
   pass('外部团队沿用原委托团号和名单，第四步确认供票，无需内部团号');
 }catch(e){
   console.error(p.url(),(await p.locator('body').innerText()).slice(-360));throw e;
 }finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
