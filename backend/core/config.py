import os
from dotenv import load_dotenv

# Resolve repository root from backend/core/config.py
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ENV_PATH = os.path.join(BASE_DIR, ".env")
DOWNLOADS_DIR = os.path.join(BASE_DIR, "downloads")
HISTORY_PATH = os.path.join(DOWNLOADS_DIR, "jobs_history.json")
CITY_CACHE_PATH = os.path.join(DOWNLOADS_DIR, "city_cache.json")
MAX_RETAINED_TERMINAL_JOBS = 15

load_dotenv(ENV_PATH, override=False)
os.makedirs(DOWNLOADS_DIR, exist_ok=True)
