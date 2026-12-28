import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit
from company_news import collect_company_news, parse_media, parse_official, search_url, host_allowed
from intelligence import movement

NOW=datetime(2026,12,28,10,tzinfo=timezone.utc)
def q(symbol,name,change=2):
    return {"symbol":symbol,"label":symbol.split(".")[0],"company_name":name,"sector":"Financial Services",
            "change_pct":change,"quote_date":"2026-12-28","history":[{"date":"2026-12-24","close":100},{"date":"2026-12-28","close":102}]}
ABC=q("ABC.NS","ABC Industries Limited")
XYZ=q("XYZ.NS","XYZ Finance Limited")
def article(title,age=1,source="https://www.reuters.com",link="https://news.google.com/rss/articles/abc"):
    return {"title":title,"source":{"href":source,"title":"Reuters"},"link":link,
            "published":(NOW-timedelta(hours=age)).isoformat()}
def filing(title,summary,age=1,link="https://nsearchives.nseindia.com/corporate/filing.pdf"):
    return {"title":title,"summary":summary,"link":link,"published":(NOW-timedelta(hours=age)).isoformat()}

class CompanyNewsTests(unittest.TestCase):
    def test_publisher_identity_date_and_materiality(self):
        entries=[
            article("ABC Industries wins major contract - Reuters"),
            article("XYZ Finance raises capital",source="https://reuters.com.evil.example"),
            article("XYZ Finance wins contract",age=200),
            article("XYZ Finance quarterly results",age=-1),
            article("XYZ Finance share price today"),
            article("ABC Industries wins order",link="https://untrusted.example/article"),
        ]
        rows=parse_media(entries,[ABC,XYZ],NOW)
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]["source"],"Reuters")
        self.assertEqual(rows[0]["tickers"][0]["symbol"],ABC["symbol"])
        self.assertFalse(host_allowed("https://nseindia.com.evil.example","nseindia.com"))
    def test_exchange_filing_and_routine_rejection(self):
        rows=parse_official([filing("ABC Industries Limited","Receipt of order worth Rs 100 crore"),
                             filing("XYZ Finance Limited","Closure of trading window"),
                             filing("XYZ Finance Limited","Loan agreement",link="https://fake.example/filing")],
                            [ABC,XYZ],NOW,"NSE announcements","nseindia.com")
        self.assertEqual(len(rows),1);self.assertTrue(rows[0]["primary_source"])
        m=movement(ABC,None,rows,as_of=NOW)
        self.assertEqual(m["status"],"Exchange disclosure; causation unverified")
        self.assertIn("Rs 100 crore",m["summary"])
    def test_subsidiary_identity_and_news_scope(self):
        parent=q("FOO.NS","Foo Industries Limited")
        child=q("FOOBANK.NS","Foo Industries Bank Limited")
        rows=parse_media([article("Foo Industries Bank announces quarterly results")],[parent],NOW,[parent,child])
        self.assertEqual(rows,[])
        rows=parse_media([article("Foo Industries Bank announces quarterly results")],[child],NOW,[parent,child])
        self.assertEqual(rows[0]["tickers"][0]["symbol"],child["symbol"])
        self.assertFalse(movement(parent,None,rows,as_of=NOW)["evidence"])
    def test_earlier_material_background_is_never_current_cause(self):
        rows=parse_media([article("ABC Industries reports revenue growth",age=5*24)],[ABC],NOW)
        m=movement(ABC,None,rows,as_of=NOW)
        self.assertIn("Earlier company",m["status"])
        self.assertIn("earnings expectations",m["summary"])
        self.assertFalse(m["evidence"][0]["same_session"])
        late=parse_media([article("ABC Industries wins order",age=-1)],[ABC],NOW)
        self.assertEqual(late,[])
    def test_group_coverage_cache_and_rotation(self):
        quotes={x["symbol"]:x for x in [ABC,XYZ]}
        calls=[]
        def fetch(url):
            calls.append(url)
            if "news.google.com" in url:
                term=parse_qs(urlsplit(url).query)["q"][0]
                return [article("ABC Industries wins order")] if "ABC Industries" in term else []
            return []
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"cache.json"
            rows,stats=collect_company_news(quotes,NOW,path,fetch,batch_size=2,max_individual_requests=1)
            self.assertEqual(stats["searched_symbols"],2)
            self.assertEqual(stats["companies_with_reports"],1)
            self.assertEqual(stats["targeted_symbols"],1)
            self.assertTrue(path.exists())
            _,stats2=collect_company_news(quotes,NOW+timedelta(minutes=10),path,fetch,batch_size=2,max_individual_requests=0)
            self.assertEqual(stats2["group_requests"],0)
            self.assertEqual(stats2["companies_with_reports"],1)
    def test_rate_limit_stops_group_and_followup_requests(self):
        def fetch(url):
            if "news.google.com" in url: raise HTTPError(url,429,"Too Many Requests",None,None)
            return []
        with tempfile.TemporaryDirectory() as tmp:
            _,stats=collect_company_news({ABC["symbol"]:ABC,XYZ["symbol"]:XYZ},NOW,Path(tmp)/"cache.json",fetch,batch_size=1)
            self.assertTrue(stats["rate_limited"])
            self.assertEqual(stats["individual_requests"],0)
            self.assertLessEqual(stats["group_requests"],2)

    def test_cooldown_retains_cache_and_checks_exchange(self):
        calls=[]
        def fetch(url):
            calls.append(url)
            if "news.google.com" in url: raise HTTPError(url,429,"Too Many Requests",None,None)
            return []
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/"cache.json"
            collect_company_news({ABC["symbol"]:ABC},NOW,path,fetch)
            calls.clear()
            _,stats=collect_company_news({ABC["symbol"]:ABC},NOW+timedelta(minutes=15),path,fetch)
            self.assertTrue(stats["cooldown_active"])
            self.assertFalse(any("news.google.com" in url for url in calls))
            self.assertTrue(calls)
    def test_static_pages_and_broker_views(self):
        rows=parse_media([article("Find ABC Industries quarterly earnings result"),
                          article("ABC Industries target price raised by brokerage after earnings")],[ABC],NOW)
        self.assertEqual(len(rows),1)
        self.assertEqual(rows[0]["evidence_type"],"brokerage view")
        self.assertNotEqual(movement(ABC,None,rows,as_of=NOW)["status"],"Publisher-attributed catalyst")

if __name__=="__main__":unittest.main()
