// 根目录执行。文件及网页均使用独立浏览器会话。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 const p=await browser.newPage({viewport:{width:1440,height:900},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 p.setDefaultTimeout(5200);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const finance='finance/air-settlement.html?business=aircharter',id='CHJS-DEMO-1120',project='tour/air-charter-detail.html?id='+id+'&view=settle';
 const go=s=>p.goto(new URL(s,base).href),text=async s=>(await p.locator(s).first().innerText()).replace(/\s/g,'');
 const act=(a,k)=>p.locator('[data-ac="'+a+'"]'+(k?'[data-id="'+k+'"]':'')+':visible').first().click();
 const tab=k=>p.locator('.cs-tabs [data-id="'+k+'"]').click();
 const record=async()=>{await p.locator('#air-charter-app:visible').waitFor();return p.evaluate(id=>window.AirCharter.load().projects.find(x=>x.id===id),id);};
 const list='.cs-list tbody',body='#ac-body',rows=()=>p.locator(list+' tr').count();
 const save=async()=>{await act('save');if(await p.locator('#ac-error').isVisible())throw Error(await text('#ac-error'));};
 async function shot(name){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});await p.locator('#ac-toast:visible').waitFor({state:'hidden'});
  await p.waitForTimeout(350);await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 async function fit(){
  for(const width of [768,1024,1440]){
   await p.setViewportSize({width,height:900});
   const overflow=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('#air-charter-app,.cs-sheet,.cs-body,#ac-drawer.show .modal-body,.cs-submission')]
    .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className||el.tagName));
   assert.deepEqual(overflow,[],'横向溢出 '+width);
  }
 }
 async function review(decision){
  await act('review');
  if(decision==='退回'){
   await p.selectOption('#ac-body [name=decision]',decision);await p.fill('#ac-body [name=opinion]','重核附加费用');
  }
  await save();
 }
 try{
  await go('finance/air-settlement.html');
  if(!await p.evaluate(()=>window.caesarAirCharterEnabled)){
   assert.equal(await p.locator('a[href*="business=aircharter"]').count(),0);
   await go(finance+'&id='+id);await p.waitForURL('**/finance/air-settlement.html');
   assert.equal(await p.locator('#air-business-app .as-scopes').count(),1);
   await go('approval/approvals.html?business=aircharter&id='+id);
   await p.waitForURL('**/approval/approvals.html?view=todo');
   assert.equal(await p.locator('a[href*="business=aircharter"],#air-charter-app').count(),0);
   assert.deepEqual(errors,[]);
   console.log('PASS 本期包机结算暂缓，旧链接回业务结算及普通审批，未执行包机提审场景');
   return;
  }
  await p.getByText('包机结算',{exact:true}).first().click();
  assert.doesNotMatch(await text(list),/筹备中|春节加班|已覆盖|新建项目/);
  assert.match(await text(list),/129\/31.*670,000.00.*640,000.00.*30,000.00.*4.48%/);
  assert.equal(await record(),undefined);await fit();await shot('01-list');
  await act('scope','待结算');assert.equal(await rows(),1);
  const download=p.waitForEvent('download');await act('export');
  const csv=fs.readFileSync(await (await download).path(),'utf8').trim().split(/\r?\n/);
  assert.equal(csv.length,2);assert.match(csv[1],/CHJS-DEMO-1120.*129.*31.*670000.*640000.*30000/);
  await act('scope','待承运');await act('sheet','CH20261001001');
  assert.match(await text(body),/待承运.*承运未确认|待承运.*待承运确认/);
  assert.equal(await p.locator('[data-ac=settle]').count(),0);await tab('航次与损失');
  assert.doesNotMatch(await text(body),/116,000/);await p.keyboard.press('Escape');
  assert.match(await text('.cs-scopes .active'),/待承运/);assert.equal(new URL(p.url()).searchParams.get('id'),null);
  await p.fill('#ac-search input','HF-CH1120-1');await p.press('#ac-search input','Enter');
  assert.equal(await rows(),1);await act('sheet',id);
  assert.equal(await p.locator('#ac-drawer.show').count(),1);
  assert.doesNotMatch(await text(body),/承诺与分销|取消项目|新增航次|提交启动|航服结算/);
  assert.equal(await p.locator('.cs-tabs button').count(),5);
  assert.match(await text(body),/630,000.00.*40,000.00.*256,000.00.*384,000.00/);
  assert.ok(await p.locator('#ac-drawer .modal-body').evaluate(el=>el.scrollHeight<=el.clientHeight+1));
  await fit();await shot('02-overview');
  await p.fill('#ac-body [name=note]','十一月承运确认与合同核对');
  await tab('销售收入');assert.match(await text(body),/内部打包.*400,000.00.*纯票分销.*220,000.00.*余位散卖.*50,000.00/);
  await fit();await shot('03-sales');
  await tab('航次与损失');assert.match(await text(body),/未售29席.*已售未乘2席.*124,000.00/);await fit();await shot('04-loss');
  await tab('收付明细');assert.match(await text(body),/HU1120-1.*HU1120-2.*尾款.*384,000.00/);await fit();await shot('05-cash');
  await tab('采购成本');await act('cost');await p.fill('#ac-body [name=amount]','700');await p.keyboard.press('Escape');
  await p.locator('.cs-prompt [data-ac=ask-no]').click();assert.equal(await p.inputValue('#ac-body [name=amount]'),'700');
  await p.keyboard.press('Escape');await p.locator('.cs-prompt [data-ac=ask-yes]').click();
  assert.equal(await p.locator('.modal-overlay.show').count(),1);assert.match(await text('.cs-tabs [aria-pressed=true]'),/采购成本/);
  await act('cost');await p.selectOption('#ac-body [name=confirmed]','no');await save();
  assert.ok(await p.isDisabled('[data-ac=settle]'));assert.match(await text('.cs-amounts'),/确认成本待核.*毛利待核/);
  await p.locator('.cs-sheet tbody [data-ac=cost]').click();await p.selectOption('#ac-body [name=confirmed]','yes');await save();
  assert.match(await text('.cs-amounts'),/641,200.00.*28,800.00/);await fit();await shot('06-cost');
  await tab('结算总览');assert.equal(await p.inputValue('[name=note]'),'十一月承运确认与合同核对');
  await act('settle');assert.equal((await record()).settlement.state,'审核中');
  assert.equal(await p.locator('#ac-drawer [data-ac=settle]').count(),0);
  await act('withdraw');assert.equal(await p.locator('.modal-overlay.show').count(),1);await p.locator('.cs-prompt [data-ac=ask-yes]').click();assert.equal((await record()).settlement.state,'未提交');
  await p.keyboard.press('Escape');assert.equal(await p.inputValue('#ac-search input'),'HF-CH1120-1');
  console.log('列表按结算状态、搜索导出、原单反查、未飞无损失、其他费用暂缺及撤回通过');
  await go(project);assert.equal(await p.locator('.ac-tabs button').count(),4);assert.match(await text('.ac-track'),/641,200.00/);
  await shot('07-project');await act('sheet',id);await act('settle');await p.locator('#ac-footer a').click();
  await review('退回');await p.getByText('返回项目结算',{exact:true}).click();await act('sheet',id);
  assert.match(await text(body),/退回补充.*重核附加费用/);
  await go(finance+'&id='+id);assert.match(await text('#ac-footer'),/重新提交/);
  await act('settle');await p.locator('#ac-footer a').click();await review();await review();
  await p.getByText('返回包机结算',{exact:true}).click();
  const approved=await record();assert.equal(approved.settlement.versions.length,1);assert.equal(approved.settlement.versions[0].totals.cost,641200);
  assert.equal(await p.locator('#ac-drawer [data-ac=cost],#ac-drawer [data-ac=settle]').count(),0);
  await act('adjustment');await save();assert.equal((await record()).adjustments[0].state,'审批中');
  assert.match(await text('.cs-amounts'),/641,200.00/);await p.locator('#ac-footer a').click();await review();
  await p.getByText('返回包机结算',{exact:true}).click();
  assert.match(await text('.cs-amounts'),/642,000.00.*28,000.00/);await tab('收付明细');
  assert.match(await text(body),/项目付款.*386,000.00.*已审成本调整.*800.00.*航司合同未付¥384,000.00/);
  await tab('结算记录');
  assert.match(await text(body),/641,200.00.*800.00/);await fit();await shot('08-record');
  assert.deepEqual((await record()).settlement.versions,approved.settlement.versions);
  await p.reload();await act('close');await act('scope','已确认');assert.ok(await rows()>=2);
  await go(project);assert.match(await text('.ac-track'),/642,000.00/);assert.equal(await p.locator('[data-ac=finish]').count(),1);
  await go(finance+'&id=CH20270201001');assert.match(await text('#ac-page-error'),/未找到/);
  await p.getByText('返回业务结算',{exact:true}).click();assert.equal(await p.locator('#air-business-app .as-scopes').count(),1);
  assert.deepEqual(errors,[]);console.log('同项目跨入口退回重提、确认、补充调整、原审批版不变、三档宽度和普通结算返回通过');
 }catch(err){console.error(p.url(),errors);throw err;}finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
