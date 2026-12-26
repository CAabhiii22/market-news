from datetime import datetime,timezone,timedelta
import unittest
from news_editor import select
NOW=datetime(2026,12,26,11,tzinfo=timezone.utc)
def a(t,s="ET Economy",age=1,id=0):
    return {"title":t,"source":s,"link":"https://example.com/"+str(id),"published_iso":(NOW-timedelta(hours=age)).isoformat(),"impact_score":2}
class RankTests(unittest.TestCase):
    def test_priorities_and_staleness(self):
        rows=[a("Stocks to buy today: top stock picks",id=1),a("RBI monetary policy decision and repo rate",id=2),a("Company announces acquisition and capex",id=3),a("RBI rate cut old",age=100,id=4)]
        got=select(rows,NOW,4)
        self.assertEqual(got[0]["title"],rows[1]["title"])
        self.assertNotIn(rows[-1]["title"],[x["title"] for x in got])
        self.assertEqual(got[-1]["title"],rows[0]["title"])
    def test_cross_publisher_and_preservation(self):
        rows=[a("RBI announces new liquidity policy for banks","ET Economy",id=1),a("RBI announces new liquidity policy for banks","BusinessLine",id=2),a("RBI announces new liquidity policy for banks","Economic Times",id=3)]
        got=select(rows,NOW)
        self.assertEqual(len(got),1);self.assertEqual(got[0]["news_rank"]["publishers"],2);self.assertEqual(len(got[0]["related_sources"]),2)
    def test_source_diversity(self):
        got=select([a("Company announces profit "+str(i),id=i) for i in range(10)]+[a("Federal Reserve policy decision","Federal Reserve",id=20)],NOW,6)
        self.assertTrue(any(x["source"]=="Federal Reserve" for x in got))
if __name__=="__main__":unittest.main()
