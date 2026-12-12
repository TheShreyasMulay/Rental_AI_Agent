import asyncio
import json
import os
import re
from typing import Any, Dict, List, Optional, Tuple

from dotenv import load_dotenv

from backend.prompts import render_listing_normalization_prompt
from backend.providers import (
    FREE_AI_PROVIDERS,
    PROVIDER_ORDER,
    _is_valid_key,
    call_gemini,
    call_openai_compat,
    mask_key,
    test_provider_connection,
)

load_dotenv()

__all__ = [
    "AIProcessor",
    "FREE_AI_PROVIDERS",
    "PROVIDER_ORDER",
    "_heuristic_enrich",
    "_is_valid_key",
    "mask_key",
    "test_provider_connection",
]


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


class AIProcessor:
    """Property listing enrichment agent that renders prompts and orchestrates LLM providers."""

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
        return render_listing_normalization_prompt(compact_items)

    async def _process_batch_with_meta(
        self, batch: List[Dict], candidates: List[Tuple[str, str]]
    ) -> Tuple[List[Dict], str, str]:
        if not candidates or self.preferred_provider == "heuristic":
            return [_heuristic_enrich(item) for item in batch], "heuristic", "built-in"

        prompt = self._build_prompt(batch)
        for provider, api_key in candidates:
            try:
                if provider == "gemini":
                    model, raw_text = await call_gemini(api_key, prompt)
                else:
                    model, raw_text = await call_openai_compat(provider, api_key, prompt)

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
                        for k in (
                            "name",
                            "rent",
                            "location",
                            "address",
                            "beds",
                            "baths",
                            "area_sqft",
                            "furnishing",
                            "listed_by",
                            "ai_summary",
                        ):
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
