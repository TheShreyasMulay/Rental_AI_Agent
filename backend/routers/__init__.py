from backend.routers.auth import router as auth_router
from backend.routers.config import router as config_router
from backend.routers.discovery import router as discovery_router
from backend.routers.search import router as search_router

__all__ = ["auth_router", "config_router", "discovery_router", "search_router"]
