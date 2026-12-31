import unittest,os
from datetime import date
from unittest.mock import patch
import market_daily as md
HTML="""<table><tr><td></td><td><a>ABC <span>Mainboard</span> Alpha Ltd</a></td><td><span class="hidden">2027-01-04</span>28th – 30th Dec 2026</td><td>04 Jan 2027</td><td>₹52 – ₹57</td></tr>
<tr><td>XYZ SME Example</td><td>30th Dec – 2nd Jan 2027</td><td>04 Jan 2027</td><td>₹82</td></tr>
<tr><td>TEST Mainboard TestCo</td><td>To be announced</td><td>–</td></tr></table>"""
class DailyTests(unittest.TestCase):
    def test_calendar(self):
        rows=md.parse_calendar(HTML,date(2026,12,31))
        self.assertEqual(len(rows),3)
        self.assertEqual(rows[0]["listing_date"],"2027-01-04")
        self.assertEqual(rows[1]["open_date"],"2026-12-30")
        self.assertIsNone(rows[2]["open_date"])
        self.assertIsNone(md.issue_dates("31st – 32nd Dec 2026"))
    def test_failure(self):
        schedule=lambda row,day,year:dict(row,status="Closed")
        a=md.calendar("2026-12-31",{},schedule,lambda:HTML)
        b=md.calendar("2027-01-01",{"ipo_tracker":a},schedule,lambda:"blocked")
        self.assertTrue(b["stale"])
        self.assertEqual(b["as_of"],"2026-12-31")
        self.assertEqual(len(b["items"]),3)
    def test_ai_only_selects_valid_evidence(self):
        q=lambda:dict(label="Test",change_pct=3,vol_ratio=2,history=[{"close":i,"date":"2026-12-01"} for i in range(1,25)],quote_date="2026-12-31",movement_analysis={"evidence":[]})
        d=dict(stock_quotes={"a":q(),"b":q()},indices=[],indices_global=[],sectors=[])
        with patch.dict(os.environ,GEMINI_API_KEY="mock",MARKETS_AI_MODE="full"):
            md.explain(d,lambda batch,key:{"0":"volume","1":"invented cause"})
        self.assertEqual(d["movement_review"]["ai_selected"],1)
        self.assertNotIn("invented cause",str(d))
        self.assertIn("2.00×",d["stock_quotes"]["a"]["movement_analysis"]["summary"])
        with patch.dict(os.environ,GEMINI_API_KEY=""):
            md.explain(d)
        self.assertEqual(d["movement_review"]["data_analysis"],2)
