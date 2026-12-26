"""Markets 7: deterministic, evidence-labelled intelligence for every snapshot.
Scores are descriptive research indicators, not advice or return predictions.
No network calls or AI required here.
"""
import math
import re
from collections import Counter
from datetime import datetime, timedelta, timezone
from statistics import median

WEIGHTS = {"relative_trend":25, "breadth_momentum":20, "fundamentals":20, "news_catalysts":20, "risk":15}
PUBLISHERS = {"Economic Times":"Economic Times", "ET IPO":"Economic Times","ET Economy":"Economic Times","Mint Companies":"LiveMint Markets","Mint Industry":"LiveMint Markets","BS Economy":"Business Standard","BS Companies":"Business Standard","RBI releases":"RBI","RBI notifications":"RBI"}
CHANNELS = [
    ("Rates & banking", r"\b(rbi|repo|interest rates?|rate cut|rate hike|banking|credit growth|bond yields?)\b", "Rates can affect funding costs, credit demand and valuation multiples.", "Check the actual rate decision, lending margins and credit growth."),
    ("Corporate earnings", r"\b(earnings|quarterly results|net profit|revenue|margin|guidance|q[1-4])\b", "Profit growth, cash generation and management guidance may change expectations.", "Compare reported results and guidance with expectations and prior periods."),
    ("Energy & commodities", r"\b(crude|brent|oil|gas|gold|copper|steel|commodity|commodities)\b", "Input prices can affect producer revenue, importer costs and inflation.", "Check commodity prices, currency and company-specific exposure."),
    ("Policy & regulation", r"\b(sebi|gst|budget|tariff|tax|regulation|regulatory|circular|government|ministry)\b", "A policy change may alter costs, compliance, demand or competitive conditions.", "Read the original notice, effective date and scope before drawing conclusions."),
    ("Capital expenditure", r"\b(order win|order book|contract|capex|infrastructure|railway|defence|defense|capital goods)\b", "Orders and investment can affect future revenue, cash needs and execution risk.", "Verify order value, execution schedule, margins and funding."),
    ("Technology", r"\b(technology|software|semiconductor|artificial intelligence|it services|digital)\b", "Technology demand and investment may influence growth, margins and spending.", "Check revenue exposure, client spending and disclosed guidance."),
    ("IPO & capital raising", r"\b(ipo|listing|public offer|fundraise|rights issue|qip)\b", "Issuance can alter liquidity, ownership and the capital available to a business.", "Check the offer documents, valuation, allocation and official dates."),
    ("Global & currency", r"\b(fed|federal reserve|dollar|rupee|usd|global markets|wall street|trade|exports?)\b", "Currency and global demand may affect export receipts, import costs and risk appetite.", "Check the actual currency move and company exposure; markets have different hours."),
    ("Ownership & transactions", r"\b(acquisition|merger|stake|buyback|dividend|block deal|promoter)\b", "Changes in ownership or capital allocation can alter expectations and balance-sheet risk.", "Verify the exchange filing, transaction terms and approvals."),
]
SECTOR_PATTERNS = {
    "Banking": r"\bbanks?\b|banking", "Fin Services":r"financial services|finance|nbfc|insurance|capital markets|asset management|broking",
    "IT":r"information technology|software|it services|computers|technology", "Auto":r"automob|auto components|tyres|motor vehicles",
    "Pharma":r"pharma|healthcare|biotech|hospital|drugs", "FMCG":r"fmcg|fast moving consumer goods|consumer staples|food products|beverages|tobacco|personal care",
    "Metal":r"metal|mining|steel|alumini|copper", "Energy":r"oil|gas|energy|petroleum|refiner|power|electric",
    "Realty":r"realty|real estate", "Defence":r"defence|defense|aerospace", "Capital Goods":r"capital goods|industrial manufacturing|electrical equipment|machinery",
    "Infrastructure":r"infrastructure|construction|engineering|cement", "PSU Banks":r"public sector bank|psu bank", "Consumer Durables":r"consumer durables|consumer electronics|appliances|jewell",
    "Chemicals":r"chemical|fertilizer|fertiliser", "Power":r"power|electric", "Railways":r"railway|rail transport",
}

def num(x):
    return isinstance(x,(int,float)) and not isinstance(x,bool) and math.isfinite(x)

def pct(x):
    return f"{x:+.2f}%" if num(x) else "unavailable"

def clamp(x):
    return max(0,min(100,x))

def stamp(x):
    try:
        d=datetime.fromisoformat(str(x).replace("Z","+00:00"))
        return d.astimezone(timezone.utc) if d.tzinfo else None
    except (ValueError,TypeError):
        return None

def recent(a,now,hours=72):
    t=stamp(a.get("published_iso"))
    return t is not None and now-timedelta(hours=hours)<=t<=now+timedelta(minutes=5)

def publisher(a):
    s=a.get("source","Unknown")
    return PUBLISHERS.get(s,s)

def story_key(a):
    return re.sub(r"[^a-z0-9]+"," ",a.get("title","").lower()).strip()

def curate(articles, now, limit=40):
    """Publisher diversity without padding old/irrelevant stories.
    Retain highest-priority recent items, reserve slots per active publisher,
    then fill by impact and freshness with a soft cap."""
    candidates=[]; seen=set()
    for a in sorted(articles,key=lambda a:(a.get("impact_score",2),a.get("published_iso") or ""),reverse=True):
        k=story_key(a)
        if k and k not in seen and recent(a,now):
            seen.add(k); candidates.append(a)
    groups={}
    for a in candidates: groups.setdefault(publisher(a),[]).append(a)
    out=[]; count=Counter()
    def add(a):
        if len(out)<limit and a not in out:
            out.append(a); count[publisher(a)]+=1
    for i in range(2):
        for g in groups.values():
            if len(out)>=limit: break
            if i<len(g): add(g[i])
    for a in candidates:
        if a.get("impact_score",0)>=5 and count[publisher(a)]<max(2,limit//4): add(a)
    cap=max(3,math.ceil(limit/max(2,len(groups))*1.5))
    for a in candidates:
        if count[publisher(a)]<cap: add(a)
    for a in candidates: add(a)
    return sorted(out,key=lambda a:(a.get("impact_score",2),a.get("published_iso") or ""),reverse=True)

def clean_copy(value):
    """Remove known boilerplate without erasing genuine explanatory content."""
    if not isinstance(value,str): return ""
    value=" ".join(value.split()).strip()
    if re.search(r"price move alone does not reveal|supplied headline/excerpt does not establish|cause not established|publisher wording indicates a possible driver|no specific cause verified",value,re.I):
        return ""
    return value

def fact_sentence(excerpt):
    # Prefer a complete source sentence, especially when it carries concrete figures.
    text=clean_copy(excerpt)
    if not text: return ""
    # Avoid splitting decimals or abbreviations; only consider punctuation plus whitespace.
    sentences=re.split(r"(?<=[.!?])\s+(?=[A-Z₹])",text)
    first=sentences[0].strip()
    if first.endswith(("…","...")): return ""
    if len(first)>15 and first.endswith((".","!","?")): return first
    return ""

# Specific financial mechanisms supersede generic commentary and known misleading AI claims.
EVENT_CONTEXT = [
 (r"\bbonus issue\b", "A bonus issue increases share count and adjusts the theoretical per-share price; it does not itself create shareholder wealth. A dividend is a separate cash distribution.", "Check the record date, adjustment and dividend terms."),
 (r"\bipo\b.*\b(subscri|bidding|booked|day [123])|\b(subscri|bidding|booked).*\bipo", "Subscription measures demand for the offer, not its future listing return. Demand across investor categories and valuation matter.", "Check final subscription, allocation, offer valuation and listing date."),
 (r"\b(52-week lows?|annual lows?)\b", "Fresh annual lows indicate persistent price weakness. Compare the companies with sector peers and check whether earnings or company disclosures explain the divergence.", "Watch relative performance and new company disclosures."),
 (r"\b(fundrais\w*|raise capital|raise ₹|capital raising|qip|rights issue)\b", "New funding can finance expansion or reduce borrowing, but the funding terms, dilution and execution costs determine the ultimate benefit.", "Check financing structure, proceeds, project timeline and shareholder dilution."),
 (r"\b(order win|project win|contract win|secured.*contract|order book)\b", "A confirmed order improves revenue visibility, but cash flows and profitability depend on execution, payment terms and margins.", "Check official contract terms, execution schedule and revenue recognition."),
 (r"\b(prepayment|debt reduction|repay\w* debt|deleverag\w*)\b", "Lower debt may reduce interest costs and refinancing risk; the source of repayment funds and remaining debt matter.", "Check the amount repaid, funding source and revised leverage."),
 (r"\b(net profit|profit|profitability|profitable|loss|net loss|earnings|quarterly results)\b", "Earnings and profitability shape expectations for future cash flows and valuation. Revenue growth, margins and recurring versus one-off gains distinguish a sustainable improvement.", "Check operating margins, cash flow and management guidance."),
]
def story_analysis(a):
    title=clean_copy(a.get("title")) or "Reported development"
    excerpt=clean_copy(a.get("summary"))
    editorial=a.get("editorial") or {}
    if not isinstance(editorial,dict): editorial={}
    txt=f"{title} {excerpt} {clean_copy(editorial.get('what_happened'))}"
    matches=[(name,path,watch) for name,rx,path,watch in CHANNELS if re.search(rx,txt,re.I)]
    fact=clean_copy(editorial.get("what_happened"))
    source_fact=fact_sentence(excerpt)
    # A numeric source sentence is more useful than a vague AI rewrite, e.g. subscription multiples.
    if source_fact and (not fact or source_fact.count("₹")>fact.count("₹") or len(re.findall(r"\d+(?:[.,]\d+)*",source_fact))>len(re.findall(r"\d+(?:[.,]\d+)*",fact))):
        fact=source_fact
    fact=fact or source_fact or title
    driver=clean_copy(editorial.get("reported_driver"))
    # "After" and "amid" describe context, not proof; use a source's explicit causal wording only.
    explicit=bool(re.search(r"\b(because of|due to|driven by|on account of|on plans to|on .*?project win|on .*?order win)\b",f"{title} {excerpt}",re.I))
    if driver and not explicit:
        # The model may paraphrase an explicit report; retain only when the source itself supports it.
        driver=""
    if not driver and explicit:
        driver=source_fact or title
    theme=next(((path,watch) for rx,path,watch in EVENT_CONTEXT if re.search(rx,txt,re.I)),None)
    ai_impact=clean_copy(editorial.get("why_it_matters")) or clean_copy(a.get("why_it_matters"))
    path=" ".join(x[1] for x in matches[:2])
    if theme:
        impact,watch=theme
        if re.search(r"\b(net profit|profit|profitable|profitability)\b",txt,re.I) and re.search(r"\b(loss|losses)\b",txt,re.I) and re.search(r"\bipo\b",txt,re.I):
            impact="The shift from losses to profit strengthens the company's earnings story ahead of a potential IPO; recurring operating profit and cash generation are important for assessing valuation."
        elif re.search(r"\b(fundrais\w*|raise ₹|raise capital)\b",txt,re.I) and re.search(r"\b(capacity|expansion|expand|us market)\b",txt,re.I):
            impact="The expansion plan could grow production capacity and addressable markets. Investors should weigh execution costs and potential dilution against the growth opportunity."
    else:
        impact=ai_impact or path
        watch=clean_copy(editorial.get("what_to_watch")) or " ".join(x[2] for x in matches[:2])
    if not impact:
        impact="Monitor subsequent company announcements and whether the reported development changes earnings, cash flows or risk."
    watch=watch or "Follow the original report and subsequent official disclosures."
    # Compatibility: 'reason' is now substantive context, not a repeated disclaimer.
    brief=fact.rstrip(".!?")+". "+impact
    return {"reported":fact,"reason_status":"Reported catalyst" if driver else "Reported development",
            "reason":driver or fact,"driver":driver,"interpretation":impact,"reader_summary":brief,
            "transmission":path or impact,"watch":watch,
            "themes":[x[0] for x in matches], "source":a.get("source"),"link":a.get("link"),"published_iso":a.get("published_iso")}

# Explicit research groups, not verified official index memberships.
PSU_BANKS={"SBIN","BANKBARODA","CANBK","PNB","UNIONBANK","BANKINDIA","INDIANB","CENTRALBK","UCOBANK","MAHABANK","IOB","PSB"}
DEFENCE={"HAL","BEL","BDL","MAZDOCK","GRSE","COCHINSHIP","BEML","MIDHANI"}
RAILWAYS={"IRCTC","IRFC","RVNL","RAILTEL","IRCON","TITAGARH","TEXRAIL","JWL"}
def belongs(q,label):
    ticker=str(q.get("symbol","")).split(".")[0]
    name=str(q.get("company_name") or "")
    industry=str(q.get("sector") or "")
    if label=="Banking": return bool(re.search(r"\bbank\b|banking",name+" "+industry,re.I))
    if label=="PSU Banks": return ticker in PSU_BANKS
    if label=="Defence": return ticker in DEFENCE or bool(re.search(r"defence|defense|aerospace",industry,re.I))
    if label=="Railways": return ticker in RAILWAYS or bool(re.search(r"railway|rail transport",industry,re.I))
    return bool(re.search(SECTOR_PATTERNS.get(label,r"(?!)"),industry,re.I))

def movement(q, bench, articles, peers=None):
    move=q.get("change_pct"); day=q.get("quote_date")
    facts=[f"{q.get('label','Security')} moved {pct(move)} in the reported quote session."] if num(move) else ["Price change unavailable."]
    relative=None
    if bench and day and bench.get("quote_date")==day and num(move) and num(bench.get("change_pct")) and q.get("symbol")!=bench.get("symbol"):
        relative=round(move-bench["change_pct"],2)
        facts.append(f"Relative to Nifty 50: {relative:+.2f} percentage points.")
    peer_delta=None
    if peers and num(move):
        peer_move=median(peers)
        peer_delta=move-peer_move
        facts.append(f"Mapped peer median: {pct(peer_move)} (same-date quotes).")
    contexts=[]
    if num(relative):
        contexts.append("Broad-market comparison: materially outperformed the Nifty." if relative>=1.5 else "Broad-market comparison: materially underperformed the Nifty." if relative<=-1.5 else "Move was within 1.5 percentage points of the Nifty.")
    if num(peer_delta):
        contexts.append(f"The stock {'outperformed' if peer_delta>=0 else 'underperformed'} mapped peers by {abs(peer_delta):.2f} percentage points.")
    if num(q.get("vol_ratio")) and q["vol_ratio"]>=1.5:
        contexts.append("Above-average turnover suggests unusual participation; it does not identify who traded or why.")
    if num(q.get("vol_ratio")):
        facts.append(f"Volume {q['vol_ratio']:.2f}× its recent average; intraday volume can be incomplete.")
    if isinstance(q.get("above_50dma"),bool):
        facts.append("Price is "+("above" if q["above_50dma"] else "below")+" its 50-session moving average.")
    links=[a for a in articles if any(t.get("symbol")==q.get("symbol") for t in a.get("tickers",[]))
           and stamp(a.get("published_iso")) and day and (stamp(a["published_iso"])+timedelta(hours=5,minutes=30)).date().isoformat()==day]
    evidence=[{"title":a["title"],"source":a.get("source"),"link":a.get("link"),"published_iso":a.get("published_iso"),
               "context":(a.get("analysis") or {}).get("reason_status"),"reported_context":(a.get("analysis") or {}).get("reader_summary") or (a.get("analysis") or {}).get("reason")} for a in links[:3]]
    return {"quote_date":day,"observations":facts,"relative_pp":relative,"evidence":evidence,
            "status":"Same-session company mentions; causation unverified" if evidence else "No specific cause verified",
            "interpretation":" ".join(contexts) or "Review the stock’s latest price, sector and disclosed developments together.",
            "watch":"Check exchange disclosures, earnings, sector moves and corporate actions before attributing the price change."}

def median_field(rows,key,positive=False):
    v=[q[key] for q in rows if num(q.get(key)) and (not positive or q[key]>0)]
    return round(median(v),2) if v else None

def sector_outlook(s, stocks, bench, articles, as_of):
    label=s["label"]; day=s.get("quote_date")
    members=[q for q in stocks if belongs(q,label) and q.get("quote_date")==day and num(q.get("change_pct"))]
    n=len(members); up=sum(q["change_pct"]>0 for q in members); down=sum(q["change_pct"]<0 for q in members)
    rsw=s.get("rs_week"); rsm=s.get("rs_month")
    valid=bool(bench and day and bench.get("quote_date")==day)
    factors={}
    if valid and num(rsw) and num(rsm): factors["relative_trend"]=round(clamp(50+5*rsw+3*rsm))
    if n>=3: factors["breadth_momentum"]=round(100*(up+0.5*(n-up-down))/n)
    current=[q for q in members if stamp(q.get("fundamentals_as_of")) and as_of-timedelta(days=30)<=stamp(q["fundamentals_as_of"])<=as_of]
    pe=median_field(current,"pe",True); roe=median_field(current,"roe"); growth=median_field(current,"earnings_growth"); margin=median_field(current,"profit_margin")
    # High ROE can indicate profitability but leverage and sector structure matter.
    if len(current)>=3 and roe is not None and sum(num(q.get("roe")) for q in current)>=3:
        factors["fundamentals"]=round(clamp(50+2*(roe-10)+(0.5*growth if growth is not None else 0)))
    symbols={q["symbol"] for q in members}
    news=[a for a in articles if any(t.get("symbol") in symbols for t in a.get("tickers",[]))]
    # Sentiment is a heuristic, explicitly not a forecast; omit absent evidence.
    directional=[a for a in news if a.get("sentiment") in ("Bullish","Bearish")]
    if directional: factors["news_catalysts"]=round(100*sum(a["sentiment"]=="Bullish" for a in directional)/len(directional))
    vol=median_field(members,"vol_30d")
    if vol is not None and n>=3: factors["risk"]=round(clamp(100-vol))
    covered=sum(WEIGHTS[k] for k in factors)
    score=round(sum(WEIGHTS[k]*v for k,v in factors.items())/covered) if covered>=60 else None
    stance="Insufficient evidence" if score is None else "Positive" if score>=65 else "Cautious" if score<40 else "Neutral"
    support=[]; risks=[]
    if valid and num(rsm): (support if rsm>=0 else risks).append(f"One-month relative return {rsm:+.2f} percentage points.")
    if n>=3: (support if up>=down else risks).append(f"{up} of {n} mapped shares advanced; {down} declined.")
    if vol is not None: risks.append(f"Median 30-session annualised volatility: {vol:.1f}%.")
    return {"label":label,"symbol":s["symbol"],"quote_date":day,"score":score,"stance":stance,"coverage":covered,
            "factors":{k:{"score":factors.get(k),"weight":w} for k,w in WEIGHTS.items()},
            "members":n,"advances":up,"declines":down,"median_pe":pe,"median_roe":roe,"median_earnings_growth":growth,"median_profit_margin":margin,"fundamentals_count":len(current),
            "support":support,"risks":risks,"short_term":f"Monitor whether relative momentum and participation persist; {stance.lower()} evidence today.",
            "medium_term":"Review upcoming earnings, valuation versus historical levels, and macro exposure. No 3–6 month return forecast from these inputs.",
            "invalidation":"Reassess if relative trend reverses, breadth deteriorates, or new earnings/policy evidence contradicts the current reading.",
            "stories":[{"title":a["title"],"link":a.get("link"),"source":a.get("source")} for a in news[:4]],
            "research_companies":[{"symbol":q["symbol"],"label":q["label"]} for q in sorted(members,key=lambda q:abs(q["change_pct"]),reverse=True)[:4]]}

def outlook_review(d, previous):
    if not previous or previous.get("date")==d.get("date"): return []
    old=previous.get("intelligence",{}).get("sector_outlook",[])
    current={q["symbol"]:q for q in d.get("sectors",[])}
    results=[]
    for r in old:
        q=current.get(r.get("symbol"))
        if not q or r.get("quote_date")==q.get("quote_date") or r.get("stance") not in ("Positive","Cautious","Neutral"): continue
        if not q.get("quote_date") or not r.get("quote_date") or q["quote_date"]<=r["quote_date"]: continue
        results.append({"sector":r["label"],"prior_stance":r["stance"],"prior_quote_date":r["quote_date"],"current_quote_date":q["quote_date"],"current_change_pct":q.get("change_pct"),"note":"Latest session return only; not a backtest of a forecast."})
    return results

def market_summary(d):
    bench=next((q for q in d.get("indices",[]) if q.get("symbol")=="^NSEI"),None)
    sensex=next((q for q in d.get("indices",[]) if q.get("symbol")=="^BSESN"),None)
    b=d.get("breadth",{}); u=b.get("advances"); v=b.get("declines"); flat=b.get("unchanged",0); flat=flat if num(flat) else 0
    sec=sorted([q for q in d.get("sectors",[]) if num(q.get("change_pct"))],key=lambda q:q["change_pct"],reverse=True)
    if bench and num(bench.get("change_pct")):
        move=bench["change_pct"]
        direction="declined" if move<0 else "advanced" if move>0 else "was flat"
        lead=f"Nifty 50 {direction} {abs(move):.2f}%" if move else "Nifty 50 was flat"
        if sensex and sensex.get("quote_date")==bench.get("quote_date") and num(sensex.get("change_pct")):
            lead+=f" and Sensex returned {pct(sensex['change_pct'])}"
        lead+="."
        if num(u) and num(v) and u+v>0:
            if v>u: lead+=f" Selling was widespread: {v} of {u+v+flat} tracked shares fell, versus {u} gainers."
            elif u>v: lead+=f" Buying extended beyond the benchmark: {u} of {u+v+flat} tracked shares rose, versus {v} decliners."
            else: lead+=" Participation was evenly split between gainers and decliners."
    else: lead="Domestic benchmark quotes were unavailable for this refresh."
    if sec:
        weak=[q for q in sec if q["change_pct"]<0]
        strong=[q for q in sec if q["change_pct"]>0]
        if len(weak)==len(sec): sector=f"All {len(sec)} quoted sector indices declined. {sec[-1]['label']} was weakest ({pct(sec[-1]['change_pct'])}); {sec[0]['label']} held up best ({pct(sec[0]['change_pct'])})."
        elif len(strong)==len(sec): sector=f"All {len(sec)} quoted sector indices advanced; {sec[0]['label']} led ({pct(sec[0]['change_pct'])}), with {sec[-1]['label']} lagging ({pct(sec[-1]['change_pct'])})."
        else: sector=f"{len(strong)} of {len(sec)} quoted sectors gained and {len(weak)} declined. {sec[0]['label']} led at {pct(sec[0]['change_pct'])}, while {sec[-1]['label']} trailed at {pct(sec[-1]['change_pct'])}."
        if len(sec)>2 and len(weak)>1: sector+=f" Other weak areas included {sec[-2]['label']} ({pct(sec[-2]['change_pct'])})."
    else: sector="Sector index quotes were unavailable."
    g={q.get("symbol"):q for q in d.get("indices_global",[])}
    parts=[]
    for symbol in ("^GSPC","BZ=F","INR=X","GC=F"):
        q=g.get(symbol)
        if q and num(q.get("change_pct")): parts.append(f"{q.get('label')} {pct(q['change_pct'])} ({q.get('quote_date','date unknown')})")
    macro="; ".join(parts)+"." if parts else "Global quotes were unavailable."
    oil=g.get("BZ=F"); rupee=g.get("INR=X")
    if oil and num(oil.get("change_pct")) and oil["change_pct"]!=0:
        macro+=" "+("Cheaper crude may ease import and fuel-cost pressure for India." if oil["change_pct"]<0 else "Higher crude may raise import and fuel-cost pressure for India.")
    if rupee and num(rupee.get("change_pct")) and rupee["change_pct"]!=0:
        macro+=" "+("A weaker rupee can offset some benefit of cheaper imports." if rupee["change_pct"]>0 and oil and oil.get("change_pct",0)<0 else "A stronger rupee can reduce local-currency import costs." if rupee["change_pct"]<0 else "A weaker rupee may raise local-currency import costs.")
    result=[{"heading":"Market direction","text":lead},{"heading":"Sector leadership","text":sector},{"heading":"Global backdrop","text":macro}]
    # Separate contemporaneous reports from a claim that they caused the index move.
    stories=d.get("articles",[])
    if stories:
        a=stories[0]; x=a.get("analysis") or story_analysis(a)
        result.append({"heading":"Key development","text":x["reader_summary"],"source":a.get("source"),"link":a.get("link")})
    return result

def enrich_snapshot(d,previous=None):
    now=stamp(d["updated_at"]); articles=d.get("articles",[]); stocks=list(d.get("stock_quotes",{}).values())
    for a in articles: a["analysis"]=story_analysis(a)
    bench=next((x for x in d.get("indices",[]) if x.get("symbol")=="^NSEI"),None)
    peer_groups={}
    for q in stocks:
        if q.get("sector") not in (None,"","Unclassified") and num(q.get("change_pct")):
            peer_groups.setdefault((q.get("sector"),q.get("quote_date")),[]).append(q["change_pct"])
    for q in stocks:
        peers=peer_groups.get((q.get("sector"),q.get("quote_date")),[])
        q["movement_analysis"]=movement(q,bench,articles,peers if len(peers)>=3 else None)
    for q in d.get("indices",[])+d.get("indices_global",[])+d.get("sectors",[]):
        q["movement_analysis"]=movement(q,bench if q not in d.get("indices_global",[]) else None,articles)
    sectors=[sector_outlook(s,stocks,bench,articles,now) for s in d.get("sectors",[])]
    existing={s["label"] for s in sectors}
    for label in SECTOR_PATTERNS:
        if label in existing: continue
        members=[q for q in stocks if belongs(q,label) and bench and q.get("quote_date")==bench.get("quote_date") and num(q.get("change_pct"))]
        if len(members)<3: continue
        proxy={"label":label,"symbol":"research:"+label,"quote_date":bench.get("quote_date")}
        for period,key in [("week_pct","rs_week"),("month_pct","rs_month")]:
            v=median_field(members,period)
            if v is not None and num(bench.get(period)): proxy[key]=round(v-bench[period],2)
        outlook=sector_outlook(proxy,stocks,bench,articles,now)
        outlook["proxy"]=True
        sectors.append(outlook)
    old_sectors={s.get("label"):s for s in (previous or {}).get("intelligence",{}).get("sector_outlook",[])}
    for r in sectors:
        old=old_sectors.get(r["label"],{})
        if num(r.get("median_pe")) and num(old.get("median_pe")):
            r["prior_valuation"]={"median_pe":old["median_pe"],"date":old.get("quote_date"),"members":old.get("fundamentals_count")}
    sectors.sort(key=lambda s:s["score"] if s["score"] is not None else -1,reverse=True)
    b=d.get("breadth",{}); sec=sorted(d.get("sectors",[]),key=lambda x:x.get("change_pct",0),reverse=True)
    g=d.get("indices_global",[])
    summary=market_summary(d)
    themes=Counter(t for a in articles for t in a["analysis"]["themes"])
    coverage=Counter(publisher(a) for a in articles)
    scenarios={"upside":"If improving breadth, relative sector strength and supportive global cues persist, sentiment may stabilise. Check these in the next session.",
               "base":"If breadth and external cues remain mixed, monitor sector-specific developments rather than assuming a market direction.",
               "downside":"If declines broaden, volatility increases or external conditions deteriorate, market pressure may persist. Reassess using new prices and disclosures."}
    d["intelligence"]={"version":7,"as_of":d["updated_at"],"summary":summary,"sector_outlook":sectors,"scenarios":scenarios,
                      "themes":[{"name":t,"stories":n} for t,n in themes.most_common()],
                      "source_coverage":dict(coverage),"movement_coverage":len(stocks),"prior_outlook_review":outlook_review(d,previous),
                      "methodology":"Weighted descriptive evidence; missing factors omitted and weights renormalised only at >=60% coverage. Mapped industry peers are not official sector-index constituents. No historical valuation baseline or return forecast. Sentiment and associations are not verified causation.",
                      "top_stories":[{"title":a["title"],"source":a.get("source"),"link":a.get("link"),"analysis":a["analysis"]} for a in articles[:5]]}
    return d


