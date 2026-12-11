const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');

const root = path.resolve(__dirname,'..');
const base = process.env.CRUISE_ITINERARY_URL || pathToFileURL(root + '/').href;
const JSZip = require('../shared/vendor/jszip-3.10.1.min.js');
const wordType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const fields = [
  '地中海海陆五天','始发地：上海','目的地：地中海','航程天数：3','行程天数：5','晚数：4',
  '上船港：巴塞罗那港','下船港：奇维塔韦基亚港','D1 陆地 入住酒店',
  'D2 巴塞罗那港 登船 18:00 启航','D3 马赛港自由活动','D4 奇维塔韦基亚港 离船换车','D5 陆地 返程'
];

(async()=>{
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const template = await JSZip.loadAsync(fs.readFileSync(path.join(root,'shared/assets/邮轮行程填写模板.docx')));
    const documentPath = 'word/document.xml';
    const old = await template.file(documentPath).async('string');
    const body = fields.map(line=>'<w:p><w:r><w:t>'+line+'</w:t></w:r></w:p>').join('');
    template.file(documentPath,old.replace(/<w:body>[\s\S]*?<\/w:body>/,'<w:body>'+body+'</w:body>'));
    const word = await template.generateAsync({type:'nodebuffer'});
    const printer = await browser.newPage();
    await printer.setContent('<meta charset="utf-8"><article style="font:15pt sans-serif">'+fields.map(line=>'<p>'+line+'</p>').join('')+'</article>');
    const pdf = await printer.pdf();
    await printer.setContent('<div style="width:200px;height:120px;background:#555"></div>');
    const imageOnly = await printer.pdf({printBackground:true});
    await printer.close();

    const page = await browser.newPage({acceptDownloads:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(7000);
    const cruiseEditor='merchant/product/product-self-edit.html?type=cruise&mode=create';
    for (const [name,mimeType,buffer] of [['典型海陆线路.docx',wordType,word],['销售行程.pdf','application/pdf',pdf]]) {
      await page.goto(base+cruiseEditor);
      await page.locator('[data-route-step]').nth(1).click();
      const input=page.locator('#lineCruisePdf');
      await input.setInputFiles({name,mimeType,buffer});
      const drawer=page.locator('#cruiseItineraryImport.show');
      await drawer.waitFor();
      const summary=await drawer.innerText();
      assert.match(summary,/上海/);
      assert.match(summary,/巴塞罗那港/);
      assert.match(summary,/奇维塔韦基亚港/);
      assert.equal(await drawer.locator('ol li').count(),5);
      await drawer.locator('[data-itinerary-apply]').click();
      for (const [id,value] of [['sailingDays','3'],['durationDays','5'],['durationNights','4'],['lineBoardingPort','barcelona'],['lineDisembarkPort','rome']]) {
        assert.equal(await page.locator('#'+id).inputValue(),value);
      }
      assert.equal(await page.locator('#lineItinerarySection .route-day-card').count(),5);
      console.log('✓ '+name+'识别并回填独立时长、港口、逐日行程');
    }
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('link',{name:'下载 Word 模板',exact:true}).click();
    const download=await downloadPromise;
    assert.equal(download.suggestedFilename(),'邮轮行程填写模板.docx');
    assert.ok(await JSZip.loadAsync(fs.readFileSync(await download.path())));
    console.log('✓ 原行程区可下载真实 Word 模板');

    await page.goto(base+cruiseEditor);
    await page.locator('[data-route-step]').nth(1).click();
    await page.locator('#lineCruisePdf').setInputFiles({name:'坏文件.pdf',mimeType:'application/pdf',buffer:Buffer.from('invalid')});
    await page.waitForFunction(()=>document.querySelector('[data-itinerary-status]').textContent==='未能识别文件，可继续手工维护。');
    assert.equal(await page.locator('#cruiseItineraryImport.show').count(),0);
    console.log('✓ 失效文件给出真实结果');
    await page.locator('#lineCruisePdf').setInputFiles({name:'无文本页.pdf',mimeType:'application/pdf',buffer:imageOnly});
    await page.waitForFunction(()=>document.querySelector('[data-itinerary-status]').textContent.includes('没有可识别的文字'));
    assert.equal(await page.locator('#cruiseItineraryImport.show').count(),0);
    console.log('✓ 无文本页提示换用可读取的行程文档');
    await page.goto(base+'merchant/product/product-self-edit.html?type=train&mode=create');
    assert.equal(await page.locator('[data-itinerary-status]').count(),0);
    console.log('✓ 专列无邮轮导入入口');
    const aiPage=await browser.newPage();
    aiPage.on('pageerror',error=>errors.push(error.message));
    await aiPage.addInitScript(()=>{
      Object.defineProperty(window,'LanguageModel',{configurable:true,value:{
        availability:async()=> 'available',
        create:async()=>({
          prompt:async(text,options)=>{
            if (!text.includes('马赛港') || options.responseConstraint.properties.itineraryDays.type!=='integer') throw Error('未传入正文或字段');
            return JSON.stringify({outline:'海陆联运行程'});
          },
          destroy(){}
        })
      }});
    });
    await aiPage.goto(base+cruiseEditor);
    await aiPage.locator('[data-route-step]').nth(1).click();
    await aiPage.locator('#lineCruisePdf').setInputFiles({name:'本机识别接口.docx',mimeType:wordType,buffer:word});
    const aiDrawer=aiPage.locator('#cruiseItineraryImport.show');
    await aiDrawer.waitFor();
    assert.match(await aiDrawer.innerText(),/本机 AI 识别[\s\S]*海陆联运行程/);
    console.log('✓ 结构化本机识别接口契约（替身模型）');
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
