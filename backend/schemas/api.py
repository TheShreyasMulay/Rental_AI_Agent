from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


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
