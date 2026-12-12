import json
import os
import statistics
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from backend.core.config import (
    CITY_CACHE_PATH,
    DOWNLOADS_DIR,
    HISTORY_PATH,
    MAX_RETAINED_TERMINAL_JOBS,
)
from backend.services.scraper import is_indian_location

jobs: Dict[str, Dict[str, Any]] = {}
city_cache: Dict[str, Dict[str, Any]] = {}


def city_cache_key(location: str) -> str:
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


def save_city_cache_entry(location: str, job_record: Dict[str, Any]) -> None:
    try:
        key = city_cache_key(location)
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


def get_cached_snapshot(location: str) -> Dict[str, Any]:
    key = city_cache_key(location)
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
            for j in sorted(jobs.values(), key=lambda x: x.get("created_at", ""), reverse=True)[
                :MAX_RETAINED_TERMINAL_JOBS
            ]
            if "id" in j
        }
        with open(HISTORY_PATH, "w", encoding="utf-8") as f:
            json.dump(snapshot, f, ensure_ascii=False, indent=2)
    except Exception as e:
        print(f"[History] Could not save jobs history: {e}")


def _detect_currency(rent_str: str, fallback: str) -> str:
    for sym in ("₹", "£", "€", "$"):
        if sym in (rent_str or ""):
            return sym
    return fallback


def _compute_summary(results: List[Dict], location: str) -> Dict[str, Any]:
    default_currency = (
        "₹"
        if is_indian_location(location)
        else ("£" if "london" in location.lower() or "uk" in location.lower() else "$")
    )
    detected_currencies = [_detect_currency(r.get("rent", ""), default_currency) for r in results]
    primary_currency = (
        max(set(detected_currencies), key=detected_currencies.count)
        if detected_currencies
        else default_currency
    )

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


_load_city_cache()
_load_history()
