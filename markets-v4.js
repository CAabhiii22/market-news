/* Markets 4 — editorial, explainer and advisory views. Static snapshots only. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const arr=x=>Array.isArray(x)?x:[];
  const num=x=>typeof x==="number"&&Number.isFinite(x);
  const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const clean=x=>typeof x==="string"?x.trim():"";
  const url=x=>{try{const u=new URL(x);return ["http:","https:"].includes(u.protocol)&&!u.username&&!u.password?u.href:"";}catch{return "";}};
  const officialUrl=(x,source)=>{const u=url(x);if(!u)return "";const host=new URL(u).hostname.toLowerCase(),domain=source==="SEBI"?"sebi.gov.in":source?.startsWith("RBI")?"rbi.org.in":"";return domain&&u.startsWith("https:")&&(host===domain||host.endsWith("."+domain))?u:"";};
  const dateOK=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||"")&&!Number.isNaN(Date.parse(x+"T12:00:00Z"));
  const day=x=>dateOK(x)?new Date(x+"T12:00:00+05:30").toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"}):"Date unavailable";
  const timestamp=x=>x&&Number.isFinite(Date.parse(x))?new Date(x).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit",timeZone:"Asia/Kolkata"})+" IST":"Not available";
  const price=x=>num(x)?x.toLocaleString("en-IN",{maximumFractionDigits:2,minimumFractionDigits:2}):"—";
  const signed=(x,unit="%")=>num(x)?(x>0?"+":"")+x.toFixed(2)+unit:"—";
  const tone=x=>x>0?"v3-up":x<0?"v3-down":"";
  const asset=(d,s)=>[...arr(d?.indices),...arr(d?.indices_global),...arr(d?.sectors)].find(x=>x?.symbol===s);
  const titleKey=x=>clean(x).toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  const key=a=>url(a?.link)||titleKey(a?.title);
  function ranked(stories){
    const used=new Set(),titles=new Set();
    return arr(stories).filter(a=>a&&clean(a.title)).slice().sort((a,b)=>(num(b.impact_score)?b.impact_score:0)-(num(a.impact_score)?a.impact_score:0)||String(b.published_iso||"").localeCompare(String(a.published_iso||""))).filter(a=>{const k=key(a),t=titleKey(a.title);if(used.has(k)||titles.has(t))return false;used.add(k);titles.add(t);return true;});
  }
  const link=(href,label="Read source")=>url(href)?'<a class="v3-link" target="_blank" rel="noopener noreferrer" href="'+esc(url(href))+'">'+esc(label)+' ↗</a>':"";
  const jump=(page,label)=>'<button type="button" class="v3-link" data-page-link="'+page+'">'+esc(label)+' →</button>';
  const heading=(name,description)=>'<div class="v3-page-heading"><div><h1>'+esc(name)+'</h1><p>'+esc(description)+'</p></div></div>';
  const section=(name,action="")=>'<div class="v4-section-head"><h2>'+esc(name)+'</h2>'+action+'</div>';
  const note=x=>'<p class="v3-note">'+esc(x)+'</p>';
  const noData=x=>'<div class="v4-empty">'+esc(x)+'</div>';
  const sourceType=a=>a?.source_kind==="official_feed"?"Official feed":a?.editorial?"Publisher + AI context":"Publisher report";
  const story=(a,extra="")=>{
    const description=clean(a.editorial?.what_happened)||clean(a.summary),why=clean(a.editorial?.why_it_matters)||clean(a.why_it_matters);
    const earnings=a.earnings&&typeof a.earnings==="object"?[["Revenue",a.earnings.rev],["Profit after tax",a.earnings.pat],["Reported verdict",a.earnings.verdict]].filter(x=>clean(x[1])):[];
    return '<article class="v4-news"><div class="v4-meta">'+esc(a.source||"Publisher")+' · '+esc(sourceType(a))+(extra?" · "+esc(extra):"")+'</div><h3>'+esc(a.title)+'</h3>'+(description?'<p>'+esc(description)+'</p>':"")+(earnings.length?'<div class="v4-earnings">'+earnings.map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join("")+'</div>'+note("Extracted from reported results; confirm currency, units and period in the source."):"")+(why?'<details><summary>Why it matters</summary><p>'+esc(why)+'</p>'+note("Interpretation; verify against the original report.")+'</details>':"")+'<div class="v4-news-foot">'+link(a.link,a.source_kind==="official_feed"?"Official document":"Original report")+(a.published_iso?'<span>'+esc(timestamp(a.published_iso))+'</span>':"")+'</div></article>';
  };
  function narrative(d){
    const n=asset(d,"^NSEI"),s=asset(d,"^BSESN"),q=Object.values(d.stock_quotes||{}).filter(x=>num(x?.change_pct)),
      sectors=arr(d.sectors).filter(x=>num(x?.change_pct)).slice().sort((a,b)=>b.change_pct-a.change_pct),stories=ranked(d.articles);
    const parts=[];
    if(num(n?.change_pct)||num(s?.change_pct)){
      const values=[["Nifty 50",n],["Sensex",s]].filter(x=>num(x[1]?.change_pct)).map(([name,a])=>name+" "+(a.change_pct>0?"rose ":a.change_pct<0?"fell ":"was unchanged ")+Math.abs(a.change_pct).toFixed(2)+"%");
      const rises=q.filter(x=>x.change_pct>0).length,falls=q.filter(x=>x.change_pct<0).length;
      parts.push({label:"Where markets stand",text:values.join("; ")+". "+(q.length?rises+" tracked shares rose and "+falls+" fell.":""),term:"Market breadth"});
    }
    if(sectors.length)parts.push({label:"Where performance differs",text:sectors[0].label+" was the strongest tracked sector ("+signed(sectors[0].change_pct)+")"+(sectors.length>1?", while "+sectors.at(-1).label+" was the weakest ("+signed(sectors.at(-1).change_pct)+").":".")});
    if(stories.length)parts.push({label:"What is in the news",text:"Among the highest-ranked reports: "+stories[0].title+".",link:stories[0].link,source:stories[0].source});
    return parts;
  }
  function difference(current,previous){
    if(!previous||!dateOK(previous.date)||previous.date>=current.date)return null;
    const rows=[];
    for(const [sym,label] of [["^NSEI","Nifty 50"],["^BSESN","Sensex"],["INR=X","USD/INR"],["BZ=F","Brent crude"],["^INDIAVIX","India VIX"]]){
      const a=asset(current,sym),b=asset(previous,sym);
      if(num(a?.price)&&num(b?.price)&&b.price>0)rows.push({label,current:a.price,previous:b.price,change:100*(a.price/b.price-1),sameDate:a.quote_date&&a.quote_date===b.quote_date});
    }
    const ak=new Set(arr(previous.articles).flatMap(a=>[key(a),titleKey(a.title),...arr(a.related_sources).map(r=>url(r.link))]));
    const news=ranked(current.articles).filter(a=>!ak.has(key(a))&&!ak.has(titleKey(a.title)));
    const m1=current.macro_regime?.score,m0=previous.macro_regime?.score;
    return {date:previous.date,rows,news,score:num(m1)&&num(m0)?m1-m0:null,oldMood:previous.macro_regime?.label,newMood:current.macro_regime?.label};
  }
  const pathways={
    oil:{title:"Crude oil",symbol:"BZ=F",intro:"India imports crude oil, so a sustained change in its price can affect costs across the economy.",up:["Higher import costs","Fuel and input costs may increase","Margins can tighten for oil-dependent firms","Inflation and policy expectations may shift"],down:["Lower import costs","Fuel and input costs may ease","Oil-dependent firms may see lower expenses","Inflation pressure could ease"],affected:["Airlines","Paints & chemicals","Oil producers"],term:"Crude oil"},
    rates:{title:"Interest rates",symbol:null,intro:"Policy rates affect borrowing costs and economic activity over time. RBI announcements must be verified separately.",up:["Higher policy rates","Borrowing can become more expensive","Demand and investment may slow","Rate-sensitive sectors may face pressure"],down:["Lower policy rates","Borrowing may become cheaper","Credit demand and investment may improve","Rate-sensitive businesses may benefit"],affected:["Banks","Real estate","Automobiles"],term:"Repo rate"},
    fx:{title:"Dollar & rupee",symbol:"INR=X",intro:"USD/INR measures rupees per dollar. A higher reading means a weaker rupee relative to the dollar.",up:["More rupees per US dollar","Imported inputs can cost more","Exporters may receive more rupees per dollar","Effects vary with currency hedges and costs"],down:["Fewer rupees per US dollar","Imported inputs may cost less","Exporters may receive fewer rupees per dollar","Effects depend on hedging and business mix"],affected:["IT exporters","Oil importers","Pharma"],term:"USD/INR"},
    global:{title:"Global equity markets",symbol:"^GSPC",intro:"Global market moves can influence risk appetite, but Indian stocks also respond to local conditions.",up:["Global equities strengthen","Risk appetite may improve","Capital flows and valuations may respond","Domestic market impact varies by sector"],down:["Global equities weaken","Investors may become more cautious","Capital flows and valuations may come under pressure","Domestic resilience depends on local factors"],affected:["IT","Financial services","Export businesses"],term:"Market sentiment"}
  };
  const lenses=[
    {id:"regulation",label:"Regulatory radar",description:"Regulator notices and policy coverage; verify operative requirements from the original authority.",patterns:[/\b(sebi|rbi|mca|cbdt|cbic|gst|circular|notification|regulation|regulator|finance ministry|income tax|taxation)\b/i],term:"Repo rate"},
    {id:"reporting",label:"Financial reporting",description:"Accounting standards, disclosures and financial statement developments.",patterns:[/\b(ind\s*as|ifrs|accounting standards?|financial reporting|disclosure|audit standards?|restatement)\b/i],term:"Ind AS"},
    {id:"governance",label:"Corporate governance",description:"Reported board, auditor, compliance and related-party developments; a report is not a finding of wrongdoing.",patterns:[/\b(auditor|audit committee|governance|related.party|independent director|board resignation|fraud allegation|whistleblower|insider trading|compliance)\b/i]},
    {id:"earnings",label:"Earnings explained",description:"Reported results and earnings metrics, with source attribution.",patterns:[/\b(earnings|quarterly results|revenue|net profit|ebitda|profit after tax|cash flow)\b/i],term:"Earnings"},
    {id:"economy",label:"Economy monitor",description:"GDP, inflation, exchange rates, yields and macroeconomic developments.",patterns:[/\b(gdp|inflation|cpi|wpi|repo rate|interest rates?|fiscal deficit|trade deficit|industrial production|economy|economic growth|rupee|bond yields?)\b/i],term:"GDP"},
    {id:"ipo",label:"IPO explained",description:"Reported offerings and listings. Issue figures in the existing tracker remain seeded, not live.",patterns:[/\b(ipo|initial public offering|public issue|listing|price band|subscription)\b/i],term:"IPO"},
    {id:"policy",label:"Policy impact",description:"Reported policy decisions and possible business implications; not a legal opinion.",patterns:[/\b(budget|policy|tariff|subsidy|tax|gst|customs|finance ministry|monetary policy|government scheme)\b/i]}
  ];
  function lensMatches(a,lens){
    const text=[a.title,a.summary,a.policy_note,a.category,a.event_type].map(clean).join(" ");
    return lens.patterns.some(r=>r.test(text))||(lens.id==="regulation"&&a.policy_flag===true)||(lens.id==="earnings"&&!!a.earnings)||(lens.id==="ipo"&&a.category==="IPO");
  }
  function companyTimeline(snapshots,symbol){
    const days=snapshots.filter(s=>dateOK(s?.date)).slice().sort((a,b)=>b.date.localeCompare(a.date)),seen=new Set(),stories=[];
    for(const d of days)for(const a of ranked(d.articles)){if(arr(a.tickers).some(t=>t.symbol===symbol)&&!seen.has(key(a))){seen.add(key(a));stories.push({...a,snapshotDate:d.date});}}
    return {stories,quotes:days.map(s=>({date:s.date,quote:s.stock_quotes?.[symbol]})).filter(v=>num(v.quote?.price))};
  }
  function weeklySummary(snapshots){
    const dates=new Map();for(const d of snapshots)if(dateOK(d?.date))dates.set(d.date,d);
    const days=[...dates.values()].sort((a,b)=>a.date.localeCompare(b.date)),first=days[0],last=days.at(-1),a=asset(first,"^NSEI"),b=asset(last,"^NSEI");
    const move=days.length>1&&num(a?.price)&&num(b?.price)&&a.price>0&&(!a.quote_date||!b.quote_date||a.quote_date!==b.quote_date)?100*(b.price/a.price-1):null;
    return {days,first:first?.date,last:last?.date,move,stories:ranked(days.flatMap(x=>arr(x.articles))).slice(0,5),mood:last?.macro_regime?.label};
  }
  // Offline test seam: pure derivations are deliberately independent of the browser.
  let current=null,factor="oil",direction="up",chosenLens="regulation",symbol="",generation=0,archiveCache=new Map(),weeklyMemo=null;
  const getDates=()=>typeof archiveDates==="undefined"?[]:arr(archiveDates).filter(dateOK);
  function previousDates(d,count=7){const start=new Date(d.date+"T12:00:00Z");start.setUTCDate(start.getUTCDate()-(count-1));return [...new Set(getDates().filter(x=>x>=start.toISOString().slice(0,10)&&x<d.date))].sort().reverse();}
  async function loadDate(d){
    if(!dateOK(d))throw Error("Invalid date");
    if(!archiveCache.has(d)){const promise=fetch("data/archive/"+encodeURIComponent(d)+".json",{cache:"no-store"}).then(r=>{if(!r.ok)throw Error("Archive unavailable");return r.json();}).then(s=>{if(s.date!==d)throw Error("Archive mismatch");return s;}).catch(e=>{archiveCache.delete(d);throw e;});archiveCache.set(d,promise);}
    return archiveCache.get(d);
  }
  const page=()=>$("market-main")?.dataset.page||"today";
  function renderEdition(d){
    const bits=narrative(d);
    const official=arr(d.advisory_updates?.items).filter(a=>officialUrl(a.link,a.source));
    const source=clean(d.brief_source)||"Snapshot data";
    $("v4-edition").innerHTML='<div class="v4-edition-grid"><article class="v3-card v4-narrative">'+section("Market story",'<span class="v4-meta">Data-led recap</span>')+(bits.length?bits.map(b=>'<div class="v4-narrative-row"><h3>'+esc(b.label)+'</h3><p>'+esc(b.text)+'</p>'+(b.term?'<button type="button" class="v4-term" data-term="'+esc(b.term)+'">'+esc(b.term)+' ⓘ</button>':"")+(b.link?link(b.link,b.source||"Original report"):"")+'</div>').join(""):noData("No usable context in this snapshot."))+note("The reports and market moves are presented together, not as proven cause and effect.")+'</article><article class="v3-card v4-edit-side">'+section("Since the previous briefing")+'<div id="v4-change" aria-live="polite">'+note("Checking the archive…")+'</div></article></div>'+
      '<div class="v4-crosslinks"><button type="button" data-page-link="explore"><span><strong>Understand market moves</strong><small>Interactive cause & effect and company stories</small></span><span aria-hidden="true">→</span></button><button type="button" data-page-link="advisory"><span><strong>AA Advisory Lens</strong><small>'+esc(official.length?official.length+" regulator feed entries in this snapshot":"Policy, accounting and corporate governance")+'</small></span><span aria-hidden="true">→</span></button></div><p class="v4-meta">Snapshot synthesis: '+esc(source)+' · Quotes may use different market dates.</p>';
    renderChange(d);
  }
  async function renderChange(d){
    const id=generation,host=$("v4-change");if(!host)return;
    const prior=getDates().filter(x=>x<d.date).sort().at(-1);
    if(!prior){host.innerHTML=noData("No earlier archived briefing is available for comparison.");return;}
    try{const old=await loadDate(prior);if(id!==generation||d!==current||host!==$("v4-change"))return;
      const delta=difference(d,old);if(!delta){host.innerHTML=noData("No comparable archive.");return;}
      host.innerHTML='<p class="v4-meta">Compared with '+esc(day(delta.date))+'</p>'+delta.rows.slice(0,4).map(x=>'<div class="v4-compare-row"><span>'+esc(x.label)+'</span><strong class="'+tone(x.change)+'">'+(x.sameDate?"Same quote date":signed(x.change))+'</strong></div>').join("")+(delta.score!==null?'<div class="v4-compare-row"><span>Market mood</span><strong>'+esc(delta.oldMood||"—")+' → '+esc(delta.newMood||"—")+' ('+signed(delta.score," pts")+')</strong></div>':"")+'<div class="v4-narrative-row"><h3>'+delta.news.length+' newly seen reports</h3>'+delta.news.slice(0,2).map(a=>'<p>'+esc(a.title)+' '+link(a.link,"Source")+'</p>').join("")+'</div>'+note("Changes compare archived snapshots, not necessarily consecutive trading sessions. Newly seen means absent from the earlier feed.");
    }catch{if(id===generation&&host===$("v4-change"))host.innerHTML=noData("Previous briefing could not be retrieved. Try Refresh.");}
  }
  function renderExplorer(d){
    const q=pathways[factor],observed=q.symbol?asset(d,q.symbol):null;
    const symbols=Object.values(d.stock_quotes||{}).filter(x=>x?.symbol&&x?.label).sort((a,b)=>String(a.label).localeCompare(String(b.label)));
    if(!symbols.some(x=>x.symbol===symbol))symbol=symbols[0]?.symbol||"";
    $("v4-explore").innerHTML=heading("Understand the markets.","Explore how economic changes can influence businesses, and trace company stories beyond a single headline.")+
      '<article class="v3-card v4-explainer">'+section("Cause & effect explorer")+'<div class="v4-pills" role="group" aria-label="Economic factor">'+Object.entries(pathways).map(([id,item])=>'<button type="button" data-v4-factor="'+id+'" aria-pressed="'+String(factor===id)+'">'+esc(item.title)+'</button>').join("")+'</div><div class="v4-factor-head"><div><h3>'+esc(q.title)+'</h3><p>'+esc(q.intro)+'</p><button type="button" data-term="'+esc(q.term)+'" class="v4-term">'+esc(q.term)+' ⓘ</button></div>'+(observed?'<div class="v4-observation"><span>Latest reported move</span><strong class="'+tone(observed.change_pct)+'">'+signed(observed.change_pct)+'</strong><small>'+esc(price(observed.price))+' · '+esc(observed.quote_date||"Quote date unavailable")+'</small></div>':"")+'</div><div class="v4-pills" role="group" aria-label="Hypothetical direction"><button type="button" data-v4-direction="up" aria-pressed="'+String(direction==="up")+'">If it rises ↑</button><button type="button" data-v4-direction="down" aria-pressed="'+String(direction==="down")+'">If it falls ↓</button></div><div class="v4-path">'+q[direction].map((x,i)=>'<div><span>'+esc(x)+'</span>'+(i<3?'<i aria-hidden="true">→</i>':"")+'</div>').join("")+'</div><p class="v4-meta">Industries to understand: '+esc(q.affected.join(" · "))+'</p>'+note("Hypothetical economic channels, not a prediction or causal explanation of today’s move.")+'</article>'+
      '<article class="v3-card">'+section("Company stories")+'<label class="v4-company-field">Search companies<input id="v5-company-search" type="search" placeholder="Company name or symbol" autocomplete="off"></label><label class="v4-company-field">Choose a tracked company <select id="v4-company">'+symbols.map(x=>'<option value="'+esc(x.symbol)+'"'+(x.symbol===symbol?" selected":"")+'>'+esc(x.company_name&&x.company_name!==x.label?x.label+" — "+x.company_name:x.label)+'</option>').join("")+'</select></label><div id="v4-company-result" aria-live="polite"></div></article>'+
      '<article class="v3-card">'+section("Weekly market review")+'<p class="v3-muted">Rolling seven-calendar-day edition ending on the selected snapshot date.</p><div id="v4-weekly" aria-live="polite">'+note("Loading available briefings…")+'</div></article>';
    renderCompany(d,[d],false);
  }
  function renderCompany(d,days,partial){
    const host=$("v4-company-result");if(!host)return;
    const q=d.stock_quotes?.[symbol];if(!q){host.innerHTML=noData("No tracked equity is available.");return;}
    const timeline=companyTimeline(days,symbol),shown=timeline.stories.slice(0,8);
    host.innerHTML='<div class="v4-company-stats"><div><span>Latest available price</span><strong>₹'+esc(price(q.price))+'</strong></div><div><span>Reported daily move</span><strong class="'+tone(q.change_pct)+'">'+signed(q.change_pct)+'</strong></div><div><span>Quote date</span><strong>'+esc(q.quote_date||"—")+'</strong></div><button type="button" class="v3-secondary" data-entity="'+esc(symbol)+'">Company details →</button></div><h3 class="v4-subhead">Coverage timeline</h3>'+(shown.length?'<div class="v4-timeline">'+shown.map(a=>'<div><span class="v4-timeline-date">'+esc(day(a.snapshotDate))+'</span>'+story(a)+'</div>').join("")+'</div>':noData("No explicitly tagged coverage for this company in the loaded briefings."))+
      '<details><summary>Compare archived prices</summary>'+timeline.quotes.map(x=>'<div class="v4-compare-row"><span>'+esc(day(x.date))+'</span><strong>₹'+esc(price(x.quote.price))+'</strong></div>').join("")+'</details>'+note((partial?"Some archives could not be loaded. ":"")+"Coverage is based on the publisher stories tagged to this company, not all exchange announcements.");
  }
  async function loadWeek(d){
    if(weeklyMemo?.date===d.date&&weeklyMemo?.stamp===d.updated_at)return weeklyMemo.result;
    const dates=previousDates(d,7),results=await Promise.allSettled(dates.map(loadDate));
    const result={days:[d,...results.filter(r=>r.status==="fulfilled").map(r=>r.value)],failed:results.filter(r=>r.status==="rejected").length};
    if(current===d)weeklyMemo={date:d.date,stamp:d.updated_at,result};
    return result;
  }
  async function hydrateExplorer(d){
    const id=generation;
    try{const result=await loadWeek(d);if(id!==generation||d!==current||page()!=="explore")return;
      renderCompany(d,result.days,!!result.failed);const w=weeklySummary(result.days),host=$("v4-weekly");
      host.innerHTML='<div class="v4-company-stats"><div><span>Edition period</span><strong>'+esc(day(w.first))+' – '+esc(day(w.last))+'</strong></div><div><span>Nifty snapshot-to-snapshot</span><strong class="'+tone(w.move)+'">'+signed(w.move)+'</strong></div><div><span>Available briefings</span><strong>'+w.days.length+'</strong></div></div><h3 class="v4-subhead">Notable reported developments</h3>'+(w.stories.length?w.stories.map(a=>'<div class="v4-week-story"><strong>'+esc(a.title)+'</strong>'+link(a.link,a.source||"Source")+'</div>').join(""):noData("No news coverage in available snapshots."))+note((result.failed?result.failed+" archive(s) unavailable. ":"")+"This review is assembled automatically from available archived coverage; it is not a complete trading-week performance report.");
    }catch{if(id===generation&&$("v4-weekly"))$("v4-weekly").innerHTML=noData("Weekly review unavailable.");}
  }
  const authorities=[["SEBI","https://www.sebi.gov.in/"],["RBI","https://www.rbi.org.in/"],["MCA","https://www.mca.gov.in/"],["Income Tax Department","https://www.incometax.gov.in/"],["GST Council","https://gstcouncil.gov.in/"],["ICAI","https://www.icai.org/"],["Ministry of Statistics","https://www.mospi.gov.in/"]];
  function renderAdvisory(d){
    const lens=lenses.find(x=>x.id===chosenLens)||lenses[0],articles=ranked(d.articles).filter(a=>lensMatches(a,lens));
    const official=arr(d.advisory_updates?.items).filter(a=>officialUrl(a.link,a.source));
    const relevant=official.filter(a=>lens.id==="regulation"||lensMatches(a,lens));
    const feeds=arr(d.advisory_updates?.feeds);
    $("v4-advisory").innerHTML=heading("AA Advisory Lens.","Regulatory, accounting and corporate developments, organised by professional relevance.")+
      '<div class="v4-lens-layout"><aside class="v3-card v4-lens-nav"><h2>Coverage</h2><nav aria-label="Advisory topics">'+lenses.map(l=>'<button data-v4-lens="'+l.id+'" type="button" aria-pressed="'+String(l.id===lens.id)+'"><span>'+esc(l.label)+'</span><span>'+ranked(d.articles).filter(a=>lensMatches(a,l)).length+'</span></button>').join("")+'</nav></aside><section class="v4-lens-content"><article class="v3-card">'+section(lens.label)+(lens.term?'<button class="v4-term" data-term="'+esc(lens.term)+'" type="button">'+esc(lens.term)+' ⓘ</button>':"")+'<p class="v3-muted">'+esc(lens.description)+'</p>'+
      (lens.id==="economy"?'<div class="v4-econ-grid">'+[["^TNX","US 10Y yield"],["INR=X","USD/INR"],["BZ=F","Brent crude"],["DX-Y.NYB","Dollar index"]].map(([sym,label])=>{const q=asset(d,sym);return '<div><span>'+esc(label)+'</span><strong>'+esc(price(q?.price))+'</strong><small>'+esc(q?.quote_date||"Date unavailable")+'</small></div>';}).join("")+'</div>':"")+
      (lens.id==="ipo"?'<p>'+jump("ipo","Open existing IPO tracker")+'</p>':"")+'</article>'+
      '<article class="v3-card">'+section("Direct regulator feeds")+(relevant.length?relevant.slice(0,12).map(a=>'<div class="v4-official"><span class="v4-meta">'+esc(a.source)+' · '+esc(a.category)+' · '+esc(a.published_iso?timestamp(a.published_iso):"Publication date unavailable")+'</span><h3>'+esc(a.title)+'</h3>'+link(officialUrl(a.link,a.source),"Official document")+'</div>').join(""):noData("No relevant direct official feed entries in this snapshot. Use the official sites below."))+
      '<details><summary>Feed availability</summary>'+(feeds.length?feeds.map(f=>'<div class="v4-compare-row"><span>'+esc(f.source)+'</span><strong>'+esc(f.ok?"Available":f.count?"Cached · fetch unavailable":"Unavailable")+' · '+esc(timestamp(f.as_of))+'</strong></div>').join(""):note("Older snapshot or regulatory collection not yet run."))+'</details>'+note("Only validated RBI and SEBI domain links from direct RSS feeds are listed here. Other authorities are linked below; their sites are not automatically monitored.")+'</article>'+
      '<article class="v3-card">'+section("Publisher coverage",'<span class="v4-meta">'+articles.length+' matching stories</span>')+(articles.length?articles.slice(0,12).map(a=>story(a)).join(""):noData("No matching publisher reports in this snapshot."))+note("Topic matches use keywords and reported classifications. They do not establish legal applicability, compliance status, or a recommendation.")+'</article></section></div>'+
      '<article class="v3-card">'+section("Official reference desk")+'<div class="v4-authorities">'+authorities.map(([n,u])=>link(u,n)).join("")+'</div>'+note("Confirm current rules, effective dates and applicability at the authority’s original documents. The Lens is informational, not professional advice.")+'</article>';
  }
  function renderCalendar(d){
    const events=arr(d.events).filter(e=>e&&clean(e.title)).slice(); // Preserve source order; do not infer chronology of vague date hints.
    $("v4-calendar").innerHTML='<article class="v3-card">'+section("Reported event timeline")+(events.length?'<div class="v4-events">'+events.map(e=>'<div><span>'+esc(e.date_hint||"Date to confirm")+'</span><div><h3>'+esc(e.title)+'</h3><p>'+esc(e.type||"Reported event")+'</p></div></div>').join("")+'</div>':noData("No reported events were extracted for this snapshot."))+note((d.events_as_of?"Event extraction: "+timestamp(d.events_as_of)+". ":"")+"Date hints may be tentative; check issuer or authority announcements.")+'</article>';
  }
  function renderEvidence(d){
    const ai=arr(d.articles).filter(a=>a.editorial).length;
    $("v4-intelligence").innerHTML='<details class="v3-card v4-evidence"><summary><strong>How to read the evidence</strong><span class="v4-meta">Source guide</span></summary><div class="v4-evidence-grid"><div><h3>Publisher report</h3><p>Original headline and reported context; verify at the linked publisher.</p></div><div><h3>AI-assisted context</h3><p>'+ai+' articles contain editorial context. Interpretation may be incomplete or wrong.</p></div><div><h3>Official announcement</h3><p>Direct regulator feeds are separated in AA Lens; a media report is not an official circular.</p></div><div><h3>Snapshot data</h3><p>Prices reflect available quotes and may differ by market and quote date. IPO tracker figures may be seeded.</p></div></div></details>';
  }
  function refreshPage(){
    if(!current?.date)return;
    if(page()==="explore"){renderExplorer(current);hydrateExplorer(current);}
    if(page()==="advisory")renderAdvisory(current);
    if(page()==="today")renderEdition(current);
  }
  function onSnapshot(d){
    if(!dateOK(d?.date))return;
    current=d;generation++;weeklyMemo=null;
    archiveCache.delete(d.date);
    renderEdition(d);renderCalendar(d);renderEvidence(d);
    if(page()==="explore"){renderExplorer(d);hydrateExplorer(d);}
    if(page()==="advisory")renderAdvisory(d);
  }
  document.addEventListener("click",e=>{
    const f=e.target.closest("[data-v4-factor]"),r=e.target.closest("[data-v4-direction]"),l=e.target.closest("[data-v4-lens]");
    if(!current)return;
    if(f&&pathways[f.dataset.v4Factor]){factor=f.dataset.v4Factor;renderExplorer(current);hydrateExplorer(current);$("v4-explore").querySelector('[data-v4-factor="'+factor+'"]')?.focus({preventScroll:true});}
    else if(r&&["up","down"].includes(r.dataset.v4Direction)){direction=r.dataset.v4Direction;renderExplorer(current);hydrateExplorer(current);$("v4-explore").querySelector('[data-v4-direction="'+direction+'"]')?.focus({preventScroll:true});}
    else if(l&&lenses.some(v=>v.id===l.dataset.v4Lens)){chosenLens=l.dataset.v4Lens;renderAdvisory(current);$("v4-advisory").querySelector('[data-v4-lens="'+chosenLens+'"]')?.focus({preventScroll:true});}
  });
  document.addEventListener("input",e=>{
    if(e.target.id!=="v5-company-search"||!current)return;
    const sel=$("v4-company"),query=e.target.value.trim().toLowerCase();
    if(!sel)return;
    const quotes=Object.values(current.stock_quotes||{}).filter(q=>q?.symbol&&q?.label);
    const matches=quotes.filter(q=>[q.label,q.symbol,q.company_name].filter(Boolean).join(" ").toLowerCase().includes(query)).sort((a,b)=>a.label.localeCompare(b.label));
    const currentQuote=quotes.find(q=>q.symbol===symbol);
    if(currentQuote&&!matches.some(q=>q.symbol===symbol))matches.unshift(currentQuote);
    sel.replaceChildren(...matches.map(q=>new Option(q.label+(q.company_name&&q.company_name!==q.label?" — "+q.company_name:""),q.symbol)));
    sel.value=symbol;
    sel.setAttribute("aria-label",matches.length+" available company options");
  });
  document.addEventListener("change",e=>{if(e.target.id==="v4-company"&&current){symbol=e.target.value;renderCompany(current,[current],false);hydrateExplorer(current);}});
  document.addEventListener("markets:snapshot",e=>onSnapshot(e.detail.data));
  document.addEventListener("markets:archives",()=>{weeklyMemo=null;if(current&&page()==="today")renderChange(current);if(current&&page()==="explore")hydrateExplorer(current);});
  document.addEventListener("markets:navigate",refreshPage);
  if(typeof snapshot!=="undefined"&&snapshot?.date)onSnapshot(snapshot);
})();
