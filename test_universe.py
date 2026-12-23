"""Offline tests for constituent validation, fallback, batching and valuations."""
import pathlib, sys, tempfile, unittest
from datetime import datetime, timezone
from unittest.mock import patch
from types import SimpleNamespace
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
import market_universe as m

def fixture(start,count):
    return {f"CO{i}":{"symbol":f"CO{i}.NS","label":f"CO{i}","company_name":f"Company {i} Limited","sector":"Test sector"} for i in range(start,start+count)}

class Universe(unittest.TestCase):
    def test_csv_complete(self):
        raw="Company Name,Industry,Symbol,Series,ISIN Code\nExample Limited,Banking,EXAMPLE,EQ,INE001\n"
        self.assertEqual(m.parse_constituents(raw,1)["EXAMPLE"]["symbol"],"EXAMPLE.NS")
        with self.assertRaises(ValueError):m.parse_constituents(raw,500)
        with self.assertRaises(ValueError):m.parse_constituents("<html>blocked</html>",1)
        with self.assertRaises(ValueError):m.parse_constituents(raw+"Example Limited,Bank,EXAMPLE,EQ,INE001\n",2)

    def test_full_500_classification_and_cache(self):
        pools={"ind_nifty500list.csv":fixture(0,500),"ind_nifty100list.csv":fixture(0,100),"ind_niftymidcap150list.csv":fixture(100,150),"ind_niftysmallcap250list.csv":fixture(250,250)}
        with tempfile.TemporaryDirectory() as tmp:
            p=pathlib.Path(tmp)/"universe.json"
            now=datetime(2026,12,23,5,tzinfo=timezone.utc)
            with patch.object(m,"fetch_csv",side_effect=lambda f,n:(pools[f],"https://example.com/"+f)) as get:
                members,meta=m.build_membership(now,[("OLD","OLD.NS")],p)
            self.assertEqual(meta["verified_members"],500)
            self.assertEqual(len(members),501)
            self.assertEqual(members["CO0.NS"]["cap_group"],"Large cap")
            self.assertEqual(members["CO125.NS"]["cap_group"],"Mid cap")
            self.assertEqual(members["CO499.NS"]["cap_group"],"Small cap")
            self.assertEqual(get.call_count,4)
            with patch.object(m,"fetch_csv",side_effect=RuntimeError("offline")):
                members,meta=m.build_membership(now.replace(day=24),[("OLD","OLD.NS")],p)
            self.assertEqual(meta["verified_members"],500)
            self.assertIn("cached",meta["membership_status"])

    def test_legacy_fallback(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(m,"fetch_csv",side_effect=RuntimeError()):
            members,meta=m.build_membership(datetime.now(timezone.utc),[("OLD","OLD.NS")],pathlib.Path(tmp)/"universe.json",pathlib.Path(tmp)/"missing.csv")
            self.assertEqual(meta["verified_members"],0)
            self.assertEqual(len(members),1)

    def test_reference_fallback(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(m,"fetch_csv",side_effect=RuntimeError("offline")):
            members,meta=m.build_membership(datetime.now(timezone.utc),[("OLD","OLD.NS")],pathlib.Path(tmp)/"universe.json")
            self.assertEqual(meta["verified_members"],0)
            self.assertEqual(meta["reference_members"],500)
            self.assertEqual(len(members),501)
            self.assertEqual(sum(bool(x.get("reference_member")) for x in members.values()),500)

    def test_official_tolerance(self):
        rows="Company Name,Industry,Symbol,Series\n"+"".join(f"Company {i},Industry,CO{i},EQ\n" for i in range(501))
        self.assertEqual(len(m.parse_constituents(rows,500,tolerance=5)),501)
        with self.assertRaises(ValueError):m.parse_constituents(rows,500)

    def test_company_matcher(self):
        companies={"ABC.NS":{"label":"ABC","company_name":"ABC Chemicals Limited"},"XYZ.NS":{"label":"XYZ","company_name":"XYZ Banking Limited"}}
        matcher=m.company_matcher(companies,{})
        self.assertEqual(matcher("ABC Chemicals shares rise")[0]["symbol"],"ABC.NS")
        self.assertEqual(matcher("XYZ reports results")[0]["symbol"],"XYZ.NS")
        self.assertEqual(matcher("Alphabetical or abcde words"),[])

    def test_batched_500(self):
        # Fake dataframe implements the subset of yfinance's group-by-ticker interface.
        class Close:
            def dropna(self):return [1,2]
        class Hist:
            empty=False
            def __contains__(self,k):return k=="Close"
            def __getitem__(self,k):return Close()
        class Columns:
            nlevels=2
            def __init__(self,tickers):self.tickers=tickers
            def get_level_values(self,level):return self.tickers if level==0 else ["Close"]
        class Frame:
            empty=False
            def __init__(self,tickers):self.columns=Columns(tickers)
            def xs(self,*args,**kw):return Hist()
        calls=[]
        def download(tickers,**kwargs):
            calls.append((tickers,kwargs))
            return Frame(tickers)
        members={v["symbol"]:v for v in fixture(0,500).values()}
        with patch.object(m.time,"sleep"):
            rows=list(m.batched_histories(SimpleNamespace(download=download),members,{}))
        self.assertEqual(len(rows),500)
        self.assertEqual(len(calls),15)
        self.assertTrue(all(len(c[0])<=35 and c[1]["threads"]==4 for c in calls))

    def test_quote_calculation(self):
        # pandas is supplied by yfinance in production; skip only in the dependency-free CI unit environment.
        try:import pandas as pd
        except ImportError:self.skipTest("pandas unavailable")
        idx=pd.date_range("2025-12-01",periods=240,freq="B")
        f=pd.DataFrame({"Close":list(range(100,340)),"High":list(range(101,341)),"Low":list(range(99,339)),"Volume":[100]*240},index=idx)
        q=m.quote_from_frame({"label":"Test","symbol":"TEST.NS"},f,[],lambda c,p:55,lambda h,b:(1.2,18.4))
        self.assertEqual(q["price"],339)
        self.assertEqual(q["rsi_14"],55)
        self.assertEqual(q["high_52w"],340)
        self.assertEqual(len(q["history"]),132)
        self.assertEqual(q["vol_ratio"],1)
        self.assertEqual(q["beta"],1.2)

    def test_fundamental_rotation_and_groups(self):
        members={"A":{"label":"A","cap_group":"Large cap"},"B":{"label":"B","cap_group":"Large cap"}}
        quotes={"A":{"price":100,"change_pct":2},"B":{"price":200,"change_pct":-1}}
        g=m.breadth_groups(members,quotes)
        self.assertEqual(g["Large cap"]["average_change"],.5)
        self.assertEqual(g["Large cap"]["available"],2)
        fake=SimpleNamespace(Ticker=lambda s:SimpleNamespace(info={"trailingPE":20,"dividendRate":4,"returnOnEquity":.1}))
        now=datetime(2026,12,23,5,tzinfo=timezone.utc)
        with tempfile.TemporaryDirectory() as tmp:
            p=pathlib.Path(tmp)/"fund.json"
            self.assertEqual(m.rotate_fundamentals(fake,quotes,{},now,p,budget=1),1)
            self.assertEqual(quotes["A"]["pe"],20)
            self.assertEqual(quotes["A"]["div_yield"],4)
            self.assertEqual(m.rotate_fundamentals(fake,quotes,{},now,p,budget=1),2)
            self.assertEqual(quotes["B"]["div_yield"],2)

if __name__=="__main__":unittest.main()
