// 在项目根目录运行。使用独立会话，支持文件和 HTTP 预览。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai'});
  p.setDefaultTimeout(4500);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const original='HFJS20261017010';
  const go=file=>p.goto(new URL(file,base).href);
  const open=id=>go('finance/air-settlement.html?id='+encodeURIComponent(id));
  const read=async sel=>(await p.innerText(sel)).replace(/\s/g,'');
  const act=(name,id)=>p.locator('[data-ab="'+name+'"]'+(id?'[data-id="'+id+'"]':'')+':visible').first().click();
  const buttons=()=>p.locator('#ab-drawer-footer button:visible').allTextContents();
  const data=()=>p.evaluate(()=>AirBusiness.load().settlements);
  const inspect=async()=>{
   const rows=await data();
   return {source:rows.find(s=>s.id===original),children:rows.filter(s=>s.parent===original)};
  };
  for(const id of ['HFJS20261017002','HFJS20261017003']){
   await open(id);
   assert.deepEqual(await buttons(),['关闭','二次结算']);
   const count=(await data()).length;
   await act('second-settlement');
   assert.match(await read('#ab-toast'),/暂无新增应收或应付/);
   assert.equal((await data()).length,count);
   await act('tab','结算记录');
   assert.doesNotMatch(await read('#ab-drawer'),/解锁|授权修订|补充调整/);
  }
  await open(original);
  assert.deepEqual(await buttons(),['关闭','二次结算']);
  await act('second-settlement');
  const {source,children}=await inspect();
  assert.equal(children.length,1);
  const draft=children[0],id=draft.id;
  assert.equal(draft.state,'草稿');assert.equal(source.state,'已结算');
  assert.equal(new URL(p.url()).pathname,new URL('finance/air-settlement.html',base).pathname);
  assert.equal(new URL(p.url()).searchParams.get('id'),id);
  assert.equal(await read('#ab-drawer-title'),'二次结算');
  assert.match(await read('.as-second-amounts'),/上次已结本次增减结算后累计.*3,000.00.*-100.00.*2,900.00.*2,800.00.*-80.00.*2,720.00.*200.00.*-20.00.*180.00/);
  for(const width of [768,1024,1440]){
   await p.setViewportSize({width,height:900});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.ok(await p.locator('#ab-drawer-body').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  }
  await act('edit-settlement');
  for(const name of ['sale','cost'])assert.equal(await p.locator('#ab-settlement-form [name='+name+']').isEditable(),false);
  await p.fill('#ab-settlement-form [name=basis]','航司减免回函 1219');await act('save-settlement');
  await open(original);
  assert.deepEqual(await buttons(),['关闭','继续二次结算']);
  await act('second-settlement');
  assert.equal(new URL(p.url()).searchParams.get('id'),id);
  assert.equal((await inspect()).children.length,1);
  await act('submit-settlement');await open(original);
  assert.deepEqual(await buttons(),['关闭']);
  assert.match(await read('#ab-drawer-body'),/二次结算进度.*审核中/);
  const review=()=>go('approval/approvals.html?business=air&kind=settlement&id='+id);
  await review();
  assert.match(await read('#ab-drawer-body'),/二次结算金额.*结算后累计.*航司减免回函1219/);
  await p.fill('#ab-opinion','请复核减免回函');await act('decision','settlement|'+id+'|退回');
  await open(original);await act('second-settlement');
  assert.match(await read('#ab-drawer'),/请复核减免回函/);
  await act('submit-settlement');await review();
  await act('decision','settlement|'+id+'|通过');await act('review','settlement|'+id);
  await act('decision','settlement|'+id+'|通过');
  await open(original);await act('tab','结算记录');
  assert.match(await read('#ab-drawer-body'),/原结算与二次结算.*2,900.00.*2,720.00.*180.00/);
  await act('second-settlement');
  const result=await inspect();
  assert.deepEqual(result.source.versions,source.versions);
  assert.equal(result.children.length,1);assert.equal(result.children[0].state,'已结算');
  assert.equal(result.children[0].versions[0].totals.sale,-100);
  assert.deepEqual(errors,[]);
  console.log('PASS 无差额不建单、直接建草稿、续办、退回重提、两级审批、差额只计一次、保留原版、三档宽度');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
