/* Markets 6 — additive public editorial, economic and research views. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id), arr=x=>Array.isArray(x)?x:[], num=x=>typeof x==="number"&&Number.isFinite(x);
  const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const safe=x=>{try{const u=new URL(x);return /^https?:$/.test(u.protocol)?u.href:"";}catch{return "";}};
  const link=(url,label)=>safe(url)?'<a class="v6-link" href="'+esc(safe(url))+'" target="_blank" rel="noopener noreferrer">'+esc(label)+' ↗</a>':"";
  const pct=x=>num(x)?(x>0?"+":"")+x.toFixed(2)+"%":"—", tone=x=>num(x)?x>0?"v3-up":x<0?"v3-down":"":"";
  const fmt=x=>num(x)?x.toLocaleString("en-IN",{maximumFractionDigits:2}):"—", str=x=>typeof x==="string"?x:"";
  const dateOK=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||"");
  const date=(x)=>dateOK(x)?new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"}).format(new Date(x+"T12:00:00+05:30")):"Not available";
  const timestamp=x=>{const d=new Date(x||"");return Number.isFinite(+d)?new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit",timeZone:"Asia/Kolkata"}).format(d)+" IST":"Not available";};
  const moveDay=(d,n)=>{const a=new Date(d+"T12:00:00Z");a.setUTCDate(a.getUTCDate()+n);return a.toISOString().slice(0,10);};
  const asDate=x=>{try{return new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Kolkata"}).format(new Date(x));}catch{return "";}};
  const heading=(title,desc)=>'<div class="v6-heading"><h1>'+esc(title)+'</h1><p>'+esc(desc)+'</p></div>';
  const section=(title,desc="")=>'<div class="v6-heading v6-subhead"><h2>'+esc(title)+'</h2>'+(desc?'<p>'+esc(desc)+'</p>':"")+'</div>';
  const card=(html,cl="")=>'<div class="v6-card '+cl+'">'+html+'</div>';
  const action=(label,page)=>'<button class="v6-button" data-page-link="'+page+'">'+esc(label)+' →</button>';
  const term=(key)=>'<button type="button" class="v6-term" data-v6-term="'+esc(key)+'">'+esc(key)+'</button>';
  const source=a=>link(a?.link,a?.source||"Original story");
  const getQ=(d,s)=>[...arr(d?.indices),...arr(d?.indices_global),...arr(d?.sectors)].find(q=>q.symbol===s);
  const nifty=d=>getQ(d,"^NSEI"), sensex=d=>getQ(d,"^BSESN");
  const latestStories=d=>arr(d?.articles).filter(a=>a.title&&a.link).slice().sort((a,b)=>(b.impact_score||0)-(a.impact_score||0)||String(b.published_iso).localeCompare(String(a.published_iso)));
  const cache=new Map();
  async function fetchJSON(path, fresh=false){
    if(!fresh&&cache.has(path))return cache.get(path);
    try{const r=await fetch(path,{cache:"no-store"});if(!r.ok)return null;const j=await r.json();cache.set(path,j);return j;}catch{return null;}
  }
  const edition=(day,kind)=>dateOK(day)?fetchJSON("data/editions/"+day+"-"+kind+".json"):Promise.resolve(null);
  let data=null, page="today", editionMode="latest", periodMode="week", sectorMode="day", industryMode="All", libraryQuery="", libraryCategory="All", generation=0, archiveDays=[], macro=null, annual=null, macroLoading=false;
  const glossary={
    "Nifty 50":"An index of 50 large Indian companies. A move of 1% describes the weighted index, not every constituent.",
    "Sensex":"The benchmark of 30 prominent BSE-listed companies. It can move differently from the broader market.",
    "Market breadth":"The count of tracked shares rising, falling or unchanged. Breadth can be positive even when a weighted index falls.",
    "VIX":"Expected volatility inferred from options prices. Higher VIX suggests larger expected swings, not necessarily a fall.",
    "USD/INR":"Rupees needed for one dollar. A rising value generally means a weaker rupee; effects vary with a company's foreign currency exposure.",
    "Brent crude":"An international crude oil benchmark. Higher oil can raise India's import costs, but producers and consumers have different exposures.",
    "Repo rate":"The RBI's policy lending rate against eligible securities. It can influence borrowing costs over time.",
    "GDP":"The value of final goods and services produced in an economy. Real GDP adjusts for changing prices.",
    "CPI":"Consumer Price Index: a measure of changes in a representative basket of consumer prices.",
    "GST":"Goods and Services Tax. Gross collections include tax receipts before refunds and can be influenced by compliance and nominal prices.",
    "P/E":"Share price divided by earnings per share. It is one input when assessing valuation, not a measure of guaranteed value.",
    "Beta":"Historical sensitivity of a security's returns to a benchmark; it can change and is not a forecast.",
    "IPO":"Initial public offering. An issue price, subscription figure or grey market premium does not guarantee a listing return.",
    "Sector rotation":"Changes in relative performance across industries. Relative strength is distinct from absolute gains.",
    "Basis points":"One basis point is 0.01 percentage points; 25 basis points means 0.25 percentage points.",
    "Year-on-year":"Comparing a variable with the same period one year earlier, often to reduce seasonal effects.",
    "Market capitalisation":"Share price multiplied by shares outstanding. A change in share price changes the company's market value.",
    "Real return":"An investment return adjusted for inflation, which helps describe changes in purchasing power."
  };
  const lessons=[
    {id:"index",cat:"Markets",title:"How can Nifty fall when most shares rise?",parts:[["The weighted index","Nifty is influenced more by large index members. A few highly weighted shares can pull it down."],["What breadth measures","Breadth counts how many tracked companies rise or fall, rather than weighting them by size."],["Read the two together","Compare the index move with the breadth counts and sector leaders before concluding that an entire market moved in one direction."]]},
    {id:"rates",cat:"Economy",title:"Why interest rates matter to everyday investors",parts:[["Cost of money","Changes in policy rates can influence borrowing, deposits and discount rates used to value future earnings."],["Different businesses","Banks, leveraged companies and consumers may be affected differently; the speed of transmission varies."],["What to follow","Read the official policy statement, inflation release and subsequent lending data, not just the headline rate."]]},
    {id:"inflation",cat:"Economy",title:"Inflation, GDP and the economy",parts:[["Prices and output","Inflation tracks price changes; real GDP tracks inflation-adjusted output. They answer different questions."],["A slower rate is not cheaper prices","If inflation declines but stays positive, consumer prices are still rising, just more slowly."],["Dates matter","Compare matching periods and distinguish provisional releases from revised estimates."]]},
    {id:"currency",cat:"Markets",title:"How the rupee and crude oil connect",parts:[["Import bills","A weaker rupee or higher crude price can raise import costs in local currency."],["Export revenue","Exporters with foreign-currency income may respond differently; hedging and imported costs also matter."],["Look beyond direction","Consider both oil and exchange rates, actual company disclosures and whether costs can be passed on."]]},
    {id:"ipo",cat:"Markets",title:"Understanding IPO subscriptions and listing risk",parts:[["Demand is not a return","Subscription measures bids relative to shares offered; it does not guarantee price performance."],["Unofficial indicators","Grey market premiums are unofficial and may change or be unavailable."],["Read the offer documents","Check company financials, risk factors, use of proceeds, dates and official exchange filings."]]},
    {id:"policy",cat:"Policy",title:"How to read an RBI or SEBI announcement",parts:[["Start with the regulator","Identify the original circular, press release or notification and its date."],["Identify the scope","Determine which entities are covered, when provisions apply and whether a proposal is final."],["Separate impact from fact","A potential effect on earnings or compliance is an interpretation, not something the regulator has forecast."]]},
    {id:"outlook",cat:"Research",title:"Reading a market outlook without treating it as a prediction",parts:[["A scenario is conditional","An outlook names conditions that may support or pressure the market; it cannot promise tomorrow's direction."],["Compare like with like","Compare the recorded outlook timestamp with the next actual session, not a later rewritten copy."],["Review evidence","Record what happened, identify missing information and avoid scoring qualitative questions as accurate forecasts."]]}
  ];
  const industries=[
    ["IT",/\b(it sector|information technology|software|tcs|infosys|wipro|hcl tech|artificial intelligence|technology exports)\b/i,"Technology demand, export revenue and client spending"],
    ["Auto",/\b(auto(?:mobile|motive|s)?|electric vehicles?|electric buses?|maruti|mahindra|tata motors|evs?|vehicle sales)\b/i,"Vehicle demand, financing and input costs"],
    ["Pharma",/\b(pharma(?:ceutical)?s?|drug|usfda|healthcare|hospital|medicine|biotech)\b/i,"Product approvals, pricing and health demand"],
    ["FMCG",/\b(fmcg|consumer goods|retail|food prices|rural demand|consumption|hindustan unilever)\b/i,"Consumer demand, input costs and margins"],
    ["Metal",/\b(metals?|steel|aluminium|copper|iron ore|mining|zinc)\b/i,"Commodity prices, demand and trade policy"],
    ["Energy",/\b(crude|oil|gas|energy|power|solar|renewables?|refin(?:ery|ing)|electricity)\b/i,"Fuel prices, power demand and investment"],
    ["Realty",/\b(real estate|realty|housing|property|construction|mortgage)\b/i,"Borrowing costs, housing demand and development"],
    ["Fin Services",/\b(bank(?:s|ing)?|nbfc|insurance|financial services|lending|credit|repo rate|rbi|sebi)\b/i,"Credit growth, rates, liquidity and regulation"]
  ];
  function dialog(title,body,downloadText=""){
    let d=$("v6-reader");if(!d){d=document.createElement("dialog");d.id="v6-reader";d.className="v6-dialog";document.body.append(d);}
    if(d.open)d.close();
    d.innerHTML='<div class="v6-reader-bar"><div id="v6-progress"></div></div><div class="v6-reader-controls"><strong>AA Advisory · Reading view</strong><button type="button" class="v6-button" data-v6-close aria-label="Close reading view">Close ×</button></div><div class="v6-reader-body" tabindex="0"><h2>'+esc(title)+'</h2>'+body+(downloadText?'<button class="v6-button" data-v6-reader-download>Download report</button>':"")+'</div>';
    d.querySelector("[data-v6-close]").onclick=()=>d.close();
    const bd=d.querySelector(".v6-reader-body");bd.addEventListener("scroll",()=>{const max=bd.scrollHeight-bd.clientHeight;$("v6-progress").style.width=(max>0?bd.scrollTop/max*100:100)+"%";},{passive:true});
    if(downloadText)d.querySelector("[data-v6-reader-download]").onclick=()=>download(title,downloadText);
    d.showModal();bd.focus();
  }
  function download(title,body){
    const blob=new Blob([title+"\nAA Advisory\n\n"+body],{type:"text/plain;charset=utf-8"});const u=URL.createObjectURL(blob);
    const a=document.createElement("a");a.href=u;a.download=title.toLowerCase().replace(/[^a-z0-9]+/g,"-")+".txt";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);
  }
  function pill(label,mode,key,active){return '<button type="button" class="v6-pill" data-v6-'+mode+'="'+esc(key)+'" aria-pressed="'+String(active===key)+'">'+esc(label)+'</button>';}
  // Market evidence board: all comparisons calculated from dated prices already in the snapshot.
  function pulseHistory(q){
    const map=new Map();
    for(const h of arr(q?.history))if(dateOK(h?.date)&&num(h.close)&&h.close>0)map.set(h.date,h.close);
    return [...map.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([day,close])=>({day,close}));
  }
  function pulseWindow(q,day,n=20){
    const h=pulseHistory(q), i=h.findIndex(x=>x.day===day);
    if(i<n-1)return null;
    const prices=h.slice(i-n+1,i+1), avg=prices.reduce((a,b)=>a+b.close,0)/n;
    return {above:h[i].close>avg,close:h[i].close,average:avg};
  }
  function dailyAt(q,day,priorDay){
    const h=pulseHistory(q), i=h.findIndex(x=>x.day===day);
    if(i<1||priorDay&&h[i-1].day!==priorDay)return null;
    return (h[i].close/h[i-1].close-1)*100;
  }
  function marketReality(d){
    const b=nifty(d), day=b?.quote_date, bh=pulseHistory(b), bi=bh.findIndex(x=>x.day===day);
    if(!dateOK(day)||!b||!num(b.change_pct))return "";
    const previous=bi>0?bh[bi-1].day:null, older=bi>1?bh[bi-2].day:null;
    const stocks=Object.values(d.stock_quotes||{}).filter(q=>q.quote_date===day&&num(q.change_pct));
    const up=stocks.filter(q=>q.change_pct>0).length, down=stocks.filter(q=>q.change_pct<0).length, total=stocks.length;
    const ratio=down?up/down:null, eligible=stocks.map(q=>[q,pulseWindow(q,day)]).filter(([,w])=>w);
    const above=eligible.filter(([,w])=>w.above).length, dma=eligible.length?above/eligible.length*100:null;
    const comparable=previous&&older?eligible.map(([q,w])=>[w,pulseWindow(q,previous),dailyAt(q,previous,older),dailyAt(q,day,previous)]).filter(x=>x[1]&&num(x[2])&&num(x[3])):[];
    const compareNow=comparable.length?100*comparable.filter(x=>x[0].above).length/comparable.length:null;
    const compareOld=comparable.length?100*comparable.filter(x=>x[1].above).length/comparable.length:null;
    const currUp=comparable.filter(x=>x[3]>0).length, oldUp=comparable.filter(x=>x[2]>0).length;
    const delta=num(compareNow)&&num(compareOld)?compareNow-compareOld:null;
    const pf=x=>num(x)?x.toFixed(1)+"%":"Unavailable";
    const deltaText=x=>num(x)?(x>0?"+":"")+x.toFixed(1)+" pts":"—";
    const driver=(title,body,q)=>({title,body,meta:q?.quote_date?date(q.quote_date):""});
    const positive=[],negative=[],changes=[];
    if(total){
      const row=driver(up>down?"Broad-based participation":"Broad market selling",up+" rose, "+down+" fell among "+total+" tracked quotes.",b);
      (up>down?positive:up<down?negative:[]).push(row);
    }
    if(num(dma)){
      const row=driver(dma>=50?"Short-term trend support":"Short-term trend weakness",above+" of "+eligible.length+" eligible shares are above their 20-session average ("+pf(dma)+").",b);
      (dma>=50?positive:negative).push(row);
    }
    function macro(symbol,fallSupport,upTitle,upBody,downTitle,downBody){
      const q=getQ(d,symbol);if(!q||!num(q.change_pct)||!num(q.price)||!q.change_pct)return;
      const rising=q.change_pct>0, support=rising?!fallSupport:fallSupport;
      const label=(symbol==="BZ=F"?"$":symbol==="INR=X"?"₹":"")+fmt(q.price)+(symbol==="^TNX"?"%":"");
      (support?positive:negative).push(driver(rising?upTitle:downTitle,label+" ("+pct(q.change_pct)+"). "+(rising?upBody:downBody),q));
    }
    macro("BZ=F",true,"Crude oil is rising","Higher oil may lift India's import and fuel costs.","Cheaper crude offers relief","Lower crude may reduce import and fuel-cost pressure.");
    macro("INR=X",true,"Rupee weakness","More rupees per dollar may increase local-currency import costs.","Rupee strengthening","A stronger rupee may reduce local-currency import costs.");
    macro("^TNX",true,"US yields moving higher","Higher bond yields can put pressure on equity valuations.","US yields easing","Lower yields can ease valuation pressure.");
    macro("^INDIAVIX",true,"Volatility rising","Higher implied volatility signals wider expected price swings.","Volatility easing","Lower implied volatility indicates reduced expected swings, not guaranteed gains.");
    const sec=arr(d.sectors).filter(q=>q.quote_date===day&&num(q.change_pct)).sort((a,b)=>b.change_pct-a.change_pct);
    if(sec.length){
      let best=sec[0],worst=sec.at(-1);
      if(best.change_pct>0||best.change_pct>b.change_pct)positive.push(driver(best.label+" shows relative resilience",pct(best.change_pct)+" against Nifty "+pct(b.change_pct)+". Relative resilience can occur even in a falling market.",best));
      if(worst.change_pct<0)negative.push(driver(worst.label+" under pressure",pct(worst.change_pct)+" in the quoted session versus Nifty "+pct(b.change_pct)+".",worst));
    }
    if(comparable.length){
      changes.push({title:"Breadth "+(currUp>oldUp?"improved":currUp<oldUp?"deteriorated":"was unchanged"),label:currUp>oldUp?"Improving":currUp<oldUp?"Weakening":"Stable",text:oldUp+" of "+comparable.length+" comparable shares advanced on "+date(previous)+"; "+currUp+" advanced on "+date(day)+".",direction:Math.sign(currUp-oldUp)});
      changes.push({title:"Short-term trend participation",label:num(delta)?delta>0?"Improving":delta<0?"Weakening":"Stable":"Comparison",text:pf(compareOld)+" above 20-DMA on "+date(previous)+" → "+pf(compareNow)+" on "+date(day)+" ("+deltaText(delta)+"). Same "+comparable.length+" stocks.",direction:num(delta)?Math.sign(delta):0});
    }
    if(previous&&older&&sec.length){
      const nprior=dailyAt(b,previous,older);
      if(num(nprior)){
        const rotation=sec.map(q=>({q,old:dailyAt(q,previous,older)})).filter(x=>num(x.old)).map(x=>({...x,prior:x.old-nprior,now:x.q.change_pct-b.change_pct})).sort((a,b)=>Math.abs(b.now-b.prior)-Math.abs(a.now-a.prior));
        if(rotation.length){const r=rotation[0],diff=r.now-r.prior;changes.push({title:r.q.label+" relative strength "+(diff>=0?"picked up":"faded"),label:diff>=0?"Relative improvement":"Relative deterioration",text:"Day return minus Nifty: "+deltaText(r.prior)+" → "+deltaText(r.now)+". Change "+deltaText(diff)+". Price-based rotation, not a measure of institutional buying.",direction:Math.sign(diff)});}
      }
    }
    const developments=latestStories(d).filter(a=>asDate(a.published_iso)===day&&/earnings|corporate action|policy|regulatory|ipo|order|deal|acquisition|merger|capital|economic/i.test(a.event_type||"")&&(a.analysis?.reader_summary||a.analysis?.reported)).slice(0,3);
    const headline=(b.change_pct<0?"Nifty fell ":b.change_pct>0?"Nifty rose ":"Nifty was flat at ")+Math.abs(b.change_pct).toFixed(2)+"%. "+(total?up+" advances vs "+down+" declines"+(num(ratio)?" (A/D "+ratio.toFixed(2)+")":"")+". ":"")+(num(dma)?pf(dma)+" of "+eligible.length+" eligible stocks traded above their 20-session average.":"");
    const metric=(label,value,sub)=>'<div class="v6-story" style="min-width:0"><p class="v6-muted">'+esc(label)+'</p><h3 style="font-size:clamp(20px,2.4vw,29px);font-variant-numeric:tabular-nums">'+esc(value)+'</h3><p class="v6-muted">'+esc(sub)+'</p></div>';
    const renderDrivers=(rows,positiveSide)=>card('<h3 class="'+(positiveSide?"v3-up":"v3-down")+'">'+(positiveSide?"What is supporting markets":"What is weighing on markets")+'</h3>'+rows.map(r=>'<div class="v6-story"><strong>'+esc(r.title)+'</strong><p>'+esc(r.body)+'</p><p class="v6-muted">'+esc(r.meta)+'</p></div>').join("")+(rows.length?"":"<p>No directional signal in the available data.</p>"));
    return section("Market reality check","Price action and participation · "+date(day))+
      card('<h3>'+esc(headline)+'</h3><div class="v6-grid3">'+metric("Advance / decline",num(ratio)?ratio.toFixed(2):down===0&&up?"No decliners":"—",total+" same-session stock quotes")+metric("Above 20-DMA",pf(dma),above+" of "+eligible.length+" eligible histories")+metric("Change in 20-DMA participation",deltaText(delta),comparable.length?comparable.length+" comparable stocks": "Prior comparison unavailable")+'</div><details class="v6-details"><summary>How these figures are calculated</summary><p>Advance/decline compares rising and falling tracked stocks. 20-DMA is the mean of 20 dated daily prices including the quoted session; stocks with insufficient data are excluded. During trading the latest observation may be incomplete. Matched-session comparisons exclude unavailable prices. FII/DII, delivery volumes, open interest and banking liquidity are not inferred from prices.</p></details>')+
      '<div class="v6-grid2">'+renderDrivers(positive,true)+renderDrivers(negative,false)+'</div>'+
      section("What actually changed",previous?"Against "+date(previous)+" using matched dated prices.":"A previous trading-session history is unavailable.")+
      '<div class="v6-grid3">'+changes.map(c=>card('<p class="'+(c.direction>0?"v3-up":c.direction<0?"v3-down":"v6-muted")+'">'+esc(c.label)+'</p><h3>'+esc(c.title)+'</h3><p>'+esc(c.text)+'</p>')).join("")+'</div>'+
      (changes.length?"":card("<p>Not enough matched observations to establish a change from the last session.</p>"))+
      (developments.length?section("New reported developments","Material news published on "+date(day)+" · source-linked, not assumed drivers of the index.")+'<div class="v6-grid3">'+developments.map(a=>card('<p class="v6-muted">'+esc(a.event_type)+'</p><h3>'+esc(a.title)+'</h3><p>'+esc(a.analysis.reader_summary||[a.analysis.reported,a.analysis.interpretation].filter(Boolean).join(" "))+'</p>'+source(a))).join("")+'</div>':"");
  }
  function intelligenceBrief(d){
    const intel=d.intelligence;
    if(!intel)return "";
    const rows=arr(intel.summary), sources=Object.entries(intel.source_coverage||{});
    const scenarios=Object.entries(intel.scenarios||{});
    return marketReality(d)+section("Daily intelligence","A concise reading of the selected market snapshot, with evidence and uncertainty.")+
      card(rows.map(r=>'<div class="v6-story"><h3>'+esc(r.heading)+'</h3><p>'+esc(String(r.text||'').replace(/ A price move alone does not reveal its cause\./g,''))+'</p>'+(r.link?source(r):'')+'</div>').join("")+
      '<details class="v6-details"><summary>Major news and reported reasons</summary>'+arr(intel.top_stories).map(a=>'<div class="v6-story"><h3>'+esc(a.title)+'</h3><p>'+esc(a.analysis?.reader_summary||[a.analysis?.reported,a.analysis?.interpretation].filter(Boolean).join(' '))+'</p><p>'+esc(a.analysis?.driver?'Reported catalyst: '+a.analysis.driver:a.analysis?.watch||'')+'</p>'+source(a)+'</div>').join("")+'</details>')+
      section("Next-session scenarios","Conditions to monitor, not price targets.")+'<div class="v6-grid3">'+scenarios.map(([k,v])=>card('<h3>'+esc(k[0].toUpperCase()+k.slice(1))+'</h3><p>'+esc(v)+'</p>')).join("")+'</div>'+
      card('<h3>Market themes</h3><div class="v6-pills">'+arr(intel.themes).map(t=>'<span class="v6-pill">'+esc(t.name)+' · '+esc(t.stories)+'</span>').join("")+'</div><details class="v6-details"><summary>News coverage and data quality</summary><p>'+esc(intel.candidate_count??"—")+' candidate headlines · '+esc(d.count??arr(d.articles).length)+' featured stories · '+esc(intel.movement_coverage)+' stock movements analysed.</p>'+sources.map(([k,v])=>'<p>'+esc(k)+' · '+esc(v)+' featured</p>').join("")+arr(d.feed_health).map(f=>'<p>'+esc(f.name)+' · '+(f.ok?"Available":"Unavailable")+' · '+esc(f.count)+' fetched · '+esc(f.recent_count??"—")+' within 72h · '+esc(f.featured_count??"—")+' featured · '+esc(f.related_count??"—")+' related'+(f.newest_published?' · latest '+esc(timestamp(f.newest_published)):"")+'</p>').join("")+arr(d.advisory_updates?.feeds).map(f=>'<p>'+esc(f.source)+' · '+(f.ok?"Available":"Unavailable; retained cache if present")+'</p>').join("")+'</details>');
  }
  function sectorIntelligence(d){
    const intel=d.intelligence, rows=arr(intel?.sector_outlook);
    if(!rows.length)return "";
    return section("AA Sector Outlook","Evidence-led research outlooks. Scores are not investment recommendations.")+
      '<div class="v6-grid2">'+rows.map((r,i)=>card('<div class="v6-edition-top"><div><h3>'+esc(r.label)+'</h3><p>'+esc(r.stance)+' · '+esc(r.proxy?"Mapped industry group":"Index and mapped industry data")+'</p></div><strong style="font-size:25px;font-variant-numeric:tabular-nums">'+(num(r.score)?esc(r.score)+'/100':"—")+'</strong></div>'+
      '<p class="v6-muted">'+esc(r.coverage)+'% factor coverage · '+esc(r.members)+' mapped stocks · '+esc(date(r.quote_date))+'</p>'+
      '<progress aria-label="Descriptive sector score" max="100" value="'+(num(r.score)?r.score:0)+'" style="width:100%;height:8px;accent-color:currentColor;opacity:'+(num(r.score)?1:0.3)+'"></progress>'+
      '<p>'+esc(arr(r.support)[0]||arr(r.risks)[0]||"Insufficient evidence for a direction.")+'</p><button class="v6-button" type="button" data-v7-sector="'+i+'">Explore outlook →</button>')).join("")+'</div><p class="v6-note">'+esc(intel.methodology)+'</p>'+ (arr(intel.prior_outlook_review).length?card('<h3>Prior outlook review</h3>'+arr(intel.prior_outlook_review).map(x=>'<p>'+esc(x.sector)+' · '+esc(x.prior_stance)+' on '+esc(date(x.prior_quote_date))+' · latest return '+pct(x.current_change_pct)+' ('+esc(date(x.current_quote_date))+')</p>').join("")+'<p class="v6-note">Observational comparison only; no forecast accuracy claim.</p>'):"");
  }
  function sectorDetail(r){
    const list=(a)=>arr(a).map(x=>'<p>• '+esc(x)+'</p>').join("")||'<p>Insufficient evidence.</p>';
    dialog(r.label+" · sector outlook",'<p class="v6-muted">'+esc(r.stance)+' · '+(num(r.score)?r.score+"/100":"No score")+' · '+esc(r.coverage)+'% coverage</p><h3>Score methodology</h3>'+Object.entries(r.factors||{}).map(([k,v])=>'<p>'+esc(k.replaceAll("_"," "))+' · '+(num(v.score)?esc(v.score)+"/100":"Unavailable")+' (weight '+esc(v.weight)+')</p>').join("")+
      '<h3>Supporting evidence</h3>'+list(r.support)+'<h3>Risks and counterpoints</h3>'+list(r.risks)+
      '<h3>Fundamentals (available mapped companies)</h3><p>Median P/E: '+fmt(r.median_pe)+' · ROE: '+fmt(r.median_roe)+'% · earnings growth: '+fmt(r.median_earnings_growth)+'% · profit margin: '+fmt(r.median_profit_margin)+'% · '+esc(r.fundamentals_count)+' dated fundamental records.</p>'+(r.prior_valuation?'<p>Prior recorded peer median P/E '+fmt(r.prior_valuation.median_pe)+' on '+esc(date(r.prior_valuation.date))+'; sample membership can differ.</p>':"")+
      '<h3>1–2 week watch</h3><p>'+esc(r.short_term)+'</p><h3>3–6 month research</h3><p>'+esc(r.medium_term)+'</p><h3>What would change this outlook?</h3><p>'+esc(r.invalidation)+'</p><h3>Related reporting</h3>'+arr(r.stories).map(a=>'<p>'+link(a.link,a.title)+'</p>').join("")+
      '<h3>Companies for further research</h3>'+arr(r.research_companies).map(q=>'<p>'+esc(q.label)+' · '+esc(q.symbol)+'</p>').join("")+'<p class="v6-note">Descriptive evidence, not buy/sell calls. Mapped groups are not guaranteed index constituents.</p>');
  }
  function narrative(d){
    const q=nifty(d), s=sensex(d), b=d.breadth||{}, sectors=arr(d.sectors).filter(x=>num(x.change_pct)), sorted=[...sectors].sort((a,b)=>b.change_pct-a.change_pct);
    const stories=latestStories(d), g=getQ(d,"^GSPC");
    return [
      ["Indian benchmarks",q?"Nifty 50 "+pct(q.change_pct)+(s?" · Sensex "+pct(s.change_pct):"")+". Quote session: "+date(q.quote_date)+".":"Indian benchmark data unavailable."],
      ["Participation",num(b.advances)&&num(b.declines)?fmt(b.advances)+" tracked shares rose and "+fmt(b.declines)+" fell. This is not the entire exchange.":"Breadth unavailable."],
      ["Sector pulse",sorted.length?sorted[0].label+" led the tracked sectors ("+pct(sorted[0].change_pct)+"); "+sorted.at(-1).label+" was weakest ("+pct(sorted.at(-1).change_pct)+").":"Sector data unavailable."],
      ["Global backdrop",g?"S&P 500 "+pct(g.change_pct)+" on "+date(g.quote_date)+". Global markets follow their own trading hours.":"Global benchmark unavailable."],
      ["Top reported story",stories[0]?.title||"No ranked article available.",stories[0]]
    ];
  }
  function playbook(d){
    const w=d?.what_to_watch||{};
    return '<div class="v6-grid3">'+[["Support scenario",w.tailwind],["Pressure scenario",w.headwind],["Focus areas",w.sectors_in_focus]].map(([name,value])=>card('<h3>'+name+'</h3><p>'+esc(str(value)||"No source-backed outlook available.")+'</p>')).join("")+'</div><p class="v6-note">Conditional watchpoints from the selected briefing ('+esc(d?.brief_source||"source not recorded")+'). Not a point forecast, recommendation or guaranteed outcome.</p>';
  }
  function editionHTML(d,kind){
    if(!d)return card('<h3>Edition not captured</h3><p>No qualifying '+esc(kind)+' snapshot was recorded for '+esc(date(data.date))+'. We do not reconstruct missing editions from a later snapshot.</p>');
    const items=narrative(d);
    return card('<div class="v6-edition-top"><div><span class="v6-muted">'+esc(kind==="opening"?"Opening Bell · previous-session market quotes":kind==="closing"?"Closing Bell · same-session market quotes":"Latest available snapshot")+'</span><h3>'+esc(date(d.date))+'</h3><p class="v6-muted">Captured '+esc(timestamp(d.captured_at||d.updated_at))+' · '+esc(d.brief_source||"Source not recorded")+'</p></div><button type="button" class="v6-button" data-v6-digest>Read / download brief</button></div><ol class="v6-five">'+items.map(([label,value,a])=>'<li><div><strong>'+esc(label)+'</strong><p>'+esc(value)+'</p>'+(a?source(a):"")+'</div></li>').join("")+'</ol><details class="v6-details"><summary>Reported drivers and context</summary>'+latestStories(d).slice(0,3).map(a=>'<div class="v6-story"><strong>'+esc(a.title)+'</strong><p>'+esc(a.why_it_matters||a.summary||"No further context supplied.")+'</p>'+source(a)+'</div>').join("")+'<p class="v6-note">Publisher reporting and automated interpretation are not proof of market-wide causation.</p></details>');
  }
  let activeEdition=null;
  async function renderEditions(){
    if(!data)return;const token=++generation,d=data,mode=editionMode;
    $("v6-editions").innerHTML=intelligenceBrief(d)+section("The market in 60 seconds","Choose an edition from the selected snapshot date.")+'<div class="v6-pills">'+pill("Latest snapshot","edition","latest",mode)+pill("Opening Bell","edition","opening",mode)+pill("Closing Bell","edition","closing",mode)+'</div><div id="v6-edition-body" aria-live="polite">'+(mode==="latest"?editionHTML(d,mode):card("<p>Checking recorded edition…</p>"))+'</div><div class="v6-outlook">'+section("Next-session watch","What could support or pressure markets?")+'<div id="v6-outlook-body">'+(mode==="latest"?playbook(d):"")+'</div></div>'+card('<div class="v6-edition-top"><div><h3>Review the prior outlook</h3><p>Compare the recorded closing watchpoints with the following session.</p></div><button class="v6-button" data-v6-review>Review outlook</button></div><div id="v6-review-body"></div>')+card('<div class="v6-edition-top"><div><h3>Weekly and monthly market review</h3><p>See period returns, recorded stories and conditional outlook.</p></div>'+action("Open market review","library")+'</div>');
    activeEdition=mode==="latest"?d:null;
    if(mode!=="latest"){const e=await edition(d.date,mode);if(token!==generation||d!==data)return;activeEdition=e;$("v6-edition-body").innerHTML=editionHTML(e,mode);$("v6-outlook-body").innerHTML=e?playbook(e):'<p class="v6-note">No outlook for this edition.</p>';}
  }
  function impactMap(){
    if(!data)return;
    const articles=latestStories(data), match=(a,r)=>r.test([a.title,a.summary,a.why_it_matters,a.policy_note].join(" "));
    const matches=industries.map(([name,r,path])=>({name,path,items:articles.filter(a=>match(a,r))}));
    const visible=industryMode==="All"?matches:matches.filter(m=>m.name===industryMode);
    $("v6-impact").innerHTML=section("News → industry impact","Explore the industries mentioned in the available headlines and the channels through which news may matter.")+'<div class="v6-pills">'+["All",...industries.map(x=>x[0])].map(x=>pill(x,"industry",x,industryMode)).join("")+'</div><div class="v6-grid2">'+visible.map(m=>card('<div class="v6-edition-top"><h3>'+esc(m.name)+'</h3><span class="v6-count">'+m.items.length+' stories</span></div><p>'+esc(m.path)+'</p>'+m.items.slice(0,industryMode==="All"?2:6).map(a=>'<details class="v6-details"><summary>'+esc(a.title)+'</summary><p>'+esc(a.why_it_matters||a.summary||"No added context.")+'</p>'+source(a)+'</details>').join("")+(!m.items.length?'<p class="v6-note">No direct keyword match in this snapshot.</p>':""))).join("")+'</div><p class="v6-note">Keyword-based grouping; one article can appear in multiple industries. A mention indicates possible relevance, not a predicted impact or verified cause.</p>';
  }
  function history(q,day){return [...new Map(arr(q?.history).filter(p=>dateOK(p.date)&&p.date<=day&&num(p.close)&&p.close>0).map(p=>[p.date,p])).values()].sort((a,b)=>a.date.localeCompare(b.date));}
  function periodReturn(q,day,mode){
    const h=history(q,day), end=h.at(-1);if(!end)return null;
    const dow=new Date(day+"T12:00:00Z").getUTCDay(), start=mode==="month"?day.slice(0,7)+"-01":moveDay(day,-((dow+6)%7));
    const base=h.filter(p=>p.date<start).at(-1);if(!base||end.date<start||base.close<=0)return null;
    return {value:(end.close/base.close-1)*100,base:base.date,end:end.date,start};
  }
  function chart(points,label){
    if(points.length<2)return '<p class="v6-note">Insufficient dated history for a chart.</p>';
    const vs=points.map(p=>p.value),min=Math.min(...vs),max=Math.max(...vs),span=max-min||1, width=320,height=92;
    const coords=vs.map((v,i)=>(i*width/(vs.length-1)).toFixed(2)+","+(height-5-(v-min)/span*(height-10)).toFixed(2)).join(" ");
    return '<svg class="v6-chart" viewBox="0 0 320 92" role="img" aria-label="'+esc(label)+'" preserveAspectRatio="none"><polyline points="'+coords+'" fill="none" stroke="currentColor" stroke-width="2.1" vector-effect="non-scaling-stroke"/></svg>';
  }
  function sectorMonitor(){
    if(!data)return;const d=data, rows=arr(d.sectors).map(q=>({q,p:sectorMode==="day"?{value:q.change_pct,end:q.quote_date}:periodReturn(q,d.date,sectorMode)})).sort((a,b)=>(b.p?.value??-Infinity)-(a.p?.value??-Infinity));
    $("v6-sector").innerHTML=sectorIntelligence(d)+section("Sector monitor","Compare sector returns over the reported session, week or month.")+'<div class="v6-pills">'+[["Session","day"],["Week to date","week"],["Month to date","month"]].map(([l,k])=>pill(l,"sector",k,sectorMode)).join("")+'</div>'+card('<div class="v6-sector-list">'+rows.map(({q,p})=>'<button type="button" class="v6-sector-row" data-entity="'+esc(q.symbol)+'"><span><strong>'+esc(q.label)+'</strong><small>'+esc(p?date(p.end):"Unavailable")+'</small></span><span class="v6-sector-track"><i style="width:'+Math.min(100,Math.abs(p?.value||0)*10)+'%" class="'+(p?.value<0?"negative":"positive")+'"></i></span><strong class="'+tone(p?.value)+'">'+pct(p?.value)+'</strong></button>').join("")+'</div><p class="v6-note">Week/month returns use the last price before the period began and the latest available quote within it. Intraday observations are not final closes. Bar scale is capped at 10%.</p>');
  }
  function renderPolicy(){
    if(!data)return;const items=arr(data.articles).filter(a=>a.policy_flag).slice(0,5);
    $("v6-policy").innerHTML=section("Policy impact","Separate announcements, possible business effects and primary sources.")+'<div class="v6-grid2">'+items.map(a=>card('<h3>'+esc(a.title)+'</h3><p><strong>Reported development</strong> · '+esc(a.summary||"See the source.")+'</p><p><strong>Potential impact</strong> · '+esc(a.policy_note||a.why_it_matters||"Not established.")+'</p>'+source(a))).join("")+(!items.length?card("<p>No policy-tagged articles in this snapshot.</p>"):"")+'</div>'+card('<h3>Official regulator updates</h3>'+arr(data.advisory_updates?.items).filter(a=>!(/recovery|appeal no|adjudication/i.test(a.title))).slice(0,6).map(a=>'<div class="v6-story">'+link(a.link,a.title)+'<p class="v6-muted">'+esc(a.source||"Official source")+' · '+(a.published_iso?esc(timestamp(a.published_iso)):"Date not provided in feed")+'</p></div>').join("")+'<p class="v6-note">Read the original notice for scope, effective dates and obligations. Market consequences are interpretive.</p>');
  }
  function renderLearn(){
    $("v6-learn").innerHTML=section("Understand the language","Tap a term for a plain-English explanation.")+'<div class="v6-pills">'+Object.keys(glossary).map(term).join("")+'</div>'+section("Myth vs fact")+'<div class="v6-grid3">'+[
      ["A falling Nifty means every share fell.","An index is weighted. Some stocks and industries may rise while the index falls."],
      ["High IPO subscription guarantees listing gains.","Demand does not guarantee future prices. Read the offer documents and risks."],
      ["Lower inflation means prices fell.","A lower positive inflation rate means prices are rising more slowly, not falling."]
    ].map(([a,b])=>card('<p class="v6-muted">Myth</p><h3>'+esc(a)+'</h3><p class="v6-muted">Fact</p><p>'+esc(b)+'</p>')).join("")+'</div>';
  }
  async function renderEconomy(){
    const d=data, day=d?.date; if(!macro&&!macroLoading){macroLoading=true;[macro,annual]=await Promise.all([fetchJSON("data/economy_reference.json"),fetchJSON("data/economy_history.json")]);macroLoading=false;}
    const rows=arr(macro?.indicators).filter(q=>!dateOK(day)||q.released<=day);
    const historyCards=Object.entries(annual?.series||{}).filter(([key,s])=>!dateOK(day)||!s.fetched_at||asDate(s.fetched_at)<=day).map(([key,s])=>{
      const pts=arr(s.points).filter(p=>!dateOK(day)||p.year<Number(day.slice(0,4))).slice(-12);const p=pts.at(-1);
      return card('<h3>'+esc(key==="gdp_growth"?"Annual real GDP growth":"Annual consumer inflation")+'</h3><strong class="v6-number">'+(p?fmt(p.value)+"%":"—")+'</strong><p class="v6-muted">'+(p?esc(p.year+" · annual observation"):"No observation available")+'</p>'+chart(pts,key+" annual history")+'<div class="v6-edition-top"><span class="v6-muted">'+esc(pts[0]?.year||"")+' – '+esc(p?.year||"")+'</span>'+link(s.url,"World Bank")+'</div><p class="v6-note">Retrieved '+esc(timestamp(s.fetched_at))+'; annual figures may be revised and are not the monthly official release.</p>');}).join("");
    $("v6-economy").innerHTML=heading("India economic monitor.","Official economic releases, explained in plain English, alongside dated annual history.")+'<div class="v6-grid2">'+rows.map(q=>{const age=(new Date((day||asDate(Date.now()))+"T12:00:00Z")-new Date(q.released+"T12:00:00Z"))/86400000;return card('<div class="v6-edition-top"><h3>'+esc(q.label)+'</h3><span class="v6-count">'+(age>q.review_days?"Check newer release":"Dated release")+'</span></div><strong class="v6-number">'+esc(q.value)+'</strong><p>'+esc(q.period)+'</p><p class="v6-muted">'+esc(q.comparison)+'</p><p>'+esc(q.meaning)+'</p><p class="v6-note">Released '+esc(date(q.released))+' · '+link(q.url,q.source)+'</p>');}).join("")+(!rows.length?card("<p>No verified reference release available for the selected date.</p>"):"")+'</div><p class="v6-note">Official reference reviewed '+esc(date(macro?.reviewed_at))+'. These quarterly/monthly figures are manually maintained, not a live macro feed. Always check the original release for revisions.</p>'+section("Economic history","Annual World Bank series refresh weekly when the pipeline succeeds.")+'<div class="v6-grid2">'+(historyCards||card("<p>Annual historical data has not yet been retrieved successfully. The first scheduled refresh will attempt the World Bank API.</p>"))+'</div>'+card('<h3>Official release calendar</h3><p>Check upcoming releases and any revised dates directly with MoSPI.</p>'+link("https://mospi.gov.in/uploads/documents/releaseCalender/1796812454321-ARC%202026-27%20updated%20till%20November%202026.pdf","MoSPI advance release calendar"))+section("Live market indicators","Latest available quotes, not economic release values.")+'<div class="v6-grid3">'+[["^INDIAVIX","VIX"],["INR=X","USD/INR"],["BZ=F","Brent crude"]].map(([sym,label])=>{const q=getQ(d,sym);return card('<h3>'+term(label)+'</h3><strong class="v6-number">'+fmt(q?.price)+'</strong><p class="'+tone(q?.change_pct)+'">'+pct(q?.change_pct)+'</p><p class="v6-muted">Quote '+esc(date(q?.quote_date))+'</p>');}).join("")+'</div>';
  }
  function periodReport(d,mode){
    const q=nifty(d), p=periodReturn(q,d.date,mode), rows=arr(d.sectors).map(q=>({q,p:periodReturn(q,d.date,mode)})).filter(x=>x.p).sort((a,b)=>b.p.value-a.p.value);
    const label=mode==="month"?"Month-to-date":"Week-to-date";
    const title=label+" market review · "+date(d.date);
    const lines=[p?"Nifty 50 "+pct(p.value)+" from "+date(p.base)+" to "+date(p.end)+".":"Nifty dated return unavailable.",...rows.map(x=>x.q.label+": "+pct(x.p.value)+" ("+date(x.p.base)+" → "+date(x.p.end)+")"),"Latest available reported watchpoints: "+[d.what_to_watch?.tailwind,d.what_to_watch?.headwind,d.what_to_watch?.sectors_in_focus].filter(Boolean).join(" | "),"These are period-to-date observations, not a completed weekly/monthly period or a prediction. Intraday data may change."];
    return {title,lines,html:'<p>'+esc(lines[0])+'</p><div class="v6-grid2">'+rows.slice(0,4).map(x=>card('<h3>'+esc(x.q.label)+'</h3><strong class="v6-number '+tone(x.p.value)+'">'+pct(x.p.value)+'</strong>')).join("")+'</div>'+playbook(d)+'<p class="v6-note">'+esc(lines.at(-1))+'</p>'};
  }
  function renderLibrary(){
    if(!data)return;const d=data, report=periodReport(d,periodMode), filtered=lessons.filter(x=>(libraryCategory==="All"||x.cat===libraryCategory)&&[x.title,...x.parts.flat()].join(" ").toLowerCase().includes(libraryQuery.toLowerCase()));
    $("v6-library").innerHTML=heading("Research library.","Read and download market reports, practical explainers and historical briefings.")+section("Market outlook and review")+'<div class="v6-pills">'+pill("Weekly","period","week",periodMode)+pill("Monthly","period","month",periodMode)+'</div>'+card('<div class="v6-edition-top"><h3>'+esc(report.title)+'</h3><button class="v6-button" data-v6-report>Read / download</button></div>'+report.html)+section("Explore explainers")+'<div class="v6-edition-top"><input id="v6-library-query" class="v6-input" type="search" placeholder="Search topics" aria-label="Search research library" value="'+esc(libraryQuery)+'"><div class="v6-pills">'+["All","Markets","Economy","Policy","Research"].map(c=>pill(c,"library",c,libraryCategory)).join("")+'</div></div><div id="v6-library-results" class="v6-grid2">'+lessonCards(filtered)+'</div>'+section("Historical briefings","Read original archived snapshots and the separately recorded opening/closing editions.")+card('<div class="v6-pills">'+archiveDays.slice(0,14).map(day=>'<button type="button" class="v6-button" data-archive-date="'+esc(day)+'">'+esc(date(day))+'</button>').join("")+'</div>'+action("Browse all archives","archive"));
  }
  function lessonCards(items){return items.map(x=>card('<p class="v6-muted">'+esc(x.cat)+'</p><h3>'+esc(x.title)+'</h3><button type="button" class="v6-button" data-v6-lesson="'+esc(x.id)+'">Read explainer →</button>')).join("")||card("<p>No matching explainers.</p>");}
  async function openPeriodReport(){
    if(!data)return;
    const d=data,mode=periodMode,r=periodReport(d,mode);
    const {title,lines,html}=r;
    dialog(title,html+'<div id="v6-period-stories" class="v6-note">Reading available recorded closing editions…</div>',lines.join("\n\n"));
    const target=$("v6-period-stories"), reader=$("v6-reader");
    const dow=new Date(d.date+"T12:00:00Z").getUTCDay(), start=mode==="month"?d.date.slice(0,7)+"-01":moveDay(d.date,-((dow+6)%7));
    const dates=history(nifty(d),d.date).filter(x=>x.date>=start).map(x=>x.date);
    const editions=await Promise.all(dates.map(day=>edition(day,"closing")));
    if(!target?.isConnected||!reader.open)return;
    const available=editions.filter(Boolean), seen=new Set(), stories=[];
    for(const e of available)for(const a of latestStories(e).slice(0,3)){
      const key=a.link||a.title;if(!seen.has(key)){seen.add(key);stories.push({...a,editionDate:e.date});}
    }
    stories.sort((a,b)=>(b.impact_score||0)-(a.impact_score||0)||String(b.editionDate).localeCompare(String(a.editionDate)));
    const coverage=available.length+" of "+dates.length+" observed trading dates have recorded closing editions. Only those editions contribute to the story recap.";
    const selected=stories.slice(0,8);
    target.className="";target.innerHTML='<h3>Recorded period news</h3><p class="v6-note">'+esc(coverage)+'</p>'+selected.map(a=>'<div class="v6-story"><strong>'+esc(a.title)+'</strong><p class="v6-muted">'+esc(date(a.editionDate))+' · '+esc(a.source||"Source unavailable")+'</p>'+source(a)+'</div>').join("")+(!selected.length?'<p>No recorded closing news for this period yet.</p>':"");
    const btn=reader.querySelector("[data-v6-reader-download]");
    if(btn)btn.onclick=()=>download(title,lines.join("\n\n")+"\n\nRecorded period news\n"+coverage+"\n"+selected.map(a=>date(a.editionDate)+" · "+a.title+"\n"+(safe(a.link)||"")).join("\n\n"));
  }
  async function review(){
    const d=data, target=$("v6-review-body");if(!d||!target)return;target.innerHTML='<p class="v6-note">Looking for the previous recorded closing edition…</p>';
    const h=history(nifty(d),d.date), actual=h.at(-1), prev=h.at(-2);
    if(!actual||!prev||actual.date!==d.date){target.textContent="No same-session benchmark observation to review.";return;}
    const e=await edition(prev.date,"closing");if(d!==data||!target.isConnected)return;
    if(!e){target.innerHTML='<p class="v6-note">No recorded closing outlook for '+esc(date(prev.date))+'. Review becomes available after consecutive qualifying sessions.</p>';return;}
    target.innerHTML='<h4>Recorded '+esc(date(prev.date))+' closing watchpoints</h4>'+playbook(e)+'<h4>Observed next-session move</h4><p>Nifty 50 <strong class="'+tone((actual.close/prev.close-1)*100)+'">'+pct((actual.close/prev.close-1)*100)+'</strong> on '+esc(date(actual.date))+'. Quote from the selected snapshot; may be intraday.</p><p class="v6-note">These watchpoints are qualitative; no accuracy score is inferred from the subsequent market return.</p>';
  }
  function render(){
    if(!data)return;renderEditions();impactMap();sectorMonitor();renderPolicy();renderLearn();renderLibrary();if(page==="economy")renderEconomy();
  }
  const mobileNames={today:"Today",markets:"Markets",intelligence:"News",economy:"Economy",library:"Research Library",explore:"Explore",advisory:"AA Lens",ipo:"IPOs",calendar:"Calendar",archive:"Archive",research:"Research workspace",dashboard:"Full dashboard"};
  const primaryMobile=["today","markets","intelligence","ipo"];
  function route(p){
    page=p;
    document.querySelectorAll("#v6-mobile [data-page-link]").forEach(b=>{if(b.dataset.pageLink===p)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
    const mb=$("v6-more"),sheet=$("v6-more-panel"),heading=$("v6-mobile-heading");
    if(mb){const secondary=!primaryMobile.includes(p);mb.toggleAttribute("data-current",secondary);mb.setAttribute("aria-label",secondary?"More market pages; current: "+(mobileNames[p]||p):"More market pages");}
    if(sheet?.open)sheet.close();
    if(mb)mb.setAttribute("aria-expanded","false");
    if(heading)heading.textContent=mobileNames[p]||"Markets";
    if(data&&p==="economy")renderEconomy();if(data&&p==="library")renderLibrary();
  }
  function initMobile(){
    const n=document.createElement("nav");n.id="v6-mobile";n.setAttribute("aria-label","Mobile market navigation");
    const icons={ipo:"M4 20V4h16v16H4zm4-5 3-3 3 2 3-5",today:"M3 11 12 3l9 8v10h-6v-6H9v6H3z",markets:"M3 20V4m0 16h18M6 14l4-5 4 3 6-7",intelligence:"M4 4h16v16H4zM8 8h8M8 12h8M8 16h5",economy:"M3 20h18M6 17v-5m6 5V7m6 10V3",library:"M4 4h6v16H4zm8 0h4v16h-4zm5 1 3-1 3 15-3 1z"};
    const labels={today:"Today",markets:"Markets",intelligence:"News",ipo:"IPOs",economy:"Economy",library:"Library"};
    n.innerHTML=primaryMobile.map(p=>'<button type="button" data-page-link="'+p+'" aria-label="'+mobileNames[p]+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[p]+'"/></svg><span>'+labels[p]+'</span></button>').join("")+'<button id="v6-more" type="button" aria-label="More market pages" aria-expanded="false" aria-haspopup="dialog" aria-controls="v6-more-panel"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg><span>More</span></button><dialog id="v6-more-panel" aria-labelledby="v6-more-title"><div class="v6-more-head"><h2 id="v6-more-title">More market pages</h2><button type="button" id="v6-more-close" aria-label="Close navigation">×</button></div><div class="v6-more-grid">'+Object.keys(mobileNames).filter(p=>!primaryMobile.includes(p)).map(p=>'<button type="button" data-page-link="'+p+'">'+mobileNames[p]+'</button>').join("")+'</div></dialog>';
    document.body.append(n);
    const heading=document.createElement("span");heading.id="v6-mobile-heading";heading.textContent="Markets";$("market-header-row").prepend(heading);
    const more=$("v6-more"),sheet=$("v6-more-panel"),close=$("v6-more-close");
    more.addEventListener("click",()=>{if(sheet.open)sheet.close();else{sheet.showModal();more.setAttribute("aria-expanded","true");close.focus({preventScroll:true});}});
    close.addEventListener("click",()=>sheet.close());
    sheet.addEventListener("click",e=>{if(e.target===sheet){const r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close();}});
    sheet.addEventListener("close",()=>{more.setAttribute("aria-expanded","false");});
    const breakpoint=matchMedia("(max-width:767px), (max-width:950px) and (max-height:520px) and (pointer:coarse)");
    breakpoint.addEventListener("change",e=>{if(!e.matches&&sheet.open)sheet.close();});
    // Hide the dock only while a touch keyboard reduces the visible viewport.
    const vv=window.visualViewport;
    const keyboard=()=>{const focused=document.activeElement;const editing=focused?.matches("input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]),textarea,[contenteditable=true]");document.documentElement.classList.toggle("v6-keyboard",!!(breakpoint.matches&&editing&&vv&&vv.scale<=1.05&&window.innerHeight-vv.height>120));};
    vv?.addEventListener("resize",keyboard,{passive:true});document.addEventListener("focusin",keyboard);document.addEventListener("focusout",()=>requestAnimationFrame(keyboard));
    document.documentElement.classList.add("v6-mobile-ready");
  }
  document.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;const k=b.dataset;
    if(k.v6Edition){editionMode=k.v6Edition;renderEditions();}
    if(k.v6Industry){industryMode=k.v6Industry;impactMap();}
    if(k.v7Sector!==undefined&&data?.intelligence){const r=arr(data.intelligence.sector_outlook)[Number(k.v7Sector)];if(r)sectorDetail(r);}
    if(k.v6Sector){sectorMode=k.v6Sector;sectorMonitor();}
    if(k.v6Period){periodMode=k.v6Period;renderLibrary();}
    if(k.v6Library){libraryCategory=k.v6Library;renderLibrary();}
    if(k.v6Term&&glossary[k.v6Term])dialog(k.v6Term,'<p>'+esc(glossary[k.v6Term])+'</p>');
    if(k.v6Lesson){const x=lessons.find(x=>x.id===k.v6Lesson);if(x)dialog(x.title,x.parts.map(([h,p])=>'<h3>'+esc(h)+'</h3><p>'+esc(p)+'</p>').join(""),x.parts.map(x=>x.join("\n")).join("\n\n"));}
    if("v6Report" in k&&data)openPeriodReport();
    if("v6Review" in k)review();
    if("v6Digest" in k&&activeEdition){const d=activeEdition, items=narrative(d),t=(d.kind==="opening"?"Opening Bell":d.kind==="closing"?"Closing Bell":"Latest snapshot")+" · "+date(d.date);dialog(t,'<p class="v6-muted">Captured '+esc(timestamp(d.captured_at||d.updated_at))+'</p>'+items.map(([h,p,a])=>'<h3>'+esc(h)+'</h3><p>'+esc(p)+'</p>'+(a?source(a):"")).join("")+playbook(d),items.map(([h,p,a])=>h+"\n"+p+(a?"\n"+(safe(a.link)||""):"")).join("\n\n")+"\n\nConditional outlook: "+Object.values(d.what_to_watch||{}).join(" | "));}
  });
  document.addEventListener("input",e=>{if(e.target.id==="v6-library-query"){libraryQuery=e.target.value;$("v6-library-results").innerHTML=lessonCards(lessons.filter(x=>(libraryCategory==="All"||x.cat===libraryCategory)&&[x.title,...x.parts.flat()].join(" ").toLowerCase().includes(libraryQuery.toLowerCase())));}});
  document.addEventListener("markets:snapshot",e=>{if(!e.detail?.data?.date)return;data=e.detail.data;for(const key of cache.keys())if(key.includes(data.date)||key.includes("economy_history"))cache.delete(key);render();});
  document.addEventListener("markets:navigate",e=>route(e.detail.page));
  document.addEventListener("markets:archives",()=>{archiveDays=[...$("archive-picker").options].map(o=>o.value).filter(dateOK);if(data&&page==="library")renderLibrary();});
  initMobile();route($("market-main").dataset.page||"today");
  archiveDays=[...$("archive-picker").options].map(o=>o.value).filter(dateOK);
  if(typeof snapshot!=="undefined"&&snapshot?.date){data=snapshot;render();}
})();



