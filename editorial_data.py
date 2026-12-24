"""Immutable editorial editions and best-effort World Bank annual history."""
from datetime import datetime, time, timedelta
from pathlib import Path
import json
import math
import os
from urllib.request import Request, urlopen

INDICATORS = {"gdp_growth": "NY.GDP.MKTP.KD.ZG", "inflation": "FP.CPI.TOTL.ZG"}
def read_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")), encoding="utf-8")
    os.replace(tmp, path)

def capture_edition(data, started, root=Path("data"), *, finished=None):
    """Require an actual morning/captured closing quote, never reconstruct old editions."""
    day = started.date().isoformat()
    if started.weekday() >= 5 or data.get("holiday") or data.get("date") != day:
        return None
    clock = started.time()
    benchmark = next((q for q in data.get("indices", []) if q.get("symbol") == "^NSEI"), None)
    if not benchmark:
        return None
    if time(6) <= clock < time(9, 15) and (finished is None or finished.date() == started.date() and finished.time() < time(9,15)) and isinstance(benchmark.get("quote_date"), str) and len(benchmark["quote_date"]) == 10 and benchmark["quote_date"] < day:
        kind = "opening"
    elif time(15, 30) <= clock and benchmark.get("quote_date") == day:
        kind = "closing"
    else:
        return None
    path = root / "editions" / f"{day}-{kind}.json"
    if path.exists():
        return kind
    quotes = lambda rows: [{k: q.get(k) for k in ("label", "symbol", "price", "change_pct", "quote_date")} for q in rows]
    articles = [{k: a.get(k) for k in ("title", "summary", "source", "link", "published_iso", "impact_score", "why_it_matters", "analysis")} for a in data.get("articles", [])[:5]]
    edition = {"date": day, "kind": kind, "captured_at": data.get("updated_at"), "completed_at": (finished or started).isoformat(),
               "quote_session": benchmark.get("quote_date"), "indices": quotes(data.get("indices", [])),
               "indices_global": quotes(data.get("indices_global", [])), "sectors": quotes(data.get("sectors", [])),
               "breadth": data.get("breadth", {}), "daily_brief": data.get("daily_brief", []),
               "brief_source": data.get("brief_source"), "article_enrichment_as_of": data.get("article_enrichment_as_of"),
               "what_to_watch": data.get("what_to_watch", {}), "articles": articles, "intelligence": data.get("intelligence", {})}
    write_json(path, edition)
    return kind

def refresh_economy(now, root=Path("data"), opener=urlopen):
    path = root / "economy_history.json"
    previous = read_json(path)
    if not isinstance(previous, dict):
        previous = {}
    try:
        if now.date() - datetime.fromisoformat(previous["last_attempt"]).date() < timedelta(days=7):
            return
    except (KeyError, ValueError, TypeError):
        pass
    series = previous.get("series", {})
    for name, indicator in INDICATORS.items():
        url = f"https://api.worldbank.org/v2/country/IND/indicator/{indicator}?format=json&per_page=70"
        try:
            with opener(Request(url, headers={"User-Agent":"AA-Advisory-Markets/6.0"}), timeout=8) as resp:
                body = json.load(resp)
            points = {}
            for row in body[1]:
                value, year = row.get("value"), int(row["date"])
                if (row.get("countryiso3code") == "IND" and row.get("indicator",{}).get("id") == indicator
                        and type(value) in (int,float) and math.isfinite(value) and 1960 <= year <= now.year):
                    points[year] = round(value, 3)
            if not points:
                raise ValueError("No validated India observations")
            series[name] = {"source":"World Bank", "indicator":indicator, "url":f"https://data.worldbank.org/indicator/{indicator}?locations=IN",
                            "fetched_at":now.isoformat(), "points":[{"year":y,"value":points[y]} for y in sorted(points)]}
        except (OSError, ValueError, KeyError, TypeError, IndexError) as exc:
            print(f"Economy history {name}: {type(exc).__name__}; retaining last observations")
    write_json(path, {"last_attempt":now.isoformat(), "series":series})

def publish_editorial(data, started, finished):
    try:
        print("Editorial edition:", capture_edition(data, started, finished=finished) or "no eligible capture")
    except Exception as exc:
        print("Edition capture skipped:", exc)
    try:
        refresh_economy(finished)
    except Exception as exc:
        print("Economy refresh skipped:", exc)

