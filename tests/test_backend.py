import asyncio
import json
import os
import sys
import tempfile
import unittest

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

import httpx
import openpyxl
import pandas as pd

from backend.agents.listing_ai_agent import AIProcessor, _heuristic_enrich
from backend.main import _compute_summary, _load_history, app, jobs
from backend.prompts import (
    get_healthcheck_prompt,
    get_system_json_prompt,
    render_listing_normalization_prompt,
)
from backend.providers import mask_key
from backend.services.excel_generator import ExcelGenerator
from backend.services.geocoder import compute_nearby_pois, enrich_listings_coordinates, geocode_query, haversine_km
from backend.services.scraper import (
    PropertyScraper,
    _extract_rent_from_post_text,
    _parse_magicbricks_cards,
    _parse_squareyards_cards,
    _resolve_craigslist_subdomain,
    is_indian_location,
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
        self.assertEqual(parse_rent_amount("$95"), 95)
        self.assertEqual(parse_rent_amount("30k"), 30000)

    def test_extract_rent_from_post_text(self):
        self.assertEqual(_extract_rent_from_post_text("850 sqft apartment for rent, ₹25,000 per month"), 25000)
        self.assertIsNone(_extract_rent_from_post_text("Spacious 850 sqft flat near IT park"))

    def test_location_and_craigslist_aliases(self):
        loc, city, slug = parse_location_parts("Baner, Pune")
        self.assertEqual(loc, "Baner")
        self.assertEqual(city, "Pune")
        self.assertEqual(slug, "pune")
        self.assertEqual(_resolve_craigslist_subdomain("Dallas, TX"), "dallas")
        self.assertEqual(_resolve_craigslist_subdomain("LA, CA"), "losangeles")
        self.assertFalse(is_indian_location("Little India, Singapore"))
        self.assertTrue(is_indian_location("Baner, Pune"))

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

    def test_filter_and_deduplicate_distinct_rejections(self):
        scraper = PropertyScraper()
        raw = [
            {"title": "2 BHK Flat", "rent_value": 25000, "beds": "2", "furnishing": "Fully Furnished", "property_type": "Apartment", "link": "https://example.com/1", "source": "MagicBricks"},
            {"title": "2 BHK Flat", "rent_value": 25000, "beds": "2", "furnishing": "Fully Furnished", "property_type": "Apartment", "link": "https://example.com/2", "source": "MagicBricks"},
            {"title": "2 BHK Flat", "rent_value": 25000, "beds": "2", "furnishing": "Fully Furnished", "property_type": "Apartment", "link": "https://example.com/1", "source": "MagicBricks"},
            {"title": "2 BHK Expensive", "rent_value": 60000, "beds": "2", "furnishing": "Furnished", "property_type": "Apartment", "link": "https://example.com/3", "source": "MagicBricks"},
            {"title": "3 BHK In-Budget", "rent_value": 30000, "beds": "3", "furnishing": "Furnished", "property_type": "Apartment", "link": "https://example.com/4", "source": "MagicBricks"},
            {"title": "2 BHK Unfurnished", "rent_value": 22000, "beds": "2", "furnishing": "Unfurnished", "property_type": "Apartment", "link": "https://example.com/5", "source": "MagicBricks"},
            {"title": "2 BHK Villa", "rent_value": 28000, "beds": "2", "furnishing": "Furnished", "property_type": "Independent House", "link": "https://example.com/6", "source": "MagicBricks"},
        ]
        filtered = scraper._filter_and_deduplicate(
            raw, min_price=10000, max_price=40000, bhk="2", property_type="Apartment", furnishing="Furnished", max_results=10
        )
        # Should keep both distinct URLs (1 and 2) and reject duplicate URL, over-budget, 3 BHK, Unfurnished, and Villa
        self.assertEqual(len(filtered), 2)
        self.assertEqual([f["link"] for f in filtered], ["https://example.com/1", "https://example.com/2"])


class TestAIAndExcel(unittest.TestCase):
    def test_mask_key(self):
        self.assertEqual(mask_key("your_api_key_here"), "")
        self.assertEqual(mask_key("AIzaSyDummyKey123456"), "AIzaSy...3456")

    def test_heuristic_enrich_and_formula_safe_exports(self):
        parsed = _parse_magicbricks_cards(SAMPLE_MB_HTML, "Pune", "Baner")
        enriched = [_heuristic_enrich(parsed[0])]
        enriched[0]["name"] = "=1+1"
        self.assertIsInstance(enriched[0]["amenities"], list)
        self.assertIn("No Brokerage", enriched[0]["amenities"])

        with tempfile.TemporaryDirectory() as tmpdir:
            gen = ExcelGenerator(output_dir=tmpdir)
            xlsx_path = gen.generate(enriched, "unit_test", metadata={"location": "=SUM(1,2)"})
            csv_path = gen.generate_csv(enriched, "unit_test")
            self.assertTrue(os.path.exists(xlsx_path))
            self.assertTrue(os.path.exists(csv_path))

            wb = openpyxl.load_workbook(xlsx_path, data_only=False)
            self.assertEqual(wb["Rentals"]["A2"].data_type, "s")
            self.assertEqual(wb["Rentals"]["A2"].value, "=1+1")
            self.assertEqual(wb["Summary"]["B3"].data_type, "s")

            with open(csv_path, "r", encoding="utf-8-sig") as f:
                csv_text = f.read()
            self.assertIn("'=1+1", csv_text)

    def test_compute_summary_currency(self):
        summary = _compute_summary(
            [{"rent": "£1,700/mo", "rent_value": 1700, "listed_by": "By Owner"}],
            "London, UK",
        )
        self.assertEqual(summary["currency"], "£")
        self.assertEqual(summary["avg_rent"], 1700)

    def test_geocoder_and_coordinate_enrichment(self):
        dist = haversine_km(18.5590, 73.7868, 18.5913, 73.7389)  # Baner to Hinjawadi
        self.assertGreater(dist, 4.0)
        self.assertLess(dist, 9.0)

        async def _run():
            geo = await geocode_query("Baner, Pune", limit=3)
            self.assertTrue(len(geo) >= 1)
            self.assertAlmostEqual(geo[0]["lat"], 18.5590, places=2)

            items = [
                {"title": "2 BHK Flat", "price": "₹25,000/mo", "location": "Baner, Pune", "society": "Kalpataru Jade"},
                {"title": "3 BHK Flat", "price": "₹38,000/mo", "location": "Kharadi, Pune"},
                {"title": "2 BHK Salunke", "price": "₹33,000/mo", "location": "Salunke Vihar Road, Pune"},
                {"title": "Unknown Far Place", "price": "₹12,000/mo", "location": "NonexistentRemoteVillageXYZ"},
            ]
            enriched = await enrich_listings_coordinates(items, 18.5590, 73.7868, "Baner, Pune")
            self.assertEqual(len(enriched), 4)
            self.assertEqual(enriched[0].get("coord_precision"), "society")
            self.assertTrue(len(enriched[0].get("nearby_pois", [])) >= 3)
            self.assertIsNotNone(enriched[0].get("lat"))
            self.assertIsNotNone(enriched[0].get("distance_km"))
            self.assertLess(enriched[0]["distance_km"], 2.0)
            self.assertGreater(enriched[1]["distance_km"], 12.0)
            self.assertGreater(enriched[2]["distance_km"], 12.0)
            self.assertIsNone(enriched[3].get("lat"))
            self.assertIsNone(enriched[3].get("distance_km"))

            pois = compute_nearby_pois(18.5590, 73.7868)
            cats = {p["category"] for p in pois}
            self.assertIn("Metro", cats)
            self.assertIn("Hospital", cats)

            ai_enriched = _heuristic_enrich(enriched[0])
            self.assertEqual(ai_enriched["lat"], enriched[0]["lat"])
            self.assertEqual(ai_enriched["distance_km"], enriched[0]["distance_km"])

        asyncio.run(_run())


class TestFastAPIEndpoints(unittest.TestCase):
    def test_health_config_and_scoping(self):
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

                geo_res = await client.get("/geocode", params={"q": "Baner, Pune", "limit": 3})
                self.assertEqual(geo_res.status_code, 200)
                self.assertTrue(len(geo_res.json()["results"]) >= 1)

                cached_res = await client.get("/listings/cached", params={"location": "UnknownTestCityXYZ"})
                self.assertEqual(cached_res.status_code, 200)
                self.assertFalse(cached_res.json()["hit"])

                jobs["scoped-job"] = {
                    "id": "scoped-job",
                    "owner_id": "owner-a",
                    "status": "completed",
                    "created_at": "2026-11-28T00:00:00Z",
                    "query": {"location": "Pune"},
                    "results": [],
                }
                try:
                    deny = await client.get("/status/scoped-job", headers={"X-Client-Id": "owner-b"})
                    self.assertEqual(deny.status_code, 403)
                    allow = await client.get("/status/scoped-job", headers={"X-Client-Id": "owner-a"})
                    self.assertEqual(allow.status_code, 200)
                    list_b = await client.get("/jobs", headers={"X-Client-Id": "owner-b"})
                    self.assertFalse(any(j["id"] == "scoped-job" for j in list_b.json()))
                finally:
                    jobs.pop("scoped-job", None)

        asyncio.run(_check())

    def test_prompts_loaded_externally(self):
        self.assertEqual(get_healthcheck_prompt(), "Reply with OK")
        self.assertIn("JSON", get_system_json_prompt())
        rendered = render_listing_normalization_prompt([{"idx": 0, "title": "2 BHK Baner"}])
        self.assertIn("Normalize and enrich these rental property listings", rendered)
        self.assertIn("2 BHK Baner", rendered)

    def test_auth_flow_and_shortlist_sync(self):
        import httpx
        import backend.core.security as security_mod
        import backend.main as main_mod
        from backend.services.auth_store import AuthStore

        async def _check():
            with tempfile.TemporaryDirectory() as tmp:
                # Verify PostgreSQL DSN normalization & placeholder translation
                from unittest.mock import MagicMock, patch
                import psycopg

                fake_cursor = MagicMock()
                fake_cursor.fetchone.return_value = None
                fake_cursor.fetchall.return_value = []
                fake_conn = MagicMock()
                fake_conn.cursor.return_value = fake_cursor
                with patch.object(psycopg, "connect", return_value=fake_conn) as mock_pg:
                    pg_store = AuthStore(
                        os.path.join(tmp, "fallback.db"),
                        database_url="postgres://user:pass@localhost:5432/rentals",
                    )
                    self.assertEqual(pg_store.backend_name, "postgres")
                    self.assertEqual(pg_store.database_url, "postgresql://user:pass@localhost:5432/rentals")
                    self.assertEqual(pg_store._format_sql("SELECT * FROM users WHERE email = ?"), "SELECT * FROM users WHERE email = %s")
                    self.assertTrue(mock_pg.called)

                orig_store = security_mod.auth_store
                security_mod.auth_store = AuthStore(os.path.join(tmp, "test_auth.db"))
                try:
                    transport = httpx.ASGITransport(app=main_mod.app)
                    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                        bad_pw = await client.post(
                            "/auth/register",
                            json={"name": "A", "email": "invalid", "password": "123"},
                        )
                        self.assertEqual(bad_pw.status_code, 400)

                        reg = await client.post(
                            "/auth/register",
                            json={"name": "Shreyas", "email": "shreyas@example.com", "password": "secret123"},
                        )
                        self.assertEqual(reg.status_code, 200)
                        token = reg.json()["token"]
                        self.assertEqual(reg.json()["user"]["email"], "shreyas@example.com")

                        dup = await client.post(
                            "/auth/register",
                            json={"name": "Shreyas 2", "email": "shreyas@example.com", "password": "secret123"},
                        )
                        self.assertEqual(dup.status_code, 409)

                        bad_login = await client.post(
                            "/auth/login",
                            json={"email": "shreyas@example.com", "password": "wrongpassword"},
                        )
                        self.assertEqual(bad_login.status_code, 401)

                        login = await client.post(
                            "/auth/login",
                            json={"email": "SHREYAS@example.com", "password": "secret123"},
                        )
                        self.assertEqual(login.status_code, 200)
                        login_token = login.json()["token"]

                        me = await client.get("/auth/me", headers={"Authorization": f"Bearer {login_token}"})
                        self.assertEqual(me.status_code, 200)
                        self.assertEqual(me.json()["user"]["name"], "Shreyas")

                        unauth_sl = await client.get("/shortlist")
                        self.assertEqual(unauth_sl.status_code, 401)

                        sample_a = {"name": "2 BHK Baner", "rent": "₹30,000", "link": "https://example.com/1"}
                        sample_b = {"name": "3 BHK Wakad", "rent": "₹38,000", "link": "https://example.com/2"}
                        put_res = await client.put(
                            "/shortlist",
                            json={"items": [sample_a]},
                            headers={"Authorization": f"Bearer {login_token}"},
                        )
                        self.assertEqual(put_res.status_code, 200)
                        self.assertEqual(len(put_res.json()["items"]), 1)

                        merge_res = await client.post(
                            "/shortlist/merge",
                            json={"items": [sample_a, sample_b]},
                            headers={"Authorization": f"Bearer {login_token}"},
                        )
                        self.assertEqual(merge_res.status_code, 200)
                        self.assertEqual(len(merge_res.json()["items"]), 2)

                        out = await client.post("/auth/logout", headers={"Authorization": f"Bearer {login_token}"})
                        self.assertEqual(out.status_code, 200)

                        me_after = await client.get("/auth/me", headers={"Authorization": f"Bearer {login_token}"})
                        self.assertEqual(me_after.status_code, 401)
                        # Earlier registration token remains valid until logged out
                        me_other = await client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
                        self.assertEqual(me_other.status_code, 200)
                finally:
                    security_mod.auth_store = orig_store

        asyncio.run(_check())


if __name__ == "__main__":
    unittest.main()
