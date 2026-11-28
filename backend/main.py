import asyncio
import json
import os
import statistics
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv, set_key
from fastapi import BackgroundTasks, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from backend.ai_processor import (
    FREE_AI_PROVIDERS,
    PROVIDER_ORDER,
    AIProcessor,
    _is_valid_key,
    mask_key,
    test_provider_connection,
)
from backend.excel_generator import ExcelGenerator
from backend.scraper import PropertyScraper, is_indian_location

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV_PATH = os.path.join(BASE_DIR, ".env")
DOWNLOADS_DIR = os.path.join(BASE_DIR, "downloads")
HISTORY_PATH = os.path.join(DOWNLOADS_DIR, "jobs_history.json")

load_dotenv(ENV_PATH)
os.makedirs(DOWNLOADS_DIR, exist_ok=True)

app = FastAPI(title="Rental Property Agent API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

jobs: Dict[str, Dict[str, Any]] = {}


def _load_history() -> None:
    if os.path.exists(HISTORY_PATH):
        try:
            with open(HISTORY_PATH, "r", encoding="utf-8") as f:
                saved = json.load(f)
            if isinstance(saved, dict):
                jobs.update(saved)
        except Exception as e:
            print(f"[History] Could not load jobs history: {e}")


def _save_history() -> None:
    try:
        # Keep only latest 15 jobs on disk
        ordered = sorted(
            jobs.values(),
            key=lambda j: j.get("created_at", ""),
            reverse=True,
        )[:15]
        compact = {j["id"]: j for j in ordered if "id" in j}
        with open(HISTORY_PATH, "w", encoding="utf-8") as f:
            json.dump(compact, f, ensure_ascii=False, indent=2)
    except Exception as e:
        print(f"[History] Could not save jobs history: {e}")


_load_history()


class SearchRequest(BaseModel):
    location: str = Field(..., min_length=2)
    min_price: Optional[int] = 0
    max_price: Optional[int] = 100000
    bhk: Optional[str] = "Any"
    property_type: Optional[str] = "Any"
    furnishing: Optional[str] = "Any"
    sources: Optional[List[str]] = None
    ai_provider: Optional[str] = None
    api_key: Optional[str] = None
    max_results: Optional[int] = 24


class AIConfigUpdate(BaseModel):
    active_provider: Optional[str] = None
    keys: Optional[Dict[str, str]] = None


class AITestRequest(BaseModel):
    provider: str
    api_key: Optional[str] = None


def _compute_summary(results: List[Dict], location: str) -> Dict[str, Any]:
    rents = [r["rent_value"] for r in results if isinstance(r.get("rent_value"), (int, float)) and r["rent_value"] > 0]
    owner_count = sum(1 for r in results if r.get("listed_by") == "By Owner")
    agent_count = sum(1 for r in results if r.get("listed_by") == "By Agent")
    currency = "₹" if is_indian_location(location) else "$"
    return {
        "total": len(results),
        "currency": currency,
        "avg_rent": int(statistics.mean(rents)) if rents else None,
        "median_rent": int(statistics.median(rents)) if rents else None,
        "min_rent": int(min(rents)) if rents else None,
        "max_rent": int(max(rents)) if rents else None,
        "owner_count": owner_count,
        "agent_count": agent_count,
    }


def _append_log(job_id: str, msg: str) -> None:
    if job_id in jobs:
        ts = datetime.now().strftime("%H:%M:%S")
        jobs[job_id].setdefault("logs", []).append(f"[{ts}] {msg}")


async def run_property_agent(job_id: str, request: SearchRequest) -> None:
    jobs[job_id]["status"] = "scraping"
    jobs[job_id]["progress_pct"] = 20
    _append_log(job_id, f"Starting property search for {request.location}...")

    try:
        scraper = PropertyScraper()
        raw_data, source_stats = await scraper.scrape_all(
            location=request.location,
            min_price=request.min_price or 0,
            max_price=request.max_price or 0,
            bhk=request.bhk or "Any",
            property_type=request.property_type or "Any",
            furnishing=request.furnishing or "Any",
            sources=request.sources,
            max_results=min(max(request.max_results or 24, 1), 50),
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
        jobs[job_id]["progress_pct"] = 60
        _append_log(job_id, f"Normalizing {len(raw_data)} listings with AI...")

        ai_service = AIProcessor(
            preferred_provider=request.ai_provider,
            api_key_override=request.api_key,
        )
        structured_data = await ai_service.process_listings(raw_data)
        jobs[job_id]["ai_provider_used"] = ai_service.last_provider_used
        jobs[job_id]["ai_model_used"] = ai_service.last_model_used
        _append_log(
            job_id,
            f"Enriched {len(structured_data)} listings using {ai_service.last_provider_used} ({ai_service.last_model_used}).",
        )

        jobs[job_id]["status"] = "generating_excel"
        jobs[job_id]["progress_pct"] = 85
        _append_log(job_id, "Generating styled Excel & CSV reports...")

        excel_gen = ExcelGenerator(output_dir=DOWNLOADS_DIR)
        loop = asyncio.get_event_loop()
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
                    "ai_provider_used": ai_service.last_provider_used,
                    "ai_model_used": ai_service.last_model_used,
                },
            ),
        )
        await loop.run_in_executor(None, excel_gen.generate_csv, structured_data, job_id)

        jobs[job_id]["status"] = "completed"
        jobs[job_id]["progress_pct"] = 100
        jobs[job_id]["results"] = structured_data
        jobs[job_id]["summary"] = _compute_summary(structured_data, request.location)
        jobs[job_id]["download_url"] = f"/download/{job_id}"
        jobs[job_id]["csv_url"] = f"/download/{job_id}?format=csv"
        _append_log(job_id, "Completed! Reports ready for download.")
        _save_history()

    except Exception as e:
        print(f"[Job {job_id}] Failed: {e}")
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["progress_pct"] = 100
        jobs[job_id]["error"] = str(e)
        _append_log(job_id, f"Error: {e}")
        _save_history()


@app.get("/health")
async def health():
    load_dotenv(ENV_PATH, override=True)
    configured = [
        pid for pid in PROVIDER_ORDER if _is_valid_key(os.getenv(FREE_AI_PROVIDERS[pid]["env_var"], ""))
    ]
    return {
        "status": "ok",
        "active_provider": os.getenv("AI_PROVIDER", "auto"),
        "configured_providers": configured,
    }


@app.get("/config/ai")
async def get_ai_config():
    load_dotenv(ENV_PATH, override=True)
    providers = []
    for pid in PROVIDER_ORDER:
        cfg = FREE_AI_PROVIDERS[pid]
        raw_val = os.getenv(cfg["env_var"], "")
        providers.append(
            {
                "id": cfg["id"],
                "name": cfg["name"],
                "env_var": cfg["env_var"],
                "configured": _is_valid_key(raw_val),
                "masked_key": mask_key(raw_val),
                "signup_url": cfg["signup_url"],
                "free_tier": cfg["free_tier"],
                "default_model": cfg["default_model"],
                "notes": cfg["notes"],
            }
        )
    return {
        "active_provider": os.getenv("AI_PROVIDER", "auto"),
        "providers": providers,
    }


@app.post("/config/ai")
async def update_ai_config(payload: AIConfigUpdate):
    if not os.path.exists(ENV_PATH):
        with open(ENV_PATH, "w", encoding="utf-8") as f:
            f.write("")

    if payload.active_provider:
        prov = payload.active_provider.lower()
        if prov not in ["auto", "heuristic"] + PROVIDER_ORDER:
            raise HTTPException(status_code=400, detail=f"Unsupported provider: {prov}")
        set_key(ENV_PATH, "AI_PROVIDER", prov)
        os.environ["AI_PROVIDER"] = prov

    if payload.keys:
        allowed_vars = {cfg["env_var"] for cfg in FREE_AI_PROVIDERS.values()}
        for env_var, val in payload.keys.items():
            if env_var not in allowed_vars:
                continue
            cleaned = (val or "").strip()
            if cleaned:
                set_key(ENV_PATH, env_var, cleaned)
                os.environ[env_var] = cleaned

    return await get_ai_config()


@app.post("/config/ai/test")
async def test_ai_key(payload: AITestRequest):
    load_dotenv(ENV_PATH, override=True)
    prov = payload.provider.lower()
    if prov not in FREE_AI_PROVIDERS:
        raise HTTPException(status_code=400, detail=f"Unknown provider: {prov}")
    key = payload.api_key.strip() if payload.api_key else os.getenv(FREE_AI_PROVIDERS[prov]["env_var"], "")
    return await test_provider_connection(prov, key)


@app.post("/search")
async def start_search(request: SearchRequest, background_tasks: BackgroundTasks):
    job_id = str(uuid.uuid4())
    jobs[job_id] = {
        "id": job_id,
        "status": "pending",
        "progress_pct": 5,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "query": {
            "location": request.location,
            "min_price": request.min_price,
            "max_price": request.max_price,
            "bhk": request.bhk,
            "property_type": request.property_type,
            "furnishing": request.furnishing,
            "sources": request.sources,
        },
        "logs": [],
        "source_stats": {},
    }
    background_tasks.add_task(run_property_agent, job_id, request)
    return {"job_id": job_id}


@app.get("/status/{job_id}")
async def get_status(job_id: str):
    if job_id not in jobs:
        raise HTTPException(status_code=404, detail="Job not found")
    return jobs[job_id]


@app.get("/jobs")
async def list_jobs():
    ordered = sorted(jobs.values(), key=lambda j: j.get("created_at", ""), reverse=True)[:15]
    return [
        {
            "id": j["id"],
            "status": j.get("status"),
            "created_at": j.get("created_at"),
            "query": j.get("query", {}),
            "count": len(j.get("results", [])),
            "ai_provider_used": j.get("ai_provider_used"),
            "download_url": j.get("download_url"),
        }
        for j in ordered
    ]


@app.get("/download/{job_id}")
async def download_file(job_id: str, format: str = Query(default="xlsx")):
    if job_id not in jobs or jobs[job_id].get("status") != "completed":
        raise HTTPException(status_code=404, detail="File not ready")

    ext = "csv" if format.lower() == "csv" else "xlsx"
    file_path = os.path.join(DOWNLOADS_DIR, f"{job_id}.{ext}")
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File missing")

    loc_slug = (jobs[job_id].get("query", {}).get("location") or "rentals").split(",")[0].strip().lower().replace(" ", "_")
    return FileResponse(file_path, filename=f"{loc_slug}_rentals_{job_id[:8]}.{ext}")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=False)
