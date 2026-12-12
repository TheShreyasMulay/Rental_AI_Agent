from functools import lru_cache
import json
import os
from typing import Any, Dict, List

_PROMPTS_DIR = os.path.dirname(os.path.abspath(__file__))


@lru_cache(maxsize=16)
def load_prompt_template(filename: str) -> str:
    """Load a plain-text prompt template from backend/prompts/."""
    path = os.path.join(_PROMPTS_DIR, filename)
    with open(path, "r", encoding="utf-8") as f:
        return f.read().strip()


def get_system_json_prompt() -> str:
    return load_prompt_template("system_json.txt")


def get_healthcheck_prompt() -> str:
    return load_prompt_template("healthcheck.txt")


def render_listing_normalization_prompt(compact_items: List[Dict[str, Any]]) -> str:
    template = load_prompt_template("listing_normalization.txt")
    listings_json = json.dumps(compact_items, ensure_ascii=False)
    return template.replace("{listings_json}", listings_json)
