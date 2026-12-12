from fastapi import APIRouter, Query

from backend.services.geocoder import geocode_query, reverse_geocode
from backend.services.job_service import get_cached_snapshot

router = APIRouter(tags=["discovery"])


@router.get("/geocode")
async def geocode_location(
    q: str = Query(..., min_length=2),
    limit: int = Query(default=5, ge=1, le=10),
):
    results = await geocode_query(q, limit=limit)
    return {"query": q, "results": results}


@router.get("/reverse-geocode")
async def reverse_geocode_location(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
):
    return await reverse_geocode(lat, lng)


@router.get("/listings/cached")
async def get_cached_listings(location: str = Query(default="Pune, Maharashtra")):
    """Return latest cached snapshot for instant first-paint UI before a live refresh."""
    return get_cached_snapshot(location)
