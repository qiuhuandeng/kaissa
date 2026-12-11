const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');

const evidence=process.env.CRUISE_PURCHASE_EVIDENCE||fs.mkdtempSync(path.join(os.tmpdir(),'caissa-cruise-purchase-'));
fs.mkdirSync(evidence,{recursive:true});

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
  page.setDefaultTimeout(7000);
  const errors=[],checks=[];
  page.on('pageerror',e=>errors.push(e.message));
  const base=process.env.CRUISE_PURCHASE_URL||pathToFileURL(path.resolve('merchant')+'/').href;
  const contractPage='cruise/procurement-contracts.html';
  const voyagePage='cruise/procurement-orders.html';
  const go=url=>page.goto(base+url);
  const click=action=>page.locator('[data-cp="'+action+'"]:visible').last().click();
  const field=name=>page.locator('[data-field="'+name+'"]:visible');
  const state=()=>page.evaluate(()=>CaesarCruisePurchase.read());
  const record=async id=>(await state()).contracts.find(c=>c.id===id);
  const rowAction=(id,action)=>page.locator('[data-row="'+id+'"] [data-cp="'+action+'"]').click();
  const check=(name,ok)=>{assert.ok(ok,name);checks.push(name);console.log('✓ '+name);};
  const shot=name=>page.screenshot({path:path.join(evidence,name+'.png'),animations:'disabled'});
  const info=()=>page.locator('.crp-body').innerText();
  async function approve(no,{decision='通过',attachment,owner}={}){
    await go('approval/approvals.html?view=todo&approvalNo='+no);
    await page.locator('#approvalSubmitBtn').waitFor({state:'visible'});
    if(attachment){
      const file=page.locator('a[download="'+attachment+'"]');
      await file.waitFor({state:'visible'});
      const downloading=page.waitForEvent('download');
      await file.click();
      const result=await downloading;
      const savedSize=fs.statSync(await result.path()).size;
      check('审批抽屉可下载'+attachment,result.suggestedFilename()===attachment&&savedSize>1250000);
    }
    if(owner)check('审批单只设业务负责人',await page.locator('#approvalDetailContent').innerText().then(t=>t.includes(owner)&&!t.includes('法务')&&!t.includes('财务复核')));
    if(decision!=='通过')await page.locator('input[name=approvalDecision][value="'+decision+'"]').check();
    await page.locator('#approvalOpinion').fill('已核对采购约定和附件');
    await page.locator('#approvalSubmitBtn').click();
  }
  async function upload(name){
    await page.locator('[data-upload]').setInputFiles({name,mimeType:'application/pdf',buffer:Buffer.concat([Buffer.from('%PDF-1.4\n邮轮采购合同核对'),Buffer.alloc(1250000,32)])});
    await page.getByText(name,{exact:true}).waitFor();
  }

  try{
    await go('dashboard.html');
    await page.locator('.nav-primary-item').filter({hasText:'邮轮'}).click();
    await page.locator('.nav-secondary-panel a').filter({hasText:'采购合同'}).click();
    await page.waitForURL('**/'+contractPage);
    check('工作台经真实邮轮菜单进入采购合同',await page.locator('#cruisePurchasePage').isVisible());
    check('采购合同位于邮轮一级菜单',await page.evaluate(()=>{
      const items=[...document.querySelectorAll('.nav-primary-item')];
      const cruise=items.findIndex(n=>n.textContent.includes('邮轮'));
      return cruise>=0&&items[cruise+1]?.textContent.includes('航服');
    }));
    check('采购合同列表保留原采购示例',(await page.locator('[data-row]').count())===5);
    await page.locator('[data-filter=company]').selectOption('地中海邮轮');
    await click('search');
    check('列表船公司筛选可用',await page.locator('[data-row]').count()>0);
    await click('reset');
    await page.locator('[data-tab="草稿"]').click();
    check('原状态Tab可筛选',(await page.locator('[data-row]').count())===1);
    await click('reset');
    const download=page.waitForEvent('download');
    await click('export');
    check('合同列表可导出',(await download).suggestedFilename()==='采购合同.csv');
    await click('create');
    check('合同抽屉保留三个步骤',(await page.locator('[data-step]').count())===3);
    check('采购类型仅包船和切舱',await field('type').locator('option').allTextContents().then(t=>t.join('/')==='包船/切舱'));
    check('合同采购信息无币种',await field('currency').count()===0&&!(await info()).includes('币种'));
    await field('title').fill('浏览器验收采购合同');
    await field('signingCompany').selectOption('福建凯撒');
    await field('scope').selectOption({label:'多航次打包'});
    const count=await page.locator('[data-field^="voyages."][data-field$=".date"]:visible').count();
    await click('add-voyage');
    check('打包合同可手动增加航次',await page.locator('[data-field^="voyages."][data-field$=".date"]:visible').count()===count+1);
    await field('scope').selectOption({label:'整季整年框架'});
    check('框架合同维护协议起止日期',await field('start').isVisible()&&await field('end').isVisible()&&await field('voyages.0.date').count()===0);
    await field('scope').selectOption({label:'单航次'});
    await field('voyages.0.date').fill('2027-01-14');
    await field('voyages.0.back').fill('2027-01-21');
    await click('next');
    check('切舱默认舱型明细',await field('costMode').inputValue()==='detail');
    await field('lines.0.basis').selectOption('按人');
    await field('lines.0.people').fill('30');
    await field('lines.0.price').fill('3000');
    await field('lines.0.tax').fill('');
    await field('lines.0.fuel').fill('');
    await field('lines.0.note').fill('小费由船方后收');
    await field('reminderDays').fill('5');
    await click('add-reminder');
    await field('reminderRecipients.0').fill('李敏');
    await click('add-reminder');
    await field('reminderRecipients.1').fill('王莉');
    await field('roster').fill('2027-01-03');
    await field('upgrade').fill('船方书面确认升仓后补差。');
    await click('next');
    await field('approver').fill('刘芳');
    await upload('采购合同附件.pdf');
    await page.locator('.crp-review>summary').click();
    check('提交预览含按人计价和船方退改条款',(await info()).includes('90,000.00')&&(await info()).includes('小费由船方后收')&&(await info()).includes('船方'));
    await shot('contract-review');
    await click('submit');
    let s=await state(),c=s.contracts.find(c=>c.title==='浏览器验收采购合同');
    check('合同提交待审批且未产生库存',c?.status==='待审批'&&!s.receipts.some(r=>r.sourceId===c.id));
    check('合同保存主体、创建人、额外提醒接收人和船方截止日',c.signingCompany==='福建凯撒'&&c.creator==='张三'&&c.reminderRecipients.join('/')==='李敏/王莉'&&c.roster==='2027-01-03');
    const originalApproval=c.approvalNo;
    await approve(c.approvalNo,{attachment:'采购合同附件.pdf',owner:'刘芳'});
    c=await record(c.id);
    check('业务负责人一次审批后待签订',c.status==='待签订');
    await go(contractPage);
    await rowAction(c.id,'sign');
    await click('confirm-sign');
    s=await state();
    let receipt=s.receipts.find(r=>r.sourceId===c.id);
    check('签订生成相应航次舱位确认',receipt?.status==='待入库'&&receipt.voyage.date==='2027-01-14');
    await rowAction(c.id,'edit');
    await field('title').fill('浏览器验收补充协议');
    await page.locator('[data-step="2"]').click();
    await upload('补充协议附件.pdf');
    await click('submit');
    c=await record(c.id);
    check('已签合同重新送审期间原约仍生效',c.status==='待审批'&&c.effective.title==='浏览器验收采购合同'&&c.effective.status==='已签订');
    await approve(c.approvalNo,{attachment:'补充协议附件.pdf'});
    c=await record(c.id);
    check('补充协议批准后保留原签订编号并生效',c.status==='已签订'&&c.title==='浏览器验收补充协议'&&Boolean(c.signedRef));
    check('纯条款变更未重复生成舱位',((await state()).receipts.filter(r=>r.sourceId===c.id).map(r=>r.id)).join()===receipt.id);
    check('原审批仍能核对原附件',await page.evaluate(no=>CaesarCruisePurchase.approvalHtml({no}).includes('采购合同附件.pdf'),originalApproval));

    await go(voyagePage+'?receipt='+receipt.id);
    await click('receive');
    await field('lines.0.receivedCode').selectOption('OV');
    await click('submit-receipt');
    s=await state();
    check('船方回执舱型不符保留异常且不增加库存',s.receipts.find(r=>r.id===receipt.id).status==='异常待处理'&&s.pools.length===0);
    await field('lines.0.receivedCode').selectOption('BA');
    await field('lines.0.received').fill('12');
    await field('resolution').selectOption('船方分批交付，余量继续待入库');
    await click('submit-receipt');
    receipt=(await state()).receipts.find(r=>r.id===receipt.id);
    check('分批接收可提交审核',receipt.status==='待审核');
    await approve(receipt.approvalNo);
    s=await state();
    check('已入库12间属于福建凯撒，余3间待确认',s.pools.some(p=>p.quantity===12&&p.signingCompany==='福建凯撒')&&s.receipts.some(r=>r.sourceId===c.id&&r.status==='待入库'&&r.lines[0].quantity===3));
    await go(voyagePage+'?receipt='+receipt.id);
    await page.getByRole('link',{name:'查看航次库存',exact:true}).click();
    check('原舱位确认可反查航次库存',page.url().includes('cruise/inventory.html'));

    await go(contractPage+'?create=1');
    await field('type').selectOption('包船');
    await click('next');
    check('采购类型切换不会改变独立成本维护方式',await field('costMode').inputValue()==='detail');
    await field('costMode').selectOption('package');
    await field('totalCabins').fill('20');
    await field('ticketTotal').fill('250000');
    await field('costNote').fill('押金从尾款中冲抵');
    check('整船总价维护无舱型成本列',await field('lines.0.price').count()===0&&(await info()).includes('250,000.00'));
    await shot('package-cost');
    await click('next');
    await click('submit');
    let packageContract=(await state()).contracts.find(x=>x.type==='包船'&&x.status==='待审批');
    await approve(packageContract.approvalNo);
    await go(contractPage);
    await rowAction(packageContract.id,'sign');
    await click('confirm-sign');
    packageContract=await record(packageContract.id);
    await go(voyagePage+'?create=1&contractId='+packageContract.id);
    check('总价合同从原航次办理真实舱型和间数',await field('lines.0.code').isVisible()&&await field('lines.0.quantity').isVisible()&&await field('lines.0.price').count()===0);
    await field('lines.0.quantity').fill('12');
    await click('submit');
    check('总价合同用现有采购审批继续',((await state()).orders.find(o=>o.contractId===packageContract.id))?.status==='待审批');

    for(const width of [1440,1024]){
      await page.setViewportSize({width,height:1000});
      await go(contractPage+'?create=1');
      await click('next');
      check(width+' 宽度下合同列表无横向溢出',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      check(width+' 宽度下合同表格控件不超出单元格',await page.locator('.crp-layer .crp-table input,.crp-layer .crp-table select').evaluateAll(nodes=>nodes.every(n=>{
        const box=n.getBoundingClientRect(),cell=n.closest('td').getBoundingClientRect();
        return box.left>=cell.left&&box.right<=cell.right;
      })));
      await shot('contract-'+width);
    }
    await go('tour/resource-procurement-inventory.html?kind=cruise');
    await page.locator('#openCreateContract').click();
    await page.locator('#cpDrawerTitle:visible').waitFor();
    check('旧采购入口仍到现有邮轮抽屉',page.url().includes(contractPage));
    await go('tour/resource-procurement-inventory.html?kind=train');
    await page.waitForURL('**/tour/schedules.html?type=train');
    check('专列旧链接仍承接当前团期管理',(await page.locator('body').innerText()).includes('专列'));
    await go('tour/resource-procurement-inventory.html?kind=air');
    check('航服原机位管理可访问',(await page.locator('body').innerText()).includes('机位管理'));
    check('浏览器脚本异常为零',errors.length===0);
    fs.writeFileSync(path.join(evidence,'verification.json'),JSON.stringify({checks,errors,passed:checks.length},null,2));
  }catch(error){
    await shot('failure').catch(()=>{});
    fs.writeFileSync(path.join(evidence,'failure.json'),JSON.stringify({checks,errors,error:error.stack},null,2));
    console.error(error);
    process.exitCode=1;
  }finally{
    console.log('Evidence:',evidence);
    await browser.close();
  }
})();
