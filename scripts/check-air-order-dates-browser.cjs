// 从仓库根目录运行。可传本机预览根地址，默认逐页打开本地文件。
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const base=new URL('merchant/tour/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
const days=['2026-11-19','2026-11-20','2026-11-21','2026-12-10','2026-12-11','2026-12-15','2026-12-19','2026-12-20','2027-01-11',null];
const entries=['air-orders','air-import','air-order-edit?type=bsp','air-order-edit?type=team','air-order-edit?type=charter',
 'air-order-detail?id=HF20261018CH01','air-order-detail?id=HF20261017002'];
const url=key=>new URL(key.replace(/^([^?]+)/,'$1.html'),base).href;

async function visit(browser,day,key,width,check){
 const page=await browser.newPage({timezoneId:'Asia/Shanghai',viewport:{width,height:950}});
 const errors=[];
 page.setDefaultTimeout(6000);
 page.on('pageerror',e=>errors.push(e.message));
 const main=page.locator('#air-orders-app');
 try{
  if(day)await page.clock.setFixedTime(new Date(day+'T10:00:00+08:00'));
  await page.goto(url(key));
  assert.deepEqual(errors,[]);
  assert.ok(await main.locator('button:visible').count()>0,'业务区空白');
  assert.ok(await page.evaluate(()=>{
   const title=document.querySelector('.topbar .breadcrumb .current');
   return document.documentElement.scrollWidth<=innerWidth+1&&title&&title.getBoundingClientRect().height<=30;
  }),'页头或页面溢出');
  await check(page,main);
  assert.deepEqual(errors,[]);
 }catch(e){
  console.error(day,key,width,errors,e.message.slice(0,370),(await main.innerText({timeout:500}).catch(()=>'' )).slice(0,240));
  throw e;
 }finally{await page.close();}
}

async function smoke(browser,day){
 const width=day==='2026-12-20'?768:1440;
 const results=await Promise.allSettled(entries.map((file,i)=>visit(browser,day,file,width,async(page,main)=>{
  const record=await page.evaluate(()=>{
   const db=AirOrders.load(),o=db.orders.find(o=>o.id==='HF20261018CH01');
   return [o.people.length,o.bookedSeats,o.sale,o.charterSupply.validUntil];
  });
  assert.deepEqual(record,[12,20,110000,'2026-12-10']);
  if(i===0){
   const orders=await page.evaluate(()=>AirOrders.load().orders.map(o=>o.id));
   assert.ok(orders.includes('HF20261018CH01'));
   assert.deepEqual(await main.locator('tbody tr').evaluateAll(rs=>rs.map(r=>r.innerText.trim().split('\n')[0]).sort()),orders.sort());
   await main.getByRole('button',{name:'新增订单',exact:true}).click();
   const charter=await page.evaluate(()=>window.caesarAirCharterEnabled);
   assert.equal(await main.locator('.ao-new-menu a:visible').count(),charter?3:2);
   assert.equal(await main.locator('.ao-new-menu a[href*="type=charter"]').count(),charter?1:0);
  }else if(i===1){
   const daily=await page.evaluate(()=>AirOrders.load().batches.filter(b=>b.mode==='日报').map(b=>b.id));
   assert.ok(daily.length);
   // 航04起默认只看待核对。复核历史批次前通过页面重置查询范围。
   assert.equal(await main.locator('#ai-status').inputValue(),'待核对');
   await main.locator('[data-ai=reset]').click();
   assert.equal(await main.locator('#ai-status').inputValue(),'');
   assert.deepEqual(await main.locator('tbody tr').evaluateAll(rs=>rs.map(r=>r.innerText.trim().split('\n')[0]).sort()),daily.sort());
   await page.locator('[data-ati=open][data-id=daily]:visible').click();
   await page.locator('[data-ai=next]').click();
   assert.equal(await page.locator('.ai-records tbody tr').count(),5);
  }else if(i===4&&!await page.evaluate(()=>window.caesarAirCharterEnabled)){
   assert.equal(await main.locator('.ao-kind-choice').count(),2);
   assert.equal(await main.locator('a[href*="type=charter"]').count(),0);
  }else if(i<=4){
   assert.equal(await main.locator('#ao-edit-form').getAttribute('data-order-type'),['BSP散票','团队票','包机票'][i-2]);
   assert.equal(await main.locator('.tab-bar [data-ao=edit-tab]').count(),4);
   const step=(id)=>main.locator('.tab-bar [data-id="'+id+'"]').click();
   const now=await page.evaluate(()=>AirOrders.businessDay());
   if(i===2){
    await step('价格与结算');
    assert.ok((await page.locator('[data-field=quoteUntil]').inputValue())>=now);
   }
   if(i===3){
    const field=main.locator('[data-field=teamGroup]');
    const visible=await field.locator('option').evaluateAll(os=>os.map(o=>o.value));
    assert.equal(visible.includes('EU20261120001'),now<='2026-11-20');
    await field.selectOption({index:1});
    assert.equal(await main.locator('[data-team-sale]:checked').count(),2);
    await step('行程与机位');
    await main.locator('[data-field=seat]').selectOption({index:1});
    assert.match(await main.innerText(),/本团可用30席/);
    await step('乘客');
    assert.match(await main.innerText(),/共 4 位乘客/);
   }
   if(i===4){
    await main.locator('[data-ao=charter-use][data-id="内部团队供票"]').click();
    const group=main.locator('[data-charter=group]');
    const values=await group.locator('option').evaluateAll(os=>os.map(o=>o.value));
    assert.equal(values.includes('MD20261219001'),now<='2026-12-10');
    await group.selectOption({index:1});
    assert.equal(await main.locator('[data-charter-sale]:checked').count(),2);
    await step('行程与机位');
    assert.equal(await main.locator('[data-charter=charterQuota]').inputValue(),'allocation:0');
    assert.ok((await main.locator('[data-charter=charterFlightId]').inputValue()).length>0);
   }
  }else{
   assert.equal(await main.getByRole('tab').count(),6);
   assert.match(await main.innerText(),i===5?/HF20261018CH01/:/HF20261017002/);
   if(i===5){
    await main.getByRole('tab',{name:'名单出票'}).click();
    assert.match(await main.innerText(),/张建国/);
   }
  }
 })));
 const failure=results.find(r=>r.status==='rejected');
 if(failure)throw failure.reason;
 console.log('PASS',day||'执行当天','七个新会话，原单、导入、可建票种、名单与机位');
}

async function extra(browser){
 const probe=await browser.newPage();
 await probe.goto(url('air-orders'));
 const charter=await probe.evaluate(()=>window.caesarAirCharterEnabled);
 await probe.close();
 if(charter){
   await visit(browser,'2026-12-15','air-order-edit?type=charter&role=operator',1440,async(p,m)=>{
    await m.locator('[data-ao=charter-use][data-id="内部团队供票"]').click();
    await m.locator('[data-charter=group]').selectOption('MD-20270119');
    await m.locator('.tab-bar [data-id="价格与结算"]').click();
    await m.locator('[data-charter=unitPrice]').fill('5000');
    await m.locator('[data-field=priceBasis]').fill('包机供票确认');
    await m.locator('[data-ao=submit-edit]').click();
    await p.waitForURL(/air-order-detail.html/);
    const check=()=>p.evaluate(()=>{
     const o=AirOrders.load().orders.find(x=>x.id===new URL(location.href).searchParams.get('id'));
     return [o.state,o.group,o.people.length,o.sale,o.charterSupply.validUntil];
    });
    const record=['待确认','MD-20270119',4,20000,'2027-01-10'];
    assert.deepEqual(await check(),record);
    await p.clock.setFixedTime(new Date('2027-01-11T10:00:00+08:00'));
    await p.reload();
    assert.deepEqual(await check(),record);
    await m.locator('[data-ao=tab][data-id="名单出票"]').click();
    assert.match(await m.innerText(),/张建国/);
   });
  
   await visit(browser,'2026-12-15','air-order-edit?type=charter&role=sales',1024,async(p,m)=>{
    const select=(name,value)=>m.locator('[data-charter="'+name+'"]').selectOption(value);
    await select('customer','环游同行旅行社');
    await m.locator('.tab-bar [data-id="行程与机位"]').click();
    await select('charterProjectId','CH20261219001');
    await select('charterFlightId','CH1219');
    const options=()=>m.locator('[data-charter=charterQuota] option').evaluateAll(os=>os.map(o=>o.value));
    assert.deepEqual(await options(),['','public']);
    await select('charterProjectId','CH-DEMO-20270119');
    await select('charterFlightId','CH-20270119');
    assert.deepEqual(await options(),['','allocation:1','public']);
    await select('charterQuota','allocation:1');
    assert.match(await m.innerText(),/2027-01-10/);
    const link=await m.getByText('查看包机项目',{exact:true}).getAttribute('href');
    await p.goto(new URL(link,base).href);
    assert.match(await p.locator('#air-charter-app').innerText(),/CH-DEMO-20270119/);
   });
  }
 await visit(browser,'2026-12-15','air-order-edit?type=team&role=other',768,async(p,m)=>{
  await m.locator('[data-ao=team-mode][data-id="按销售订单"]').click();
  await m.locator('[data-field=teamOrder]').selectOption({index:1});
  assert.match(await m.innerText(),/已选 1 笔 · 2 人/);
  await p.goto(url('air-order-edit?type=team'));
  await m.locator('[data-ao=team-mode][data-id="外部委托"]').click();
  await m.locator('.tab-bar [data-id="行程与机位"]').click();
  const options=await m.locator('[data-field=seat] option').allTextContents();
  assert.equal(options.length,2);
  assert.match(options[1],/公共可用6席/);
 });
 await visit(browser,'2026-12-20','air-order-edit?id=HF20261017004',1440,async(p,m)=>{
  await m.locator('.tab-bar [data-id="行程与机位"]').click();
  assert.match(await m.innerText(),/已不可新订/);
  assert.match(await m.innerText(),/2026-12-12/);
  await p.goto(url('air-order-edit?id=HF20261018CH01'));
  await m.locator('[data-ao=submit-edit]').click();
  assert.match(await p.locator('#ao-error').innerText(),/可售截止日/);
  assert.equal(await p.evaluate(()=>AirOrders.load().orders.find(o=>o.id==='HF20261018CH01').state),'待确认');
 });
 await visit(browser,'2026-12-15','air-order-edit?type=bsp&role=sales',1440,async(p,m)=>{
  await m.locator('[data-field=customer]').selectOption('张建国');
  await m.locator('[data-ao=save-draft]').click();
  await p.waitForURL(/air-order-detail.html/);
  const id=new URL(p.url()).searchParams.get('id');
  assert.ok(id);
  await p.reload();
  assert.ok((await m.innerText()).includes(id));
  await p.goto(url('air-orders?role=other'));
  assert.ok((await m.innerText()).includes(id));
  const records=await p.evaluate(()=>AirOrders.load().orders.map(o=>o.id).sort());
  assert.equal(records.filter(key=>key===id).length,1);
  assert.deepEqual(await m.locator('#ao-order-rows [data-select]').evaluateAll(nodes=>nodes.map(x=>x.dataset.select).sort()),records);
  assert.equal(await m.locator('.ao-new-menu').count(),1);
 });
 console.log('PASS 销售来源、外部公共量、旧版编辑、过期拒绝、旧角色和草稿刷新');
}

(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const day of days)await smoke(b,day);
  await extra(b);
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
