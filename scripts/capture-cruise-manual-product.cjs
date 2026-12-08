const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url');
const root=path.resolve(__dirname,'..'),out=path.join(root,'docs/邮轮操作手册/截图/全书');
(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true});
  const p=await b.newPage({viewport:{width:1400,height:650}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route(/^https?:/,r=>r.abort());
  await p.goto(pathToFileURL(path.join(root,'merchant/product/product-self-edit.html')).href+'?type=cruise&mode=edit');
  for(const [idx,name] of [[0,'C3-产品编辑'],[1,'C3-线路方案']]){
    await p.locator('[data-route-step]').nth(idx).click();
    await p.locator('[data-route-panel].active').evaluate(e=>e.scrollIntoView({block:'start'}));
    await p.mouse.move(900,400);await p.mouse.wheel(0,-105);await p.waitForTimeout(500);
    await p.screenshot({path:path.join(out,name+'.png'),clip:{x:255,y:90,width:1145,height:560}});
  }
  fs.writeFileSync(path.join(root,'docs/邮轮操作手册/核验/章节/产品配图补核.json'),JSON.stringify({checks:['产品基础表单','产品线路方案表单'],errors},null,2));
  await b.close();if(errors.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
