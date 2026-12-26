"""Bounded, explainable news discovery and ranking. A coverage count is not popularity."""
import re
from collections import Counter
from datetime import timedelta
from urllib.parse import urlsplit
from intelligence import recent, stamp, publisher

ADDITIONAL_FEEDS = [
    {"name":"ET Economy","category":"Economy","url":"https://economictimes.indiatimes.com/news/economy/rssfeeds/1373380680.cms","links_only":True},
    {"name":"Mint Companies","category":"Companies","url":"https://www.livemint.com/rss/companies","links_only":True},
    {"name":"Mint Industry","category":"Industry","url":"https://www.livemint.com/rss/industry","links_only":True},
    {"name":"BS Economy","category":"Economy","url":"https://www.business-standard.com/rss/economy-102.rss","links_only":True},
    {"name":"BS Companies","category":"Companies","url":"https://www.business-standard.com/rss/companies-101.rss","links_only":True},
    {"name":"BusinessLine","category":"Business","url":"https://www.thehindubusinessline.com/feeder/default.rss","links_only":True,"filter":True},
    {"name":"PIB","category":"Policy","url":"https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=1","links_only":True,"filter":True,"primary":True},
    {"name":"Federal Reserve","category":"Global policy","url":"https://www.federalreserve.gov/feeds/press_monetary.xml","links_only":True,"primary":True},
]
PARENTS={"ET Economy":"Economic Times","Mint Companies":"LiveMint Markets","Mint Industry":"LiveMint Markets","BS Economy":"Business Standard","BS Companies":"Business Standard"}
def group(a): return PARENTS.get(a.get("source"),publisher(a))
TOPICS=[
 ("Policy & economy",r"\b(rbi|sebi|fomc|federal reserve|repo|inflation|gdp|gst collection|budget|tariff|trade deal|fiscal deficit|pmi|interest rate|rate cut|rate hike|monetary policy|policy decision|tax reform)\b",5),
 ("Earnings & balance sheet",r"\b(earnings|net profit|revenue|quarterly results|results|operating profit|losses|margin|guidance|default|debt restructuring)\b",4),
 ("Business & corporate actions",r"\b(acqui\w+|merger|order win|contract|capex|investment|fundrais\w*|raise capital|buyback|dividend|bonus issue|stock split|bankruptcy|insolvency|capacity|expansion|stake sale|credit rating)\b",4),
 ("Global & commodities",r"\b(crude|brent|gold|oil|rupee|dollar|bond yield|wall street|global market|trade war|exports|imports|commodity|opec)\b",3),
 ("IPO & capital markets",r"\b(ipo|public offer|listing|subscription|qip|rights issue|securities|exchange filing)\b",3),
 ("Market movement",r"\b(nifty|sensex|shares|stock market|market breadth|equities|sector|stocks|market rally|market crash)\b",2),
]
NOISE=re.compile(r"\b(buy or sell|stocks to buy|stock picks|target price|multibagger|intraday tips|technical picks|astrology|horoscope|top \d+ stocks|stocks in focus|stocks to watch)\b",re.I)
RELEVANT=re.compile("|".join(rx for _,rx,_ in TOPICS),re.I)
STOP=set("the a of for to and in on with as is are at from by says after amid its will it this that up down today stock stocks shares market markets india indian".split())
def tokens(a):return set(re.findall(r"[a-z0-9]+",a.get("title","").lower()))-STOP
def same(a,b):
    if a.get("link") and a.get("link")==b.get("link"):return True
    if re.sub(r"[^a-z0-9]+"," ",a.get("title","").lower()).strip()==re.sub(r"[^a-z0-9]+"," ",b.get("title","").lower()).strip():return True
    x,y=tokens(a),tokens(b)
    tx={t.get("symbol") for t in a.get("tickers",[]) if t.get("symbol")}; ty={t.get("symbol") for t in b.get("tickers",[]) if t.get("symbol")}
    if tx and ty and tx.isdisjoint(ty):return False
    return len(x&y)>=4 and len(x&y)/max(1,len(x|y))>=.71
def classify(a,now):
    title=a.get("title",""); match=next(((n,w) for n,rx,w in TOPICS if re.search(rx,title,re.I)),("Other",1))
    ts=stamp(a.get("published_iso")); age=max(0,(now-ts).total_seconds()/3600) if ts else 100
    fresh=3 if age<=8 else 2 if age<=24 else 1 if age<=48 else 0
    primary=bool(a.get("primary_source") or a.get("source") in ("Federal Reserve","PIB","RBI releases","RBI notifications","SEBI"))
    penalty=5 if NOISE.search(title) else 0
    score=match[1]*3+fresh+(2 if a.get("tickers") else 0)+(3 if primary else 0)-penalty
    score+=min(3,max(0,int(a.get("impact_score",2) or 2)-2))
    return {"topic":match[0],"score":score,"age_hours":round(age,1),"primary":primary,"editorial_signal":"Material development" if match[1]>=4 and not penalty else "Market context" if match[1]>=2 and not penalty else "Lower priority"}
def select(articles,now,limit=60):
    rows=[]
    for item in articles:
        if not item.get("title") or not recent(item,now) or not str(item.get("link","")).startswith("https://"):continue
        a=dict(item);a["news_rank"]=classify(a,now);a["related_sources"]=list(a.get("related_sources") or [])
        rows.append(a)
    rows.sort(key=lambda a:(a["news_rank"]["score"],a["published_iso"]),reverse=True)
    unique=[]
    for a in rows:
        match=next((b for b in unique if same(a,b)),None)
        if match is None:unique.append(a)
        else:
            links={r.get("link") for r in match["related_sources"]}|{match.get("link")}
            for r in [a]+a["related_sources"]:
                if r.get("link") not in links:
                    match["related_sources"].append({k:r.get(k) for k in ("source","title","link","published_iso")});links.add(r.get("link"))
    for a in unique:
        n=len({group(a)}|{group(r) for r in a["related_sources"]})
        a["news_rank"]["publishers"]=n;a["news_rank"]["score"]+=min(4,(n-1)*2)
    unique.sort(key=lambda a:(a["news_rank"]["score"],a["published_iso"]),reverse=True)
    out=[]; counts=Counter(); topics=Counter()
    def add(a):
        if len(out)<limit and a not in out:out.append(a);counts[group(a)]+=1;topics[a["news_rank"]["topic"]]+=1
    # First satisfy distinct material topics; then publisher diversity, then fill.
    for t,_,_ in TOPICS:
        for a in [x for x in unique if x["news_rank"]["topic"]==t and x["news_rank"]["score"]>=8][:2]:add(a)
    groups={group(a) for a in unique}
    for g in sorted(groups):
        for a in [x for x in unique if group(x)==g and x["news_rank"]["score"]>=6][:2]:add(a)
    cap=max(4,limit//max(2,len(groups))*2)
    for a in unique:
        if counts[group(a)]<cap and topics[a["news_rank"]["topic"]]<max(10,limit//3):add(a)
    for a in unique:add(a)
    return sorted(out,key=lambda a:(a["news_rank"]["score"],a["published_iso"]),reverse=True)
