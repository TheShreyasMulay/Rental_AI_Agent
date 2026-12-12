from typing import Any, Dict, Optional

FREE_AI_PROVIDERS: Dict[str, Dict[str, Any]] = {
    "gemini": {
        "id": "gemini",
        "name": "Google Gemini (AI Studio)",
        "env_var": "GEMINI_API_KEY",
        "signup_url": "https://aistudio.google.com/apikey",
        "free_tier": "Free tier with no credit card; ~15 RPM / up to 1,000+ RPD on Flash/Flash-Lite models",
        "default_model": "gemini-flash-latest",
        "fallback_models": [
            "gemini-3.8-flash",
            "gemini-3.5-flash",
            "gemini-flash-latest",
            "gemini-2.5-flash",
            "gemini-3.1-flash-lite",
            "gemini-flash-lite-latest",
        ],
        "notes": "Recommended default. Best JSON extraction quality and huge context window.",
    },
    "groq": {
        "id": "groq",
        "name": "Groq Cloud",
        "env_var": "GROQ_API_KEY",
        "base_url": "https://api.groq.com/openai/v1",
        "signup_url": "https://console.groq.com/keys",
        "free_tier": "Free developer tier (no credit card); ~30 RPM, ultra-fast LPU inference",
        "default_model": "llama-3.3-70b-versatile",
        "fallback_models": ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
        "notes": "Fastest response speed (<1s) with OpenAI-compatible API.",
    },
    "openrouter": {
        "id": "openrouter",
        "name": "OpenRouter (:free models)",
        "env_var": "OPENROUTER_API_KEY",
        "base_url": "https://openrouter.ai/api/v1",
        "signup_url": "https://openrouter.ai/keys",
        "free_tier": "Free tier (~20 RPM, 50 RPD free; 1,000 RPD after $10 lifetime credit)",
        "default_model": "meta-llama/llama-3.3-70b-instruct:free",
        "fallback_models": [
            "meta-llama/llama-3.3-70b-instruct:free",
            "google/gemma-3-27b-it:free",
            "mistralai/mistral-small-3.1-24b-instruct:free",
        ],
        "notes": "Aggregates dozens of zero-cost open models tagged with ':free'.",
    },
    "cerebras": {
        "id": "cerebras",
        "name": "Cerebras Inference",
        "env_var": "CEREBRAS_API_KEY",
        "base_url": "https://api.cerebras.ai/v1",
        "signup_url": "https://cloud.cerebras.ai/",
        "free_tier": "Free tier with ~1M tokens/day and no credit card required",
        "default_model": "llama-3.3-70b",
        "fallback_models": ["llama-3.3-70b", "llama3.1-8b"],
        "notes": "Generous daily token quota for Llama models.",
    },
    "mistral": {
        "id": "mistral",
        "name": "Mistral AI (Experiment)",
        "env_var": "MISTRAL_API_KEY",
        "base_url": "https://api.mistral.ai/v1",
        "signup_url": "https://console.mistral.ai/api-keys/",
        "free_tier": "Free Experiment tier with phone verification (no credit card)",
        "default_model": "mistral-small-latest",
        "fallback_models": ["mistral-small-latest", "open-mistral-nemo"],
        "notes": "Strong structured JSON output on European/global hosting.",
    },
    "huggingface": {
        "id": "huggingface",
        "name": "Hugging Face Inference",
        "env_var": "HF_TOKEN",
        "base_url": "https://router.huggingface.co/v1",
        "signup_url": "https://huggingface.co/settings/tokens",
        "free_tier": "Free monthly serverless inference credits with a free HF account",
        "default_model": "Qwen/Qwen2.5-72B-Instruct",
        "fallback_models": ["Qwen/Qwen2.5-72B-Instruct", "meta-llama/Llama-3.1-8B-Instruct"],
        "notes": "Great open-weight fallback using a read-only HF access token.",
    },
}

PROVIDER_ORDER = ["gemini", "groq", "openrouter", "cerebras", "mistral", "huggingface"]


def _is_valid_key(val: Optional[str]) -> bool:
    if not val:
        return False
    low = val.strip().lower()
    if len(low) < 10:
        return False
    placeholders = ("your_api_key", "your_", "replace_me", "example", "xxx")
    return not any(p in low for p in placeholders)


def mask_key(val: Optional[str]) -> str:
    if not _is_valid_key(val):
        return ""
    s = val.strip()
    if len(s) <= 10:
        return s[:2] + "..." + s[-2:]
    return s[:6] + "..." + s[-4:]
