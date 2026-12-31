/* Markets 2.0 — native research workspace, compatible with v1 snapshots.
 * No third-party charting dependencies, user data remains in this browser.
 */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const num = (v) => typeof v === "number" && Number.isFinite(v);
  const fix = (v, d = 2) => num(v) ? v.toLocaleString("en-IN",{minimumFractionDigits:d,maximumFractionDigits:d}) : "—";
  const pct = (v) => num(v) ? (v > 0 ? "+" : "") + fix(v) + "%" : "—";
  const tone = (v) => !num(v) || v === 0 ? "v2-muted" : v > 0 ? "v2-up" : "v2-down";
  const arr = v => Array.isArray(v) ? v : [];
  let storageAvailable = true;
  const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { storageAvailable=false; return fallback; } };
  const write = (key, value) => { try { localStorage.setItem(key,JSON.stringify(value)); return true; } catch { storageAvailable=false; notify("Browser storage is unavailable; changes are temporary. Export Setup to keep a backup."); return false; } };
  const storageNote = () => storageAvailable ? "" : '<p class="v2-note" role="status">Browser storage is blocked; changes are temporary. Export Setup (JSON) from search to keep a backup.</p>';
  const safeUrl = v => { try { const u = new URL(v); return ["http:","https:"].includes(u.protocol) ? u.href : ""; } catch { return ""; } };
  const opt = (v,l,cur) => '<option value="'+esc(v)+'"'+(v===cur?" selected":"")+'>'+esc(l)+'</option>';
  const select = (id, label, options, current) => '<label>'+esc(label)+'<select class="v2-field" id="'+id+'">'+options.map(([v,l])=>opt(v,l,current)).join("")+'</select></label>';
  const button = (label,act,extra="") => '<button class="v2-button '+extra+'" type="button" data-act="'+esc(act)+'">'+esc(label)+'</button>';
  const metric = (label,value,cls="") => '<div class="v2-metric"><span>'+esc(label)+'</span><strong class="'+cls+'">'+esc(value)+'</strong></div>';
  const empty = text => '<div class="v2-empty">'+esc(text)+'</div>';
  const link = (s,txt) => '<button type="button" class="v2-link" data-entity="'+esc(s)+'">'+esc(txt)+'</button>';
  const title = (text) => '<h3 class="v2-section-title">'+esc(text)+'</h3>';
  const panel = $("v2-panel");
  try { const key="mp_v2_storage_probe"; localStorage.setItem(key,"1");localStorage.removeItem(key); } catch { storageAvailable=false; }
  function cleanScreen(raw={}){
    const f=raw&&typeof raw==="object"?raw:{};
    const allowed=(k,values,def)=>values.includes(f[k])?f[k]:def;
    return {q:typeof f.q==="string"?f.q.slice(0,250):"",min:num(f.min)?Math.max(0,Math.min(100,f.min)):0,
      beta:allowed("beta",["all","low","high"],"all"),trend:allowed("trend",["all","above","below"],"all"),
      sentiment:allowed("sentiment",["all","Bullish","Bearish","Neutral","No coverage"],"all"),
      signal:allowed("signal",["all","Divergence","Overbought","Oversold","Vol"],"all"),sector:typeof f.sector==="string"?f.sector:"all",
      sort:allowed("sort",["label","change_pct","week_pct","month_pct","conviction","beta","rsi_14","pe","vol_30d"],"conviction"),desc:typeof f.desc==="boolean"?f.desc:true};
  }
  const state = {
    view:"chart", symbol:"^NSEI", overlay:"", timeframe:"spark_3m", chartMode:"price", ma:"none", zoom:100, offset:100, chartCursor:null,
    heatMetric:"change_pct", heatSort:"desc", corrWindow:"3m", corrPair:null, rotationTrails:true,
    screen:{q:"",min:0,beta:"all",trend:"all",sentiment:"all",signal:"all",sector:"all",sort:"conviction",desc:true},
    news:{q:"",sentiment:"all",impact:"all",source:"all",sort:"impact"},
    holdingRows:arr(read("mp_v2_holdings",[])).filter(h=>h && typeof h.symbol==="string" && num(h.qty) && h.qty>0 && num(h.cost) && h.cost>=0),
    alerts:arr(read("mp_v2_alerts",[])).filter(a=>a && typeof a.symbol==="string" && num(a.threshold) && ["above","below","move","score"].includes(a.rule)),
    presets:arr(read("mp_v2_presets",[])).filter(p=>p && typeof p.name==="string" && p.filter && typeof p.filter==="object"),
    shock:-5, archiveFrom:"", archiveTo:"", replay:false, speed:1200, selected:"latest", displayedSelection:"latest", loading:false, error:"", latestStamp:"", liveSnapshot:null, history:[], historyLoading:false, historyFailed:0,
    layout:arr(read("mp_v2_layout",[]))
  };
  // Shared helpers preserve the original data and controls.
  function assets(data=snapshot) {
    return [...arr(data.indices),...arr(data.indices_global),...arr(data.sectors),...Object.values(data.stock_quotes||{})].filter(x=>x && x.symbol && x.label);
  }
  function asset(symbol, data=snapshot) { return assets(data).find(x=>x.symbol===symbol); }
  function category(symbol) { return stockQuotes[symbol]?"stock":sectorsData.some(s=>s.symbol===symbol)?"sector":"index"; }
  function openSecurity(symbol) { if(asset(symbol)) openEntityDrawer(category(symbol),symbol); else notify("This security is unavailable in the selected snapshot."); }
  function assetOptions(onlyStocks=false) { return (onlyStocks?Object.values(stockQuotes):assets()).map(a=>[a.symbol,(a.company_name&&a.company_name!==a.label?a.label+" · "+a.company_name:a.label)+" · "+a.symbol]); }
  function securityFor(a) { return arr(a.tickers).map(t=>t.symbol); }
  function matchingNews(symbol,data=snapshot){return arr(data.articles).filter(a=>securityFor(a).includes(symbol));}
  function sentiment(symbol) {
    const q=stockQuotes[symbol]; if(q?.news_sentiment) return q.news_sentiment;
    const news=matchingNews(symbol); if(!news.length)return "No coverage";
    let b=news.filter(x=>x.sentiment==="Bullish").length,r=news.filter(x=>x.sentiment==="Bearish").length;
    return b>r?"Bullish":r>b?"Bearish":"Neutral";
  }
  function tags(symbol) {return arr(stockQuotes[symbol]?.signal_tags || signalsData.find(x=>x.symbol===symbol)?.tags).map(t=>t.name);}
  function csv(name,rows) {
    const safe = v => { let s=String(v??""); if(/^[=+@\-]/.test(s)&&!/^[-+]?[0-9]+(?:\.[0-9]+)?%?$/.test(s))s="'"+s; return '"'+s.replace(/"/g,'""')+'"'; };
    download(name,rows.map(r=>r.map(safe).join(",")).join("\r\n"),"text/csv;charset=utf-8");
  }
  function download(name,data,mime="application/json") {
    const url=URL.createObjectURL(new Blob([data],{type:mime})),a=document.createElement("a");
    a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  let toastTimer;
  function notify(msg){let n=$("v2-toast");if(!n){n=document.createElement("div");n.id="v2-toast";n.className="v2-toast";n.setAttribute("role","status");document.body.append(n);}n.textContent=msg;n.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>n.hidden=true,3800);}
  function go(view,scroll=true){if(!["chart","screener","heatmap","rotation","correlation","portfolio","history","alerts"].includes(view))return;window.marketsV3Navigate?.("research",{scroll:false});state.view=view;document.querySelectorAll("#v2-nav button").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.view===view)));renderPanel();if(scroll)$("research-workspace").scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion)").matches?"auto":"smooth"});}
  function renderPanel(preserveDraft=false){
    if(!snapshot.date){panel.innerHTML=empty(state.error||"Loading market snapshot…");return;}
    const f={chart:renderChart,screener:renderScreener,heatmap:renderHeatmap,rotation:renderRotation,correlation:renderCorrelation,portfolio:renderPortfolio,history:renderHistory,alerts:renderAlerts}[state.view];
    // An automatic snapshot refresh must not discard an in-progress holding or alert.
    const draft=preserveDraft?[...panel.querySelectorAll("#v2-holding-form input,#v2-holding-form select,#v2-alert-form input,#v2-alert-form select")].map(el=>[el.id||el.name,el.value,el===document.activeElement]):[];
    try{
      const fullscreen=$("v2-dialog");
      if(state.view==="chart"&&fullscreen?.open&&fullscreen.getAttribute("aria-label")==="Chart explorer"){renderChart(fullscreen.querySelector(".v2-dialog-host"),true);return;}
      f(panel);
      for(const [key,value,focused] of draft){
        const el=panel.querySelector("#"+CSS.escape(key))||panel.querySelector('[name="'+CSS.escape(key)+'"]');
        if(el&&(el.tagName!=="SELECT"||[...el.options].some(o=>o.value===value))){el.value=value;if(focused)el.focus({preventScroll:true});}
      }
    }catch(error){console.error("Markets research view failed",state.view,error);panel.innerHTML=empty("This research view could not be displayed. Try switching views or refreshing the snapshot.")+button("Retry view","retry-view");panel.querySelector('[data-act="retry-view"]').onclick=()=>renderPanel();}
  }

  // Daily observations have actual session dates in v2. V1 data is never assigned invented dates.
  const windowCount={"spark_1w":7,"spark_1m":22,"spark_3m":66,"6m":132};
  function series(item,tf){
    const hist=arr(item?.history).filter(p=>typeof p.date==="string" && num(p.close) && p.close>0);
    if(hist.length>=2) return hist.slice(-windowCount[tf]).map(p=>({date:p.date,v:p.close}));
    if(tf==="6m")return [];
    return arr(item?.[tf]).filter(v=>num(v)&&v>0).map(v=>({date:null,v}));
  }
  function fullSeries(item){return arr(item?.history).filter(p=>typeof p.date==="string"&&num(p.close)&&p.close>0).map(p=>({date:p.date,v:p.close}));}
  function align(a,b){
    if(a.every(p=>p.date)&&b.every(p=>p.date)){
      const bm=new Map(b.map(p=>[p.date,p.v]));return a.filter(p=>bm.has(p.date)).map(p=>({date:p.date,a:p.v,b:bm.get(p.date)}));
    }
    // Old snapshots provide arrays, not session dates. Do not compare by assuming synchronous dates.
    return [];
  }
  function returns(points){return points.slice(1).map((x,i)=>100*(x.v/points[i].v-1));}
  function drawdown(points){let peak=-Infinity;return points.map(p=>{peak=Math.max(peak,p.v);return 100*(p.v/peak-1);});}
  function realized(points){const r=returns(points).slice(-30);if(r.length<10)return null;let m=r.reduce((a,b)=>a+b,0)/r.length;return Math.sqrt(r.reduce((a,b)=>a+(b-m)**2,0)/(r.length-1)*252);}
  function corr(a,b){if(a.length!==b.length||a.length<8)return null;const ma=a.reduce((x,y)=>x+y,0)/a.length,mb=b.reduce((x,y)=>x+y,0)/b.length;let c=0,va=0,vb=0;for(let i=0;i<a.length;i++){c+=(a[i]-ma)*(b[i]-mb);va+=(a[i]-ma)**2;vb+=(b[i]-mb)**2;}return va&&vb?Math.max(-1,Math.min(1,c/Math.sqrt(va*vb))):null;}
  function pairReturns(x,y,tf){const a=align(series(x,tf),series(y,tf));return {days:a.slice(1).map(p=>p.date),a:returns(a.map(p=>({v:p.a}))),b:returns(a.map(p=>({v:p.b})))};}
  function chartData(item,config){
    let points=series(item,config.timeframe),comparisons=(config.overlay==="__compare__"?compareList:[config.overlay]).filter(x=>x&&x!==item.symbol).map(s=>asset(s)).filter(Boolean).slice(0,3);
    let message="", auxiliary=comparisons.map(q=>({...q,pts:series(q,config.timeframe)})).filter(q=>q.pts.length>=2);
    if(auxiliary.length){
      if(points.every(p=>p.date)&&auxiliary.every(q=>q.pts.every(p=>p.date))){
        const maps=auxiliary.map(q=>new Map(q.pts.map(p=>[p.date,p.v])));
        const aligned=points.filter(p=>maps.every(m=>m.has(p.date))).map(p=>({...p,others:maps.map(m=>m.get(p.date))}));
        if(aligned.length>=2)points=aligned;else{message="Overlay unavailable: no sufficient common session dates.";auxiliary=[];}
      }else if(points.every(p=>!p.date)&&auxiliary.every(q=>q.pts.every(p=>!p.date))){
        const n=Math.min(points.length,...auxiliary.map(q=>q.pts.length));
        if(n>=2){points=points.slice(-n).map((p,i)=>({...p,others:auxiliary.map(q=>q.pts[q.pts.length-n+i].v)}));message="Legacy overlay uses relative observation order, not synchronized market dates. Do not interpret it as same-session performance.";}
      }else{message="Cannot combine dated and undated histories.";auxiliary=[];}
    }
    if(config.timeframe==="6m"&&!points.length)message="Six-month history will appear after the next v2 data refresh.";
    let full=fullSeries(item);if(!full.length)full=series(item,"spark_3m");
    const size=Math.max(2,Math.ceil(points.length*config.zoom/100)),start=Math.max(0,Math.round((points.length-size)*config.offset/100)),end=Math.min(points.length,start+size);
    const visible=points.slice(start,end),base=visible[0]?.v;
    const factor=config.chartMode==="return"?v=>100*(v/base-1):v=>v;
    const main=visible.map(p=>factor(p.v));
    const lines=[{label:item.label,values:main,stroke:"var(--v2-text)",dash:""}];
    if(auxiliary.length&&config.chartMode==="return")auxiliary.forEach((q,j)=>{const first=visible[0]?.others?.[j];if(num(first)&&first>0)lines.push({label:q.label,values:visible.map(p=>100*(p.others[j]/first-1)),stroke:["var(--v2-muted)","#8b8b97","#73737e"][j],dash:["6 4","2 4","12 5"][j]});});
    if(config.ma!=="none"){
      const n=Number(config.ma),ma=visible.map((p,idx)=>{
        let pos=p.date?full.findIndex(x=>x.date===p.date):-1;
        if(pos<0)pos=Math.max(0,full.length-points.length+start+idx);
        if(pos<n-1)return null;return factor(full.slice(pos-n+1,pos+1).reduce((s,x)=>s+x.v,0)/n);
      });
      if(ma.some(num))lines.push({label:"SMA "+n,values:ma,stroke:"#8b8b97",dash:"2 5"});
      else message+=(message?" ":"")+"Insufficient observations for this moving average.";
    }
    if(config.chartMode==="price"&&auxiliary.length)message+=(message?" ":"")+"Switch to Return to overlay instruments in comparable units.";
    return {points:visible,lines,message,count:points.length,base,comparisons:auxiliary.map(q=>q.label)};
  }
  function chartMarkup(item,config,extra=false){
    const options=assetOptions(),overlayOptions=[["","None"],...(compareList.length>1?[["__compare__","My compare list"]]:[]),...options.filter(([s])=>s!==item.symbol)];
    return '<div class="v2-toolbar">'+select("v2-chart-symbol","Instrument",options,item.symbol)+select("v2-overlay","Comparison",overlayOptions,config.overlay)+select("v2-tf","Timeframe",[["spark_1w","1W"],["spark_1m","1M"],["spark_3m","3M"],["6m","6M"]],config.timeframe)+select("v2-chart-mode","View",[["price","Price"],["return","Return %"]],config.chartMode)+select("v2-ma","Overlay",[["none","No MA"],["20","SMA 20"],["50","SMA 50"]],config.ma)+(extra?"":button("Fullscreen","fullscreen"))+button("CSV","chart-export")+'</div><div id="v2-chart-render"></div><div class="v2-toolbar" style="margin-top:12px"><label>Zoom <input id="v2-zoom" class="v2-field" type="range" min="15" max="100" step="5" value="'+config.zoom+'"></label><label>Pan <input id="v2-offset" class="v2-field" type="range" min="0" max="100" step="1" value="'+config.offset+'"></label>'+button("Reset range","chart-reset")+'</div>';
  }
  function chartSVG(target,item,config){
    const data=chartData(item,config),p=data.points,lines=data.lines,all=lines.flatMap(l=>l.values.filter(num));if(p.length<2||!all.length){target.innerHTML=empty(data.message||"Not enough observations to chart.");return;}
    const w=800,h=300,l=64,r=17,t=18,b=34,iw=w-l-r,ih=h-t-b;
    let mn=Math.min(...all),mx=Math.max(...all),pad=(mx-mn||Math.max(Math.abs(mx)*.02,1))*.10;mn-=pad;mx+=pad;
    const X=i=>l+iw*i/(p.length-1),Y=v=>t+(mx-v)/(mx-mn)*ih;
    const yFmt=v=>config.chartMode==="return"?fix(v,1)+"%":fix(v,Math.abs(v)<100?2:0);
    let grid="",xLabs="";
    for(let i=0;i<=4;i++){let v=mn+(mx-mn)*i/4,y=Y(v);grid+='<line class="v2-gridline" x1="'+l+'" y1="'+y+'" x2="'+(w-r)+'" y2="'+y+'"/><text x="'+(l-8)+'" y="'+(y+4)+'" text-anchor="end">'+esc(yFmt(v))+'</text>';}
    let ticks=[...new Set([0,Math.floor((p.length-1)/3),Math.floor((p.length-1)*2/3),p.length-1])];
    ticks.forEach(i=>{const label=p[i].date?p[i].date.slice(5):"Obs "+(i+1);xLabs+='<text x="'+X(i)+'" y="'+(h-11)+'" text-anchor="'+(i===0?"start":i===p.length-1?"end":"middle")+'">'+esc(label)+'</text>';});
    const paths=lines.map(line=>{let d="",prev=false;line.values.forEach((v,i)=>{if(num(v)){d+=(prev?" L":" M")+X(i).toFixed(2)+","+Y(v).toFixed(2);prev=true;}else prev=false;});return '<path d="'+d+'" fill="none" stroke="'+line.stroke+'" stroke-width="2.2" stroke-dasharray="'+line.dash+'" vector-effect="non-scaling-stroke"/>';}).join("");
    const last=p.length-1,perf=(p[last].v/p[0].v-1)*100,dd=Math.min(...drawdown(p)),vol=realized(p);
    target.innerHTML='<div class="v2-chart-header"><div><h3>'+esc(item.label)+' <span id="v2-chart-price">'+esc(fix(p[last].v))+'</span></h3><div class="v2-chart-values"><span id="v2-chart-date">'+esc(p[last].date||"Last observation")+'</span><span class="'+tone(perf)+'">'+esc(pct(perf))+' displayed range</span><span>'+p.length+' observations</span></div></div><div id="v2-chart-hover" class="v2-note" aria-live="polite"></div></div><svg class="v2-chart" tabindex="0" role="img" aria-label="'+esc(item.label+' time series; use left and right arrow keys to inspect')+'" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none">'+grid+paths+xLabs+'<g id="v2-crosshair" visibility="hidden"><line id="v2-crossline" x1="0" y1="'+t+'" x2="0" y2="'+(h-b)+'" stroke="var(--v2-muted)" stroke-dasharray="3 3"/><circle id="v2-crossdot" r="4" fill="var(--v2-text)" stroke="var(--v2-bg)" stroke-width="2"/></g></svg><div class="v2-legend">'+lines.map(a=>'<span><i style="background:'+a.stroke+'"></i>'+esc(a.label)+'</span>').join("")+'</div><div class="v2-grid">'+metric("Range return",pct(perf),tone(perf))+metric("Max drawdown",pct(dd),tone(dd))+metric("Annualized vol.",num(vol)?fix(vol,1)+"%":"—")+metric("Last recorded close",fix(item.price))+'</div><p class="v2-note">'+esc(data.message||(!p[0].date?"Legacy snapshot: observation order only; no session dates were stored.":"Adjusted daily closes, not streaming intraday prices."))+'</p>';
    const svg=target.querySelector("svg"),cross=target.querySelector("#v2-crosshair"),crossline=target.querySelector("#v2-crossline"),dot=target.querySelector("#v2-crossdot");let cursor=last;
    function hover(i){cursor=Math.max(0,Math.min(last,i));cross.setAttribute("visibility","visible");crossline.setAttribute("x1",X(cursor));crossline.setAttribute("x2",X(cursor));dot.setAttribute("cx",X(cursor));dot.setAttribute("cy",Y(lines[0].values[cursor]));target.querySelector("#v2-chart-price").textContent=fix(p[cursor].v);target.querySelector("#v2-chart-date").textContent=p[cursor].date||"Observation "+(cursor+1);target.querySelector("#v2-chart-hover").textContent=lines.map(z=>z.label+": "+(num(z.values[cursor])?yFmt(z.values[cursor]):"—")).join(" · ");}
    svg.addEventListener("pointermove",e=>{const rect=svg.getBoundingClientRect();hover(Math.round(((e.clientX-rect.left)/rect.width*w-l)/iw*last));});
    svg.addEventListener("pointerdown",e=>{const rect=svg.getBoundingClientRect();hover(Math.round(((e.clientX-rect.left)/rect.width*w-l)/iw*last));});
    svg.addEventListener("pointerleave",()=>{hover(last);cross.setAttribute("visibility","hidden");});
    svg.addEventListener("keydown",e=>{if(["ArrowLeft","ArrowRight","Home","End"].includes(e.key)){e.preventDefault();hover(e.key==="Home"?0:e.key==="End"?last:cursor+(e.key==="ArrowLeft"?-1:1));}});
  }
  function renderChart(root,fullscreen=false){
    const options=assets();let item=asset(state.symbol)||options[0];if(!item){root.innerHTML=empty("No assets available.");return;}
    state.symbol=item.symbol;
    root.innerHTML=chartMarkup(item,state,fullscreen);
    const target=root.querySelector("#v2-chart-render");
    chartSVG(target,item,state);
    [["v2-chart-symbol","symbol"],["v2-overlay","overlay"],["v2-tf","timeframe"],["v2-chart-mode","chartMode"],["v2-ma","ma"]].forEach(([id,k])=>root.querySelector("#"+id).addEventListener("change",e=>{
      state[k]=e.target.value;if(k==="overlay"&&state.overlay)state.chartMode="return";if(k==="symbol"&&state.symbol===state.overlay)state.overlay="";renderChart(root,fullscreen);
    }));
    [["v2-zoom","zoom"],["v2-offset","offset"]].forEach(([id,k])=>root.querySelector("#"+id).addEventListener("input",e=>{state[k]=Number(e.target.value);chartSVG(target,item,state);}));
    root.querySelector('[data-act="chart-reset"]').onclick=()=>{state.zoom=100;state.offset=100;renderChart(root,fullscreen);};
    root.querySelector('[data-act="chart-export"]').onclick=()=>{const d=chartData(item,state);csv("markets-"+item.symbol.replace(/[^\w-]/g,"")+"-series.csv",[["Session (or observation)","Close",...d.comparisons.map(l=>l+" close")],...d.points.map((p,i)=>[p.date||i+1,p.v,...(p.others||[])])]);};
    const full=root.querySelector('[data-act="fullscreen"]');if(full)full.onclick=()=>showDialog("Chart explorer",host=>renderChart(host,true));
  }
  function showDialog(heading,fill){
    const prior=$("v2-dialog");prior?.close();prior?.remove();if(heading==="Chart explorer")panel.replaceChildren();
    let d=document.createElement("dialog");d.id="v2-dialog";d.className="v2-dialog";d.setAttribute("aria-label",heading);
    d.innerHTML='<div class="v2-workspace-header"><h2>'+esc(heading)+'</h2><button class="v2-button" type="button" aria-label="Close dialog">Close</button></div><div class="v2-dialog-host"></div>';
    document.body.append(d);d.querySelector("button").onclick=()=>d.close();d.addEventListener("close",()=>{d.remove();if(state.view==="chart")renderPanel();},{once:true});fill(d.querySelector(".v2-dialog-host"));d.showModal();
  }
  // Screen all priced tracked equities, not just signal cards.
  const screenColumns=[["label","Security"],["change_pct","1D"],["week_pct","1W"],["month_pct","1M"],["conviction","Score"],["beta","Beta"],["rsi_14","RSI"],["pe","P/E"],["vol_30d","Vol."]];
  function filteredStocks(){
    const f=state.screen,q=String(f.q||"").toLowerCase().trim();
    let list=Object.values(stockQuotes).filter(x=>(!q||(x.label+" "+x.symbol+" "+(x.company_name||"")).toLowerCase().includes(q))&&(!f.min||(num(x.conviction)&&x.conviction>=f.min))&&(f.beta==="all"||num(x.beta)&&(f.beta==="low"?x.beta<1:x.beta>=1))&&(f.trend==="all"||(f.trend==="above"?x.above_50dma===true:x.above_50dma===false))&&(f.sentiment==="all"||sentiment(x.symbol)===f.sentiment)&&(f.signal==="all"||tags(x.symbol).some(t=>t.includes(f.signal)))&&(f.sector==="all"||(x.sector||"Unclassified")===f.sector));
    const key=f.sort;return list.sort((a,b)=>{const av=a[key],bv=b[key];if(av==null)return bv==null?0:1;if(bv==null)return -1;return (typeof av==="string"?av.localeCompare(bv):av-bv)*(f.desc?-1:1);});
  }
  function renderScreener(root){
    const f=state.screen,sectorOptions=[...new Set(Object.values(stockQuotes).map(x=>x.sector||"Unclassified"))].sort();
    root.innerHTML=storageNote()+'<div class="v2-toolbar"><label>Search<input id="v2-sq" type="search" class="v2-field" placeholder="Name or symbol" value="'+esc(f.q)+'"></label><label>Min. score <span id="v2-min-label">'+f.min+'</span><input id="v2-min" class="v2-field" type="range" min="0" max="100" step="5" value="'+f.min+'"></label>'+select("v2-beta","Beta",[["all","Any"],["low","Below 1"],["high","1 or higher"]],f.beta)+select("v2-trend","Trend",[["all","Any"],["above","Above 50-DMA"],["below","Below 50-DMA"]],f.trend)+select("v2-sentiment","News",[["all","Any"],["Bullish","Bullish"],["Bearish","Bearish"],["Neutral","Neutral"],["No coverage","No coverage"]],f.sentiment)+select("v2-signal","Signal",[["all","Any"],["Divergence","Divergence"],["Overbought","Overbought"],["Oversold","Oversold"],["Vol","Volume"]],f.signal)+select("v2-sector","Sector",[["all","Any"],...sectorOptions.map(x=>[x,x])],f.sector)+'</div><div class="v2-toolbar">'+button("Reset","screen-reset")+button("Save preset","screen-save")+select("v2-preset","Saved filters",[["","Select preset"],...state.presets.map((p,i)=>[String(i),p.name])],"")+button("Delete preset","screen-delete")+button("Export CSV","screen-csv")+'</div><div id="v2-screen-results"></div>';
    const results=root.querySelector("#v2-screen-results");
    function update(){
      const rows=filteredStocks();results.innerHTML='<p class="v2-note">'+rows.length+' of '+Object.keys(stockQuotes).length+' tracked equities · click a heading to sort</p><div class="v2-scroll"><table class="v2-table"><thead><tr>'+screenColumns.map(([k,l])=>'<th scope="col" aria-sort="'+(f.sort===k?(f.desc?"descending":"ascending"):"none")+'"><button type="button" data-sort="'+k+'">'+l+(f.sort===k?(f.desc?" ↓":" ↑"):"")+'</button></th>').join("")+'<th>News / Signals</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+link(x.symbol,x.label)+'</td>'+screenColumns.slice(1).map(([k])=>'<td class="'+(k.endsWith("_pct")?tone(x[k]):"")+'">'+esc(k.endsWith("_pct")?pct(x[k]):fix(x[k],["conviction","rsi_14","vol_30d"].includes(k)?1:2))+'</td>').join("")+'<td title="'+esc(tags(x.symbol).join(" · "))+'">'+esc(sentiment(x.symbol)+(tags(x.symbol).some(t=>t.includes("Divergence"))?" · Divergence":""))+'</td></tr>').join("")+(rows.length?"":'<tr><td colspan="10">'+empty("No equities match these filters.")+'</td></tr>')+'</tbody></table></div>';
      results.querySelectorAll("[data-sort]").forEach(b=>b.onclick=()=>{if(f.sort===b.dataset.sort)f.desc=!f.desc;else{f.sort=b.dataset.sort;f.desc=f.sort!=="label";}update();});
    }
    update();
    [["v2-sq","q"],["v2-min","min"],["v2-beta","beta"],["v2-trend","trend"],["v2-sentiment","sentiment"],["v2-signal","signal"],["v2-sector","sector"]].forEach(([id,k])=>root.querySelector("#"+id).addEventListener(["q","min"].includes(k)?"input":"change",e=>{f[k]=k==="min"?Number(e.target.value):e.target.value;root.querySelector("#v2-min-label").textContent=f.min;update();}));
    root.querySelector('[data-act="screen-reset"]').onclick=()=>{Object.assign(f,{q:"",min:0,beta:"all",trend:"all",sentiment:"all",signal:"all",sector:"all",sort:"conviction",desc:true});renderScreener(root);};
    root.querySelector('[data-act="screen-save"]').onclick=()=>showDialog("Save screener preset",host=>{
      host.innerHTML='<form><label class="v2-label">Preset name<input class="v2-field" maxlength="40" required id="v2-preset-name"></label><button class="v2-button primary" style="margin-top:12px">Save</button></form>';
      host.querySelector("form").onsubmit=e=>{e.preventDefault();const name=host.querySelector("input").value.trim();if(!name)return;state.presets=[...state.presets.filter(p=>p.name!==name),{name,filter:{...f}}].slice(-20);const saved=write("mp_v2_presets",state.presets);$("v2-dialog").close();renderScreener(root);if(saved)notify("Preset saved.");};
    });
    root.querySelector("#v2-preset").onchange=e=>{const p=state.presets[Number(e.target.value)];if(e.target.value!==""&&p){Object.assign(f,cleanScreen(p.filter));renderScreener(root);root.querySelector("#v2-preset").value=String(state.presets.indexOf(p));}};
    root.querySelector('[data-act="screen-delete"]').onclick=()=>{const v=root.querySelector("#v2-preset").value;if(v==="")return notify("Select a preset first.");state.presets.splice(Number(v),1);write("mp_v2_presets",state.presets);renderScreener(root);};
    root.querySelector('[data-act="screen-csv"]').onclick=()=>csv("markets-screener-"+snapshot.date+".csv",[screenColumns.map(x=>x[1]).concat("News","Signals"),...filteredStocks().map(x=>screenColumns.map(([k])=>x[k]).concat(sentiment(x.symbol),tags(x.symbol).join("; ")))]);
  }

  function renderHeatmap(root){
    const all=Object.values(stockQuotes),m=state.heatMetric;let list=all.filter(q=>num(q[m])).sort((a,b)=>(a[m]-b[m])*(state.heatSort==="desc"?-1:1)),max=Math.max(1,...list.map(x=>Math.abs(x[m])));
    let up=all.filter(x=>x.change_pct>0).length,down=all.filter(x=>x.change_pct<0).length,flat=all.filter(x=>x.change_pct===0).length;
    root.innerHTML='<div class="v2-toolbar">'+select("v2-heat-metric","Color by",[["change_pct","1D return"],["week_pct","1W return"],["month_pct","1M return"],["conviction","Conviction"],["vol_30d","Volatility"]],m)+select("v2-heat-sort","Sort",[["desc","High to low"],["asc","Low to high"]],state.heatSort)+'</div><div class="v2-grid">'+metric("Advances",up,"v2-up")+metric("Declines",down,"v2-down")+metric("Unchanged",flat)+metric("Coverage",all.length)+'</div><div class="v2-heat">'+list.map(x=>{const val=x[m],direction=m.endsWith("_pct"),intensity=.06+Math.min(1,Math.abs(val)/max)*.23,bg=direction?(val>0?'rgba(16,185,129,'+intensity+')':val<0?'rgba(244,63,94,'+intensity+')':'var(--v2-panel)'):'var(--v2-panel)';return '<button class="v2-tile" style="background:'+bg+'" data-entity="'+esc(x.symbol)+'"><strong>'+esc(x.label)+'</strong><span class="'+(direction?tone(val):"")+'">'+esc(direction?pct(val):fix(val,1)+(m==="vol_30d"?"%":""))+'</span><small class="v2-muted">'+esc((x.sector||"").slice(0,21))+'</small></button>';}).join("")+'</div><p class="v2-note">Equal-size tiles show the tracked universe, not the whole NSE or index weights. '+(all.length-list.length)+' securities lack the selected metric.</p>';
    root.querySelector("#v2-heat-metric").onchange=e=>{state.heatMetric=e.target.value;renderHeatmap(root);};root.querySelector("#v2-heat-sort").onchange=e=>{state.heatSort=e.target.value;renderHeatmap(root);};
  }

  // Quadrant coordinates use the repository's excess monthly/weekly return heuristic, not proprietary RRG.
  function rotationPoint(q){return num(q.rs_month)&&num(q.rs_week)?{x:q.rs_month,y:q.rs_week}:null;}
  function renderRotation(root){
    const sectors=sectorsData.filter(rotationPoint),hist=state.history.filter(x=>x.date<=snapshot.date).slice(-5);
    if(!sectors.length){root.innerHTML=empty("Relative strength is not available.");return;}
    let trails=sectors.map(q=>({q,points:hist.filter(x=>x.date<snapshot.date).map(x=>rotationPoint(arr(x.sectors).find(s=>s.symbol===q.symbol)||{})).filter(Boolean).concat(rotationPoint(q))}));
    const maxX=Math.max(1,...trails.flatMap(z=>z.points.map(p=>Math.abs(p.x))))*1.15,maxY=Math.max(1,...trails.flatMap(z=>z.points.map(p=>Math.abs(p.y))))*1.2;
    const w=800,h=410,left=75,right=45,top=30,bottom=35,X=v=>left+(v+maxX)/(maxX*2)*(w-left-right),Y=v=>top+(maxY-v)/(maxY*2)*(h-top-bottom),cx=X(0),cy=Y(0);
    let svg='<svg class="v2-rrg" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Sector rotation plot; horizontal monthly relative performance, vertical weekly relative performance"><rect x="'+cx+'" y="'+top+'" width="'+(w-right-cx)+'" height="'+(cy-top)+'" fill="rgba(16,185,129,.07)"/><rect x="'+left+'" y="'+cy+'" width="'+(cx-left)+'" height="'+(h-bottom-cy)+'" fill="rgba(244,63,94,.07)"/><line class="v2-gridline" x1="'+left+'" y1="'+cy+'" x2="'+(w-right)+'" y2="'+cy+'"/><line class="v2-gridline" x1="'+cx+'" y1="'+top+'" x2="'+cx+'" y2="'+(h-bottom)+'"/><text x="'+(left+8)+'" y="'+(top+16)+'">Improving</text><text x="'+(w-right-8)+'" y="'+(top+16)+'" text-anchor="end">Leading</text><text x="'+(left+8)+'" y="'+(h-bottom-8)+'">Lagging</text><text x="'+(w-right-8)+'" y="'+(h-bottom-8)+'" text-anchor="end">Weakening</text><text x="'+cx+'" y="'+(h-8)+'" text-anchor="middle">Monthly excess return (pp)</text><text x="14" y="'+cy+'" text-anchor="middle" transform="rotate(-90 14 '+cy+')">Weekly excess return (pp)</text>';
    for(let i=-2;i<=2;i++){let x=i*maxX/2,y=i*maxY/2;svg+='<text x="'+X(x)+'" y="'+(h-bottom+16)+'" text-anchor="middle">'+fix(x,1)+'</text><text x="'+(left-7)+'" y="'+(Y(y)+4)+'" text-anchor="end">'+fix(y,1)+'</text>';}
    // Place labels greedily with alternate offsets to keep nearby sector names readable.
    const occupied=[];
    trails.forEach(z=>{let p=rotationPoint(z.q),x=X(p.x),y=Y(p.y),color=p.y>0?"var(--v2-green)":p.y<0?"var(--v2-red)":"var(--v2-muted)";
      if(state.rotationTrails&&z.points.length>1)svg+='<polyline fill="none" stroke="'+color+'" opacity=".5" stroke-dasharray="3 4" points="'+z.points.map(a=>X(a.x)+","+Y(a.y)).join(" ")+'"/>';
      let label=String(z.q.label),lw=label.length*6.4,candidates=[[x+9,y-8],[x+9,y+18],[x-lw-9,y-8],[x-lw-9,y+18],[x+10,y-22],[x-lw-10,y+32]];
      let loc=candidates.find(([lx,ly])=>lx>=left&&lx+lw<=w-right&&ly>=top+14&&ly<=h-bottom&&!occupied.some(a=>lx<a.x+a.w&&lx+lw>a.x&&ly-12<a.y+5&&ly+4>a.y-12))||[Math.min(w-right-lw,Math.max(left,x+9)),Math.max(top+15,y-8)];
      occupied.push({x:loc[0],y:loc[1],w:lw});
      svg+='<g data-entity="'+esc(z.q.symbol)+'" tabindex="0" role="button" aria-label="'+esc(z.q.label+' '+z.q.quadrant)+'"><title>'+esc(z.q.label+' '+pct(p.x)+' monthly, '+pct(p.y)+' weekly')+'</title><line x1="'+x+'" y1="'+y+'" x2="'+loc[0]+'" y2="'+(loc[1]-4)+'" stroke="var(--v2-muted)" opacity=".4"/><circle cx="'+x+'" cy="'+y+'" r="6" fill="'+color+'"/><text x="'+loc[0]+'" y="'+loc[1]+'" style="fill:var(--v2-text);font-weight:600">'+esc(label)+'</text></g>';
    });
    svg+='</svg>';
    root.innerHTML='<div class="v2-toolbar">'+button(state.rotationTrails?"Hide trails":"Show trails","rotation-trails")+button("Load archive trails","rotation-load")+'</div>'+svg+'<div class="v2-scroll" style="margin-top:12px"><table class="v2-table"><thead><tr><th>Sector</th><th>Quadrant</th><th>1W relative (pp)</th><th>1M relative (pp)</th></tr></thead><tbody>'+sectors.map(q=>'<tr><td>'+link(q.symbol,q.label)+'</td><td>'+esc(q.quadrant)+'</td><td class="'+tone(q.rs_week)+'">'+fix(q.rs_week)+'</td><td class="'+tone(q.rs_month)+'">'+fix(q.rs_month)+'</td></tr>').join("")+'</tbody></table></div><p class="v2-note">Relative performance versus Nifty 50, expressed in percentage points. This is an excess-return quadrant model, not a proprietary RRG calculation. Trails use actual archived snapshots only.</p>';
    root.querySelector('[data-act="rotation-trails"]').onclick=()=>{state.rotationTrails=!state.rotationTrails;renderRotation(root);};root.querySelector('[data-act="rotation-load"]').onclick=async()=>{await loadHistory();if(state.view==="rotation")renderRotation(root);};
  }

  function renderCorrelation(root){
    const c=snapshot.correlation||{},all=assets().filter(a=>category(a.symbol)==="index"),dated=all.filter(a=>fullSeries(a).length>=10),isDated=dated.length>=2;
    const labels=isDated?dated.map(a=>a.label):arr(c.labels),symbols=isDated?dated.map(a=>a.symbol):labels.map(l=>all.find(a=>a.label===l)?.symbol||"");
    const tf=state.corrWindow==="1m"?"spark_1m":"spark_3m";
    const cells=isDated?dated.map(a=>dated.map(b=>{const r=pairReturns(a,b,tf);return corr(r.a,r.b);})):arr(c.matrix);
    if(!labels.length){root.innerHTML=empty("Correlation matrix unavailable.");return;}
    const matrix='<div class="v2-scroll"><table class="v2-table v2-corr"><thead><tr><th>Asset</th>'+labels.map(l=>'<th title="'+esc(l)+'">'+esc(l)+'</th>').join("")+'</tr></thead><tbody>'+labels.map((label,i)=>'<tr><th>'+esc(label)+'</th>'+labels.map((_,j)=>{const v=cells[i]?.[j],alpha=num(v)?(.04+Math.abs(v)*.28):0,bg=!num(v)?"var(--v2-panel)":v>0?"rgba(16,185,129,"+alpha+")":v<0?"rgba(244,63,94,"+alpha+")":"var(--v2-panel)";return '<td><button type="button" title="'+esc(label+" / "+labels[j])+'" aria-label="'+esc(label+" and "+labels[j]+": "+fix(v))+'" data-pair="'+i+','+j+'" style="background:'+bg+'">'+fix(v)+'</button></td>';}).join("")+'</tr>').join("")+'</tbody></table></div>';
    root.innerHTML='<div class="v2-toolbar">'+select("v2-corr-tf","Window",[["1m","1M"],["3m","3M"]],state.corrWindow)+button("CSV","corr-csv")+'</div>'+matrix+'<div id="v2-corr-pair"></div><p class="v2-note">'+(isDated?"Pearson correlation of daily returns aligned on common session dates. Missing or insufficient observations appear as —.":"Legacy stored 3M matrix; original pipeline did not align actual trading dates. Alternate windows and scatter plots become available with v2 histories.")+'</p>';
    if(!isDated)root.querySelector("#v2-corr-tf").disabled=true;
    function pair(i,j){state.corrPair=[i,j];const node=root.querySelector("#v2-corr-pair"),a=asset(symbols[i]),b=asset(symbols[j]),v=cells[i]?.[j];
      node.innerHTML=title(labels[i]+" × "+labels[j])+'<div class="v2-grid">'+metric("Correlation",fix(v))+metric("Interpretation",!num(v)?"Unavailable":v>.6?"Strong positive":v<-.6?"Strong negative":Math.abs(v)<.25?"Weak":"Moderate")+'</div>';
      if(a&&b&&isDated){const p=pairReturns(a,b,tf);node.innerHTML+='<p class="v2-note">'+p.a.length+' matched return observations</p>'+scatter(p,labels[i],labels[j])+button("Overlay returns","corr-chart");node.querySelector('[data-act="corr-chart"]').onclick=()=>{state.symbol=a.symbol;state.overlay=b.symbol;state.chartMode="return";state.timeframe=tf;go("chart");};}
    }
    function scatter(p,xLabel,yLabel){if(p.a.length<8)return empty("Insufficient aligned returns.");const max=Math.max(.1,...p.a.map(Math.abs),...p.b.map(Math.abs))*1.1,X=x=>300+x/max*245,Y=y=>135-y/max*100;return '<svg class="v2-rrg" viewBox="0 0 600 270" role="img" aria-label="'+esc(xLabel+" versus "+yLabel+" daily returns")+'"><line class="v2-gridline" x1="55" y1="135" x2="545" y2="135"/><line class="v2-gridline" x1="300" y1="35" x2="300" y2="235"/>'+p.a.map((x,i)=>'<circle cx="'+X(x)+'" cy="'+Y(p.b[i])+'" r="3" fill="var(--v2-muted)" opacity=".7"><title>'+esc(p.days[i]+": "+pct(x)+", "+pct(p.b[i]))+'</title></circle>').join("")+'<text x="300" y="260" text-anchor="middle">'+esc(xLabel)+" return %"+'</text><text x="15" y="135" transform="rotate(-90 15 135)" text-anchor="middle">'+esc(yLabel)+" return %"+'</text></svg>';}
    root.querySelectorAll("[data-pair]").forEach(b=>b.onclick=()=>{let [i,j]=b.dataset.pair.split(",").map(Number);pair(i,j);});
    if(state.corrPair&&labels[state.corrPair[0]]&&labels[state.corrPair[1]])pair(...state.corrPair);
    root.querySelector("#v2-corr-tf").onchange=e=>{state.corrWindow=e.target.value;renderCorrelation(root);};
    root.querySelector('[data-act="corr-csv"]').onclick=()=>csv("markets-correlation-"+snapshot.date+".csv",[["Asset",...labels],...labels.map((l,i)=>[l,...arr(cells[i])])]);
  }

  function portfolioStats(){
    let valid=[],missing=[],cost=0;
    state.holdingRows.forEach((h,i)=>{const q=stockQuotes[h.symbol];const row={...h,i,q,value:q&&num(q.price)&&q.price>0?q.price*h.qty:null,basis:h.qty*h.cost};cost+=row.basis;(num(row.value)?valid:missing).push(row);});
    let value=valid.reduce((s,h)=>s+h.value,0),knownCost=valid.reduce((s,h)=>s+h.basis,0),pnl=value-knownCost,allValued=missing.length===0&&valid.length>0;
    let betaRows=valid.filter(h=>num(h.q.beta)),betaValue=betaRows.reduce((s,h)=>s+h.value,0),beta=betaValue?betaRows.reduce((s,h)=>s+h.value*h.q.beta,0)/betaValue:null;
    const bySector=Object.create(null);valid.forEach(h=>{const sector=h.q.sector||"Unclassified";bySector[sector]=(bySector[sector]||0)+h.value;});
    let series=[];if(allValued&&valid.every(h=>fullSeries(h.q).length>=11)){
      // Current weights, rebalanced daily for a hypothetical historical risk estimate.
      const maps=valid.map(h=>new Map(fullSeries(h.q).map(x=>[x.date,x.v]))),dates=[...maps[0].keys()].filter(d=>maps.every(m=>m.has(d))).sort().slice(-66);
      for(let i=1;i<dates.length;i++)series.push(valid.reduce((sum,h,j)=>sum+h.value/value*(maps[j].get(dates[i])/maps[j].get(dates[i-1])-1),0)*100);
    }
    let vol=null;if(series.length>=10){const s=series.slice(-30),m=s.reduce((a,b)=>a+b,0)/s.length;vol=Math.sqrt(s.reduce((a,b)=>a+(b-m)**2,0)/(s.length-1)*252);}
    return {valid,missing,value,cost,knownCost,pnl,allValued,beta,betaValue,bySector,vol,returnPct:knownCost?100*pnl/knownCost:null};
  }
  function renderPortfolio(root){
    const st=portfolioStats(),holdings=state.holdingRows,opts=assetOptions(true);
    root.innerHTML=storageNote()+'<p class="v2-note">Holdings are stored only in this browser. Values use the selected snapshot; this is an analytical mark-to-market tool, not order execution.</p><div class="v2-grid">'+metric("Priced market value",st.valid.length?"₹"+fix(st.value):"—")+metric("Recorded investment",holdings.length?"₹"+fix(st.cost):"—")+metric("Priced unrealized P/L",st.valid.length?"₹"+fix(st.pnl):"—",tone(st.pnl))+metric("Priced return",pct(st.returnPct),tone(st.returnPct))+metric("Top position weight",st.value?fix(Math.max(...st.valid.map(h=>h.value))/st.value*100,1)+"%":"—")+metric("Beta (covered)",fix(st.beta))+metric("Est. annualized vol.",num(st.vol)?fix(st.vol,1)+"%":"—")+'</div><form id="v2-holding-form" class="v2-toolbar">'+select("v2-holding-symbol","Security",opts,opts[0]?.[0]||"")+'<label>Quantity<input class="v2-field" name="qty" type="number" min="0.000001" step="any" required placeholder="Shares"></label><label>Avg. cost ₹<input class="v2-field" name="cost" type="number" min="0" step="any" required placeholder="Per share"></label><button class="v2-button primary" type="submit">Add / update holding</button></form><div id="v2-holding-error" class="v2-formerror" role="status"></div><div class="v2-scroll"><table class="v2-table"><thead><tr><th>Security</th><th>Qty</th><th>Avg cost ₹</th><th>Value ₹</th><th>P/L ₹</th><th>Weight</th><th></th></tr></thead><tbody>'+holdings.map((h,i)=>{let q=stockQuotes[h.symbol],val=q&&num(q.price)&&q.price>0?q.price*h.qty:null,pl=num(val)?val-h.qty*h.cost:null;return '<tr><td>'+link(h.symbol,q?.label||h.symbol)+'</td><td>'+fix(h.qty,2)+'</td><td>'+fix(h.cost)+'</td><td>'+fix(val)+'</td><td class="'+tone(pl)+'">'+fix(pl)+'</td><td>'+((num(val)&&st.value)?fix(val/st.value*100,1)+"%":"—")+'</td><td><button class="v2-button" data-edit-holding="'+i+'">Edit</button> <button class="v2-button" data-remove-holding="'+i+'">Remove</button></td></tr>';}).join("")+(holdings.length?"":'<tr><td colspan="7">'+empty("Add a holding to analyze exposure and risk.")+'</td></tr>')+'</tbody></table></div><div class="v2-split"><div>'+title("Sector exposure")+Object.entries(st.bySector).sort((a,b)=>b[1]-a[1]).map(([k,v])=>'<div class="v2-row"><span>'+esc(k)+'</span><strong>'+fix(100*v/st.value,1)+'%</strong></div><div class="v2-progress"><i style="width:'+100*v/st.value+'%"></i></div>').join("")+(!st.valid.length?empty("No priced exposure."):"")+'</div><div>'+title("Benchmark shock scenario")+'<label class="v2-label">Nifty 50 shock <strong id="v2-shock-value">'+pct(state.shock)+'</strong><input type="range" id="v2-shock" class="v2-field" min="-20" max="20" step=".5" value="'+state.shock+'"></label><div id="v2-scenario" class="v2-grid"></div><p class="v2-note">Linear beta sensitivity on covered positions only; not a forecast or full stress test.</p></div></div><p class="v2-note">'+st.missing.length+' holdings unpriced; '+(st.value?fix(st.betaValue/st.value*100,1):"0")+'% of priced value has beta coverage. Cost return excludes dividends, fees and taxes. Historical volatility uses current weights and aligned dated returns; missing coverage is not filled.</p>'+button("Export holdings CSV","portfolio-csv");
    const form=root.querySelector("form"),err=root.querySelector("#v2-holding-error"),symbol=form.querySelector("select");
    form.onsubmit=e=>{e.preventDefault();const q=form.elements.qty.valueAsNumber,c=form.elements.cost.valueAsNumber,s=symbol.value;if(!stockQuotes[s]||!num(q)||q<=0||!num(c)||c<0||!num(q*c)||!num(q*stockQuotes[s].price)){err.textContent="Enter a tracked security, positive quantity and non-negative cost.";return;}
      state.holdingRows=[...holdings.filter(h=>h.symbol!==s),{symbol:s,qty:q,cost:c}];const saved=write("mp_v2_holdings",state.holdingRows);renderPortfolio(root);if(saved)notify("Holding saved.");};
    root.querySelectorAll("[data-remove-holding]").forEach(b=>b.onclick=()=>{state.holdingRows.splice(Number(b.dataset.removeHolding),1);write("mp_v2_holdings",state.holdingRows);renderPortfolio(root);});
    root.querySelectorAll("[data-edit-holding]").forEach(b=>b.onclick=()=>{const h=holdings[Number(b.dataset.editHolding)];if(!stockQuotes[h.symbol])return notify("Security is unavailable in this snapshot; edit when priced.");symbol.value=h.symbol;form.elements.qty.value=h.qty;form.elements.cost.value=h.cost;form.elements.qty.focus();});
    function scenario(){root.querySelector("#v2-shock-value").textContent=pct(state.shock);const est=num(st.beta)?st.beta*state.shock/100*st.betaValue:null;root.querySelector("#v2-scenario").innerHTML=metric("Estimated P/L",num(est)?"₹"+fix(est):"—",tone(est))+metric("Covered value","₹"+fix(st.betaValue));}
    root.querySelector("#v2-shock").oninput=e=>{state.shock=Number(e.target.value);scenario();};scenario();
    if(st.valid.length>=2){
      const risk=document.createElement("div"),pairs=[];
      for(let i=0;i<st.valid.length;i++)for(let j=i+1;j<st.valid.length;j++){
        const x=st.valid[i].q,y=st.valid[j].q,r=pairReturns(x,y,"spark_3m"),v=corr(r.a,r.b);
        if(num(v))pairs.push({x,y,v,n:r.a.length});
      }
      pairs.sort((a,b)=>Math.abs(b.v)-Math.abs(a.v));risk.innerHTML=title("Position correlation risk")+(pairs.length?'<div class="v2-scroll"><table class="v2-table"><thead><tr><th>Pair</th><th>Correlation</th><th>Matched observations</th></tr></thead><tbody>'+pairs.slice(0,10).map(p=>'<tr><td>'+esc(p.x.label+" × "+p.y.label)+'</td><td>'+fix(p.v)+'</td><td>'+p.n+'</td></tr>').join("")+'</tbody></table></div>':'<p class="v2-note">Available after dated, overlapping price histories are generated.</p>');root.append(risk);
    }
    root.querySelector('[data-act="portfolio-csv"]').onclick=()=>csv("markets-holdings-"+snapshot.date+".csv",[["Symbol","Quantity","Average cost","Snapshot price"],...holdings.map(h=>[h.symbol,h.qty,h.cost,stockQuotes[h.symbol]?.price])]);
  }
  function renderAlerts(root){
    const opts=assetOptions(),a=state.alerts;
    root.innerHTML=storageNote()+'<p class="v2-note">Alerts evaluate new latest snapshots while this page is open. They do not run in the background or use push notifications. Historical replay never triggers alerts.</p><form class="v2-toolbar" id="v2-alert-form">'+select("v2-alert-symbol","Instrument",opts,opts[0]?.[0]||"")+select("v2-alert-rule","Condition",[["above","Price ≥"],["below","Price ≤"],["move","Absolute 1D move ≥ %"],["score","Conviction ≥"]],"above")+'<label>Threshold<input class="v2-field" type="number" name="threshold" min="0" step="any" required></label><button class="v2-button primary">Create alert</button></form><div class="v2-formerror" id="v2-alert-error" role="status"></div><div class="v2-scroll"><table class="v2-table"><thead><tr><th>Instrument</th><th>Condition</th><th>State</th><th>Last triggered</th><th></th></tr></thead><tbody>'+a.map((x,i)=>'<tr><td>'+link(x.symbol,asset(x.symbol)?.label||x.symbol)+'</td><td>'+esc({above:"Price ≥",below:"Price ≤",move:"|1D| ≥",score:"Score ≥"}[x.rule])+' '+fix(x.threshold)+(x.rule==="move"?"%":"")+'</td><td>'+esc(x.active===false?"Paused":x.met?"Met":"Armed")+'</td><td>'+esc(x.last?new Date(x.last).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}):"—")+'</td><td><button class="v2-button" data-toggle-alert="'+i+'">'+(x.active===false?"Resume":"Pause")+'</button> <button class="v2-button" data-remove-alert="'+i+'">Remove</button></td></tr>').join("")+(a.length?"":'<tr><td colspan="5">'+empty("No price or signal alerts configured.")+'</td></tr>')+'</tbody></table></div>';
    const form=root.querySelector("form");form.onsubmit=e=>{e.preventDefault();const symbol=root.querySelector("#v2-alert-symbol").value,rule=root.querySelector("#v2-alert-rule").value,t=form.elements.threshold.valueAsNumber;if(!asset(symbol)||!num(t)||t<0||(rule==="score"&&(!stockQuotes[symbol]||t>100))){root.querySelector("#v2-alert-error").textContent="Enter a valid threshold; score alerts require an equity and a score up to 100.";return;} state.alerts.push({symbol,rule,threshold:t,active:true,met:false});write("mp_v2_alerts",state.alerts);renderAlerts(root);};
    root.querySelectorAll("[data-toggle-alert]").forEach(b=>b.onclick=()=>{const v=a[Number(b.dataset.toggleAlert)];v.active=v.active===false;v.met=false;write("mp_v2_alerts",a);renderAlerts(root);});
    root.querySelectorAll("[data-remove-alert]").forEach(b=>b.onclick=()=>{a.splice(Number(b.dataset.removeAlert),1);write("mp_v2_alerts",a);renderAlerts(root);});
  }
  function evaluateAlerts(data){
    let triggered=[],changed=false;
    state.alerts.forEach(a=>{if(a.active===false)return;const q=asset(a.symbol,data);if(!q)return;const value=a.rule==="move"?(num(q.change_pct)?Math.abs(q.change_pct):null):a.rule==="score"?q.conviction:q.price;if(!num(value))return;const met=a.rule==="below"?value<=a.threshold:value>=a.threshold;if(met&&!a.met){a.last=data.updated_at;triggered.push(q.label+" "+a.rule+" "+a.threshold);}if(met!==a.met){a.met=met;changed=true;}});
    if(changed)write("mp_v2_alerts",state.alerts);
    if(triggered.length)notify("Market alerts: "+triggered.join(" · "));
  }

  // Historical state: asynchronous fetch, latest-only polling, deterministic replay controls.
  const historyCache=new Map();
  async function fetchJSON(url){const r=await fetch(url+(url.includes("?")?"&":"?")+"v="+Date.now(),{cache:"no-store"});if(!r.ok)throw Error("HTTP "+r.status);return r.json();}
  function validDate(v){return /^\d{4}-\d{2}-\d{2}$/.test(v);}
  function validSnapshot(s){return s&&validDate(s.date)&&typeof s.updated_at==="string"&&Array.isArray(s.indices)&&s.stock_quotes&&typeof s.stock_quotes==="object";}
  async function getArchive(date){
    if(!validDate(date))throw Error("Invalid archive date");
    if(historyCache.has(date))return historyCache.get(date);
    const d=await fetchJSON("data/archive/"+date+".json");if(!validSnapshot(d)||d.date!==date)throw Error("Invalid archive");historyCache.set(date,d);return d;
  }
  async function loadIndex(){
    try{const idx=await fetchJSON("data/index.json");archiveDates=[...new Set(arr(idx.dates).filter(validDate))].sort().reverse().slice(0,30);const p=$("archive-picker");p.replaceChildren(new Option("Latest","latest"),...archiveDates.map(d=>new Option(d,d)));p.value=state.selected==="latest"?"latest":state.selected;document.dispatchEvent(new CustomEvent("markets:archives"));}catch{ /* latest can still load independently */ }
  }
  let historyTask=null;
  function loadHistory(){
    if(historyTask)return historyTask;
    historyTask=(async()=>{
    state.historyLoading=true;state.historyFailed=0;
    if(state.view==="history")renderHistory(panel);
    if(!archiveDates.length)await loadIndex();
    for(let i=0;i<archiveDates.length;i+=4){const results=await Promise.allSettled(archiveDates.slice(i,i+4).map(getArchive));state.historyFailed+=results.filter(r=>r.status==="rejected").length;}
    const merged=new Map(historyCache);if(state.liveSnapshot)merged.set(state.liveSnapshot.date,state.liveSnapshot);
    state.history=[...merged.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-30);state.historyLoading=false;
    })().finally(()=>{state.historyLoading=false;historyTask=null;if(state.view==="history")renderHistory(panel);});
    return historyTask;
  }
  function historyData(){const m=new Map(state.history.map(x=>[x.date,x]));if(state.liveSnapshot)m.set(state.liveSnapshot.date,state.liveSnapshot);return [...m.values()].sort((a,b)=>a.date.localeCompare(b.date));}
  function renderHistory(root){
    const hist=historyData(),dates=hist.map(x=>x.date),options=dates.map(x=>[x,x]),from=dates.includes(state.archiveFrom)?state.archiveFrom:dates[0],to=dates.includes(state.archiveTo)?state.archiveTo:dates.at(-1);
    state.archiveFrom=from||"";state.archiveTo=to||"";
    root.innerHTML='<div class="v2-toolbar">'+button(state.historyLoading?"Loading archives…":"Load archives","history-load")+button(state.replay?"Stop replay":"Replay recent 7","history-replay")+select("v2-replay-speed","Playback speed",[["1800","0.7×"],["1200","1×"],["600","2×"]],String(state.speed))+button("Return to latest","history-latest")+'</div><p class="v2-note">'+dates.length+' loaded session snapshot(s). '+(state.historyFailed?state.historyFailed+' archive(s) failed to load. ':'')+'Daily snapshots may include weekends, holidays and incomplete trading sessions.</p><div class="v2-toolbar">'+select("v2-history-from","Compare from",options,from)+select("v2-history-to","Compare to",options,to)+'</div><div id="v2-archive-comparison"></div>'+title("Macro regime history")+'<div id="v2-regime-chart"></div>'+title("Archived event outcomes")+'<div id="v2-event-performance"></div>';
    const loadBtn=root.querySelector('[data-act="history-load"]');loadBtn.disabled=state.historyLoading;loadBtn.onclick=async()=>{await loadHistory();if(state.view==="history")renderHistory(root);};
    root.querySelector('[data-act="history-replay"]').onclick=()=>replayArchives();
    root.querySelector("#v2-replay-speed").onchange=e=>state.speed=Number(e.target.value);
    root.querySelector('[data-act="history-latest"]').onclick=()=>loadSnapshot("latest");
    root.querySelector("#v2-history-from").onchange=e=>{state.archiveFrom=e.target.value;compare();};root.querySelector("#v2-history-to").onchange=e=>{state.archiveTo=e.target.value;compare();};
    function compare(){
      const a=hist.find(x=>x.date===state.archiveFrom),b=hist.find(x=>x.date===state.archiveTo),node=root.querySelector("#v2-archive-comparison");
      if(!a||!b||a.date>=b.date){node.innerHTML=empty("Select two different dates in chronological order.");return;}
      const quotes=assets(b).map(q=>{const prev=asset(q.symbol,a);return prev&&num(prev.price)&&prev.price>0&&num(q.price)?{q,prev,move:100*(q.price/prev.price-1)}:null;}).filter(Boolean).sort((x,y)=>y.move-x.move);
      node.innerHTML='<div class="v2-grid">'+metric(a.date+" regime",a.macro_regime?.label||"—")+metric(b.date+" regime",b.macro_regime?.label||"—")+metric("Matched instruments",quotes.length)+metric("Regime score delta",num(a.macro_regime?.score)&&num(b.macro_regime?.score)?fix(b.macro_regime.score-a.macro_regime.score,0):"—")+'</div><div class="v2-scroll"><table class="v2-table"><thead><tr><th>Asset</th><th>From</th><th>To</th><th>Return</th><th>Score delta</th></tr></thead><tbody>'+quotes.map(({q,prev,move})=>'<tr><td>'+esc(q.label)+'</td><td>'+fix(prev.price)+'</td><td>'+fix(q.price)+'</td><td class="'+tone(move)+'">'+pct(move)+'</td><td>'+fix(num(q.conviction)&&num(prev.conviction)?q.conviction-prev.conviction:null,0)+'</td></tr>').join("")+'</tbody></table></div>'+button("Export comparison","history-csv");
      node.querySelector('[data-act="history-csv"]').onclick=()=>csv("markets-"+a.date+"-"+b.date+".csv",[["Asset","Before","After","Return %"],...quotes.map(x=>[x.q.label,x.prev.price,x.q.price,x.move])]);
    }
    compare();const regime=hist.filter(s=>num(s.macro_regime?.score)),node=root.querySelector("#v2-regime-chart");
    if(regime.length){const w=760,h=160,l=40,r=20,iw=w-l-r,Y=x=>12+(100-x)/100*112,X=i=>regime.length===1?w/2:l+iw*i/(regime.length-1);
      node.innerHTML='<svg class="v2-rrg" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Historical macro regime score"><rect x="'+l+'" y="'+Y(100)+'" width="'+iw+'" height="'+(Y(60)-Y(100))+'" fill="rgba(16,185,129,.08)"/><rect x="'+l+'" y="'+Y(40)+'" width="'+iw+'" height="'+(Y(0)-Y(40))+'" fill="rgba(244,63,94,.08)"/>'+[0,40,60,100].map(v=>'<line class="v2-gridline" x1="'+l+'" x2="'+(w-r)+'" y1="'+Y(v)+'" y2="'+Y(v)+'"/><text x="'+(l-5)+'" y="'+(Y(v)+4)+'" text-anchor="end">'+v+'</text>').join("")+'<polyline fill="none" stroke="var(--v2-text)" stroke-width="2" points="'+regime.map((s,i)=>X(i)+","+Y(s.macro_regime.score)).join(" ")+'"/>'+regime.map((s,i)=>'<circle cx="'+X(i)+'" cy="'+Y(s.macro_regime.score)+'" r="4" fill="var(--v2-text)"><title>'+esc(s.date+": "+s.macro_regime.score+" "+s.macro_regime.label)+'</title></circle>').join("")+'<text x="'+l+'" y="149">'+esc(regime[0].date)+'</text><text x="'+(w-r)+'" y="149" text-anchor="end">'+esc(regime.at(-1).date)+'</text></svg>';
    }else node.innerHTML=empty("No archived regime scores.");
    // Deduplicated article observations, next distinct market quote dates; no pretend trade/backtest.
    const events=[],seen=new Set();for(let i=0;i<hist.length-1;i++){const h=hist[i];for(const a of arr(h.articles)){if(a.impact_score<4||!num(a.impact_score))continue;const sym=securityFor(a)[0],q=h.stock_quotes?.[sym],key=(a.link||a.title)+"|"+sym;if(!q||!num(q.price)||q.price<=0||seen.has(key))continue;seen.add(key);const later=hist.slice(i+1).filter(d=>!d.is_weekend&&!d.holiday&&num(d.stock_quotes?.[sym]?.price)&&(!q.quote_date||!d.stock_quotes[sym].quote_date||d.stock_quotes[sym].quote_date>q.quote_date));if(later.length===0)continue;const outcome=later[Math.min(4,later.length-1)],p=outcome.stock_quotes[sym].price;events.push({a,h,sym,n:Math.min(5,later.length),outcome,move:100*(p/q.price-1)});}}
    const ev=root.querySelector("#v2-event-performance");
    ev.innerHTML=events.length?'<p class="v2-note">'+events.length+' distinct news observations with later available snapshots. Descriptive moves; not a backtest, no attribution or transaction assumptions.</p><div class="v2-scroll"><table class="v2-table"><thead><tr><th>Security / Article</th><th>Base date</th><th>Outcome date</th><th>Snapshots</th><th>Move</th></tr></thead><tbody>'+events.slice(-40).reverse().map(e=>'<tr><td style="white-space:normal;min-width:160px">'+esc(e.h.stock_quotes[e.sym].label)+'<div class="v2-note">'+esc(e.a.title)+'</div></td><td>'+e.h.date+'</td><td>'+e.outcome.date+'</td><td>'+e.n+'</td><td class="'+tone(e.move)+'">'+pct(e.move)+'</td></tr>').join("")+'</tbody></table></div>':empty("More archived snapshots are required for event follow-through.");
  }

  // Restore richer original news functionality (save, sentiment, policy, clusters, ticker drilldowns).
  let savedStories=arr(read("mp_v2_saved_stories",[])).filter(a=>a&&typeof a.link==="string"&&typeof a.title==="string");
  function toggleSave(story){const exists=savedLinks.includes(story.link);savedLinks=exists?savedLinks.filter(l=>l!==story.link):[...savedLinks,story.link];savedStories=exists?savedStories.filter(a=>a.link!==story.link):[...savedStories.filter(a=>a.link!==story.link),story].slice(-200);write("mp_saved_links",savedLinks);write("mp_v2_saved_stories",savedStories);$("saved-count").textContent=savedLinks.length;renderView();}
  function renderNews(){
    const n=state.news,news=activeCategory==="Saved"?[...new Map([...savedStories,...allArticles].map(a=>[a.link,a])).values()].filter(a=>savedLinks.includes(a.link)):allArticles;
    let compatible=news.filter(a=>activeCategory==="All"||activeCategory==="Saved"||activeCategory==="Policy"&&a.policy_flag||activeCategory==="Results"&&(a.category==="Results"||a.earnings));
    if(n.source!=="all"&&!compatible.some(a=>a.source===n.source))n.source="all";const controls=$("v2-news-controls");controls.hidden=false;
    controls.innerHTML='<div class="v2-toolbar"><label>Search stories<input id="v2-news-search" type="search" class="v2-field" value="'+esc(n.q)+'" placeholder="Headline, ticker, topic"></label>'+select("v2-news-sentiment","Sentiment",[["all","All"],["Bullish","Bullish"],["Bearish","Bearish"],["Neutral","Neutral"]],n.sentiment)+select("v2-news-impact","Impact",[["all","All"],["4","4–5"],["3","3–5"]],n.impact)+select("v2-news-source","Source",[["all","All"],...[...new Set(compatible.map(a=>a.source))].map(s=>[s,s])],n.source)+select("v2-news-sort","Sort",[["impact","Impact"],["recent","Recent"]],n.sort)+'</div>';
    function update(){
      const q=n.q.trim().toLowerCase(),list=compatible.filter(a=>(!q||[a.title,a.summary,...arr(a.tickers).map(t=>t.label)].join(" ").toLowerCase().includes(q))&&(n.sentiment==="all"||a.sentiment===n.sentiment)&&(n.impact==="all"||a.impact_score>=Number(n.impact))&&(n.source==="all"||a.source===n.source)).sort((a,b)=>n.sort==="impact"?(Number(b.impact_score||0)-Number(a.impact_score||0)||String(b.published_iso).localeCompare(String(a.published_iso))):String(b.published_iso).localeCompare(String(a.published_iso)));
      const newsList=$("news-list");newsList.innerHTML=list.map((a,i)=>{const saved=savedLinks.includes(a.link),url=safeUrl(a.link),storyTitle=url?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(a.title)+'</a>':esc(a.title);return '<article class="rounded-3xl bg-white dark:bg-[#111113] border border-black/[0.06] dark:border-white/[0.08] p-5"><div class="v2-news-meta"><span>'+esc(a.source)+'</span><span>'+esc(a.event_type||a.category)+'</span><span class="'+(a.sentiment==="Bullish"?"v2-up":a.sentiment==="Bearish"?"v2-down":"")+'">'+esc(a.sentiment||"Unknown")+'</span><span>Impact '+esc(a.impact_score??"—")+'/5</span>'+(a.policy_flag?'<span>Policy</span>':"")+'<button class="v2-button" data-save-news="'+i+'" aria-pressed="'+saved+'">'+(saved?"Saved":"Save")+'</button></div><h2 class="font-display text-[19px] font-semibold leading-snug mt-2">'+storyTitle+'</h2><div class="v3-story-explanation">'+(a.editorial?.what_happened||a.summary?'<p><strong>What happened</strong><br>'+esc(a.editorial?.what_happened||a.summary)+'</p>':"")+(a.editorial?.why_it_matters||a.why_it_matters?'<p><strong>Why it matters</strong><br>'+esc(a.editorial?.why_it_matters||a.why_it_matters)+'</p>':"")+(a.editorial?.what_to_watch?'<p><strong>What to watch</strong><br>'+esc(a.editorial.what_to_watch)+'</p>':"")+(a.editorial?.who_is_affected?'<p><strong>Who could be affected</strong><br>'+esc(a.editorial.who_is_affected)+'</p>':"")+'<p class="v2-note">'+(a.editorial?"AI-assisted explanation · verify against source":a.why_it_matters?"Publisher excerpt and existing interpretation":"Publisher excerpt")+'</p></div>'+v7Story(a)+(a.earnings?'<div class="v2-news-meta" style="margin-top:8px"><span>Rev '+esc(a.earnings.rev)+'</span><span>PAT '+esc(a.earnings.pat)+'</span><span>'+esc(a.earnings.verdict)+'</span></div>':"")+(a.policy_note?'<p class="v2-note">'+esc(a.policy_note)+'</p>':"")+'<div class="v2-news-tags">'+arr(a.tickers).filter(t=>asset(t.symbol)).map(t=>'<button data-entity="'+esc(t.symbol)+'">'+esc(t.label)+' <span class="'+tone(t.change_pct)+'">'+pct(t.change_pct)+'</span></button>').join("")+'</div>'+(arr(a.related_sources).length?'<details class="v2-disclosure"><summary>'+a.related_sources.length+' related source(s)</summary>'+a.related_sources.map(r=>{let u=safeUrl(r.link);return '<p>'+esc(r.source)+': '+(u?'<a class="v2-link" href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(r.title)+'</a>':esc(r.title))+'</p>';}).join("")+'</details>':"")+'</article>';}).join("")||empty("No stories match the filters.");newsList.querySelectorAll("[data-save-news]").forEach(b=>b.onclick=()=>toggleSave(list[Number(b.dataset.saveNews)]));
    }
    const fields=[["v2-news-search","q"],["v2-news-sentiment","sentiment"],["v2-news-impact","impact"],["v2-news-source","source"],["v2-news-sort","sort"]];fields.forEach(([id,k])=>controls.querySelector("#"+id).addEventListener(k==="q"?"input":"change",e=>{n[k]=e.target.value;update();}));update();
  }
  const oldRender=renderView;
  renderView=function(){
    const alt=$("alt-view"),news=$("news-list"),controls=$("v2-news-controls");
    if(["Signals","Events","FollowThrough","IPO"].includes(activeCategory)){
      news.classList.add("hidden");controls.hidden=true;alt.classList.remove("hidden");
      if(activeCategory==="Signals"){
        alt.innerHTML='<div class="v2-toolbar">'+button("Open advanced screener","signals-screener")+'</div><div class="grid grid-cols-1 sm:grid-cols-2 gap-4">'+signalsData.map(s=>'<button data-entity="'+esc(s.symbol)+'" class="surface-card text-left rounded-3xl bg-white dark:bg-[#111113] border border-black/[0.06] dark:border-white/[0.08] p-5 space-y-2"><div class="flex justify-between"><span class="font-semibold">'+esc(s.label)+'</span><span class="text-[11px] font-semibold">Score '+fix(s.conviction,0)+'</span></div><div class="v2-row"><span>₹'+fix(s.price)+'</span><span class="'+tone(s.change_pct)+'">'+pct(s.change_pct)+'</span></div><div class="v2-row"><span>Beta '+fix(s.beta)+'</span><span>RSI '+fix(s.rsi_14,1)+'</span></div><div class="v2-note">'+esc(arr(s.tags).map(t=>t.name).join(" · "))+'</div></button>').join("")+'</div>';alt.querySelector('[data-act="signals-screener"]').onclick=()=>go("screener");
      }else if(activeCategory==="Events"){
        alt.innerHTML=arr(snapshot.events).map(e=>'<div class="rounded-2xl bg-white dark:bg-[#111113] border border-black/[0.06] dark:border-white/[0.08] p-5 flex justify-between items-center"><div><p class="font-medium text-[14px]">'+esc(e.title)+'</p><p class="v2-note">'+esc(e.type)+'</p></div><span class="v2-note">'+esc(e.date_hint)+'</span></div>').join("")||empty("No upcoming events extracted yet.");
      }else if(activeCategory==="FollowThrough"){
        alt.innerHTML='<div class="v2-toolbar">'+button("Explore archive outcomes","follow-history")+'</div>'+ (arr(snapshot.follow_through).map(f=>'<button data-entity="'+esc(f.symbol)+'" class="w-full text-left rounded-2xl bg-white dark:bg-[#111113] border border-black/[0.06] dark:border-white/[0.08] p-5"><div class="v2-row"><strong>'+esc(f.label+" · "+f.date)+'</strong><strong class="'+tone(f.move_pct)+'">'+pct(f.move_pct)+'</strong></div><p class="v2-note">'+esc(f.title)+'</p></button>').join("")||empty("Follow-through builds as archived snapshots accumulate."));alt.querySelector('[data-act="follow-history"]').onclick=()=>go("history");
      }else{
        oldRender();const note=document.createElement("p");note.className="v2-note";const t=snapshot.ipo_tracker||{};note.textContent=t.source_type==="calendar"?((t.stale?"Refresh failed. ":"")+(t.as_of?"Zerodha calendar last collected "+t.as_of+".":"No calendar available.")+" Verify bidding terms with the issuer."):"Archived reference as of "+(t.as_of||snapshot.date)+".";alt.prepend(note);
      }
      return;
    }
    alt.classList.add("hidden");news.classList.remove("hidden");renderNews();
  };
  function v7Movement(q){
    const m=q.movement_analysis;if(!m)return title("Why did it move?")+'<p class="v2-note">Causal analysis is not available for this archived snapshot.</p>';
    return title("Why did it move?")+'<div class="v3-story-explanation"><p><strong>'+esc([m.display_status||m.status,m.method].filter(Boolean).join(' · '))+'</strong></p>'+'<p><strong>'+esc(m.summary||m.interpretation||"") + '</strong></p>'+arr(m.observations).map(t=>'<p>'+esc(t)+'</p>').join("")+arr(m.evidence).map(a=>'<p>'+esc(a.source)+' · '+esc(a.context||"Session report")+' · '+esc(a.published_iso?.slice(0,10)||"Date unavailable")+' · '+(safeUrl(a.link)?'<a class="v2-link" href="'+esc(safeUrl(a.link))+'" target="_blank" rel="noopener noreferrer">'+esc(a.title)+'</a>':esc(a.title))+'<br>'+esc(a.reported_context||a.context||"Company mention; not verified as a cause.")+'</p>').join("")+'<p><strong>What to verify:</strong> '+esc(m.watch)+'</p></div>';
  }
  function v7Story(a){
    const x=a.analysis;if(!x)return "";
    return '<details class="v2-disclosure"><summary>Behind the headline &amp; why it matters</summary><p>'+esc(x.reader_summary||[x.reported,x.interpretation].filter(Boolean).join(" "))+'</p>'+(x.driver?'<p><strong>Reported catalyst:</strong> '+esc(x.driver)+'</p>':"")+'<p><strong>What to watch:</strong> '+esc(x.watch)+'</p></details>';
  }
  // Enrich all legacy drawers without removing existing actions.
  const oldEntity=openEntityDrawer;
  openEntityDrawer=function(type,symbol){
    const q=asset(symbol);if(!q)return;oldEntity(type,symbol);
    const body=$("drawer-body"),drawSeries=series(q,"spark_3m"),news=matchingNews(symbol),factors=q.conviction_factors;
    const section=document.createElement("div");
    section.innerHTML=v7Movement(q)+'<div class="v2-toolbar">'+button("Explore chart","drawer-chart")+(type==="stock"?button("Portfolio","drawer-portfolio")+button("Set alert","drawer-alert"):"")+'</div><div class="v2-grid">'+metric("1W",pct(q.week_pct),tone(q.week_pct))+metric("1M",pct(q.month_pct),tone(q.month_pct))+metric("RSI (14)",fix(q.rsi_14,1))+metric("50-DMA",fix(q.dma_50))+metric("Volume ratio",num(q.vol_ratio)?fix(q.vol_ratio)+"×":"—")+metric("Max drawdown",drawSeries.length>1?pct(Math.min(...drawdown(drawSeries))):"—")+'</div>'+
      (type==="stock"?title("Fundamentals & risk")+'<div class="v2-grid">'+metric("Trailing P/E",fix(q.pe))+metric("Forward P/E",fix(q.fwd_pe))+metric("P/B",fix(q.pb))+metric("ROE",num(q.roe)?fix(q.roe)+"%":"—")+metric("Beta",fix(q.beta))+metric("30-day vol.",num(q.vol_30d)?fix(q.vol_30d,1)+"%":"—")+metric("Dividend yield",num(q.div_yield)&&snapshot.schema_version>=2?fix(q.div_yield)+"%":"—")+metric("52W low / high",fix(q.low_52w,0)+" / "+fix(q.high_52w,0))+'</div><p class="v2-note">'+esc(q.fundamentals_as_of?"Fundamentals as of "+new Date(q.fundamentals_as_of).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"}):"Fundamental refresh date not available.")+'</p>':"")+
      (num(q.conviction)?title("Conviction score")+'<div class="v2-row"><strong>'+fix(q.conviction,0)+' / 100</strong><span class="v2-muted">Rule-based composite</span></div><div class="v2-progress"><i style="width:'+Math.max(0,Math.min(100,q.conviction))+'%"></i></div>'+(factors?Object.entries(factors).map(([k,v])=>'<div class="v2-row"><span>'+esc(k[0].toUpperCase()+k.slice(1))+'</span><strong class="'+(k==="base"?"":tone(v))+'">'+(v>0&&k!=="base"?"+":"")+fix(v,0)+'</strong></div>').join(""):'<p class="v2-note">Factor contributions appear in newly generated v2 snapshots. Existing score is preserved.</p>'):'')+
      (type==="stock"?title("Linked news")+'<p class="v2-note">'+news.length+' related stories · '+esc(sentiment(symbol))+'</p>'+news.slice(0,8).map(a=>'<div class="v2-row"><div><strong>'+esc(a.title)+'</strong><div class="v2-note">'+esc(a.source+" · "+a.sentiment)+'</div></div>'+(safeUrl(a.link)?'<a class="v2-link" target="_blank" rel="noopener noreferrer" href="'+esc(safeUrl(a.link))+'">Read</a>':"")+'</div>').join(""):'');
    body.append(section);
    section.querySelector('[data-act="drawer-chart"]').onclick=()=>{closeDrawer();state.symbol=symbol;state.overlay="";go("chart");};
    const portfolio=section.querySelector('[data-act="drawer-portfolio"]');if(portfolio)portfolio.onclick=()=>{closeDrawer();go("portfolio");if($("v2-holding-symbol"))$("v2-holding-symbol").value=symbol;};
    const alert=section.querySelector('[data-act="drawer-alert"]');if(alert)alert.onclick=()=>{closeDrawer();go("alerts");if($("v2-alert-symbol"))$("v2-alert-symbol").value=symbol;};
  };
  openFullReport=function(){
    const report='<h1 style="font-size:22px;font-weight:700">Markets — AA Advisory · '+esc(snapshot.date)+'</h1><p>Snapshot, not live exchange data</p><h2 class="v2-section-title">Executive brief</h2>'+arr(snapshot.daily_brief).map(b=>'<p>• '+esc(b)+'</p>').join("")+'<h2 class="v2-section-title">Market overview</h2><table style="width:100%;border-collapse:collapse;text-align:left"><thead><tr><th>Instrument</th><th>Last</th><th>1D</th><th>1W</th><th>1M</th></tr></thead><tbody>'+[...indiaIndices,...globalIndices].map(x=>'<tr><td>'+esc(x.label)+'</td><td>'+fix(x.price)+'</td><td>'+pct(x.change_pct)+'</td><td>'+pct(x.week_pct)+'</td><td>'+pct(x.month_pct)+'</td></tr>').join("")+'</tbody></table><h2 class="v2-section-title">Regime</h2><p>'+esc(snapshot.macro_regime?.label||"Unknown")+' · '+fix(snapshot.macro_regime?.score,0)+'/100</p><h2 class="v2-section-title">What to watch</h2>'+Object.entries(snapshot.what_to_watch||{}).map(([k,v])=>'<p><strong>'+esc(k.replaceAll("_"," "))+':</strong> '+esc(v)+'</p>').join("");
    openDrawer({eyebrow:snapshot.brief_source||"Snapshot",title:"Full Market Report",bodyHTML:report,actionLabel:"Print / PDF",onAction:()=>{$("print-sheet").innerHTML=report;window.print();}});
  };
  const oldCompare=openCompareDrawer;
  openCompareDrawer=function(){oldCompare();const host=document.createElement("div");host.innerHTML=title("Manage comparison")+compareList.map(s=>'<div class="v2-row">'+link(s,asset(s)?.label||s)+'<button class="v2-button" data-remove-compare="'+esc(s)+'">Remove</button></div>').join("")+(compareList.length>1?button("Overlay first two","compare-overlay"):"")+'<p class="v2-note">Add up to four equities from their research drawers.</p>';$("drawer-body").append(host);host.querySelectorAll("[data-remove-compare]").forEach(b=>b.onclick=()=>{compareList=compareList.filter(s=>s!==b.dataset.removeCompare);write("mp_compare",compareList);$("compare-count").textContent=compareList.length;openCompareDrawer();});let b=host.querySelector('[data-act="compare-overlay"]');if(b)b.onclick=()=>{state.symbol=compareList[0];state.overlay=compareList[1];state.chartMode="return";closeDrawer();go("chart");};};
  const oldCorr=openCorrelationDrawer;
  openCorrelationDrawer=function(){if(snapshot.correlation?.labels?.length){oldCorr();let b=document.createElement("button");b.type="button";b.className="v2-button";b.textContent="Explore interactive matrix";b.onclick=()=>{closeDrawer();go("correlation");};$("drawer-body").append(b);}else go("correlation");};
  const oldBreadth=openBreadthDrawer;
  openBreadthDrawer=function(){oldBreadth();const b=document.createElement("button");b.type="button";b.className="v2-button";b.textContent="Explore heatmap";b.onclick=()=>{closeDrawer();go("heatmap");};$("drawer-body").prepend(b);};
  renderWatchlist=function(){
    const host=$("watchlist-box");
    host.innerHTML=watchlist.length?watchlist.map(s=>{const q=stockQuotes[s];return '<div class="v2-row">'+(q?link(s,q.label):'<span class="v2-muted">'+esc(s)+' · unavailable</span>')+'<span class="'+tone(q?.change_pct)+'">'+pct(q?.change_pct)+'</span><button class="v2-link" aria-label="Remove '+esc(s)+' from watchlist" data-unwatch="'+esc(s)+'">×</button></div>';}).join(""):'<p class="v2-note">Pin any stock from its drawer.</p>';
    host.querySelectorAll("[data-unwatch]").forEach(b=>b.onclick=()=>{watchlist=watchlist.filter(s=>s!==b.dataset.unwatch);write("mp_watchlist",watchlist);renderWatchlist();});
  };
  // Command palette actually returns matches, with keyboard navigation.
  function commandResults(){
    const query=$("search").value.trim().toLowerCase(),host=$("v2-command-results");
    const commands=[["Charts","chart"],["Screener","screener"],["Heatmap","heatmap"],["Sector rotation","rotation"],["Correlation","correlation"],["Portfolio","portfolio"],["History / Replay","history"],["Alerts","alerts"]].filter(([n])=>!query||n.toLowerCase().includes(query)).map(([n,v])=>({label:n,kind:"Workspace",action:()=>go(v)}));
    const securities=query?assets().filter(a=>(a.label+" "+a.symbol+" "+(a.company_name||"")).toLowerCase().includes(query)).slice(0,10).map(a=>({label:a.company_name&&a.company_name!==a.label?a.label+" · "+a.company_name:a.label,kind:a.symbol,action:()=>openSecurity(a.symbol)})):[];
    const articles=query?allArticles.filter(a=>String(a.title).toLowerCase().includes(query)&&safeUrl(a.link)).slice(0,5).map(a=>({label:a.title,kind:a.source,action:()=>window.open(safeUrl(a.link),"_blank","noopener,noreferrer")})):[];
    const list=[...commands,...securities,...articles];host.innerHTML=list.map((c,i)=>'<button type="button" data-command="'+i+'"><span>'+esc(c.label)+'</span><small>'+esc(c.kind)+'</small></button>').join("")||empty("No matches.");
    host.querySelectorAll("button").forEach(b=>b.onclick=()=>{closeSpotlight();list[Number(b.dataset.command)].action();});
  }
  $("search").addEventListener("input",commandResults);
  $("spotlight-btn").addEventListener("click",()=>{$("search").value="";commandResults();$("search").focus();});
  $("spotlight-modal").addEventListener("keydown",e=>{const bs=[...$("v2-command-results").querySelectorAll("button")];if(!bs.length)return;const i=bs.indexOf(document.activeElement);if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();bs[(i+(e.key==="ArrowDown"?1:-1)+bs.length)%bs.length].focus();}if(e.key==="Enter"&&document.activeElement===$("search")){e.preventDefault();bs[0].click();}});
  $("spotlight-modal").addEventListener("click",e=>{if(e.target===$("spotlight-modal"))closeSpotlight();});

  // Rearrange the three primary dashboard blocks as groups; order survives reload.
  const layoutBlocks=[["market","Market overview",["index-cards","sector-section"]],["research","Research workspace",["research-workspace"]],["brief","Executive brief",["brief-card"]],["news","News and watchlists",["news-tabs","news-workspace"]]];
  function currentLayout(){const allowed=layoutBlocks.map(x=>x[0]),v=state.layout.filter((x,i,a)=>allowed.includes(x)&&a.indexOf(x)===i);return [...v,...allowed.filter(x=>!v.includes(x))];}
  function applyLayout(){const main=$("market-main");currentLayout().forEach(id=>layoutBlocks.find(b=>b[0]===id)[2].forEach(el=>main.append($(el))));}
  $("v2-layout-button").onclick=()=>showDialog("Dashboard layout",host=>{
    function draw(){let order=currentLayout();host.innerHTML=order.map((id,i)=>'<div class="v2-layout-row"><strong>'+esc(layoutBlocks.find(b=>b[0]===id)[1])+'</strong><div><button class="v2-button" data-layout="'+i+',-1" '+(i===0?"disabled":"")+' aria-label="Move up">↑</button> <button class="v2-button" data-layout="'+i+',1" '+(i===order.length-1?"disabled":"")+' aria-label="Move down">↓</button></div></div>').join("")+'<button type="button" class="v2-button" data-act="reset-layout" style="margin-top:12px">Reset layout</button>';host.querySelectorAll("[data-layout]").forEach(b=>b.onclick=()=>{let [i,d]=b.dataset.layout.split(",").map(Number);[order[i],order[i+d]]=[order[i+d],order[i]];state.layout=order;write("mp_v2_layout",order);applyLayout();draw();});host.querySelector('[data-act="reset-layout"]').onclick=()=>{state.layout=[];write("mp_v2_layout",[]);applyLayout();draw();};}draw();
  });

  // Augment existing setup backup with v2 local preferences; validate imported values.
  exportSettings=function(){download("aa-markets-setup.json",JSON.stringify({version:2,watchlist,savedLinks,compareList,holdings:state.holdingRows,alerts:state.alerts,presets:state.presets,layout:currentLayout(),savedStories},null,2));};
  importSettings=function(ev){const file=ev.target.files?.[0];if(!file)return;if(file.size>2e6)return notify("Settings file is too large.");const reader=new FileReader();reader.onload=()=>{try{const d=JSON.parse(reader.result);if(!d||typeof d!=="object"||Array.isArray(d))throw Error();const strings=v=>arr(v).filter(x=>typeof x==="string").slice(0,500);if(Array.isArray(d.watchlist))watchlist=strings(d.watchlist);if(Array.isArray(d.savedLinks))savedLinks=strings(d.savedLinks);if(Array.isArray(d.compareList))compareList=strings(d.compareList).slice(0,4);for(const [k,v] of [["mp_watchlist",watchlist],["mp_saved_links",savedLinks],["mp_compare",compareList]])write(k,v);if(Array.isArray(d.holdings))state.holdingRows=d.holdings.filter(h=>h&&typeof h.symbol==="string"&&num(h.qty)&&h.qty>0&&num(h.cost)&&h.cost>=0).slice(0,500);if(Array.isArray(d.alerts))state.alerts=d.alerts.filter(a=>a&&typeof a.symbol==="string"&&num(a.threshold)&&["above","below","move","score"].includes(a.rule)).slice(0,500);if(Array.isArray(d.presets))state.presets=d.presets.filter(p=>p&&typeof p.name==="string"&&p.filter&&typeof p.filter==="object").slice(0,20).map(p=>({name:p.name.slice(0,40),filter:cleanScreen(p.filter)}));if(Array.isArray(d.layout))state.layout=strings(d.layout);if(Array.isArray(d.savedStories))savedStories=d.savedStories.filter(a=>a&&typeof a.link==="string"&&typeof a.title==="string").slice(0,200);for(const [k,v] of [["mp_v2_holdings",state.holdingRows],["mp_v2_alerts",state.alerts],["mp_v2_presets",state.presets],["mp_v2_layout",state.layout],["mp_v2_saved_stories",savedStories]])write(k,v);$("saved-count").textContent=savedLinks.length;$("compare-count").textContent=compareList.length;renderWatchlist();renderView();applyLayout();renderPanel();closeSpotlight();notify(storageAvailable?"Settings imported.":"Settings imported for this session only; browser storage is unavailable.");}catch{notify("Invalid settings JSON.");}};reader.readAsText(file);ev.target.value="";};

  // IST is UTC+05:30 year round. Match the published workflow schedule.
  function snapshotSchedule(nowMs=Date.now()){
    const offset=330*60000,dayMs=86400000,local=new Date(nowMs+offset);
    const midnight=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate());
    const slots=[];
    for(let day=-1;day<=2;day++){
      const base=midnight+day*dayMs,weekday=new Date(base).getUTCDay();
      const minutes=weekday===0||weekday===6?[502]:[502,582,702,822,952,1102];
      for(const minute of minutes)slots.push(base+minute*60000-offset);
    }
    return {due:slots.filter(t=>t<=nowMs).at(-1),next:slots.find(t=>t>nowMs)};
  }
  function freshness(stamp,nowMs=Date.now()){
    const {due,next}=snapshotSchedule(nowMs),t=Date.parse(stamp||"");
    const overdue=Number.isFinite(t)&&t<snapshotSchedule(nowMs-45*60000).due;
    return {next,overdue,pending:Number.isFinite(t)&&t<due&&!overdue};
  }
  function istStamp(ms){
    return new Date(ms).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"})+" IST";
  }
  function status(){
    const stamp=snapshot.updated_at?new Date(snapshot.updated_at):null;
    let label=state.selected==="latest"?"Latest snapshot":"Historical snapshot · "+state.selected;
    if(state.replay)label="Replay · "+(snapshot.date||"—");
    if(stamp&&!isNaN(stamp))label+=" · "+istStamp(stamp.getTime());
    const f=state.selected==="latest"&&!state.replay?freshness(snapshot.updated_at):null;
    const notice=f?(f.overdue?"Update overdue — showing last available data":f.pending?"Scheduled update pending":""):"";
    const text=state.loading?"Fetching snapshot…":state.error?state.error+" · "+label:label;
    const extra=f?'<span class="v2-sync-next">Next scheduled: '+esc(istStamp(f.next))+'</span>':"";
    $("v2-sync").innerHTML='<div class="v2-sync-info" role="status"><span>'+esc(text)+'</span>'+(notice?'<span class="v2-sync-notice">'+esc(notice)+'</span>':"")+extra+'</div><div>'+button(state.replay?"Stop replay":"Replay","sync-replay")+' '+button("Refresh","sync-refresh")+'</div>';
    $("v2-sync").querySelector('[data-act="sync-refresh"]').onclick=()=>loadSnapshot(state.selected,true);
    $("v2-sync").querySelector('[data-act="sync-replay"]').onclick=()=>replayArchives();
    $("replay-btn").textContent=state.replay?"Stop":"Replay";
    $("v2-workspace-context").textContent=(snapshot.date||"")+" · "+(snapshot.universe?.available??Object.keys(stockQuotes).length)+" tracked equities";
    document.dispatchEvent(new CustomEvent("markets:status", {detail:{loading:state.loading,error:state.error,hasSnapshot:!!snapshot.date}}));
  }
  const oldApply=applySnapshot;
  applySnapshot=function(data){
    // Unsupported assets and missing quotes stay absent. Older snapshots keep their original shape.
    const showAudio=state.selected==="latest"&&!state.replay&&data.audio_available;
    if(!showAudio){audioEl.pause();audioEl.removeAttribute("src");$("play-audio-btn").classList.add("hidden");}
    if(!arr(data.daily_brief).length)$("brief-card").classList.add("hidden");
    if(!arr(data.sectors).length)$("sector-section").classList.add("hidden");
    if(!data.macro_regime){$("regime-pill").classList.add("hidden");$("regime-pill").textContent="";}
    oldApply({...data,audio_available:showAudio});
    if(showAudio){
      const audioStamp=data.audio_brief_at||data.updated_at;
      $("play-audio-btn").textContent="▶ Listen";
      $("play-audio-btn").title="Recorded "+istStamp(Date.parse(audioStamp));
      $("play-audio-btn").setAttribute("aria-label","Listen to briefing recorded "+istStamp(Date.parse(audioStamp)));
    }
    const watch=data.what_to_watch||{},strip=$("watch-strip"),fields=[["Tailwind",watch.tailwind],["Headwind",watch.headwind],["Sectors in focus",watch.sectors_in_focus]].filter(x=>x[1]);strip.classList.toggle("hidden",!fields.length);strip.innerHTML=fields.map(([k,v])=>'<div><p class="v2-note">'+esc(k)+'</p><p>'+esc(v)+'</p></div>').join("");
    // Legacy breadth counts unchanged as advances; recompute displayed counts accurately.
    const qs=Object.values(stockQuotes),adv=qs.filter(q=>q.change_pct>0).length,dec=qs.filter(q=>q.change_pct<0).length,flat=qs.filter(q=>q.change_pct===0).length,total=adv+dec+flat||1;
    $("breadth-bar").innerHTML='<div style="width:'+adv/total*100+'%" class="bg-emerald-500"></div><div style="width:'+flat/total*100+'%;background:var(--v2-border)"></div><div style="width:'+dec/total*100+'%" class="bg-rose-500"></div>';
    $("breadth-legend").textContent=adv+" up · "+dec+" down · "+flat+" flat (tracked)";
    $("last-updated").textContent="Snapshot "+data.date+" · "+new Date(data.updated_at).toLocaleTimeString("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit"})+" IST";
    if(state.selected!=="latest")$("market-status").textContent="Archive";
    status();renderPanel(true);commandResults();
    document.dispatchEvent(new CustomEvent("markets:snapshot", {detail:{data:snapshot, selection:state.selected}}));
  };
  let req=0,replayToken=0;
  async function loadSnapshot(selection="latest",force=false){
    state.replay=false;replayToken++;let id=++req;state.selected=selection;state.loading=true;state.error="";$("archive-picker").value=selection;status();
    try{let data=selection==="latest"?await fetchJSON("data/news.json"):await getArchive(selection);if(!validSnapshot(data))throw Error("Invalid snapshot");if(id!==req)return false;
      if(selection==="latest"){state.liveSnapshot=data;if(state.latestStamp!==data.updated_at){state.latestStamp=data.updated_at;evaluateAlerts(data);}historyCache.delete(data.date);}
      state.loading=false;state.displayedSelection=selection;applySnapshot(data);return true;
    }catch(e){if(id!==req)return false;state.loading=false;state.selected=state.displayedSelection;$("archive-picker").value=state.selected;state.error="Unable to load "+(selection==="latest"?"latest snapshot":selection)+". Showing last available data";status();renderPanel();return false;}
  }
  replayArchives=async function(){
    if(state.replay){state.replay=false;replayToken++;status();if(state.view==="history")renderPanel();return;}
    if(!archiveDates.length){notify("No archived sessions available.");return;}
    ++req;state.loading=false;state.replay=true;const token=++replayToken;status();
    for(const d of [...archiveDates].reverse().slice(-7)){if(token!==replayToken)break;try{const data=await getArchive(d);if(token!==replayToken)break;state.selected=d;state.displayedSelection=d;$("archive-picker").value=d;state.error="";applySnapshot(data);}catch{state.error="Skipped unavailable archive "+d;status();}await new Promise(r=>setTimeout(r,state.speed));}
    if(token===replayToken){state.replay=false;status();if(state.view==="history")renderPanel();}
  };
  let polling=false;
  async function poll(){
    if(document.hidden||state.selected!=="latest"||state.replay||state.loading||polling)return;
    polling=true;const request=req;
    try{
      // New snapshots publish a small change manifest. Legacy deployments fall back to the full data file.
      let manifest=null;
      try{manifest=await fetchJSON("data/status.json");}catch{}
      if(request!==req||state.selected!=="latest"||state.replay||state.loading)return;
      if(manifest?.updated_at&&manifest.updated_at===state.latestStamp){state.error="";status();return;}
      const data=await fetchJSON("data/news.json");
      if(request!==req||state.selected!=="latest"||state.replay||state.loading)return;
      if(!validSnapshot(data))throw Error("Invalid snapshot");
      state.error="";
      if(data.updated_at!==state.latestStamp){state.liveSnapshot=data;state.latestStamp=data.updated_at;historyCache.delete(data.date);evaluateAlerts(data);applySnapshot(data);await loadIndex();}
      else status();
    }catch{if(request===req&&state.selected==="latest"&&!state.replay){state.error="Refresh unavailable; showing cached snapshot";status();}}
    finally{polling=false;}
  }
  $("archive-picker").addEventListener("change",e=>loadSnapshot(e.target.value));$("research-jump").onclick=()=>go(state.view);
  $("v2-nav").addEventListener("click",e=>{const b=e.target.closest("[data-view]");if(b)go(b.dataset.view,false);});
  document.addEventListener("click",e=>{const b=e.target.closest("[data-entity]");if(b){e.preventDefault();openSecurity(b.dataset.entity);}});
  document.addEventListener("keydown",e=>{if(["Enter"," "].includes(e.key)&&e.target.tagName?.toLowerCase()==="g"&&e.target.dataset.entity){e.preventDefault();openSecurity(e.target.dataset.entity);}});
  // Make old card surfaces keyboard reachable.
  const observe=new MutationObserver(()=>{document.querySelectorAll("div[onclick]").forEach(d=>{if(!d.hasAttribute("tabindex")){d.tabIndex=0;d.setAttribute("role","button");d.addEventListener("keydown",e=>{if(e.target===d&&(e.key==="Enter"||e.key===" ")){e.preventDefault();d.click();}});}});});
  observe.observe(document.body,{childList:true,subtree:true});
  audioEl.addEventListener("ended",()=>$("play-audio-btn").textContent="▶ Listen");
  window.marketsV2 = { research: view => go(view), news: () => renderView(), selection: () => state.selected, load: selection => loadSnapshot(selection), savePreference:write };
  applyLayout();status();renderPanel();
  loadIndex();loadSnapshot("latest");setInterval(poll,120000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)poll();});
})();


