// 右侧结算抽屉。30 人资料只写入本次浏览器的隔离会话。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/finance/air-settlement.html',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
(async()=>{
 const b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:1440,height:900},timezoneId:'Asia/Shanghai'});
 p.setDefaultTimeout(4500);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const go=params=>p.goto(base.href+params);
 const act=(a,k)=>p.locator('[data-ab="'+a+'"]'+(k?'[data-id="'+k+'"]':'')+':visible').first().click();
 const tab=name=>act('tab',name),read=async sel=>(await p.locator(sel).innerText()).replace(/\s/g,'');
 const number=sel=>p.locator(sel+' tbody tr').count();
 const search=q=>p.fill('.as-find input',q),select=q=>p.selectOption('.as-find select',q);
 async function shot(name){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});await p.waitForTimeout(350);
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 async function fit(){
  for(const width of [768,1024,1440]){
   await p.setViewportSize({width,height:900});
   assert.deepEqual(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('#ab-drawer.show .modal-body,.as-settlement,.as-results,.as-find,.as-cash-totals')]
    .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)),[],'横向溢出 '+width);
   assert.equal(await p.locator('.modal-overlay.show').count(),1);
  }
 }
 try{
  await go('?id=HFJS20261017001');
  await p.evaluate(()=>{
   const B=AirBusiness,d=B.load(),s=d.settlements.find(x=>x.id==='HFJS20261017001');
   s.lines.forEach((l,j)=>{
    const o=B.order(d,l.orderId),person=o.people[0],t=o.tickets[0];
    o.people=Array.from({length:j?2:28},(_,i)=>({...person,id:'C'+j+'-'+i,name:'旅客'+(j*28+i+1)}));
    o.tickets=o.people.map((a,i)=>({...t,personId:a.id,ticket:String(9997000000000+j*28+i)}));
    if(j)Object.assign(o.legs[0],{from:'SHA',flight:'CA935'});
   });B.save(d);
  });
  await p.reload();
  assert.match(await read('.as-trip'),/30人客票30张/);
  assert.equal(await p.locator('.as-tabs button').count(),4);
  assert.equal(await p.locator('.as-orders,.as-cash,.as-tickets').count(),0);
  assert.ok(await p.locator('#ab-drawer .modal-body').evaluate(e=>e.scrollHeight===e.clientHeight));
  await fit();await shot('01-overview');
  await tab('业务明细');assert.equal(await number('.as-orders'),2);
  await search('CA-S-2');assert.equal(await number('.as-orders'),1);await act('order-view','HF20261017S02');await p.keyboard.press('Escape');
  assert.equal(await p.inputValue('.as-find input'),'CA-S-2');
  await act('edit-settlement');assert.match(await read('[data-line][open] summary'),/HF20261017S02/);await act('close');
  assert.equal(await p.inputValue('.as-find input'),'CA-S-2');await fit();
  await tab('客票明细');assert.equal(await number('.as-tickets'),30);await fit();await shot('02-tickets');
  for(const [word,count] of [['PEK',28],['sha',2],['CA935',2],['旅客30',1],['9997000000029',1],['HF20261017S02',2]]){
   await search(word);assert.equal(await number('.as-tickets'),count,word);
  }
  await shot('03-connection');await tab('业务明细');assert.equal(await p.inputValue('.as-find input'),'CA-S-2');
  await select('loss');assert.match(await read('.as-results'),/没有符合条件/);await p.click('[data-as-clear]');
  assert.equal(await number('.as-orders'),2);
  await tab('收付明细');await fit();assert.equal(await number('.as-cash'),2);
  assert.equal(await number('.as-receipts'),2);assert.equal(await number('.as-payments'),2);
  assert.match(await read('.as-receipts'),/未关联逐笔凭据/);
  await tab('客票明细');assert.equal(await number('.as-tickets'),2);
  await act('back');assert.equal(await p.locator('#ab-confirm.show').count(),0);
  console.log('30 人总览一屏，28 + 2 分地核票，双向切换、原单反查和金额维护保留筛选');
  await go('?keyword=HF20261017003');await act('ledger-start');
  await p.click('[data-filter=missing]');assert.equal(await number('.as-tickets'),1);assert.match(await read('.as-tickets'),/李梅.*CA1501.*失败/);
  await shot('04-missing');await tab('业务明细');assert.match(await read('.as-results'),/服务费/);await shot('05-business');
  await go('?keyword=HF20261017S05');await act('ledger-start');
  await p.click('[data-filter=cost]');assert.equal(await number('.as-orders'),1);
  assert.match(await read('.as-orders'),/缺成本金额/);assert.ok(await p.isDisabled('[data-ab=submit-settlement]'));
  await go('?keyword=HF20261017TG02');await act('ledger-start');await tab('业务明细');
  assert.equal(await number('.as-orders'),1);assert.match(await read('.as-changes'),/草稿/);assert.doesNotMatch(await read('.as-changes'),/已计入/);
  await act('submit-settlement');assert.equal(await p.locator('.as-tabs button').count(),5);
  await tab('结算记录');assert.match(await read('.ab-track'),/审批及办理记录.*提交/);
  console.log('散客缺票、成本待补及服务费定位正确，齐全的散单提交后出现结算记录');
  await go('?id=HFJS20261017010');await p.click('[data-filter=late]');
  assert.match(await read('.as-changes'),/-100.00.*-80.00.*待结调整/);await fit();await shot('06-pending');
  await act('change','HFTG20261018F10');await p.keyboard.press('Escape');
  assert.equal(await p.inputValue('.as-find select'),'late');
  await p.click('[data-as-view=收付明细]');assert.match(await read('.as-cash-totals'),/实收¥2,900.00未收¥0.00实付¥2,720.00未付¥0.00/);
  assert.match(await read('.as-receipts'),/客户退款.*-100.00.*已退客户演示凭据/);
  assert.match(await read('.as-payments'),/供应商退回.*-80.00.*供应商退回演示凭据/);await shot('07-cash');
  await tab('结算记录');await fit();await shot('08-history');
  await act('supplement');await act('create-supplement');await tab('收付明细');
  assert.equal(await number('.as-receipts'),1);assert.equal(await number('.as-payments'),1);
  assert.doesNotMatch(await read('.as-cash-totals'),/3,000|2,900/);
  assert.deepEqual(errors,[]);console.log('退费生效，按净额查看两边退款凭据，补充调整只含当前金额，原版可追溯');
 }catch(e){console.error(p.url(),errors);throw e;}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
