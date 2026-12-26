/* Responsive regression: real Tailwind stylesheet, actual repo snapshot and Chromium touch viewports. */
const { chromium }=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const repo=path.resolve(__dirname,"..");
const base=process.env.MARKETS_TEST_URL||"http://127.0.0.1:8765/";
const tailwindPath=process.env.MARKETS_TAILWIND_PATH;
const out=process.env.MARKETS_SCREENSHOT_DIR||"/tmp/markets-mobile-regression";
const primary=["today","markets","intelligence","ipo","research"];
const secondary=["briefing","explore","advisory","economy","library","calendar","archive","dashboard"];
const all=[...primary,...secondary];
const widthTests=[{width:320,height:568},{width:375,height:667},{width:390,height:844},{width:430,height:932},{width:844,height:390}];
const safeName=s=>s.replace(/[^a-zA-Z0-9_-]/g,"-");
fs.mkdirSync(out,{recursive:true});
async function bounds(frame,label,expectedWidth,expectedHeight){
  const state=await frame.evaluate(()=>{
    const root=document.documentElement;
    const b=document.querySelector("#v6-mobile").getBoundingClientRect();
    const buttons=[...document.querySelectorAll("#v6-mobile>button")].map(x=>{const r=x.getBoundingClientRect();return {w:r.width,h:r.height,left:r.left,right:r.right};});
    const directory=[...document.querySelectorAll("#market-sidebar #v3-nav button")].map(x=>{const r=x.getBoundingClientRect();return {w:r.width,h:r.height,left:r.left,right:r.right};});
    const visible=[...document.querySelectorAll("#market-main > *")].filter(x=>getComputedStyle(x).display!=="none").map(x=>({id:x.id,scroll:x.scrollWidth,client:x.clientWidth,bounds:x.getBoundingClientRect().toJSON()}));
    return {scroll:root.scrollWidth,client:root.clientWidth,width:innerWidth,height:innerHeight,nav:b.toJSON(),buttons,directory,visible};
  });
  assert.equal(state.width,expectedWidth,label+" viewport width");
  assert.ok(state.scroll<=state.client+2,label+" root overflows: "+JSON.stringify(state));
  assert.ok(state.nav.bottom<=state.height+2&&state.nav.top>=0,label+" dock positioning");
  for(const b of state.buttons)assert.ok(b.w>=44&&b.h>=44&&b.left>=-1&&b.right<=state.width+1,label+" invalid touch target "+JSON.stringify(b));
  for(const b of state.directory)assert.ok(b.w>=44&&b.h>=44&&b.left>=-1&&b.right<=state.width+1,label+" invalid directory target "+JSON.stringify(b));
  for(const s of state.visible)assert.ok(s.bounds.left>=-1&&s.bounds.right<=state.width+1,label+" section crosses viewport: "+s.id);
  if(expectedHeight)assert.equal(state.height,expectedHeight,label+" viewport height");
}
async function readableTheme(f,dark){
  const colors=await f.locator("body").evaluate(b=>({dark:document.documentElement.classList.contains("dark"),bg:getComputedStyle(b).backgroundColor,fg:getComputedStyle(b).color}));
  assert.equal(colors.dark,dark,"theme state");
  function luminance(css){const rgb=css.match(/[\d.]+/g).slice(0,3).map(x=>Number(x)/255).map(x=>x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4));return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];}
  const bg=luminance(colors.bg),fg=luminance(colors.fg);
  assert.ok((Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05)>=4.5,"theme text contrast "+JSON.stringify(colors));
  assert.ok(dark?bg<fg:bg>fg,"theme palette polarity "+JSON.stringify(colors));
}
async function go(f,route){
  if(primary.includes(route)){await f.locator('#v6-mobile>[data-page-link="'+route+'"]').click();}
  else{await f.locator('#v3-nav [data-page="'+route+'"]').click();}
  assert.equal(await f.locator("#market-main").getAttribute("data-page"),route);
  assert.equal(await f.locator('#v3-nav [data-page="'+route+'"]').getAttribute("aria-current"),"page");
}
async function ready(f){
  await f.locator("html.v6-mobile-ready").waitFor({state:"attached"});
  await f.locator("#v6-editions .v6-five").waitFor({state:"attached",timeout:45000});
  // Verify Tailwind is really present; do not hide layout bugs with an empty stub.
  assert.equal(await f.locator("body>header").evaluate(x=>getComputedStyle(x).position),"sticky");
}
async function assets(page,embed=false){
  if(tailwindPath)await page.route("https://cdn.tailwindcss.com/**",r=>r.fulfill({path:tailwindPath,contentType:"application/javascript"}));
  if(embed){
    // Exercise the real iframe bridge at its allowed parent origin, not a forged class.
    await page.route("https://www.aaandadvisory.works/markets-test-fixture",r=>r.fulfill({contentType:"text/html",body:'<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>*{box-sizing:border-box}body{margin:0;height:100dvh;display:flex;flex-direction:column}header{height:54px;flex:none}main{flex:1;min-height:0;position:relative}iframe{position:absolute;inset:0;border:0;width:100%;height:100%}</style><header>AA Advisory</header><main><iframe id="markets" title="Markets dashboard" src="https://caabhiii22.github.io/market-news/?embed=aaadvisory&theme=light" sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-popups allow-popups-to-escape-sandbox" referrerpolicy="strict-origin-when-cross-origin"></iframe></main></html>'}));
    await page.route("https://caabhiii22.github.io/market-news/**",async r=>{
      const relative=decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/market-news\//,""))||"index.html";
      const target=path.resolve(repo,relative);
      if(!target.startsWith(repo+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile())return r.fulfill({status:404,body:"Not found"});
      const type={".html":"text/html",".css":"text/css",".js":"application/javascript",".json":"application/json",".wav":"audio/wav"}[path.extname(target)];
      await r.fulfill({path:target,contentType:type||"application/octet-stream"});
    });
  }
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.MARKETS_CHROMIUM_PATH||undefined,headless:true,args:["--no-sandbox"]});
 try{
  for(const viewport of widthTests){
    const c=await browser.newContext({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:1,colorScheme:"dark"});
    const p=await c.newPage();const errors=[];p.on("pageerror",e=>errors.push(e.message));await assets(p);
    const label=viewport.width+"x"+viewport.height;
    try{
      await p.goto(base,{waitUntil:"domcontentloaded",timeout:60000});await ready(p);
      assert.ok(await p.locator("#v6-mobile").isVisible(),label+" no dock");assert.ok(await p.locator("#market-sidebar #v3-nav").isVisible(),label+" section directory unavailable");
      assert.equal(await p.locator("#v6-mobile>button").count(),5);
      assert.ok(await p.locator("#v3-today [data-v8=pdf]").isVisible());
      assert.ok(await p.locator(".v82-story").count()>0);
      assert.equal(await p.locator("#v81-more,#v81-daily-details,#v81-extra,#v6-more").count(),0);
      assert.equal(await p.locator("#v3-nav button").count(),13);
      for(const b of await p.locator("#v3-nav button").all())assert.ok(await b.isVisible(), "Every section must be visible");
      assert.ok(await p.locator("#v3-nav [data-page=briefing]").isVisible());
      await go(p,"briefing");
      assert.ok(await p.locator("#v6-editions .v6-five").isVisible());
      assert.ok(await p.locator("#v82-report-tools [data-v8=pdf]").isVisible());
      await go(p,"today");
      await bounds(p,label+" today",viewport.width,viewport.height);
      for(const route of all.slice(1)){
        await go(p,route);await bounds(p,label+" "+route,viewport.width,viewport.height);
        if(route==="markets"){assert.ok(await p.locator("#v82-market-radar").isVisible());assert.ok(await p.locator("#v82-market-mood").isVisible());}
        if(route==="intelligence")assert.ok(await p.locator("#v82-news-radar").isVisible());
        if(route==="ipo")assert.ok(await p.locator("#v8-ipo").isVisible());
        if(route==="ipo"){
          await p.locator(".ipo-table").waitFor();
          if(viewport.width<=600&&await p.locator(".ipo-card-row").count()){
            assert.equal(await p.locator(".ipo-card-row").first().evaluate(x=>getComputedStyle(x).display),"grid");
            await p.locator(".ipo-company").first().click();
            await p.locator("#detail-drawer:not([inert])").waitFor();await p.locator("#drawer-close").click();
            assert.ok(await p.locator("#detail-drawer").evaluate(x=>x.inert));
          }
        }
      }
      await go(p,"library");
      await p.locator("#v6-library-query").fill("inflation");
      assert.ok((await p.locator("#v6-library-results").innerText()).includes("Inflation"));
      await p.locator("[data-v6-lesson]").first().click();await p.locator("#v6-reader[open]").waitFor();
      await p.locator("[data-v6-close]").click();
      await p.locator("#spotlight-btn").click();await p.locator("#search").fill("nifty");await p.locator("#spotlight-close").click();
      assert.ok(await p.locator("#v3-nav [data-page=archive]").isVisible());
      await go(p,"today");await p.waitForTimeout(750);await readableTheme(p,true);
      await p.screenshot({path:path.join(out,safeName(label)+"-dark.png")});
      await p.locator("#theme-toggle").click();await readableTheme(p,false);await bounds(p,label+" light",viewport.width,viewport.height);
      await p.waitForTimeout(750);
      await p.screenshot({path:path.join(out,safeName(label)+"-light.png")});
      assert.deepEqual(errors,[],label+" page errors");
      console.log("PASS",label,"all routes, touch navigation, dialogs, theme");
    }catch(e){await p.screenshot({path:path.join(out,safeName(label)+"-failure.png")}).catch(()=>{});throw e;}finally{await c.close();}
  }
  // Mobile shell and actual iframe viewport (parent's header occupies 54px).
  const c=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const p=await c.newPage();const errors=[];p.on("pageerror",e=>errors.push(e.message));await assets(p,true);
  await p.goto("https://www.aaandadvisory.works/markets-test-fixture",{waitUntil:"domcontentloaded"});
  const f=await (await p.locator("#markets").elementHandle()).contentFrame();await ready(f);
  assert.ok(await f.locator("html.aa-embedded").count(),"first-party embed mode missing");
  assert.ok(await f.locator("#v6-mobile-heading").isVisible());assert.ok(await f.locator("#v3-nav").isVisible());
  for(const route of ["economy","library","ipo","today"]){await go(f,route);await bounds(f,"embedded "+route,390,790);}
  await p.waitForTimeout(750);await readableTheme(f,false);await p.screenshot({path:path.join(out,"embedded-390.png")});
  assert.deepEqual(errors,[],"embedded page errors");await c.close();
  const tablet=await browser.newPage({viewport:{width:768,height:1024},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  await assets(tablet);await tablet.goto(base,{waitUntil:"domcontentloaded"});await tablet.locator("#v6-editions .v6-five").waitFor({state:"attached"});
  assert.ok(await tablet.locator("#v3-nav").isVisible());assert.ok(!(await tablet.locator("#v6-mobile").isVisible()));
  for(const route of ["markets","economy","library","ipo"]){
    await tablet.locator('#v3-nav [data-page="'+route+'"]').click();
    assert.ok(await tablet.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+2),"tablet overflow "+route);
  }
  await tablet.waitForTimeout(750);await tablet.screenshot({path:path.join(out,"tablet-768.png")});await tablet.close();
  const d=await browser.newPage({viewport:{width:1440,height:900}});await assets(d);
  await d.goto(base,{waitUntil:"domcontentloaded"});await d.locator("#v6-editions .v6-five").waitFor({state:"attached"});
  assert.ok(await d.locator("#v3-nav").isVisible());assert.ok(!(await d.locator("#v6-mobile").isVisible()));
  await d.locator('#v3-nav [data-page="ipo"]').click();await d.locator(".ipo-table").waitFor();
  if(await d.locator(".ipo-card-row").count())assert.equal(await d.locator(".ipo-card-row").first().evaluate(x=>getComputedStyle(x).display),"table-row");
  await d.close();console.log("PASS first-party embedded and desktop fallback");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
