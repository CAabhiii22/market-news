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
    {"label": "Fin Services", "symbol": "^CNXFIN"},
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


def strip_html(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", text or "")).strip()


def clean_truncate(text: str, limit: int = 180) -> str:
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
    if bull > bear:
        return "Bullish"
    if bear > bull:
        return "Bearish"
    return "Neutral"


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
    rs = avg_gain / avg_loss
    return round(100.0 - (100.0 / (1.0 + rs)), 1)


def fetch_quotes(symbol_list: list[tuple[str, str]], include_stats: bool = False) -> dict[str, dict]:
    out = {}
    for label, sym in symbol_list:
        try:
            ticker = yf.Ticker(sym)
            hist = ticker.history(period="3mo")
            closes = [round(float(v), 2) for v in hist["Close"].dropna().tolist()]
            if len(closes) < 2:
                continue

            prev_close = closes[-2]
            last_close = closes[-1]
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
                # 50-DMA & RSI
                if len(closes) >= 50:
                    dma50 = sum(closes[-50:]) / 50
                    entry["dma_50"] = round(dma50, 2)
                    entry["above_50dma"] = last_close >= dma50
                rsi = compute_rsi(closes, 14)
                if rsi is not None:
                    entry["rsi_14"] = rsi

                # 52-Week High / Low
                try:
                    info = ticker.fast_info
                    w52_high = getattr(info, "year_high", None)
                    w52_low = getattr(info, "year_low", None)
                    if w52_high and w52_low and w52_high > w52_low:
                        entry["high_52w"] = round(float(w52_high), 2)
                        entry["low_52w"] = round(float(w52_low), 2)
                except Exception:
                    pass

                # Volume Ratio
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
    if articles:
        bull = sum(1 for a in articles if a["sentiment"] == "Bullish")
        bear = sum(1 for a in articles if a["sentiment"] == "Bearish")
        tone = "cautiously constructive" if bull > bear else "defensive" if bear > bull else "balanced"
        bullets.append(
            f"Market narrative is {tone} — {bull} bullish versus {bear} bearish headlines across {len(articles)} stories."
        )
    nifty = next((i for i in india_data if i["label"] == "NIFTY 50"), None)
    bank = next((i for i in india_data if i["label"] == "BANK NIFTY"), None)
    if nifty and bank:
        bullets.append(
            f"NIFTY 50 settled at {nifty['price']:,.2f} ({nifty['change_pct']:+.2f}%); BANK NIFTY moved {bank['change_pct']:+.2f}%."
        )
    gold = next((i for i in global_data if i["label"] == "GOLD"), None)
    usd = next((i for i in global_data if i["label"] == "USD / INR"), None)
    if gold and usd:
        bullets.append(
            f"Macro pulse: Gold at ${gold['price']:,.2f} ({gold['change_pct']:+.2f}%), USD/INR at ₹{usd['price']:.2f} ({usd['change_pct']:+.2f}%)."
        )
    elif ticker_counts:
        top_names = ", ".join(name for name, _ in ticker_counts.most_common(3))
        bullets.append(f"Highest news concentration today: {top_names}.")
    return bullets


def build_ai_brief(india_data, global_data, sectors_data, articles, ticker_counts):
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return fallback_brief(india_data, global_data, articles, ticker_counts), "Rule-based"

    try:
        from google import genai
        client = genai.Client(api_key=api_key)
        headlines = "\n".join(f"- {a['title']}" for a in articles[:20])
        india_snap = ", ".join(f"{i['label']}: {i['price']} ({i['change_pct']:+.2f}%)" for i in india_data)
        global_snap = ", ".join(f"{i['label']}: {i['price']} ({i['change_pct']:+.2f}%)" for i in global_data)
        sector_snap = ", ".join(f"{s['label']}: {s['change_pct']:+.2f}%" for s in sectors_data)

        prompt = f"""You are a concise institutional equity strategist writing for AA Advisory's daily Markets dashboard.
Write exactly 3 crisp, calm, factual bullet points summarizing today's market setup. No hype, no markdown bolding, max 25 words per bullet.

India Indices: {india_snap}
Global & Macro: {global_snap}
Sectors: {sector_snap}
Top Headlines:
{headlines}

Return ONLY the 3 bullets, one per line, without leading dashes or numbers."""

        resp = client.models.generate_content(model="gemini-2.5-flash", contents=prompt)
        lines = [line.lstrip("-•*0123456789. ").strip() for line in (resp.text or "").splitlines() if line.strip()]
        if len(lines) >= 3:
            return lines[:3], "Gemini AI"
    except Exception as e:
        print(f"AI brief skipped ({e}); using fallback.")

    return fallback_brief(india_data, global_data, articles, ticker_counts), "Rule-based"


def main():
    now_utc = datetime.now(timezone.utc)
    today_str = now_utc.strftime("%Y-%m-%d")
    is_weekend = now_utc.weekday() >= 5

    india_quotes = fetch_quotes([(i["label"], i["symbol"]) for i in INDICES_INDIA])
    global_quotes = fetch_quotes([(i["label"], i["symbol"]) for i in INDICES_GLOBAL])
    sector_quotes = fetch_quotes([(s["label"], s["symbol"]) for s in SECTORS])

    india_data = [india_quotes[i["symbol"]] for i in INDICES_INDIA if i["symbol"] in india_quotes]
    global_data = [global_quotes[i["symbol"]] for i in INDICES_GLOBAL if i["symbol"] in global_quotes]
    sectors_data = sorted(
        [sector_quotes[s["symbol"]] for s in SECTORS if s["symbol"] in sector_quotes],
        key=lambda x: x["change_pct"],
        reverse=True,
    )

    articles = []
    seen_titles = set()
    needed_symbols = {}
    ticker_counts = Counter()

    for feed_info in RSS_FEEDS:
        parsed = feedparser.parse(feed_info["url"])
        for entry in parsed.entries[:18]:
            title = strip_html(entry.get("title", ""))
            if not title or title.lower() in seen_titles:
                continue
            seen_titles.add(title.lower())

            raw_summary = strip_html(entry.get("summary", ""))
            summary = clean_truncate(raw_summary, 180)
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

            published_iso = parse_iso_date(entry.get("published", ""))
            sentiment = detect_sentiment(f"{title} {raw_summary}")

            articles.append({
                "title": title,
                "summary": summary,
                "link": entry.get("link", "#"),
                "source": feed_info["name"],
                "category": category,
                "sentiment": sentiment,
                "published_iso": published_iso,
                "tickers": matched_tags[:4],
            })

    articles.sort(key=lambda x: x["published_iso"], reverse=True)
    articles = articles[:45]

    stock_quotes = fetch_quotes([(label, sym) for sym, label in needed_symbols.items()], include_stats=True)
    for article in articles:
        for tag in article["tickers"]:
            q = stock_quotes.get(tag["symbol"])
            if q:
                tag["price"] = q["price"]
                tag["change_pct"] = q["change_pct"]

    # Market Breadth across tracked stocks
    advances = sum(1 for q in stock_quotes.values() if q["change_pct"] >= 0)
    declines = sum(1 for q in stock_quotes.values() if q["change_pct"] < 0)

    movers = sorted(stock_quotes.values(), key=lambda x: x["change_pct"], reverse=True)
    top_gainers = [m for m in movers if m["change_pct"] > 0][:5]
    top_losers = sorted([m for m in movers if m["change_pct"] < 0], key=lambda x: x["change_pct"])[:5]

    weekly_movers = sorted(stock_quotes.values(), key=lambda x: x.get("week_pct", 0), reverse=True)
    signals = build_signals(stock_quotes)
    brief_bullets, brief_source = build_ai_brief(india_data, global_data, sectors_data, articles, ticker_counts)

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
        "brief_source": brief_source,
        "stock_quotes": stock_quotes,
        "top_gainers": top_gainers,
        "top_losers": top_losers,
        "weekly_gainers": weekly_movers[:5],
        "weekly_losers": sorted(weekly_movers, key=lambda x: x.get("week_pct", 0))[:5],
        "count": len(articles),
        "articles": articles,
    }

    os.makedirs("data/archive", exist_ok=True)
    with open("data/news.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)

    # Save dated archive snapshot
    archive_path = f"data/archive/{today_str}.json"
    with open(archive_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)

    # Update data/index.json with list of available dates (newest first, up to 30)
    archive_files = sorted(
        [fn.replace(".json", "") for fn in os.listdir("data/archive") if fn.endswith(".json")],
        reverse=True,
    )[:30]
    with open("data/index.json", "w", encoding="utf-8") as f:
        json.dump({"dates": archive_files}, f, indent=2)

    print(f"Saved {today_str} ({len(articles)} articles, {len(signals)} signals, breadth {advances}/{declines}).")


if __name__ == "__main__":
    main()
