import unittest
from datetime import datetime,timezone,timedelta
from intelligence import curate, enrich_snapshot, story_analysis, movement, sector_outlook, market_summary

NOW=datetime(2026,12,24,11,tzinfo=timezone.utc)
def story(source,title,age=1,tickers=None):
    return {"source":source,"title":title,"summary":"","link":"https://example.com/story","published_iso":(NOW-timedelta(hours=age)).isoformat(),"impact_score":2,"tickers":tickers or []}
def quote(symbol,sector="Banking",change=1):
    return {"symbol":symbol,"label":symbol,"sector":sector,"quote_date":"2026-12-24","change_pct":change,"week_pct":1,"month_pct":2}
class IntelligenceTests(unittest.TestCase):
    def test_diversity_and_no_stale_or_future_story(self):
        news=[story("ET IPO",f"ET issue {i}") for i in range(40)]+[story("Moneycontrol",f"MC issue {i}",2) for i in range(8)]
        news += [story("Other","old",100),story("Other","future",-10)]
        got=curate(news,NOW,limit=12)
        self.assertEqual(len(got),12)
        self.assertGreaterEqual(sum(a["source"]=="Moneycontrol" for a in got),2)
        self.assertFalse(any(a["source"]=="Other" for a in got))
    def test_causal_uncertainty(self):
        a=story("Mint","Company jumps")
        self.assertEqual(story_analysis(a)["reason_status"],"Reported development")
        self.assertEqual(story_analysis(a)["driver"],"")
        a["title"]="Company jumps after earnings"
        self.assertEqual(story_analysis(a)["driver"],"")
        self.assertIn("earnings",story_analysis(a)["reader_summary"].lower())
        a["title"]="Company jumps on plans to expand capacity"
        self.assertTrue(story_analysis(a)["driver"])
    def test_headline_explanation_includes_concrete_facts_and_implications(self):
        a=story("Mint","Fintech IPO reports profit")
        a["summary"]="Firm reported profit of ₹201 crore versus a loss of ₹1,684 crore."
        a["editorial"]={"what_happened":"Firm reported profit of ₹201 crore.","why_it_matters":"The supplied headline/excerpt does not establish a cause."}
        x=story_analysis(a)
        self.assertIn("1,684",x["reader_summary"])
        self.assertIn("valuation",x["reader_summary"])
        self.assertNotIn("does not establish",x["reader_summary"])
        a["title"]="Firm announces a 1:1 bonus issue";a["summary"]="";a["editorial"]={}
        self.assertIn("does not itself create shareholder wealth",story_analysis(a)["reader_summary"])
    def test_market_summary_explains_breadth_and_sector_weakness(self):
        d={"indices":[quote("^NSEI",change=-1)],"breadth":{"advances":127,"declines":371},"sectors":[quote("IT",change=-2),quote("Metal",change=-.2)]}
        rows=market_summary(d)
        self.assertIn("371 of 498",rows[0]["text"])
        self.assertIn("All 2 quoted sector indices declined",rows[1]["text"])
        self.assertNotIn("price move alone",rows[0]["text"])
    def test_stock_context_and_same_date(self):
        q=quote("ABC.NS"); bench=quote("^NSEI",change=-1)
        a=story("Mint","ABC earnings",tickers=[{"symbol":"ABC.NS"}])
        old=story("ET","ABC yesterday",age=36,tickers=[{"symbol":"ABC.NS"}])
        m=movement(q,bench,[a,old],[0,1,2])
        self.assertEqual(m["relative_pp"],2)
        self.assertEqual(len(m["evidence"]),1)
        self.assertIn("unverified",m["status"])
        q["quote_date"]="2026-12-23"
        self.assertIsNone(movement(q,bench,[])["relative_pp"])
    def test_missing_inputs_no_score(self):
        q=quote("index");q.update(label="Banking",rs_week=1,rs_month=2)
        r=sector_outlook(q,[],quote("^NSEI"),[],NOW)
        self.assertIsNone(r["score"])
        self.assertEqual(r["coverage"],25)
    def test_all_rows_enriched_json_safe(self):
        import json
        bench=quote("^NSEI");q=quote("ABC.NS")
        d={"updated_at":NOW.isoformat(),"indices":[bench],"stock_quotes":{"ABC.NS":q},"articles":[story("Mint","RBI rate decision")],"sectors":[]}
        enrich_snapshot(d)
        self.assertEqual(d["intelligence"]["movement_coverage"],1)
        self.assertIn("analysis",d["articles"][0])
        self.assertIn("movement_analysis",q)
        json.dumps(d,allow_nan=False)
if __name__=="__main__":unittest.main()

