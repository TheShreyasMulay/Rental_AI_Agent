import asyncio
import json
import os
import secrets
import statistics
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv, set_key
from fastapi import BackgroundTasks, FastAPI, Header, HTTPException, Query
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
from backend.auth import AuthStore
from backend.excel_generator import ExcelGenerator
from backend.geocoder import (
    enrich_listings_coordinates,
    geocode_query,
    resolve_location_center,
    reverse_geocode,
)
from backend.scraper import PropertyScraper, is_indian_location

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENV_PATH = os.path.join(BASE_DIR, ".env")
DOWNLOADS_DIR = os.path.join(BASE_DIR, "downloads")
HISTORY_PATH = os.path.join(DOWNLOADS_DIR, "jobs_history.json")
CITY_CACHE_PATH = os.path.join(DOWNLOADS_DIR, "city_cache.json")
MAX_RETAINED_TERMINAL_JOBS = 15

load_dotenv(ENV_PATH, override=False)
os.makedirs(DOWNLOADS_DIR, exist_ok=True)
auth_store = AuthStore(os.getenv("RENTAL_DB_PATH", os.path.join(DOWNLOADS_DIR, "rental_agent.db")))

app = FastAPI(title="Rental Property Agent API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

jobs: Dict[str, Dict[str, Any]] = {}
city_cache: Dict[str, Dict[str, Any]] = {}


def _city_cache_key(location: str) -> str:
    return location.strip().lower()


def _load_city_cache() -> None:
    if os.path.exists(CITY_CACHE_PATH):
        try:
            with open(CITY_CACHE_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                city_cache.update(data)
        except Exception:
            pass


def _save_city_cache_entry(location: str, job_record: Dict[str, Any]) -> None:
    try:
        key = _city_cache_key(location)
        city_cache[key] = {
            "cached_at": datetime.now(timezone.utc).isoformat(),
            "query": job_record.get("query", {}),
            "map_center": job_record.get("map_center"),
            "summary": job_record.get("summary"),
            "results": job_record.get("results", []),
            "source_stats": job_record.get("source_stats", {}),
            "ai_provider_used": job_record.get("ai_provider_used", "heuristic"),
            "ai_model_used": job_record.get("ai_model_used", "built-in"),
        }
        # Also store city-level fallback key (e.g. 'pune') if query was 'baner, pune'
        city_only = location.split(",")[-1].strip().lower() if "," in location else ""
        if city_only and city_only not in city_cache:
            city_cache[city_only] = city_cache[key]
        if len(city_cache) > 12:
            keys = sorted(city_cache.keys(), key=lambda k: city_cache[k].get("cached_at", ""), reverse=True)[:12]
            trimmed = {k: city_cache[k] for k in keys}
            city_cache.clear()
            city_cache.update(trimmed)
        with open(CITY_CACHE_PATH, "w", encoding="utf-8") as f:
            json.dump(city_cache, f, ensure_ascii=False)
    except Exception:
        pass


_load_city_cache()


def _is_terminal(status: Optional[str]) -> bool:
    return status in ("completed", "failed")


def _delete_job_files(job_id: str) -> None:
    for ext in ("xlsx", "csv"):
        path = os.path.join(DOWNLOADS_DIR, f"{job_id}.{ext}")
        if os.path.exists(path):
            try:
                os.remove(path)
            except OSError:
                pass


def _load_history() -> None:
    if not os.path.exists(HISTORY_PATH):
        return
    try:
        with open(HISTORY_PATH, "r", encoding="utf-8") as f:
            saved = json.load(f)
        if not isinstance(saved, dict):
            return
        for jid, record in saved.items():
            if not isinstance(record, dict):
                continue
            if not _is_terminal(record.get("status")):
                record["status"] = "failed"
                record["progress_pct"] = 100
                record["error"] = "Interrupted by server restart."
            jobs[jid] = record
    except Exception as e:
        print(f"[History] Could not load jobs history: {e}")


def _save_history() -> None:
    try:
        # Retain all active jobs in memory and at most MAX_RETAINED_TERMINAL_JOBS terminal jobs
        terminal = sorted(
            [j for j in jobs.values() if _is_terminal(j.get("status"))],
            key=lambda j: j.get("created_at", ""),
            reverse=True,
        )
        for evicted in terminal[MAX_RETAINED_TERMINAL_JOBS:]:
            eid = evicted.get("id")
            if eid:
                jobs.pop(eid, None)
                _delete_job_files(eid)

        snapshot = {
            j["id"]: j
            for j in sorted(jobs.values(), key=lambda x: x.get("created_at", ""), reverse=True)[:MAX_RETAINED_TERMINAL_JOBS]
            if "id" in j
        }
        with open(HISTORY_PATH, "w", encoding="utf-8") as f:
            json.dump(snapshot, f, ensure_ascii=False, indent=2)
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
    center_lat: Optional[float] = None
    center_lng: Optional[float] = None
    radius_km: Optional[float] = None


class AIConfigUpdate(BaseModel):
    active_provider: Optional[str] = None
    keys: Optional[Dict[str, str]] = None


class AITestRequest(BaseModel):
    provider: str
    api_key: Optional[str] = None


class AuthRegisterRequest(BaseModel):
    name: str
    email: str
    password: str


class AuthLoginRequest(BaseModel):
    email: str
    password: str


class ShortlistSyncRequest(BaseModel):
    items: List[Dict[str, Any]] = Field(default_factory=list)


def _extract_bearer_token(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


def _require_auth_user(authorization: Optional[str]) -> Dict[str, Any]:
    token = _extract_bearer_token(authorization)
    user = auth_store.verify_token(token)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    return user


def _resolve_owner_ids(authorization: Optional[str], x_client_id: Optional[str]) -> List[Optional[str]]:
    ids: List[Optional[str]] = []
    token = _extract_bearer_token(authorization)
    if token:
        user = auth_store.verify_token(token)
        if user:
            ids.append(f"user:{user['id']}")
    if x_client_id and x_client_id.strip():
        ids.append(x_client_id.strip())
    return ids


def _require_admin_if_configured(x_admin_token: Optional[str]) -> None:
    expected = os.getenv("APP_ADMIN_TOKEN", "").strip()
    if expected and not secrets.compare_digest(x_admin_token or "", expected):
        raise HTTPException(status_code=403, detail="Invalid or missing X-Admin-Token")


def _check_job_access(job: Dict[str, Any], owner_ids: List[Optional[str]]) -> None:
    owner_id = job.get("owner_id")
    if owner_id and owner_id not in owner_ids:
        raise HTTPException(status_code=403, detail="Access denied for this job")


def _detect_currency(rent_str: str, fallback: str) -> str:
    for sym in ("₹", "£", "€", "$"):
        if sym in (rent_str or ""):
            return sym
    return fallback


def _compute_summary(results: List[Dict], location: str) -> Dict[str, Any]:
    default_currency = "₹" if is_indian_location(location) else ("£" if "london" in location.lower() or "uk" in location.lower() else "$")
    detected_currencies = [_detect_currency(r.get("rent", ""), default_currency) for r in results]
    primary_currency = max(set(detected_currencies), key=detected_currencies.count) if detected_currencies else default_currency

    rents = [
        r["rent_value"]
        for r, cur in zip(results, detected_currencies)
        if cur == primary_currency and isinstance(r.get("rent_value"), (int, float)) and r["rent_value"] > 0
    ]
    owner_count = sum(1 for r in results if r.get("listed_by") == "By Owner")
    agent_count = sum(1 for r in results if r.get("listed_by") == "By Agent")
    return {
        "total": len(results),
        "currency": primary_currency,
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

        _append_log(job_id, "Resolving map coordinates & distances...")
        structured_data = await enrich_listings_coordinates(
            structured_data, center_lat, center_lng, request.location
        )
        if request.radius_km and request.radius_km > 0 and center_lat is not None and center_lng is not None:
            in_range = [
                item for item in structured_data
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
                        "ai_provider_used": ai_service.last_provider_used,
                        "ai_model_used": ai_service.last_model_used,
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
            _save_city_cache_entry(request.location, jobs[job_id])

    except Exception as e:
        print(f"[Job {job_id}] Failed: {e}")
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["progress_pct"] = 100
        jobs[job_id]["error"] = str(e)
        _append_log(job_id, f"Error: {e}")
        _save_history()


@app.get("/geocode")
async def geocode_location(q: str = Query(..., min_length=2), limit: int = Query(default=5, ge=1, le=10)):
    results = await geocode_query(q, limit=limit)
    return {"query": q, "results": results}


@app.get("/reverse-geocode")
async def reverse_geocode_location(lat: float = Query(..., ge=-90, le=90), lng: float = Query(..., ge=-180, le=180)):
    return await reverse_geocode(lat, lng)


@app.get("/listings/cached")
async def get_cached_listings(location: str = Query(default="Pune, Maharashtra")):
    """Return latest cached snapshot for instant first-paint UI before a live refresh."""
    key = _city_cache_key(location)
    entry = city_cache.get(key)
    if not entry:
        city_part = location.split(",")[0].strip().lower()
        for k, v in city_cache.items():
            if city_part and city_part in k:
                entry = v
                break
    if not entry:
        return {"hit": False, "results": []}
    return {"hit": True, **entry}


@app.post("/auth/register")
async def auth_register(payload: AuthRegisterRequest):
    result, err = auth_store.register_user(payload.name, payload.email, payload.password)
    if err:
        code = 409 if "already exists" in err else 400
        raise HTTPException(status_code=code, detail=err)
    return result


@app.post("/auth/login")
async def auth_login(payload: AuthLoginRequest):
    result = auth_store.login_user(payload.email, payload.password)
    if not result:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return result


@app.get("/auth/me")
async def auth_me(authorization: Optional[str] = Header(default=None)):
    return {"user": _require_auth_user(authorization)}


@app.post("/auth/logout")
async def auth_logout(authorization: Optional[str] = Header(default=None)):
    token = _extract_bearer_token(authorization)
    auth_store.revoke_token(token)
    return {"ok": True}


@app.get("/shortlist")
async def get_shortlist(authorization: Optional[str] = Header(default=None)):
    user = _require_auth_user(authorization)
    return {"items": auth_store.get_shortlist(user["id"])}


@app.put("/shortlist")
async def put_shortlist(payload: ShortlistSyncRequest, authorization: Optional[str] = Header(default=None)):
    user = _require_auth_user(authorization)
    return {"items": auth_store.replace_shortlist(user["id"], payload.items)}


@app.post("/shortlist/merge")
async def merge_shortlist(payload: ShortlistSyncRequest, authorization: Optional[str] = Header(default=None)):
    user = _require_auth_user(authorization)
    return {"items": auth_store.merge_shortlist(user["id"], payload.items)}


@app.get("/health")
async def health():
    load_dotenv(ENV_PATH, override=False)
    configured = [
        pid for pid in PROVIDER_ORDER if _is_valid_key(os.getenv(FREE_AI_PROVIDERS[pid]["env_var"], ""))
    ]
    return {
        "status": "ok",
        "active_provider": os.getenv("AI_PROVIDER", "auto"),
        "configured_providers": configured,
        "auth_backend": auth_store.backend_name,
    }


@app.get("/config/ai")
async def get_ai_config():
    load_dotenv(ENV_PATH, override=False)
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
async def update_ai_config(
    payload: AIConfigUpdate,
    x_admin_token: Optional[str] = Header(default=None),
):
    _require_admin_if_configured(x_admin_token)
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
async def test_ai_key(
    payload: AITestRequest,
    x_admin_token: Optional[str] = Header(default=None),
):
    load_dotenv(ENV_PATH, override=False)
    prov = payload.provider.lower()
    if prov not in FREE_AI_PROVIDERS:
        raise HTTPException(status_code=400, detail=f"Unknown provider: {prov}")
    if payload.api_key:
        key = payload.api_key.strip()
    else:
        _require_admin_if_configured(x_admin_token)
        key = os.getenv(FREE_AI_PROVIDERS[prov]["env_var"], "")
    return await test_provider_connection(prov, key)


@app.post("/search")
async def start_search(
    request: SearchRequest,
    background_tasks: BackgroundTasks,
    authorization: Optional[str] = Header(default=None),
    x_client_id: Optional[str] = Header(default=None),
    x_admin_token: Optional[str] = Header(default=None),
):
    if not request.api_key and request.ai_provider != "heuristic":
        _require_admin_if_configured(x_admin_token)

    owner_ids = _resolve_owner_ids(authorization, x_client_id)
    primary_owner = owner_ids[0] if owner_ids else None

    job_id = str(uuid.uuid4())
    jobs[job_id] = {
        "id": job_id,
        "owner_id": primary_owner,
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
            "center_lat": request.center_lat,
            "center_lng": request.center_lng,
            "radius_km": request.radius_km,
        },
        "logs": [],
        "source_stats": {},
    }
    background_tasks.add_task(run_property_agent, job_id, request)
    return {"job_id": job_id}


@app.get("/status/{job_id}")
async def get_status(
    job_id: str,
    authorization: Optional[str] = Header(default=None),
    x_client_id: Optional[str] = Header(default=None),
):
    if job_id not in jobs:
        raise HTTPException(status_code=404, detail="Job not found")
    _check_job_access(jobs[job_id], _resolve_owner_ids(authorization, x_client_id))
    return {k: v for k, v in jobs[job_id].items() if k != "owner_id"}


@app.get("/jobs")
async def list_jobs(
    authorization: Optional[str] = Header(default=None),
    x_client_id: Optional[str] = Header(default=None),
):
    owner_ids = set(_resolve_owner_ids(authorization, x_client_id))
    owner_ids.add(None)
    ordered = sorted(jobs.values(), key=lambda j: j.get("created_at", ""), reverse=True)
    visible = [j for j in ordered if j.get("owner_id") in owner_ids][:MAX_RETAINED_TERMINAL_JOBS]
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
        for j in visible
    ]


@app.get("/download/{job_id}")
async def download_file(
    job_id: str,
    format: str = Query(default="xlsx"),
    client_id: Optional[str] = Query(default=None),
    authorization: Optional[str] = Header(default=None),
    x_client_id: Optional[str] = Header(default=None),
):
    if job_id not in jobs or jobs[job_id].get("status") != "completed":
        raise HTTPException(status_code=404, detail="File not ready")
    _check_job_access(jobs[job_id], _resolve_owner_ids(authorization, x_client_id or client_id))

    ext = "csv" if format.lower() == "csv" else "xlsx"
    file_path = os.path.join(DOWNLOADS_DIR, f"{job_id}.{ext}")
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File missing")

    loc_slug = (jobs[job_id].get("query", {}).get("location") or "rentals").split(",")[0].strip().lower().replace(" ", "_")
    return FileResponse(file_path, filename=f"{loc_slug}_rentals_{job_id[:8]}.{ext}")


if __name__ == "__main__":
    import uvicorn

    host = os.getenv("HOST", "127.0.0.1")
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("backend.main:app", host=host, port=port, reload=False)
