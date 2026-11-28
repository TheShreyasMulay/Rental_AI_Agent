import asyncio
import os
import sys
import tempfile
import unittest

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

import httpx
import pandas as pd

from backend.ai_processor import AIProcessor, _heuristic_enrich, mask_key
from backend.excel_generator import ExcelGenerator
from backend.main import app
from backend.scraper import (
    PropertyScraper,
    _parse_magicbricks_cards,
    _parse_squareyards_cards,
    normalize_digits,
    parse_location_parts,
    parse_rent_amount,
)


SAMPLE_MB_HTML = """
<div class="mb-srp__card">
  <div class="mb-srp__card__photo__fig--post">Posted: Yesterday</div>
  <div class="mb-srp__card__ads--name">Owner : Rajesh Kumar</div>
  <h2 class="mb-srp__card--title">2 BHK Flat for Rent in Baner, Pune</h2>
  <div class="mb-srp__card__price--amount">₹ 28,000</div>
  <div class="mb-srp__card__summary__list--item">
    <div class="mb-srp__card__summary--label">Furnishing</div>
    <div class="mb-srp__card__summary--value">Semi-Furnished</div>
  </div>
  <div class="mb-srp__card__summary__list--item">
    <div class="mb-srp__card__summary--label">Bathroom</div>
    <div class="mb-srp__card__summary--value">2</div>
  </div>
  <div class="mb-srp__card__summary__list--item">
    <div class="mb-srp__card__summary--label">Super Area</div>
    <div class="mb-srp__card__summary--value">1050 sqft</div>
  </div>
  <div class="mb-srp__card__summary__list--item">
    <div class="mb-srp__card__summary--label">Society</div>
    <div class="mb-srp__card__summary--value">Kalpataru Jade</div>
  </div>
  <div class="mb-srp__card--desc">Spacious 2 BHK apartment with no brokerage and covered parking.</div>
  <a href="/propertyDetails/baner-pune-123">View Property</a>
</div>
"""

SAMPLE_SY_HTML = """
<article>
  <span>Mahindra Tathawade</span>
  <h3>2 BHK Flat for Rent in Tathawade, Pune</h3>
  <span>₹ 25,000 / Per Month</span>
  <span>Config | 2 BHK + 2 Bath | Carpet Area 619 Sq.Ft. | Semi-Furnished | East Facing | 18th Floor | Parking | 1 Covered</span>
  <button>Contact Agent</button>
</article>
"""


class TestScraperParsing(unittest.TestCase):
    def test_normalize_devanagari_digits(self):
        self.assertEqual(normalize_digits("₹२१,०००"), "₹21,000")

    def test_parse_rent_amount(self):
        self.assertEqual(parse_rent_amount("₹ 25,000/mo"), 25000)
        self.assertEqual(parse_rent_amount("₹1.2 Lac"), 120000)
        self.assertEqual(parse_rent_amount("$2,450"), 2450)
        self.assertEqual(parse_rent_amount("30k"), 30000)

    def test_parse_location_parts(self):
        loc, city, slug = parse_location_parts("Baner, Pune")
        self.assertEqual(loc, "Baner")
        self.assertEqual(city, "Pune")
        self.assertEqual(slug, "pune")

    def test_parse_magicbricks_card(self):
        items = _parse_magicbricks_cards(SAMPLE_MB_HTML, "Pune", "Baner")
        self.assertEqual(len(items), 1)
        item = items[0]
        self.assertEqual(item["rent_value"], 28000)
        self.assertEqual(item["beds"], "2")
        self.assertEqual(item["baths"], "2")
        self.assertEqual(item["area_sqft"], "1050 sqft")
        self.assertEqual(item["furnishing"], "Semi-Furnished")
        self.assertEqual(item["listed_by"], "By Owner")
        self.assertTrue(item["link"].startswith("https://www.magicbricks.com/"))

    def test_parse_squareyards_card(self):
        items = _parse_squareyards_cards(SAMPLE_SY_HTML, "Pune", None)
        self.assertEqual(len(items), 1)
        item = items[0]
        self.assertEqual(item["rent_value"], 25000)
        self.assertEqual(item["beds"], "2")
        self.assertEqual(item["baths"], "2")
        self.assertEqual(item["area_sqft"], "619 sqft")
        self.assertEqual(item["listed_by"], "By Agent")

    def test_filter_and_deduplicate(self):
        scraper = PropertyScraper()
        raw = [
            {"title": "2 BHK Flat", "rent_value": 25000, "beds": "2", "source": "MagicBricks"},
            {"title": "2 BHK Flat", "rent_value": 25000, "beds": "2", "source": "MagicBricks"},
            {"title": "3 BHK Villa", "rent_value": 75000, "beds": "3", "source": "MagicBricks"},
        ]
        filtered = scraper._filter_and_deduplicate(
            raw, min_price=10000, max_price=40000, bhk="2", property_type="Any", furnishing="Any", max_results=10
        )
        self.assertEqual(len(filtered), 1)
        self.assertEqual(filtered[0]["title"], "2 BHK Flat")


class TestAIAndExcel(unittest.TestCase):
    def test_mask_key(self):
        self.assertEqual(mask_key("your_api_key_here"), "")
        self.assertEqual(mask_key("AIzaSyDummyKey123456"), "AIzaSy...3456")

    def test_heuristic_enrich_and_excel(self):
        parsed = _parse_magicbricks_cards(SAMPLE_MB_HTML, "Pune", "Baner")
        enriched = [_heuristic_enrich(parsed[0])]
        self.assertIsInstance(enriched[0]["amenities"], list)
        self.assertIn("No Brokerage", enriched[0]["amenities"])

        with tempfile.TemporaryDirectory() as tmpdir:
            gen = ExcelGenerator(output_dir=tmpdir)
            xlsx_path = gen.generate(enriched, "unit_test", metadata={"location": "Pune"})
            csv_path = gen.generate_csv(enriched, "unit_test")
            self.assertTrue(os.path.exists(xlsx_path))
            self.assertTrue(os.path.exists(csv_path))
            df = pd.read_excel(xlsx_path, sheet_name="Rentals")
            self.assertEqual(len(df), 1)
            self.assertEqual(df.iloc[0]["Listed By"], "By Owner")


class TestFastAPIEndpoints(unittest.TestCase):
    def test_health_and_config(self):
        async def _check():
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                res = await client.get("/health")
                self.assertEqual(res.status_code, 200)
                self.assertEqual(res.json()["status"], "ok")

                cfg = await client.get("/config/ai")
                self.assertEqual(cfg.status_code, 200)
                ids = [p["id"] for p in cfg.json()["providers"]]
                self.assertIn("gemini", ids)
                self.assertIn("groq", ids)
                self.assertIn("openrouter", ids)

                jobs_res = await client.get("/jobs")
                self.assertEqual(jobs_res.status_code, 200)
                self.assertIsInstance(jobs_res.json(), list)

        asyncio.run(_check())


if __name__ == "__main__":
    unittest.main()
