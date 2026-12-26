/* Markets — AA Advisory. Editorial layer over v2 snapshots; no external services. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const arr=x=>Array.isArray(x)?x:[];
  const num=x=>typeof x==="number"&&Number.isFinite(x);
  const pct=x=>num(x)?(x>0?"+":"")+x.toFixed(2)+"%":"—";
  const fmt=x=>num(x)?x.toLocaleString("en-IN",{maximumFractionDigits:2,minimumFractionDigits:2}):"—";
  const tone=x=>x>0?"v3-up":x<0?"v3-down":"";
  const safeUrl=v=>{try{const u=new URL(v);return ["http:","https:"].includes(u.protocol)?u.href:"";}catch{return "";}};
  const plain=v=>typeof v==="string"?v.trim():"";
  const dateLabel=d=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(d||""))return "Latest available";const a=new Date(d+"T12:00:00+05:30");return Number.isNaN(a.getTime())?d:new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Kolkata"}).format(a);};
  const asset=(d,s)=>[...arr(d.indices),...arr(d.indices_global),...arr(d.sectors)].find(a=>a.symbol===s);
  const heading=(title,sub="",kicker="")=>'<div class="v3-page-heading"><div>'+(kicker?'<div class="v3-kicker">'+esc(kicker)+'</div>':"")+'<h1>'+esc(title)+'</h1>'+(sub?'<p>'+esc(sub)+'</p>':"")+'</div></div>';
  const action=(label,page)=>'<button class="v3-link" type="button" data-page-link="'+page+'">'+esc(label)+' →</button>';
  const entity=(q,label)=>q?'<button type="button" class="v3-market-metric" data-entity="'+esc(q.symbol)+'"><span>'+esc(label||q.label)+'</span><strong class="'+tone(q.change_pct)+'">'+pct(q.change_pct)+'</strong><span>'+fmt(q.price)+'</span></button>':"";
  const row=(label,value,cl="")=>'<div class="v3-context-row"><span>'+esc(label)+'</span><strong class="'+cl+'">'+esc(value)+'</strong></div>';
  const pages=["today","briefing","markets","intelligence","explore","advisory","ipo","calendar","archive","research","dashboard","economy","library"];
  let current="today", recentSnapshot=null, historyCache=new Map(), weeklyGeneration=0;
  const pageTitle={today:"Today",briefing:"Daily analysis",markets:"Markets",intelligence:"Intelligence",explore:"Explore",advisory:"AA Lens",ipo:"IPO Watch",calendar:"Calendar",archive:"Archive",research:"Research",dashboard:"Full dashboard",economy:"Economy",library:"Library"};
  const terms={
    "Nifty 50":"An index tracking 50 large Indian companies listed on the NSE. Its percentage change is often used as a broad measure of Indian equity market performance.",
    "Sensex":"An index of 30 major companies listed on the BSE, used as another benchmark for Indian equities.",
    "Market breadth":"The balance of rising, falling and unchanged securities. In Markets, breadth describes the tracked equity universe, not every listed stock.",
    "VIX":"A measure derived from index option prices that reflects expected market volatility. A higher VIX generally reflects greater expected price swings, not a prediction of direction.",
    "USD/INR":"How many Indian rupees are needed to buy one US dollar. A rise typically means a weaker rupee against the dollar; importers and exporters can be affected differently.",
    "Crude oil":"A globally traded energy commodity. Changes in oil prices can affect India's import costs, inflation and company expenses; the effect varies by business.",
    "Repo rate":"The rate at which the Reserve Bank of India lends short-term funds to banks against eligible securities. Changes may influence borrowing and deposit rates, although transmission is not immediate.",
    "Inflation":"The rate at which prices of goods and services rise over time. It affects purchasing power and can influence monetary policy.",
    "IPO":"An initial public offering: a company offers shares to investors as part of becoming publicly listed. Issue dates, subscriptions and other details should be verified from official documents.",
    "P/E":"Price-to-earnings ratio: a company's share price relative to earnings per share. It is one valuation measure, not a stand-alone indication of value.",
    "Beta":"An estimate of how a security's historical returns moved relative to a benchmark. It is not a guaranteed forecast of future risk.",
    "Market sentiment":"An interpretation of investor attitudes or news direction. AA Advisory's news labels and composite score are heuristics, not trade recommendations.",
    "Earnings":"A company's reported financial results, often including revenue and profit. Compare results with prior periods and expectations before drawing conclusions.",
    "Basis points":"One basis point equals 0.01 percentage point. A change of 25 basis points is a change of 0.25 percentage points.",
    "Ind AS":"Indian Accounting Standards. Financial statements prepared under Ind AS follow prescribed recognition, measurement, presentation and disclosure requirements.",
    "Cash flow":"Cash receipts and payments during a period; cash flow can differ from reported profit.",
    "Yield":"Income or return relative to an asset’s price; bond yields and prices generally move inversely.",
    "GDP":"Gross domestic product measures the value of goods and services produced in an economy during a period.",
    "Market capitalization":"Current share price multiplied by shares outstanding. It represents the market value of a company's equity."
  };
  function termButtons(names){const known=names.filter(n=>terms[n]);return known.length?'<div class="v3-glossary">'+known.map(n=>'<button type="button" class="v3-glossary-button" data-term="'+esc(n)+'">'+esc(n)+'</button>').join("")+'</div>':"";}
  function showTerm(term){
    if(!terms[term])return;const dialog=document.createElement("dialog");dialog.className="v3-dialog";dialog.setAttribute("aria-label",term);
    dialog.innerHTML='<div class="v3-page-heading"><h2>'+esc(term)+'</h2><button type="button" class="v3-secondary">Close</button></div><p>'+esc(terms[term])+'</p>';
    document.body.append(dialog);dialog.querySelector("button").onclick=()=>dialog.close();dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();
  }
  function breadth(d){
    const q=Object.values(d.stock_quotes||{}).filter(x=>num(x?.change_pct));return {up:q.filter(x=>x.change_pct>0).length,down:q.filter(x=>x.change_pct<0).length,flat:q.filter(x=>x.change_pct===0).length,total:q.length};
  }
  function leadText(d){
    const n=asset(d,"^NSEI"),s=asset(d,"^BSESN"),b=breadth(d),global=asset(d,"^GSPC");
    if(!num(n?.change_pct))return {title:"A closer look at the markets.",deck:"The latest snapshot does not contain a usable Nifty 50 change. Read the available market data and sourced stories below."};
    const x=n.change_pct;
    const title=x>=1?"Indian equities post a strong gain.":x<=-1?"Indian equities face a sharp decline.":x>.1?"Indian equities edge higher.":x<-.1?"Indian equities drift lower.":"Indian equities are little changed.";
    let parts=["Nifty 50 "+(x>0?"rose ":x<0?"fell ":"was unchanged at ")+(x===0?fmt(n.price):Math.abs(x).toFixed(2)+"%")+" in the reported session."];
    if(num(s?.change_pct))parts.push("Sensex recorded "+pct(s.change_pct)+".");
    if(b.total)parts.push(b.down>b.up?"More tracked shares fell than rose.":b.up>b.down?"More tracked shares rose than fell.":"Rising and falling tracked shares were evenly balanced.");
    if(num(global?.change_pct))parts.push("The latest available S&P 500 move was "+pct(global.change_pct)+", on its own market schedule.");
    return {title,deck:parts.join(" ")};
  }
  function storyRank(d){
    // Prioritize high-impact review scores, then publication time. Deduplicate publisher URLs and normalized titles.
    const seen=new Set();return arr(d.articles).filter(a=>a&&plain(a.title)).slice().sort((a,b)=>(num(b.impact_score)?b.impact_score:0)-(num(a.impact_score)?a.impact_score:0)||String(b.published_iso||"").localeCompare(String(a.published_iso||""))).filter(a=>{
      const key=plain(a.title).toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();const link=safeUrl(a.link);if(seen.has(key)||link&&seen.has(link))return false;seen.add(key);if(link)seen.add(link);return true;
    });
  }
  function storyCard(a,featured=false){
    const e=a.editorial||{},why=plain(e.why_it_matters)||plain(a.why_it_matters),summary=plain(e.what_happened)||plain(a.summary),url=safeUrl(a.link);
    const affected=plain(e.who_is_affected)||arr(a.tickers).map(t=>t.label).filter(Boolean).join(", ");
    const next=plain(e.what_to_watch); const rel=arr(a.related_sources);
    return '<article class="v3-card v3-story"><div class="v3-source-label"><span>'+esc(a.source||"News feed")+'</span><span>'+esc(a.event_type||a.category||"Markets")+'</span>'+(featured?'<span>Story of the day</span>':"")+'</div><h3>'+esc(a.title)+'</h3>'+
      (summary?'<p class="v3-story-summary">'+esc(summary)+'</p>':'<p class="v3-story-summary">Read the publisher’s report for the details.</p>')+
      '<details><summary>Understand this story</summary>'+(why?'<p><strong>Why it matters:</strong> '+esc(why)+'</p>':'<p class="v3-note">No additional interpretation is available in this snapshot.</p>')+
      (a.analysis?'<p><strong>Financial implications:</strong> '+esc(a.analysis.interpretation||a.analysis.transmission||"")+'</p>'+(a.analysis.driver?'<p><strong>Reported catalyst:</strong> '+esc(a.analysis.driver)+'</p>':"")+'<p><strong>What to watch:</strong> '+esc(a.analysis.watch)+'</p>':"")+
      (affected?'<p><strong>' +(e.who_is_affected?"Who could be affected:":"Mentioned companies:")+'</strong> '+esc(affected)+'</p>':"")+
      (next?'<p><strong>What to watch:</strong> '+esc(next)+'</p>':"")+
      (rel.length?'<p><strong>Related coverage:</strong> '+rel.map(r=>{const u=safeUrl(r.link);return u?'<a class="v3-link" href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(r.source)+'</a>':esc(r.source);}).join(" · ")+'</p>':"")+
      '<p class="v3-note">'+(a.editorial?"AI-assisted explanation; verify against the source.":why?"Publisher excerpt and existing interpretation.":"Publisher excerpt.")+'</p></details>'+
      termButtons(Object.keys(terms).filter(n=>(a.title+" "+summary+" "+why).toLowerCase().includes(n.toLowerCase())).slice(0,3))+
      '<div class="v3-story-actions">'+(url?'<a class="v3-link" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Original report ↗</a>':"")+'<span class="v3-note">'+(num(a.impact_score)?"Impact "+a.impact_score+"/5":"")+'</span></div></article>';
  }
  function renderMood(d){
    const score=d.macro_regime?.score,label=d.macro_regime?.label,display=label==="Risk-On"?"More optimistic":label==="Risk-Off"?"More cautious":label==="Neutral"?"Mixed":label||"Unavailable",vix=asset(d,"^INDIAVIX"),spx=asset(d,"^GSPC"),usd=asset(d,"INR=X"),b=breadth(d);
    const observations=[num(vix?.price)?row("Expected volatility (India VIX)",fmt(vix.price)):null,num(spx?.change_pct)?row("US equities (S&P 500)",pct(spx.change_pct),tone(spx.change_pct)):null,num(usd?.change_pct)?row("US dollar vs rupee",pct(usd.change_pct),tone(-usd.change_pct)):null,b.total?row("Tracked shares rising / falling",b.up+" / "+b.down):null].filter(Boolean).join("");
    return '<article class="v3-card v3-mood"><div class="v3-kicker">Market mood</div><div class="v3-mood-title"><strong>'+esc(display)+'</strong>'+(num(score)?'<span class="v3-score">'+score+'/100</span>':"")+'</div>'+
      (num(score)?'<div><div class="v3-meter" role="img" aria-label="Market mood score '+Math.max(0,Math.min(100,score))+' out of 100"><i style="left:'+Math.max(0,Math.min(100,score))+'%"></i></div><div class="v3-meter-labels"><span>Cautious</span><span>Mixed</span><span>Optimistic</span></div></div>':"")+
      '<div>'+observations+'</div>'+
      (arr(d.macro_regime?.drivers).length?'<div class="v3-story-explanation"><h3>How this score is calculated</h3><p class="v3-note">Starting at 50, the model uses these rule-based contributions.</p>'+arr(d.macro_regime.drivers).map(r=>'<div><strong>'+esc(r.label)+' · '+(r.points>0?"+":"")+esc(r.points)+' points</strong><p>'+esc(r.explanation)+'</p></div>').join("")+'</div>':"")+
      '<p class="v3-note">Rule-based indicator using volatility, global equity moves, currency and breadth. It is not a market forecast or a recommendation.</p></article>';
  }
  function renderToday(d){
    const host=$("v3-today");if(!d?.date)return;
    const lead=leadText(d),b=breadth(d),rank=storyRank(d),best=arr(d.sectors).filter(s=>num(s.change_pct)).slice().sort((a,b)=>b.change_pct-a.change_pct),global=arr(d.indices_global).filter(q=>num(q.change_pct));
    const arrEvents=arr(d.events).filter(e=>e?.title).slice(0,3),focus=rank.filter(a=>arr(a.tickers).some(t=>watchlist.includes(t.symbol))).slice(0,3);
    const termsRelevant=["Nifty 50","Market breadth","VIX","USD/INR",...(rank.some(a=>a.category==="IPO")?["IPO"]:[]),...(rank.some(a=>a.policy_flag)?["Repo rate"]:[])];
    const breadthBar=b.total?'<div class="v3-breadth-bar" aria-label="'+b.up+' advances, '+b.down+' declines, '+b.flat+' unchanged"><i style="width:'+b.up/b.total*100+'%;background:var(--v3-pos)"></i><i style="width:'+b.flat/b.total*100+'%;background:#73737a"></i><i style="width:'+b.down/b.total*100+'%;background:var(--v3-neg)"></i></div>':"";
    const mood=d.macro_regime||{},score=mood.score,moodText=mood.label==="Risk-On"?"More optimistic":mood.label==="Risk-Off"?"More cautious":mood.label==="Neutral"?"Mixed":mood.label||"Unavailable";
    host.innerHTML='<div class="v82-hero"><div class="v3-page-heading"><div><div class="v3-kicker">'+esc(dateLabel(d.date))+(d.holiday?" · Holiday":d.is_weekend?" · Weekend":"")+'</div><h1 id="v3-today-heading">Today in Markets.</h1><p>Your daily reading of Indian and global markets.</p></div><div class="v3-actions">'+(d.audio_available?'<button type="button" class="v3-primary" data-listen-brief data-audio-label="'+(d.audio_brief_at&&d.audio_brief_at!==d.updated_at?'earlier brief':'brief')+'">▶ Listen to '+(d.audio_brief_at&&d.audio_brief_at!==d.updated_at?'earlier brief':'brief')+'</button>':'')+action("Full daily analysis","briefing")+'</div></div>'+
      '<div class="v82-index-strip">'+entity(asset(d,"^NSEI"),"Nifty 50")+entity(asset(d,"^BSESN"),"Sensex")+entity(asset(d,"^NSEBANK"),"Bank Nifty")+'</div>'+
      '<div class="v82-overview"><article class="v3-card v82-lead"><h2>'+esc(lead.title)+'</h2><p class="v3-deck">'+esc(lead.deck)+'</p></article><article class="v3-card v82-mood-summary"><div class="v3-kicker">Market mood</div><div class="v3-mood-title"><strong>'+esc(moodText)+'</strong>'+(num(score)?'<span class="v3-score">'+score+'/100</span>':"")+'</div>'+
      (num(score)?'<div class="v3-meter" role="img" aria-label="Market mood score '+Math.max(0,Math.min(100,score))+' out of 100"><i style="left:'+Math.max(0,Math.min(100,score))+'%"></i></div>':"")+
      '<p>'+(b.total?b.up+' shares rose · '+b.down+' fell':"Breadth unavailable")+' · Rule-based indicator, not a forecast.</p>'+action("Market data and drivers","markets")+'</article></div></div>';
    const moodHost=$("v82-market-mood");if(moodHost)moodHost.innerHTML=renderMood(d);
    $("v3-today-stories").innerHTML='<section><div class="v3-section-heading"><div><h2>Market in 60 seconds</h2><p>The most relevant reported developments, ranked by available impact scores.</p></div>'+action("All intelligence","intelligence")+'</div><div class="v3-story-grid">'+(rank.length?rank.slice(0,3).map((a,i)=>storyCard(a,i===0)).join(""):'<div class="v3-card v3-muted">No news stories are available in this snapshot.</div>')+'</div></section>'+
      '<section><div class="v3-section-heading"><h2>Where the action was</h2>'+action("Full market view","markets")+'</div><div class="v3-pair-grid"><article class="v3-card"><h3>In India</h3>'+breadthBar+'<p class="v3-note">'+(b.total?b.up+' rose · '+b.down+' fell · '+b.flat+' unchanged, among '+b.total+' tracked stocks.':"Tracked share prices are unavailable.")+'</p>'+
      (best.length?row("Strongest sector · "+best[0].label,pct(best[0].change_pct),tone(best[0].change_pct)):"")+(best.length>1?row("Weakest sector · "+best.at(-1).label,pct(best.at(-1).change_pct),tone(best.at(-1).change_pct)):"")+'<p class="v3-note">Sector figures are latest available daily moves, not causal explanations.</p></article><article class="v3-card"><h3>Around the world</h3>'+global.slice(0,5).map(a=>row(a.label,pct(a.change_pct),tone(a.change_pct))).join("")+(global.length?"":'<p class="v3-note">Global prices are unavailable.</p>')+'<p class="v3-note">Assets may have different market hours and quote dates.</p></article></div></section>'+
      '<section><div class="v3-section-heading"><h2>What to watch next</h2>'+action("View calendar","calendar")+'</div><article class="v3-card">'+(arrEvents.length?arrEvents.map(e=>row(e.title,e.date_hint||"Date to confirm")).join(""):'<p class="v3-muted">No upcoming dates were extracted in this snapshot. Check the calendar and source announcements.</p>')+'<p class="v3-note">Reported dates are leads to verify, not confirmed schedules. See the executive brief for additional context when available.</p></article></section>'+
      (focus.length?'<section><div class="v3-section-heading"><h2>From your watchlist</h2>'+action("Read intelligence","intelligence")+'</div><div class="v3-story-grid">'+focus.map(a=>storyCard(a)).join("")+'</div></section>':"")+
      '<section class="v3-card"><h3>Know the terms</h3><p class="v3-muted">Tap a term for a short explanation.</p>'+termButtons(termsRelevant)+'</section>';
  }
  function renderContexts(d){
    $("v3-markets-context").innerHTML='<p class="v3-muted">Indices describe broad market performance. Sector returns describe industry groups; individual stocks can move differently. All values are snapshot data, not streaming exchange quotes.</p>'+termButtons(["Nifty 50","Sensex","VIX","USD/INR","Crude oil"]);
    $("v3-intelligence-context").innerHTML=heading("Market intelligence.","Understand the context, not just the headline. Filter the original coverage by topic, source or impact.","News and analysis")+'<p class="v3-note">'+arr(d.articles).length+' stories in the selected snapshot. Sentiment and impact are interpretive scores, not recommendations.</p>';
    $("v3-ipo-context").innerHTML=heading("IPO Watch.","Upcoming and previously reported public offerings, with issue details and dates.","Primary markets")+'<p class="v3-calendar-note">The current IPO table is a seeded reference, not an automatic exchange subscription feed. Verify dates, prices and offers before relying on them.</p>'+termButtons(["IPO","Market capitalization"]);
    $("v3-calendar-context").innerHTML=heading("What’s ahead.","Dates and developments reported in the selected briefing; confirm with official announcements.","Calendar")+'<p class="v3-calendar-note">Extracted events are informational and may be tentative or already past in an archive.</p>'+termButtons(["Repo rate","Earnings","Inflation","Basis points"]);
  }
  function renderArchiveList(){
    const dates=arr(archiveDates).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0,30);
    $("v3-archive-list").innerHTML=dates.length?'<div class="v3-date-list">'+dates.map(d=>'<button type="button" data-archive-date="'+esc(d)+'">'+esc(dateLabel(d))+'</button>').join("")+'</div>':'<p class="v3-muted">Archive dates are not available yet.</p>';
  }
  async function readArchive(date){
    if(window.marketsV2?.load){const okay=await window.marketsV2.load(date);if(okay)navigate("today");}
  }
  async function rewind(){
    const box=$("v3-week-content"),button=$("v3-load-week"),generation=++weeklyGeneration;
    const base=recentSnapshot||snapshot;
    if(!base.date){box.textContent="Wait for the latest snapshot to load.";return;}
    button.disabled=true;box.innerHTML='<p class="v3-muted">Loading available dates…</p>';
    const end=new Date(base.date+"T12:00:00Z"),from=new Date(end);from.setUTCDate(from.getUTCDate()-6);
    const start=from.toISOString().slice(0,10),dates=[...new Set(arr(archiveDates).filter(d=>d>=start&&d<=base.date))].sort().slice(-7);
    const jobs=dates.filter(d=>d!==base.date).map(async d=>{if(historyCache.has(d))return historyCache.get(d);const r=await fetch("data/archive/"+encodeURIComponent(d)+".json",{cache:"no-store"});if(!r.ok)throw Error("Unavailable");const s=await r.json();if(s.date!==d)throw Error("Date mismatch");historyCache.set(d,s);return s;});
    const results=await Promise.allSettled(jobs);if(generation!==weeklyGeneration)return;
    const days=results.filter(x=>x.status==="fulfilled").map(x=>x.value).concat(base).sort((a,b)=>a.date.localeCompare(b.date));
    const first=days[0],last=days.at(-1),ni=asset(first,"^NSEI"),nf=asset(last,"^NSEI"),move=days.length>=2&&num(ni?.price)&&ni.price>0&&num(nf?.price)?100*(nf.price/ni.price-1):null;
    const stories=storyRank({articles:days.flatMap(s=>arr(s.articles))}).slice(0,5);
    box.innerHTML='<p class="v3-note">'+days.length+' available snapshots · '+esc(dateLabel(first.date))+' – '+esc(dateLabel(last.date))+(results.some(x=>x.status==="rejected")?' · Some archives could not be loaded.':'')+'</p>'+
      (num(move)?row("Nifty change between recorded dates",pct(move),tone(move)):'<p class="v3-muted">At least two dated snapshots with prices are needed to calculate a change.</p>')+
      '<h3 style="margin-top:14px">Notable reported developments</h3>'+stories.map(a=>'<div class="v3-context-row"><span>'+esc(a.title)+'</span>'+(safeUrl(a.link)?'<a class="v3-link" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(a.link))+'">Source ↗</a>':"")+'</div>').join("")+'<p class="v3-note">Only available archived coverage is included, not a complete weekly market review.</p>';
    button.disabled=false;
  }
  function setCategory(cat){const btn=document.querySelector('#news-tabs [data-cat="'+cat+'"]');if(btn&&activeCategory!==cat)btn.click();}
  let routing=false;
  function navigate(page,opts={}){
    if(!pages.includes(page))page="today";
    // Existing full dashboard remains available to preserve layout customization.
    if(page==="research"&&current==="dashboard"&&opts.scroll===false)return;
    const previous=current;current=page;$("market-main").dataset.page=page;
    document.querySelectorAll("#v3-nav button").forEach(b=>{if(b.dataset.page===page)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
    routing=true;
    if(page==="intelligence"&&(previous!=="intelligence"||["IPO","Events"].includes(activeCategory)))setCategory("All");
    if(page==="ipo")setCategory("IPO");
    if(page==="calendar")setCategory("Events");
    routing=false;
    document.title=pageTitle[page]+" — AA Advisory";
    if(opts.history!==false){const url=new URL(location.href);url.searchParams.set("view",page);if(url.href!==location.href)history.pushState({page},"",url);}
    if(opts.scroll!==false)window.scrollTo({top:0,behavior:"auto"});
    if(page==="archive")renderArchiveList();
    if(page==="today"&&recentSnapshot)renderToday(recentSnapshot);
    document.dispatchEvent(new CustomEvent("markets:navigate",{detail:{page}}));
  }
  window.marketsV3Navigate=navigate;
  function onSnapshot(d){
    if(!d?.date)return;recentSnapshot=d;renderToday(d);renderContexts(d);renderArchiveList();
    weeklyGeneration++;$("v3-load-week").disabled=false;$("v3-week-content").innerHTML="";
  }
  $("v3-nav").addEventListener("click",e=>{const b=e.target.closest("[data-page]");if(b){navigate(b.dataset.page);}});
  // v2 assigns this button's handler; ensure navigation is not triggered twice.
  $("research-jump").onclick=null;
  document.addEventListener("click",e=>{
    const listen=e.target.closest("[data-listen-brief]");if(listen){$("play-audio-btn")?.click();return;}
    const page=e.target.closest("[data-page-link]");if(page){navigate(page.dataset.pageLink);return;}
    const term=e.target.closest("[data-term]");if(term){showTerm(term.dataset.term);return;}
    const r=e.target.closest("[data-research]");if(r){navigate("research");window.marketsV2?.research(r.dataset.research);return;}
    const a=e.target.closest("[data-archive-date]");if(a){readArchive(a.dataset.archiveDate);return;}
  });
  $("news-tabs").addEventListener("click",e=>{if(routing||current==="dashboard")return;const b=e.target.closest("[data-cat]");if(b?.dataset.cat==="IPO")navigate("ipo");if(b?.dataset.cat==="Events")navigate("calendar");});
  const briefAudio=$("brief-audio");
  ["play","pause","ended"].forEach(event=>briefAudio?.addEventListener(event,()=>{const b=document.querySelector("[data-listen-brief]");if(b)b.textContent=briefAudio.paused?"▶ Listen to "+(b.dataset.audioLabel||"brief"):"Ⅱ Pause brief";}));
  $("v3-read-archive").onclick=()=>readArchive($("archive-picker").value);
  $("v3-load-week").onclick=rewind;
  const openFull=document.createElement("button");openFull.type="button";openFull.className="v3-secondary";openFull.textContent="Full dashboard";openFull.dataset.pageLink="dashboard";$("v3-research-context").querySelector(".v3-actions").append(openFull);
  // A link back to the concise briefing remains accessible in every workspace.
  document.addEventListener("markets:snapshot",e=>onSnapshot(e.detail.data));
  document.addEventListener("markets:archives",renderArchiveList);
  document.addEventListener("markets:status",e=>{
    if(!e.detail.hasSnapshot&&e.detail.error&&!e.detail.loading){
      $("v3-today").innerHTML=heading("Market briefing unavailable.","The snapshot could not be loaded. Use Refresh above to try again.","Data status");
    }
  });
  window.addEventListener("popstate",()=>navigate(new URL(location.href).searchParams.get("view")||"today",{history:false}));
  navigate(new URL(location.href).searchParams.get("view")||"today",{history:false,scroll:false});
  renderArchiveList();if(snapshot?.date)onSnapshot(snapshot);
  else renderContexts({});
})();



