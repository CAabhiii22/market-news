/* Markets 5 — coverage transparency and restrained interaction polish. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const finite=x=>typeof x==="number"&&Number.isFinite(x);
  const pct=x=>finite(x)?(x>0?"+":"")+x.toFixed(2)+"%":"—";
  const fmt=x=>finite(x)?x.toLocaleString("en-IN"):"—";
  const stamp=x=>x&&Number.isFinite(Date.parse(x))?new Date(x).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",year:"numeric"}):"Unavailable";
  function summarize(d){
    const quotes=Object.values(d.stock_quotes||{}),u=d.universe||{};
    const available=finite(u.available)?u.available:quotes.length,requested=finite(u.requested)?u.requested:available;
    return {available,requested,verified:finite(u.verified_members)&&u.verified_members>=495,verifiedCount:u.verified_members||0,referenceCount:u.reference_members||0,referenceAvailable:u.reference_available||0,referenceDate:u.reference_file_date,indexAvailable:finite(u.index_available)?u.index_available:null,
      coverage:requested>0?Math.min(100,Math.max(0,100*available/requested)):0,groups:u.groups||{},
      fundamentals:finite(u.fundamentals_available)?u.fundamentals_available:quotes.filter(q=>q.fundamentals_as_of||finite(q.pe)||finite(q.pb)).length,
      status:u.membership_status||"Archived tracked universe",date:u.membership_as_of,groupsDate:u.groups_as_of,
      session:u.quote_session,missing:finite(u.missing)?u.missing:Math.max(0,requested-available),legacy:available-(u.index_available||0)};
  }
  function groupCard(name,g){
    const total=finite(g.available)?g.available:0,up=finite(g.advances)?g.advances:0,down=finite(g.declines)?g.declines:0,
      flat=finite(g.unchanged)?g.unchanged:0,base=Math.max(1,total),value=g.average_change;
    return '<article class="v5-cap"><div class="v5-cap-head"><h3>'+esc(name)+'</h3><strong class="'+(value>0?"v3-up":value<0?"v3-down":"")+'">'+esc(pct(value))+'</strong></div><div class="v5-breadth" role="img" aria-label="'+up+' rising, '+down+' falling, '+flat+' unchanged"><i style="width:'+up/base*100+'%"></i><i style="width:'+flat/base*100+'%"></i><i style="width:'+down/base*100+'%"></i></div><div class="v5-cap-foot"><span>'+fmt(up)+' up · '+fmt(down)+' down</span><span>'+fmt(total)+' / '+fmt(g.requested)+'</span></div></article>';
  }
  function render(d){
    const host=$("v5-coverage");if(!host||!d?.date)return;
    const x=summarize(d),groups=["Large cap","Mid cap","Small cap","Unclassified","Other tracked"].filter(k=>x.groups[k]);
    host.innerHTML='<article class="v3-card v5-universe-card"><div class="v5-coverage-top"><div><div class="v3-kicker">Market participation</div><h2>'+ (x.verified?"Nifty 500 coverage":x.referenceCount?"Expanded reference coverage":"Tracked market coverage")+'</h2><p class="v3-muted">'+(x.verified?fmt(x.indexAvailable)+' of '+fmt(x.verifiedCount)+' index constituents priced'+(x.legacy>0?' · '+fmt(x.legacy)+' additional legacy names':""):x.referenceCount?fmt(x.referenceAvailable)+" of "+fmt(x.referenceCount)+" reference names priced · file dated "+esc(x.referenceDate||"unknown")+"; current Nifty 500 membership unverified.":"Nifty 500 membership not verified in this snapshot.")+'</p></div><div class="v5-coverage-number"><strong>'+fmt(x.available)+'</strong><span>of '+fmt(x.requested)+' stocks</span></div></div><div class="v5-progress" role="progressbar" aria-label="Tracked price coverage" aria-valuenow="'+Math.round(x.coverage)+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+x.coverage+'%"></i></div>'+
      (groups.length?'<div class="v5-cap-grid">'+groups.map(k=>groupCard(k,x.groups[k])).join("")+'</div>':'')+
      '<details class="v5-about"><summary>Coverage &amp; data quality</summary><div class="v5-meta-grid"><div><span>Constituent list</span><strong>'+esc(x.status)+'</strong></div><div><span>Membership checked</span><strong>'+esc(stamp(x.date))+'</strong></div><div><span>Classification source date</span><strong>'+esc(stamp(x.groupsDate))+'</strong></div><div><span>Price session</span><strong>'+esc(x.session||"Not recorded")+'</strong></div><div><span>Fundamentals available</span><strong>'+fmt(x.fundamentals)+' / '+fmt(x.available)+'</strong></div><div><span>Unavailable prices</span><strong>'+fmt(x.missing)+'</strong></div></div><p class="v3-note">A dated reference list is not the current verified index. Cap-group returns are equal-weight averages of available tracked stocks, not official index returns. Groups use validated Nifty 100, Midcap 150 and Smallcap 250 membership when available. Missing or stale-session prices are excluded. Valuations are refreshed on a rolling basis.</p></details></article>';
  }
  const motionAllowed=()=>!window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let lastPage=null;
  function animateRoute(page){
    if(!motionAllowed()||page===lastPage)return;
    lastPage=page;
    const main=$("market-main");if(!main||typeof main.animate!=="function")return;
    const targets=Array.from(main.children).filter(n=>n.id!=="v2-sync"&&getComputedStyle(n).display!=="none"&&n.getBoundingClientRect().height>0).slice(0,5);
    targets.forEach((n,i)=>{
      n.getAnimations().filter(a=>a.id==="markets-route").forEach(a=>a.cancel());
      const a=n.animate([{opacity:.5,transform:"translateY(7px)"},{opacity:1,transform:"translateY(0)"}],{duration:360,delay:i*35,easing:"cubic-bezier(.22,.8,.24,1)",fill:"backwards"});
      a.id="markets-route";
    });
  }
  // Only animate route navigation, not automatic price polling. No global animation observers.
  document.addEventListener("markets:navigate",e=>requestAnimationFrame(()=>animateRoute(e.detail.page)));
  document.addEventListener("markets:snapshot",e=>render(e.detail.data));
  if(typeof snapshot!=="undefined"&&snapshot?.date)render(snapshot);
})();
