/* Markets 8 - static, evidence-led intelligence and one-page reports. */
(function(root){
"use strict";
const arr=x=>Array.isArray(x)?x:[], num=x=>typeof x==="number"&&Number.isFinite(x);
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safe=x=>{try{const u=new URL(x);return u.protocol==="https:"?u.href:""}catch{return""}};
const p=x=>num(x)?(x>0?"+":"")+x.toFixed(2)+"%":"Unavailable";
const f=x=>num(x)?x.toLocaleString("en-IN",{maximumFractionDigits:2}):"Unavailable";
const q=(d,s)=>[...arr(d.indices),...arr(d.indices_global),...arr(d.sectors)].find(x=>x.symbol===s);
const story=a=>a.analysis?.reported||a.editorial?.what_happened||a.title||"Reported development";
const impact=a=>a.analysis?.interpretation||a.editorial?.why_it_matters||a.why_it_matters||"Check the original report and subsequent disclosures.";
const dt=x=>{try{return new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(x))+" IST"}catch{return"Unavailable"}};
const day=x=>{try{return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(x))}catch{return""}};
const src=a=>safe(a.link)?'<a href="'+esc(safe(a.link))+'" target="_blank" rel="noopener noreferrer">'+esc(a.source||"Original source")+' ↗</a>':esc(a.source||"Source unavailable");
const take=(d,n=5)=>{
 const rows=arr(d.articles).filter(a=>a.title&&a.link).slice().sort((a,b)=>Number(day(b.published_iso)===d.date)-Number(day(a.published_iso)===d.date)||(b.news_rank?.score??b.impact_score??0)-(a.news_rank?.score??a.impact_score??0)||String(b.published_iso).localeCompare(String(a.published_iso)));
 const groups={"ET IPO":"Economic Times","ET Economy":"Economic Times","Mint Companies":"LiveMint Markets","Mint Industry":"LiveMint Markets","BS Economy":"Business Standard","BS Companies":"Business Standard"},out=[],count={};for(const a of rows){const k=groups[a.source]||a.source;if((count[k]||0)>=2||a.news_rank?.editorial_signal==="Lower priority")continue;out.push(a);count[k]=(count[k]||0)+1;if(out.length===n)return out}for(const a of rows){if(out.length===n)break;if(!out.includes(a))out.push(a)}return out;
};
function marketStats(d){
 const n=q(d,"^NSEI"),s=q(d,"^BSESN"),b=d.breadth||{},stocks=Object.values(d.stock_quotes||{}).filter(x=>x.quote_date===n?.quote_date&&num(x.change_pct));
 const up=stocks.length?stocks.filter(x=>x.change_pct>0).length:b.advances,down=stocks.length?stocks.filter(x=>x.change_pct<0).length:b.declines;
 const sec=arr(d.sectors).filter(x=>num(x.change_pct)&&x.quote_date===n?.quote_date).sort((a,b)=>b.change_pct-a.change_pct);
 return {n,s,up,down,total:stocks.length||((num(up)&&num(down))?up+down+(b.unchanged||0):0),ratio:num(up)&&num(down)&&down>0?up/down:null,stocks,sec,best:sec[0],worst:sec.at(-1)};
}
function radar(d){
 const m=marketStats(d),r=[];
 if(m.total&&num(m.up)&&num(m.down))r.push({title:m.down>m.up?"Broad-market pressure":m.up>m.down?"Broad-market participation":"Balanced breadth",text:m.up+" advances and "+m.down+" declines among "+m.total+" tracked stocks.",type:m.down>m.up?"down":m.up>m.down?"up":""});
 const unusual=m.stocks.filter(x=>num(x.vol_ratio)&&x.vol_ratio>=1.8&&Math.abs(x.change_pct)>=3).sort((a,b)=>Math.abs(b.change_pct)-Math.abs(a.change_pct)).slice(0,4);
 if(unusual.length)r.push({title:"Unusual price and volume",text:unusual.map(x=>x.label+" "+p(x.change_pct)+" / "+f(x.vol_ratio)+"x volume").join(" · "),type:""});
 const divergences=m.stocks.filter(x=>arr(x.signal_tags).some(t=>/divergence/i.test(String(t)))||((x.news_sentiment==="Bullish"&&x.change_pct<=-2)||(x.news_sentiment==="Bearish"&&x.change_pct>=2))).slice(0,4);
 if(divergences.length)r.push({title:"News–price divergence",text:divergences.map(x=>x.label+" "+p(x.change_pct)).join(" · ")+". Investigate disclosures and peer performance; this is an association.",type:""});
 if(m.best&&m.worst)r.push({title:"Sector performance spread",text:m.best.label+" "+p(m.best.change_pct)+" versus "+m.worst.label+" "+p(m.worst.change_pct)+".",type:""});
 const v=q(d,"^INDIAVIX"),oil=q(d,"BZ=F"),usd=q(d,"INR=X"),yieldQ=q(d,"^TNX");
 r.push({title:"Market stress indicators",text:[v,oil,usd,yieldQ].filter(Boolean).map(x=>x.label+" "+f(x.price)+" ("+p(x.change_pct)+", "+(x.quote_date||"date unavailable")+")").join(" · ")||"Unavailable",type:""});
 return r;
}
const channels=[
 {name:"Crude oil",symbols:["BZ=F"],up:"Higher fuel and import costs can pressure aviation, logistics and paint margins; upstream energy producers may benefit.",down:"Lower fuel and import costs can ease aviation, logistics and paint margins; upstream energy producers may face revenue pressure.",watch:"Rupee, hedges and company cost disclosures."},
 {name:"Rupee",symbols:["INR=X"],up:"A weaker rupee can raise import costs; exporters may receive more rupees per unit of foreign revenue.",down:"A stronger rupee can ease import costs; exporter translation gains may reduce.",watch:"Currency hedges, foreign debt and import dependence."},
 {name:"US yields",symbols:["^TNX"],up:"Higher yields can tighten financial conditions and pressure equity valuation multiples.",down:"Lower yields can ease valuation pressure; the reason for lower yields matters.",watch:"Inflation, growth data and central-bank decisions."},
 {name:"India VIX",symbols:["^INDIAVIX"],up:"Higher implied volatility signals expectations of wider price swings, not a guaranteed fall.",down:"Lower implied volatility suggests narrower expected swings, not guaranteed gains.",watch:"Breadth and actual realised volatility."}
];
function domino(d){return channels.map(c=>{const x=q(d,c.symbols[0]);return x&&num(x.change_pct)?{title:c.name+" "+p(x.change_pct),date:x.quote_date,body:x.change_pct>0?c.up:x.change_pct<0?c.down:"No directional change in the reported quote.",watch:c.watch}:null}).filter(Boolean)}
function reportData(d){
 const m=marketStats(d),quoteDate=m.n?.quote_date||"Unavailable",sections=arr(d.intelligence?.summary);
 return {date:d.date||"Unavailable",stamp:dt(d.updated_at),quoteDate,market:[m.n,m.s,q(d,"^NSEBANK")].filter(Boolean).map(x=>x.label+" "+f(x.price)+" ("+p(x.change_pct)+")").join("  |  "),
 breadth:num(m.up)&&num(m.down)?m.up+" advances / "+m.down+" declines across "+m.total+" tracked shares"+(num(m.ratio)?" | A/D "+m.ratio.toFixed(2):""):"Breadth unavailable",
 picture:sections.find(x=>/market direction/i.test(x.heading))?.text||"Benchmark change "+p(m.n?.change_pct)+". "+(m.total?m.up+" rose and "+m.down+" fell.":""),
 sectors:m.best&&m.worst?"Strongest: "+m.best.label+" "+p(m.best.change_pct)+". Weakest: "+m.worst.label+" "+p(m.worst.change_pct)+".":"Sector data unavailable.",
 global:[q(d,"^GSPC"),q(d,"BZ=F"),q(d,"INR=X"),q(d,"GC=F"),q(d,"^TNX")].filter(Boolean).map(x=>x.label+" "+p(x.change_pct)+" ("+(x.quote_date||"?")+")").join(" | "),
 stories:take(d,5).map(a=>({fact:story(a),impact:impact(a),source:(a.source||"Source")+" | "+day(a.published_iso),link:safe(a.link)})),
 movers:[...arr(d.top_gainers).slice(0,2),...arr(d.top_losers).slice(0,2)].map(x=>x.label+" "+p(x.change_pct)).join(" | "),
 watch:[d.intelligence?.scenarios?.upside||d.what_to_watch?.tailwind,d.intelligence?.scenarios?.downside||d.what_to_watch?.headwind].filter(Boolean),
 events:arr(d.events).slice(0,2).map(x=>x.title+" "+(x.date||x.date_hint||"")).join(" | "),
 count:arr(d.articles).length,sourceCount:new Set(arr(d.articles).map(x=>x.source)).size};
}
// Dependency-free PDF, one A4 page, Helvetica, fixed margins and bounded content.
// All operations ASCII so byte offsets are exact; unicode currency converted for standard fonts.
const ascii=x=>String(x??"").replace(/₹/g,"Rs ").replace(/[–—−]/g,"-").replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/…/g,"...").replace(/\u00a0/g," ").normalize("NFKD").replace(/[^\x20-\x7e]/g," ").replace(/\s+/g," ").trim();
const pdfString=x=>"("+ascii(x).replace(/([\\()])/g,"\\$1")+")";
function wrap(text,n,max){const words=ascii(text).split(" "),lines=[];let line="";for(let w of words){while(w.length>n){if(line){lines.push(line);line=""}lines.push(w.slice(0,n));w=w.slice(n)}if((line+" "+w).trim().length>n){lines.push(line);line=w}else line=(line+" "+w).trim()}if(line)lines.push(line);if(lines.length>max){let out=lines.slice(0,max);out[max-1]=out[max-1].slice(0,n-3).trim()+"...";return out}return lines}
function makePDF(d){
 const r=reportData(d),ops=[],links=[];let y=800;
 const text=(s,x,yy,size=10,bold=false,gray=.12)=>ops.push("BT /"+(bold?"F2":"F1")+" "+size+" Tf "+gray+" g 1 0 0 1 "+x+" "+yy+" Tm "+pdfString(s)+" Tj ET");
 const rule=()=>{ops.push("0.78 G 0.5 w 40 "+y+" m 555 "+y+" l S");y-=15};
 const lines=(s,n,max,size=9.7,indent=40,bold=false)=>{for(const l of wrap(s,n,max)){text(l,indent,y,size,bold);y-=size+2.1}};
 const label=s=>{text(s,40,y,9.5,true,.29);y-=15};
 ops.push("0.055 0.055 0.065 rg 0 746 595 96 re f");
 text("AA ADVISORY  /  MARKETS",40,818,10,true,1);
 text("Daily Market Brief",40,789,24,true,1);
 text(ascii("Edition "+r.date+" | Captured "+r.stamp+" | Indian quote session "+r.quoteDate),40,765,8.5,false,.88);
 y=727;
 label("MARKET SNAPSHOT");lines(r.market||"Benchmark data unavailable",97,2,10,40,true);lines(r.breadth,103,1);lines(r.sectors,103,2);lines("Movers: "+(r.movers||"Unavailable"),103,2);y-=6;
 label("THE BIG PICTURE");lines(r.picture,105,3);lines("Global cues: "+(r.global||"Unavailable"),110,3,9);y-=6;rule();
 label("MAJOR DEVELOPMENTS / GIST AND IMPACT");
 for(let i=0;i<r.stories.length&&y>205;i++){const a=r.stories[i];lines((i+1)+". "+a.fact,101,2,9.4,40,true);lines("Impact: "+a.impact,106,2,9.2);let sy=y;text(a.source,40,sy,8,false,.36);if(a.link)links.push({url:a.link,y:sy});y-=18}
 if(!r.stories.length)lines("No dated source-linked reports available.",100,1);
 y-=3;rule();label("NEXT SESSION / CONDITIONAL WATCH");
 for(const [i,t] of r.watch.entries())lines((i===0?"Support: ":"Risk: ")+t,104,2,9);
 if(r.events)lines("Reported calendar (verify): "+r.events,105,2,8.8);
 ops.push("0.82 G 0.5 w 40 58 m 555 58 l S");
 text("AA Advisory | aaandadvisory.works/markets/ | "+r.count+" curated reports from "+r.sourceCount+" feed labels",40,43,8.2,true,.22);
 text("Sources are linked above. Quotes may have different dates. For research; conditional scenarios are not forecasts.",40,29,7.8,false,.35);
 const stream=ops.join("\n"),objs=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids [3 0 R] /Count 1 >>","", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>","<< /Length "+stream.length+" >>\nstream\n"+stream+"\nendstream"];
 for(const a of links)objs.push("<< /Type /Annot /Subtype /Link /Rect [40 "+(a.y-2)+" 270 "+(a.y+9)+"] /Border [0 0 0] /A << /S /URI /URI "+pdfString(a.url)+" >> >>");
 objs[2]="<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R /Annots ["+links.map((_,i)=>(i+7)+" 0 R").join(" ")+"] >>";
 let pdf="%PDF-1.4\n",offsets=[0];objs.forEach((o,i)=>{offsets.push(pdf.length);pdf+=(i+1)+" 0 obj\n"+o+"\nendobj\n"});const cross=pdf.length;pdf+="xref\n0 "+offsets.length+"\n0000000000 65535 f \n"+offsets.slice(1).map(x=>String(x).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+cross+"\n%%EOF\n";return pdf;
}
const api={makePDF,reportData,marketStats,radar,domino,take,wrap};if(typeof module!=="undefined"&&module.exports)module.exports=api;
if(!root.document)return;
let d=null,view="today",company="",query="",personal=false;
const el=id=>document.getElementById(id), card=(t,b)=>'<article class="v8-card"><h3>'+esc(t)+'</h3>'+b+'</article>', desc=t=>'<p>'+esc(t)+'</p>', head=(t,s)=>'<div class="v8-head"><h2>'+esc(t)+'</h2><p>'+esc(s)+'</p></div>', grid=x=>'<div class="v8-grid">'+x.join("")+'</div>', button=(t,k)=>'<button type="button" class="v8-btn" data-v8="'+k+'">'+esc(t)+'</button>';
function dl(name,data,type){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement("a");a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000)}
const fmtStory=a=>card(story(a),desc(impact(a))+'<p class="v8-meta">'+esc(a.news_rank?.topic||a.event_type||"Development")+' · '+esc(day(a.published_iso))+' · '+src(a)+(a.news_rank?.publishers>1?' · '+a.news_rank.publishers+' publisher groups':'')+'</p><details><summary>Evidence and watchpoint</summary><p>'+esc(a.analysis?.driver?"Reported catalyst: "+a.analysis.driver:"Reported development; economic implication is analysis.")+'</p><p>'+esc(a.analysis?.watch||"Check subsequent primary disclosures.")+'</p>'+arr(a.related_sources).filter(x=>safe(x.link)).slice(0,4).map(x=>'<p>'+src(x)+'</p>').join("")+'</details>');
function renderToday(){
 const r=reportData(d),m=marketStats(d),healthy=arr(d.feed_health).filter(x=>x.ok&&x.recent_count>0).length,feeds=arr(d.feed_health).length;
 el("v8-today").innerHTML='<div class="v8-report"><div><h2>Daily market report</h2><p>AA Advisory one-page market report with key developments, their impact and next-session watch. Captured '+esc(r.stamp)+'.</p></div>'+button("Download one-page PDF","pdf")+'</div>'+head("The market decoded","Five developments worth understanding · dated sources")+
 grid(take(d).map(fmtStory))+head("Market timeline","Recent dated material reports; original publication time, not market-move causation.")+'<div class="v8-grid">'+arr(d.articles).filter(a=>a.published_iso&&a.link).slice().sort((a,b)=>String(b.published_iso).localeCompare(String(a.published_iso))).slice(0,6).map(a=>card(dt(a.published_iso),desc(story(a))+'<p class="v8-meta">'+src(a)+'</p>')).join("")+'</div>'+head("Earnings and corporate action radar","Material reported results and corporate action announcements.")+grid(arr(d.articles).filter(a=>/earnings|profit|revenue|results|dividend|buyback|bonus issue|stock split|acquisition|merger|order win/i.test(a.title||"")).slice(0,4).map(fmtStory))+
 head("Market Radar","Observed signals from dated market data, not trading calls.")+grid(radar(d).map(x=>card(x.title,desc(x.text))))+
 head("How today’s cues affect businesses","Explore potential transmission channels.")+grid(domino(d).map(x=>card(x.title,desc(x.body)+'<details><summary>What to watch</summary>'+desc(x.watch)+'<p class="v8-meta">Quote: '+esc(x.date)+'</p></details>')))+
 card("Data health",desc(healthy+" of "+feeds+" feeds returned recent dated stories. "+r.count+" curated reports; "+m.total+" same-session tracked quotes. Last successful snapshot: "+r.stamp+".")+'<details><summary>Feed-by-feed status</summary>'+arr(d.feed_health).map(x=>'<p>'+esc(x.name)+' · '+(x.ok?"Available":"Unavailable")+' · '+esc(x.recent_count??"Unknown")+' recent</p>').join("")+'</details>')+
 '<div class="v8-actions">'+button("Copy daily digest","copy")+button("Download shareable insight card","share")+button("Listen in Hindi","hindi")+'<p id="v8-status" role="status"></p></div>';
}
let moveGroup="indices",moveQuery="",movePage=0;
const moveGroups=[["indices","Indices & global"],["sectors","Sectors"],["stocks","Stocks"]];
function moveRows(data,group,term=""){
 const buckets={indices:[...arr(data.indices),...arr(data.indices_global)],sectors:arr(data.sectors),stocks:Object.values(data.stock_quotes||{})};
 const rows=buckets[group]||[], needle=term.trim().toLowerCase();
 return rows.filter(x=>!needle||[x.label,x.symbol,x.company_name,x.sector].some(y=>String(y||"").toLowerCase().includes(needle))).slice().sort((a,b)=>group==="stocks"?Math.abs(b.change_pct||0)-Math.abs(a.change_pct||0):0);
}
function moveSummary(x){const a=x.movement_analysis||{};return a.summary||a.interpretation||"This archived snapshot does not include a movement explanation."}
function movementResults(){
 const host=el("v8-move-results");if(!host||!d)return;
 const all=moveRows(d,moveGroup,moveQuery),size=10,pages=Math.max(1,Math.ceil(all.length/size));movePage=Math.min(Math.max(0,movePage),pages-1);
 host.innerHTML='<p class="v8-meta" role="status">'+all.length+' matching instruments · '+(all.length?movePage*size+1:0)+'–'+Math.min((movePage+1)*size,all.length)+' shown</p><div class="v8-move-list">'+all.slice(movePage*size,(movePage+1)*size).map(x=>{const a=x.movement_analysis||{},e=arr(a.evidence)[0];return '<article class="v8-card v8-move-row"><h3>'+esc(x.label||x.symbol)+'</h3><span class="v8-move-return '+(x.change_pct>0?"up":x.change_pct<0?"down":"")+'">'+esc(p(x.change_pct))+'</span><p class="v8-meta">'+esc(x.quote_date||"Quote date unavailable")+' · '+esc([a.display_status||a.status||'Archive context',a.method].filter(Boolean).join(' · '))+'</p><p>'+esc(moveSummary(x))+'</p>'+(e&&safe(e.link)?'<p class="v8-meta">Source: '+src(e)+' · '+esc(day(e.published_iso))+'</p>':'')+'<button type="button" class="v8-btn" data-entity="'+esc(x.symbol)+'">View evidence</button></article>'}).join("")+'</div>'+(all.length?'':'<p>No matching instruments.</p>')+'<div class="v8-move-pager"><button type="button" class="v8-btn" data-v8-movepage="-1" '+(movePage===0?"disabled":"")+'>Previous</button><span class="v8-meta">Page '+(movePage+1)+' of '+pages+'</span><button type="button" class="v8-btn" data-v8-movepage="1" '+(movePage===pages-1?"disabled":"")+'>Next</button></div>';
}
function renderMovements(){
 const host=el("v8-movements");if(!host||!d)return;
 const c=d.company_news_health||{}, coverage=num(c.with_session_evidence)?'<p class="v8-meta">Stock news coverage: '+esc(c.with_session_evidence)+' same-session · '+esc(c.with_earlier_evidence)+' earlier developments · '+esc(c.with_no_evidence)+' without a matched report. '+(num(c.searched_symbols)?esc(c.searched_symbols)+' of '+esc(c.universe)+' tracked stocks included in successful or recently cached searches. ':"")+(c.rate_limited?"Search provider limited requests; cached reports retained.":c.error?"Company feed currently unavailable.":"")+'</p>':"";
 host.innerHTML=head("Why prices moved","A related headline may help explain the move. Only publisher-attributed reports explicitly link an event to the price. Trading patterns alone cannot establish the cause.")+coverage+'<div class="v8-actions" aria-label="Instrument category">'+moveGroups.map(([k,t])=>'<button type="button" class="v8-btn v8-move-filter" data-v8-movegroup="'+k+'" aria-pressed="'+(k===moveGroup)+'">'+esc(t)+' ('+moveRows(d,k).length+')</button>').join("")+'</div><div class="v8-search"><input id="v8-move-query" type="search" aria-label="Search movement explanations" placeholder="Search name, symbol or industry" value="'+esc(moveQuery)+'"></div><div id="v8-move-results"></div>';movementResults();
}
function companyProfile(x){const stories=arr(d.articles).filter(a=>arr(a.tickers).some(t=>t.symbol===x.symbol));const mv=x.movement_analysis||{},peers=Object.values(d.stock_quotes||{}).filter(y=>y.sector===x.sector&&x.sector&&x.sector!=="Unclassified"&&num(y.pe)&&y.pe>0&&y.fundamentals_as_of).map(y=>y.pe).sort((a,b)=>a-b),median=peers.length>=3?peers.length%2?peers[(peers.length-1)/2]:(peers[peers.length/2-1]+peers[peers.length/2])/2:null;return card(x.company_name||x.label,desc((x.sector||"Sector unclassified")+" · "+(x.quote_date||"Quote date unavailable")+" · "+p(x.change_pct))+
 '<div class="v8-metrics">'+[["Price",f(x.price)],["1 week",p(x.week_pct)],["1 month",p(x.month_pct)],["P/E",f(x.pe)],["Forward P/E",f(x.fwd_pe)],["Peer median P/E",num(median)?f(median)+" ("+peers.length+")":"Unavailable"],["ROE",num(x.roe)?f(x.roe)+"%":"Unavailable"],["Earnings growth",num(x.earnings_growth)?f(x.earnings_growth)+"%":"Unavailable"],["Revenue growth",num(x.revenue_growth)?f(x.revenue_growth)+"%":"Unavailable"],["Profit margin",num(x.profit_margin)?f(x.profit_margin)+"%":"Unavailable"],["P/B",f(x.pb)],["Volatility",num(x.vol_30d)?f(x.vol_30d)+"%":"Unavailable"],["Beta",f(x.beta)]].map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join("")+'</div><p class="v8-meta">Fundamentals as of '+esc(x.fundamentals_as_of||"unavailable")+'. Financial health, debt and cash flows require filings where not present.</p><h3>Why did it move?</h3><p class="v8-meta">'+esc([mv.display_status||mv.status||'Archive context',mv.method].filter(Boolean).join(' · '))+'</p>'+desc(moveSummary(x))+arr(mv.evidence).map(a=>'<p>'+esc(a.title)+' — '+src(a)+'</p>').join("")+'<details open><summary>Price context and evidence</summary>'+desc(arr(mv.observations).join(" ")||"No price-context record available.")+'</details><details><summary>Research questions and risks</summary>'+desc("Check recurring earnings, cash generation, debt service, valuation relative to peers, order execution and upcoming disclosures. No price target or personalised advice.")+'</details>'+ (stories.length?'<details><summary>Related developments ('+stories.length+')</summary>'+stories.slice(0,8).map(a=>'<p>'+esc(story(a))+' — '+src(a)+'</p>').join("")+'</details>':desc("No recently matched stories in this snapshot.")));
}
function researchResults(){const host=el("v8-company-results");if(!host)return;let stocks=Object.values(d.stock_quotes||{}),term=query.trim().toLowerCase();if(term)stocks=stocks.filter(x=>[x.symbol,x.label,x.company_name,x.sector].some(v=>String(v||"").toLowerCase().includes(term)));if(personal){let list=[];try{list=JSON.parse(localStorage.getItem("mp_watchlist")||"[]")}catch{};stocks=stocks.filter(x=>list.includes(x.symbol))}host.innerHTML='<div class="v8-list">'+stocks.slice(0,16).map(x=>'<button type="button" class="v8-btn" data-v8-company="'+esc(x.symbol)+'">'+esc(x.label||x.symbol)+' · '+esc(p(x.change_pct))+'</button>').join("")+'</div>'+(stocks.length?'':'<p>No matching tracked companies.</p>')+'<div id="v8-profile">'+(company&&d.stock_quotes?.[company]?companyProfile(d.stock_quotes[company]):"")+'</div>';const match=term?take({...d,articles:arr(d.articles).filter(a=>[a.title,a.source,a.analysis?.reader_summary].join(" ").toLowerCase().includes(term))},6):[];el("v8-search-news").innerHTML=match.length?grid(match.map(fmtStory)):"";}
function renderResearch(){
 el("v8-research").innerHTML=head("Company research & intelligence search","Search the tracked universe and related developments; open a company profile.")+'<div class="v8-search"><input id="v8-query" type="search" placeholder="Company, symbol, sector or news keyword" aria-label="Search companies and news" value="'+esc(query)+'">'+button(personal?"Show all companies":"My watchlist","personal")+'</div><div id="v8-company-results"></div><div id="v8-search-news"></div>';researchResults();
}
function renderIPO(){const rows=arr(d.ipo_tracker?.items).map(i=>typeof scheduledIpo==="function"?scheduledIpo(i,d.ipo_tracker,ipoStatusDate(d)):i);el("v8-ipo").innerHTML=head("IPO research checklist","Offer details are dated and subscription is not a forecast.")+grid(rows.slice(0,12).map(i=>card(i.name||"Issue",desc((i.status||"Status unavailable")+" · Price band "+(i.price_band||"Unavailable")+" · Subscription "+(i.subscription||"Unavailable"))+'<details><summary>Dates, evidence and risk</summary>'+desc("Open: "+(i.open||"Unavailable")+" · Close: "+(i.close||"Unavailable")+" · Listing: "+(i.listing||"Unavailable"))+desc("Review the offer document, revenue and profit history, proceeds, promoters, peer multiples and risk factors. Unverified figures are not automatically assumed current.")+'</details>')));}
function renderEconomy(){el("v8-economy").innerHTML=head("Live cross-asset impact","Latest market quotes, distinct from official economic releases.")+grid(domino(d).map(x=>card(x.title,desc(x.body)+desc(x.watch))));}
function renderLibrary(){const rows=arr(d.intelligence?.prior_outlook_review),period=d.intelligence?.period_reviews||{},a=period.accountability;el("v8-library").innerHTML=head("Outlook accountability","Prior outlook compared with a subsequent observed session, not a prediction accuracy score.")+(a?card("Previous recorded scenario",desc("Observed Nifty "+p(a.observed_nifty_pct)+"; breadth participation change "+(num(a.breadth_change_pp)?f(a.breadth_change_pp)+" percentage points":"unavailable")+". "+a.note)+Object.entries(a.recorded_scenarios||{}).map(([k,v])=>desc(k+": "+v)).join("")):"")+grid(["weekly","monthly"].map(k=>{const x=period[k]||{};return card(k==="weekly"?"Weekly review":"Monthly landscape",desc(x.sessions>=2?p(x.nifty_return_pct)+" over "+x.sessions+" archived sessions ("+x.from+" to "+x.to+"). "+x.note:x.note||"Available after the next scheduled refresh."))}))+(rows.length?grid(rows.map(x=>card(x.sector,desc("Prior "+x.prior_stance+" ("+x.prior_quote_date+"); observed "+p(x.current_change_pct)+" ("+x.current_quote_date+").")+desc(x.note)))):desc("No comparable prior outlook in this snapshot."))+card("Latest edition",desc("Download a professional market brief from the selected snapshot.")+button("Download one-page PDF","pdf"));}
let researchPick="";
function renderInvesting(){
 const host=el("v8-investing");if(!host||!d)return;
 const review=d.movement_review||{}, sectors=arr(d.intelligence?.sector_outlook).slice().sort((a,b)=>String(a.label).localeCompare(String(b.label)));
 const stocks=Object.values(d.stock_quotes||{}).sort((a,b)=>String(a.label).localeCompare(String(b.label)));
 const pick=stocks.find(x=>x.symbol===researchPick)||stocks[0];
 const method=num(review.ai_selected)?review.ai_selected+" of "+review.instruments+" explanations use AI to select among calculated observations. The remainder use rules.":"This snapshot uses available market data and rule-based observations.";
 const disclaimer=card("Before you invest",desc("Educational research only. AA Advisory does not assess your goals, finances or risk tolerance here. These observations are not personal advice or instructions to buy, sell or hold. You can lose capital.")+desc("AI can make errors. Quotes may be delayed, and related news may not explain a move. Check exchange filings and consult a SEBI-registered investment adviser before acting."));
 const stockCard=x=>{
  const m=x.movement_analysis||{},e=arr(m.evidence)[0],checks=[];
  if(num(x.pe)&&x.pe>0)checks.push("At "+f(x.pe)+"× trailing earnings, compare the price with recurring earnings and cash flow. Check whether one-off gains inflated profit.");
  else checks.push("A positive earnings multiple is unavailable. Review operating cash flow, debt and the latest results.");
  if(num(x.vol_30d))checks.push("Review the size of recent swings before assuming a one-day move will persist.");
  if(num(x.vol_ratio)&&x.vol_ratio>=1.5)checks.push("Look for a disclosure that explains the unusually high turnover.");
  if(!e?.same_session)checks.push("Check the latest company announcements before attributing this move to a business event.");
  return card((x.company_name||x.label)+" · "+p(x.change_pct),desc([x.quote_date,m.display_status||m.status,m.method].filter(Boolean).join(" · "))+desc(moveSummary(x))+
    (e&&safe(e.link)?'<p>'+src(e)+' · '+esc(day(e.published_iso))+'</p>':'')+'<h4>What to check next</h4>'+checks.map(desc).join("")+
    (x.fundamentals_as_of?desc("Fundamentals dated "+String(x.fundamentals_as_of).slice(0,10)):"")+'<button type="button" class="v8-btn" data-entity="'+esc(x.symbol)+'">View company evidence</button>');
 };
 host.innerHTML=head("Investing research",d.date+" · "+method)+disclaimer+
 head("Research a company","Choose any tracked company to review its movement, evidence and investment risks.")+
 (pick?'<div class="v8-actions"><label for="v8-invest-pick">Company</label><select id="v8-invest-pick">'+stocks.map(x=>'<option value="'+esc(x.symbol)+'" '+(pick.symbol===x.symbol?"selected":"")+'>'+esc(x.label+" · "+(x.company_name||x.sector||""))+'</option>').join("")+'</select></div>'+stockCard(pick):desc("Company quotes unavailable for this date."))+
 head("Sector outlook","Research scores combine trend, breadth, fundamentals, news and risk. Coverage measures how much of the score could be calculated.")+
 grid(sectors.map(x=>{const index=q(d,x.symbol),mv=index?.movement_analysis||{};
 return card(x.label+" · "+(x.coverage>=60&&num(x.score)?x.stance+" "+x.score+"/100":"Limited data"),
   desc((x.coverage??0)+"% coverage · "+(mv.method||"Snapshot data"))+
   (index?desc(moveSummary(index)):"")+desc("Support — "+(arr(x.support)[0]||"No clear supporting signal."))+
   desc("Risk — "+(arr(x.risks)[0]||"The current pattern may reverse as new results arrive."))+
   desc("Next check — "+(x.invalidation||"Check whether breadth and relative performance persist."))+
   (safe(mv.evidence?.[0]?.link)?'<p>'+src(mv.evidence[0])+'</p>':""));}));
}
document.addEventListener("change",e=>{if(e.target.id==="v8-invest-pick"){researchPick=e.target.value;renderInvesting();el("v8-invest-pick")?.focus?.({preventScroll:true});}});
function render(){if(!d)return;renderInvesting();renderToday();renderResearch();renderIPO();renderEconomy();renderLibrary();renderMovements()}
function onSnapshot(x){if(x?.date){d=x;company="";render()}}
document.addEventListener("markets:snapshot",e=>onSnapshot(e.detail?.data));
document.addEventListener("input",e=>{if(e.target.id==="v8-query"){query=e.target.value;researchResults()}else if(e.target.id==="v8-move-query"){moveQuery=e.target.value;movePage=0;movementResults()}});
document.addEventListener("click",async e=>{const move=e.target.closest("[data-v8-movegroup],[data-v8-movepage]");if(move&&d){if(move.dataset.v8Movegroup){moveGroup=move.dataset.v8Movegroup;movePage=0;renderMovements()}else{movePage+=Number(move.dataset.v8Movepage);movementResults()}return}const b=e.target.closest("[data-v8],[data-v8-company]");if(!b||!d)return;if(b.dataset.v8Company){company=b.dataset.v8Company;researchResults();return}const k=b.dataset.v8,r=reportData(d);
 if(k==="pdf")dl("AA-Advisory-Daily-Market-Brief-"+d.date+".pdf",makePDF(d),"application/pdf");
 if(k==="personal"){personal=!personal;renderResearch()}
 if(k==="copy"){try{await navigator.clipboard.writeText([r.market,r.breadth,...r.stories.map(x=>x.fact+" Impact: "+x.impact+" ("+x.source+")"),...r.watch].join("\n\n"));el("v8-status").textContent="Digest copied."}catch{el("v8-status").textContent="Clipboard unavailable; use the PDF."}}
 if(k==="share"){const c=document.createElement("canvas");c.width=1080;c.height=1080;const ctx=c.getContext("2d");ctx.fillStyle="#111";ctx.fillRect(0,0,1080,1080);ctx.fillStyle="#fff";ctx.font="bold 56px Arial";ctx.fillText("Markets today.",65,100);ctx.font="28px Arial";ctx.fillText(d.date+" · AA Advisory",65,155);let yy=235;ctx.font="bold 37px Arial";for(const line of wrap(r.market,48,3)){ctx.fillText(line,65,yy);yy+=55}ctx.font="32px Arial";for(const line of wrap(r.breadth,55,2)){ctx.fillText(line,65,yy);yy+=48}yy+=35;for(const a of r.stories.slice(0,3)){for(const line of wrap(a.fact,52,3)){ctx.fillText(line,65,yy);yy+=44}yy+=22;if(yy>900)break}ctx.font="24px Arial";ctx.fillText("aaandadvisory.works/markets/ · Dated snapshot",65,1020);c.toBlob(blob=>{if(blob){const u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download="Market-insight-"+d.date+".png";a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}},"image/png")}
 if(k==="hindi"){const m=marketStats(d);if(!num(m.n?.change_pct)){el("v8-status").textContent="Benchmark data unavailable for Hindi recap.";return}if(!("speechSynthesis" in root)){el("v8-status").textContent="Speech playback unavailable on this device.";return}const voices=speechSynthesis.getVoices(),voice=voices.find(x=>/^hi/i.test(x.lang));if(!voice){el("v8-status").textContent="Hindi voice unavailable on this device.";return}const msg=new SpeechSynthesisUtterance("आज के बाजार का सार। निफ्टी में "+(m.n?.change_pct<0?"गिरावट":"बढ़त")+" "+Math.abs(m.n?.change_pct||0).toFixed(2)+" प्रतिशत। "+(num(m.up)?m.up+" शेयर बढ़े, "+m.down+" शेयर गिरे।":"")+" विस्तृत खबरों और जोखिमों के लिए बाजार रिपोर्ट पढ़ें।");msg.voice=voice;msg.lang="hi-IN";speechSynthesis.cancel();speechSynthesis.speak(msg);el("v8-status").textContent="Device-generated Hindi market recap."}
});
if(typeof snapshot!=="undefined"&&snapshot?.date)onSnapshot(snapshot);
})(typeof window!=="undefined"?window:globalThis);
