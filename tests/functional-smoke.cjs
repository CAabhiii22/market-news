/* End-to-end interaction regression. Uses the repository snapshot and exact
 * website shell fixture; controlled archive/refresh variations are test-only.
 * Exercises native clicks/submission, not application functions or mocked DOM. */
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const repo=path.resolve(__dirname,"..");
const source=JSON.parse(fs.readFileSync(path.join(repo,"data/news.json"),"utf8"));
const shell=fs.readFileSync(path.join(__dirname,"fixtures/aa-markets-wrapper.html"),"utf8");
const base=process.env.MARKETS_TEST_URL||"http://127.0.0.1:8765/";
const host="https://www.aaandadvisory.works/markets/?view=research";
const market="https://caabhiii22.github.io/market-news/";
const types={".html":"text/html",".css":"text/css",".js":"application/javascript",".json":"application/json",".wav":"audio/wav",".png":"image/png"};
const money=n=>"₹"+n.toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
const stocks=Object.values(source.stock_quotes).filter(q=>q.price>0&&q.history?.length>=11&&Number.isFinite(q.beta));
assert.ok(stocks.length>=2,"Need two priced stocks with dated history for functional tests");
const [a,b]=stocks;
const d0=source.date;
const d1=new Date(Date.parse(d0+"T12:00:00Z")-86400000).toISOString().slice(0,10);
const d2=new Date(Date.parse(d0+"T12:00:00Z")-2*86400000).toISOString().slice(0,10);
const archive=structuredClone(source);archive.date=d1;archive.updated_at=d1+"T10:00:00Z";archive.stock_quotes[a.symbol].price=a.price*.9;archive.audio_available=false;
function sameFile(request,r){
 const p=decodeURIComponent(new URL(request.url()).pathname.slice("/market-news/".length))||"index.html";
 const target=path.resolve(repo,p);
 if(!target.startsWith(repo+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile())return r.fulfill({status:404,body:"Not found"});
 return r.fulfill({path:target,contentType:types[path.extname(target)]||"application/octet-stream"});
}
async function setup(browser,{mobile,embed,blocked=false}){
 const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:1000},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,acceptDownloads:true,reducedMotion:"reduce"});
 if(blocked)await ctx.addInitScript(()=>{Object.defineProperty(window,"localStorage",{get(){throw new DOMException("Blocked in test","SecurityError");}});});
 // Exercise the clipboard rejection path even in browsers with clipboard permissions.
 await ctx.addInitScript(()=>{Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:()=>Promise.reject(new Error("Clipboard unavailable in test"))}});});
 const p=await ctx.newPage(),errors=[],sandboxErrors=[];
 p.on("pageerror",e=>errors.push(e.message));
 p.on("console",m=>{if(/Blocked form submission|Markets research view failed/.test(m.text()))sandboxErrors.push(m.text());});
 let latest=structuredClone(source);
 await p.route("https://cdn.tailwindcss.com/**",r=>process.env.MARKETS_TAILWIND_PATH?r.fulfill({path:process.env.MARKETS_TAILWIND_PATH,contentType:"application/javascript"}):r.continue());
 if(embed){
  await p.route("https://www.aaandadvisory.works/**",r=>new URL(r.request().url()).pathname==="/markets/"?r.fulfill({contentType:"text/html",body:shell}):r.fulfill({status:404,body:"test fixture"}));
  await p.route(market+"**",r=>sameFile(r.request(),r));
 }
 const root=embed?market:base;
 await p.route(root+"data/news.json*",r=>r.fulfill({json:latest}));
 await p.route(root+"data/index.json*",r=>r.fulfill({json:{dates:[d1,d2]}}));
 await p.route(root+"data/archive/"+d1+".json*",r=>r.fulfill({json:archive}));
 await p.route(root+"data/archive/"+d2+".json*",r=>r.fulfill({status:503,body:"Test-unavailable archive"}));
 await p.goto(embed?host:base+"?view=research",{waitUntil:"domcontentloaded"});
 const getFrame=async()=>embed?await (await p.locator("#markets").elementHandle()).contentFrame():p;
 const f=await getFrame();await f.locator("#v2-chart-render svg").waitFor({timeout:60000});
 if(embed){assert.ok((await p.locator("#markets").getAttribute("sandbox")).split(" ").includes("allow-forms"));assert.ok(await f.locator("html.aa-embedded").count());}
 return {ctx,p,f,getFrame,errors,sandboxErrors,setLatest:d=>latest=d};
}
async function click(f,s){await f.locator(s).click({timeout:15000});}
async function route(f,name,mobile){
 if(!mobile){if(!["today","markets","intelligence","ipo"].includes(name))await click(f,"#v81-more>summary");await click(f,'#v3-nav [data-page="'+name+'"]');}
 else if(["today","markets","intelligence","ipo"].includes(name))await click(f,'#v6-mobile [data-page-link="'+name+'"]');
 else{await click(f,"#v6-more");await click(f,'#v6-more-panel [data-page-link="'+name+'"]');}
 assert.equal(await f.locator("#market-main").getAttribute("data-page"),name);
}
async function view(f,v){await click(f,'#v2-nav [data-view="'+v+'"]');assert.equal(await f.locator('#v2-nav [data-view="'+v+'"]').getAttribute("aria-selected"),"true");assert.ok(!(await f.locator('[data-act=retry-view]').count()),"View failed: "+v);}
async function download(p,f,s,pattern,contains){
 const [d]=await Promise.all([p.waitForEvent("download",{timeout:15000}),click(f,s)]);
 assert.match(d.suggestedFilename(),pattern);
 const file=await d.path();assert.ok(file);const body=fs.readFileSync(file,"utf8");assert.ok(body.includes(contains),d.suggestedFilename()+" content missing "+contains);return body;
}
async function holding(f,s,qty,cost){
 await f.locator("#v2-holding-symbol").selectOption(s);await f.locator("#v2-holding-form [name=qty]").fill(String(qty));await f.locator("#v2-holding-form [name=cost]").fill(String(cost));await click(f,"#v2-holding-form button[type=submit]");
}
async function portfolio(c,mobile,embed){
 let {p,f}=c;
 await view(f,"portfolio");
 await holding(f,a.symbol,2,100);assert.equal(await f.locator("[data-remove-holding]").count(),1,"Portfolio form did not submit");
 assert.ok((await f.locator("#v2-panel .v2-metric").allTextContents()).some(x=>x.includes(money(a.price*2))),"market value calculation");
 assert.ok((await f.locator("#v2-panel .v2-metric").allTextContents()).some(x=>x.includes(money(a.price*2-200))),"P/L calculation");
 await holding(f,b.symbol,3,200);assert.equal(await f.locator("[data-remove-holding]").count(),2);
 await click(f,"[data-edit-holding='0']");assert.equal(await f.locator("#v2-holding-form [name=qty]").inputValue(),"2");
 await f.locator("#v2-holding-form [name=qty]").fill("4");await click(f,"#v2-holding-form button[type=submit]");assert.equal(await f.locator("[data-remove-holding]").count(),2,"editing created duplicate");
 assert.ok((await f.locator("#v2-panel .v2-metric").allTextContents()).some(x=>x.includes(money(a.price*4+b.price*3))),"edited aggregate value");
 const before=await f.locator("#v2-scenario").innerText();await f.locator("#v2-shock").fill("10");assert.notEqual(await f.locator("#v2-scenario").innerText(),before);
 await download(p,f,'[data-act="portfolio-csv"]',/\.csv$/,a.symbol);
 // Reload the real parent / standalone and prove holdings persist in the same context.
 await p.reload({waitUntil:"domcontentloaded"});f=c.f=await c.getFrame();await f.locator("#v2-chart-render svg").waitFor({timeout:60000});if(await f.locator("#market-main").getAttribute("data-page")!=="research")await route(f,"research",mobile);
 await view(f,"portfolio");assert.equal(await f.locator("[data-remove-holding]").count(),2,"holdings lost after reload");
 await f.locator("#v2-holding-form [name=qty]").fill("7");await f.locator("#v2-holding-form [name=cost]").fill("111");
 await click(f,'[data-act="sync-refresh"]');await f.waitForFunction(()=>!document.querySelector("#v2-sync").innerText.includes("Fetching snapshot"));
 assert.equal(await f.locator("#v2-holding-form [name=qty]").inputValue(),"7","refresh discarded draft");
 await click(f,"[data-remove-holding='0']");await click(f,"[data-remove-holding='0']");assert.equal(await f.locator("[data-remove-holding]").count(),0);
 console.log("PASS portfolio add/edit/remove, P&L, scenario, CSV, reload, draft");
}
async function research(c){
 const {p,f}=c;
 await view(f,"screener");await f.locator("#v2-sq").fill(a.symbol);assert.ok((await f.locator("#v2-screen-results").innerText()).includes(a.label));
 await click(f,'[data-sort="label"]');assert.match(await f.locator('[data-sort=label]').locator("..").getAttribute("aria-sort"),/ascending|descending/);
 await click(f,'[data-act="screen-save"]');await f.locator("#v2-preset-name").fill("Audit preset");await click(f,'#v2-dialog form button');assert.ok((await f.locator("#v2-preset").innerText()).includes("Audit preset"));
 await click(f,'[data-act="screen-reset"]');await f.locator("#v2-preset").selectOption("0");assert.equal(await f.locator("#v2-sq").inputValue(),a.symbol);
 await download(p,f,'[data-act="screen-csv"]',/\.csv$/,a.label);await click(f,'[data-act="screen-delete"]');assert.ok(!(await f.locator("#v2-preset").innerText()).includes("Audit preset"));
 await view(f,"chart");await f.locator("#v2-chart-symbol").selectOption(a.symbol);await f.locator("#v2-tf").selectOption("spark_1m");await f.locator("#v2-overlay").selectOption(b.symbol);assert.equal(await f.locator("#v2-chart-mode").inputValue(),"return");assert.ok((await f.locator(".v2-legend").innerText()).includes(b.label));await f.locator("#v2-ma").selectOption("20");await f.locator("#v2-zoom").fill("50");await f.locator("#v2-offset").fill("50");await click(f,'[data-act="chart-reset"]');assert.equal(await f.locator("#v2-zoom").inputValue(),"100");await f.locator("#v2-chart-render svg").focus();await p.keyboard.press("Home");assert.ok(await f.locator("#v2-chart-hover").innerText());
 await download(p,f,'[data-act="chart-export"]',/\.csv$/,"Session");await click(f,'[data-act="fullscreen"]');await f.locator("#v2-dialog[open] svg").waitFor();await click(f,'#v2-dialog [aria-label="Close dialog"]');await f.locator("#v2-chart-render svg").waitFor();
 await view(f,"heatmap");await f.locator("#v2-heat-metric").selectOption("week_pct");await f.locator("#v2-heat-sort").selectOption("asc");await f.locator("#v2-panel .v2-tile").first().click();await f.locator("#detail-drawer:not([inert])").waitFor();await click(f,"#drawer-close");
 await view(f,"rotation");await f.locator("#v2-panel svg").waitFor();await click(f,'[data-act="rotation-trails"]');assert.ok((await f.locator('[data-act="rotation-trails"]').innerText()).includes("Show"));await click(f,'[data-act="rotation-load"]');await f.locator("#v2-panel svg").waitFor();await f.locator("#v2-panel table [data-entity]").first().click();await f.locator("#detail-drawer:not([inert])").waitFor();await click(f,"#drawer-close");
 await view(f,"correlation");await f.locator("#v2-corr-tf").selectOption("1m");await f.locator("[data-pair]").nth(1).click();await f.locator("#v2-corr-pair svg").waitFor();await download(p,f,'[data-act="corr-csv"]',/\.csv$/,"Asset");await click(f,'[data-act="corr-chart"]');await f.locator("#v2-chart-render svg").waitFor();assert.equal(await f.locator("#v2-chart-mode").inputValue(),"return");
 console.log("PASS screener presets/filter/sort, charts, heatmap, rotation, correlation and exports");
}
async function alertsHistory(c){
 const {p,f}=c;await view(f,"alerts");await f.locator("#v2-alert-symbol").selectOption(a.symbol);await f.locator("#v2-alert-rule").selectOption("above");await f.locator("#v2-alert-form [name=threshold]").fill("1");await click(f,"#v2-alert-form button");assert.equal(await f.locator("[data-remove-alert]").count(),1);
 await click(f,"[data-toggle-alert='0']");assert.match(await f.locator("[data-toggle-alert='0']").innerText(),/Resume/);await click(f,"[data-toggle-alert='0']");
 const newer=structuredClone(source);newer.updated_at=new Date(Date.parse(source.updated_at)+60000).toISOString();c.setLatest(newer);await click(f,'[data-act="sync-refresh"]');await f.locator("#v2-panel tbody").getByText("Met",{exact:true}).waitFor();
 await view(f,"history");await click(f,'[data-act="history-load"]');await f.locator('[data-act="history-csv"]').waitFor({timeout:30000});await download(p,f,'[data-act="history-csv"]',/\.csv$/,"Return %");
 await f.locator("#v2-replay-speed").selectOption("600");await click(f,'[data-act="history-replay"]');await f.waitForFunction(()=>document.querySelector("#v2-sync").innerText.includes("Historical snapshot")&&!document.querySelector("#v2-sync").innerText.includes("Replay ·"),{},{timeout:15000});await click(f,'[data-act="history-latest"]');await f.waitForFunction(()=>document.querySelector("#v2-sync").innerText.includes("Latest snapshot")&&!document.querySelector("#v2-sync").innerText.includes("Fetching"));
 await view(f,"alerts");assert.ok((await f.locator("#v2-panel tbody").innerText()).includes("Met"));await click(f,"[data-remove-alert='0']");assert.equal(await f.locator("[data-remove-alert]").count(),0);
 console.log("PASS alert creation/pause/resume/trigger/cleanup, history comparison/replay/return");
}
async function editorial(c,mobile){
 const {p,f}=c;
 await route(f,"markets",mobile);await click(f,'[data-region="global"]');await click(f,'[data-tf="spark_1m"]');await f.locator("#index-cards .surface-card").first().click();await f.locator("#detail-drawer:not([inert])").waitFor();await click(f,"#drawer-close");
 await route(f,"intelligence",mobile);
 await f.locator("#v2-news-search").fill("zzzznoresults");assert.equal(await f.locator("#news-list article").count(),0);await f.locator("#v2-news-search").fill("");
 if(await f.locator("#news-list [data-save-news]").count()){await f.locator("#news-list [data-save-news]").first().click();await click(f,'[data-cat="Saved"]');assert.equal(await f.locator("#news-list article").count(),1);await f.locator("#news-list [data-save-news]").first().click();assert.equal(await f.locator("#saved-count").innerText(),"0");await click(f,'[data-cat="All"]');}
 await f.locator("#v2-news-sentiment").selectOption("Bullish");await f.locator("#v2-news-sentiment").selectOption("all");for(const cat of ["Signals","Policy","Results","FollowThrough","All"])await click(f,'[data-cat="'+cat+'"]');
 await route(f,"explore",mobile);await f.locator("[data-v4-factor]").first().click();await f.locator("[data-v4-direction]").last().click();await f.locator("#v5-company-search").fill(a.symbol);await f.locator("#v4-company").selectOption(a.symbol);
 await route(f,"advisory",mobile);await f.locator("[data-v4-lens]").last().click();assert.equal(await f.locator("[data-v4-lens]").last().getAttribute("aria-pressed"),"true");
 await route(f,"ipo",mobile);await f.locator(".ipo-table").waitFor();await f.locator(".ipo-filter").first().click();if(await f.locator(".ipo-company").count()){await f.locator(".ipo-company").first().click();await f.locator("#detail-drawer:not([inert])").waitFor();await f.locator("#drawer-body").getByText("Open Date",{exact:true}).waitFor({timeout:10000});assert.match(await f.locator("#drawer-body").textContent(),/schedule/i);await click(f,"#drawer-close");}
 await route(f,"calendar",mobile);await route(f,"archive",mobile);await click(f,"#v3-load-week");await f.waitForFunction(()=>document.querySelector("#v3-week-content").innerText.includes("available snapshots"));await f.locator('#v3-archive-list [data-archive-date="'+d2+'"]').click();await f.waitForFunction(()=>document.querySelector("#v2-sync").innerText.includes("Unable to load"));assert.match(await f.locator("#v2-sync").innerText(),/Latest snapshot/);
 await route(f,"economy",mobile);await f.locator("#v6-economy .v6-card").first().waitFor();
 await route(f,"library",mobile);await f.locator("#v6-library-query").fill("inflation");await f.locator("[data-v6-lesson]").first().click();await f.locator("#v6-reader[open]").waitFor();await download(p,f,'[data-v6-reader-download]',/\.txt$/,"AA Advisory");await click(f,"[data-v6-close]");
 await click(f,"#spotlight-btn");await f.locator("#search").fill(a.symbol);await f.locator("#v2-command-results button").first().click();await f.locator("#detail-drawer:not([inert])").waitFor();await click(f,"#drawer-action-btn");await click(f,"#drawer-action2-btn");await click(f,"#drawer-close");
 await route(f,"research",mobile);await click(f,'[onclick="openCompareDrawer()"]');await f.locator("#detail-drawer:not([inert])").waitFor();assert.ok(await f.locator("[data-remove-compare]").count());await click(f,"[data-remove-compare]");await click(f,"#drawer-close");
 await click(f,"#spotlight-btn");await f.locator("#search").fill("Portfolio");await f.locator("#v2-command-results button").first().click();await f.locator("#v2-holding-form").waitFor();
 await click(f,"#spotlight-btn");const setup=await download(p,f,'[onclick="exportSettings()"]',/\.json$/,'"holdings"');const prefs=JSON.parse(setup);assert.ok(prefs.watchlist.includes(a.symbol));
 await f.locator('#spotlight-modal input[type=file]').setInputFiles({name:"test-settings.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({...prefs,watchlist:[],presets:[{name:"Malformed",filter:{q:42,min:"unsafe"}}]}))});await f.locator("#spotlight-modal.hidden").waitFor({state:"attached"});
 await view(f,"screener");await f.locator("#v2-preset").selectOption("0");assert.equal(await f.locator("#v2-sq").inputValue(),"");await click(f,'[data-act="screen-delete"]');
 await route(f,"today",mobile);await download(p,f,"#v8-today [data-v8=pdf]",/AA-Advisory-Daily-Market-Brief-.*\.pdf$/,"%PDF");if(await f.locator("#v81-brief-details").isVisible()&&!(await f.locator("#v81-brief-details").evaluate(e=>e.open)))await click(f,"#v81-brief-details>summary");if(await f.locator("#brief-card").isVisible()){await click(f,'[onclick="copyClientDigest(this)"]');await f.locator("#market-digest-copy").waitFor();assert.match(await f.locator("#market-digest-copy").inputValue(),/Markets Digest/);await click(f,"#drawer-close");await click(f,'[onclick="openFullReport()"]');await f.locator("#detail-drawer:not([inert])").waitFor();await click(f,"#drawer-close");}
 assert.ok(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"root page overflow");
 console.log("PASS market filters, news/saved, explore, advisory, IPO, calendar, archive failure, economy, library, search, comparison and backup");
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.MARKETS_CHROMIUM_PATH||undefined,headless:true,args:["--no-sandbox"]});
 try{
  const failures=[];
  for(const config of [{mobile:false,embed:true},{mobile:true,embed:true},{mobile:false,embed:false},{mobile:true,embed:false}]){
   console.log("BEGIN",JSON.stringify(config));const c=await setup(browser,config);
   try{await portfolio(c,config.mobile,config.embed);await research(c);await alertsHistory(c);await editorial(c,config.mobile);
    assert.deepEqual(c.errors,[],"page errors");assert.deepEqual(c.sandboxErrors,[],"sandbox or render errors");
    console.log("PASS",JSON.stringify(config));
   }catch(e){console.error("FAILED",JSON.stringify(config),c.errors,c.sandboxErrors);console.error(e);await c.p.screenshot({path:"/tmp/markets-functional-failure.png"});failures.push(e);}finally{await c.ctx.close();}
  }
  const c=await setup(browser,{mobile:true,embed:true,blocked:true});
  try{await view(c.f,"portfolio");assert.match(await c.f.locator("#v2-panel").innerText(),/Browser storage is blocked/);await holding(c.f,a.symbol,2,100);assert.equal(await c.f.locator("[data-remove-holding]").count(),1);assert.match(await c.f.locator("#v2-panel").innerText(),/temporary/);await download(c.p,c.f,'[data-act="portfolio-csv"]',/\.csv$/,a.symbol);assert.deepEqual(c.errors,[]);console.log("PASS blocked storage: temporary holdings and export");}finally{await c.ctx.close();}
  if(failures.length)throw new AggregateError(failures,"Functional checks failed in "+failures.length+" configuration(s)");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
