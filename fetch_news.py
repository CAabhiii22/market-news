import json
import os
import re
from datetime import datetime, timezone
import feedparser
import yfinance as yf

# Public RSS feeds (add or swap any RSS URLs you prefer)
RSS_FEEDS = [
    {"name": "Economic Times", "category": "Stocks", "url": "https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms"},
    {"name": "LiveMint Markets", "category": "Markets", "url": "https://www.livemint.com/rss/markets"},
    {"name": "Moneycontrol", "category": "Stocks", "url": "https://www.moneycontrol.com/rss/latestnews.xml"},
]

# Common keyword -> NSE Yahoo Finance ticker mapping
TICKER_MAP = {
    "reliance": ("RELIANCE", "RELIANCE.NS"),
    "tcs": ("TCS", "TCS.NS"),
    "infosys": ("INFY", "INFY.NS"),
    "hdfc bank": ("HDFCBANK", "HDFCBANK.NS"),
    "icici bank": ("ICICIBANK", "ICICIBANK.NS"),
    "sbi": ("SBIN", "SBIN.NS"),
    "state bank": ("SBIN", "SBIN.NS"),
    "wipro": ("WIPRO", "WIPRO.NS"),
    "itc": ("ITC", "ITC.NS"),
    "tata motors": ("TATAMOTORS", "TATAMOTORS.NS"),
    "bharti airtel": ("BHARTIARTL", "BHARTIARTL.NS"),
    "airtel": ("BHARTIARTL", "BHARTIARTL.NS"),
    "adani": ("ADANIENT", "ADANIENT.NS"),
    "zomato": ("ETERNAL", "ETERNAL.NS"),
    "l&t": ("LT", "LT.NS"),
    "axis bank": ("AXISBANK", "AXISBANK.NS"),
    "kotak": ("KOTAKBANK", "KOTAKBANK.NS"),
    "bajaj finance": ("BAJFINANCE", "BAJFINANCE.NS"),
    "maruti": ("MARUTI", "MARUTI.NS"),
}

def strip_html(text: str) -> str:
    return re.sub(r"<[^>]+>", "", text or "").strip()

def get_ticker_changes(symbols: set[str]) -> dict[str, dict]:
    quotes = {}
    for yf_symbol in symbols:
        try:
            hist = yf.Ticker(yf_symbol).history(period="5d")
            if len(hist) >= 2:
                prev_close = float(hist["Close"].iloc[-2])
                last_close = float(hist["Close"].iloc[-1])
                pct = ((last_close - prev_close) / prev_close) * 100
                quotes[yf_symbol] = {
                    "price": round(last_close, 2),
                    "change_pct": round(pct, 2),
                }
        except Exception as e:
            print(f"Skipping {yf_symbol}: {e}")
    return quotes

def main():
    articles = []
    seen_titles = set()
    needed_symbols = set()

    for feed_info in RSS_FEEDS:
        parsed = feedparser.parse(feed_info["url"])
        for entry in parsed.entries[:15]:
            title = entry.get("title", "").strip()
            if not title or title.lower() in seen_titles:
                continue
            seen_titles.add(title.lower())

            summary = strip_html(entry.get("summary", ""))[:220]
            text_lower = f"{title} {summary}".lower()

            # Match tickers mentioned in headline/summary
            matched_tags = []
            for keyword, (label, yf_sym) in TICKER_MAP.items():
                if keyword in text_lower and all(t["symbol"] != yf_sym for t in matched_tags):
                    matched_tags.append({"label": label, "symbol": yf_sym})
                    needed_symbols.add(yf_sym)

            # Simple category inference
            category = feed_info["category"]
            if "ipo" in text_lower:
                category = "IPO"
            elif any(w in text_lower for w in ["q1", "q2", "q3", "q4", "profit", "earnings", "results"]):
                category = "Results"

            published = entry.get("published", "")
            articles.append({
                "title": title,
                "summary": summary,
                "link": entry.get("link", "#"),
                "source": feed_info["name"],
                "category": category,
                "published": published,
                "tickers": matched_tags[:3],
            })

    # Attach live daily % change to matched tickers
    quotes = get_ticker_changes(needed_symbols)
    for article in articles:
        for tag in article["tickers"]:
            q = quotes.get(tag["symbol"])
            if q:
                tag["price"] = q["price"]
                tag["change_pct"] = q["change_pct"]

    payload = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "count": len(articles),
        "articles": articles[:40],
    }

    os.makedirs("data", exist_ok=True)
    with open("data/news.json", "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2, ensure_ascii=False)
    print(f"Saved {len(payload['articles'])} articles to data/news.json")

if __name__ == "__main__":
    main()
