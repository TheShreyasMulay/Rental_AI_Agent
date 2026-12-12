import os
import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, BackgroundTasks, Header, HTTPException, Query
from fastapi.responses import FileResponse

from backend.core.config import DOWNLOADS_DIR, MAX_RETAINED_TERMINAL_JOBS
from backend.core.security import (
    check_job_access,
    require_admin_if_configured,
    resolve_owner_ids,
)
from backend.agents.rental_search_agent import run_property_agent
from backend.schemas.api import SearchRequest
from backend.services.job_service import jobs

router = APIRouter(tags=["search"])


@router.post("/search")
async def start_search(
    request: SearchRequest,
    background_tasks: BackgroundTasks,
    authorization: Optional[str] = Header(default=None),
    x_client_id: Optional[str] = Header(default=None),
    x_admin_token: Optional[str] = Header(default=None),
):
    if not request.api_key and request.ai_provider != "heuristic":
        require_admin_if_configured(x_admin_token)

    owner_ids = resolve_owner_ids(authorization, x_client_id)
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


@router.get("/status/{job_id}")
async def get_status(
    job_id: str,
    authorization: Optional[str] = Header(default=None),
    x_client_id: Optional[str] = Header(default=None),
):
    if job_id not in jobs:
        raise HTTPException(status_code=404, detail="Job not found")
    check_job_access(jobs[job_id], resolve_owner_ids(authorization, x_client_id))
    return {k: v for k, v in jobs[job_id].items() if k != "owner_id"}


@router.get("/jobs")
async def list_jobs(
    authorization: Optional[str] = Header(default=None),
    x_client_id: Optional[str] = Header(default=None),
):
    owner_ids = set(resolve_owner_ids(authorization, x_client_id))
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


@router.get("/download/{job_id}")
async def download_file(
    job_id: str,
    format: str = Query(default="xlsx"),
    client_id: Optional[str] = Query(default=None),
    authorization: Optional[str] = Header(default=None),
    x_client_id: Optional[str] = Header(default=None),
):
    if job_id not in jobs or jobs[job_id].get("status") != "completed":
        raise HTTPException(status_code=404, detail="File not ready")
    check_job_access(jobs[job_id], resolve_owner_ids(authorization, x_client_id or client_id))

    ext = "csv" if format.lower() == "csv" else "xlsx"
    file_path = os.path.join(DOWNLOADS_DIR, f"{job_id}.{ext}")
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File missing")

    loc_slug = (
        (jobs[job_id].get("query", {}).get("location") or "rentals")
        .split(",")[0]
        .strip()
        .lower()
        .replace(" ", "_")
    )
    return FileResponse(file_path, filename=f"{loc_slug}_rentals_{job_id[:8]}.{ext}")
