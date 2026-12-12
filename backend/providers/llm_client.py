import asyncio
from typing import Any, Dict, List, Optional, Tuple

import httpx

from backend.prompts import get_healthcheck_prompt, get_system_json_prompt
from backend.providers.registry import FREE_AI_PROVIDERS, _is_valid_key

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
            if (
                name not in ordered
                and "flash" in name
                and "tts" not in name
                and "image" not in name
                and "live" not in name
            ):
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

    health_prompt = get_healthcheck_prompt()

    if provider == "gemini":
        def _run():
            global _CACHED_GEMINI_MODELS
            from google import genai

            client = genai.Client(api_key=api_key.strip())
            last_err = None
            models = _pick_gemini_models(client)
            for model in models:
                try:
                    resp = client.models.generate_content(model=model, contents=health_prompt)
                    return model, (resp.text or "").strip()
                except Exception as exc:
                    last_err = exc
            _CACHED_GEMINI_MODELS = None
            for model in _pick_gemini_models(client, force_refresh=True):
                if model in models:
                    continue
                try:
                    resp = client.models.generate_content(model=model, contents=health_prompt)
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
                        "messages": [{"role": "user", "content": health_prompt}],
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


async def call_gemini(api_key: str, prompt: str) -> Tuple[str, str]:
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


async def call_openai_compat(provider: str, api_key: str, prompt: str) -> Tuple[str, str]:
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
                            {"role": "system", "content": get_system_json_prompt()},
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
