const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

const base=process.env.CRUISE_ROOM_PREVIEW_URL||pathToFileURL(resolve('.')+'/').href;
const voyage='HC-IDEAL-20261112';
const booking='merchant/sales/booking.html?'+new URLSearchParams({type:'cruise',from:'quote',product:'理想号地中海西线8天·北京',voyage,cruiseProduct:'BJ',scheduleNo:'CZ20261112001',date:'2026-11-12'});
const rooms='merchant/cruise/room-assignments.html?voyage='+voyage;
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aKP4AAAAASUVORK5CYII=','base64');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'}), context=await browser.newContext();
 const sales=await context.newPage(), desk=await context.newPage();
 const errors=[], checks=[];
 for(const page of [sales,desk]){
  page.setDefaultTimeout(5000);
  page.on('pageerror',error=>errors.push(error.message));
 }
 function check(condition,label){assert.ok(condition,label);checks.push(label);}
 async function openRoomTable(){
  await desk.locator('.table-more-toggle').click();
  await desk.locator('[data-rm=room-table]').click();
  return desk.getByRole('dialog').locator('tbody tr');
 }
 async function book(name){
  await sales.locator('#cruiseLeadPassenger').fill(name);
  await sales.locator('#orderProcessMode').selectOption('reserve');
  await sales.locator('#createOrder').click();
  await sales.locator('#createdTitle:visible').waitFor();
  return sales.locator('#createdOrderNo').innerText();
 }
 async function confirmOrder(order){
  await sales.goto(base+'merchant/sales/orders-detail.html?type=cruise&orderNo='+order);
  await sales.locator('[data-action-menu-toggle]').first().click();
  await sales.locator('[data-open-detail-action="转确认"]').click();
  await sales.locator('[data-co-field=supply]').selectOption('已确认');
  await sales.locator('[data-co-field=confirmationMode]').selectOption('无需先付款');
  await sales.locator('#detailActionDrawerSubmit').click();
  const error=await sales.locator('#coError').textContent().catch(()=>null);
  assert.ok(!error,error);
  await sales.locator('#detailActionDrawer').waitFor({state:'hidden'});
  assert.equal(await sales.locator('#orderStatusText').innerText(),'已确认');
 }
 try{
  await sales.goto(base+booking);
  check(await sales.locator('[data-cruise-room-picker]').count()===0,'仅有演示船方房表时，销售暂不可选房');
  const first=await book('未选房游客');
  check(!await sales.evaluate(order=>JSON.parse(localStorage.caesarOrderFinanceEvents).orders[order].cruiseBookingDetails.rooms[0].rooms[0].roomNo,first),'导入前销售仍能下单，房号留待计调');

  await desk.goto(base+'admin/resource/resource-cruise-ships.html');
  await desk.locator('[data-edit-resource=ideal]').click();
  await desk.locator('[data-upload-deck]').setInputFiles({name:'试用甲板图.png',mimeType:'image/png',buffer:png});
  await desk.locator('#shipDrawer .modal-footer .btn-primary').click();
  await desk.locator('#shipDrawer').waitFor({state:'hidden'});
  check(await desk.evaluate(()=>CaesarCruiseResources.shipById('ideal').deckPlan?.name)==='试用甲板图.png','集团资源保存船只专用甲板图');

  await desk.goto(base+rooms);
  await desk.locator('[data-rm=import]').click();
  const bytes=await desk.evaluate(async()=>Array.from(new Uint8Array(await (await AirOrdersExcel.workbook([],null,
   [['房号','舱型代码','甲板','最大入住人数','入住客人'],['9019','BA','9','99','文件中的伪造客人'],['9020','BA','9','99',''],['1234','舱型未知','11','4','']])).arrayBuffer())));
  await desk.locator('#crmImportFile').setInputFiles({name:'船方房表.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from(bytes)});
  await desk.getByText('船方房表.xlsx',{exact:true}).waitFor();
  const frame=desk.getByRole('dialog');
  check((await frame.innerText()).includes('最大入住（资源）')&&!(await frame.innerText()).includes('文件中的伪造客人'),'真实 Excel 预览从资源取入住上限，忽略文件中的入住信息');
  await desk.locator('[data-rm=import-next]').click();
  await desk.locator('[data-rm=import-next]').click();
  check((await frame.innerText()).includes('本次导入 2 间，1 条待修正'),'未知舱型留待修正，仅保存可用房号');
  await frame.getByRole('button',{name:'完成',exact:true}).click();
  let roomRow=(await openRoomTable()).filter({hasText:'9019'});
  check((await roomRow.innerText()).includes('4人')&&(await roomRow.locator('td').last().innerText())==='—','房表显示舱型容量，导入后入住客人为空');

  await sales.goto(base+booking);
  await sales.locator('[data-cruise-deck]').click();
  await sales.locator('#cruiseBookingDeck img').waitFor();
  check(await sales.locator('#cruiseBookingDeck img').evaluate(image=>image.complete&&image.naturalWidth===1),'销售选房区可打开资源端上传的真实图片');
  await sales.locator('#cruiseBookingDeck').getByRole('button',{name:'关闭'}).click();
  const picker=sales.locator('[data-cruise-room-picker]').first();
  await picker.selectOption('9019');
  const second=await book('已选房游客');
  check(await sales.evaluate(order=>JSON.parse(localStorage.caesarOrderFinanceEvents).orders[order].cruiseBookingDetails.rooms[0].rooms[0].roomNo,second)==='9019','正常下单保存同舱组选择的房号');
  await desk.reload();
  roomRow=(await openRoomTable()).filter({hasText:'9019'});
  const occupied=await roomRow.innerText();
  check(occupied.includes(second)&&occupied.includes('已选房游客'),'关联订单后，房表自动显示对应真实游客');
  await sales.goto(base+booking);
  check(await sales.locator('[data-cruise-room-picker] option[value="9019"]').count()===0,'相同航次的已选房号无法重复选择');

  await confirmOrder(first);
  await confirmOrder(second);
  await desk.goto(base+'merchant/cruise/passenger-manifests.html?voyage='+voyage);
  await desk.locator('[data-rm=receive-orders]').click();
  for(const order of [first,second])await desk.locator('[data-rm=receive-order][data-id="'+order+'"]').click();
  await desk.goto(base+rooms);
  const chosen=desk.locator('#cruiseRoomPage tbody tr').filter({hasText:second});
  check((await chosen.innerText()).includes('9019'),'确认订单接收名单时，已选房号成为同舱组房号');
  const unassigned=desk.locator('#cruiseRoomPage tbody tr').filter({hasText:first});
  const positions=()=>desk.evaluate(()=>JSON.stringify(CaesarCruiseInventory.read().positions));
  const before=await positions();
  await unassigned.locator('[data-rm=assign]').click();
  await desk.locator('[data-field=room]').selectOption('9020');
  await desk.locator('[data-rm=save-room]').click();
  check((await unassigned.innerText()).includes('9020')&&await positions()===before,'计调在房号管理分配未选房订单，库存占用不重复计算');
  await desk.goto(base+'merchant/cruise/room-assignments.html?voyage=HC-GLORY-20261119');
  const otherVoyageRooms=await openRoomTable();
  check(await otherVoyageRooms.filter({hasText:'9020'}).count()===0,'另一航次房表不混入本航次导入房号');

  await sales.goto(base+'merchant/sales/booking.html?type=train');
  check(await sales.locator('[data-cruise-room-picker],[data-cruise-deck]').count()===0,'专列预订入口保持原交互');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({checks,errors},null,2));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
