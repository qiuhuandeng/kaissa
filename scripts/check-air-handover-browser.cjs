// 航15。每个场景单独开一个会话，下一岗只用上一步给出的业务号查询。
// 从项目根目录运行，可传 http 预览地址。AIR_CASES 选择场景，AIR_EVIDENCE 指定留图目录。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
const day='2026-12-17',proof=process.env.AIR_EVIDENCE;
const inv='finance/finance-invoice.html?business=airclose',nc='finance/finance-nc.html?business=airclose',orders='tour/air-orders.html',settle='finance/air-settlement.html',funds='finance/air-funds.html',recon='finance/air-reconciliation.html';
async function visit(browser,key,scenario){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack.slice(0,340))});
 p.setDefaultTimeout(4400);
 let now=Date.parse(day+'T09:30:00+08:00');
 const tick=async(ms=60000)=>p.clock.setSystemTime(new Date(now+=ms));
 await p.clock.install({time:new Date(now)});
 const go=async dest=>{await p.goto(new URL(dest,base).href);assert.deepEqual(errors,[])};
 const click=s=>p.locator(s).first().click(),byName=t=>p.getByText(t,{exact:true}).first().click();
 const action=k=>(a,id)=>p.locator('[data-'+k+'="'+a+'"]'+(id==null?'':'[data-id="'+id+'"]')+':visible').last().click();
 const [ao,ais,ai,ab,af,ar,az,ap,ad,at]=['ao','ais','ai','ab','af','ar','az','ap','ad','at'].map(action);
 const text=async(s='body')=>(await p.locator(s).first().innerText()).replace(/\s/g,'');
 const fill=(n,v)=>p.locator('[name="'+n+'"]:visible').last().fill(String(v));
 const choose=(n,v)=>p.locator('[name="'+n+'"]:visible').last().selectOption(v);
 const param=(k='id')=>new URL(p.url()).searchParams.get(k);
 const read=id=>p.evaluate(id=>AirOrders.load().orders.find(x=>x.id===id),id);
 const shot=async(name,s)=>{
  if(!proof)return;
  fs.mkdirSync(proof,{recursive:true});
  if(s)await p.locator(s).first().evaluate(e=>e.scrollIntoView({block:'center'}));
  await p.waitForTimeout(300);
  await p.screenshot({path:path.join(proof,key+'-'+name+'.png'),animations:'disabled'});
 };
 const log=(stage,record)=>console.log('验'+key,stage,JSON.stringify(record));
 const upload=async(rows)=>{
  const {headers,fields}=await p.evaluate(()=>({headers:AirOrdersExcel.headers,fields:AirOrdersExcel.fields}));
  const csv=[headers,...rows.map(r=>fields.map(k=>r[k]??''))].map(row=>row.join(',')).join('\n');
  await p.setInputFiles('#ai-file',{name:'BSP-HF15.csv',mimeType:'text/csv',buffer:Buffer.from('\ufeff'+csv)});
  await p.waitForSelector('.ao-import-selected:has-text("BSP-HF15.csv")');await ai('next');
 };
 async function approval(id,pass=true){
  await go('approval/approvals.html?business=air&kind=settlement&id='+id);
  await click('[data-ab=decision][data-id$="'+(pass?'通过':'退回')+'"]');
  if(pass){await ab('review','settlement|'+id);await click('[data-ab=decision][data-id$="通过"]');}
  await byName('返回原结算');await p.waitForSelector('.ab-summary');
 }
 const tools={p,go,click,byName,ao,ais,ai,ab,af,ar,az,ap,ad,at,tick,fill,choose,read,text,param,shot,log,upload,approval};
 try{await scenario(tools);assert.deepEqual(errors,[]);console.log('PASS 验'+key+' 分段复查至付款申请，联合验收待续');}
 catch(e){
  console.error(decodeURI(p.url()).split('/merchant/').pop(),(await text()).slice(-580));
  console.error(await p.locator('button:visible').evaluateAll(a=>a.slice(-17).map(x=>x.innerText+' '+Object.values(x.dataset).slice(0,2).join(' ')).join(' | ')));
  throw e;
 }finally{await p.close()}
}
async function individual(t){
 const {p,go,ao,ais,ai,af,ab,ar,ad,byName,fill,choose,text,param,click,read,upload,shot,log,tick,approval}=t;
 const field=k=>p.locator('#ao-edit-form [data-field="'+k+'"]');
 await go(orders);
 await go('tour/air-order-edit.html?type=bsp');
 await field('customer').selectOption('+personal');
 await ao('edit-tab','行程与机位');await field('carrier').selectOption('中国国际航空');await field('supplier').selectOption('中国国际航空');
 await field('legs.0.flight').fill('CA1501');await field('legs.0.from').selectOption('PEK');await field('legs.0.to').selectOption('SHA');
 await field('legs.0.date').fill('2026-12-28');
 await ao('edit-tab','乘客');
 for(const [i,name] of ['林舟','沈岚'].entries()){
  await ao('entry-person-new');
  const pc=k=>p.locator('#ao-entry-person-form [data-field="'+k+'"]');
  await pc('name').fill(name);await pc('docType').selectOption('身份证');await pc('docNo').fill('11010119880520001'+(i+1));
  await ao('entry-person-save');
 }
 await ao('edit-tab','价格与结算');await field('account').selectOption('BSP结算账户');
 for(const [k,v] of Object.entries({fare:5400,tax:200,cost:5600,sale:6000,service:0,priceBasis:'两人报价已接受',costBasis:'国航询价 CA1501'}))await field(k).fill(String(v));
 await ao('submit-edit');await p.waitForSelector('.ao-summary');
 const id=param(),o=await read(id);
 assert.deepEqual([o.personal,o.group,o.people.length,o.state],[true,'',2,'待确认']);
 await go(orders);await p.fill('#ao-q',o.businessNo);await ao('search');await ao('confirm-review',id);
 await p.fill('#ao-layer [data-field=quoteProof]','旅客确认 '+o.businessNo);await ao('confirm-order',id);await ao('detail',id);
 await ao('tab','收付款');await ao('collect-order');await af('collection-submit');
 const collection=await text('#af-body dt:text-is("申请单号") + dd');
 await go(funds+'?collection='+encodeURIComponent(collection));await af('pay-result');await af('save-pay');
 const receipt=await p.evaluate(id=>{const f=AirFunds.load(),r=f.claims.find(c=>c.lines.some(l=>l.orderId===id));return f.receipts.find(x=>x.id===r.receipt)},id);
 assert.equal(receipt.amount,6000);log('原单收款',[id,o.businessNo,receipt.id,receipt.amount]);
 await click('[data-original-order="'+id+'"]');await ao('issue');
 const states=p.locator('[data-issue-field=state]:visible');assert.equal(await states.count(),2);
 await states.nth(1).selectOption('失败');await ais('save');
 const first=await read(id);assert.deepEqual(first.tickets.map(x=>x.state),['已出票','失败']);
 assert.equal(await states.count(),1);await ais('save');
 const done=await read(id);assert.equal(done.state,'已出票');assert.equal(first.tickets[0].ticket,done.tickets[0].ticket);
 assert.notEqual(first.tickets[1].requestNo,done.tickets[1].requestNo);
 log('部分补出',done.tickets.map(x=>[x.ticket,x.requestNo,x.state]));await shot('tickets');
 await go('tour/air-import.html');await click('[data-ati=open][data-id=daily]');
 const lines=done.tickets.map(t=>{
  const person=o.people.find(x=>x.id===t.personId),l=o.legs[0];
  return {type:'出票',orderId:id,customer:done.customer,flight:l.flight,date:l.date,from:l.from,to:l.to,carrier:done.carrier,currency:'CNY',
   name:person.name,docNo:person.docNo,ticket:t.ticket,pnr:t.pnr,issuedDate:day,amountScope:'整票',fare:'2700',tax:'100',cost:'2800',sale:'3000'};
 });
 await upload(lines);await ai('apply');
 const daily=await p.evaluate(id=>{const m=AirOrders.load(),o=m.orders.find(x=>x.id===id);return [m.batches[0].results.map(x=>[x.state,x.reason]),AirOrders.dailyCosts(m,o).amount,AirOrders.dailyCosts(m,o).complete]},id);
 log('日报',daily);assert.deepEqual(daily.slice(1),[5600,true]);
 assert.match(await text('#ao-layer-body'),/核对采购额2行/);
 const original='tour/air-order-detail.html?id='+id;
 await go(original);await ao('tab','结算日志');await go(settle+'?order='+id);await ab('create-settlement');await p.waitForSelector('.ab-summary');
 const sid=param();assert.ok(sid);assert.ok(await p.isDisabled('[data-ab=submit-settlement]'));assert.match(await text(),/采购成本未确认/);
 await ab('edit-settlement');await choose('confirmed','1');if(await p.locator('[name=dailyReviewed]').count())await choose('dailyReviewed','1');
 await fill('basis','两张原票与日报一致');await ab('save-settlement');await ab('submit-settlement');await approval(sid);
 log('审核',sid);
 await go(recon);await ar('calendar');await ar('calendar-edit','');
 for(const [k,v] of Object.entries({period:'BSP-HF15-01',from:day,to:day,statement:day,due:day,debit:day,basis:'当日账期演练'}))await fill(k,v);
 await ar('calendar-save');await ar('new');await p.locator('[name=calendar]').selectOption(await p.locator('[name=calendar] option:has-text("BSP-HF15-01")').getAttribute('value'));await ar('create');
 await ar('import');const dl=p.waitForEvent('download');await ar('template');
 const header=fs.readFileSync(await(await dl).path(),'utf8').trim();
 const csv=[header,...lines.map(l=>[l.ticket,'出票',day,2800].join(','))].join('\n');
 await p.setInputFiles('#ar-file',{name:'ticket.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
 await p.waitForTimeout(350);await ar('apply-import');await click('#ar-footer [data-ar=close]');await ar('suggest');
 const sheet=param();await ar('submit');await go('approval/approvals.html?business=airrecon&id='+sheet);await ar('review');await ar('approve');await byName('返回本期对账');
 await ar('payment');await ar('connect-payment');assert.match(p.url(),/air-reconciliation/);
 const src=await p.evaluate(id=>AirReconciliation.load().sheets.find(s=>s.id===id).paymentSource,sheet);assert.ok(src);log('账期扣款',src);
 await go(funds+'?tab=付款办理&keyword='+encodeURIComponent(src)+'&source='+encodeURIComponent(src));
 // 账期已带出申请，直接核两张票的分摊，不能在抽屉背后再次发起请款。
 await p.locator('#af-drawer [data-af="account"][data-id="'+src+'"]').waitFor({state:'visible'});
 const request=await text('#af-drawer');
 assert.match(request,/可申请¥5,600\.00/);
 for(const t of done.tickets)assert.ok(request.includes(t.ticket));
 assert.equal((request.match(/¥2,800\.00/g)||[]).length,2);
 // 付款
}
const scenarios={'01':individual};
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{for(const key of process.env.AIR_CASES?.split(',')||Object.keys(scenarios))await visit(browser,key,scenarios[key])}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
