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
  { // 跨主体新增、离职与会员轨迹
   await go('merchant/customer/enterprise-detail.html?customer=华北医疗集团&company=亿步');
   await click('#newPartner');
   await click('[data-save-enterprise-edit]');
   assert.match(await txt('#partnerRows'),/亿步/);
   await click('[data-detail-tab=employees]');
   assert.equal(await p.locator('#staffRows tr').count(),0);
   await click('#addStaff');
   await click('#keepStaff');
   await click('#staffRows button');
   await click('#keepStaff');
   assert.match(await txt('#companyStaff'),/移出/);
assert.equal(await ev(()=>CustomerPolicy.employee(CustomerPolicy.findOrg('华北医疗集团','亿步'),'13800138001')),true);
   await go('admin/members.html');
   await click('[data-cx-tab="未消费"]');
   await go('admin/member-detail.html?uid='+await ev(()=>CaesarCenterUI.state.users[0].id));
   await click('[data-cx-tab="身份轨迹"]');
   assert.match(await txt(),/建立档案/);
   await click('[data-cx-tab="订单轨迹"]');
   assert.match(await txt(),/成交门店/);
   assert.deepEqual(errors,[]);log("✓ 跨主体新增、离职与会员轨迹");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 专场估算、多券共同排除与时段进度
   await go('merchant/marketing/activity-edit.html');
   await sel('scene','专场');
   await sel('period','每日定时');
   assert.match(await txt('#estimateAudience'),/预计/);
   await act('wizard-next');
   await act('plan-add-coupon');
   await click('[data-plan-coupon-id]');
   await p.locator('[data-plan-coupon-id]').nth(1).click();
   await act('plan-coupons-confirm');
   await act('plan-batch');
   await p.fill('#batchQuery','PQ00001');
   await click('#excludeBatch');
   await act('batch-apply');
   await act('wizard-next');
   assert.match(await txt(),/今日已投/);
   assert.deepEqual(await ev(()=>CaesarCenterUI.wizard.couponOffers.map(o=>o.activityScope.scheduleIds.length)),[3249,3249]);
   assert.deepEqual(errors,[]);log("✓ 专场估算、多券共同排除与时段进度");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 家庭报名人数和优惠组数
   await go('merchant/marketing/coupon-templates.html');
   await act('new-template');
   await p.waitForTimeout(300);
   await sel('family','多人报名');
   await sel('peopleRule','家庭');
   await p.fill('[name=minAdults]','2');
   await sel('groupMode','按组优惠');
   await p.fill('[name=maxGroups]','3');
   await click('#coupon-tab-rules');
   await p.fill('[name=perScheduleLimit]','10');
   await act('template-save');
   await p.waitForTimeout(330);
   await click('#cxLayer .btn-primary');
   await p.waitForTimeout(330);
   assert.equal(await ev(()=>CaesarCenters.load().templates.find(x=>x.tiers[0].family==='多人报名')?.tiers[0].maxGroups),3);
   assert.deepEqual(errors,[]);log("✓ 家庭报名人数和优惠组数");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 无损退款确认后恢复已用券
   await go('merchant/sales/orders-after-sales.html');
   await click('[data-order-no="OD-HY-1023"] [data-open-after-detail]');
assert.match(await txt('#afterSalesDetailSections'),/未抵扣积分/);
   await click('[href*="RFD-HY-1023"]');
   await p.waitForTimeout(240);
   await p.fill('#refundBankFlow','WX2026001');
   await click('#confirmRefundExecute');
   await p.waitForTimeout(350);
   const refundRow='[data-refund-no="RFD-HY-1023"]';
   assert.match(await txt(refundRow),/待回单/);
   await click(refundRow+' [data-primary-action]');
   await p.waitForTimeout(350);
   await p.fill('#refundBankFlow','WX2026001');
   await click('#confirmRefundExecute');
assert.deepEqual(await ev(()=>{const s=CaesarCenters.load(),o=s.orders.find(x=>x.id==='OD-HY-1023');return [o.refund,o.status,s.wallet.find(x=>x.id==='KQ-HY-1023').status]}),[3480,'已退款','已领取']);
   await p.reload();
   assert.match(await txt(refundRow),/已完成/);
   await go('admin/member-detail.html?uid=KC202600004');
   await click('[data-cx-tab="订单轨迹"]');
   await p.getByText('OD-HY-1023',{exact:true}).first().click();
   assert.match(await txt('#cxLayer'),/退款冲销/);
   assert.match(await txt('#cxLayer'),/优惠券费用分摊/);
   assert.deepEqual(errors,[]);log("✓ 无损退款确认后恢复已用券");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 双券包逐券明细、流水和券查询
   await go('merchant/marketing/issue-create.html');
   await act('pack-add');
   await act('task-check');
   await act('task-submit');
   await p.waitForTimeout(380);
assert.deepEqual(await ev(()=>{const s=CaesarCenters.load(),t=s.couponTasks[0],ws=s.wallet.filter(x=>x.task===t.id);return [t.status,t.completedUnits.length,ws.length,new Set(ws.map(x=>x.uid)).size,new Set(ws.map(x=>x.template+x.tier)).size]}),['已完成',44,44,22,2]);
const taskNo=await ev(()=>CaesarCenters.load().couponTasks[0].id);
   await act('issue-view');
   await click('[data-task-detail-tab="逐券结果"]');
   assert.match(await txt('#cxLayer'),/44 张/);
   await go('merchant/marketing/coupon-ledger.html');if(!await p.locator('[data-filter=task]').isVisible())await act('toggle-filters');
   await p.fill('[data-filter=task]',taskNo);
   await click('.cx-filter-actions [type=submit]');
   assert.match(await txt('tbody'),new RegExp(taskNo));
   await click('[data-cx-tab="券查询"]');if(!await p.locator('[data-filter=task]').isVisible())await act('toggle-filters');
   await p.fill('[data-filter=task]',taskNo);
   await click('.cx-filter-actions [type=submit]');
   assert.match(await txt('tbody'),new RegExp(taskNo));
   assert.deepEqual(errors,[]);log("✓ 双券包逐券明细、流水和券查询");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 转赠撤回、异业失败重试
   await go('client/member-benefits.html?x=1#points');
   const before=await ev(()=>CaesarCenters.load().users[0].frozen);
   await click('[data-account=send]');await click('[data-account=review]');await click('[data-account=gift]');
   await click('.m-sheet [data-account=records]');await click('[data-account=revoke]');
   await click('[data-account=cancel-gift]');
   assert.match(await txt(),/已撤回/);
   assert.equal(await ev(()=>CaesarCenters.load().users[0].frozen),before);
   await go('client/member-benefits.html?x=1#benefits');
   await click('[data-account=swap]');await click('[data-account=in]');
   assert.match(await txt(),/可转回积分不足/);
   await click('[data-account=swap]');await click('[data-account=out]');
   await click('[data-account=retry-exchange]');
   assert.match(await txt(),/已尝试 2 次/);
   assert.deepEqual(errors,[]);log("✓ 转赠撤回、异业失败重试");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 调价历史及产品团期日期
   await go('merchant/channel/pricing.html?mode=edit');
   await p.fill('#trialSchedule','XSTQ320261125');
   await p.locator('#trialSchedule').blur();
   assert.equal(await p.inputValue('#trialDate'),'2026-11-25');
   await p.locator('#priceBody tr input').first().fill('98');
   await click('#keep');
   assert.match(await txt('#quoteRecords'),/售价 98%/);
   await p.reload();
   assert.match(await txt('#quoteRecords'),/售价 98%/);
   assert.deepEqual(errors,[]);log("✓ 调价历史及产品团期日期");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
  { // 移动员工价、未匹配拦截与不叠加
   await p.setViewportSize({width:390,height:880});
   await go('sales/index.html');
   const sub=()=>click('[data-action=submit]');
   await sub();
   await p.waitForTimeout(160);
   await click('[data-go=products]');
   await click('[data-id=sanya]');
   await click('[name=slot][value=nov18]');
   await click('[data-action=book-start]');
   await sub();
   await sel('customerId','C01');
   await sub();
   await sel('enterprise','华北医疗集团｜亿步');
   assert.match(await txt('[data-sale-preview]'),/未匹配/);
   await ev(()=>{const E=CustomerPolicy,x=E.findOrg('华北医疗集团','亿步');x.employees.push(['李梅','13900000001']);E.save(x);});
   await sel('enterprise','');
   await sel('enterprise','华北医疗集团｜亿步');
assert.match(await txt('[data-sale-preview]'),/11,640/);
   assert.equal(await p.locator('[data-sale-points]').count(),0);
assert.equal(await ev(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await click('[name=accept]');
   await sub();
   await p.waitForTimeout(200);
   assert.deepEqual(await ev(()=>{const o=CaesarCenters.load().orders[0];return [o.enterpriseName,o.customerGroup,o.payable]}),['华北医疗集团','集团客户',11640]);
   assert.deepEqual(errors,[]);log("✓ 移动员工价、未匹配拦截与不叠加");
   await ev(()=>{localStorage.clear();sessionStorage.clear()});
  }
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,1100));process.exitCode=1});
