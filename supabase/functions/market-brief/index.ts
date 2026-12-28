// AA Advisory Market Brief: scheduled draft generation; sending requires a verified administrator.
const URLBASE = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const SNAPSHOT = "https://raw.githubusercontent.com/CAabhiii22/market-news/main/data/news.json";
const SITE = "https://www.aaandadvisory.works";
const CORS = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Cache-Control":"no-store"};
const out=(status,body)=>new Response(JSON.stringify(body),{status,headers:{...CORS,"Content-Type":"application/json"}});
class Problem extends Error { constructor(status,message){super(message);this.status=status;} }
const insist=(ok,status,msg)=>{if(!ok)throw new Problem(status,msg)};
const hdr={apikey:SERVICE,Authorization:"Bearer "+SERVICE,"Content-Type":"application/json"};
async function db(path,method="GET",body=undefined,prefer="return=representation"){
  const r=await fetch(URLBASE+"/rest/v1/"+path,{method,headers:{...hdr,Prefer:prefer},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  const x=await r.json().catch(()=>null);
  if(!r.ok){console.error("Database operation failed",r.status);throw new Problem(409,"Database operation failed. Refresh the page and check the brief status.");}
  return x;
}
const rpc=(name,body)=>db("rpc/"+name,"POST",body);
const list=x=>Array.isArray(x)?x:[];
function localDate(d=new Date()){const p=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d);const get=k=>p.find(x=>x.type===k)?.value;return get("year")+"-"+get("month")+"-"+get("day")}
function localTime(d){return new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}).format(d)+" IST"}
const closeTime=day=>Date.parse(day+"T15:30:00+05:30");
const str=(x,n=450)=>typeof x==="string"?x.replace(/[\r\n\t]+/g," ").replace(/\s+/g," ").trim().slice(0,n):"";
const isNum=x=>typeof x==="number"&&Number.isFinite(x);
const pct=x=>isNum(x)?(x>0?"+":"")+x.toFixed(2)+"%":"n/a";
const num=x=>isNum(x)?x.toLocaleString("en-IN",{maximumFractionDigits:2}):"n/a";
const idOk=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const esc=x=>String(x??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
const safeLink=x=>{try{let u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password?u.href:"";}catch{return ""}};
async function adminUser(req){
  const jwt=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
  insist(jwt&&ANON,401,"Please sign in again.");
  const r=await fetch(URLBASE+"/auth/v1/user",{headers:{apikey:ANON,Authorization:"Bearer "+jwt},signal:AbortSignal.timeout(10000)});
  const u=r.ok?await r.json():null;
  insist(u&&idOk(u.id),401,"Please sign in again.");
  const rows=await db("profiles?select=role&id=eq."+u.id);
  insist(rows?.[0]?.role==="admin",403,"Admins only.");
  return u;
}
async function cronAuth(req){
  const token=req.headers.get("x-market-brief-cron")||"";
  insist(/^[0-9a-f]{64}$/.test(token),401,"Unauthorized");
  const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)));
  const hex=Array.from(hash,b=>b.toString(16).padStart(2,"0")).join("");
  const r=await db("market_brief_internal?select=cron_hash&id=eq.1");
  const expected=r?.[0]?.cron_hash||"";
  let diff=hex.length^expected.length;for(let i=0;i<64;i++)diff|=hex.charCodeAt(i)^(expected.charCodeAt(i)||0);
  insist(expected.length===64&&diff===0,401,"Unauthorized");
}
// Prefer facts and financial implications. Legacy snapshots remain compatible.
const useful=x=>{const t=str(x,900);return /price move alone does not reveal|supplied headline\/excerpt does not establish|cause not established|publisher wording indicates a possible driver|no specific cause verified/i.test(t)?"":t;};
function articleTakeaway(a){
  const x=a.analysis||{}, e=a.editorial||{};
  const ready=useful(x.reader_summary);
  if(ready)return ready;
  const fact=useful(e.what_happened)||useful(x.reported)||useful(a.summary)||str(a.title,270);
  const impact=useful(x.interpretation)||useful(e.why_it_matters)||useful(a.why_it_matters)||useful(x.transmission);
  return fact.replace(/[.!?]+$/,"")+(impact&&impact!==fact?". "+impact:".");
}
function marketNarrative(s){
  const idx=list(s.indices), nifty=idx.find(q=>q.symbol==="^NSEI"), sensex=idx.find(q=>q.symbol==="^BSESN");
  const b=s.breadth||{}, sec=list(s.sectors).filter(q=>isNum(q.change_pct)).sort((a,b)=>b.change_pct-a.change_pct);
  const p=[];
  if(isNum(nifty?.change_pct)){
    let t="Nifty 50 "+pct(nifty.change_pct)+(isNum(sensex?.change_pct)?" and Sensex "+pct(sensex.change_pct):"")+".";
    if(isNum(b.advances)&&isNum(b.declines)&&b.advances+b.declines>0)t+=" "+(b.declines>b.advances?"Selling was widespread: ":b.advances>b.declines?"Buying was widespread: ":"Participation was balanced: ")+num(b.declines)+" shares fell and "+num(b.advances)+" rose.";
    p.push(t);
  }
  if(sec.length){
    const n=sec.filter(x=>x.change_pct<0).length;
    p.push((n===sec.length?"All "+n+" quoted sectors declined. ":n+" of "+sec.length+" quoted sectors declined. ")+str(sec[0].label,40)+" held up best ("+pct(sec[0].change_pct)+"); "+str(sec[sec.length-1].label,40)+" was weakest ("+pct(sec[sec.length-1].change_pct)+").");
  }
  return p;
}

function movementDigest(s){
  const rows=x=>Array.isArray(x)?x:Object.values(x||{});
  const stocks=rows(s.stock_quotes).filter(x=>isNum(x.change_pct)&&x.movement_analysis?.summary);
  const sectors=list(s.sectors).filter(x=>isNum(x.change_pct)&&x.movement_analysis?.summary);
  const indices=[...list(s.indices),...list(s.indices_global)].filter(x=>isNum(x.change_pct)&&x.movement_analysis?.summary);
  const evidence=x=>x.movement_analysis?.evidence?.[0];
  const good=x=>{const e=evidence(x);return e?.same_session&&e.impact&&!/viral video|delivery partner|price prediction|stocks close crossing|52.week lows|stocks to buy/i.test(e.title||"");};
  const rank=(a,b)=>Number(evidence(b)?.context==="Publisher-attributed catalyst")-Number(evidence(a)?.context==="Publisher-attributed catalyst")||Math.abs(b.change_pct)-Math.abs(a.change_pct);
  const stockPicks=stocks.filter(good).sort(rank).slice(0,3);
  const top=sectors.slice().sort((a,b)=>b.change_pct-a.change_pct);
  const sectorPicks=[top[0],top[top.length-1]].filter((x,i,a)=>x&&a.indexOf(x)===i);
  const indexPicks=indices.filter(q=>["^NSEI","BZ=F","INR=X"].includes(q.symbol));
  const line=q=>{
    const m=q.movement_analysis,e=evidence(q), same=e?.same_session;
    const status=e?.context==="Publisher-attributed catalyst"?"publisher-attributed":same?"related report; not a verified cause":e?"earlier context":"market context; no matched report";
    const summary=str(m.summary,650).replace(/[.!?]+$/,"");
    return str(q.label,45)+" "+pct(q.change_pct)+" — "+summary+". ["+status+(q.quote_date&&q.quote_date!==s.date?"; quote "+q.quote_date:"")+"].";
  };
  const coverage=stocks.filter(q=>evidence(q)?.same_session).length;
  const dated=stocks.filter(q=>evidence(q)&&!evidence(q).same_session).length;
  if(!stocks.length&&!sectors.length&&!indices.length)return [];
  return ["## Why prices moved — selected evidence",
    stocks.length+" stocks, "+sectors.length+" sectors and "+indices.length+" benchmarks/assets analysed. "+coverage+" stocks have session reports, "+dated+" have earlier developments, "+(stocks.length-coverage-dated)+" have trading context only.",
    ...stockPicks.map(line),...sectorPicks.map(line),...indexPicks.map(line),
    "See the full instrument-by-instrument analysis: "+SITE+"/markets/?view=markets"];
}

function makeDraft(s,now=new Date(),diagnose=false){
  const day=localDate(now), stamp=new Date(s.updated_at), valid=Number.isFinite(+stamp)&&+stamp<=+now+120000;
  insist(valid,422,"Market snapshot has an invalid timestamp.");
  const closed=s.is_weekend===true||!!s.holiday;
  const indexes=list(s.indices);
  const nifty=indexes.find(x=>x.symbol==="^NSEI");
  const fresh=s.date===day&&localDate(stamp)===day&&(closed||(+stamp>=closeTime(day)&&nifty?.quote_date===day));
  if(!diagnose)insist(fresh,409,"Today's closing snapshot is not available yet. Scheduled retries will continue.");
  const dayLabel=new Date(day+"T12:00:00+05:30").toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",year:"numeric"});
  const quoteLabel=closed?"Latest trading session (Indian markets closed today)":fresh?"Closing snapshot":"Latest available snapshot — not verified as closing";
  const rows=indexes.filter(x=>["^NSEI","^BSESN","^NSEBANK"].includes(x.symbol)&&isNum(x.price)).map(x=>str(x.label,32)+" "+num(x.price)+" ("+pct(x.change_pct)+")"+(x.quote_date!==day?" · quote "+str(x.quote_date,10):""));
  insist(rows.length>=2,422,"Insufficient benchmark data.");
  const b=s.breadth||{};
  const sec=list(s.sectors).filter(x=>isNum(x.change_pct)).sort((a,b)=>b.change_pct-a.change_pct);
  const secLine=x=>str(x.label||x.name||x.sector,32)+" "+pct(x.change_pct);
  const briefs=list(s.daily_brief).map(x=>str(x,230)).filter(Boolean).slice(0,2);
  const sameAnalysis=Number.isFinite(Date.parse(s.article_enrichment_as_of))&&localDate(new Date(s.article_enrichment_as_of))===s.date;
  const cutoff=+now-36*3600*1000;
  const seen=new Set();
  const articles=list(s.articles).filter(x=>x.title&&safeLink(x.link)&&Number.isFinite(Date.parse(x.published_iso))&&Date.parse(x.published_iso)>=cutoff&&Date.parse(x.published_iso)<=+now)
    .sort((a,b)=>(Number(b.impact_score)||0)-(Number(a.impact_score)||0)||Date.parse(b.published_iso)-Date.parse(a.published_iso))
    .filter(x=>{const key=str(x.title,160).toLowerCase().replace(/[^a-z0-9]/g,"");if(!key||seen.has(key))return false;seen.add(key);return true}).slice(0,3);
  const global=list(s.indices_global).filter(x=>isNum(x.change_pct)).slice(0,6).map(x=>str(x.label,32)+" "+pct(x.change_pct)+(x.quote_date?" ("+str(x.quote_date,10)+")":""));
  const intel=s.intelligence?.version===7?s.intelligence:null;
  const sectorOutlook=list(intel?.sector_outlook).filter(x=>isNum(x.score)&&x.coverage>=60);
  const evidenceSummary=list(intel?.summary).filter(x=>["Market direction","Sector leadership","Global backdrop"].includes(x.heading)).map(x=>useful(x.text)).filter(Boolean);
  const newNarrative=list(intel?.summary).some(x=>x.heading==="Market direction"&&useful(x.text)&&!x.text.startsWith("Nifty 50 +")&&!x.text.startsWith("Nifty 50 -"));
  const picture=newNarrative&&evidenceSummary.length?evidenceSummary.slice(0,2):marketNarrative(s);
  const w=s.what_to_watch||{}, scenarios=intel?.scenarios||{};
  const events=list(s.events).filter(x=>typeof x.date_hint==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x.date_hint)&&x.date_hint>day&&x.date_hint<=new Date(+now+7*86400000).toISOString().slice(0,10)).sort((a,b)=>a.date_hint.localeCompare(b.date_hint)).slice(0,2);
  const lines=[
    quoteLabel+" · "+localTime(stamp),
    "## Market at a glance",rows.join(" · "),
    "## The big picture",...(picture.length?picture:sameAnalysis&&briefs.length?briefs:["Domestic benchmark or sector quotes were incomplete in this refresh."]),
    ...movementDigest(s),
    "## Major developments",
    ...(articles.length?articles.map((a,i)=>(i+1)+". "+articleTakeaway(a)+" ("+str(a.source,35)+", "+localDate(new Date(a.published_iso))+")."):["No recent, timestamped stories were available in the feed."]),
    ...(sectorOutlook.length?["## Sector research outlook",...sectorOutlook.slice(0,3).map(x=>str(x.label,35)+" · "+str(x.stance,30)+" ("+x.score+"/100; "+x.coverage+"% coverage). "+str(list(x.support)[0]||list(x.risks)[0],115)), "Descriptive research scores, not trading calls."]:[]),
    "## Global cues",(newNarrative&&useful(list(intel?.summary).find(x=>x.heading==="Global backdrop")?.text))||(global.length?global.join(" · ")+". Global assets follow their own trading schedules.":"Global data unavailable."),
    "## Next trading session — conditional outlook",
    "Upside: "+(sameAnalysis&&str(w.tailwind,220)||str(scenarios.upside,220)||"Improving breadth and supportive global markets could help sentiment."),
    "Downside: "+(sameAnalysis&&str(w.headwind,220)||str(scenarios.downside,220)||"Weak global cues, rising volatility or renewed selling could weigh on sentiment."),
    ...(str(scenarios.base,220)?["Base: "+str(scenarios.base,220)]:[]),
    ...(sameAnalysis&&str(w.sectors_in_focus,130)?["Watch: "+str(w.sectors_in_focus,130)]:[]),
    ...(events.length?["Upcoming (feed calendar; verify dates): "+events.map(x=>str(x.title,65)+" ("+x.date_hint+")").join("; ")+"."]:[]),
    "This is scenario analysis, not a price forecast, investment advice or a guarantee."
  ].filter(Boolean);
  return {brief_date:day,subject:"AA Advisory Market Brief | "+dayLabel,body:lines.join("\n\n"),source_updated_at:stamp.toISOString(),fresh};
}
async function generate(diagnose=false){
  const day=localDate();
  if(!diagnose){
    const existing=await db("market_briefs?select=id,status&brief_date=eq."+day);
    if(existing.length)return {created:false,status:existing[0].status};
  }
  const r=await fetch(SNAPSHOT+"?v="+Date.now(),{cache:"no-store",signal:AbortSignal.timeout(25000)});
  insist(r.ok,503,"Market feed temporarily unavailable.");
  const s=await r.json(),draft=makeDraft(s,new Date(),diagnose);
  if(diagnose)return {ok:true,fresh:draft.fresh,subject:draft.subject,words:draft.body.split(/\s+/).length,source_updated_at:draft.source_updated_at,body:draft.body};
  const {fresh,...row}=draft;
  const result=await db("market_briefs?on_conflict=brief_date","POST",row,"resolution=ignore-duplicates,return=representation");
  return {created:!!result?.length,status:"pending"};
}
function validateContent(b){
 const subject=String(b.subject||"").trim(),body=String(b.body||"").trim();
 insist(subject.length>0&&subject.length<=150&&!/[\r\n]/.test(subject)&&body.length>0&&body.length<=12000,400,"Enter a subject (max 150 characters) and brief (max 12,000 characters).");
 return {subject,body};
}
const disclaimer="For information and education only. Market data may be delayed. Not investment advice.";
function email(subject,body,first,unsub){
 const paragraphs=body.split(/\n+/).map(x=>x.trim()).filter(Boolean).map(x=>x.startsWith("## ")?'<h2 style="font:600 17px Arial,sans-serif;color:#1b1e24;margin:23px 0 8px">'+esc(x.slice(3))+'</h2>':'<p style="margin:0 0 10px;line-height:1.6;font-size:15px">'+esc(x)+'</p>').join("");
 const label=first||"there", link=SITE+"/markets/";
 const html='<!doctype html><html><body style="margin:0;padding:16px;background:#f5f5f7;color:#1b1e24;font-family:Arial,sans-serif"><div style="max-width:660px;margin:auto;padding:28px;border:1px solid #e6e6e8;border-radius:20px;background:#fff"><div style="font-weight:bold;letter-spacing:1px;font-size:13px;color:#555">AA ADVISORY / MARKETS</div><h1 style="font-size:26px;line-height:1.2;margin:16px 0 14px">'+esc(subject)+'</h1><p style="font-size:15px">Hi '+esc(label)+',</p>'+paragraphs+'<p style="margin:26px 0"><a href="'+link+'" style="background:#18191b;color:white;padding:12px 18px;border-radius:24px;text-decoration:none;display:inline-block">Explore Markets</a></p><p style="font-size:12px;color:#61646c;border-top:1px solid #eee;padding-top:15px">'+disclaimer+'<br>AA Advisory · <a href="'+esc(unsub)+'" style="color:#61646c">Unsubscribe</a></p></div></body></html>';
 return {htmlContent:html,textContent:subject+"\n\nHi "+label+",\n\n"+body.replace(/^## /gm,"")+"\n\nExplore Markets: "+link+"\n"+disclaimer+"\nUnsubscribe: "+unsub};
}
function mailConfig(){
 const key=Deno.env.get("BREVO_API_KEY"),from=Deno.env.get("SENDER_EMAIL");
 insist(key&&from,503,"Brevo sender is not configured.");
 return {key,sender:{name:Deno.env.get("SENDER_NAME")||"AA Advisory",email:from},replyTo:{email:Deno.env.get("REPLY_TO")||from}};
}
async function deliver(cfg,to,subject,body,first,token){
 const unsub=token?SITE+"/unsubscribe/?t="+encodeURIComponent(token):SITE+"/unsubscribe/";
 const r=await fetch("https://api.brevo.com/v3/smtp/email",{method:"POST",headers:{"api-key":cfg.key,"Content-Type":"application/json",accept:"application/json"},body:JSON.stringify({sender:cfg.sender,replyTo:cfg.replyTo,to:[{email:to}],subject,...email(subject,body,first,unsub),...(token&&Deno.env.get("ONE_CLICK_UNSUB")==="on"?{headers:{"List-Unsubscribe":"<"+URLBASE+"/functions/v1/unsubscribe?t="+encodeURIComponent(token)+">","List-Unsubscribe-Post":"List-Unsubscribe=One-Click"}}:{})}),signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw new Error("Brevo request returned "+r.status);
}
async function sendBatch(id){
 const row=(await db("market_briefs?select=subject,body,status,approved_at,approved_by&id=eq."+id))[0];
 insist(row?.status==="sending"&&row.approved_at&&row.approved_by,409,"No approved delivery in progress.");
 const cfg=mailConfig();
 const claimed=await rpc("market_brief_claim",{p_id:id});
 await Promise.all(list(claimed).map(async item=>{
  let state="failed",error="Delivery status uncertain; do not resend automatically.";
  try{
   const s=item.subscriber_id?(await db("subscribers?select=email,name,unsub_token,unsubscribed,unsubscribed_at&id=eq."+item.subscriber_id))[0]:null;
   if(!s||s.unsubscribed||s.unsubscribed_at){state="skipped";error=null;}
   else if(!s.unsub_token){error="Missing unsubscribe token; not sent.";}
   else {await deliver(cfg,s.email,row.subject,row.body,str(s.name,80).split(/\s+/)[0],s.unsub_token);state="sent";error=null;}
  }catch(e){console.error("Brief recipient not confirmed",item.delivery_id);if(e instanceof Error&&/^Brevo request returned \d+$/.test(e.message))error=e.message;}
  await db("market_brief_deliveries?id=eq."+item.delivery_id+"&state=eq.processing","PATCH",{state,error,updated_at:new Date().toISOString()});
 }));
 return rpc("market_brief_progress",{p_id:id});
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:CORS});
 if(req.method!=="POST")return out(405,{error:"Use POST"});
 try{
  insist(URLBASE&&SERVICE,503,"Server configuration incomplete.");
  const raw=await req.text();insist(raw.length<=30000,413,"Request too large.");
  let b;try{b=JSON.parse(raw)}catch{throw new Problem(400,"Invalid JSON")}
  if(req.headers.has("x-market-brief-cron")){
   await cronAuth(req);insist(["generate","diagnose"].includes(b.action),403,"Scheduler can only generate drafts.");
   return out(200,await generate(b.action==="diagnose"));
  }
  const u=await adminUser(req);
  if(b.action==="generate")return out(200,await generate());
  if(b.action==="preview"||b.action==="test"){
   const c=validateContent(b);
   if(b.action==="preview")return out(200,{html:email(c.subject,c.body,"Asha",SITE+"/unsubscribe/").htmlContent});
   insist(b.confirm===true&&u.email,400,"Confirm test to your signed-in email.");
   await deliver(mailConfig(),u.email,"[TEST] "+c.subject,c.body,"",null);return out(200,{sent:true});
  }
  insist(idOk(b.id),400,"Invalid brief ID.");
  if(b.action==="save"||b.action==="reject"){
   insist(typeof b.version==="string",400,"Missing draft version.");
   const patch=b.action==="save"?{...validateContent(b),generated_at:new Date().toISOString()}:{status:"rejected"};
   const result=await db("market_briefs?id=eq."+b.id+"&status=eq.pending&generated_at=eq."+encodeURIComponent(b.version),"PATCH",patch);
   insist(result?.length,409,"Draft changed or is no longer pending.");return out(200,{ok:true});
  }
  if(b.action==="approve"){
   insist(b.confirm===true&&typeof b.version==="string",400,"Explicit approval required.");
   const c=validateContent(b);mailConfig();
   const n=await rpc("market_brief_approve",{p_id:b.id,p_admin:u.id,p_subject:c.subject,p_body:c.body,p_generated_at:b.version});
   return out(200,{approved:true,queued:n});
  }
  if(b.action==="send"){
   insist(b.confirm===true,400,"Confirm continuation of the approved delivery.");
   return out(200,await sendBatch(b.id));
  }
  if(b.action==="reconcile"){
   insist(b.confirm===true,400,"Confirmation required.");
   const cutoff=new Date(Date.now()-10*60*1000).toISOString();
   await db("market_brief_deliveries?brief_id=eq."+b.id+"&state=eq.processing&updated_at=lt."+encodeURIComponent(cutoff),"PATCH",{state:"failed",error:"Unconfirmed delivery; never retried automatically.",updated_at:new Date().toISOString()});
   return out(200,await rpc("market_brief_progress",{p_id:b.id}));
  }
  return out(400,{error:"Unknown action."});
 }catch(e){if(e instanceof Problem)return out(e.status,{error:e.message});console.error("Market brief error",e instanceof Error?e.name:"unknown");return out(502,{error:"Market brief operation failed. Check status before trying again."});}
});

