const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright');
const base=process.env.CAISSA_CRUISE_PREPAY_TEST_URL||pathToFileURL(path.resolve('merchant')+'/').href;

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[],checks=[];
  const go=path=>page.goto(base+path);
  const check=(description,test)=>{assert.ok(test,description);checks.push(description);console.log('✓ '+description);};
  const contract='HT-YL-003', key='contracts|HT-YL-003|2026-11-12', schedule='CZ20261112001';
  const prepayPage='finance/finance-prepayment-offset.html';
  const input=id=>page.locator('#'+id);
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(6500);
  try{
    await go('tour/fulfillment-cost.html?view=payment');
    await input('paymentCruiseContract').selectOption(contract);
    check('原成本付款列表直接筛到已签合同两个无团号付款节点',await page.locator('#payableCostRows tr:visible[data-cruise-contract="'+contract+'"]').count()===2&&await page.locator('#payableCostRows tr:visible').count()===2);
    await input('resetPayments').click();
    check('清空合同筛选可回到普通成本付款',await page.locator('#payableCostRows tr:visible[data-cruise-contract=""]').count()>0);
    await go('cruise/procurement-contracts.html?id='+contract);
    await page.getByRole('link',{name:'查看本合同付款申请',exact:true}).click();
    await page.locator('#payableCostRows tr:visible [data-open-payment-create]').first().click();
    await page.locator('[data-apply-amount-input]').fill('100000');
    await input('submitPaymentApply').click();
    const request=await page.evaluate(()=>CaesarCruisePurchase.read().cruisePaymentHandoffs.requests[0]);
    check('已签合同可按节点发起无团号付款申请',request.cruiseContract===contract&&request.items[0].scheduleNo===''&&request.currency==='CNY'&&request.amount===100000);
    check('提交申请时尚无预付余额',await page.evaluate(()=>CruiseContractPayments.prepays().length)===0);

    await go('finance/finance-payment-apply.html?applyNo='+encodeURIComponent(request.id));
    await page.locator('#applyDetailDrawer [data-detail-primary]').click();
    await page.locator('#applyWorkDrawer [data-confirm-work]').click();
    const approval=await page.evaluate(id=>CruiseContractPayments.rows().find(item=>item.request.id===id).review.approvalNo,request.id);
    check('财务原付款复核可提交同一笔合同申请审批',!!approval&&await page.evaluate(()=>CruiseContractPayments.prepays().length)===0);

    await go('approval/approvals.html?view=todo&approvalNo='+encodeURIComponent(approval));
    await input('approvalSubmitBtn').click();
    await page.locator('#approvalModal').waitFor({state:'hidden'});
    await go('finance/finance-payment.html?applyNo='+encodeURIComponent(request.id));
    await page.locator('#paymentDetailDrawer [data-detail-primary]').click();
    check('原付款执行承接已批准申请，实付登记前余额仍为零',await input('workResult').inputValue()==='登记演示实付'&&await page.evaluate(()=>CruiseContractPayments.prepays().length)===0);
    await input('workPayAccount').fill('上海凯撒演示人民币账户');
    await input('workBankFlow').fill('DEMO-SHIP-001');
    await page.locator('#paymentWorkDrawer [data-confirm-work]').click();
    const prepay=await page.evaluate(()=>CruiseContractPayments.prepays()[0]);
    check('演示实付生成一条分币种、挂合同的预付，关联团为空',prepay.contract===contract&&prepay.currency==='CNY'&&prepay.balance===100000&&prepay.uses.length===0);
    check('重复实付被拒且预付条数不增加',await page.evaluate(id=>{
      try{CruiseContractPayments.execute(id,'登记实付','上海凯撒演示人民币账户','DEMO-SHIP-001');return false;}catch{return CruiseContractPayments.prepays().length===1;}
    },request.id));

    const row=page.locator('[data-contract-prepay="'+prepay.id+'"]');
    await go(prepayPage+'?prepayNo='+encodeURIComponent(prepay.id));
    await page.locator('#prepaymentDetailDrawer .modal-close').click();
    await row.getByRole('button',{name:'分摊',exact:true}).click();
    await page.getByText('用途分摊与付款余额分开记录',{exact:false}).waitFor();
    check('付款后原预付管理可按已关联团期分摊',await page.locator('[data-add-contract-prepay-use]').isEnabled());
    await page.locator('#prepaymentWorkDrawer .modal-close').click();

    await go('cruise/procurement-contracts.html?id='+contract+'&closeout='+encodeURIComponent(key));
    await page.locator('[data-cc-field=other]').fill('240000');
    await page.locator('[data-cce=confirm]').click();
    await go('tour/fulfillment-cost.html?scheduleNo='+schedule+'&cruiseSource='+encodeURIComponent(key));
    await input('submitScheduleCost').click();
    await page.locator('#actionResultModal.show').waitFor();
    const original=await page.evaluate(id=>{
      const tour=ProjectSettlementPage.schedules.find(item=>item.id===id);
      return {cost:tour.actual,pending:ProjectSettlementPage.totals(tour).pending};
    },schedule);
    await go(prepayPage+'?prepayNo='+encodeURIComponent(prepay.id));
    await page.locator('#prepaymentDetailDrawer .modal-close').click();
    await row.getByRole('button',{name:'分摊',exact:true}).click();
    await page.locator('[data-suggest-contract-prepay-use]').click();
    const suggestion=await page.locator('[data-contract-prepay-index]').evaluateAll(rows=>Object.fromEntries(rows.map(row=>[
      row.querySelector('[data-field-key="id"]').value,Number(row.querySelector('[data-field-key="allocated"]').value)
    ])));
    check('按两团48万与32万未付应付填入6万和4万，保持原预付与用途未变',suggestion[key+'|'+schedule]===60000&&suggestion[key+'|CZ20261112002']===40000&&await page.evaluate(()=>CruiseContractPayments.prepays()[0].uses.length)===0);
    await page.locator('#prepaymentWorkDrawer .modal-close').click();
    await row.getByRole('button',{name:'分摊',exact:true}).click();
    await page.locator('[data-add-contract-prepay-use]').click();
    await page.getByLabel('用途团期 1').selectOption(key+'|'+schedule);
    await page.getByLabel('分摊金额',{exact:true}).fill('40000');
    await input('workSubmitButton').click();
    check('分摊4万元只登记用途，预付仍是10万元',await page.evaluate(()=>{
      const p=CruiseContractPayments.prepays()[0];return p.uses[0].allocated===40000&&p.balance===100000&&p.offset===0;
    }));
    await row.getByRole('button',{name:'冲抵',exact:true}).click();
    await input('workOffsetAmount').fill('45000');
    await input('workSubmitButton').click();
    check('超过已分摊金额会被拒绝，原余额保持',await input('prepaymentWorkDrawer').isVisible()&&await page.evaluate(()=>CruiseContractPayments.prepays()[0].pending===null));
    await input('workOffsetAmount').fill('40000');
    await input('workSubmitButton').click();
    check('冲抵提交后待确认，余额未减少',await page.evaluate(()=>{
      const p=CruiseContractPayments.prepays()[0];return p.pending.amount===40000&&p.balance===100000;
    }));
    await row.getByRole('button',{name:'确认',exact:true}).click();
    await input('workSubmitButton').click();
    check('确认冲抵后预付剩6万元、团期记录抵用4万元',await page.evaluate(schedule=>{
      const p=CruiseContractPayments.prepays()[0], group=CruiseContractPayments.groupPayments(schedule)[0];return p.pending===null&&p.balance===60000&&group.offset===40000;
    },schedule));
    await go('tour/fulfillment-cost.html?scheduleNo='+schedule+'&cruiseSource='+encodeURIComponent(key));
    await page.locator('#scheduleCostDrawer .modal-close').click();
    const actual=await page.evaluate(id=>{
      ProjectSettlementPage.open(id,true);
      ProjectSettlementPage.tab('prepay');
      const tour=ProjectSettlementPage.schedules.find(item=>item.id===id);
      return {cost:tour.actual,totals:ProjectSettlementPage.totals(tour)};
    },schedule);
    await page.locator('[data-cruise-contract-offset]').first().waitFor();
    check('原团成本保持，原预付付款页签按4万元实抵减少待付',actual.cost===original.cost&&actual.totals.contractOffset===40000&&actual.totals.pending===original.pending-40000&&/40,000/.test(await page.locator('[data-cruise-contract-offset]').first().innerText()));

    await go('tour/fulfillment-cost.html?view=payment&cruiseContract='+contract);
    check('采购合同付款入口只显示该合同的未办节点',await page.locator('#payableCostRows tr:visible[data-cruise-payable=""]').count()===1&&await page.locator('#payableCostRows tr:visible').count()===1);
    await go('tour/fulfillment-cost.html?view=payment&scheduleNo='+schedule);
    const costRow=page.locator('[data-cruise-payable="'+key+'|'+schedule+'"]');
    await costRow.locator('[data-open-payment-create]').click();
    check('新确认团的普通付款只带出扣除冲抵后的剩余应付',Number(await page.locator('[data-apply-amount-input]').inputValue())===original.cost-40000);
    await input('applyReceiveAccount').fill('船方人民币示例收款账户');
    await page.locator('[data-apply-amount-input]').fill('30000');
    await input('submitPaymentApply').click();
    const ordinary=await page.evaluate(()=>CaesarCruisePurchase.read().cruisePaymentHandoffs.requests.find(item=>item.cruisePayable));
    check('团期普通付款申请沿原单保留团期、已确认来源及测试金额',ordinary.cruiseSchedule===schedule&&ordinary.amount===30000&&!ordinary.cruiseContract);
    await go('finance/finance-payment-apply.html?applyNo='+encodeURIComponent(ordinary.id));
    check('财务复核列表识别为普通付款，无预付入账',await page.locator('[data-cruise-contract-apply="'+ordinary.id+'"]').getAttribute('data-apply-type')==='普通付款'&&await page.evaluate(()=>CruiseContractPayments.prepays().length)===1);
    await page.locator('#applyDetailDrawer [data-detail-primary]').click();
    await page.locator('#applyWorkDrawer [data-confirm-work]').click();
    const ordinaryApproval=await page.evaluate(id=>CruiseContractPayments.rows().find(item=>item.request.id===id).review.approvalNo,ordinary.id);
    await go('approval/approvals.html?view=todo&approvalNo='+encodeURIComponent(ordinaryApproval));
    await input('approvalSubmitBtn').click();
    await page.locator('#approvalModal').waitFor({state:'hidden'});
    await go('finance/finance-payment.html?applyNo='+encodeURIComponent(ordinary.id));
    await page.locator('#paymentDetailDrawer [data-detail-primary]').click();
    await input('workPayAccount').fill('上海凯撒演示人民币账户');
    await input('workBankFlow').fill('DEMO-SHIP-002');
    await page.locator('#paymentWorkDrawer [data-confirm-work]').click();
    check('普通付款登记实付且不增加合同预付余额',await page.evaluate(id=>{
      const row=CruiseContractPayments.rows().find(item=>item.request.id===id), prepays=CruiseContractPayments.prepays();
      return !!row.payment.paidAt&&!row.payment.prepayNo&&prepays.length===1&&prepays[0].balance===60000;
    },ordinary.id));
    await go('tour/fulfillment-cost.html?scheduleNo='+schedule+'&cruiseSource='+encodeURIComponent(key));
    const afterOrdinary=await page.evaluate(id=>{
      const tour=ProjectSettlementPage.schedules.find(item=>item.id===id);
      return ProjectSettlementPage.totals(tour);
    },schedule);
    check('普通实付3万元由本团已付承接，待付同步减少，原成本不变',afterOrdinary.paid===actual.totals.paid+30000&&afterOrdinary.pending===actual.totals.pending-30000&&afterOrdinary.cost===actual.totals.cost);
    await go('cruise/procurement-contracts.html?id='+contract+'&closeout='+encodeURIComponent(key));
    await page.getByRole('link',{name:'查看本航次付款申请',exact:true}).click();
    await page.locator('#payableCostRows tr:visible [data-open-payment-create]').first().click();
    const voyage='HC-IDEAL-20261112';
    check('航次入口显示来源，并且仍只使用合同原付款节点',await input('paymentCruiseVoyageSource').innerText().then(text=>text.includes(voyage))&&await input('paymentApplySummary').innerText().then(text=>text.includes(voyage)));
    await input('cruisePaymentCurrency').selectOption('EUR');
    await page.locator('[data-apply-amount-input]').fill('15000');
    await input('submitPaymentApply').click();
    const byVoyage=await page.evaluate(voyage=>CruiseContractPayments.rows().find(row=>row.request.cruiseVoyage===voyage&&row.request.cruiseContract)?.request,voyage);
    check('来源航次申请15,000欧元留存航次与原合同且无需团号',byVoyage?.amount===15000&&byVoyage.currency==='EUR'&&byVoyage.items[0].scheduleNo===''&&byVoyage.groupId!==request.groupId);
    await go('finance/finance-payment-apply.html?applyNo='+encodeURIComponent(byVoyage.id));
    check('原财务复核能按付款申请单查到来源航次',await page.locator('[data-cruise-contract-apply="'+byVoyage.id+'"]').innerText().then(text=>text.includes(voyage)));
    check('全链路未发生页面异常',errors.length===0);
    console.log(JSON.stringify({passed:checks.length,errors}));
  }catch(error){
    console.error({url:page.url(),errors,active:await page.locator('.modal-overlay.show,.modal-overlay.is-open').evaluateAll(nodes=>nodes.map(node=>node.id)),
      contractRows:await page.locator('[data-cruise-contract-apply],[data-contract-prepay]').evaluateAll(rows=>rows.map(row=>[row.dataset.applyNo||row.dataset.prepayNo,row.hidden,row.style.display]))});
    throw error;
  }
  finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
