// 在项目根目录运行，可传入构建副本的 file 或 HTTP 根地址。
const {chromium}=require(process.env.CAESAR_PLAYWRIGHT_PATH||'playwright');
const {pathToFileURL,fileURLToPath}=require('node:url');
const {existsSync}=require('node:fs');
const assert=require('node:assert/strict');
const base=process.argv[2]||pathToFileURL(process.cwd()+'/').href;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CAESAR_CHROME_PATH});
  try{
    const ctx=await browser.newContext({viewport:{width:1440,height:930},reducedMotion:'reduce'});
    const errors=[];
    ctx.on('page',p=>{
      p.setDefaultTimeout(6000);
      p.on('pageerror',error=>{errors.push(error.message);console.error(p.url(),error.message);});
    });
    // 文件直开不允许访问网络。测试构建副本时只允许指定的本地站点。
    await ctx.route(/^https?:/,route=>{
      const url=route.request().url();
      if(url.startsWith(base))return route.continue();
      errors.push('外部请求 '+url);
      return route.abort();
    });
    ctx.on('page',page=>page.on('framenavigated',frame=>{
      if(frame.url()!=='about:blank'&&!frame.url().startsWith(base))errors.push('外部导航 '+frame.url());
    }));
    const localLinks=async page=>{
      const urls=await page.locator('a[href],link[href],form[action],[src]').evaluateAll(nodes=>
        nodes.map(n=>n.href||n.src||n.action).filter(url=>!url.startsWith('data:image/')));
      for(const url of urls){
        assert.ok(url.startsWith(base),'非本地链接 '+url+' 来自 '+page.url());
        const file=fileURLToPath(new URL(url.slice(base.length),pathToFileURL(process.cwd()+'/')));
        assert.ok(existsSync(file),'文件不存在 '+file+' 来自 '+page.url());
      }
      assert.equal(await page.locator('iframe').count(),0);
    };
    const p=await ctx.newPage();
    const go=file=>p.goto(new URL(file,base).href);
    const click=s=>p.locator(s).first().click();
    const checkWidth=async()=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'页面横向溢出 '+p.url());
    await go('index.html');
    assert.equal(await p.locator('.portal-card').count(),7);
    await click('a[href="website/index.html"]');
    await p.waitForSelector('.web-slide');
    const columns=await p.evaluate(()=>CaissaWebsite.columns);
    assert.equal(Object.keys(columns).length,10);
    await localLinks(p);
    for(const [key,name] of Object.entries(columns)){
      await click('a[href="'+key+'.html"]');
      await p.waitForSelector('.web-column-hero');
      assert.equal(await p.innerText('h1'),name);
      await localLinks(p);
      await checkWidth();
      await click('.web-crumb a');
      await p.waitForSelector('.web-slide');
    }
    for(const origin of ['products.html','detail.html?id=mediterranean-cruise']){
      await go('website/'+origin);
      await localLinks(p);
      await click('#site-header a[href="exhibition.html"]');
      await p.waitForSelector('.web-column-hero');
      await click('#site-footer a[href="about.html"]');
      await p.waitForURL('**/about.html',{waitUntil:'load'});
    }
    await click('.web-hotline');
    assert.match(await p.innerText('#hotline'),/400 606 6666/);
    await click('#site-actions [data-chat]');
    await click('.web-questions button:nth-child(2)');
    await localLinks(p);
    await click('.web-answer a');
    await p.waitForSelector('.web-stores article');
    const stores=await p.evaluate(()=>CaissaWebsite.stores);
    assert.equal(await p.locator('.web-stores article').count(),stores.length);
    await p.selectOption('.web-store-search select','天津');
    assert.equal(await p.locator('.web-stores article').count(),stores.filter(s=>s.city==='天津').length);
    await p.fill('.web-store-search input','不存在的街道');
    await p.waitForSelector('.web-empty');
    await click('.web-empty a');
    await p.waitForSelector('.web-stores article');
    await p.fill('.web-store-search input','国贸店');
    await click('.web-store-search button');
    await p.waitForURL(url=>url.searchParams.get('q')==='国贸店',{waitUntil:'load'});
    assert.equal(await p.locator('.web-stores article').count(),1);
    await click('.web-stores a');
    await p.waitForSelector('#store-info h2');
    assert.match(await p.innerText('#store-info'),/国贸店/);
    await click('#store-info [data-chat]');
    assert.match(await p.innerText('.web-chat-info'),/国贸店/);
    await click('.web-questions button');
    assert.ok((await p.innerText('.web-messages')).includes(stores.find(s=>s.id==='guomao').address));
    await click('[data-close]');
    await go('website/stores.html?store=bad');
    assert.match(await p.innerText('#store-info'),/未找到/);
    await go('website/news.html');
    await click('.web-news');
    await p.waitForSelector('.web-product');
    assert.match(await p.innerText('h1'),/地中海/);
    await go('client/service.html');
    await localLinks(p);
    await click('.client-service-footer .secondary');
    await p.waitForSelector('#service-hotline');
    await go('website/index.html');
    console.log('本地导航、页脚、门店、动态、客服和热线通过');
    await click('.web-tiles [data-chat]');
    assert.match(await p.innerText('.web-chat-info'),/定制游/);
    await click('[data-close]');
    await click('.web-next');
    assert.match(await p.innerText('h1'),/地中海/);
    await click('.web-prev');
    await click('.web-themes button:last-child');
    assert.equal(await p.locator('.web-track a').first().innerText(),'亲子研学');
    await click('[data-group="2"]');
    assert.equal(await p.locator('#hot .web-card').count(),3);
    await p.selectOption('#stores select','天津');
    assert.equal(await p.locator('.web-stores article').count(),1);
    await click('#site-actions [data-mobile]');
    assert.match(await p.getAttribute('dialog a','href'),/client\/index.html$/);
    assert.equal(await p.innerText('.web-mobile-body p:last-child'),'打开小程序');
    assert.equal(await p.locator('.web-mobile-body .web-btn, .web-mobile-body button').count(),0);
    await click('[data-close]');
    await p.fill('[name="q"]','冰岛');
    await p.fill('[name=date]','2027-08-03');
    await click('.web-search button');
    await p.waitForSelector('.web-result-head');
    assert.equal(await p.locator('.web-card').count(),1,p.url());
    assert.match(await p.innerText('.web-card'),/53,999/);
    await click('.web-card');
    assert.match(await p.innerText('.web-price'),/53,999/);
    assert.ok(await p.locator('[data-day="2027-08-19"]').isDisabled());
    await click('.web-crumb a:last-of-type');
    assert.equal(await p.inputValue('[name=date]'),'2027-08-03');
    await p.fill('[name=q]','<img onerror=alert(1)>');
    await click('.web-filters button');
    await p.waitForSelector('.web-empty');
    await click('.web-empty a');
    await p.waitForSelector('.web-card');
    await localLinks(p);
    await p.selectOption('.web-result-head select','desc');
    assert.match(await p.locator('.web-card').first().innerText(),/北欧/);
    await p.selectOption('[name=price]','5000元以下');
    assert.ok(await p.locator('.web-card').count()>1);
    await click('.web-filters a');
    await p.waitForSelector('.web-card');
    const products=await p.evaluate(()=>CaissaCatalog.products);
    assert.equal(await p.locator('.web-card').count(),products.length);
    for(const type of new Set(products.map(i=>i.type))){
      await click('input[name=type][value="'+type+'"] + span');
      assert.equal(await p.locator('.web-card').count(),products.filter(x=>x.type===type).length);
    }
    for(const w of [320,390,768,1024,1440,1920]){
      await p.setViewportSize({width:w,height:850});
      for(const f of ['index.html','products.html','detail.html?id=mediterranean-cruise',...Object.keys(columns).map(k=>k+'.html')]){
        await go('website/'+f);await checkWidth();
      }
    }
    await p.setViewportSize({width:1440,height:900});
    // 一款产品的线路、舱型、日期必须共同决定价格和预订去向。
    const cruise='website/detail.html?id=mediterranean-cruise&schedule=2027-09-06';
    const selected=key=>p.locator('[data-'+key+'][aria-pressed=true]').getAttribute('data-'+key);
    await go(cruise);
    assert.equal(await selected('route'),'CR-A');
    assert.equal(await selected('cabin'),'balcony');
    assert.equal(await p.innerText('.web-price strong'),'¥17,999');
    assert.equal(await p.locator('[data-cabin]').count(),4);
    assert.ok(await p.isDisabled('[data-cabin=inside]'));
    await click('[data-cabin=ocean]');
    assert.equal(await p.innerText('.web-price strong'),'¥15,999');
    assert.match(await p.innerText('#fees'),/双人海景舱/);
    await p.reload();
    assert.equal(await selected('cabin'),'ocean');
    await click('[data-route=CR-B]');
    await click('[data-route=CR-A]');
    assert.equal(await selected('cabin'),'ocean');
    assert.equal(await selected('day'),'2027-09-06');
    await click('[data-day="2027-08-16"]');
    assert.equal(await selected('cabin'),'balcony');
    assert.match(await p.innerText('.web-unavailable'),/原舱型/);
    await click('[data-route=CR-B]');
    assert.equal(await selected('day'),'2027-09-20');
    assert.equal(await selected('cabin'),'suite');
    assert.ok(await p.isDisabled('[data-day="2027-10-18"]'));
    assert.equal(await p.locator('[data-cabin]').count(),3);
    assert.match(await p.innerText('#route'),/圣托里尼/);
    assert.match(await p.innerText('#notice'),/雅典登船/);
    await click('[data-day="2027-10-04"]');
    await click('[data-cabin=balcony]');
    assert.equal(await p.innerText('.web-price strong'),'¥22,800');
    await click('.web-book [data-chat]');
    assert.match(await p.innerText('.web-chat-info'),/地中海东线.*双人阳台舱.*2027-10-04/);
    await click('.web-questions button');
    assert.match(await p.innerText('.web-messages'),/22,800/);
    await click('[data-close]');
    await click('.web-sections [data-mobile]');
    assert.match(await p.innerText('.web-mobile-body'),/地中海东线.*双人阳台舱.*22,800/);
    const booking=new URL(await p.getAttribute('dialog a','href'),p.url());
    assert.equal(booking.searchParams.get('cabin'),'balcony');
    assert.equal(booking.searchParams.get('route'),'CR-B');
    assert.equal(booking.searchParams.get('schedule'),'2027-10-04');
    const [mobile]=await Promise.all([ctx.waitForEvent('page'),click('dialog a img')]);
    await mobile.setViewportSize({width:390,height:844});
    await mobile.waitForLoadState('load');
    assert.match(await mobile.innerText('.client-detail-timeline'),/圣托里尼/);
    await mobile.click('.client-detail-primary');
    assert.equal(await mobile.getAttribute('.client-website-lines .active','data-route'),'CR-B');
    assert.ok(await mobile.isDisabled('[data-cabin=ocean]'));
    assert.equal(await mobile.innerText('.client-booking-footer strong'),'¥45,600');
    await mobile.click('[data-route=CR-A]');
    assert.match(await mobile.innerText('.client-detail-qa'),/巴塞罗那/);
    await mobile.click('[data-route=CR-B]');
    await mobile.click('[data-cabin=ocean]');
    assert.equal(await mobile.innerText('.client-booking-footer strong'),'¥37,600');
    const advance=async(selector,file)=>{
      await mobile.click(selector);
      await mobile.waitForURL(url=>url.pathname.endsWith('/'+file+'.html'),{waitUntil:'domcontentloaded'});
    };
    await advance('.client-booking-footer a','booking-travelers');
    assert.match(await mobile.innerText('.client-order-summary p'),/09-20.*东线.*双人海景舱.*雅典/);
    await advance('.client-order-footer a','booking-addons');
    await advance('.client-order-footer a','booking-confirm');
    assert.match(await mobile.innerText('.client-confirm-grid'),/地中海东线/);
    assert.equal(await mobile.innerText('.client-order-footer strong'),'¥37,600');
    await advance('.client-order-footer a','booking-pay');
    assert.match(await mobile.innerText('.client-pay-amount-card p'),/地中海东线.*双人海景舱/);
    await advance('.client-pay-footer a','booking-success');
    await advance('.client-success-footer a:last-child','order-detail');
    assert.match(await mobile.innerText('.client-order-detail-product p'),/09-20.*东线.*双人海景舱.*雅典/);
    await mobile.close();
    await go('client/product-detail.html?from=website&id=mediterranean-cruise&route=CR-B&cabin=ocean&schedule=2027-10-04');
    assert.equal(await p.locator('.client-booking-footer').count(),0);
    await go('website/products.html?type=邮轮&city=雅典&date=2027-10-04&q=圣托里尼');
    assert.equal(await p.locator('.web-card').count(),1);
    assert.match(await p.innerText('.web-card'),/22,800/);
    await click('.web-card');
    await p.waitForSelector('.web-lines');
    assert.equal(await selected('route'),'CR-B');
    assert.equal(await selected('day'),'2027-10-04');
    assert.equal(await selected('cabin'),'balcony');
    await click('.web-crumb a:last-of-type');
    assert.equal(await p.inputValue('[name=city]'),'雅典');
    await p.selectOption('[name=city]','巴塞罗那');
    await p.waitForSelector('.web-empty');
    for(const [id,date,route,price,stop] of [
      ['silk-express','2027-06-12','TR-B','¥20,800','天山天池'],
      ['nordic-iceland','2027-08-03','NO-B','¥56,999','冰河湖']
    ]){
      await go('website/detail.html?id='+id+'&schedule='+date);
      await click('[data-route="'+route+'"]');
      assert.equal(await selected('day'),date);
      assert.equal(await p.innerText('.web-price strong'),price);
      assert.ok((await p.innerText('#route')).includes(stop));
      await click('.web-book [data-mobile]');
      assert.equal(new URL(await p.getAttribute('dialog a','href'),p.url()).searchParams.get('route'),route);
    }
    console.log('多线路、舱型、不可售、查询返回、咨询和小程序改选下单通过');
    const checked=new Set();
    for(const product of products){
      await go('website/detail.html?id='+product.id);
      const slot=product.dates.filter(d=>d.left).at(-1);
      assert.equal(await p.innerText('h1'),product.name);
      await localLinks(p);
      if(!slot){
        assert.equal(await p.locator('.web-book [data-mobile]').count(),0);
        await click('.web-book [data-chat]');
        await click('.web-questions button:last-child');
        assert.ok((await p.innerText('.web-messages')).includes(product.notice));
        continue;
      }
      await click('[data-day="'+slot.date+'"]');
      if(!checked.has(product.type)){
        await click('.web-book [data-chat]');
        await localLinks(p);
        await click('.web-questions button:last-child');
        assert.ok((await p.innerText('.web-messages')).includes(slot.date));
        await p.fill('.web-chat-form input','费用包含什么？');
        await p.press('.web-chat-form input','Enter');
        assert.ok((await p.innerText('.web-messages')).includes(product.included));
        assert.equal(await p.locator('.web-question').count(),2);
        assert.ok((await p.innerText('.web-chat-info')).includes(slot.date));
        await click('[data-close]');
      }
      await click('.web-book [data-mobile]');
      assert.equal(await p.innerText('.web-mobile-body p:last-child'),'打开小程序预订');
      assert.equal(await p.locator('.web-mobile-body .web-btn, .web-mobile-body button').count(),0);
      assert.ok(await p.locator('dialog img').evaluate(img=>img.naturalWidth>100));
      const href=new URL(await p.getAttribute('dialog a','href'),p.url());
      assert.ok(href.href.startsWith(base+'client/product-detail.html?'));
      assert.equal(href.searchParams.get('id'),product.id);
      assert.equal(href.searchParams.get('schedule'),slot.date);
      const [m]=await Promise.all([ctx.waitForEvent('page'),click('dialog a img')]);
      await m.setViewportSize({width:390,height:844});
      await m.waitForLoadState('load');
      assert.equal(await m.innerText('h1'),product.name);
      assert.ok((await m.innerText('.client-detail-price-row')).includes(slot.date));
      await m.click('.client-detail-primary');
      assert.equal(await m.getAttribute('.client-booking-date-grid .active','data-date'),slot.date);
      await m.click('.client-booking-footer a');
      await m.waitForURL('**/booking-travelers.html?**',{waitUntil:'domcontentloaded'});
      assert.equal(await m.innerText('.client-order-summary h2'),product.name);
      const expected='¥'+(slot.price*(product.unit==='单'?1:2)).toLocaleString('zh-CN');
      assert.equal(await m.innerText('.client-order-footer strong'),expected);
      if(!checked.has(product.type)||product.unit==='单'){
        await m.click('.client-order-footer a');
        await m.waitForURL('**/booking-addons.html?**',{waitUntil:'domcontentloaded'});
        assert.equal(await m.innerText('.client-order-footer strong'),expected);
        await m.click('.client-order-footer a');
        await m.waitForURL('**/booking-confirm.html?**',{waitUntil:'domcontentloaded'});
        assert.equal(await m.innerText('.client-confirm-hero h2'),product.name);
        assert.equal(await m.innerText('.client-order-footer strong'),expected);
        await m.click('.client-order-footer a');
        await m.waitForURL('**/booking-pay.html?**',{waitUntil:'domcontentloaded'});
        assert.ok((await m.innerText('.client-pay-amount-card p')).includes(product.name));
        await m.click('.client-pay-footer a');
        await m.waitForURL('**/booking-success.html?**',{waitUntil:'domcontentloaded'});
        assert.equal(await m.innerText('.client-success-product h2'),product.name);
        await m.click('.client-success-footer a:last-child');
        await m.waitForURL('**/order-detail.html?**',{waitUntil:'domcontentloaded'});
        assert.equal(await m.innerText('.client-order-detail-product h2'),product.name);
        assert.ok((await m.innerText('.client-order-detail-product p')).includes(slot.date));
        checked.add(product.type);
      }
      await m.close();
      console.log('通过',product.name,slot.date,expected);
    }
    await go('website/detail.html?id=nordic-iceland&schedule=2027-08-19');
    await p.waitForSelector('.web-unavailable');
    await click('[data-day="2027-08-03"]');
    await click('.web-book [data-mobile]');
    assert.equal(await p.locator('dialog a').evaluate(a=>a.href),base+'client/product-detail.html?from=website&id=nordic-iceland&schedule=2027-08-03&route=NO-A');
    await go('client/product-detail.html?from=website&id=kansai&schedule=2027-03-21');
    await click('.client-detail-primary');
    await click('.client-booking-date-grid [data-date="2027-04-02"]');
    await click('[aria-label="减少人数"]');
    await click('.client-booking-footer a');
    await p.waitForURL('**/booking-travelers.html?**',{waitUntil:'domcontentloaded'});
    assert.equal(await p.locator('.client-traveler-card').count(),1);
    await click('.client-order-footer a');
    await click('[aria-label="升级安心保障"]');
    await click('.client-addon-chip-grid button:nth-child(2)');
    await click('.client-order-footer a');
    await p.waitForURL('**/booking-confirm.html?**',{waitUntil:'domcontentloaded'});
    assert.equal(await p.innerText('.client-order-footer strong'),'¥11,559');
    await click('[aria-label="返回附加服务"]');
    await p.waitForURL('**/booking-addons.html?**',{waitUntil:'domcontentloaded'});
    assert.equal(await p.innerText('.client-order-footer strong'),'¥11,559');
    await go('website/detail.html?id=bad');
    await p.waitForSelector('.web-empty');
    await go('client/product-detail.html?from=website&id=nordic-iceland&schedule=2027-08-19');
    assert.equal(await p.locator('.client-booking-footer').count(),0);
    await go('client/product-detail.html?id=nordic-iceland');
    assert.match(await p.innerText('h1'),/北欧/);
    assert.deepEqual(errors,[]);
    console.log('未检测到外部请求或外部跳转');
    console.log('门户、官网、产品和小程序通过',products.length,'个产品',checked.size,'类下单');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
