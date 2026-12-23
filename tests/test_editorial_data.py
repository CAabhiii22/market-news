import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from editorial_data import capture_edition, refresh_economy

class EditorialTests(unittest.TestCase):
    def test_capture_and_immutability(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            stamp=lambda h,m: datetime(2026,12,23,h,m,tzinfo=ZoneInfo("Asia/Kolkata"))
            data={"date":"2026-12-23","indices":[{"symbol":"^NSEI","quote_date":"2026-12-22","price":100}],"daily_brief":["Original"],"updated_at":stamp(8,22).isoformat()}
            self.assertIsNone(capture_edition(data,stamp(8,22),root,finished=stamp(9,16)))
            self.assertEqual(capture_edition(data,stamp(8,22),root,finished=stamp(8,30)),"opening")
            data["daily_brief"]=["Changed"]
            capture_edition(data,stamp(8,47),root)
            self.assertEqual(json.loads((root/"editions/2026-12-23-opening.json").read_text())["daily_brief"],["Original"])
            self.assertIsNone(capture_edition(data,stamp(15,52),root))
            data["indices"][0]["quote_date"]="2026-12-23"
            self.assertIsNone(capture_edition(data,stamp(14,22),root))
            self.assertEqual(capture_edition(data,stamp(15,52),root),"closing")
            data["holiday"]="Holiday"
            self.assertIsNone(capture_edition(data,stamp(16,15),root))
    def test_economy_failed_refresh(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            def fail(*args,**kwargs): raise OSError("offline")
            now=datetime(2026,12,23,17,0)
            refresh_economy(now,root,fail)
            value=json.loads((root/"economy_history.json").read_text())
            self.assertEqual(value["series"],{})
            self.assertEqual(value["last_attempt"],now.isoformat())

if __name__=="__main__":unittest.main()
