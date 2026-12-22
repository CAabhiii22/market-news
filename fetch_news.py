import base64
import json
import os
import re
from collections import Counter
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import feedparser
import yfinance as yf

RSS_FEEDS = [
    {"name": "Economic Times", "category": "Stocks", "url": "https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms"},
    {"name": "LiveMint Markets", "category": "Markets", "url": "https://www.livemint.com/rss/markets"},
    {"name": "Moneycontrol", "category": "Stocks", "url": "https://www.moneycontrol.com/rss/latestnews.xml"},
    {"name": "ET IPO", "category": "IPO", "url": "https://economictimes.indiatimes.com/markets/ipos/fpos/rssfeeds/14655708.cms"},
]

INDICES_INDIA = [
    {"label": "NIFTY 50", "symbol": "^NSEI"},
    {"label": "SENSEX", "symbol": "^BSESN"},
    {"label": "BANK NIFTY", "symbol": "^NSEBANK"},
    {"label": "INDIA VIX", "symbol": "^INDIAVIX"},
]

INDICES_GLOBAL = [
    {"label": "S&P 500", "symbol": "^GSPC"},
    {"label": "GOLD", "symbol": "GC=F"},
    {"label": "BRENT CRUDE", "symbol": "BZ=F"},
    {"label": "USD / INR", "symbol": "INR=X"},
]

SECTORS = [
    {"label": "IT", "symbol": "^CNXIT"},
    {"label": "Auto", "symbol": "^CNXAUTO"},
    {"label": "Pharma", "symbol": "^CNXPHARMA"},
    {"label": "FMCG", "symbol": "^CNXFMCG"},
    {"label": "Metal", "symbol": "^CNXMETAL"},
    {"label": "Energy", "symbol": "^CNXENERGY"},
    {"label": "Realty", "symbol": "^CNXREALTY"},
    {"label": "Fin Services", "symbol": "NIFTY_FIN_SERVICE.NS"},
]

TICKER_MAP = {
    "reliance": ("RELIANCE", "RELIANCE.NS"),
    "tcs": ("TCS", "TCS.NS"),
    "infosys": ("INFY", "INFY.NS"),
    "hdfc bank": ("HDFCBANK", "HDFCBANK.NS"),
    "hdfc": ("HDFCBANK", "HDFCBANK.NS"),
    "icici bank": ("ICICIBANK", "ICICIBANK.NS"),
    "sbi": ("SBIN", "SBIN.NS"),
    "state bank": ("SBIN", "SBIN.NS"),
    "wipro": ("WIPRO", "WIPRO.NS"),
    "itc": ("ITC", "ITC.NS"),
    "tata motors": ("TATAMOTORS", "TATAMOTORS.NS"),
    "tata steel": ("TATASTEEL", "TATASTEEL.NS"),
    "tata power": ("TATAPOWER", "TATAPOWER.NS"),
    "bharti airtel": ("BHARTIARTL", "BHARTIARTL.NS"),
    "airtel": ("BHARTIARTL", "BHARTIARTL.NS"),
    "adani enterprises": ("ADANIENT", "ADANIENT.NS"),
    "adani ports": ("ADANIPORTS", "ADANIPORTS.NS"),
    "adani power": ("ADANIPOWER", "ADANIPOWER.NS"),
    "adani": ("ADANIENT", "ADANIENT.NS"),
    "eternal": ("ETERNAL", "ETERNAL.NS"),
    "zomato": ("ETERNAL", "ETERNAL.NS"),
    "l&t": ("LT", "LT.NS"),
    "larsen": ("LT", "LT.NS"),
    "axis bank": ("AXISBANK", "AXISBANK.NS"),
    "kotak": ("KOTAKBANK", "KOTAKBANK.NS"),
    "bajaj finance": ("BAJFINANCE", "BAJFINANCE.NS"),
    "bajaj finserv": ("BAJAJFINSV", "BAJAJFINSV.NS"),
    "maruti": ("MARUTI", "MARUTI.NS"),
    "mahindra": ("M&M", "M&M.NS"),
    "m&m": ("M&M", "M&M.NS"),
    "nestle": ("NESTLEIND", "NESTLEIND.NS"),
    "hindustan unilever": ("HINDUNILVR", "HINDUNILVR.NS"),
    "hul": ("HINDUNILVR", "HINDUNILVR.NS"),
    "asian paints": ("ASIANPAINT", "ASIANPAINT.NS"),
    "sun pharma": ("SUNPHARMA", "SUNPHARMA.NS"),
    "titan": ("TITAN", "TITAN.NS"),
    "trent": ("TRENT", "TRENT.NS"),
    "ntpc": ("NTPC", "NTPC.NS"),
    "power grid": ("POWERGRID", "POWERGRID.NS"),
    "coal india": ("COALINDIA", "COALINDIA.NS"),
    "ongc": ("ONGC", "ONGC.NS"),
    "ultratech": ("ULTRACEMCO", "ULTRACEMCO.NS"),
    "ambuja": ("AMBUJACEM", "AMBUJACEM.NS"),
    "hcl tech": ("HCLTECH", "HCLTECH.NS"),
    "tech mahindra": ("TECHM", "TECHM.NS"),
    "jsw steel": ("JSWSTEEL", "JSWSTEEL.NS"),
    "hindalco": ("HINDALCO", "HINDALCO.NS"),
    "vedanta": ("VEDL", "VEDL.NS"),
    "suzlon": ("SUZLON", "SUZLON.NS"),
    "irfc": ("IRFC", "IRFC.NS"),
    "ireda": ("IREDA", "IREDA.NS"),
    "bel": ("BEL", "BEL.NS"),
    "bharat electronics": ("BEL", "BEL.NS"),
    "hal": ("HAL", "HAL.NS"),
    "bhel": ("BHEL", "BHEL.NS"),
    "jio financial": ("JIOFIN", "JIOFIN.NS"),
    "yes bank": ("YESBANK", "YESBANK.NS"),
    "indusind": ("INDUSINDBK", "INDUSINDBK.NS"),
    "patanjali": ("PATANJALI", "PATANJALI.NS"),
    "waaree": ("WAAREEENER", "WAAREEENER.NS"),
    "swiggy": ("SWIGGY", "SWIGGY.NS"),
}

BULLISH_WORDS = {"surge", "rally", "jump", "gain", "high", "bull", "buy", "upside", "profit", "beat", "growth", "soar", "upgrade", "outperform", "record", "top pick"}
BEARISH_WORDS = {"plunge", "fall", "drop", "slip", "low", "bear", "sell", "downside", "loss", "miss", "decline", "crash", "downgrade", "slump", "pressure", "weak"}
POLICY_WORDS = {"rbi", "sebi", "gst", "income tax", "budget", "finance ministry", "cbdt", "cbic", "regulation", "circular", "policy", "repo rate", "tariff"}


def strip_html(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", text or "")).strip()


def clean_truncate(text: str, limit: int = 185) -> str:
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0]
    return cut.rstrip(",.;:- ") + "…"


def parse_iso_date(raw: str) -> str:
    try:
        dt = parsedate_to_datetime(raw)
        return dt.astimezone(timezone.utc).isoformat()
    except Exception:
        return datetime.now(timezone.utc).isoformat()


def detect_sentiment(text: str) -> str:
    words = text.lower()
    bull = sum(1 for w in BULLISH_WORDS if w in words)
    bear = sum(1 for w in BEARISH_WORDS if w in words)
    return "Bullish" if bull > bear else "Bearish" if bear > bull else "Neutral"


def compute_rsi(closes: list[float], period: int = 14) -> float | None:
    if len(closes) <= period:
        return None
    gains, losses = [], []
    for i in range(1, len(closes)):
        diff = closes[i] - closes[i - 1]
        gains.append(max(diff, 0.0))
        losses.append(max(-diff, 0.0))
    avg_gain = sum(gains[-period:]) / period
    avg_loss = sum(losses[-period:]) / period
    if avg_loss == 0:
        return 100.0
    return round(100.0 - (100.0 / (1.0 + avg_gain / avg_loss)), 1)


def fetch_quotes(symbol_list: list[tuple[str, str]], include_stats: bool = False) -> dict[str, dict]:
    out = {}
    for label, sym in symbol_list:
        try:
            ticker = yf.Ticker(sym)
            hist = ticker.history(period="3mo")
            closes = [round(float(v), 2) for v in hist["Close"].dropna().tolist()]
            if len(closes) < 2:
                continue

            prev_close, last_close = closes[-2], closes[-1]
            diff = last_close - prev_close
            pct = (diff / prev_close) * 100
            week_pct = ((last_close - closes[-6]) / closes[-6]) * 100 if len(closes) >= 6 else pct

            entry = {
                "label": label,
                "symbol": sym,
                "price": round(last_close, 2),
                "change": round(diff, 2),
                "change_pct": round(pct, 2),
                "week_pct": round(week_pct, 2),
                "spark_1w": closes[-7:],
                "spark_1m": closes[-22:],
                "spark_3m": closes[-66:],
            }

            if include_stats:
                if len(closes) >= 50:
                    dma50 = sum(closes[-50:]) / 50
                    entry["dma_50"] = round(dma50, 2)
                    entry["above_50dma"] = last_close >= dma50
                rsi = compute_rsi(closes, 14)
                if rsi is not None:
                    entry["rsi_14"] = rsi
                try:
                    info = ticker.fast_info
                    h, l = getattr(info, "year_high", None), getattr(info, "year_low", None)
                    if h and l and h > l:
                        entry["high_52w"], entry["low_52w"] = round(float(h), 2), round(float(l), 2)
                except Exception:
                    pass
                vols = hist["Volume"].dropna().tolist()
                if len(vols) >= 10:
                    last_vol = float(vols[-1])
                    avg_vol = sum(vols[-21:-1]) / max(1, len(vols[-21:-1]))
                    if avg_vol > 0:
                        entry["vol_ratio"] = round(last_vol / avg_vol, 2)

            out[sym] = entry
        except Exception as e:
            print(f"Skipping {sym}: {e}")
    return out


def build_signals(stock_quotes: dict[str, dict]) -> list[dict]:
    signals = []
    for sym, q in stock_quotes.items():
        tags = []
        rsi = q.get("rsi_14")
        if rsi is not None and rsi >= 70:
            tags.append({"name": "Overbought", "tone": "bear"})
        elif rsi is not None and rsi <= 30:
            tags.append({"name": "Oversold", "tone": "bull"})
        if q.get("vol_ratio") and q["vol_ratio"] >= 1.5:
            tags.append({"name": f"{q['vol_ratio']}x Vol", "tone": "amber"})
        h52, l52, price = q.get("high_52w"), q.get("low_52w"), q["price"]
        if h52 and price >= h52 * 0.97:
            tags.append({"name": "Near 52W High", "tone": "bull"})
        elif l52 and price <= l52 * 1.03:
            tags.append({"name": "Near 52W Low", "tone": "bear"})
        if q.get("above_50dma") is True:
            tags.append({"name": "Above 50-DMA", "tone": "neutral"})
        elif q.get("above_50dma") is False:
            tags.append({"name": "Below 50-DMA", "tone": "neutral"})
        if tags:
            signals.append({
                "label": q["label"],
                "symbol": sym,
                "price": q["price"],
                "change_pct": q["change_pct"],
                "rsi_14": rsi,
                "vol_ratio": q.get("vol_ratio"),
                "tags": tags,
            })
    return sorted(signals, key=lambda x: len(x["tags"]), reverse=True)[:18]


def fallback_brief(india_data, global_data, articles, ticker_counts):
    bullets = []
    bull = sum(1 for a in articles if a["sentiment"] == "Bullish")
    bear = sum(1 for a in articles if a["sentiment"] == "Bearish")
    tone = "cautiously constructive" if bull > bear else "defensive" if bear > bull else "balanced"
    bullets.append(f"Market narrative is {tone} — {bull} bullish versus {bear} bearish headlines across {len(articles)} stories.")
    nifty = next((i for i in india_data if i["label"] == "NIFTY 50"), None)
    bank = next((i for i in india_data if i["label"] == "BANK NIFTY"), None)
    if nifty and bank:
        bullets.append(f"NIFTY 50 settled at {nifty['price']:,.2f} ({nifty['change_pct']:+.2f}%); BANK NIFTY moved {bank['change_pct']:+.2f}%.")
    if ticker_counts:
        bullets.append(f"Highest news concentration today: {', '.join(n for n, _ in ticker_counts.most_common(3))}.")
    return bullets


def apply_policy_heuristics(articles: list[dict]):
    for a in articles:
        txt = f"{a['title']} {a['summary']}".lower()
        hits = [w.upper() if len(w) <= 4 else w.title() for w in POLICY_WORDS if w in txt]
        if hits:
            a["policy_flag"] = True
            a["policy_note"] = a.get("policy_note") or f"Mentions {', '.join(hits[:2])} — watch regulatory or compliance impact."


def run_ai_enrichment(articles, india_data, global_data, sectors_data, ticker_counts):
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    default_watch = {
        "tailwind": "Check overnight global equity momentum and softening commodity prices.",
        "headwind": "Monitor USD/INR moves and index volatility ahead of key sessions.",
        "sectors_in_focus": ", ".join(s["label"] for s in sectors_data[:3]) or "IT, Banking, Energy",
    }
    if not api_key:
        apply_policy_heuristics(articles)
        return articles, fallback_brief(india_data, global_data, articles, ticker_counts), default_watch, "Rule-based", False

    try:
        from google import genai
        client = genai.Client(http_options={"api_version": "v1beta"}, api_key=api_key)

        compact_articles = [
            {"id": i, "title": a["title"], "source": a["source"], "summary": a["summary"][:120]}
            for i, a in enumerate(articles[:35])
        ]
        india_snap = ", ".join(f"{i['label']}: {i['price']} ({i['change_pct']:+.2f}%)" for i in india_data)
        global_snap = ", ".join(f"{i['label']}: {i['price']} ({i['change_pct']:+.2f}%)" for i in global_data)
        sector_snap = ", ".join(f"{s['label']}: {s['change_pct']:+.2f}%" for s in sectors_data)

        schema = {
            "type": "object",
            "properties": {
                "executive_brief": {"type": "array", "items": {"type": "string"}},
                "what_to_watch": {
                    "type": "object",
                    "properties": {
                        "tailwind": {"type": "string"},
                        "headwind": {"type": "string"},
                        "sectors_in_focus": {"type": "string"},
                    },
                    "required": ["tailwind", "headwind", "sectors_in_focus"],
                },
                "articles": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "id": {"type": "integer"},
                            "sentiment": {"type": "string", "enum": ["Bullish", "Bearish", "Neutral"]},
                            "impact_score": {"type": "integer"},
                            "event_type": {"type": "string"},
                            "why_it_matters": {"type": "string"},
                            "policy_flag": {"type": "boolean"},
                            "policy_note": {"type": "string"},
                            "cluster_id": {"type": "integer"},
                        },
                        "required": ["id", "sentiment", "impact_score", "event_type", "why_it_matters", "policy_flag", "policy_note", "cluster_id"],
                    },
                },
            },
            "required": ["executive_brief", "what_to_watch", "articles"],
        }

        prompt = f"""You are an institutional equity strategist preparing AA Advisory's daily Markets briefing.
Analyze the indices, sectors, and headlines below and return structured JSON matching the schema:
- executive_brief: exactly 3 calm, factual bullets (max 24 words each, no markdown).
- what_to_watch: concise overnight tailwind, headwind, and top sectors likely in focus.
- articles: for each headline id, provide:
  - sentiment: Bullish, Bearish, or Neutral
  - impact_score: 1 (routine) to 5 (major market mover)
  - event_type: one of Earnings, Macro, Regulatory, Order Win, M&A, IPO, Brokerage Call, Market Wrap
  - why_it_matters: max 14 words
  - policy_flag: true if related to RBI, SEBI, GST, Income Tax, Budget, or Ministry of Finance
  - policy_note: brief compliance/investor note if policy_flag is true, else empty string
  - cluster_id: assign the SAME integer cluster_id to headlines covering the exact same event; unique integers otherwise.

India: {india_snap}
Global: {global_snap}
Sectors: {sector_snap}
Headlines: {json.dumps(compact_articles, ensure_ascii=False)}"""

        interaction = client.interactions.create(
            model="gemini-2.5-flash",
            input=prompt,
            response_format={"type": "text", "mime_type": "application/json", "schema": schema},
        )
        raw_text = interaction.output_text
        data = json.loads(raw_text)

        meta_map = {item["id"]: item for item in data.get("articles", [])}
        clusters: dict[int, list[dict]] = {}
        unclustered: list[dict] = []

        for idx, a in enumerate(articles):
            m = meta_map.get(idx)
            if m:
                a["sentiment"] = m.get("sentiment", a["sentiment"])
                a["impact_score"] = max(1, min(5, int(m.get("impact_score", 2))))
                a["event_type"] = m.get("event_type", a["category"])
                a["why_it_matters"] = m.get("why_it_matters", "")
                a["policy_flag"] = bool(m.get("policy_flag", False))
                a["policy_note"] = m.get("policy_note", "")
                cid = m.get("cluster_id")
                if cid is not None:
                    clusters.setdefault(cid, []).append(a)
                else:
                    unclustered.append(a)
            else:
                unclustered.append(a)

        # Collapse clustered stories into a single lead card with related_sources
        final_articles = []
        for group in clusters.values():
            group.sort(key=lambda x: (x.get("impact_score", 1), x["published_iso"]), reverse=True)
            lead = group[0]
            if len(group) > 1:
                lead["related_sources"] = [
                    {"source": g["source"], "title": g["title"], "link": g["link"]}
                    for g in group[1:]
                ]
            final_articles.append(lead)
        final_articles.extend(unclustered)
        final_articles.sort(key=lambda x: (x.get("impact_score", 1), x["published_iso"]), reverse=True)

        brief = data.get("executive_brief") or fallback_brief(india_data, global_data, articles, ticker_counts)
        watch = data.get("what_to_watch") or default_watch

        # Optional Morning Audio Brief via Gemini 3.8 Flash-Lite TTS
        audio_ready = False
        try:
            script = "Good morning from AA Advisory. Here is your daily Markets brief. " + " ".join(brief[:3])
            tts = client.interactions.create(
                model="gemini-3.8-flash-lite-tts",
                input=script,
                response_format={"type": "audio"},
            )
            audio_bytes = None
            for step in getattr(tts, "steps", []):
                for part in getattr(step, "content", []):
                    b64 = getattr(part, "data", None) or (part.get("data") if isinstance(part, dict) else None)
                    if b64:
                        audio_bytes = base64.b64decode(b64) if isinstance(b64, str) else b64
                        break
                if audio_bytes:
                    break
            if audio_bytes:
                os.makedirs("data", exist_ok=True)
                with open("data/brief.wav", "wb") as af:
                    af.write(audio_bytes)
                audio_ready = True
        except Exception as te:
            print(f"TTS audio brief skipped: {te}")

        return final_articles, brief[:3], watch, "Gemini AI", audio_ready

    except Exception as e:
        print(f"AI enrichment skipped ({e}); using fallback.")
        apply_policy_heuristics(articles)
        return articles, fallback_brief(india_data, global_data, articles, ticker_counts), default_watch, "Rule-based", False


def main():
    now_utc = datetime.now(timezone.utc)
    today_str = now_utc.strftime("%Y-%m-%d")
    is_weekend = now_utc.weekday() >= 5

    india_quotes = fetch_quotes([(i["label"], i["symbol"]) for i in INDICES_INDIA])
    global_quotes = fetch_quotes([(i["label"], i["symbol"]) for i in INDICES_GLOBAL])
    sector_quotes = fetch_quotes([(s["label"], s["symbol"]) for s in SECTORS])

    india_data = [india_quotes[i["symbol"]] for i in INDICES_INDIA if i["symbol"] in india_quotes]
    global_data = [global_quotes[i["symbol"]] for i in INDICES_GLOBAL if i["symbol"] in global_quotes]
    sectors_data = sorted([sector_quotes[s["symbol"]] for s in SECTORS if s["symbol"] in sector_quotes], key=lambda x: x["change_pct"], reverse=True)

    articles, seen_titles, needed_symbols, ticker_counts = [], set(), {}, Counter()
    for feed_info in RSS_FEEDS:
        parsed = feedparser.parse(feed_info["url"])
        for entry in parsed.entries[:18]:
            title = strip_html(entry.get("title", ""))
            if not title or title.lower() in seen_titles:
                continue
            seen_titles.add(title.lower())

            raw_summary = strip_html(entry.get("summary", ""))
            summary = clean_truncate(raw_summary, 185)
            text_lower = f"{title} {raw_summary}".lower()

            matched_tags = []
            for keyword, (label, yf_sym) in TICKER_MAP.items():
                if keyword in text_lower and all(t["symbol"] != yf_sym for t in matched_tags):
                    matched_tags.append({"label": label, "symbol": yf_sym})
                    needed_symbols[yf_sym] = label
                    ticker_counts[label] += 1

            category = feed_info["category"]
            if "ipo" in text_lower:
                category = "IPO"
            elif any(w in text_lower for w in ["q1", "q2", "q3", "q4", "earnings", "net profit", "results", "revenue"]):
                category = "Results"

            articles.append({
                "title": title,
                "summary": summary,
                "link": entry.get("link", "#"),
                "source": feed_info["name"],
                "category": category,
                "sentiment": detect_sentiment(f"{title} {raw_summary}"),
                "impact_score": 2,
                "event_type": category,
                "why_it_matters": "",
                "policy_flag": False,
                "policy_note": "",
                "related_sources": [],
                "published_iso": parse_iso_date(entry.get("published", "")),
                "tickers": matched_tags[:4],
            })

    articles.sort(key=lambda x: x["published_iso"], reverse=True)
    articles = articles[:40]

    stock_quotes = fetch_quotes([(label, sym) for sym, label in needed_symbols.items()], include_stats=True)
    for article in articles:
        for tag in article["tickers"]:
            q = stock_quotes.get(tag["symbol"])
            if q:
                tag["price"], tag["change_pct"] = q["price"], q["change_pct"]

    articles, brief_bullets, what_to_watch, brief_source, audio_ready = run_ai_enrichment(
        articles, india_data, global_data, sectors_data, ticker_counts
    )

    advances = sum(1 for q in stock_quotes.values() if q["change_pct"] >= 0)
    declines = sum(1 for q in stock_quotes.values() if q["change_pct"] < 0)
    movers = sorted(stock_quotes.values(), key=lambda x: x["change_pct"], reverse=True)
    signals = build_signals(stock_quotes)

    payload = {
        "date": today_str,
        "updated_at": now_utc.isoformat(),
        "is_weekend": is_weekend,
        "indices": india_data,
        "indices_global": global_data,
        "sectors": sectors_data,
        "breadth": {"advances": advances, "declines": declines},
        "signals": signals,
        "daily_brief": brief_bullets,
        "what_to_watch": what_to_watch,
        "brief_source": brief_source,
        "audio_available": audio_ready,
        "stock_quotes": stock_quotes,
        "top_gainers": [m for m in movers if m["change_pct"] > 0][:5],
        "top_losers": sorted([m for m in movers if m["change_pct"] < 0], key=lambda x: x["change_pct"])[:5],
        "count": len(articles),
        "articles": articles,
    }

    os.makedirs("data/archive", exist_ok=True)
    with open("data/news.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
    with open(f"data/archive/{today_str}.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)

    archive_files = sorted([fn.replace(".json", "") for fn in os.listdir("data/archive") if fn.endswith(".json")], reverse=True)[:30]
    with open("data/index.json", "w", encoding="utf-8") as f:
        json.dump({"dates": archive_files}, f, indent=2)

    print(f"Saved {today_str}: {len(articles)} clustered stories, brief={brief_source}, audio={audio_ready}.")


if __name__ == "__main__":
    main()
