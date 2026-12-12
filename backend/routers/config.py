import os
from typing import Optional
from dotenv import load_dotenv, set_key
from fastapi import APIRouter, Header, HTTPException

from backend.core import security
from backend.core.config import ENV_PATH
from backend.core.security import require_admin_if_configured
from backend.schemas.api import AIConfigUpdate, AITestRequest
from backend.providers import (
    FREE_AI_PROVIDERS,
    PROVIDER_ORDER,
    _is_valid_key,
    mask_key,
    test_provider_connection,
)

router = APIRouter(tags=["config"])


@router.get("/health")
async def health():
    load_dotenv(ENV_PATH, override=False)
    configured = [
        pid for pid in PROVIDER_ORDER if _is_valid_key(os.getenv(FREE_AI_PROVIDERS[pid]["env_var"], ""))
    ]
    return {
        "status": "ok",
        "active_provider": os.getenv("AI_PROVIDER", "auto"),
        "configured_providers": configured,
        "auth_backend": security.auth_store.backend_name,
    }


@router.get("/config/ai")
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


@router.post("/config/ai")
async def update_ai_config(
    payload: AIConfigUpdate,
    x_admin_token: Optional[str] = Header(default=None),
):
    require_admin_if_configured(x_admin_token)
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


@router.post("/config/ai/test")
async def test_ai_key(
    payload: AITestRequest,
    x_admin_token: Optional[str] = Header(default=None),
):
    load_dotenv(ENV_PATH, override=False)
    prov = payload.provider.lower()
    if prov not in FREE_AI_PROVIDERS:
        raise HTTPException(status_code=400, detail=f"Unknown provider: {prov}")

    env_var = FREE_AI_PROVIDERS[prov]["env_var"]
    key_to_test = (payload.api_key or "").strip()
    if not key_to_test:
        require_admin_if_configured(x_admin_token)
        key_to_test = os.getenv(env_var, "")
    return await test_provider_connection(prov, key_to_test)
