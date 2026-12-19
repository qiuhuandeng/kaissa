// 项目根目录执行，可传本地网页预览地址，AIR_EVIDENCE 指定截图目录。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const base=new URL('merchant/',process.argv[2]||pathToFileURL(process.cwd()+path.sep));
async function run(browser){
 const p=await browser.newPage({viewport:{width:1440,height:960},timezoneId:'Asia/Shanghai',acceptDownloads:true});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});p.setDefaultTimeout(4800);
 const go=async file=>{await p.goto(new URL(file,base).href);assert.deepEqual(errors,[]);};
 const click=s=>p.locator(s).first().click();
 const action=prefix=>(a,k)=>click('[data-'+prefix+'="'+a+'"]'+(k?'[data-id="'+k+'"]':''));
 const text=async(s='body')=>(await p.locator(s).first().innerText()).replace(/\s/g,'');
 const fill=(k,v)=>p.locator('[name="'+k+'"]').fill(String(v));
 const byName=label=>p.getByText(label,{exact:true}).first().click();
 async function shot(name,selector){
  if(!process.env.AIR_EVIDENCE)return;
  fs.mkdirSync(process.env.AIR_EVIDENCE,{recursive:true});
  if(selector)await p.locator(selector).first().evaluate(e=>e.scrollIntoView({block:'center'}));
  await p.waitForTimeout(460);
  await p.locator('#ab-toast:visible,#ao-toast:visible,#af-toast:visible').first().waitFor({state:'hidden',timeout:6500});
  await p.screenshot({path:path.join(process.env.AIR_EVIDENCE,name+'.png'),animations:'disabled'});
 }
 const ab=action('ab'),aic=action('aic'),af=action('af'),ao=action('ao');
 const original='HFJS12-T30', team='HF12-T30', page='tour/air-changes.html',
  group='tour/fulfillment-cost.html?tab=internal-air&group=EU-HF12-030&supply='+original,
  settlement='finance/air-settlement.html?id=';
 const select=(name,value)=>p.locator('[name="'+name+'"]').first().selectOption(value);
 const db=async()=>{await p.waitForLoadState();return p.evaluate(()=>AirBusiness.load());};
 const entry=async id=>(await db()).changes.find(c=>c.id===id);
 const fit=async()=>{
  for(const width of [1024,768,1440]){
   await p.setViewportSize({width,height:960});
   await p.waitForTimeout(550);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('.drawer-overlay.show .drawer-modal')].every(e=>e.getBoundingClientRect().right<=innerWidth+1)), '页面宽度 '+width);
  }
 };
 async function approve(kind,key,reject=false){
  await go('approval/approvals.html?business=air&kind='+kind+'&id='+key);
  await ab('decision',kind+'|'+key+'|'+(reject?'退回':'通过'));
  if(!reject){
   await ab('review',kind+'|'+key);
   await ab('decision',kind+'|'+key+'|通过');
  }
  await byName(kind==='change'?'返回原退改':'返回原结算');
 }
 async function business(id,result='成功',exchange=false){
  await ab('business',id);
  if(exchange)await select('ticketMode','换开新票');
  await select('state',result);
  await ab('save-business',id);
  const c=await entry(id);
  assert.equal(c.results[0].state,result);
  return c;
 }
 async function receive(expected){
  await go(group);
  await p.locator('#aic-checked').check();await aic('accept');
  assert.equal(await p.evaluate(i=>AirInternalCost.receipt(AirInternalCost.load(),i).accepted.amount,original),expected);
  assert.equal(await p.locator('[data-aic=accept]').count(),0);
 }
 async function request(type){
  await click('#aic-body summary');
  await p.locator('#aic-type').selectOption(type);
  if(type==='升舱'){await fit();await shot('01-tour-request','#aic-ticket');}
  await aic('request-change');
  await click('#aic-body a[href*="air-changes"]');
  const id=new URL(p.url()).searchParams.get('id');
  assert.equal((await entry(id)).state,'待航服确认');
  await ab('edit-change',id);
  await ab('submit-change');
  assert.equal((await entry(id)).state,'审批中');
  return id;
 }
 async function create(type,orderId){
  await go(page);await click('[data-row-more]');await ab('new-type',type);
  if(await p.locator('[name=changeOrder]').inputValue()!==orderId)await select('changeOrder',orderId);
  await ab('submit-change');
  const c=(await db()).changes[0];assert.equal(c.orderId,orderId);assert.equal(c.type,type);assert.equal(c.state,'审批中');
  await approve('change',c.id);
  return c.id;
 }
 async function secondSettlement(cid,sale,cost,send=true){
  await go(settlement+original);await ab('second-settlement');
  const key=new URL(p.url()).searchParams.get('id');
  const draft=(await db()).settlements.find(x=>x.id===key);
  assert.equal(draft.parent,original);assert.deepEqual(draft.lines.map(l=>l.changeIds),[[cid]]);
  await ab('submit-settlement');
  await approve('settlement',key);
  const s=(await db()).settlements.find(x=>x.id===key),adj=s.versions.at(-1).adjustment;
  assert.deepEqual([adj.after.sale,adj.after.cost,adj.after.profit],[sale,cost,sale-cost]);
  assert.equal(s.state,send?'待结算推送':'已结算');
  if(send){
   await ab('send');await ab('send-confirm');
   await receive(sale);
  }else{
   assert.equal(await p.locator('[data-ab=send]').count(),0);
   await go(group);assert.equal(await p.locator('[data-aic=accept]').count(),0);
   assert.equal(await p.evaluate(i=>AirInternalCost.source(AirBusiness.load(),i).amount,original),sale);
   await shot('03-tour-accepted','#aic-body .aic-amounts');
  }
 }
 try{
  await go(page);await receive(81000);
  const upgrade=await request('升舱');
  await approve('change',upgrade,true);
  assert.equal((await entry(upgrade)).state,'已驳回');
  await ab('edit-change');await ab('submit-change');
  await approve('change',upgrade);
  const c=await business(upgrade,'成功',true);
  assert.ok(c.effective&&c.state==='处理中'&&c.customer.state==='未登记'&&c.supplier.state==='未登记');
  assert.notEqual(c.results[0].newTicket,c.results[0].oldTicket);
  await secondSettlement(upgrade,82500,81200);
  console.log('PASS 计调申请升舱，航服核价，退回重提，两级审批换开，收付未完成，首笔调整推送后接收 82,500');
  const refund=await request('退票');
  assert.equal((await entry(refund)).originals[0].ticket,c.results[0].newTicket);
  await approve('change',refund);
  assert.equal((await business(refund,'结果待查')).effective,false);
  const r=await business(refund);
  assert.equal(r.results[0].attempts[0].request,r.results[0].attempts[1].request);
  assert.ok(r.effective&&r.customer.amount===-1000&&r.supplier.amount===-800);
  await shot('02-refund-pending','#ab-drawer-body .ab-actions');
  await secondSettlement(refund,81500,80400);
  console.log('PASS 换开后按新票退，未知查原请求，退款未清，销售减 1,000 采购减 800');
  const adm=await create('ADM',team);await business(adm);await secondSettlement(adm,81500,80800,false);
  await go(settlement+original);await ab('tab','结算记录');
  const totals=await p.evaluate(id=>{const d=AirBusiness.load();return AirBusiness.familyTotals(d,d.settlements.find(x=>x.id===id));},original);
  assert.equal(totals.family.length,4);assert.equal(totals.totals.profit,700);
  assert.equal(totals.family[0].versions[0].totals.sale,81000);
  assert.equal(totals.family.find(x=>x.lines[0].changeIds.includes(upgrade)).versions[0].adjustment.after.sale,82500);
  await fit();await shot('04-three-adjustments','section:has(h2:text-is("原结算与二次结算"))');
  console.log('PASS 自担 ADM 400 不推送，累计 81,500 / 80,800 / 700，原结算及三份二次结算记录不变');
  const pre='HF12-P03',single='HF12-V01';
  await go('tour/air-orders.html');
  await p.locator('#ao-q').fill(pre);await ao('search');const reduce=async()=>{
   await click('tr:has([data-ao=reduce-order][data-id="'+pre+'"]) [data-row-more]');
   await click('[data-ao=reduce-order][data-id=HF12-P03]:visible');
  };
  await reduce();await ao('save-reduce',pre);
  const readPre=()=>p.evaluate(i=>AirOrders.load().orders.find(o=>o.id===i),pre);
  assert.equal((await readPre()).tickets.length,4);assert.equal((await readPre()).reductions[0].state,'待定损');
  await reduce();
  await p.locator('[data-field=charge]').fill('100');await p.locator('[data-field=loss]').fill('150');
  await fit();await shot('05-seat-release','[data-field=charge]');
  await ao('save-reduce',pre);
  const o=await readPre();assert.deepEqual([o.sale,o.cost,o.reductions[0].qty,o.reductions[0].state],[6100,5750,1,'已确认']);
  console.log('PASS 未出三人往返减一人，释放一席，保留四段，分别定损及核价');
  const refused=await create('废票',single);
  assert.equal((await business(refused,'航司拒绝')).state,'废票未获准');
  await ab('refund-void');
  assert.equal(await p.locator('[name=type]').inputValue(),'退票');
  await ab('save-change');
  const child=(await db()).changes.find(c=>c.voidParent===refused);
  assert.equal(child.scope[0],(await entry(refused)).scope[0]);
  await ab('cancel-change');await ab('confirm-ok');
  console.log('PASS 拒绝废票保留原票及凭据，可从拒绝结果转原票退票并取消草稿');
  const vid=await create('废票',single);
  const v=await business(vid);
  assert.deepEqual([v.customer.amount,v.supplier.amount,v.effective],[-1800,-1600,true]);
  assert.match(await text('#ab-drawer-body'),/订单当前销售¥0.00订单当前成本¥0.00/);
  assert.equal(await p.locator('#ab-drawer-body a[href*="air-bills"]').count(),0);
  await fit();await shot('06-void-confirmed','#ab-drawer-body .ab-actions');
  const funds='finance/air-funds.html?change='+vid;
  assert.equal(await p.locator('#ab-drawer-footer a[href*="air-funds"]').count(),0);await go(funds);await af('cf-start',vid+'|customer');
  assert.equal(await p.locator('[name=original]').inputValue(),'HFSK12-01');
  await af('cf-save',vid+'|customer');
  const rid=await p.evaluate(i=>AirFunds.load().refunds.find(r=>r.changeId===i).id,vid);
  await go('approval/approvals.html?business=airfunds&type=refunds&id='+rid);
  await af('review-yes');await go('finance/air-funds.html?tab=客户退款');await af('refund',rid);
  await af('execute','refunds|'+rid);await fill('executeAmount',1800);await fill('executeAccount','航服测试付款户（演示）');await select('result','成功');await af('save-execute','refunds|'+rid);
  await go(funds);
  const partial=await entry(vid);
  assert.deepEqual([partial.customer.state,partial.supplier.state,partial.state],['成功','未登记','处理中']);
  await af('cf-start',vid+'|supplier');assert.equal(await p.locator('[name=cfKind]').inputValue(),'BSP账期抵扣');
  await af('cf-save',vid+'|supplier');assert.equal((await entry(vid)).state,'已完成');
  await shot('07-refund-and-bsp','#af-body');
  await click('#af-drawer a[href*="air-changes"]');
  await p.locator('#ab-drawer.show').waitFor();
  assert.equal(await p.locator('[data-ab=business]').count(),0);
  console.log('PASS 废票后销售和成本归零，原预收退 1,800，供应商仍未结，BSP 抵扣 1,600 后办完，回原退改');

  await go('tour/air-orders.html?order='+single);await ao('state','已废票');
  assert.match(await text('#ao-order-rows'),/已废票/);
  assert.equal(await p.locator('[data-ao=start-change]').count(),0);
  await fit();
  await go('tour/air-orders.html');
  // 仅准备一条来自旅游销售的已出票改期需求，后续从对应原单办理。
  const source=await p.evaluate(()=>{
   const M=AirOrders,D=AirSourceDemand,data=M.load(),o=M.seed().orders[0];
   o.id='HF12-SOURCE';o.roster={sourceVersion:1,claimed:1,accepted:1,pending:null};
   const s={orderNo:o.sourceOrder,productName:'团队改期',group:o.group,start:o.legs[0].date,end:o.legs[1].date,tourAmount:25600,currency:'CNY',people:M.copy(o.people)};
   const r={orderId:o.id,group:o.group,legIds:o.legs.map(l=>l.id),peopleIds:o.people.map(p=>p.id),dates:Object.fromEntries(o.legs.map(l=>[l.id,l.date]))};
   o.tickets[0].state='已出票';o.tickets[0].ticket='9991216000330';o.state='出票中';
   r.dates[o.legs[0].id]=new Date(Date.parse(o.legs[0].date)+86400000).toISOString().slice(0,10);
   data.orders.push(o);D.submit(data,s,[r],'原航班延后一天');
   const row=data.orders.find(x=>x.id===o.id);D.review(row,'superadmin','核对团号');D.accept(row,'superadmin','核对原票');
   M.save(data);return o.id;
  });
  async function openSource(){
    await go('tour/air-orders.html?order='+source);
    await click('tr:has([data-ao=source-review]) [data-row-more]');await click('[data-ao=source-review]:visible');
  }
  await openSource();await click('[data-as=change]');await ab('submit-change');
  const sid=(await db()).changes[0].id;assert.equal((await entry(sid)).orderId,source);
  await approve('change',sid);await business(sid);await openSource();
  assert.match(await text('#as-body'),/退改已办理/);assert.match(await text('#as-body'),/客户款项未登记供应商款项未登记/);
  await shot('08-source-result','#as-body a[href*="air-changes"]');
  await click('#as-body a[href*="air-changes"]');await p.locator('#ab-drawer.show').waitFor();
  assert.equal(new URL(p.url()).searchParams.get('id'),sid);
  console.log('PASS 原需求改期从原单打开，业务成功及两侧未收付分别回查');

  assert.deepEqual(errors,[]);
 }catch(e){console.error(p.url(),(await text()).slice(-336));throw e;}
 finally{await p.close();}
}
(async()=>{const browser=await chromium.launch({channel:'chrome'});try{await run(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
