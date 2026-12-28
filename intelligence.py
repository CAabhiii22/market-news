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

def _movement_text(value):
    return " ".join(re.findall(r"[a-z0-9]+", str(value or "").lower()))

# Instrument-specific news topics and related asset context. The mappings describe
# economic exposure, not statistical attribution or proof of today's cause.
MOVEMENT_TOPICS = {
    "^NSEI": r"\b(nifty(?: 50)?|indian (?:equities|stocks|markets)|sensex)\b",
    "^BSESN": r"\b(sensex|indian (?:equities|stocks|markets)|nifty 50)\b",
    "^NSEBANK": r"\b(bank nifty|nifty bank|banking stocks|bank shares)\b",
    "^INDIAVIX": r"\b(india vix|volatility index|market volatility)\b",
    "^GSPC": r"\b(s&p 500|wall street|us stocks|us equities)\b",
    "GC=F": r"\b(gold|bullion)\b", "BZ=F": r"\b(brent|crude oil|oil prices|opec)\b",
    "INR=X": r"\b(usd/inr|dollar rupee|rupee (?:falls?|rises?|slips?|weakens?|strengthens?|gains?|declines?|closes?|ends?|trades?|hits?|at|against|rebound\w*))\b", "^TNX": r"\b(treasury yields?|us bond yields?|10.year yield)\b",
    "DX-Y.NYB": r"\b(dollar index|us dollar|greenback|dxy)\b",
}
SECTOR_NEWS = {
    "IT": r"\b(it stocks|it sector|nifty it|software (?:stocks|exports|services)|technology stocks)\b",
    "Auto": r"\b(auto stocks|auto sector|auto sales|vehicle sales|automakers|nifty auto)\b",
    "Pharma": r"\b(pharma stocks|pharma sector|nifty pharma|drugmakers|usfda|healthcare stocks)\b",
    "FMCG": r"\b(fmcg|consumer staples|packaged goods)\b",
    "Metal": r"\b(metal stocks|nifty metal|steel prices|copper prices|metal sector|iron ore)\b",
    "Energy": r"\b(energy stocks|nifty energy|oil stocks|crude oil|power stocks)\b",
    "Realty": r"\b(realty|real estate stocks|housing sales|property stocks)\b",
    "Fin Services": r"\b(financial services|nbfc|bank stocks|insurance stocks|credit growth)\b",
    "PSU Banks": r"\b(psu banks?|public sector banks?|state.run banks?|nifty psu bank)\b",
    "Infrastructure": r"\b(infrastructure stocks|infrastructure spending|capital expenditure|capex|nifty infra)\b",
    "Consumer Durables": r"\b(consumer durables|appliance makers|consumer electronics)\b",
}
RELATED_ASSETS = {
    "IT": [("INR=X", "Currency movements affect translated export earnings"), ("^GSPC", "US equity conditions provide context for overseas demand")],
    "Auto": [("BZ=F", "Fuel prices and input costs may affect demand and margins")],
    "Pharma": [("INR=X", "Exchange rates may affect export receipts")],
    "FMCG": [("BZ=F", "Energy and packaging costs matter for margins")],
    "Metal": [("DX-Y.NYB", "Dollar movements can affect dollar-priced commodities")],
    "Energy": [("BZ=F", "Crude prices affect producers and refiners differently")],
    "Realty": [("^TNX", "Global yields are financing-condition context, not Indian mortgage rates")],
    "Fin Services": [("^NSEBANK", "Bank shares provide domestic financial-sector context")],
    "PSU Banks": [("^NSEBANK", "Broader bank shares provide financial-sector context")],
    "Infrastructure": [("BZ=F", "Fuel and material costs matter for project margins")],
    "Consumer Durables": [("INR=X", "Exchange rates may affect imported components")],
    "^GSPC": [("^TNX", "Treasury yields affect discount rates"), ("DX-Y.NYB", "Dollar strength matters for translated overseas revenue")],
    "GC=F": [("^TNX", "Bond yields affect the opportunity cost of holding gold"), ("DX-Y.NYB", "The dollar affects gold's cost for overseas buyers")],
    "BZ=F": [("DX-Y.NYB", "Dollar pricing is one influence on crude demand")],
    "INR=X": [("DX-Y.NYB", "Dollar strength provides exchange-rate context"), ("BZ=F", "Crude import costs affect India's dollar demand")],
    "^TNX": [("DX-Y.NYB", "Dollar moves give context on rate expectations")],
    "DX-Y.NYB": [("^TNX", "Treasury yields provide interest-rate context")],
    "^INDIAVIX": [("^NSEI", "Equity direction offers context for option-implied volatility")],
    "^NSEBANK": [("^NSEI", "The broad benchmark helps distinguish banking from market-wide movement")],
}
_MOVE_WORD = r"\b(shares?|stock|index|nifty|sensex|rupee|gold|crude|oil|dollar|yields?|wall street)\b"
_DIRECTION = r"\b(jump\w*|surge\w*|rall\w*|rise\w*|ros[e]|gain\w*|climb\w*|advance\w*|fall\w*|fell|drop\w*|tumble\w*|slide\w*|slip\w*|declin\w*|sink\w*|plung\w*|tank\w*|spik\w*|strengthen\w*|weaken\w*|dip\w*|hit\w*|higher|lower|up|down)\b"
_EXPLICIT = r"\b(because of|due to|driven by|on account of|on (?:the back of|plans? to|(?:a |the )?(?:fundrais\w*|guidance cut|order win|rate cut|rate hike|earnings beat)|[^.;]{1,100}(?:guidance cut|order win|rate cut|rate hike|earnings beat|fundrais\w*)))\b"

def _headline_names_stock(q, a):
    # Named subject in the headline, not a ticker tag inferred from body text.
    # Guard the known parent/subsidiary collisions before accepting aliases.
    raw=str(a.get("title") or "")
    title=_movement_text(raw)
    sym=str(q.get("symbol") or "").split(".")[0]
    name=_movement_text(q.get("company_name") or "")
    name=re.sub(r"\s+(?:limited|ltd|plc|inc|corp)$","",name)
    if sym=="CYIENT" and re.search(r"\bcyient dlm\b",title): return False
    if sym=="SWANCORP" and re.search(r"\bswan defence\b",title): return False
    if name and len(name)>=4 and re.search(r"(?<!\w)"+re.escape(name)+r"(?!\w)",title): return True
    if len(sym)>=3 and sym not in {"ONE","ALL","NEW","TOP","POWER","BANK","SAIL","INDIA","IRB"}:
        return bool(re.search(r"(?<![A-Za-z0-9])"+re.escape(sym)+r"(?![A-Za-z0-9])",raw))
    return False

def _movement_window(q, a, as_of, domestic=True):
    t=stamp(a.get("published_iso")); day=q.get("quote_date")
    if not t or not day or (as_of and t>as_of): return False
    try:
        from datetime import date, time
        from zoneinfo import ZoneInfo
        dt=date.fromisoformat(day)
        if not domestic:
            # Commodity/FX/US closes differ: never imply an exact intraday ordering.
            return t.date()==dt
        india=ZoneInfo("Asia/Kolkata")
        close=datetime.combine(dt,time(15,30),india)
        earlier=[x.get("date") for x in q.get("history",[]) if isinstance(x,dict) and isinstance(x.get("date"),str) and x["date"]<day]
        start=datetime.combine(date.fromisoformat(max(earlier)),time(15,30),india) if earlier else datetime.combine(dt,time.min,india)
        return start<t<=close
    except (TypeError,ValueError):
        return False

def _company_background_window(q,a,as_of):
    """A previous development may inform expectations, but never explain today's price by itself."""
    if not a.get("company_news"): return False
    t=stamp(a.get("published_iso"))
    if not t or (as_of and t>as_of): return False
    try:
        from datetime import date, time
        from zoneinfo import ZoneInfo
        day=date.fromisoformat(q["quote_date"])
        close=datetime.combine(day,time(15,30),ZoneInfo("Asia/Kolkata"))
        return close-timedelta(days=7)<=t<=close
    except (KeyError,ValueError,TypeError): return False

def _company_impact(a):
    """Short, conditional economic mechanisms; only use those supported by words in the headline."""
    title=a.get("title","")
    if a.get("evidence_type")=="brokerage view":
        return "This is an analyst opinion or valuation view; it can influence expectations but is not a new company disclosure."
    rules=[
      (r"\b(stock split|bonus issue|ex.date|ex.dividend|record date)\b","Corporate-action dates can affect the quoted share price; verify the actual terms and price adjustment."),
      (r"\b(order win|order[s]? worth|bag\w*.*order|contract[s]?|order book|project award)\b","New orders can improve revenue visibility; execution, margins and payment terms determine financial impact."),
      (r"\b(guidance|earnings|quarterly results|financial results|net profit|revenue|operating profit|margin)\b","Results and guidance affect earnings expectations, cash generation and valuation."),
      (r"\b(fundrais\w*|capital rais\w*|rights issue|qip|preferential issue)\b","Fundraising can support growth or reduce debt, but terms and dilution matter."),
      (r"\b(acquisit\w*|merger|demerger|stake purchase|stake sale)\b","Transaction terms can change future earnings, ownership and financing needs."),
      (r"\b(credit rating|rating downgrade|rating upgrade|default|debt|loan)\b","Credit quality and borrowing terms can influence interest costs and refinancing risk."),
      (r"\b(dividend|buyback)\b","Capital returns affect cash available to the company and the distribution to shareholders."),
      (r"\b(approval|usfda|licen[cs]e|regulat\w*|penalty|litigat\w*|investigat\w*)\b","Regulatory outcomes may change operating costs, market access or business risk."),
      (r"\b(capacity|expansion|plant|production|sales|supply)\b","Operating updates can change expectations for demand, production and future revenue."),
      (r"\b(resign\w*|appoint\w*|management change|promoter|block deal|bulk deal|shareholding)\b","Management or ownership changes can affect investor expectations; the transaction details matter."),
    ]
    return next((text for rx,text in rules if re.search(rx,title,re.I)),"")

def _movement_noise(headline, kind):
    """Exclude listicles, technical screens and lifestyle stories from session explanations."""
    if re.search(r"\b(viral video|delivery partner|stock(?:s)? (?:close )?crossing|cross(?:ing|ed) (?:above|below) (?:vwap|dma)|stocks? hitting 52.week|which (?:nifty )?stock delivered|highest returns.*(?:in|for) 20\d\d|price prediction|blind spots for investors|ways investors could make money|stocks? to buy|best stock to buy|should you buy or sell)\b",headline,re.I):
        return True
    if kind!="stock" and re.search(r"\b(?:outlook|forecast|prediction|returns|investors)\b.{0,35}\b20\d\d\b",headline,re.I):
        return True
    if kind=="global" and re.search(r"\b(paper stocks|MCX gold rate|gold rate today)\b",headline,re.I):
        return True
    return False

def _move_direction(move):
    return "rose" if move>0 else "fell" if move<0 else "was unchanged"

def movement(q, bench, articles, peers=None, *, kind="stock", members=None, market=None, as_of=None):
    move=q.get("change_pct"); day=q.get("quote_date"); label=q.get("label","Security"); symbol=q.get("symbol")
    market=market or {}; members=members or []
    facts=[f"{label} { _move_direction(move) } {abs(move):.2f}% in the quoted session." if move else f"{label} was unchanged in the quoted session."] if num(move) else ["Price change unavailable."]
    relative=None; contexts=[]
    if bench and day and bench.get("quote_date")==day and num(move) and num(bench.get("change_pct")) and symbol!=bench.get("symbol"):
        relative=round(move-bench["change_pct"],2)
        facts.append(f"Nifty 50 {pct(bench['change_pct'])}; relative move {relative:+.2f} percentage points.")
    if kind=="stock" and peers and num(move):
        pm=median(peers); delta=move-pm
        facts.append(f"Mapped peer median {pct(pm)} ({len(peers)} other same-date quotes).")
        if abs(delta)>=1:
            contexts.append(f"{label} {'outpaced' if delta>0 else 'lagged'} its industry peers by {abs(delta):.2f} percentage points, suggesting stock-specific strength or weakness beyond the group.")
        elif abs(pm)>=.15 and move*pm>0:
            contexts.append(f"The move broadly followed its industry peers (median {pct(pm)}), consistent with sector-wide buying or selling.")
        else:
            contexts.append(f"Industry peers had a median move of {pct(pm)}; the stock traded close to that group.")
    if num(relative) and kind=="stock":
        if abs(relative)>=1:
            contexts.append(f"It {'outperformed' if relative>0 else 'underperformed'} Nifty 50 by {abs(relative):.2f} percentage points.")
        elif not contexts and num(move):
            contexts.append(f"The move broadly tracked Nifty 50 ({pct(bench['change_pct'])}); broad-market conditions are a plausible influence.")
    if members and kind in {"sector","index"}:
        same=[x for x in members if day and x.get("quote_date")==day and num(x.get("change_pct"))]
        if same:
            up=sum(x["change_pct"]>0 for x in same); down=sum(x["change_pct"]<0 for x in same)
            pm=median(x["change_pct"] for x in same)
            facts.append(f"Mapped shares: {up} rose, {down} fell, {len(same)-up-down} flat; median {pct(pm)}.")
            contexts.append(f"Participation was {'broadly positive' if up>down else 'broadly negative' if down>up else 'mixed'}: {up} of {len(same)} mapped shares rose and {down} fell.")
            if kind=="sector" and len(same)>=2:
                high=max(same,key=lambda x:x["change_pct"]); low=min(same,key=lambda x:x["change_pct"])
                facts.append(f"Strongest mapped share: {high['label']} {pct(high['change_pct'])}; weakest: {low['label']} {pct(low['change_pct'])}.")
                contexts.append(f"{high['label']} ({pct(high['change_pct'])}) led the mapped group; {low['label']} ({pct(low['change_pct'])}) trailed.")
            if abs(pm)>=.25 and num(move) and pm*move<0:
                contexts.append("Index direction diverged from the median share, indicating uneven performance; constituent weights are unavailable.")
    if kind=="index" and symbol in {"^NSEI","^BSESN"}:
        sectors=sorted([x for x in market.values() if x.get("label") in SECTOR_PATTERNS and x.get("quote_date")==day and num(x.get("change_pct"))],key=lambda x:x["change_pct"])
        if len(sectors)>=2:
            contexts.append(f"Sector leadership: {sectors[-1]['label']} ({pct(sectors[-1]['change_pct'])}); {sectors[0]['label']} ({pct(sectors[0]['change_pct'])}) was weakest.")
    if num(relative) and kind=="sector":
        contexts.append(f"The sector {'beat' if relative>0 else 'lagged' if relative<0 else 'matched'} Nifty by {abs(relative):.2f} percentage points.")
    if num(q.get("vol_ratio")):
        facts.append(f"Volume {q['vol_ratio']:.2f}× its recent average (intraday volume may be incomplete).")
        if q["vol_ratio"]>=1.5: contexts.append(f"Volume was {q['vol_ratio']:.1f}× normal, indicating unusually active trading.")
    if isinstance(q.get("above_50dma"),bool):
        facts.append("Price is "+("above" if q["above_50dma"] else "below")+" its 50-session moving average.")
    if num(q.get("week_pct")) and num(move):
        w=q["week_pct"]
        if abs(w)>=.5:
            facts.append(f"One-week return {pct(w)}.")
            if not contexts: contexts.append(f"The session {'extended' if move*w>0 else 'interrupted'} the weekly trend ({pct(w)}).")
    # Attach cross-asset readings with their quote dates, never a claim of synchronous causation.
    group=label if kind=="sector" else symbol
    if kind=="stock":
        group=next((s for s in ("IT","Auto","Pharma","FMCG","Metal","Energy","Realty","Fin Services","Infrastructure","Consumer Durables") if belongs(q,s)),None)
    if kind=="stock" and group:
        secq=next((x for x in market.values() if x.get("label")==group and x.get("quote_date")==day and num(x.get("change_pct"))),None)
        if secq: facts.append(f"{group} index {pct(secq['change_pct'])} on the same quote date.")
    for related, mechanism in RELATED_ASSETS.get(group,[])[:2]:
        x=market.get(related)
        if x and x.get("quote_date") and num(x.get("change_pct")) and (not day or x["quote_date"]<=day):
            facts.append(f"{x.get('label',related)} {pct(x['change_pct'])} ({x['quote_date']}). {mechanism}.")
            if kind in {"global","sector"} or symbol=="^INDIAVIX":
                contexts.insert(0 if kind!="sector" else min(1,len(contexts)),f"{x.get('label',related)} moved {pct(x['change_pct'])} ({x['quote_date']}); {mechanism[0].lower()+mechanism[1:]}.")
    # A tagged headline is supporting news only; explicit attribution requires the publisher's
    # own price-and-catalyst wording and an unambiguous instrument scope.
    candidates=[]
    pattern=SECTOR_NEWS.get(label) if kind=="sector" else MOVEMENT_TOPICS.get(symbol)
    relevant_members=sorted([x for x in members if x.get("quote_date")==day and num(x.get("change_pct"))],key=lambda x:abs(x["change_pct"]),reverse=True)[:5] if kind=="sector" else []
    for a in articles:
        headline=str(a.get("title") or "")
        if not headline or not str(a.get("link") or "").startswith("https://") or _movement_noise(headline,kind): continue
        tagged=any(t.get("symbol")==symbol for t in a.get("tickers",[]) if isinstance(t,dict))
        if kind=="stock" and a.get("company_news") and not tagged: continue
        topic=re.search(pattern,headline,re.I) if pattern else None
        direct=_headline_names_stock(q,a) if kind=="stock" else bool(topic and topic.start()<40)
        if kind!="stock":
            # Exclude forecasts, tips, local retail gold quotes and unrelated digital-rupee headlines.
            if re.search(r"\b(outlook for 20\d\d|forecast for 20\d\d|stocks? to (?:buy|watch)|price target|e.rupee|digital rupee)\b",headline,re.I):
                direct=False
            if symbol=="GC=F" and re.search(r"\b(gold rate in|Delhi|Mumbai|Kolkata|Chennai|Bengaluru|jewellery)\b",headline,re.I):
                direct=False
            if symbol in {"^NSEI","^BSESN","^NSEBANK"} and topic and re.search(r"\b(?:stock|shares?)\b",headline[:topic.start()],re.I):
                direct=False
            if symbol=="^NSEBANK" and re.search(r"^[^:]{0,30}\bbank shares?\b",headline,re.I) and not re.search(r"\b(?:bank nifty|nifty bank|banking stocks|banks)\b",headline,re.I):
                direct=False
        # Legacy synthetic rows without names still accept tagged mentions, not causal attribution.
        member_report=bool(kind=="sector" and any(_headline_names_stock(x,a) for x in relevant_members))
        if not direct and not member_report and not (kind=="stock" and tagged and not q.get("company_name")): continue
        same_session=_movement_window(q,a,as_of,kind!="global")
        if not same_session and not (kind=="stock" and tagged and _company_background_window(q,a,as_of)): continue
        scoped=kind=="stock" or bool(pattern and re.search(pattern,headline,re.I) and re.search(pattern,headline,re.I).start()<30)
        explicit=bool(same_session and not a.get("primary_source") and a.get("evidence_type")!="brokerage view" and direct and scoped and re.search(_MOVE_WORD,headline,re.I) and re.search(_DIRECTION,headline,re.I) and re.search(_EXPLICIT,headline,re.I))
        if explicit and num(move):
            # A headline about the opposite direction is context, not an explanation of this snapshot.
            down=bool(re.search(r"\b(fall\w*|fell|drop\w*|tumble\w*|slide\w*|slip\w*|declin\w*|sink\w*|plung\w*|tank\w*|dip\w*)\b",headline,re.I))
            up=bool(re.search(r"\b(jump\w*|surge\w*|rall\w*|rise\w*|rose|gain\w*|climb\w*|advance\w*|spik\w*)\b",headline,re.I))
            explicit=bool(move>0 and up and not down or move<0 and down and not up)
        candidates.append((same_session,explicit,direct,bool(a.get("primary_source")),stamp(a["published_iso"]),a))
    candidates.sort(key=lambda x:(x[0],x[1],x[2],x[3],x[4]),reverse=True)
    evidence=[]; seen=set()
    for same_session,explicit,direct,_,_,a in candidates:
        k=story_key(a)
        if k in seen: continue
        seen.add(k)
        context=("Publisher-attributed catalyst" if explicit else
                 "Same-session exchange disclosure" if same_session and a.get("primary_source") else
                 "Same-session brokerage view" if same_session and a.get("evidence_type")=="brokerage view" else
                 "Earlier brokerage view" if not same_session and a.get("evidence_type")=="brokerage view" else
                 "Related session report" if same_session and direct else
                 "Mapped company report" if same_session else
                 "Earlier exchange disclosure" if a.get("primary_source") else "Earlier company report")
        evidence.append({"title":a["title"],"source":a.get("source"),"link":a.get("link"),"published_iso":a.get("published_iso"),
                         "context":context,"same_session":same_session,"primary_source":bool(a.get("primary_source")),
                         "impact":_company_impact(a) if kind=="stock" or (kind=="sector" and not direct) else "",
                         "reported_context":fact_sentence(a.get("summary")) or a["title"]})
        if len(evidence)>=3: break
    attributed=bool(evidence and evidence[0]["context"]=="Publisher-attributed catalyst")
    headline=re.sub(r"^(?:video|watch|explained)\s*\|\s*","",evidence[0]["title"],flags=re.I).strip().rstrip(".!?") if evidence else ""
    same_session_evidence=bool(evidence and evidence[0]["same_session"])
    primary=bool(evidence and evidence[0]["primary_source"])
    if attributed:
        lead=f"{evidence[0]['source']} reports: {headline}."
    elif same_session_evidence:
        lead=f"{'Exchange filing' if primary else 'Session news'} ({evidence[0]['source']}): {headline}."
    elif evidence:
        lead=f"Earlier {'exchange filing' if primary else 'company news'} ({evidence[0]['published_iso'][:10]}, {evidence[0]['source']}): {headline}."
    else:
        lead=""
    impact=evidence[0].get("impact","") if evidence else ""
    summary=" ".join([v for v in [lead,impact,*contexts[:1 if impact else 2]] if v])
    if not summary:
        # Every available quote still gets a specific reading without fictional causal news.
        summary=f"{label} {'was flat' if move==0 else 'rose '+pct(move) if num(move) and move>0 else 'fell '+f"{abs(move):.2f}%" if num(move) else 'has no usable daily return'}; no aligned benchmark, peer or relevant session headline is available."
    
    return {"quote_date":day,"observations":facts,"relative_pp":relative,"evidence":evidence,
            "status":"Publisher-attributed catalyst" if attributed else "Exchange disclosure; causation unverified" if same_session_evidence and primary else "Related session news; causation unverified" if same_session_evidence else "Earlier company development · not today’s verified cause" if evidence else "Trading context · no matched session report" if contexts else "Limited session evidence",
            "summary":summary,"interpretation":summary,
            "watch":"Check subsequent disclosures, earnings and whether the relative move persists." if kind=="stock" else "Monitor the next session, relevant releases and whether the observed relationships persist."}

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

def enrich_snapshot(d,previous=None,movement_candidates=None):
    now=stamp(d["updated_at"]); articles=d.get("articles",[]); stocks=list(d.get("stock_quotes",{}).values())
    for a in articles: a["analysis"]=story_analysis(a)
    bench=next((x for x in d.get("indices",[]) if x.get("symbol")=="^NSEI"),None)
    # Retain the wider RSS collection for per-instrument evidence without enlarging the main news feed.
    pool=list(articles)
    def pool_key(a):
        return (a.get("link"),story_key(a),tuple(sorted(t.get("symbol","") for t in a.get("tickers",[]) if isinstance(t,dict))),bool(a.get("company_news")))
    known={pool_key(a) for a in pool}
    for a in movement_candidates or []:
        k=pool_key(a)
        if k not in known:
            pool.append(a); known.add(k)
    india=d.get("indices",[]); global_quotes=d.get("indices_global",[]); sector_quotes=d.get("sectors",[])
    market={q.get("symbol"):q for q in india+global_quotes+sector_quotes}
    peer_groups={}
    for q in stocks:
        if q.get("sector") not in (None,"","Unclassified") and num(q.get("change_pct")):
            peer_groups.setdefault((q.get("sector"),q.get("quote_date")),[]).append(q)
    for q in stocks:
        peers=[x["change_pct"] for x in peer_groups.get((q.get("sector"),q.get("quote_date")),[]) if x.get("symbol")!=q.get("symbol")]
        q["movement_analysis"]=movement(q,bench,pool,peers if len(peers)>=3 else None,market=market,as_of=now)
    for q in sector_quotes:
        mapped=[x for x in stocks if belongs(x,q["label"])]
        q["movement_analysis"]=movement(q,bench,pool,kind="sector",members=mapped,market=market,as_of=now)
    for q in india:
        mapped=[x for x in stocks if belongs(x,"Banking")] if q.get("symbol")=="^NSEBANK" else stocks if q.get("symbol") in {"^NSEI","^BSESN"} else []
        q["movement_analysis"]=movement(q,bench,pool,kind="index",members=mapped,market=market,as_of=now)
    for q in global_quotes:
        q["movement_analysis"]=movement(q,None,pool,kind="global",market=market,as_of=now)
    # Some top-mover dictionaries are copies in archived snapshots.
    for key in ("top_gainers","top_losers"):
        for q in d.get(key,[]):
            if q.get("symbol") in d.get("stock_quotes",{}):
                q["movement_analysis"]=d["stock_quotes"][q["symbol"]]["movement_analysis"]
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
                      "source_coverage":dict(coverage),"movement_coverage":len(stocks),"movement_scope":{"stocks":len(stocks),"sectors":len(sector_quotes),"indices":len(india)+len(global_quotes)},"prior_outlook_review":outlook_review(d,previous),
                      "methodology":"Weighted descriptive evidence; missing factors omitted and weights renormalised only at >=60% coverage. Mapped industry peers are not official sector-index constituents. No historical valuation baseline or return forecast. Sentiment and associations are not verified causation.",
                      "top_stories":[{"title":a["title"],"source":a.get("source"),"link":a.get("link"),"analysis":a["analysis"]} for a in articles[:5]]}
    return d


