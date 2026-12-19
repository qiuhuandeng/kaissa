// 业务范围、结算与收付核对。可传本地网页地址，用 AIR_EVIDENCE 指定截图目录。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/finance/air-settlement.html',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
(async()=>{
 const b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai'});
 p.setDefaultTimeout(5000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const go=(params='')=>p.goto(base.href+params);
 const act=(a,k)=>p.locator('[data-ab="'+a+'"]'+(k?'[data-id="'+k+'"]':'')+':visible').first().click();
 const text=async s=>(await p.locator(s).innerText()).replace(/\s/g,'');
 const rows='.as-due tbody tr',tabs='.as-scopes',balance='#ab-drawer .as-balance';
 const count=()=>p.locator(rows).count();
 const lookup=async word=>{await p.fill('#ab-keyword',word);await act('ledger-search');};
 const size=()=>p.evaluate(()=>AirBusiness.load().settlements.filter(s=>s.state==='草稿').length);
 async function shot(name){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  await p.waitForTimeout(390);
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 async function fit(){
  for(const width of [768,1024,1440]){
   await p.setViewportSize({width,height:960});
   const overflow=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('#ab-drawer.show .modal-body,.as-settlement,.as-check-note,.as-find,.as-scopes')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className));
   assert.deepEqual(overflow,[],'横向溢出 '+width);
  }
 }
 try{
  await go();const before=await size();
  assert.equal(await p.locator('[data-ab=new-settlement]').count(),0);
  assert.equal(await text(tabs+' .active'),'内部供票1');assert.equal(await count(),1);
  assert.match(await text('.as-due'),/EU20261014001.*2笔订单/);await fit();await shot('01-internal');
  await p.check('#as-check-all');await act('ledger-unit','外部委托团');
  assert.equal(await p.locator('[data-as-check]:checked').count(),0);
  assert.equal(await count(),2);assert.equal(await p.locator(rows).filter({hasText:'委托-1216'}).count(),2);
  await shot('02-external');
  const download=p.waitForEvent('download');await act('export');
  const exported=fs.readFileSync(await (await download).path(),'utf8').split('\r\n');
  assert.equal(exported.length,3);assert.ok(exported.slice(1).every(x=>x.includes('委托-1216')));
  await act('ledger-unit','订单');assert.equal(await count(),17);await shot('03-single');
  await lookup('华远科技有限公司');assert.ok(await count()>1);
  await act('ledger-reset');await act('ledger-view','due');assert.equal(await count(),20);
  assert.equal(await size(),before);await lookup('HFS08-WT02');
  assert.equal(await count(),1);assert.match(await text(tabs+' .active'),/外部团队/);
  await act('ledger-start');assert.equal(await size(),before+1);
  await act('tab','业务明细');assert.equal(await p.locator('.as-orders tbody tr').count(),2);await act('back');
  await act('settlement');assert.equal(await size(),before+1);
  console.log('范围 1、2、17 合计 20，查单和导出不建稿，跨范围重新选择，整团续办不重复');
  await go('?id=HFJS20261017001');
  assert.equal(await text('.as-tabs'),'结算总览业务明细客票明细收付明细');
  assert.match(await text(balance),/一致实收¥50,000.00未收¥31,000.00/);
  assert.match(await text(balance),/一致实付¥40,000.00未付¥40,000.00/);
  await fit();await shot('04-overview');await act('tab','收付明细');
  assert.equal(await p.locator('.as-cash tbody tr').count(),2);await fit();await shot('05-cash');
  await act('edit-settlement');
  for(const [i,v] of [[0,40200],[1,39800]]){
   await p.locator('[data-line="'+i+'"] summary').click();await p.fill('[data-line="'+i+'"] [name=cost]',String(v));
  }
  await act('save-settlement');await act('tab','结算总览');assert.match(await text(balance),/2笔差额相抵/);
  await p.locator('[data-as-view=业务明细][data-filter=diff]').click();
  assert.equal(await p.locator('.as-orders .as-gap').count(),2);

  await p.locator('#ab-toast').waitFor({state:'hidden'});await shot('06-offset');
  await act('back');assert.match(await text('.as-due'),/原单差额2笔/);
  await p.check('#as-check-all');await act('batch-preview');assert.match(await text('.as-batch'),/原单差额2笔.*原成本¥40,000.00/);
  await act('close');await act('settlement');await act('submit-settlement');
  assert.equal(await text('.as-tabs'),'结算总览业务明细客票明细收付明细结算记录');
  await act('tab','结算记录');assert.match(await text('#ab-drawer-body'),/审批及办理记录.*提交/);
  assert.equal(await p.locator('#ab-drawer-footer a[href*="approvals.html"]').count(),0);
  const approvalId=new URL(p.url()).searchParams.get('id');assert.ok(approvalId);
  await p.goto(new URL('../approval/approvals.html?business=air&kind=settlement&id='+encodeURIComponent(approvalId),p.url()).href);
  assert.match(await text('#ab-drawer-body'),/与原单存在差额原成本¥40,000.00/);
  console.log('首屏区分原单差额和现金余款，逐单相抵不被掩盖，送审后才显示结算记录');
  await go('?id=HFJS20261017010');
  assert.match(await text(balance),/¥2,900.00¥3,000.00¥-100.00一致实收¥2,900.00未收¥0.00/);
  assert.match(await text(balance),/¥2,720.00¥2,800.00¥-80.00一致实付¥2,720.00未付¥0.00/);
  assert.match(await text('.as-check-note'),/结算后毛利¥180.00/);
  await fit();await shot('07-adjustment');await act('tab','结算记录');assert.match(await text('#ab-drawer-body'),/3,000.00/);
  assert.deepEqual(errors,[]);console.log('已生效的退费不产生虚假欠款，保留原审批版本');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
