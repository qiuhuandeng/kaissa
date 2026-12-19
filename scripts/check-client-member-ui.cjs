// 从项目根目录运行。传入 --screenshots 可保存会员中心与确认页走查图。
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const screens=process.argv.includes('--screenshots');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CAESAR_CHROME_PATH,args:['--allow-file-access-from-files']});
 try{
  for(const [width,height] of [[320,640],[375,812],[390,844],[430,932]]){
   const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
   const p=await ctx.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.setDefaultTimeout(4000);
   await p.route(/^https?:/,r=>r.abort());
   const el=s=>p.locator(s).first();
   const tap=a=>el('[data-account="'+a+'"]').tap();
   const check=async name=>{
    const overflow=await p.evaluate(()=>{
     const areas=['html','.mobile-frame','.mobile-content','#personalAssets','.m-pass','.m-block','.m-sheet[open]','.m-scroll','.client-wallet','.client-order-footer','.client-booking-panel'];
     return [...document.querySelectorAll(areas.join(','))].filter(n=>n.scrollWidth>n.clientWidth+1).map(x=>x.className||x.tagName);
    });
    assert.deepEqual(overflow,[],name+' 横向内容超宽 '+width+' '+overflow);
    const box=await el('.mobile-frame').boundingBox();
    assert.equal(box.width,width);
    const primary=el('dialog[open] .primary,.client-order-footer a:last-child');
    if(await primary.isVisible()){
     const b=await primary.boundingBox();
     assert.ok(b.height>=44&&b.y+b.height<=height+1&&b.x+b.width<=width+1,name+' 操作区不可见');
    }
    assert.deepEqual(errors,[]);
   };
   const goto=async file=>{await p.goto(new URL(file,pathToFileURL('client/profile.html')).href);await check(file);};
   const shot=async name=>{
    await check(name);
    if(screens&&width===390)await p.screenshot({path:'docs/evidence/client-member-ui/'+name+'.png'});
   };
   await goto('profile.html');
   await el('#member a[href$="#points"]').tap();
   await el('.m-actions').waitFor();
   await shot('points');
   assert.equal(await p.locator('#personalAssets input,#personalAssets select').count(),0);
   assert.equal(await p.locator('.m-actions button').count(),4);
   await tap('send');await shot('transfer');
   assert.equal(await p.locator('#relationship').count(),0);
   await p.fill('#amount','120');
   await el('[data-account=mode][data-id="1"]').tap();
   await p.fill('#relationship','姐妹');
   assert.equal(await p.inputValue('#amount'),'120');
   await shot('inherit');
   await p.setViewportSize({width,height:400});
   await p.fill('#amount','999999');
   await tap('review');
   assert.match(await el('.m-alert').innerText(),/可用/);
   await check('缩短视口');
   await p.fill('#amount','120');await tap('review');
   await p.setViewportSize({width,height});
   await shot('verify');
   assert.match(await el('dialog').innerText(),/姐妹/);
   await tap('edit');assert.equal(await p.inputValue('#relationship'),'姐妹');
   assert.equal(await p.inputValue('#amount'),'120');
   const handle=await el('.m-sheet header h2').boundingBox();
   await p.mouse.move(width/2,handle.y+8);await p.mouse.down();
   await p.mouse.move(width/2,handle.y+120,{steps:5});await p.mouse.up();
   await el('dialog').waitFor({state:'hidden'});
   assert.equal(await p.evaluate(()=>CaesarCenters.load().users[0].frozen),0);
   await el('[data-account=filter][data-id=支出]').tap();
   assert.match(await el('#ledger').innerText(),/暂无支出/);
   for(const view of ['login','orders','benefits','coupons']){
    await el('.client-member-benefits-tabs a[href="#'+view+'"]').tap();
    await el('.client-member-benefits-tabs a.active[href="#'+view+'"]').waitFor();
    await check(view);
   }
   await shot('coupons');
   await tap('redeem-code');await p.fill('#code','ZZ99999999');await tap('code');
   assert.match(await el('.m-alert').innerText(),/券码无效/);
   assert.equal(await p.inputValue('#code'),'ZZ99999999');
   await el('[data-sheet-close]').tap();
   await goto('product-detail.html?id=nordic-iceland#booking-panel');
   await goto('booking-travelers.html');
   await goto('booking-addons.html');
   await goto('booking-confirm.html');
   await el('.client-coupon').tap();await el('[data-use-points]').tap();
   assert.match(await el('.client-order-footer').innerText(),/103,804/);
   await el('.client-wallet').evaluate(n=>n.scrollIntoView({block:'center'}));
   await shot('checkout');
   await p.selectOption('#clientCompany','华北医疗集团｜亿步');
   assert.equal(await p.locator('[data-sale-points],[data-sale-coupon]:checked').count(),0);
   assert.match(await el('.client-order-footer').innerText(),/101,264.12/);
   await check('企业预订');
   await el('.client-order-footer a').tap();
   await p.waitForURL('**/booking-pay*');
   await el('.client-pay-mode:nth-child(2)').tap();await el('.client-pay-method:nth-child(2)').tap();
   assert.equal(await el('.client-pay-method.selected b').innerText(),'已选');
   assert.equal(await el('.client-pay-method:first-child b').innerText(),'可用');
   assert.match(await el('.client-pay-amount-card').innerText(),/81,264.12/);
   await check('定金支付');
   await el('.client-pay-footer a').tap();await p.waitForURL('**/booking-success*');
   await check('支付结果');
   await el('.client-success-footer a:last-child').tap();await p.waitForURL('**/order-detail*');
   await check('订单详情');
   await el('a[href*="refund.html"]').tap();await p.waitForURL('**/refund*');
   await el('.client-refund-reasons label:nth-child(2)').tap();
   assert.match(await el('.client-refund-reasons .active').innerText(),/证件/);
   await el('.client-refund-footer a:last-child').tap();
   assert.equal(await el('.client-refund-reasons').innerText(),'证件/签证原因');
   await check('退款回显');
   console.log(`✓ ${width} × ${height} 会员页签、积分、券码、下单、定金、退款`);
   await ctx.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
