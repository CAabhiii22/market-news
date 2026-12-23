"""Offline tests: official links, missing dates, cache-on-outage."""
import importlib.util
import pathlib
import sys
import types
import unittest
from unittest.mock import patch

for package in ("feedparser", "yfinance"):
    if importlib.util.find_spec(package) is None:
        stub = types.ModuleType(package)
        stub.__spec__ = importlib.util.spec_from_loader(package, loader=None)
        sys.modules[package] = stub
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import fetch_news as m

class OfficialFeeds(unittest.TestCase):
    def test_domain_validation(self):
        self.assertTrue(m.trusted_official_url("https://www.sebi.gov.in/a", "sebi.gov.in"))
        self.assertFalse(m.trusted_official_url("https://sebi.gov.in.evil.example/a", "sebi.gov.in"))
        self.assertFalse(m.trusted_official_url("https://sebi.gov.in@evil.example/a", "sebi.gov.in"))

    def test_entry_without_date(self):
        data = types.SimpleNamespace(entries=[
            {"title": "Official notice", "link": "https://www.sebi.gov.in/a"},
            {"title": "Bad link", "link": "https://example.com/a"},
            {"title": "Duplicate", "link": "https://www.sebi.gov.in/a"},
        ])
        rows = m.official_entries(data, "SEBI", "Circulars", "sebi.gov.in")
        self.assertEqual(len(rows), 1)
        self.assertIsNone(rows[0]["published_iso"])
        self.assertEqual(rows[0]["source_kind"], "official_feed")

    def test_outage_retains_cached_source(self):
        prior = {"advisory_updates": {"items": [{"title":"Cached","source":"SEBI","link":"https://www.sebi.gov.in/a"}],
                                      "feeds":[{"source":"SEBI","as_of":"2026-12-22"}]}}
        with patch.object(m,"urlopen",side_effect=OSError("offline")):
            result = m.fetch_official_updates(prior,"2026-12-23")
        self.assertEqual(result["items"][0]["title"],"Cached")
        self.assertFalse(result["feeds"][0]["ok"])
        self.assertEqual(result["feeds"][0]["as_of"],"2026-12-22")
        self.assertEqual(len(result["feeds"]),3)

if __name__=="__main__":
    unittest.main()
