import unittest, tempfile,json
from pathlib import Path
from market_review import reviews
def snap(day,price,prev=None):
 q={"symbol":"^NSEI","price":price,"quote_date":day,"change_pct":1,"history":[{"date":prev,"close":price-10}] if prev else []}
 return {"date":day,"indices":[q],"breadth":{"advances":20,"declines":10},"intelligence":{"scenarios":{"upside":"Check breadth"}}}
class Review(unittest.TestCase):
 def test_unique_sessions_and_accountability(self):
  with tempfile.TemporaryDirectory() as p:
   prior=snap("2026-12-24",100)
   Path(p,"2026-12-24.json").write_text(json.dumps(prior))
   # Weekend snapshot with same data should not double count.
   Path(p,"2026-12-25.json").write_text(json.dumps({**prior,"date":"2026-12-25"}))
   r=reviews(snap("2026-12-28",102,"2026-12-24"),p)
   self.assertEqual(r["weekly"]["sessions"],2);self.assertEqual(r["weekly"]["nifty_return_pct"],2)
   self.assertEqual(r["accountability"]["previous_quote"],"2026-12-24")
if __name__=="__main__":unittest.main()
