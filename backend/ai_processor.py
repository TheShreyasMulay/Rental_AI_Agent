import asyncio
import json
import os
import re
from typing import Any, Dict, List, Optional, Tuple

import httpx
from dotenv import load_dotenv

load_dotenv()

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


def _clean_json_payload(text: str) -> Any:
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    start = cleaned.find("[")
    end = cleaned.rfind("]")
    if start != -1 and end != -1 and end > start:
        cleaned = cleaned[start : end + 1]
    return json.loads(cleaned)


def _normalize_amenities(val: Any) -> List[str]:
    if isinstance(val, list):
        return [str(x).strip() for x in val if str(x).strip() and str(x).strip().lower() != "n/a"]
    if isinstance(val, str):
        if val.strip().lower() in ("", "n/a", "none", "not specified"):
            return []
        return [p.strip() for p in val.split(",") if p.strip()]
    return []


def _heuristic_enrich(raw_item: Dict) -> Dict:
    """Zero-key deterministic fallback that preserves all real scraped fields accurately."""
    raw_text = raw_item.get("raw_text", "")
    title = raw_item.get("title", "Rental Property")
    furnishing = raw_item.get("furnishing", "N/A")
    area_sqft = raw_item.get("area_sqft", "N/A")
    beds = str(raw_item.get("beds", "N/A"))
    baths = str(raw_item.get("baths", "N/A"))

    if beds == "N/A":
        m = re.search(r"(\d+)\s*(?:bhk|bed|br\b)", raw_text + " " + title, re.IGNORECASE)
        if m:
            beds = m.group(1)
    if baths == "N/A":
        m = re.search(r"(\d+)\s*bath", raw_text, re.IGNORECASE)
        if m:
            baths = m.group(1)

    amenities = _normalize_amenities(raw_item.get("amenities"))
    amenity_keywords = [
        "Parking", "Gym", "Lift", "Elevator", "Security", "Power Backup",
        "Swimming Pool", "Balcony", "WiFi", "AC", "Air Conditioning",
        "Club House", "Garden", "No Brokerage", "Gated Community",
    ]
    low = raw_text.lower()
    for kw in amenity_keywords:
        if kw.lower() in low and not any(kw.lower() in a.lower() for a in amenities):
            amenities.append(kw)

    listed_by = raw_item.get("listed_by", "N/A")
    if listed_by == "N/A":
        if "owner" in low or "no brokerage" in low:
            listed_by = "By Owner"
        elif "agent" in low or "broker" in low or "dealer" in low:
            listed_by = "By Agent"

    summary_parts = []
    if beds != "N/A":
        summary_parts.append(f"{beds} BHK")
    if furnishing != "N/A":
        summary_parts.append(furnishing)
    if area_sqft != "N/A":
        summary_parts.append(area_sqft)
    summary = " • ".join(summary_parts) if summary_parts else title[:90]

    return {
        "name": title,
        "rent": raw_item.get("price", "N/A"),
        "rent_value": raw_item.get("rent_value"),
        "location": raw_item.get("location", "N/A"),
        "address": raw_item.get("address", raw_item.get("location", "Not specified")),
        "beds": beds,
        "baths": baths,
        "area_sqft": area_sqft,
        "furnishing": furnishing,
        "amenities": amenities[:8],
        "listed_by": listed_by,
        "property_type": raw_item.get("property_type", "Apartment"),
        "posted_date": raw_item.get("posted_date", "Recent"),
        "source": raw_item.get("source", "Web"),
        "link": raw_item.get("link", ""),
        "ai_summary": summary,
        "lat": raw_item.get("lat"),
        "lng": raw_item.get("lng"),
        "coord_precision": raw_item.get("coord_precision"),
        "distance_km": raw_item.get("distance_km"),
        "society": raw_item.get("society", ""),
        "nearby_pois": raw_item.get("nearby_pois", []),
    }


_CACHED_GEMINI_MODELS: Optional[List[str]] = None


def _pick_gemini_models(client, force_refresh: bool = False) -> List[str]:
    """Discover live generateContent Gemini models ordered by preference (cached)."""
    global _CACHED_GEMINI_MODELS
    if _CACHED_GEMINI_MODELS and not force_refresh:
        return list(_CACHED_GEMINI_MODELS)

    preferred = [
        "gemini-3.1-flash-lite",
        "gemini-flash-lite-latest",
        "gemini-3.5-flash",
        "gemini-flash-latest",
        "gemini-2.5-flash",
        "gemini-3.8-flash",
    ]
    try:
        available = set()
        for m in client.models.list():
            name = getattr(m, "name", "").replace("models/", "")
            actions = getattr(m, "supported_actions", getattr(m, "supported_generation_methods", [])) or []
            if "generateContent" in actions:
                available.add(name)
        ordered = [cand for cand in preferred if cand in available]
        for name in sorted(available):
            if name not in ordered and "flash" in name and "tts" not in name and "image" not in name and "live" not in name:
                ordered.append(name)
        if ordered:
            _CACHED_GEMINI_MODELS = ordered[:4]
            return list(_CACHED_GEMINI_MODELS)
    except Exception:
        pass
    _CACHED_GEMINI_MODELS = None
    return ["gemini-flash-latest", "gemini-2.5-flash", "gemini-3.1-flash-lite"]


async def test_provider_connection(provider: str, api_key: str) -> Dict[str, Any]:
    """Verify an API key against the chosen free AI provider."""
    provider = provider.lower()
    if provider not in FREE_AI_PROVIDERS:
        return {"ok": False, "error": f"Unknown provider: {provider}"}
    if not _is_valid_key(api_key):
        return {"ok": False, "error": "Invalid or placeholder API key."}

    if provider == "gemini":
        def _run():
            global _CACHED_GEMINI_MODELS
            from google import genai
            client = genai.Client(api_key=api_key.strip())
            last_err = None
            models = _pick_gemini_models(client)
            for model in models:
                try:
                    resp = client.models.generate_content(model=model, contents="Reply with OK")
                    return model, (resp.text or "").strip()
                except Exception as exc:
                    last_err = exc
            # Refresh once if cached candidates failed
            _CACHED_GEMINI_MODELS = None
            for model in _pick_gemini_models(client, force_refresh=True):
                if model in models:
                    continue
                try:
                    resp = client.models.generate_content(model=model, contents="Reply with OK")
                    return model, (resp.text or "").strip()
                except Exception as exc:
                    last_err = exc
            raise last_err or RuntimeError("No Gemini model succeeded")

        try:
            model, reply = await asyncio.get_event_loop().run_in_executor(None, _run)
            return {"ok": True, "provider": provider, "model": model, "reply": reply[:40]}
        except Exception as e:
            return {"ok": False, "provider": provider, "error": str(e)}

    cfg = FREE_AI_PROVIDERS[provider]
    headers = {"Authorization": f"Bearer {api_key.strip()}", "Content-Type": "application/json"}
    if provider == "openrouter":
        headers["HTTP-Referer"] = "http://localhost:5173"
        headers["X-Title"] = "RentalAgent.ai"

    last_err = "Request failed"
    async with httpx.AsyncClient(timeout=20.0) as client:
        for model in cfg["fallback_models"]:
            try:
                resp = await client.post(
                    f"{cfg['base_url']}/chat/completions",
                    headers=headers,
                    json={
                        "model": model,
                        "messages": [{"role": "user", "content": "Reply with OK"}],
                        "max_tokens": 10,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    reply = data["choices"][0]["message"]["content"]
                    return {"ok": True, "provider": provider, "model": model, "reply": reply[:40]}
                last_err = f"{resp.status_code}: {resp.text[:180]}"
            except Exception as e:
                last_err = str(e)
    return {"ok": False, "provider": provider, "error": last_err}


class AIProcessor:
    def __init__(
        self,
        preferred_provider: Optional[str] = None,
        api_key_override: Optional[str] = None,
    ):
        load_dotenv(override=False)
        self.preferred_provider = (preferred_provider or os.getenv("AI_PROVIDER") or "auto").lower()
        self.api_key_override = api_key_override.strip() if api_key_override else None
        self.last_provider_used = "heuristic"
        self.last_model_used = "built-in"

    def _candidate_providers(self) -> List[Tuple[str, str]]:
        candidates: List[Tuple[str, str]] = []
        if self.preferred_provider and self.preferred_provider not in ("auto", "heuristic"):
            if self.api_key_override and _is_valid_key(self.api_key_override):
                candidates.append((self.preferred_provider, self.api_key_override))
            else:
                env_var = FREE_AI_PROVIDERS.get(self.preferred_provider, {}).get("env_var", "")
                key = os.getenv(env_var, "")
                if _is_valid_key(key):
                    candidates.append((self.preferred_provider, key.strip()))

        if self.preferred_provider != "heuristic":
            for pid in PROVIDER_ORDER:
                if any(p == pid for p, _ in candidates):
                    continue
                env_var = FREE_AI_PROVIDERS[pid]["env_var"]
                key = os.getenv(env_var, "")
                if _is_valid_key(key):
                    candidates.append((pid, key.strip()))
        return candidates

    def _build_prompt(self, batch: List[Dict]) -> str:
        compact_items = [
            {
                "idx": i,
                "title": item.get("title", ""),
                "price": item.get("price", ""),
                "location": item.get("location", ""),
                "address": item.get("address", ""),
                "beds": item.get("beds", "N/A"),
                "baths": item.get("baths", "N/A"),
                "area_sqft": item.get("area_sqft", "N/A"),
                "furnishing": item.get("furnishing", "N/A"),
                "listed_by": item.get("listed_by", "N/A"),
                "source": item.get("source", ""),
                "raw_text": item.get("raw_text", "")[:450],
            }
            for i, item in enumerate(batch)
        ]
        return (
            "Normalize and enrich these rental property listings. "
            "Return ONLY a valid JSON array with one object per listing in the exact same order, "
            "each containing these exact keys:\n"
            '- "idx": integer matching input idx\n'
            '- "name": concise, clean property title\n'
            '- "rent": clean rent string with currency symbol (e.g. "₹25,000/mo" or "$2,100/mo")\n'
            '- "location": clean neighborhood and city (e.g. "Hinjewadi, Pune")\n'
            '- "address": society/building + neighborhood if present, else clean location\n'
            '- "beds": bedroom/BHK number as string (e.g. "2") or "N/A"\n'
            '- "baths": bathroom count as string (e.g. "2") or "N/A"\n'
            '- "area_sqft": area string (e.g. "897 sqft") or "N/A"\n'
            '- "furnishing": one of "Furnished", "Semi-Furnished", "Unfurnished", or "N/A"\n'
            '- "amenities": JSON array of 2-6 concise amenity strings\n'
            '- "listed_by": "By Owner" or "By Agent" or "N/A"\n'
            '- "ai_summary": crisp 1-sentence highlight (max 18 words) summarizing key value\n\n'
            f"Listings:\n{json.dumps(compact_items, ensure_ascii=False)}"
        )

    async def _call_gemini(self, api_key: str, prompt: str) -> Tuple[str, str]:
        loop = asyncio.get_event_loop()

        def _init_and_pick():
            from google import genai
            from google.genai import types

            c = genai.Client(api_key=api_key, http_options=types.HttpOptions(timeout=12000))
            return c, _pick_gemini_models(c), types

        client, models, types = await asyncio.wait_for(loop.run_in_executor(None, _init_and_pick), timeout=10.0)

        def _gen_with_model(model_name: str):
            try:
                cfg = types.GenerateContentConfig(
                    response_mime_type="application/json",
                    thinking_config=types.ThinkingConfig(thinking_budget=0),
                )
                return client.models.generate_content(model=model_name, contents=prompt, config=cfg)
            except Exception:
                return client.models.generate_content(model=model_name, contents=prompt)

        last_err = None
        for model in models[:2]:
            try:
                resp = await asyncio.wait_for(
                    loop.run_in_executor(None, lambda m=model: _gen_with_model(m)),
                    timeout=14.0,
                )
                return model, resp.text or ""
            except Exception as exc:
                last_err = exc
                continue

        # Invalidate cache and try newly discovered models once
        global _CACHED_GEMINI_MODELS
        _CACHED_GEMINI_MODELS = None
        refreshed = await asyncio.wait_for(
            loop.run_in_executor(None, lambda: _pick_gemini_models(client, force_refresh=True)),
            timeout=8.0,
        )
        for model in refreshed[:2]:
            if model in models[:2]:
                continue
            try:
                resp = await asyncio.wait_for(
                    loop.run_in_executor(None, lambda m=model: _gen_with_model(m)),
                    timeout=14.0,
                )
                return model, resp.text or ""
            except Exception as exc:
                last_err = exc
                continue
        raise last_err or RuntimeError("All Gemini candidate models failed")

    async def _call_openai_compat(self, provider: str, api_key: str, prompt: str) -> Tuple[str, str]:
        cfg = FREE_AI_PROVIDERS[provider]
        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        if provider == "openrouter":
            headers["HTTP-Referer"] = "http://localhost:5173"
            headers["X-Title"] = "RentalAgent.ai"

        last_err = None
        async with httpx.AsyncClient(timeout=35.0) as client:
            for model in cfg["fallback_models"]:
                try:
                    resp = await client.post(
                        f"{cfg['base_url']}/chat/completions",
                        headers=headers,
                        json={
                            "model": model,
                            "messages": [
                                {"role": "system", "content": "You output strictly valid JSON arrays without markdown."},
                                {"role": "user", "content": prompt},
                            ],
                            "temperature": 0.1,
                        },
                    )
                    if resp.status_code == 200:
                        data = resp.json()
                        return model, data["choices"][0]["message"]["content"]
                    last_err = RuntimeError(f"{provider} {resp.status_code}: {resp.text[:160]}")
                except Exception as e:
                    last_err = e
        raise last_err or RuntimeError(f"{provider} call failed")

    async def _process_batch_with_meta(
        self, batch: List[Dict], candidates: List[Tuple[str, str]]
    ) -> Tuple[List[Dict], str, str]:
        if not candidates or self.preferred_provider == "heuristic":
            return [_heuristic_enrich(item) for item in batch], "heuristic", "built-in"

        prompt = self._build_prompt(batch)
        for provider, api_key in candidates:
            try:
                if provider == "gemini":
                    model, raw_text = await self._call_gemini(api_key, prompt)
                else:
                    model, raw_text = await self._call_openai_compat(provider, api_key, prompt)

                parsed = _clean_json_payload(raw_text)
                if not isinstance(parsed, list) or not parsed:
                    continue

                by_idx = {
                    p["idx"]: p
                    for p in parsed
                    if isinstance(p, dict) and type(p.get("idx")) is int
                }
                positional_ok = not by_idx and len(parsed) == len(batch)

                merged: List[Dict] = []
                usable_rows = 0
                for i, orig in enumerate(batch):
                    base = _heuristic_enrich(orig)
                    if by_idx:
                        ai_item = by_idx.get(i)
                    elif positional_ok and isinstance(parsed[i], dict):
                        ai_item = parsed[i]
                    else:
                        ai_item = None

                    if isinstance(ai_item, dict) and ai_item:
                        row_updated = False
                        for k in ("name", "rent", "location", "address", "beds", "baths", "area_sqft", "furnishing", "listed_by", "ai_summary"):
                            val = ai_item.get(k)
                            if val and str(val).strip() and str(val).strip().lower() not in ("n/a", "none", "unknown"):
                                base[k] = str(val).strip()
                                row_updated = True
                        ai_amenities = _normalize_amenities(ai_item.get("amenities"))
                        if ai_amenities:
                            base["amenities"] = ai_amenities[:8]
                            row_updated = True
                        if row_updated:
                            usable_rows += 1
                    merged.append(base)

                if usable_rows == 0:
                    continue

                return merged, provider, model
            except Exception as e:
                print(f"[AI] Provider '{provider}' failed: {e}")
                continue

        return [_heuristic_enrich(item) for item in batch], "heuristic", "built-in"

    async def process_listings(self, listings: List[Dict]) -> List[Dict]:
        if not listings:
            self.last_provider_used = "none"
            self.last_model_used = "none"
            return []

        candidates = self._candidate_providers()
        batch_size = 15
        batches = [listings[i : i + batch_size] for i in range(0, len(listings), batch_size)]

        results: List[Dict] = []
        used_pairs: List[Tuple[str, str]] = []
        if not candidates or self.preferred_provider == "heuristic":
            for batch in batches:
                results.extend(_heuristic_enrich(item) for item in batch)
                used_pairs.append(("heuristic", "built-in"))
        else:
            batch_outputs = await asyncio.gather(
                *[self._process_batch_with_meta(batch, candidates) for batch in batches]
            )
            for enriched, prov, mod in batch_outputs:
                results.extend(enriched)
                used_pairs.append((prov, mod))

        unique_pairs = list(dict.fromkeys(used_pairs))
        if len(unique_pairs) == 1:
            self.last_provider_used, self.last_model_used = unique_pairs[0]
        else:
            providers_only = list(dict.fromkeys(p for p, _ in unique_pairs))
            models_only = list(dict.fromkeys(m for _, m in unique_pairs))
            self.last_provider_used = " + ".join(providers_only)
            self.last_model_used = " + ".join(models_only)
        return results
