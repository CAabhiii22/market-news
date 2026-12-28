"""Budgeted, public-RSS company discovery. No article scraping or paid API.
The cache is only a dated evidence pool; it never changes quote freshness.
"""
import calendar
import html
import json
import math
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from threading import Event, Lock
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

from intelligence import stamp, _headline_names_stock, _movement_text

CACHE = Path("data/company_news_cache.json")
PUBLISHERS = {
    "reuters.com": "Reuters", "bloomberg.com": "Bloomberg",
    "business-standard.com": "Business Standard",
    "thehindubusinessline.com": "BusinessLine", "livemint.com": "LiveMint Markets",
    "economictimes.indiatimes.com": "Economic Times", "m.economictimes.com": "Economic Times",
    "moneycontrol.com": "Moneycontrol", "cnbctv18.com": "CNBC-TV18",
    "financialexpress.com": "Financial Express", "ndtvprofit.com": "NDTV Profit",
    "thehindu.com": "The Hindu", "indianexpress.com": "Indian Express",
    "ptinews.com": "Press Trust of India", "bqprime.com": "NDTV Profit",
}
OFFICIAL = [
    ("NSE announcements", "https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml", "nseindia.com"),
    ("NSE financial results", "https://nsearchives.nseindia.com/content/RSS/Financial_Results.xml", "nseindia.com"),
    ("NSE corporate actions", "https://nsearchives.nseindia.com/content/RSS/Corporate_action.xml", "nseindia.com"),
    ("BSE announcements", "https://beta.bseindia.com/data/xml/announcements.xml", "bseindia.com"),
]
MATERIAL = re.compile(r"\b(earnings|quarterly results|financial results|net profit|profit|loss(?:es)?|revenue|guidance|margin[s]?|sales|order(?:s| book| win)?|contract[s]?|project[s]?|acquisit\w*|merger|demerger|stake|fundrais\w*|capital rais\w*|rights issue|qip|dividend|bonus|split|buyback|rating (?:upgrade|downgrade)|credit rating|default|debt|capacity|expansion|plant|regulatory|approval|usfda|licen[cs]e|penalty|fine|investigat\w*|litigat\w*|insolvency|resign\w*|appoint\w*|management change|promoter|block deal|bulk deal|shareholding|production|supply|tariff|price hike|price cut|recall|operat\w* update)\b",re.I)
ROUTINE = re.compile(r"\b(trading window closure|closure of trading window|investor grievances|investor complaints|compliance certificate|share transfer certificate|newspaper publication|loss of share certificate|duplicate share certificate|reconciliation of share capital|postal ballot notice|annual general meeting notice)\b",re.I)
STATIC_PAGE = re.compile(r"\b(find .{0,55}earnings result|share price history|stock price history|historical share prices|quarterly results calendar|financial results calendar|stock overview|company profile|share price chart|how to buy shares|stock price live)\b",re.I)
BROKER_VIEW = re.compile(r"\b(brokerage|initiates? coverage|target price|price target|sees .* upside|stock recommendation|buy rating|sell rating)\b",re.I)
NOISE = re.compile(r"\b(share price today|live updates|stocks to buy|intraday tips|price target|target price|multibagger|technical picks|stock picks|stocks to watch)\b",re.I)

def host_allowed(url, root):
    try:
        u=urlsplit(str(url)); h=(u.hostname or "").lower()
        return u.scheme=="https" and not u.username and not u.password and (h==root or h.endswith("."+root))
    except ValueError:
        return False

def source_name(url):
    return next((name for domain,name in PUBLISHERS.items() if host_allowed(url,domain)),None)

def plain(text, limit=300):
    return " ".join(html.unescape(re.sub(r"<[^>]*>"," ",str(text or ""))).split())[:limit]

def published(entry):
    try:
        p=entry.get("published_parsed") or entry.get("updated_parsed")
        return datetime.fromtimestamp(calendar.timegm(p),timezone.utc) if p else stamp(entry.get("published") or entry.get("updated"))
    except (ValueError,TypeError,OverflowError):
        return None

def clean_company(q):
    name=plain(q.get("company_name"),130)
    name=re.sub(r"\s+(?:limited|ltd\.?|plc|inc\.?|corp\.?)$","",name,flags=re.I).strip()
    return name if len(name)>=4 else str(q.get("label") or q.get("symbol","")).split(".")[0]

# Search the complete tracked universe in small groups. More specific follow-up
# requests rotate across uncovered companies, prioritizing names least recently searched.
def search_url(quotes):
    phrases=[]
    for q in quotes:
        name=clean_company(q).replace('"'," ").strip()
        if name: phrases.append('"'+name+'"')
    if len(quotes)==1 and phrases:
        ticker=str(quotes[0].get("label") or "").strip()
        if re.fullmatch(r"[A-Z0-9&-]{3,20}",ticker) and ticker not in {"ONE","ALL","NEW","TOP","POWER","BANK","INDIA","SAIL","IRB"} and ticker.lower()!=clean_company(quotes[0]).lower():
            phrases.extend(['"'+ticker+' shares"','"'+ticker+' stock"'])
    query=("("+" OR ".join(phrases)+")" if len(phrases)>1 else (phrases[0] if phrases else ""))+" when:7d"
    return "https://news.google.com/rss/search?"+urlencode({"q":query,"hl":"en-IN","gl":"IN","ceid":"IN:en"})

def match_quotes(title, quotes, universe=None):
    a={"title":title}
    hits=[q for q in quotes if _headline_names_stock(q,a)]
    if hits and universe is not None:
        matched={q["symbol"] for q in hits}
        hits.extend(q for q in universe if q["symbol"] not in matched and _headline_names_stock(q,a))
    # A shorter named parent cannot inherit a longer, distinct listed entity's headline.
    names={q["symbol"]:_movement_text(clean_company(q)) for q in hits}
    allowed={q["symbol"] for q in quotes}
    return [q for q in hits if q["symbol"] in allowed and not any(names[q["symbol"]] and names[q["symbol"]]!=n and
                 re.search(r"(?<!\w)"+re.escape(names[q["symbol"]])+r"(?!\w)",n)
                 for k,n in names.items() if k!=q["symbol"])]

def parse_media(entries, group, now, universe=None):
    found=[]
    for e in list(entries)[:100]:
        src=e.get("source") or {}
        if not isinstance(src,dict): continue
        source=source_name(src.get("href",""))
        t=published(e); link=e.get("link","")
        if not source or not t or not now-timedelta(days=7)<=t<=now: continue
        if not (host_allowed(link,"news.google.com") or source_name(link)==source): continue
        title=plain(e.get("title"),380)
        suffix=plain(src.get("title"))
        if suffix and title.lower().endswith(" - "+suffix.lower()):
            title=title[:-(len(suffix)+3)].strip()
        if not title or not MATERIAL.search(title) or ROUTINE.search(title) or STATIC_PAGE.search(title): continue
        # Reject generic tip lists and price-target articles without a concrete corporate development.
        if NOISE.search(title) and not re.search(r"\b(earnings|results|profit|revenue|order win|contract|acquisition|merger|dividend|buyback|fundrais\w*|guidance)\b",title,re.I): continue
        for q in match_quotes(title,group,universe):
            found.append({"title":title,"summary":"","link":link,"source":source,"published_iso":t.isoformat(),
                          "tickers":[{"symbol":q["symbol"],"label":q.get("label",q["symbol"])}],
                          "company_news":True,"evidence_type":"brokerage view" if BROKER_VIEW.search(title) else "publisher report","publisher_url":src.get("href")})
    return found

def parse_official(entries, quotes, now, source, domain):
    found=[]
    for e in list(entries)[:1500]:
        t=published(e); link=e.get("link","")
        if isinstance(link,str) and link.startswith("http://"): link="https://"+link[7:]
        if not t or not now-timedelta(days=7)<=t<=now or not host_allowed(link,domain): continue
        title=plain(e.get("title"),220); summary=plain(e.get("summary") or e.get("description"),260)
        if not title or ROUTINE.search(title+" "+summary): continue
        if not MATERIAL.search(title+" "+summary) and source!="NSE financial results": continue
        for q in match_quotes(title,quotes):
            # The exchange feed often uses the company name as the headline.
            label=title
            if summary and _movement_text(summary)!=_movement_text(title):
                label=title+" — "+summary
            elif source=="NSE financial results":
                label=title+" — financial results filing"
            found.append({"title":label[:400],"summary":"","link":link,"source":source,"published_iso":t.isoformat(),
                          "tickers":[{"symbol":q["symbol"],"label":q.get("label",q["symbol"])}],
                          "company_news":True,"primary_source":True,"evidence_type":"exchange disclosure"})
    return found

def read_feed(url):
    # Read the documented RSS endpoint only; do not request linked filings/articles.
    import feedparser
    with urlopen(Request(url,headers={"User-Agent":"AA-Advisory-Markets RSS reader","Accept":"application/rss+xml, application/xml, text/xml"}),timeout=9) as r:
        raw=r.read(3_000_001)
    if len(raw)>3_000_000: raise ValueError("Oversized feed")
    parsed=feedparser.parse(raw)
    if not parsed.get("version") and not parsed.entries: raise ValueError("Not an RSS/Atom feed")
    return parsed.entries

def _load_cache(path):
    try:
        value=json.loads(path.read_text(encoding="utf-8"))
        return value if isinstance(value,dict) else {}
    except (OSError,ValueError): return {}

def _write_cache(path, payload):
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_name(path.name+".tmp")
    tmp.write_text(json.dumps(payload,ensure_ascii=False,separators=(",",":"),allow_nan=False),encoding="utf-8")
    os.replace(tmp,path)

def _valid(a,now):
    t=stamp(a.get("published_iso")) if isinstance(a,dict) else None
    return t is not None and now-timedelta(days=7)<=t<=now

def collect_company_news(stock_quotes, now, cache_path=CACHE, fetch=read_feed,
                         batch_size=7, max_group_requests=80, max_individual_requests=96, time_budget=180, defer_until=None):
    """Return evidence plus transparent coverage diagnostics. Failure never stops the price refresh."""
    quotes=sorted(stock_quotes.values(),key=lambda q:q["symbol"])
    symbols={q["symbol"]:q for q in quotes}
    old=_load_cache(cache_path)
    cached=old.get("items",{}) if isinstance(old.get("items"),dict) else {}
    items={sym:[a for a in (cached.get(sym,[]) if isinstance(cached.get(sym,[]),list) else []) if _valid(a,now) and not STATIC_PAGE.search(a.get("title",""))] for sym in symbols}
    for rows in items.values():
        for a in rows:
            if not a.get("primary_source") and BROKER_VIEW.search(a.get("title","")):
                a["evidence_type"]="brokerage view"
    group_checked=old.get("group_checked",{}) if isinstance(old.get("group_checked"),dict) else {}
    individual_checked=old.get("individual_checked",{}) if isinstance(old.get("individual_checked"),dict) else {}
    individual_checked={s:t for s,t in individual_checked.items() if s in symbols and stamp(t)}
    group_checked={s:t for s,t in group_checked.items() if stamp(t) and now-timedelta(days=2)<=stamp(t)<=now}
    start=time.monotonic(); stop=Event(); pace_lock=Lock(); next_request=[0.0]
    cooldown=max([x for x in (stamp(old.get("search_block_until")),defer_until) if x is not None],default=None)
    if cooldown and now<cooldown: stop.set()
    stats={"universe":len(quotes),"group_requests":0,"individual_requests":0,"successful_requests":0,
           "failed_requests":0,"rate_limited":False,"cooldown_active":bool(cooldown and now<cooldown),"searched_symbols":0,"targeted_symbols":0,
           "official_feeds":[],"publishers":{}}
    searched=set(); targeted=set()

    def merge(rows):
        for a in rows:
            sym=a["tickers"][0]["symbol"]
            if sym not in items: continue
            # Dedupe same title or link; prefer explicit official disclosures when duplicates occur.
            key=_movement_text(a["title"])
            row=items[sym]
            if any(_movement_text(x.get("title"))==key for x in row): continue
            row.append(a)
            row.sort(key=lambda x:(bool(x.get("primary_source")),x.get("published_iso","")),reverse=True)
            # Keep recent media and official evidence independently to avoid crowd-out.
            official=[x for x in row if x.get("primary_source")][:4]
            reports=[x for x in row if not x.get("primary_source")][:6]
            items[sym]=official+reports

    # Exchange RSS is a small, independent request set even when the news search is rate limited.
    for name,url,domain in OFFICIAL:
        if time.monotonic()-start>=time_budget: break
        try:
            entries=fetch(url)
            rows=parse_official(entries,quotes,now,name,domain);merge(rows)
            stats["official_feeds"].append({"name":name,"ok":True,"count":len(rows),"entries":len(entries)})
        except Exception as exc:
            stats["official_feeds"].append({"name":name,"ok":False,"count":0,"error":type(exc).__name__})

    def worker(group):
        if stop.is_set() or time.monotonic()-start>=time_budget: return "skipped",group,[]
        # Limit start rate globally; stop rather than retry if the provider refuses access.
        with pace_lock:
            delay=max(0,next_request[0]-time.monotonic())
            if delay: time.sleep(delay)
            if stop.is_set() or time.monotonic()-start>=time_budget: return "skipped",group,[]
            next_request[0]=time.monotonic()+.30
        try:
            return "ok",group,parse_media(fetch(search_url(group)),group,now,quotes)
        except HTTPError as exc:
            if exc.code in (403,429):
                stop.set();return "limited",group,[]
            return "failed",group,[]
        except Exception:
            return "failed",group,[]

    def run(groups,individual=False):
        if not groups: return
        with ThreadPoolExecutor(max_workers=4) as pool:
            for status,group,rows in pool.map(worker,groups):
                if status=="skipped": continue
                key="individual_requests" if individual else "group_requests"
                stats[key]+=1
                syms=[q["symbol"] for q in group]
                if individual:
                    targeted.update(syms)
                    for sym in syms: individual_checked[sym]=now.isoformat()
                if status=="ok":
                    stats["successful_requests"]+=1;searched.update(syms);merge(rows)
                    if not individual:
                        group_checked["|".join(syms)]=now.isoformat()
                else:
                    stats["failed_requests"]+=1
                    if status=="limited": stats["rate_limited"]=True

    groups=[]
    for i in range(0,len(quotes),batch_size):
        group=quotes[i:i+batch_size]; key="|".join(q["symbol"] for q in group)
        ts=stamp(group_checked.get(key))
        if ts and timedelta(0)<=now-ts<timedelta(hours=4):
            searched.update(q["symbol"] for q in group)
        else: groups.append(group)
    groups.sort(key=lambda group:stamp(group_checked.get("|".join(q["symbol"] for q in group))) or datetime.min.replace(tzinfo=timezone.utc))
    run(groups[:max_group_requests])
    # Target the least recently individually searched uncovered companies first;
    # material price moves break ties. A fresh same-day item does not need a second query.
    def uncovered(q):
        from intelligence import _movement_window
        return not any(_movement_window(q,a,now) for a in items[q["symbol"]])
    if not stop.is_set() and time.monotonic()-start<time_budget:
        remaining=[q for q in quotes if uncovered(q)]
        remaining.sort(key=lambda q:(stamp(individual_checked.get(q["symbol"])) or datetime.min.replace(tzinfo=timezone.utc),
                                     -abs(q.get("change_pct") or 0)))
        remaining_budget=max(0,112-stats["group_requests"])
        run([[q] for q in remaining[:min(max_individual_requests,remaining_budget)]],individual=True)
    stats.update({"searched_symbols":len(searched),"targeted_symbols":len(targeted),
                  "companies_with_reports":sum(bool(v) for v in items.values()),
                  "companies_with_exchange_filings":sum(any(a.get("primary_source") for a in v) for v in items.values()),
                  "items":sum(len(v) for v in items.values()),"elapsed_seconds":round(time.monotonic()-start,1)})
    for rows in items.values():
        for a in rows: stats["publishers"][a["source"]]=stats["publishers"].get(a["source"],0)+1
    if stats["rate_limited"]: cooldown=now+timedelta(minutes=60)
    try:
        _write_cache(cache_path,{"items":items,"group_checked":group_checked,"individual_checked":individual_checked,"as_of":now.isoformat(),"search_block_until":cooldown.isoformat() if cooldown else None})
    except OSError:
        stats["cache_error"]=True
    return [a for rows in items.values() for a in rows],stats
