from typing import Optional
from fastapi import APIRouter, Header, HTTPException

from backend.core import security
from backend.schemas.api import AuthLoginRequest, AuthRegisterRequest, ShortlistSyncRequest

router = APIRouter(tags=["auth"])


@router.post("/auth/register")
async def auth_register(payload: AuthRegisterRequest):
    result, err = security.auth_store.register_user(payload.name, payload.email, payload.password)
    if err:
        code = 409 if "already exists" in err else 400
        raise HTTPException(status_code=code, detail=err)
    return result


@router.post("/auth/login")
async def auth_login(payload: AuthLoginRequest):
    result = security.auth_store.login_user(payload.email, payload.password)
    if not result:
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return result


@router.get("/auth/me")
async def auth_me(authorization: Optional[str] = Header(default=None)):
    return {"user": security.require_auth_user(authorization)}


@router.post("/auth/logout")
async def auth_logout(authorization: Optional[str] = Header(default=None)):
    token = security.extract_bearer_token(authorization)
    security.auth_store.revoke_token(token)
    return {"ok": True}


@router.get("/shortlist")
async def get_shortlist(authorization: Optional[str] = Header(default=None)):
    user = security.require_auth_user(authorization)
    return {"items": security.auth_store.get_shortlist(user["id"])}


@router.put("/shortlist")
async def put_shortlist(payload: ShortlistSyncRequest, authorization: Optional[str] = Header(default=None)):
    user = security.require_auth_user(authorization)
    return {"items": security.auth_store.replace_shortlist(user["id"], payload.items)}


@router.post("/shortlist/merge")
async def merge_shortlist(payload: ShortlistSyncRequest, authorization: Optional[str] = Header(default=None)):
    user = security.require_auth_user(authorization)
    return {"items": security.auth_store.merge_shortlist(user["id"], payload.items)}
