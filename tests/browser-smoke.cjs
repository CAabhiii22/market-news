/* Real browser smoke test, run with Playwright and a local HTTP server. */
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const base=process.env.MARKETS_TEST_URL||"http://127.0.0.1:8765";
const snapshot=JSON.parse(fs.readFileSync(path.join(__dirname,"..","data","news.json"),"utf8"));
(async()=>{
  const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
    const errors=[];page.on("pageerror",error=>errors.push(error.message));
    await page.goto(base,{waitUntil:"domcontentloaded",timeout:60000});
    await page.waitForSelector("#v2-chart-render svg",{timeout:30000});
    assert.ok(await page.locator("#index-cards>div").count()>0);
    const view=async n=>{await page.locator('#v2-nav [data-view="'+n+'"]').click();await page.locator("#v2-panel").waitFor();};
    await page.screenshot({path:"/tmp/markets-desktop.png"});
    for(const v of ["screener","heatmap","rotation","correlation","portfolio","history","alerts","chart"]){await view(v);assert.ok((await page.locator("#v2-panel").innerText()).length>0,v);}
    await page.locator("#v2-chart-render svg").focus();await page.keyboard.press("ArrowLeft");
    await page.locator("[data-act=fullscreen]").click();await page.locator("dialog").waitFor();await page.locator('dialog button[aria-label="Close dialog"]').click();
    await page.locator("#v2-chart-render svg").waitFor();
    if(snapshot.articles.length){
      await page.locator("[data-save-news]").first().click();
      await page.locator("[data-cat=Saved]").click();assert.equal(await page.locator("#news-list article").count(),1);
      await page.locator("[data-save-news]").first().click();assert.equal(await page.locator("#saved-count").innerText(),"0");
      await page.locator("[data-cat=All]").click();
    }
    const stocks=Object.values(snapshot.stock_quotes);
    if(stocks.length){
      await view("screener");await page.locator("#v2-sq").fill(stocks[0].label);assert.ok((await page.locator("#v2-screen-results").innerText()).includes(stocks[0].label));
      await view("portfolio");await page.locator("#v2-holding-symbol").selectOption(stocks[0].symbol);await page.locator("[name=qty]").fill("10");await page.locator("[name=cost]").fill("200");await page.locator("#v2-holding-form button[type=submit]").click();assert.equal(await page.locator("[data-remove-holding]").count(),1);
      await view("alerts");await page.locator("[name=threshold]").fill("100");await page.locator("#v2-alert-form button").click();assert.equal(await page.locator("[data-remove-alert]").count(),1);
    }
    await page.locator("#spotlight-btn").click();await page.locator("#search").fill("screen");assert.ok(await page.locator("#v2-command-results button").count());await page.keyboard.press("Escape");
    await view("chart");await page.locator("#theme-toggle").click();assert.ok(await page.locator("html").evaluate(e=>!e.classList.contains("dark")));await page.locator("#theme-toggle").click();
    await page.setViewportSize({width:390,height:844});await page.locator("#research-workspace").scrollIntoViewIfNeeded();await page.screenshot({path:"/tmp/markets-mobile.png"});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"mobile page overflows");
    // Explicitly synthetic, date-aligned fixture for next-generation functionality.
    const v2=structuredClone(snapshot);v2.schema_version=2;v2.audio_available=false;
    for(const q of [...v2.indices,...v2.indices_global,...v2.sectors,...Object.values(v2.stock_quotes)]){
      const closes=q.spark_3m||[];q.history=closes.map((close,i)=>({date:new Date(Date.UTC(2026,8,1+i)).toISOString().slice(0,10),close}));q.quote_date=q.history.at(-1)?.date;
    }
    await page.route("**/data/news.json?*",route=>route.fulfill({json:v2}));
    await page.reload({waitUntil:"domcontentloaded"});await page.waitForSelector("#v2-chart-render svg");await view("correlation");
    assert.ok(await page.locator("#v2-corr-tf").isEnabled());await page.locator("[data-pair]").nth(1).click();assert.ok(await page.locator("#v2-corr-pair svg").count());
    await page.locator("[data-act=corr-chart]").click();await page.waitForSelector("#v2-chart-render svg");assert.ok((await page.locator(".v2-legend").innerText()).length>0);
    assert.deepEqual(errors,[],"uncaught browser exceptions");
    console.log("Browser smoke checks passed.");
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1);});
