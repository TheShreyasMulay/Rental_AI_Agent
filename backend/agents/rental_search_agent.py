import asyncio

from backend.agents.listing_ai_agent import AIProcessor
from backend.core.config import DOWNLOADS_DIR
from backend.schemas.api import SearchRequest
from backend.services.excel_generator import ExcelGenerator
from backend.services.geocoder import enrich_listings_coordinates, resolve_location_center
from backend.services.job_service import (
    _append_log,
    _compute_summary,
    _save_history,
    jobs,
    save_city_cache_entry,
)
from backend.services.scraper import PropertyScraper


async def run_property_agent(job_id: str, request: SearchRequest) -> None:
    """Orchestrate property scraping, prompt-based AI enrichment, geocoding, and report export."""
    jobs[job_id]["status"] = "scraping"
    jobs[job_id]["progress_pct"] = 20
    _append_log(job_id, f"Starting property search for {request.location}...")

    try:
        center_lat = request.center_lat
        center_lng = request.center_lng
        if center_lat is None or center_lng is None:
            resolved = await resolve_location_center(request.location)
            if resolved:
                center_lat = resolved["lat"]
                center_lng = resolved["lng"]

        jobs[job_id]["map_center"] = {
            "lat": center_lat,
            "lng": center_lng,
            "radius_km": request.radius_km,
        }

        target_limit = min(max(request.max_results or 24, 1), 50)
        fetch_limit = 50 if (request.radius_km and request.radius_km > 0) else target_limit

        scraper = PropertyScraper()
        raw_data, source_stats = await scraper.scrape_all(
            location=request.location,
            min_price=request.min_price or 0,
            max_price=request.max_price or 0,
            bhk=request.bhk or "Any",
            property_type=request.property_type or "Any",
            furnishing=request.furnishing or "Any",
            sources=request.sources,
            max_results=fetch_limit,
            on_log=lambda m: _append_log(job_id, m),
        )
        jobs[job_id]["source_stats"] = source_stats

        if not raw_data:
            jobs[job_id]["status"] = "completed"
            jobs[job_id]["progress_pct"] = 100
            jobs[job_id]["results"] = []
            jobs[job_id]["summary"] = _compute_summary([], request.location)
            jobs[job_id]["ai_provider_used"] = "none"
            jobs[job_id]["ai_model_used"] = "none"
            _append_log(job_id, "No matching listings found for the selected filters.")
            _save_history()
            return

        jobs[job_id]["status"] = "processing_ai"
        jobs[job_id]["progress_pct"] = 55
        _append_log(job_id, f"Normalizing {len(raw_data)} listings with AI...")

        ai_agent = AIProcessor(
            preferred_provider=request.ai_provider,
            api_key_override=request.api_key,
        )
        structured_data = await ai_agent.process_listings(raw_data)
        jobs[job_id]["ai_provider_used"] = ai_agent.last_provider_used
        jobs[job_id]["ai_model_used"] = ai_agent.last_model_used
        _append_log(
            job_id,
            f"Enriched {len(structured_data)} listings using {ai_agent.last_provider_used} ({ai_agent.last_model_used}).",
        )

        _append_log(job_id, "Resolving map coordinates & distances...")
        structured_data = await enrich_listings_coordinates(
            structured_data, center_lat, center_lng, request.location
        )
        if request.radius_km and request.radius_km > 0 and center_lat is not None and center_lng is not None:
            in_range = [
                item
                for item in structured_data
                if item.get("distance_km") is not None and item["distance_km"] <= request.radius_km
            ]
            _append_log(
                job_id,
                f"Radius filter ({request.radius_km} km): {len(in_range)} of {len(structured_data)} listings within range.",
            )
            structured_data = in_range[:target_limit]
        else:
            structured_data = structured_data[:target_limit]

        if not structured_data:
            jobs[job_id]["status"] = "completed"
            jobs[job_id]["progress_pct"] = 100
            jobs[job_id]["results"] = []
            jobs[job_id]["summary"] = _compute_summary([], request.location)
            _append_log(job_id, "No listings fell inside the selected map radius.")
            _save_history()
            return

        jobs[job_id]["status"] = "generating_excel"
        jobs[job_id]["progress_pct"] = 85
        _append_log(job_id, "Generating styled Excel & CSV reports...")

        excel_gen = ExcelGenerator(output_dir=DOWNLOADS_DIR)
        loop = asyncio.get_event_loop()
        xlsx_ok = False
        csv_ok = False

        try:
            await loop.run_in_executor(
                None,
                lambda: excel_gen.generate(
                    structured_data,
                    job_id,
                    metadata={
                        "location": request.location,
                        "min_price": request.min_price,
                        "max_price": request.max_price,
                        "bhk": request.bhk,
                        "ai_provider_used": ai_agent.last_provider_used,
                        "ai_model_used": ai_agent.last_model_used,
                    },
                ),
            )
            xlsx_ok = True
        except Exception as exc:
            _append_log(job_id, f"Excel export failed: {exc}")

        try:
            await loop.run_in_executor(None, excel_gen.generate_csv, structured_data, job_id)
            csv_ok = True
        except Exception as exc:
            jobs[job_id]["csv_error"] = str(exc)
            _append_log(job_id, f"CSV export failed: {exc}")

        jobs[job_id]["status"] = "completed"
        jobs[job_id]["progress_pct"] = 100
        jobs[job_id]["results"] = structured_data
        jobs[job_id]["summary"] = _compute_summary(structured_data, request.location)
        if xlsx_ok:
            jobs[job_id]["download_url"] = f"/download/{job_id}"
        if csv_ok:
            jobs[job_id]["csv_url"] = f"/download/{job_id}?format=csv"
        _append_log(job_id, "Completed! Reports ready for download.")
        _save_history()
        if structured_data:
            save_city_cache_entry(request.location, jobs[job_id])

    except Exception as e:
        print(f"[Job {job_id}] Failed: {e}")
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["progress_pct"] = 100
        jobs[job_id]["error"] = str(e)
        _append_log(job_id, f"Error: {e}")
        _save_history()
