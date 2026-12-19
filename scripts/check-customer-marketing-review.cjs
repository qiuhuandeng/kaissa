// 由项目根目录执行，使用独立的临时浏览器资料。
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict'),log=console.log;
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CAESAR_CHROME_PATH,args:['--allow-file-access-from-files']});
 const c=await b.newContext({viewport:{width:1440,height:960}}),p=await c.newPage(),errors=[];
 p.setDefaultTimeout(5500);
 p.on('pageerror',e=>errors.push([p.url().split('/').at(-1),e.message]));
 p.on('dialog',d=>d.accept());
 await p.route(/^https?:/,r=>r.abort());
 const go=async f=>{await p.goto(pathToFileURL(f.split('?')[0]).href+(f.includes('?')?'?'+f.split('?')[1]:''));await p.waitForTimeout(140)};
 const txt=async (sel='body')=>await p.locator(sel).first().innerText(),click=async s=>p.locator(s).first().click(),
 act=a=>click('[data-cx-action="'+a+'"]'),sel=async(k,v)=>p.selectOption('[name="'+k+'"]',v),ev=cb=>p.evaluate(cb);
 try{
  { // 等级到期预览、登记及结果明细
   await go('merchant/member/level-tasks.html');
   await act('expiry-check');
   await sel('expiryMode','重置');
   assert.match(await txt('#expiryRows'),/王思远/);
   await act('expiry-register');
   await act('confirm-run');
   assert.match(await txt('tbody'),/到期试算/);
   await click('[data-cx-tab="评估明细"]');
   await act('snapshot');
   assert.match(await txt('#cxLayer'),/到期方案/);
   assert.deepEqual(errors,[]);log("✓ 等级到期预览、登记及结果明细");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 指定继承、审批、本人核对及接收
   await go('client/member-benefits.html?x=1#points');
   await click('[data-account=inherit]');
   await p.fill('#relationship','姐妹');
   await click('[data-account=review]');assert.match(await txt('.m-sheet'),/姐妹/);
   await click('[data-account=gift]');
   const key=await ev(()=>CaesarCenters.load().approvals[0].target);
   await go('merchant/approval/approvals.html');
   await p.locator('tr').filter({hasText:'积分继承'}).getByText('审批',{exact:true}).first().click();
   await p.waitForTimeout(240);
   assert.match(await txt(),/姐妹/);
   await p.fill('#approvalOpinion','核对赠送双方');
   await click('#approvalSubmitBtn');
   await p.waitForTimeout(230);
   await go('client/member-benefits.html?gift='+key);
   await click('[data-account=receive]');
   assert.match(await txt('#feedback'),/指定继承人/);
   await click('a[href="#login"]');
   await p.fill('#loginPhone','13820001137');
   await click('[data-account=login]');
   await go('client/member-benefits.html?gift='+key);
   await click('[data-account=receive]');
   assert.ok(await ev(()=>CaesarCenters.load().approvals[0].claimed));
   assert.deepEqual(errors,[]);log("✓ 指定继承、审批、本人核对及接收");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 每日时段可投数量与未排期差额
   await go('merchant/marketing/activity-edit.html');
   await sel('period','每日定时');
   await p.fill('[name=start]','2026-10-22T00:00');
   await p.fill('[name=end]','2026-10-31T23:59');
   await p.locator('[name=end]').blur();
   assert.match(await txt('#placementHint'),/4000 张未排期/);
   await p.fill('[name=hourLimit]','500');
   await p.locator('[name=hourLimit]').blur();
   assert.match(await txt('#placementHint'),/已覆盖总量/);
   assert.deepEqual(errors,[]);log("✓ 每日时段可投数量与未排期差额");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 部分退订、回单及优惠冲销
   await go('merchant/sales/orders-after-sales.html');
   await click('[data-order-no="OD-HY-1024"] [data-open-after-detail]');
assert.match(await txt('#afterSalesDetailSections'),/保留 1 人/);
   await click('[href*="RFD-HY-1024"]');
   await p.waitForTimeout(240);
   await p.fill('#refundBankFlow','WX2026001');
   await click('#confirmRefundExecute');
   await p.waitForTimeout(350);
   const refundRow='[data-refund-no="RFD-HY-1024"]';
   assert.match(await txt(refundRow),/待回单/);
   await click(refundRow+' [data-primary-action]');
   await p.waitForTimeout(350);
   await p.fill('#refundBankFlow','WX2026001');
   await click('#confirmRefundExecute');
assert.deepEqual(await ev(()=>{const s=CaesarCenters.load(),o=s.orders.find(x=>x.id==='OD-HY-1024');return [o.refund,o.status,s.wallet.find(x=>x.id==='KQ-HY-1024').status]}),[4500,'待出行','已使用']);
   await p.reload();
   assert.match(await txt(refundRow),/已完成/);
assert.deepEqual(await ev(()=>{const s=CaesarCenters.load(),o=s.orders.find(o=>o.id==='OD-HY-1024');return [o.partialRefund.points,s.couponFlows.find(f=>f.type==='部分冲销'&&f.order===o.id).amount]}),[500,-150]);
   assert.deepEqual(errors,[]);log("✓ 部分退订、回单及优惠冲销");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 小程序下单、支付、详情与退款申请
   await p.setViewportSize({width:390,height:845});
   await go('client/booking-travelers.html');
   assert.match(await txt('.client-contact-card'),/张建国/);
   await click('.client-order-footer a');
   await click('.client-order-footer a');
   await click('[data-sale-coupon]');
   await p.fill('[data-sale-points]','100');
assert.match(await txt('.client-order-footer'),/103,986/);
   await click('.client-order-footer a');
   await p.waitForTimeout(230);
   assert.match(await txt('.client-pay-footer'),/103,986/);
   await click('.client-pay-footer a');
   await p.waitForURL('**/booking-success.html*');
   assert.match(await txt('.client-success-hero'),/103,986/);
   await click('.client-success-footer a:last-child');
   await p.waitForTimeout(230);
   assert.match(await txt('.client-order-detail-price'),/103,986/);
   await click('[href*="refund.html"]');
   await p.waitForTimeout(230);
   assert.match(await txt('.client-refund-rule'),/100 积分/);
   assert.match(await txt('.client-refund-amount'),/103,986/);
   await click('.client-refund-footer a:last-child');
   assert.match(await txt('.client-refund-footer'),/已提交/);
   await go('client/member-benefits.html?x=1#orders');
   assert.match(await txt('#personalAssets'),/退款申请已提交/);
assert.deepEqual(await ev(()=>{const s=CaesarCenters.load(),o=s.orders.find(x=>x.clientBooking);return [o.paid,o.pointsUsed,o.couponDiscount,s.wallet.find(x=>x.order===o.id).status,s.users.find(x=>x.id===o.uid).balance]}),[103986,100,400,'已使用',1820]);
   assert.deepEqual(errors,[]);log("✓ 小程序下单、支付、详情与退款申请");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 员工协议价、定金尾款与重复支付防护
   await p.setViewportSize({width:390,height:845});
   await go('client/booking-confirm.html');
   await p.selectOption('#clientCompany','华北医疗集团｜亿步');
assert.equal(await p.locator('[data-sale-points]').count(),0);
   assert.match(await txt('.client-order-footer'),/101,264.12/);
   await click('.client-order-footer a');
   await p.waitForTimeout(250);
   await click('.client-pay-mode:nth-child(2)');
   await click('.client-pay-method:nth-child(2)');
assert.match(await txt('.client-pay-footer'),/20,000/);
const payURL=p.url();
   await click('.client-pay-footer a');
   await p.waitForURL('**/booking-success.html*');
assert.match(await txt('.client-success-hero'),/81,264.12/);
   await p.goto(payURL);
   await p.waitForURL('**/booking-success.html*');
assert.deepEqual(await ev(()=>{const s=CaesarCenters.load(),rows=s.orders.filter(x=>x.clientBooking);return [rows.length,rows[0].payment,rows[0].paid,rows[0].status]}),[1,'银行卡支付',20000,'待付尾款']);
   assert.deepEqual(errors,[]);log("✓ 员工协议价、定金尾款与重复支付防护");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 支付前券失效和切换账户
   await go('client/booking-confirm.html');
   await click('[data-sale-coupon]');
   await click('.client-order-footer a');
   await p.waitForTimeout(250);
   await ev(()=>{const M=CaesarCenters,s=M.load();s.wallet.find(w=>w.id==='KQ20261000001').status='已回收';M.save(s)});
   await click('.client-pay-footer a');
   assert.match(await txt('.client-pay-amount-card'),/已领取/);
assert.equal(await ev(()=>CaesarCenters.load().orders.filter(o=>o.clientBooking).length),0);
   await ev(()=>sessionStorage.setItem('kaissa.myPhone','13820001137'));
   await p.reload();
   assert.match(await txt(),/重新核对订单/);
   assert.deepEqual(errors,[]);log("✓ 支付前券失效和切换账户");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 营销端配置独立零售单通用券
   await go('merchant/marketing/coupon-templates.html');
   await act('new-template');
   await p.waitForTimeout(300);
   await sel('family','订单优惠');
   await click('#coupon-tab-rules');
   await sel('couponRetailShared','允许');
   await act('template-save');
   await p.waitForTimeout(330);
   await click('#cxLayer .btn-primary');
   await p.waitForTimeout(330);
   assert.ok(await ev(()=>CaesarCenters.load().templates.some(x=>x.useRules?.retailShared===true)));
   assert.deepEqual(errors,[]);log("✓ 营销端配置独立零售单通用券");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,1100));process.exitCode=1});
