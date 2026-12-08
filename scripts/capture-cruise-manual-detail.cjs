const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url');
const root=path.resolve(__dirname,'..');
(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true}),p=await b.newPage({viewport:{width:1400,height:680}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));await p.route(/^https?:/,r=>r.abort());
  await p.goto(pathToFileURL(path.join(root,'merchant/tour/schedules-detail.html')).href+'?type=cruise&scheduleNo=CZ20261112002&voyage=HC-IDEAL-20261112&cruiseProduct=SH&tab=visa');
  await p.locator('#tab-visa').evaluate(e=>e.scrollIntoView({block:'start'}));
  await p.mouse.move(1000,400);await p.mouse.wheel(0,-100);await p.waitForTimeout(600);
  await p.screenshot({path:path.join(root,'docs/邮轮操作手册/截图/全书/C7-签证.png'),clip:{x:255,y:90,width:1145,height:570}});
  fs.writeFileSync(path.join(root,'docs/邮轮操作手册/核验/章节/签证配图补核.json'),JSON.stringify({checks:['本团签证进度操作区域'],errors},null,2));
  await b.close();if(errors.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
