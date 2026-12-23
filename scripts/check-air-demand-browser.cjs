// 从项目根目录运行。使用全新浏览器会话，不接入真实财务、航司和文件服务。
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { chromium } = require(process.env.CAESAR_PLAYWRIGHT_PATH || 'playwright');
const base = new URL('merchant/', process.argv[2] || pathToFileURL(process.cwd()+path.sep));
async function run(browser) {
  const p = await browser.newPage({viewport:{width:1440,height:950}, timezoneId:'Asia/Shanghai',acceptDownloads:true});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.stack));
  p.setDefaultTimeout(5000);
  const go=async f=>{await p.goto(new URL(f,base).href);await p.waitForTimeout(190);assert.deepEqual(errors,[]);};
  const click=async s=>{await p.locator(s).first().click();await p.waitForTimeout(70);};
  const button=k=>(name,id)=>click('[data-'+k+'="'+name+'"]'+(id?'[data-id="'+id+'"]':'')+':visible');
  const ao=button('ao'),ad=button('ad'),af=button('af'),az=button('az'),mi=button('action');
  const read=(s='body')=>p.locator(s).first().innerText();
  const order=()=>p.evaluate(()=>AirDemand.orders()[0]);
  const detail='tour/air-order-detail.html?id=HF-D1222';
  const list='tour/air-orders.html?role=sales';
  const report=(file,kind)=>go('data/'+file+'.html?business=air&report='+kind);
  const start=async kind=>{await go(list);await click('.ao-new-menu [data-row-more]');await ao('quick-new',kind);};
  const fit=async()=>{
    for(const width of [1024,768,1440]){
      await p.setViewportSize({width,height:950});
      await p.waitForTimeout(130);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'页面溢出 '+width+' '+p.url());
    }
  };
  const approve=async()=>{
    await go('approval/approvals.html?business=air');
    await click('[data-ab=review][data-id^="settlement|"]');
    await click('[data-ab=decision].btn-primary');
    return p.evaluate(()=>AirBusiness.load().settlements[0]);
  };
  await go(list);
  assert.doesNotMatch(await read(),/团队供票\n机位管理|出票核对\n退改处理/);
  assert.equal(await p.locator('#ao-supplier,#ao-carrier,#ao-customer').count(),3);
  await fit();
  await ao('daily');
  await p.fill('[name=r0c3]','原批次客户');
  await ad('save');await ad('back');
  assert.equal(await p.inputValue('[name=r0c3]'),'原批次客户');
  const csv='订单号,内部团号,应收金额,客户,票号,出票日期,航空公司,国内/国际,姓名,航班号\nHF-D1222,,4500,华远科技有限公司,9991222999999,2026-12-21,中国国际航空,国内,李梅,CA1501';
  await p.setInputFiles('.ad-form [type=file]',{name:'daily.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  await p.waitForFunction(()=>document.querySelector('.ad-filename')?.textContent.includes('daily.csv'));
  assert.equal(await p.inputValue('[name=r0c4]'),'9991222999999');
  await go(list);
  await ao('detail','HF-D1222');
  await ao('collect-order');
  assert.doesNotMatch(await read('#af-drawer'),/二维码/);
  await p.check('[data-request-selected="HF20261017002"]');
  await p.fill('[data-request-order="HF-D1222"]','500');
  await p.fill('[data-request-order="HF20261017002"]','300');
  await af('collection-submit');
  assert.equal(await p.evaluate(()=>AirFunds.load().links.some(l=>l.method==='公账转账'&&l.lines.length===2&&l.lines.reduce((n,r)=>n+r.amount,0)===800)),true);
  await go(detail);
  await ao('settle');await ad('submit');
  const first=await approve();
  assert.equal(first.state,'已结算');
  assert.equal(first.lines[0].ticketRows.length,2);
  assert.equal(first.lines[0].paid,first.lines[0].cost);
  await go(detail);await ao('issue');await fit();
  await p.fill('#ais-daily','9991222');await click('[data-ais=pick]');await click('[data-ais=save]');
  assert.equal((await order()).state,'已出票');
  assert.deepEqual(await p.evaluate(()=>AirDemand.pending(AirDemand.orders()[0]).map(t=>t.ticket)),['9991222000003']);
  await click('#ao-layer [data-ao=close]');await ao('settle');await ad('submit');
  await ao('invoice');await ad('submit');
  const applications=await p.evaluate(()=>AirClose.load().invoices.filter(i=>i.order==='HF-D1222'));
  assert.deepEqual(applications.map(i=>i.item).sort(),['国内机票','国际机票','服务费'].sort());
  assert.equal(applications.reduce((a,i)=>a+i.amount,0),4500);
  assert.ok(applications.every(i=>i.borrow));
  console.log('通过　合并汇款、部分收款申请、日报带票、首批财审、补出另提与三项借开');
  // 第二批仍在审核，按原票独立退票。只提交两个来源批次中对应单票的差额。
  const refund=await p.evaluate(()=>{
    const B=AirBusiness,db=B.load(),s=db.settlements[0],o=db.orders.find(x=>x.id==='HF-D1222');
    const t=o.tickets.find(t=>t.ticket==='9991222000003'),c=B.createChange(db,o,'superadmin');
    Object.assign(c,{scope:[B.pair(t)],type:'退票',financeOnly:true,reason:'退票',rule:'航司确认',evidence:'TX',saleDelta:-100,costDelta:-90});
    B.saveChange(db,c,'superadmin',true);
    const steps=c.review.nodes.slice();
    B.review(db,'change',c.id,'通过','同意','superadmin');
    B.recordBusiness(db,c,[{key:B.pair(t),state:'成功',ref:'T-1',date:AirDemand.day()}],'superadmin');
    B.save(db);
    return [s.state,steps,!!c.refundDate,c.effective];
  });
  assert.deepEqual(refund,['审核中',['finance'],true,true]);
  const second=await approve();
  assert.equal(second.state,'已结算');
  assert.equal(first.lines[0].cost+second.lines[0].cost,4000);
  assert.notEqual(first.voucherRef,second.voucherRef);
  await go(detail);await ao('settle');await ad('adjust');
  assert.deepEqual(await p.evaluate(()=>AirBusiness.load().settlements[0].review.nodes),['supervisor','finance']);
  assert.equal((await approve()).state,'审核中');
  assert.equal((await approve()).state,'已结算');
  assert.deepEqual(await p.evaluate(()=>AirDemand.ledger().filter(t=>t.ticket==='9991222000003').map(t=>t.kind).sort()),['出票','退票'].sort());
  await go('finance/finance-nc.html?business=airclose');
  const vouchers=await p.evaluate(()=>{
    const M=AirAccounting,d=M.load(),x=AirClose.load(),s=M.sources(AirBusiness.load(),AirCharter.load()).filter(t=>t.orderIds?.includes('HF-D1222'));
    const period=x.periods.find(p=>p.state==='开放').period;
    return s.map(t=>{
      const r=M.confirm(d,t,{sale:true,cost:true,basis:'本次结算',period},x.periods,'superadmin');
      M.generate(d,r.id,t,x.periods,'superadmin');
      const v=M.createVoucher(d,x,r.id,t,M.ruleFor(t),'superadmin');
      let blocked=false;
      try{M.createVoucher(d,x,r.id,t,M.ruleFor(t),'superadmin');}catch{blocked=true;}
      return [v.sourceKey,blocked];
    });
  });
  assert.equal(new Set(vouchers.map(v=>v[0])).size,3);assert.ok(vouchers.every(v=>v[1]));
  console.log('通过　在审独立退票、按票差额、项目与财务审批、三批凭证防重');
  await go('finance/air-reconciliation.html');
  const before=await p.evaluate(()=>JSON.stringify(AirBusiness.load().settlements));
  await ad('import');await ad('save');await ad('close');
  assert.match(await read('.ad-panel'),/采购成本/);
  await ad('0');await ad('save');
  assert.equal(await p.evaluate(()=>JSON.stringify(AirBusiness.load().settlements)),before);
  await ad('import');await ad('save');
  assert.ok(await p.evaluate(()=>AirDemand.docs().bills[0].diffs.some(d=>d.reason==='跨批次重复')));
  await go('finance/air-reconciliation.html');await ad('import');
  const sample=await browser.newPage();
  await sample.setContent('<pre>9991222000001 TICKET 2026-12-21 1333.33 - CA</pre>');
  const buffer=await sample.pdf();await sample.close();
  await p.setInputFiles('#ad-modal [name=pdf]',{name:'BSP-test.pdf',mimeType:'application/pdf',buffer});
  await p.waitForFunction(()=>document.querySelector('[data-file]')?.textContent.includes('已识别 1 行'));
  assert.equal(await p.inputValue('#ad-modal [name=cost0]'),'1333.33');
  await go('finance/finance-invoice.html?business=airclose');
  await az('tab','进项');await az('order-receive');await p.fill('#ad-modal [name=amt0]','1200');await ad('save');
  await az('invoice');await ad('approve');
  assert.match(await read('tbody:visible'),/部分交/);
  await az('order-receive');assert.equal(Number(await p.inputValue('#ad-modal [name=amt0]')),2800);
  await ad('save');await az('invoice');await ad('approve');
  assert.match(await read('tbody:visible'),/全部已交/);
  console.log('通过　BSP 分批查重、处理差异不反改、部分交票和补齐审核');
  for(const source of ['按销售订单','外部委托']){
    await start('team');await ao('team-mode',source);
    if(await p.locator('#ao-confirm.show').count())await ao('confirm-ok');
    if(source==='按销售订单')await p.selectOption('[data-field=copyOrder]','HF-D1222');
    await ao('work-save');
    const draft=await order();
    assert.equal(draft.state,'草稿');assert.ok(!draft.purchase&&!draft.paid&&!draft.tickets.some(t=>t.ticket));
    if(source==='按销售订单')assert.equal(draft.copyFrom,'HF-D1222');
  }
  for(const kind of ['team','bsp']){
    await start(kind);
    for(const a of ['work-save','work-flight','work-save',...(kind==='bsp'?['work-roster','work-save']:[]),'work-price','confirm-order'])await ao(a);
    const o=await order();
    assert.equal(o.state,'待出票');assert.ok(!o.seat);
    assert.ok(await p.evaluate(()=>AirOrders.blockers(AirDemand.orders()[0]).some(t=>t.includes('尚未登记采购'))));
    await ao('purchase');
    if(kind==='bsp'){
      await p.fill('.ad-form [name=amount0]','380');await p.fill('.ad-form [name=amount3]','1000');
    }
    await ad('save');
    assert.ok(await p.evaluate(()=>AirOrders.blockers(AirDemand.orders()[0]).some(t=>t.includes('出票前应付'))));
    if(kind==='team'){
      await go('tour/air-order-detail.html?id='+o.id);await ao('settle');await ad('submit');
      const approved=await approve();
      assert.equal(approved.delivery.state,'已送达');assert.equal(approved.receiver,o.customer);
      await go('finance/air-reconciliation.html?kind=内部供票');
      const row=p.locator('.ad-panel tbody tr').filter({hasText:o.id});
      await row.locator('button').click();await ad('accept');
      assert.match(await row.innerText(),/已接收/);
    }else{
      await ao('purchase');await click('.modal-footer a[href*="payOrder"]');
      await p.fill('#ad-modal [name=pay3]','0');await ad('save');
      assert.equal((await order()).paid,380);
      assert.ok(await p.evaluate(()=>AirOrders.blockers(AirDemand.orders()[0]).some(t=>t.includes('出票前应付'))));
      await go('finance/air-funds.html?tab=付款办理');await af('order-pay');await ad('0');await ad('save');
      assert.equal((await order()).paid,Number(o.cost));
      await go('tour/air-order-detail.html?id='+o.id);await ao('purchase');
      await p.fill('.ad-form [name=cost]','1');await ad('save');
      assert.match(await read('.ad-alert'),/不能低于已付/);
      await go('tour/air-order-detail.html?id='+o.id);await ao('issue');
      await click('[data-ais=manual]');
      const field=k=>p.locator('[data-issue-field="'+k+'"]:visible').first();
      await field('method').selectOption('航司平台');
      await field('airlineNo').fill('');
      await field('ticket').fill('9991222999888');
      await field('state').selectOption('已出票');
      await p.locator('[data-issue-select]:visible').first().check();
      await click('[data-ais=save]');
      assert.match(await read('#ao-layer'),/航司平台出票须填航空公司订单号/);
      await field('airlineNo').fill('CA-1221');await click('[data-ais=save]');
      assert.equal((await order()).tickets[0].airlineNo,'CA-1221');
      await report('accounting-reports','paidPending');assert.ok((await read('#air-reports-app')).includes(o.id));
    }
  }
  console.log('通过　历史复制、同行委托、内部团期、散客、供应商付款、已付未提、内部成本确认');
  for(const [file,kind,title] of [
    ['cashflow-reports','receipts','收款报表'],['cashflow-reports','payments','付款报表'],
    ['settlement-reports','ticketSettlement','结算报表'],['invoice-reports','billSummary','发票报表'],
    ['order-report-details','bspDiff','BSP 对账差异']
  ]){
    await report(file,kind);assert.ok((await read('#air-reports-app')).includes(title));
  }
  await go('mice/tours.html');
  for(let i=0;i<2;i++)await p.locator('input[name=selected]').nth(i).check();
  await mi('confirmation');
  assert.match(await read('[data-mice-layer]'),/51,800/);
  const download=p.waitForEvent('download');await click('[data-mice-layer] [type=submit]');
  assert.match((await download).suggestedFilename(),/会奖客户确认单.*pdf/);
  await mi('tour-draft');await p.fill('[name=guestList]','李梅\n张三');await p.selectOption('[name=travelType]',{label:'入境游'});
  await click('[data-mice-layer] [type=submit]');assert.match(await read('tbody tr'),/入境游/);
  await go('mice/project.html?id=HJ2026001');assert.ok(await p.locator('[data-action=cancel-tour]').count());
  await go('mice/tour.html?id=HT2026001');assert.match(await read(),/团期结算/);
  await mi('recognize');await click('[data-mice-layer] [type=submit]');
  assert.deepEqual(await p.evaluate(()=>{const d=MiceModel.load();return [d.receipts.length,d.allocations[0].amount,MiceModel.poolBalance(d,'p:HJ2026001')];}),[1,3180000,4820000]);
  await go('mice/tours.html');await mi('tour-draft');
  for(const [field,value] of [['affiliation','project'],['project','HJ2026001'],['sub','ZX2026001']])await p.selectOption('[data-mice-layer] [name='+field+']',value);
  await click('[data-mice-layer] [type=submit]');
  const id=await p.evaluate(()=>MiceModel.load().tours[0].id);
  await go('mice/tour.html?id='+id);await mi('tour-contract');
  await p.selectOption('[name=contractAccess]',{label:'项目负责人、财务'});
  await p.setInputFiles('[name=contractFile]',{name:'单团合同.txt',mimeType:'text/plain',buffer:Buffer.from('演示合同')});
  await click('[data-mice-layer] [type=submit]');
  assert.match(await read(),/单团合同.txt\s*附件可见 · 项目负责人、财务/);
  await go('mice/project.html?id=HJ2026001');await mi('cancel-tour',id);await click('[data-mice-layer] [type=submit]');
  assert.equal(await p.evaluate(()=>MiceModel.load().tours[0].state),'已取消');
  for(const url of ['tour/schedule-orders.html','cruise/inventory.html']){
    await go(url);assert.ok((await read()).length>180);
  }
  assert.deepEqual(errors,[]);
  console.log('通过　六项查询、会奖建团与合并确认单、跟团订单和邮轮库存入口');
}
(async()=>{
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
  try{await run(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
