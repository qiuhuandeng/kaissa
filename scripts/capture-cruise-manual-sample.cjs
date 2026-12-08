const {chromium}=require('playwright');
const path=require('path'),fs=require('fs'),assert=require('assert/strict'),{pathToFileURL}=require('url');
const root=process.cwd(),out=path.join(root,'docs/邮轮操作手册/截图'),ev=path.join(root,'docs/邮轮操作手册/核验');
const qs=new URLSearchParams({type:'cruise',scheduleNo:'CZ20261112002',voyage:'HC-IDEAL-20261112',cruiseProduct:'SH',product:'理想号地中海西线8天·上海',package:'理想号地中海西线 / 上海出发',plannedDepart:'2026-11-12',plannedReturn:'2026-11-19',executionStatus:'未出团',saleStatus:'开放报名',settlementStatus:'未结算',planner:'王强',tab:'roster'});
const url=(file,q=qs)=>pathToFileURL(path.join(root,'merchant',file)).href+'?'+q;
const evidence={checks:[],screens:[]};
async function snap(p,name,selector){const old=p.viewportSize(),heights={'04':690,'07':550,'08':550,'09':350,'11':590,'12':730,'15':370,'16':580};const h=heights[name.slice(0,2)];if(h)await p.setViewportSize({...old,height:h});let target=p.locator(selector).first();if(name.startsWith('03-'))target=p.locator('.crm-layer .crp-section').last();if(['10','13','14'].includes(name.slice(0,2)))target=p.locator('#cruiseRoomPage .crp-result');await target.waitFor({state:'visible'});await p.locator('.crm-toast').waitFor({state:'hidden',timeout:6000});await p.waitForTimeout(350);await target.screenshot({path:path.join(out,name+'.png')});if(h)await p.setViewportSize(old);evidence.screens.push(name);}
const click=(p,a)=>p.locator('[data-rm="'+a+'"]').last().click();
const state=p=>p.evaluate(()=>window.CaesarCruiseRooms.read());
async function close(p){await p.locator('.crm-layer [data-rm="close"]').first().click();}
(async()=>{fs.mkdirSync(out,{recursive:true});fs.mkdirSync(ev,{recursive:true});const b=await chromium.launch({channel:'chrome',headless:true});try{
const ctx=await b.newContext({viewport:{width:1400,height:1100},deviceScaleFactor:1});const p=await ctx.newPage();p.on('dialog',d=>d.accept());p.on('pageerror',e=>{throw e});
await p.goto(url('tour/schedules-detail.html'));await p.locator('[data-cf-room="G-SH-01"]').first().waitFor();
await snap(p,'01-本团报名名单','.detail-tabs-card');
assert.equal(await p.locator('#rosterRows tr').count(),4);evidence.checks.push('上海团默认4人2个同舱组');
await p.locator('[data-cf-person="CRP-06"]').click();await snap(p,'02-核对缺失资料','#rosterHandleDrawer .modal');
assert.match(await p.locator('#rosterHandleDrawer').innerText(),/赵明/);
await p.locator('#rosterHandleDrawer a').filter({hasText:'维护航次资料'}).click();
await p.locator('[data-field="passport"]').waitFor();
await p.locator('[data-field="passport"]').fill('TEST00006');await p.locator('[data-field="photo"]').selectOption('已齐');
await snap(p,'03-补齐客人资料','.crm-layer .crp-drawer');await click(p,'save-person');
assert.equal((await state(p)).people.find(x=>x.id==='CRP-06').passport,'TEST00006');
await p.goto(url('tour/schedules-detail.html'));
await p.locator('[data-cf-room="G-SH-01"]').first().click();
assert.equal(await p.locator('#cfRoomNumber').inputValue(),'9240');
assert.equal(await p.locator('#cfRoomNumber option[value="9232"]').evaluate(e=>e.disabled),true);
await p.locator('#cfRoomReason').fill('船方确认安排，家庭同住并满足无障碍需要');
await snap(p,'04-本团分房抽屉','#cfRoomDrawer .modal');await p.locator('#cfRoomSave').click();
await p.locator('[data-cf-room="G-SH-02"]').first().click();await p.locator('#cfRoomNumber').selectOption('10210');await p.locator('#cfRoomSave').click();
await p.locator('#cruiseRosterView').selectOption('cabins');await snap(p,'05-按舱房核对结果','#tab-roster');
let s=await state(p);assert.equal(s.groups.find(x=>x.id==='G-SH-01').room,'9240');assert.equal(s.groups.find(x=>x.id==='G-SH-02').room,'10210');assert.equal(s.groups.find(x=>x.id==='G-BJ-01').room,'9232');evidence.checks.push('单团分房同舱成员一致，上海2间已分，其他团不变');
await p.locator('[data-cf-room="G-SH-02"]').first().click();await p.locator('#cfRoomNumber').selectOption('');await p.locator('[data-cf-room-close]').last().click();assert.equal((await state(p)).groups.find(x=>x.id==='G-SH-02').room,'10210');evidence.checks.push('关闭未保存的调整不改变房号');
await p.goto(url('cruise/passenger-manifests.html'));await snap(p,'06-名单资料已齐','#cruiseRoomPage');
await click(p,'export');await snap(p,'07-导出名单确认范围','.crm-layer .crp-drawer');
const [dl]=await Promise.all([p.waitForEvent('download'),click(p,'download-manifest')]);await dl.saveAs(path.join(ev,'上海团-船方名单.xlsx'));
s=await state(p);assert.equal(s.exports.at(-1).count,4);assert.equal(s.exports.at(-1).missing,0);evidence.checks.push('导出真实XLSX，上海4人，资料缺口0');
await click(p,'submission');await p.locator('[data-field="submittedAt"]').fill('2026-11-05');await p.locator('[data-field="note"]').fill('示例：已通过船公司平台提交上海团名单');await snap(p,'08-登记提交结果','.crm-layer .crp-drawer');await click(p,'save-submission');
await p.locator('#cruiseRoomPage [data-tab="submitted"]').click();await click(p,'submission-detail');await click(p,'ship-result');await p.locator('[data-field="shipStatus"]').selectOption('船方已接收');await p.locator('[data-field="reference"]').fill('DEMO-SH-1105');await snap(p,'09-登记船方回执','.crm-layer .crp-drawer');await click(p,'save-ship-result');await close(p);await snap(p,'10-提交记录结果','#cruiseRoomPage');
evidence.checks.push('提交登记和船方结果分别办理，回执留档');
await p.goto(url('cruise/room-assignments.html'));await click(p,'import');await click(p,'import-next');await p.locator('[data-rm="import-edit"][data-id="3"]').click();await p.locator('[data-field="cabin"]').selectOption('BC');await click(p,'import-save');await snap(p,'11-房表核对与修正','.crm-layer .crp-drawer');await click(p,'import-next');await close(p);
assert.ok((await state(p)).rooms.some(x=>x.no==='10310'&&x.cabin==='BC'));
await p.goto(url('tour/schedules-detail.html'));await p.locator('[data-cf-room="G-SH-02"]').first().click();await p.locator('#cfRoomNumber').selectOption('10310');await p.locator('#cfRoomReason').fill('船方调整安排，由10210换至10310');await snap(p,'12-换房确认','#cfRoomDrawer .modal');await p.locator('#cfRoomSave').click();
await p.goto(url('cruise/passenger-manifests.html'));await p.locator('#cruiseRoomPage [data-tab="submitted"]').click();await snap(p,'13-换房后需补报','#cruiseRoomPage');assert.match(await p.locator('#cruiseRoomPage').innerText(),/需补报 2人/);evidence.checks.push('换房后旧提交保留原名单，并提示2人需补报');
// Complete a second version using the current whole Shanghai group, not the old submitted view.
await p.locator('#cruiseRoomPage [data-tab=""]').click();await click(p,'export');const [dl2]=await Promise.all([p.waitForEvent('download'),click(p,'download-manifest')]);await dl2.saveAs(path.join(ev,'上海团-换房后名单.xlsx'));await click(p,'submission');await p.locator('[data-field="submittedAt"]').fill('2026-11-06');await p.locator('[data-field="shipStatus"]').selectOption('船方已接收');await p.locator('[data-field="reference"]').fill('DEMO-SH-1106');await p.locator('[data-field="note"]').fill('示例：船方确认收到含10310新房号的上海团全量名单');await click(p,'save-submission');await p.locator('#cruiseRoomPage [data-tab="submitted"]').click();await snap(p,'14-新版本补报结果','#cruiseRoomPage');
s=await state(p);assert.equal(s.exports.length,2);assert.equal(s.submissions.length,2);assert.equal(s.exports[1].grid.flat().includes('10210'),true);assert.equal(s.exports[0].grid.flat().includes('10310'),true);evidence.checks.push('新版本再次导出、登记接收，旧版本不被覆盖');
// Scope regression uses an independent browser session so the handbook's main case remains coherent.
const c2=await b.newContext({viewport:{width:1400,height:900}}),p2=await c2.newPage();await p2.goto(url('cruise/room-assignments.html'));await click(p2,'suggest');let body=await p2.locator('.crm-layer .crp-body').innerText();assert.match(body,/上海同舱01/);assert.match(body,/上海同舱02/);assert.doesNotMatch(body,/北京同舱/);await snap(p2,'15-集中分房限定本团','.crm-layer .crp-drawer');await click(p2,'apply-suggestions');assert.equal((await state(p2)).groups.find(x=>x.id==='G-BJ-02').room,'');
await p2.locator('.table-more-toggle').click();await click(p2,'room-table');assert.match(await p2.locator('.crm-layer tr').filter({hasText:'9232'}).innerText(),/北京同舱01/);await snap(p2,'16-房表显示其他团占用','.crm-layer .crp-drawer');evidence.checks.push('筛选上海建议仅2组，确认后北京待分组不变，船方房表9232显示北京已占');
await c2.close();const c3=await b.newContext({viewport:{width:1400,height:900}}),p3=await c3.newPage();await p3.goto(url('cruise/room-assignments.html',new URLSearchParams({voyage:'HC-IDEAL-20261112'})));await click(p3,'suggest');assert.equal(await p3.locator('.crm-layer tbody tr').count(),3);evidence.checks.push('全航次入口仍建议3组');await c3.close();
evidence.state={groups:s.groups.filter(x=>x.voyage==='HC-IDEAL-20261112'),exports:s.exports.map(x=>({id:x.id,count:x.count,missing:x.missing})),submissions:s.submissions};fs.writeFileSync(path.join(ev,'样章浏览器核验.json'),JSON.stringify(evidence,null,2));console.log(JSON.stringify({passed:evidence.checks,screens:evidence.screens.length},null,2));
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
