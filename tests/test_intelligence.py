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

    def test_movement_full_pool_and_timing(self):
        q=quote("ABC.NS",change=2);q["company_name"]="ABC Industries Limited"
        q["history"]=[{"date":"2026-12-23","close":100},{"date":"2026-12-24","close":102}]
        peer=quote("PEER.NS",change=1)
        a=story("Mint","ABC Industries shares jump on plans to expand capacity",age=1,tickers=[{"symbol":"ABC.NS"}])
        a["link"]="https://example.com/catalyst"
        late=story("Mint","ABC Industries shares jump due to earnings",age=-2,tickers=[{"symbol":"ABC.NS"}]);late["link"]="https://example.com/late"
        d={"updated_at":NOW.isoformat(),"indices":[quote("^NSEI")],"stock_quotes":{q["symbol"]:q,peer["symbol"]:peer},"articles":[],"sectors":[]}
        enrich_snapshot(d,movement_candidates=[a,late])
        m=q["movement_analysis"]
        self.assertEqual(m["status"],"Publisher-attributed catalyst")
        self.assertIn("expand capacity",m["summary"])
        self.assertEqual([x["link"] for x in m["evidence"]],[a["link"]])
        self.assertEqual(d["articles"],[])
    def test_sector_and_index_participation_and_global_context(self):
        stocks=[quote("A.NS","Information Technology",3),quote("B.NS","Information Technology",-1),quote("C.NS","Information Technology",2)]
        s=quote("^CNXIT",change=1.5);s["label"]="IT"
        b=quote("^NSEI",change=.4);b["label"]="NIFTY 50"
        gold=quote("GC=F",change=1);gold["label"]="GOLD"
        yields=quote("^TNX",change=-.8);yields["label"]="US 10Y YIELD"
        d={"updated_at":NOW.isoformat(),"indices":[b],"indices_global":[gold,yields],"sectors":[s],"stock_quotes":{q["symbol"]:q for q in stocks},"articles":[]}
        enrich_snapshot(d)
        self.assertIn("2 of 3",s["movement_analysis"]["summary"])
        self.assertIn("A.NS",s["movement_analysis"]["summary"])
        self.assertIn("2 of 3",b["movement_analysis"]["summary"])
        self.assertIn("opportunity cost",gold["movement_analysis"]["summary"])
        self.assertEqual(d["intelligence"]["movement_scope"],{"stocks":3,"sectors":1,"indices":3})
        self.assertTrue(all(q["movement_analysis"]["summary"] for q in stocks+[s,b,gold,yields]))
    def test_parent_subsidiary_and_post_close_rejected(self):
        q=quote("CYIENT.NS",change=-5);q["company_name"]="Cyient Limited"
        a=story("Mint","Cyient DLM shares tumble due to guidance cut",tickers=[{"symbol":"CYIENT.NS"}])
        m=movement(q,quote("^NSEI"),[a],as_of=NOW)
        self.assertEqual(m["evidence"],[])
        a=story("Mint","CYIENT shares tumble due to guidance cut",age=-1,tickers=[{"symbol":"CYIENT.NS"}])
        m=movement(q,quote("^NSEI"),[a],as_of=NOW+timedelta(hours=2))
        self.assertEqual(m["evidence"],[])
    def test_peer_exclusion_and_missing_news(self):
        stocks=[quote("A.NS",change=8),quote("B.NS",change=1),quote("C.NS",change=1),quote("D.NS",change=1)]
        d={"updated_at":NOW.isoformat(),"indices":[quote("^NSEI")],"sectors":[],"stock_quotes":{q["symbol"]:q for q in stocks},"articles":[]}
        enrich_snapshot(d)
        m=stocks[0]["movement_analysis"]
        self.assertIn("7.00 percentage points",m["summary"])
        self.assertIn("no matched",m["status"])
        self.assertNotIn("No specific cause verified",m["summary"])

    def test_market_movement_ignores_year_end_roundups_and_lifestyle(self):
        q=quote("^NSEI",change=1)
        a=story("Mint","Which Nifty stock delivered the highest returns in 2026?")
        self.assertFalse(movement(q,None,[a],kind="index",as_of=NOW)["evidence"])
        sw=quote("SWIGGY.NS",change=2);sw["company_name"]="Swiggy Limited"
        a=story("ET","Swiggy delivery partner earns Rs 40 per order")
        self.assertFalse(movement(sw,None,[a],as_of=NOW)["evidence"])
        q=quote("HINDCOPPER.NS",change=2);q["company_name"]="Hindustan Copper Limited"
        a=story("NDTV","Video | Hindustan Copper announces expansion plans")
        self.assertIn("Hindustan Copper announces",movement(q,None,[a],as_of=NOW)["summary"])

if __name__=="__main__":unittest.main()

