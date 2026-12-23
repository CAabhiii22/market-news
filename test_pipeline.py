"""Offline regression checks; no live feeds, API key or external requests."""
import importlib.util
import math
import pathlib
import sys
import types
import unittest

# The computations are independent of the two network-bound dependencies.
for package in ("feedparser", "yfinance"):
    if importlib.util.find_spec(package) is None:
        sys.modules[package] = types.ModuleType(package)
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import fetch_news as m


def history(dates, closes):
    return [{"date": d, "close": c} for d, c in zip(dates, closes)]


class AnalyticsTests(unittest.TestCase):
    def test_common_session_intervals(self):
        a = history(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"], [100, 103, 110, 121])
        b = history(["2026-12-01", "2026-12-03", "2026-12-04"], [100, 110, 121])
        x, y = m.aligned_returns(a, b)
        self.assertEqual(len(x), 2)
        self.assertEqual(x, y)
        self.assertAlmostEqual(x[0], .10)

    def test_correlation_and_missing(self):
        a = [i / 100 for i in range(10)]
        self.assertEqual(m.return_correlation(a, a), 1)
        self.assertEqual(m.return_correlation(a, [-v for v in a]), -1)
        self.assertIsNone(m.return_correlation(a, [1] * 10))
        self.assertIsNone(m.return_correlation(a[:3], a[:3]))
        mat = m.compute_correlation_matrix([{"label":"A","symbol":"A"}], [])
        self.assertEqual(mat["matrix"], [[None]])
        self.assertEqual(mat["symbols"], ["A"])

    def test_dated_risk(self):
        from datetime import date, timedelta
        dates = [(date(2026, 1, 1)+timedelta(days=i)).isoformat() for i in range(40)]
        values = [100 + i + (i % 3) * 2 for i in range(40)]
        series = history(dates, values)
        beta, vol = m.history_risk(series, series)
        self.assertEqual(beta, 1.0)
        self.assertTrue(math.isfinite(vol) and vol > 0)
        self.assertIsNone(m.history_risk(series, [])[0])
        self.assertEqual(m.compute_rsi([100]*20), 50)

    def test_conviction_components_and_tags(self):
        quotes = {"A":{"label":"A","symbol":"A","price":100,"change_pct":-2,"week_pct":3,"above_50dma":True,"rsi_14":54,"vol_ratio":1.7,"high_52w":102}}
        news = [{"sentiment":"Bullish","tickers":[{"symbol":"A"}]}]
        results = m.compute_conviction_and_signals(quotes, news)
        q = quotes["A"]
        self.assertEqual(q["conviction"], min(100, sum(q["conviction_factors"].values())))
        self.assertEqual(q["news_sentiment"], "Bullish")
        self.assertIn("Divergence: Sell-the-News", [t["name"] for t in results[0]["tags"]])
        self.assertEqual(q["conviction_factors"]["news"], 6)

    def test_macro_driver_breakdown(self):
        india = [{"label":"INDIA VIX", "price":13.5}]
        globals = [{"label":"S&P 500","change_pct":.5},{"label":"USD / INR","change_pct":.4}]
        result = m.compute_macro_regime(india, globals, {"advances":8,"declines":2,"unchanged":1})
        self.assertEqual(result["raw_score"], 50 + sum(d["points"] for d in result["drivers"]))
        self.assertEqual(result["score"], min(100, max(0,result["raw_score"])))
        self.assertEqual(len(result["drivers"]),4)

    def test_ipo_is_explicitly_seeded(self):
        self.assertFalse(m.build_ipo_tracker([])["is_live"])
        self.assertEqual(m.build_ipo_tracker([])["as_of"], "2026-12-22")

    def test_reuse_story_annotations(self):
        old = {"link": "https://example.com/news", "title": "Report", "source": "Publisher",
               "summary": "Original", "impact_score": 5, "why_it_matters": "Explanation",
               "tickers": [{"price": 1}]}
        story = {**old, "impact_score": 2, "why_it_matters": "", "tickers": [{"price": 2}]}
        m.reuse_story_annotations([story], {"articles": [old]})
        self.assertEqual(story["impact_score"], 5)
        self.assertEqual(story["tickers"][0]["price"], 2)
        revised = {**story, "summary": "Revised", "impact_score": 2, "why_it_matters": ""}
        m.reuse_story_annotations([revised], {"articles": [old]})
        self.assertEqual(revised["impact_score"], 2)

    def test_ipo_schedule_rolls_forward(self):
        d = m.build_ipo_tracker([], "2026-12-23")
        items={x["name"]:x for x in d["items"]}
        for name in ("Anjali Labtech","NDR InvIT Trust","Apar Advertisers"):
            self.assertEqual(items[name]["status"],"Closed")
            self.assertEqual(items[name]["close_date"],"2026-12-22")
        self.assertEqual(items["Supreet Chemicals"]["status"],"Open")
        self.assertEqual(items["Eco Fuel Systems"]["status"],"Open")
        self.assertIn("cutoff",items["Eco Fuel Systems"]["note"])
        self.assertEqual(items["Transline Technologies"]["status"],"Upcoming")
        self.assertTrue(all(x["status"]=="Closed" for x in m.build_ipo_tracker([], "2027-01-01")["items"]))

    def test_numeric_sanitization(self):
        self.assertIsNone(m.safe_number(float("nan")))
        self.assertIsNone(m.safe_number(float("inf")))
        self.assertEqual(m.safe_number(1.234), 1.23)


if __name__ == "__main__":
    unittest.main()
