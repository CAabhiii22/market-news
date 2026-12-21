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


def fetch_quotes(symbol_list: list[tuple[str, str]]) -> dict[str, dict]:
    out = {}
    for label, sym in symbol_list:
        try:
            hist = yf.Ticker(sym).history(period="10d")
            closes = [round(float(v), 2) for v in hist["Close"].dropna().tolist()]
            if len(closes) >= 2:
                prev_close = closes[-2]
                last_close = closes[-1]
                diff = last_close - prev_close
                pct = (diff / prev_close) * 100
                out[sym] = {
                    "label": label,
                    "symbol": sym,
                    "price": round(last_close, 2),
                    "change": round(diff, 2),
                    "change_pct": round(pct, 2),
                    "sparkline": closes[-7:],
                }
        except Exception as e:
            print(f"Skipping {sym}: {e}")
    return out


def build_daily_brief(india_data, global_data, articles, ticker_counts):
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
        n_dir = "higher" if nifty["change_pct"] >= 0 else "lower"
        b_dir = "higher" if bank["change_pct"] >= 0 else "lower"
        bullets.append(
            f"NIFTY 50 settled {n_dir} ({nifty['change_pct']:+.2f}%) at {nifty['price']:,.2f}; BANK NIFTY moved {b_dir} ({bank['change_pct']:+.2f}%)."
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


def main():
    india_quotes = fetch_quotes([(i["label"], i["symbol"]) for i in INDICES_INDIA])
    global_quotes = fetch_quotes([(i["label"], i["symbol"]) for i in INDICES_GLOBAL])
    india_data = [india_quotes[i["symbol"]] for i in INDICES_INDIA if i["symbol"] in india_quotes]
    global_data = [global_quotes[i["symbol"]] for i in INDICES_GLOBAL if i["symbol"] in global_quotes]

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

    stock_quotes = fetch_quotes([(label, sym) for sym, label in needed_symbols.items()])
    for article in articles:
        for tag in article["tickers"]:
            q = stock_quotes.get(tag["symbol"])
            if q:
                tag["price"] = q["price"]
                tag["change_pct"] = q["change_pct"]

    movers = sorted(stock_quotes.values(), key=lambda x: x["change_pct"], reverse=True)
    top_gainers = [m for m in movers if m["change_pct"] > 0][:5]
    top_losers = sorted([m for m in movers if m["change_pct"] < 0], key=lambda x: x["change_pct"])[:5]

    payload = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "indices": india_data,
        "indices_global": global_data,
        "daily_brief": build_daily_brief(india_data, global_data, articles, ticker_counts),
        "stock_quotes": stock_quotes,
        "top_gainers": top_gainers,
        "top_losers": top_losers,
        "count": len(articles),
        "articles": articles,
    }

    os.makedirs("data", exist_ok=True)
    with open("data/news.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
    print(f"Saved {len(articles)} articles, {len(india_data)} India + {len(global_data)} global indices.")


if __name__ == "__main__":
    main()
