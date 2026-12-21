import json
import os
import re
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import feedparser
import yfinance as yf

# Public Indian market RSS feeds
RSS_FEEDS = [
    {"name": "Economic Times", "category": "Stocks", "url": "https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms"},
    {"name": "LiveMint Markets", "category": "Markets", "url": "https://www.livemint.com/rss/markets"},
    {"name": "Moneycontrol", "category": "Stocks", "url": "https://www.moneycontrol.com/rss/latestnews.xml"},
    {"name": "ET IPO", "category": "IPO", "url": "https://economictimes.indiatimes.com/markets/ipos/fpos/rssfeeds/14655708.cms"},
]

# Major Indian Market Indices
INDICES = [
    {"label": "NIFTY 50", "symbol": "^NSEI"},
    {"label": "SENSEX", "symbol": "^BSESN"},
    {"label": "BANK NIFTY", "symbol": "^NSEBANK"},
    {"label": "INDIA VIX", "symbol": "^INDIAVIX"},
]

# Expanded Nifty 50 + Popular NSE Tickers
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

def clean_truncate(text: str, limit: int = 190) -> str:
    if len(text) <= limit:
        return text
    cut = text[:limit].rsplit(" ", 1)[0]
    return cut.rstrip(",.;:- ") + "..."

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
            hist = yf.Ticker(sym).history(period="5d")
            if len(hist) >= 2:
                prev_close = float(hist["Close"].iloc[-2])
                last_close = float(hist["Close"].iloc[-1])
                diff = last_close - prev_close
                pct = (diff / prev_close) * 100
                out[sym] = {
                    "label": label,
                    "symbol": sym,
                    "price": round(last_close, 2),
                    "change": round(diff, 2),
                    "change_pct": round(pct, 2),
                }
        except Exception as e:
            print(f"Skipping {sym}: {e}")
    return out

def main():
    # 1. Fetch Index Snapshot
    index_quotes = fetch_quotes([(i["label"], i["symbol"]) for i in INDICES])
    indices_data = [index_quotes[i["symbol"]] for i in INDICES if i["symbol"] in index_quotes]

    # 2. Fetch News Articles
    articles = []
    seen_titles = set()
    needed_symbols = {}

    for feed_info in RSS_FEEDS:
        parsed = feedparser.parse(feed_info["url"])
        for entry in parsed.entries[:18]:
            title = strip_html(entry.get("title", ""))
            if not title or title.lower() in seen_titles:
                continue
            seen_titles.add(title.lower())

            raw_summary = strip_html(entry.get("summary", ""))
            summary = clean_truncate(raw_summary, 195)
            text_lower = f"{title} {raw_summary}".lower()

            matched_tags = []
            for keyword, (label, yf_sym) in TICKER_MAP.items():
                if keyword in text_lower and all(t["symbol"] != yf_sym for t in matched_tags):
                    matched_tags.append({"label": label, "symbol": yf_sym})
                    needed_symbols[yf_sym] = label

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

    # Sort newest first
    articles.sort(key=lambda x: x["published_iso"], reverse=True)
    articles = articles[:45]

    # 3. Fetch Stock Quotes for all matched tickers
    stock_quotes = fetch_quotes([(label, sym) for sym, label in needed_symbols.items()])
    for article in articles:
        for tag in article["tickers"]:
            q = stock_quotes.get(tag["symbol"])
            if q:
                tag["price"] = q["price"]
                tag["change_pct"] = q["change_pct"]

    # 4. Build Top Movers sidebar lists
    movers = sorted(stock_quotes.values(), key=lambda x: x["change_pct"], reverse=True)
    top_gainers = [m for m in movers if m["change_pct"] > 0][:5]
    top_losers = sorted([m for m in movers if m["change_pct"] < 0], key=lambda x: x["change_pct"])[:5]

    payload = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "indices": indices_data,
        "top_gainers": top_gainers,
        "top_losers": top_losers,
        "count": len(articles),
        "articles": articles,
    }

    os.makedirs("data", exist_ok=True)
    with open("data/news.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
    print(f"Saved {len(articles)} articles & {len(indices_data)} indices to data/news.json")

if __name__ == "__main__":
    main()
