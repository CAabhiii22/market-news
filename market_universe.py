"""Nifty constituent discovery, batched history retrieval and bounded fundamental rotation."""
from collections import Counter
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlparse
import csv
import io
import json
import math
import re
import time

FILES = {
    "Nifty 500": ("ind_nifty500list.csv", 500),
    "Large cap": ("ind_nifty100list.csv", 100),
    "Mid cap": ("ind_niftymidcap150list.csv", 150),
    "Small cap": ("ind_niftysmallcap250list.csv", 250),
}
BASES = ("https://nsearchives.nseindia.com/content/indices/", "https://archives.nseindia.com/content/indices/", "https://www.niftyindices.com/IndexConstituent/", "https://www.nseindia.com/content/indices/")
CACHE = Path("data/universe.json")
REFERENCE = Path(__file__).resolve().parent / "nifty500_reference.csv"
REFERENCE_SOURCE = "https://github.com/Sksamarth/STOCKSCAN/blob/17a5fe49dd1e69e95c82f9061ac46ef867a8856d/ind_nifty500list.csv"
REFERENCE_FILE_DATE = "2026-07-24"  # Last commit date, not a certified membership effective date.
FUNDAMENTALS = Path("data/fundamentals.json")
FUNDAMENTAL_KEYS = ("pe", "fwd_pe", "pb", "roe", "div_yield", "dividend_rate", "fundamentals_as_of", "earnings_growth", "revenue_growth", "profit_margin")

def finite(value):
    try:
        v = float(value)
        return v if math.isfinite(v) else None
    except (TypeError, ValueError, OverflowError):
        return None

def read_json(path):
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
        return value if isinstance(value, dict) else {}
    except (OSError, ValueError):
        return {}

def atomic_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")), encoding="utf-8")
    tmp.replace(path)

def parse_constituents(raw, expected, tolerance=0):
    """Accept only a complete expected-size CSV with recognizable headers."""
    reader = csv.DictReader(io.StringIO(raw.decode("utf-8-sig") if isinstance(raw, bytes) else raw))
    cols = {h.strip().lower(): h for h in (reader.fieldnames or [])}
    if not {"symbol", "company name", "industry"}.issubset(cols):
        raise ValueError("Constituent CSV headers invalid")
    result = {}
    for row in reader:
        if not any(str(x or "").strip() for x in row.values()): continue
        ticker = (row.get(cols["symbol"]) or "").strip().upper()
        name = (row.get(cols["company name"]) or "").strip()
        industry = (row.get(cols["industry"]) or "").strip()
        if not re.fullmatch(r"[A-Z0-9][A-Z0-9&._-]{0,24}", ticker) or not name or ticker in result:
            raise ValueError("Malformed or duplicate constituent")
        series = (row.get(cols.get("series", "")) or "EQ").strip()
        if series.upper() not in ("EQ","BE","BZ"):
            raise ValueError("Unexpected security series")
        result[ticker] = {"symbol": ticker + ".NS", "label": ticker, "company_name": name, "sector": industry or "Unclassified"}
    if not expected-tolerance <= len(result) <= expected+tolerance:
        raise ValueError(f"Expected {expected} ± {tolerance} constituents, got {len(result)}")
    return result

def fetch_csv(filename, expected):
    for base in BASES:
        addr = base + filename
        try:
            req = Request(addr, headers={"User-Agent": "AA-Advisory-Markets/5.0", "Accept": "text/csv,application/octet-stream,*/*"})
            with urlopen(req, timeout=12) as response:
                target = urlparse(response.geturl())
                if target.scheme != "https" or target.hostname not in ("www.niftyindices.com","niftyindices.com","www.nseindia.com","nseindia.com","nsearchives.nseindia.com","archives.nseindia.com"):
                    raise ValueError("Unexpected redirect")
                raw = response.read(2_000_001)
                if len(raw) > 2_000_000:
                    raise ValueError("CSV too large")
            return parse_constituents(raw, expected, tolerance=5 if expected==500 else 2), addr
        except Exception as exc:
            print(f"Constituent source {addr}: {type(exc).__name__}: {str(exc)[:180]}")
    raise RuntimeError(f"{filename} unavailable")

def valid_membership(cache):
    rows=cache.get("members",{})
    return isinstance(rows,dict) and 495<=len(rows)<=505 and all(
        isinstance(v,dict) and v.get("symbol")==k+".NS" and v.get("company_name") for k,v in rows.items()
    )

def build_membership(now, legacy, cache_path=CACHE, reference_path=REFERENCE):
    """Refresh once per IST date, cache only validated full official membership."""
    from zoneinfo import ZoneInfo
    day=now.astimezone(ZoneInfo("Asia/Kolkata")).date().isoformat()
    cached=read_json(cache_path)
    full=valid_membership(cached)
    status="cached" if full else "legacy fallback"
    if not full or cached.get("checked_date")!=day:
        try:
            members, source=fetch_csv(*FILES["Nifty 500"])
            groups={}
            group_sources={}
            for cap in ("Large cap","Mid cap","Small cap"):
                try:
                    group, group_url=fetch_csv(*FILES[cap])
                    groups[cap]=set(group)
                    group_sources[cap]=group_url
                except Exception:
                    pass
            combined=set().union(*groups.values()) if groups else set()
            group_valid=len(groups)==3 and combined==set(members) and sum(map(len,groups.values()))==len(combined)
            if group_valid:
                for cap, tickers in groups.items():
                    for t in tickers:
                        members[t]["cap_group"]=cap
            elif full and set(members)==set(cached["members"]):
                for t in members:
                    members[t]["cap_group"]=cached["members"][t].get("cap_group","Unclassified")
                group_sources=cached.get("group_sources",{})
            else:
                for t in members:
                    members[t]["cap_group"]="Unclassified"
            cached={"members":members,"as_of":now.isoformat(),"checked_date":day,"source":source,"group_sources":group_sources,
                    "groups_as_of":now.isoformat() if group_valid else cached.get("groups_as_of") if full and set(members)==set(cached["members"]) else None}
            atomic_json(cache_path,cached)
            full=True
            status="refreshed"
        except Exception as exc:
            print(f"Full constituent refresh unavailable: {exc}; retaining cached/legacy universe")
            if full:
                cached["checked_date"]=day
                atomic_json(cache_path,cached)
                status="cached (source unavailable)"
    official = cached.get("members", {}) if full else {}
    reference = {}
    if not full:
        try:
            reference = parse_constituents(reference_path.read_bytes(), 500)
            status = "Dated reference list (official download unavailable)"
        except (OSError, ValueError) as exc:
            print(f"Reference file unavailable: {exc}")
    members = {v["symbol"]:{**v,"index_member":True} for v in official.values()}
    if reference:
        members = {v["symbol"]:{**v,"index_member":False,"reference_member":True,
                                "cap_group":"Unclassified"} for v in reference.values()}
    for label,symbol in legacy:
        members.setdefault(symbol,{"symbol":symbol,"label":label,"company_name":label,"sector":"Unclassified",
                                    "cap_group":"Other tracked","index_member":False,"reference_member":False})
    meta={"kind":"Nifty 500 + legacy coverage" if full else
                 "500-name dated reference + legacy coverage" if reference else "Legacy coverage (Nifty 500 source unavailable)",
          "target":500,"verified_members":len(official),"reference_members":len(reference),"membership_status":status,
          "membership_as_of":cached.get("as_of") if full else None,
          "reference_file_date":REFERENCE_FILE_DATE if reference else None,
          "membership_source":cached.get("source") if full else REFERENCE_SOURCE if reference else None,
          "groups_as_of":cached.get("groups_as_of") if full else None,"group_sources":cached.get("group_sources",{}) if full else {}}
    return members,meta

def normalized_name(text):
    text=re.sub(r"[^a-z0-9&]+"," ",str(text).lower()).strip()
    return re.sub(r"\s+(?:limited|ltd|plc|inc|corp)$","",text).strip()

def company_matcher(members, aliases):
    # Exact words/phrases, longest first. Avoid generic short symbols unless explicitly uppercase.
    names={}
    collisions=set()
    def add(alias,symbol):
        alias=normalized_name(alias)
        if not alias or len(alias)<3: return
        if alias in names and names[alias]!=symbol: collisions.add(alias)
        else: names[alias]=symbol
    for sym, v in members.items():
        name=normalized_name(v.get("company_name",""))
        if name and (len(name)>=5 or " " in name): add(name,sym)
    for alias,(_,symbol) in aliases.items():
        if alias not in {"adani","hdfc","bel","hal"} and symbol in members:
            add(alias,symbol)
    for k in collisions: names.pop(k,None)
    match_pattern=re.compile(r"(?<![a-z0-9])(?:"+"|".join(re.escape(k) for k in sorted(names,key=len,reverse=True))+r")(?![a-z0-9])") if names else None
    tickers={v["label"]:s for s,v in members.items() if len(v["label"])>=3 and v["label"] not in {"INDIA","RBI","SEBI","GST","CPI","GDP","IPO","ETF","USD","INR","IT","BANK","POWER","ALL","NEW","TOP","ONE","SAIL","IRB"}}
    code_pattern=re.compile(r"(?<![A-Za-z0-9])(?:"+"|".join(re.escape(k) for k in sorted(tickers,key=len,reverse=True))+r")(?![A-Za-z0-9])") if tickers else None
    def match(text,limit=4):
        found=[]
        if match_pattern:
            for x in match_pattern.finditer(normalized_name(text)):
                sym=names[x.group()]
                if sym not in found: found.append(sym)
        if code_pattern:
            for x in code_pattern.finditer(text):
                sym=tickers[x.group()]
                if sym not in found: found.append(sym)
        return [{"label":members[s]["label"],"symbol":s} for s in found[:limit]]
    return match

def get_frame(frame,symbol,chunk_size):
    if frame is None or getattr(frame,"empty",True): return None
    if getattr(frame.columns,"nlevels",1)>1:
        for level in range(frame.columns.nlevels):
            if symbol in frame.columns.get_level_values(level):
                return frame.xs(symbol,axis=1,level=level)
        return None
    return frame if chunk_size==1 else None

def batched_histories(yf,members,previous,chunk_size=35,threads=4,time_budget=480):
    """Each download call groups multiple tickers; Yahoo may still use separate HTTP requests."""
    symbols=list(members)
    start=time.monotonic()
    empty_batches=0
    for i in range(0,len(symbols),chunk_size):
        if time.monotonic()-start>time_budget or empty_batches>=3:
            print("History request budget reached; incomplete prices will be disclosed")
            break
        chunk=symbols[i:i+chunk_size]
        try:
            frame=yf.download(chunk,period="1y",interval="1d",group_by="ticker",auto_adjust=True,
                              threads=threads,progress=False,timeout=12,multi_level_index=True)
        except Exception as exc:
            print(f"History batch failed: {type(exc).__name__}")
            empty_batches+=1
            continue
        count=0
        for sym in chunk:
            try:
                hist=get_frame(frame,sym,len(chunk))
                if hist is not None and not hist.empty and "Close" in hist and len(hist["Close"].dropna())>=2:
                    count+=1
                    yield sym,hist
            except Exception as exc:
                print(f"Malformed history {sym}: {type(exc).__name__}")
        empty_batches=0 if count else empty_batches+1
        if i+chunk_size<len(symbols): time.sleep(.15)

def quote_from_frame(meta,hist,benchmark,compute_rsi,history_risk):
    history=[]
    for ts,v in hist["Close"].dropna().items():
        n=finite(v)
        if n is not None and n>0: history.append({"date":ts.date().isoformat(),"close":round(n,4)})
    closes=[p["close"] for p in history]
    if len(closes)<2: return None
    prev,last=closes[-2:]
    def ret(n):
        return round((last/closes[-min(n,len(closes))]-1)*100,2)
    q={**meta,"price":round(last,2),"change":round(last-prev,2),"change_pct":ret(2),
       "week_pct":ret(6),"month_pct":ret(22),"spark_1w":closes[-7:],"spark_1m":closes[-22:],"spark_3m":closes[-66:],
       "history":history[-132:],"quote_date":history[-1]["date"],"rsi_14":compute_rsi(closes,14)}
    if len(closes)>=50:
        q["dma_50"]=round(sum(closes[-50:])/50,2)
        q["above_50dma"]=last>=sum(closes[-50:])/50
    q["beta"],q["vol_30d"]=history_risk(history,benchmark)
    # A one-year request supplies adjusted daily high/low range. Do not label a short listing's history as 52 weeks.
    if len(history)>=210:
        for col,field,fn in (("High","high_52w",max),("Low","low_52w",min)):
            if col in hist:
                valid=[x for v in hist[col].dropna().tolist() if (x:=finite(v)) is not None and x>0]
                if valid: q[field]=round(fn(valid),2)
    if "Volume" in hist:
        vols=[finite(x) for x in hist["Volume"].dropna().tolist()]
        vols=[v for v in vols if v is not None and v>=0]
        if len(vols)>=10:
            avg=sum(vols[-21:-1])/len(vols[-21:-1])
            if avg>0: q["vol_ratio"]=round(vols[-1]/avg,2)
    return q

def rotate_fundamentals(yf,quotes,previous,now,cache_path=FUNDAMENTALS,budget=20,time_budget=85):
    cache=read_json(cache_path)
    # Retain previously published metrics until refreshed, never invent a valuation.
    for sym,q in previous.get("stock_quotes",{}).items():
        if sym not in cache and any(q.get(k) is not None for k in ("pe","pb","roe","fwd_pe","div_yield")):
            cache[sym]={k:q.get(k) for k in FUNDAMENTAL_KEYS if q.get(k) is not None}
            cache[sym]["fundamentals_as_of"]=q.get("fundamentals_as_of") or previous.get("updated_at")
    stamp=now.isoformat()
    limit=(now-timedelta(days=7)).isoformat()
    due=sorted((sym for sym in quotes if (cache.get(sym,{}).get("fundamentals_as_of") or "")<limit and
                (cache.get(sym,{}).get("attempted_at") or "")<(now-timedelta(hours=8)).isoformat()),
               key=lambda sym:(cache.get(sym,{}).get("attempted_at") or "",cache.get(sym,{}).get("fundamentals_as_of") or "",sym))
    started=time.monotonic()
    misses=0
    for sym in due[:budget]:
        if time.monotonic()-started>time_budget or misses>=3: break
        record=cache.setdefault(sym,{})
        record["attempted_at"]=stamp
        try:
            info=yf.Ticker(sym).info or {}
            fields={dst:finite(info.get(src)) for src,dst in (("trailingPE","pe"),("forwardPE","fwd_pe"),("priceToBook","pb"),("returnOnEquity","roe"),("dividendRate","dividend_rate"),("earningsGrowth","earnings_growth"),("revenueGrowth","revenue_growth"),("profitMargins","profit_margin"))}
            for field in ("roe","earnings_growth","revenue_growth","profit_margin"):
                if fields[field] is not None: fields[field]*=100
            values={k:round(v,6) for k,v in fields.items() if v is not None}
            if not values: raise ValueError("Empty fundamentals")
            cache[sym]={**values,"fundamentals_as_of":stamp,"attempted_at":stamp}
            misses=0
        except Exception as exc:
            misses+=1
            print(f"Fundamentals unavailable for {sym}: {type(exc).__name__}")
    for sym,q in quotes.items():
        rec=cache.get(sym,{})
        q.update({k:rec[k] for k in FUNDAMENTAL_KEYS if k in rec})
        if rec.get("dividend_rate") is not None and q["price"]>0:
            q["div_yield"]=round(rec["dividend_rate"]/q["price"]*100,2)
    atomic_json(cache_path,cache)
    return sum(bool(q.get("fundamentals_as_of")) for q in quotes.values())

def breadth_groups(members,quotes):
    groups={}
    for cap in ("Large cap","Mid cap","Small cap","Unclassified","Other tracked"):
        expected=[s for s,m in members.items() if m.get("cap_group","Unclassified")==cap]
        values=[quotes[s]["change_pct"] for s in expected if s in quotes and finite(quotes[s].get("change_pct")) is not None]
        if expected:
            groups[cap]={"requested":len(expected),"available":len(values),"advances":sum(v>0 for v in values),"declines":sum(v<0 for v in values),
                         "unchanged":sum(v==0 for v in values),"average_change":round(sum(values)/len(values),2) if values else None}
    return groups

