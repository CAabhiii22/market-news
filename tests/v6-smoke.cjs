const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});
 const p=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
 const errors=[];p.on("pageerror",e=>errors.push(e.message));
 // A disconnected CDN should not prevent JS from being exercised in local tests.
 await p.route("https://cdn.tailwindcss.com/**",r=>r.fulfill({contentType:"application/javascript",body:"window.tailwind={config:{}};"}));
 await p.goto("http://127.0.0.1:8765/",{waitUntil:"domcontentloaded",timeout:30000});
 await p.waitForSelector("#v6-editions .v6-five",{timeout:30000});
 assert.equal(await p.locator("#v6-editions .v6-five li").count(),5);
 await p.locator('[data-v6-edition="opening"]').click();
 await p.waitForFunction(()=>document.querySelector("#v6-edition-body").innerText.includes("Edition not captured"));
 await p.locator('[data-v6-edition="latest"]').click();
 await p.locator("[data-v6-digest]").click();await p.locator("#v6-reader[open]").waitFor();
 await p.locator("[data-v6-close]").click();
 await p.locator('#v3-nav [data-page="economy"]').click();
 await p.waitForSelector("#v6-economy .v6-number");
 await p.locator('#v3-nav [data-page="library"]').click();
 await p.locator("#v6-library-query").fill("inflation");
 assert.ok(await p.locator("#v6-library-results").innerText().then(x=>x.includes("Inflation")));
 await p.locator("[data-v6-lesson]").first().click();
 const dl=p.waitForEvent("download");await p.locator("[data-v6-reader-download]").click();await dl;await p.locator("[data-v6-close]").click();
 await p.locator('[data-v6-period="month"]').click();assert.ok((await p.locator("#v6-library").innerText()).includes("Month-to-date"));
 for(const route of ["markets","intelligence","explore","advisory","ipo","calendar","archive","research"]){
  await p.locator('#v3-nav [data-page="'+route+'"]').click();assert.equal(await p.locator("#market-main").getAttribute("data-page"),route);
 }
 await p.locator('#v3-nav [data-page="explore"]').click();
 await p.locator('[data-v6-industry="Auto"]').click();assert.equal(await p.locator("#v6-impact .v6-grid2 .v6-card").count(),1);
 await p.locator('#v6-learn [data-v6-term="CPI"]').click();await p.locator("#v6-reader[open]").waitFor();await p.locator("[data-v6-close]").click();
 await p.setViewportSize({width:390,height:844});await p.locator('#v6-mobile [data-page-link="today"]').click();
 assert.ok(await p.locator("#v6-mobile").isVisible());await p.locator("#v6-more").click();await p.locator('#v6-more-panel [data-page-link="ipo"]').click();assert.equal(await p.locator("#market-main").getAttribute("data-page"),"ipo");
 assert.deepEqual(errors,[]);await browser.close();console.log("Markets v6 browser checks passed");
})().catch(e=>{console.error(e);process.exit(1)});
