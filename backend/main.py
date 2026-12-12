import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.agents import run_property_agent  # noqa: F401 - re-exported for entrypoints/tests
from backend.core.config import BASE_DIR  # noqa: F401 - ensures .env & downloads dir init
from backend.routers import auth_router, config_router, discovery_router, search_router
from backend.services.job_service import (  # noqa: F401 - re-exported for entrypoints/tests
    _compute_summary,
    _load_history,
    jobs,
)

cors_env = os.getenv("CORS_ORIGINS", "*").strip()
allowed_origins = [o.strip() for o in cors_env.split(",") if o.strip()] or ["*"]

app = FastAPI(title="Rental Property Agent API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(config_router)
app.include_router(discovery_router)
app.include_router(search_router)


if __name__ == "__main__":
    import uvicorn

    host = os.getenv("HOST", "127.0.0.1")
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("backend.main:app", host=host, port=port, reload=False)
