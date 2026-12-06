# Found Issues, Root Causes & Expected Results

This document records all defects uncovered during repository auditing, live testing, PR review, and local browser validation—along with their **Actual vs. Expected Results** and current status.

---

## Part 1: Resolved Issues (Fixed in PR #1 & PR #2)

### 1. Duplicate & Divergent Backend Modules
- **Status:** Fixed (`PR #1`)
- **Description:** The repository contained two competing sets of backend files (`main.py`, `scraper.py`, `ai_processor.py`, `excel_generator.py` at the root vs. older broken copies inside `backend/`). `backend/scraper.py` imported `stealth_async`, which does not exist in `playwright-stealth 2.0.3`, and missed the `bhk` filter.
- **Actual Result:** Running `backend/main.py` crashed or behaved differently from root `main.py`.
- **Expected Result:** A single canonical `backend/` package used by both `uvicorn backend.main:app` and root compatibility entrypoints.

### 2. Missing `bhk` Arguments in Facebook Scraper
- **Status:** Fixed (`PR #1`)
- **Description:** Root `scraper.py` called `_scrape_marketplace_listings(page, location, min_price, max_price)` and `_scrape_fb_groups(page, location, min_price, max_price)` without the required `bhk` positional argument, causing a `TypeError` caught silently as `return []`.
- **Actual Result:** Scraping silently returned `0` listings (`Empty DataFrame` in `downloads/*.xlsx`).
- **Expected Result:** `bhk` is passed cleanly to all scrapers and multi-source fallback (`MagicBricks`, `SquareYards`, `Craigslist`) returns real listings reliably.

### 3. Corrupted Card Text, Devanagari Numerals & Navigation Noise in Exports
- **Status:** Fixed (`PR #1`)
- **Description:** Previous card selectors captured Facebook navigation menus in Marathi (`"श्रेणीनुसार खरेदी करा..."`) and merged adjacent cards into single rows (`results/pune_rentals_live.xlsx`), while rents used Devanagari numerals (`₹२१,०००`).
- **Actual Result:** Exported spreadsheets contained UI chrome and mismatched prices/locations.
- **Expected Result:** Clean ASCII-normalized rents, structured per-listing fields, and accurate neighborhood names across India (`MagicBricks`, `SquareYards`) and international cities (`Craigslist`).

### 4. Retired Gemini Model `404` & `503` Failures Without Multi-Model Fallback
- **Status:** Fixed (`PR #1`, improved in `PR #2`)
- **Description:** `ai_processor.py` hardcoded `gemini-2.0-flash` and `gemini-pro`, both returning `404 NOT_FOUND`. Later, slow thinking models timed out on large batches.
- **Actual Result:** AI enrichment silently failed back to `"N/A"` placeholders.
- **Expected Result:** Dynamic Gemini model discovery prioritizing fast non-thinking `gemini-3.1-flash-lite` / `gemini-flash-lite-latest`, parallel batch processing, fallback across 6 free-tier AI providers (Gemini, Groq, OpenRouter, Cerebras, Mistral, Hugging Face), and deterministic heuristic enrichment.

### 5. CartoDB Map Tiles Showing `"API KEY REQUIRED"` Watermarks
- **Status:** Fixed (`PR #2`)
- **Description:** `basemaps.cartocdn.com` returned watermarked tiles reading `"API KEY REQUIRED carto.com/basemaps/apikey"` instead of street maps.
- **Actual Result:** Map background was unreadable in local testing without a paid Carto API key.
- **Expected Result:** Keyless OpenStreetMap tiles (`tile.openstreetmap.org`) render crisp street maps with a dark-mode filter and a Dark/Light toggle button—requiring zero map API keys.

### 6. Far-Away Localities Appearing Inside Narrow Map Radius Searches
- **Status:** Fixed (`PR #2`)
- **Description:** Two defects caused out-of-range Pune properties (e.g., Salunke Vihar Road, NIBM Annexe, Hadapsar) to appear inside a `10 km` Baner search:
  1. `_lookup_seed()` matched bare city keys (`"pune"`) before longer locality keys (`"salunke vihar, pune"`), snapping neighborhoods to Pune city center (`8.5 km` from Baner).
  2. Coordinate enrichment ran *before* AI locality extraction and snapped unresolved localities onto the search center pin.
- **Actual Result:** Properties ~15 km away appeared inside the `10 km` Baner radius circle.
- **Expected Result:** AI extracts accurate neighborhood names first, `_lookup_seed()` matches longest/most-specific locality keys first, unresolved localities do not snap to the search center, and only genuinely in-range properties appear on the map and card list.

### 7. Duplicate Leaflet Popups & Marker Flicker on Click/Hover
- **Status:** Fixed (`PR #2`)
- **Description:** `PropertyMap.tsx` included `hoveredIndex` and `selectedIndex` in the marker-creation `useEffect` dependency array, destroying and recreating all markers on hover/click and leaving two `.leaflet-popup-content` nodes in the DOM.
- **Actual Result:** Clicking a marker could leave duplicate popups and fail strict single-popup interaction.
- **Expected Result:** Markers are created only when `properties`/map bounds change; hover/selection updates only icon styles, keeping exactly one clean popup open.

### 8. Job Polling Stale-Response Race & Non-Functional UI Controls
- **Status:** Fixed (`PR #1` & `PR #2`)
- **Description:** Starting a new search before clearing `jobId` could receive a late `completed` response from the previous search; "View details", "Documentation", and "Go Pro" buttons had no handlers; search summary hardcoded `"Pune, Maharashtra"`.
- **Actual Result:** Second searches could freeze on `"pending"` and buttons did nothing.
- **Expected Result:** Race-safe polling with `cancelled` cleanup + `id` checks, working `PropertyDetailModal`, `DocsModal`, `AiSettingsModal`, live `FilterBar`, `AnalyticsDashboard`, and `ShortlistView`.

### 9. Blocking Event Loop During HTML Parsing & Formula Injection in Exports
- **Status:** Fixed (`PR #1`)
- **Description:** Parsing large HTML pages (`1.3 MB+`) synchronously on FastAPI's event loop stalled `/status/{job_id}` polling, and CSV/XLSX exports did not neutralize leading `=`, `+`, `-`, `@` formula characters.
- **Actual Result:** Polling timed out under load and spreadsheet exports could evaluate untrusted listing text as formulas.
- **Expected Result:** HTML parsing and Excel/CSV generation run in worker threads; CSV cells are neutralized with `'` and XLSX string cells use `data_type = "s"`.

---

## Part 2: Open Issues & SaaS Enhancements

### Issue A: Exact Building Coordinates Missing from Public Listing Cards
- **Status:** Open
- **Description:** Public search result cards on MagicBricks, SquareYards, and Craigslist expose neighborhood/society names rather than exact building `latitude`/`longitude`. Currently, `backend/geocoder.py` resolves neighborhood centroids with deterministic ~200 m jitter (`coord_precision: "neighborhood"`).
- **Actual Result:** Multiple flats in the same society/locality appear clustered around the neighborhood centroid rather than at exact street addresses.
- **Expected Result:** Resolve exact society/building coordinates (e.g., via optional detail-page `ld+json` `geo` extraction or society-level geocoding) while keeping search latency under 5 seconds.

### Issue B: Anti-Bot Gated Portals (`99acres`, `Housing.com`, `Facebook Marketplace`)
- **Status:** Open
- **Description:** `99acres` (`HTTP 403`) and `Housing.com` / `Makaan` (`HTTP 406 Security Alert`) block automated HTTP requests, and `Facebook Marketplace` requires authenticated user sessions/2FA checkpoints.
- **Actual Result:** Only `MagicBricks`, `SquareYards`, and `Craigslist` work reliably without user credentials.
- **Expected Result:** Add support for official partner feeds or user-supplied authenticated browser session exports without bypassing security controls or CAPTCHAs.

### Issue C: In-Memory Job Store & Single-Tenant `.env` Storage
- **Status:** Open
- **Description:** `backend/main.py` stores jobs in process memory (`jobs` dict + `downloads/jobs_history.json` limited to 15 terminal jobs) and persists AI keys in a local `.env` file.
- **Actual Result:** Works well for single-user local usage, but does not scale across multiple uvicorn workers or multi-tenant cloud SaaS deployments.
- **Expected Result:** Replace in-memory state and `.env` writes with SQLite/PostgreSQL + Redis job queue and per-tenant encrypted credential storage for hosted SaaS deployments.

### Issue D: Automated CI Workflow for Unit Tests, Build & Playwright E2E
- **Status:** Open
- **Description:** Backend unit tests (`tests/test_backend.py`) and frontend `tsc && vite build` are currently run manually, and Playwright UI tests are not yet wired into GitHub Actions.
- **Actual Result:** Regressions are only caught when tests are triggered manually before pushing.
- **Expected Result:** Add `.github/workflows/ci.yml` to run Python `unittest`, frontend `npm run build`, and headless Playwright smoke tests on mocked API fixtures for every push and PR.
