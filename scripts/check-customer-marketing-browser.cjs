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
  { // 企业建档与员工维护
   await go('merchant/customer/enterprise-list.html');
   await p.getByText('新增企业客户',{exact:true}).first().click();
   await p.fill('#enterpriseName','杭州秋游集团');
   await p.selectOption('#customerKind','集团客户');
   await p.fill('#enterpriseContact','王总');
   await p.fill('#enterprisePhone','13910001122');
   await p.getByText('保存并进入详情',{exact:true}).first().click();
   await p.waitForTimeout(350);
   await click('[data-detail-tab=employees]');
   await click('#addStaff');
   await click('#keepStaff');
   assert.ok(await ev(()=>CustomerPolicy.employee(CustomerPolicy.findOrg('杭州秋游集团','会展'),'13820001137','王芳')));
   assert.deepEqual(errors,[]);log("✓ 企业建档与员工维护");
  }
  { // 统一会员、门店成交、等级评估
   await go('merchant/member/registered-users.html');
   await p.waitForTimeout(200);
   assert.match(p.url(),/admin\/members/);
   assert.ok((await txt()).includes('来源渠道'));
   await go('merchant/member/store-customers.html');
   assert.ok(await ev(()=>{const s=CaesarCenters.load();return [...document.querySelectorAll('table tbody tr')].filter(row=>row.offsetWidth).every(row=>s.users.some(u=>row.innerText.includes(u.id)&&s.orders.some(o=>o.uid===u.id&&o.store===CaesarCenters.stores[0])))}));
   await go('merchant/member/level-tasks.html');
   assert.match(await txt(),/回团次日评估/);
   await p.getByText('评估明细',{exact:true}).first().click();
   assert.match(await txt(),/账户状态异常/);
   assert.deepEqual(errors,[]);log("✓ 统一会员、门店成交、等级评估");
  }
  { // 组合报价试算
   await go('merchant/channel/pricing.html?mode=edit');
   assert.match(await txt('#result'),/8800/);const row=p.locator('#priceBody tr').first();
   await row.locator('select').nth(2).selectOption({label:'固定金额'});
   await row.locator('input').nth(1).fill('8700');
   await click('#keep');
   assert.match(await txt('#result'),/8700/);
   await p.selectOption('#customer','集团客户');
   assert.match(await txt('#result'),/9700/);
   await p.fill('#mobile','13900000000');
   assert.match(await txt('#result'),/未匹配/);
   await ev(()=>localStorage.removeItem('kaissa.prices.1'));
   assert.deepEqual(errors,[]);log("✓ 组合报价试算");
  }
  { // 活动三步、批量排除、审批上线、重新打开、员工领券
   await go('merchant/marketing/activity-edit.html');
   await sel('scene','专场');
   await sel('period','每日定时');
   await act('wizard-next');
   await act('plan-add-coupon');
   await click('[data-plan-coupon-id]');
   await act('plan-coupons-confirm');
   await act('plan-batch');
   await p.fill('#batchQuery','PQ00001');
   await click('#excludeBatch');
   await act('batch-apply');
   await act('wizard-next');
   await act('submit-activity');
   await click('#cxLayer .btn-primary');
   await p.waitForTimeout(540);const scope=await ev(()=>{let M=CaesarCenters,s=M.load(),a=s.approvals[0];let h=s.activities.find(x=>x.id===a.target);while(a.status==='审批中')M.approve(s,a.id,'通过','同意');M.launchActivityPlan(s,h);M.save(s);s=M.load();return [h.status,s.whitelist.filter(x=>x.activity===h.id).length,s.whitelist.some(x=>x.activity===h.id&&x.schedule==='PQ00001')]});
   assert.deepEqual(scope,['上线',3249,false]);
   await go('client/member-benefits.html');
   await click('[data-account=activity]');
   assert.match(await txt('#feedback'),/办理成功/);
   assert.deepEqual(errors,[]);log("✓ 活动三步、批量排除、审批上线、重新打开、员工领券");
  }
  { // 券包两种面额一次发至22人
   await go('merchant/marketing/issue-create.html');
   await act('pack-add');
   await act('task-check');
   await act('task-submit');
   await p.waitForTimeout(380);
   assert.deepEqual(await ev(()=>{const s=CaesarCenters.load(),t=s.couponTasks[0],ws=s.wallet.filter(x=>x.task===t.id);return [t.status,t.completedUnits.length,ws.length,new Set(ws.map(x=>x.uid)).size,new Set(ws.map(x=>x.template+x.tier)).size]}),['已完成',44,44,22,2]);
   assert.deepEqual(errors,[]);log("✓ 券包两种面额一次发至22人");
  }
  { // 早鸟限额和分摊
   await go('merchant/marketing/coupon-templates.html');
   await act('new-template');
   await p.waitForTimeout(300);
   await sel('family','早鸟');
   await click('#coupon-tab-rules');
   await p.fill('[name=perScheduleLimit]','10');
   assert.match(await txt('#coupon-panel-rules'),/产品承担 100%/);
   await act('template-save');
   await p.waitForTimeout(330);
   await click('#cxLayer .btn-primary');
   await p.waitForTimeout(330);
   assert.equal(await ev(()=>CaesarCenters.load().templates.find(x=>x.tiers[0].family==='早鸟')?.useRules.perScheduleLimit),10);
   assert.deepEqual(errors,[]);log("✓ 早鸟限额和分摊");
  }
  { // 转赠、审批、指定好友领取
   await go('client/member-benefits.html?x=1#points');
   await click('[data-account=send]');await click('[data-account=review]');await click('[data-account=gift]');const key=await ev(()=>CaesarCenters.load().approvals[0].target);
   await go('merchant/approval/approvals.html');
   await p.locator('tr').filter({hasText:'积分转赠'}).getByText('审批',{exact:true}).first().click();
   await p.waitForTimeout(240);
   await p.fill('#approvalOpinion','核对赠送双方');
   await click('#approvalSubmitBtn');
   await p.waitForTimeout(230);
   await go('client/member-benefits.html?gift='+key);
   await click('[data-account=receive]');
   assert.match(await txt('#feedback'),/指定好友/);
   await click('a[href="#login"]');
   await p.fill('#loginPhone','13820001137');
   await click('[data-account=login]');
   await go('client/member-benefits.html?gift='+key);
   await click('[data-account=receive]');
   assert.ok(await ev(()=>CaesarCenters.load().approvals[0].claimed));
   assert.deepEqual(errors,[]);log("✓ 转赠、审批、指定好友领取");
  }
  { // PC 重新报价、资源校验、待确认及释放
   await go('merchant/sales/booking.html?from=quote&product=三亚亲子5日游&type=free');
   await p.selectOption('#channelSource','大客户渠道');
   assert.match(await txt('#priceDecision'),/13,192/);
   await p.selectOption('#channelSource','途牛（手工单）');
   assert.match(await txt('#priceDecision'),/11,968/);
   await p.selectOption('#channelSource','门店');
   await click('[data-sale-coupon]');
   await p.fill('[data-sale-points]','100');
   await p.selectOption('#orderProcessMode','confirm');
   await click('#createOrder');
   const wallet=()=>ev(()=>CaesarCenters.load().wallet.find(w=>w.id==='KQS13800138001').status);
   assert.equal(await wallet(),'已领取');
   await p.selectOption('#orderProcessMode','pending');
   await click('#createOrder');
   await p.waitForTimeout(480);
   assert.equal(await wallet(),'已锁定');
   assert.equal(await ev(()=>CaesarCenters.load().orders[0].payable),13470);
   await ev(()=>SalesMemberCheckout.settle(CaesarCenters.load().orders[0].id,false));
   assert.equal(await wallet(),'已领取');
   assert.deepEqual(errors,[]);log("✓ PC 重新报价、资源校验、待确认及释放");
  }
  { // 售后、财务回单、现金扣损和退分
   await go('merchant/sales/orders-after-sales.html');
   await click('[data-order-no="OD-HY-1022"] [data-open-after-detail]');
   assert.match(await txt('#afterSalesDetailSections'),/退款完成后退回 1,000 分/);
   await click('[href*="RFD-HY-1022"]');
   await p.waitForTimeout(240);
   await p.fill('#refundBankFlow','WX2026001');
   await click('#confirmRefundExecute');
   await p.waitForTimeout(350);const refundRow='[data-refund-no="RFD-HY-1022"]';
   assert.match(await txt(refundRow),/待回单/);
   await click(refundRow+' [data-primary-action]');
   await p.waitForTimeout(350);
   await p.fill('#refundBankFlow','WX2026001');
   await click('#confirmRefundExecute');
   assert.deepEqual(await ev(()=>{const s=CaesarCenters.load(),o=s.orders.find(x=>x.id==='OD-HY-1022');return [o.refund,o.status,s.pointFlows.find(x=>x.source===o.id&&x.type==='抵扣退回').qty]}),[8800,'已退款',1000]);
   await p.reload();
   assert.match(await txt(refundRow),/已完成/);
   assert.deepEqual(errors,[]);log("✓ 售后、财务回单、现金扣损和退分");
  }
  { // 移动销售本人用券及积分
   await p.setViewportSize({width:390,height:880});
   await go('sales/index.html');const sub=()=>click('[data-action=submit]');
   await sub();
   await p.waitForTimeout(160);
   await click('[data-go=products]');
   await click('[data-id=sanya]');
   await click('[name=slot][value=nov18]');
   await click('[data-action=book-start]');
   await sub();
   await sel('customerId','C01');
   await sub();
   await click('[data-sale-coupon]');
   await p.fill('[data-sale-points]','100');
   await click('[name=accept]');
   await sub();
   assert.deepEqual(await ev(()=>{const s=CaesarCenters.load();return [s.orders[0].payable,s.wallet.find(w=>w.id==='KQS13900000001').status,document.documentElement.scrollWidth]}),[11870,'已使用',390]);
   assert.deepEqual(errors,[]);log("✓ 移动销售本人用券及积分");
  }
  { // 新手机授权、实名及跨端同一账号
   await go('client/member-benefits.html?x=1#login');
   await p.fill('#loginPhone','13799998888');
   await click('[data-account=login]');
   await click('[data-account=verify]');
   assert.deepEqual(await ev(()=>{const u=CaesarCenters.load().users.find(x=>x.phone==='13799998888');return [u.grade,u.store,document.documentElement.scrollWidth]}),['蓝卡','',390]);
   await p.setViewportSize({width:1280,height:900});
   await go('admin/members.html');
   assert.match(await txt(),/137\*+8888/);
   assert.deepEqual(errors,[]);log("✓ 新手机授权、实名及跨端同一账号");
  }
  { // 闭环渠道设置与券码工作簿导出
   await go('merchant/marketing/coupon-issue.html');
   await click('[data-cx-tab="推广投放"]');
   await act('new-promotion');
   await sel('promotionKind','codes');
   await p.selectOption('#cxLayer [name=channel]','');
   await act('form-save');
   await click('#cxLayer .btn-primary');
   await p.waitForTimeout(250);
   assert.equal(await p.locator('[data-cx-action=promotion-export]').count(),0);
   await act('promotion-set');
   await act('form-save');
   await p.waitForTimeout(210);
   await act('promotion-view');const dl=p.waitForEvent('download');
   await act('promotion-export');const file=await dl;
   assert.match(file.suggestedFilename(),/券码/);
   assert.deepEqual(errors,[]);log("✓ 闭环渠道设置与券码工作簿导出");
  }
  { // 动态新增会员等级
   await go('merchant/member/level-rules.html');
   await act('new-level-version');
   await act('add-grade');
   await p.locator('#cxLayer [data-level-name]').last().fill('星耀卡');
   await act('version-save-draft');
   await p.waitForTimeout(200);
   await click('#cxLayer .btn-primary');
   assert.equal(await ev(()=>CaesarCenters.load().levelVersions[0].levels.at(-1).name),'星耀卡');
   assert.deepEqual(errors,[]);log("✓ 动态新增会员等级");
  }
  { // 特价产品审批前后
   await go('merchant/product/product-self-edit.html');
   await click('#allowPoints');
   assert.deepEqual(await ev(()=>{saveCustomerSales(true);const M=CaesarCenters,s=M.load(),a=s.approvals[0],before=s.productPolicies[a.target]?.points;while(a.status==='审批中')M.approve(s,a.id,'通过','价格已核准');M.save(s);return [a.kind,before===false,s.productPolicies[a.target].points]}),['特价产品关闭积分',false,false]);
   assert.deepEqual(errors,[]);log("✓ 特价产品审批前后");
  }
  { // 实际包船开单硬软切边界与第101间
   await go('merchant/sales/booking.html?from=quote&product=理想号地中海邮轮&type=cruise');
   await p.selectOption('#charterCut','硬切');const quantity='[data-composition-input][data-composition-field=cabinCount]';
   for(const [rooms,hard,soft] of [[49,4800,5100],[50,4500,4850],[100,4500,4850],[101,4100,4500]]){
    await p.fill(quantity,String(rooms));
   await p.locator(quantity).blur();
    for(const [cut,unit] of [['硬切',hard],['软切',soft]]){
      await p.selectOption('#charterCut',cut);
      assert.equal(await p.inputValue(quantity),String(rooms));
      assert.ok((await txt('#priceDecision')).includes((unit*rooms).toLocaleString('zh-CN')),await txt('#priceDecision'));
    }
   }
   await p.selectOption('[data-room-page]','10');
   assert.match(await txt('.cruise-room-details summary'),/101间/);
   assert.deepEqual(errors,[]);log("✓ 实际包船开单硬软切边界与第101间");
  }
  { // 专场二维码与邀请专属入口
   await go('merchant/marketing/activity-edit.html');
   await sel('scene','专场');
   await sel('entry','专属链接 / 二维码');
   await act('wizard-next');
   await act('plan-add-coupon');
   await click('[data-plan-coupon-id]');
   await act('plan-coupons-confirm');
   await act('wizard-next');
   await act('submit-activity');
   await click('#cxLayer .btn-primary');
   await p.waitForTimeout(540);
   await ev(()=>{const M=CaesarCenters,s=M.load(),a=s.approvals[0];while(a.status==='审批中')M.approve(s,a.id,'通过','同意');M.launchActivityPlan(s,s.activities.find(x=>x.id===a.target));M.save(s);});
   await p.reload();
   await p.waitForTimeout(280);const href=await p.locator('a[href*=invite]').first().getAttribute('href');
   assert.match(href,/invite=/);
   assert.ok(await p.locator('.cx-template-scope-summary svg').count());
   await p.goto(href);
   await p.waitForTimeout(220);
   assert.ok(await p.locator('[data-account=activity]').count());
   assert.deepEqual(errors,[]);log("✓ 专场二维码与邀请专属入口");
  }
  { // 航次调价预览、送审、审批生效、实际开单与反查
   const stock='HC-IDEAL-20261112|BA',pricing='merchant/channel/pricing.html?stock='+encodeURIComponent(stock)+'&mode=edit',inv='merchant/cruise/inventory.html?id='+encodeURIComponent(stock);
   await go(inv);
   await p.getByText('舱位价格',{exact:true}).last().click();
   await p.getByText('门店与渠道结算价',{exact:true}).last().click();
   await click('a[href*="channel/pricing"]');
   await p.waitForTimeout(310);
   assert.match(await txt('[data-cut="硬切"][data-rooms="50"]'),/10,200/);
   assert.match(await txt('[data-cut="软切"][data-rooms="101"]'),/501,750/);
   await p.fill('#qty','0');
   assert.match(await txt('#result'),/舱房数/);
   await p.fill('#qty','50');
   await p.fill('[aria-label="第2档起订间数"]','55');
   assert.match(await txt('#cabinBody'),/55–100/);
   await p.fill('[aria-label="第2档起订间数"]','50');
   await p.fill('[aria-label="第2档硬切单价"]','4400');
   await click('#reviewButton');
   assert.match(await txt('#afterPrice'),/4,400/);
   await click('#submitCharter');
   await p.waitForTimeout(200);
   assert.match(await txt('#result'),/225000/);
   await click('#application a[href*=approvalNo]');
   await p.locator('.content #approvalOpinion').waitFor({state:'visible'});
   assert.match(await txt(),/包船梯度价/);
   await p.fill('#approvalOpinion','核对硬切新价与有效期');
   await click('#approvalSubmitBtn');
   await p.waitForTimeout(240);
   await go('merchant/sales/booking.html?from=quote&product=理想号地中海邮轮&type=cruise');
   await p.selectOption('#charterCut','硬切');const amountBox='[data-composition-input][data-composition-field=cabinCount]';
   await p.fill(amountBox,'50');
   await p.locator(amountBox).blur();
   assert.match(await txt('#priceDecision'),/TJ-.*220,000/);
   assert.match(await txt('#feeLines'),/220,000/);
   await go(pricing);
   assert.match(await txt('#currentRule'),/4,400/);
   await click('#returnStock');
   await p.waitForTimeout(300);
   assert.match(await txt(),/硬切 ¥4,400/);
   assert.deepEqual(errors,[]);log("✓ 航次调价预览、送审、审批生效、实际开单与反查");
  }
  { // 首单自动建档后小程序登录与集团查询
   await go('merchant/sales/booking.html?from=quote&product=三亚亲子5日游&type=free');
   await p.fill('#contactName','顾晴');
   await p.fill('#contactPhone','13987651234');
   await p.selectOption('#orderProcessMode','pending');
   await click('#createOrder');
   await p.waitForTimeout(270);
   assert.deepEqual(await ev(()=>{const s=CaesarCenters.load(),o=s.orders[0],u=s.users.find(x=>x.phone==='13987651234');return [o.status,u?.name,u?.id===o.uid,u?.count]}),['待确认','顾晴',true,1]);
   await go('client/member-benefits.html?x=1#login');
   await p.fill('#loginPhone','13987651234');
   await p.fill('#nickname','晴天');
   await click('[data-account=login]');
   await click('a[href="#orders"]');
   await p.waitForTimeout(150);
   assert.match(await txt('#personalAssets'),/三亚亲子/);
   await go('admin/members.html');
   await p.fill('[data-filter=uid]','13987651234');
   await click('#cxFilters button[type=submit]');
   assert.match(await txt('tbody'),/顾晴/);
   assert.deepEqual(errors,[]);log("✓ 首单自动建档后小程序登录与集团查询");
  }
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,1100));process.exitCode=1});
