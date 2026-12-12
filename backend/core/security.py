import os
import secrets
from typing import Any, Dict, List, Optional

from fastapi import HTTPException

from backend.core.config import DOWNLOADS_DIR
from backend.services.auth_store import AuthStore

auth_store = AuthStore(os.getenv("RENTAL_DB_PATH", os.path.join(DOWNLOADS_DIR, "rental_agent.db")))


def extract_bearer_token(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


def require_auth_user(authorization: Optional[str]) -> Dict[str, Any]:
    token = extract_bearer_token(authorization)
    user = auth_store.verify_token(token)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    return user


def resolve_owner_ids(authorization: Optional[str], x_client_id: Optional[str]) -> List[Optional[str]]:
    ids: List[Optional[str]] = []
    token = extract_bearer_token(authorization)
    if token:
        user = auth_store.verify_token(token)
        if user:
            ids.append(f"user:{user['id']}")
    if x_client_id and x_client_id.strip():
        ids.append(x_client_id.strip())
    return ids


def require_admin_if_configured(x_admin_token: Optional[str]) -> None:
    expected = os.getenv("APP_ADMIN_TOKEN", "").strip()
    if expected and not secrets.compare_digest(x_admin_token or "", expected):
        raise HTTPException(status_code=403, detail="Invalid or missing X-Admin-Token")


def check_job_access(job: Dict[str, Any], owner_ids: List[Optional[str]]) -> None:
    owner_id = job.get("owner_id")
    if owner_id and owner_id not in owner_ids:
        raise HTTPException(status_code=403, detail="Access denied for this job")
