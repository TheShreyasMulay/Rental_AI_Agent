import asyncio
import hashlib
import json
import math
import os
import re
import time
from typing import Any, Dict, List, Optional, Tuple

import httpx

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOWNLOADS_DIR = os.path.join(BASE_DIR, "downloads")
CACHE_PATH = os.path.join(DOWNLOADS_DIR, "geocode_cache.json")

NOMINATIM_HEADERS = {
    "User-Agent": "RentalAgentAI/2.0 (local-property-discovery)",
    "Accept-Language": "en",
}

# Pre-seeded coordinates for major cities and popular rental localities so lookups are instant
SEED_COORDINATES: Dict[str, Tuple[float, float, str]] = {
    # Pune & localities
    "pune": (18.5204, 73.8567, "Pune, Maharashtra, India"),
    "pune, maharashtra": (18.5204, 73.8567, "Pune, Maharashtra, India"),
    "hinjawadi, pune": (18.5913, 73.7389, "Hinjawadi, Pune, Maharashtra"),
    "hinjewadi, pune": (18.5913, 73.7389, "Hinjewadi, Pune, Maharashtra"),
    "baner, pune": (18.5590, 73.7868, "Baner, Pune, Maharashtra"),
    "wakad, pune": (18.5987, 73.7611, "Wakad, Pune, Maharashtra"),
    "tathawade, pune": (18.6251, 73.7483, "Tathawade, Pune, Maharashtra"),
    "kharadi, pune": (18.5515, 73.9348, "Kharadi, Pune, Maharashtra"),
    "viman nagar, pune": (18.5679, 73.9143, "Viman Nagar, Pune, Maharashtra"),
    "hadapsar, pune": (18.5089, 73.9259, "Hadapsar, Pune, Maharashtra"),
    "magarpatta, pune": (18.5158, 73.9272, "Magarpatta, Hadapsar, Pune"),
    "koregaon park, pune": (18.5362, 73.8940, "Koregaon Park, Pune, Maharashtra"),
    "kalyani nagar, pune": (18.5463, 73.9033, "Kalyani Nagar, Pune, Maharashtra"),
    "aundh, pune": (18.5602, 73.8031, "Aundh, Pune, Maharashtra"),
    "kothrud, pune": (18.5074, 73.8077, "Kothrud, Pune, Maharashtra"),
    "bavdhan, pune": (18.5135, 73.7785, "Bavdhan, Pune, Maharashtra"),
    "pimple saudagar, pune": (18.5982, 73.7972, "Pimple Saudagar, Pune, Maharashtra"),
    "pimple gurav, pune": (18.5877, 73.8165, "Pimple Gurav, Pune, Maharashtra"),
    "marunji, hinjawadi, pune": (18.6061, 73.7192, "Marunji, Hinjawadi, Pune"),
    "balewadi, pune": (18.5764, 73.7798, "Balewadi, Pune, Maharashtra"),
    "wagholi, pune": (18.5808, 73.9787, "Wagholi, Pune, Maharashtra"),
    "ravet, pune": (18.6497, 73.7450, "Ravet, Pune, Maharashtra"),
    "punawale, pune": (18.6317, 73.7336, "Punawale, Pune, Maharashtra"),
    "mundhwa, pune": (18.5312, 73.9288, "Mundhwa, Pune, Maharashtra"),
    "kondhwa, pune": (18.4771, 73.8907, "Kondhwa, Pune, Maharashtra"),
    "undri, pune": (18.4526, 73.9114, "Undri, Pune, Maharashtra"),
    "lohegaon, pune": (18.6012, 73.9182, "Lohegaon, Pune, Maharashtra"),
    "dhanori, pune": (18.5959, 73.8966, "Dhanori, Pune, Maharashtra"),
    "sinhagad road, pune": (18.4727, 73.8199, "Sinhagad Road, Pune, Maharashtra"),
    "warje, pune": (18.4865, 73.7968, "Warje, Pune, Maharashtra"),
    "sus, pune": (18.5469, 73.7517, "Sus, Pune, Maharashtra"),
    "pashan, pune": (18.5367, 73.7921, "Pashan, Pune, Maharashtra"),
    "mahalunge, pune": (18.5736, 73.7586, "Mahalunge, Pune, Maharashtra"),
    "wakad road, pune": (18.5987, 73.7611, "Wakad, Pune, Maharashtra"),
    "pimpri, pune": (18.6298, 73.7997, "Pimpri, Pune, Maharashtra"),
    "chinchwad, pune": (18.6279, 73.7850, "Chinchwad, Pune, Maharashtra"),
    "akurdi, pune": (18.6492, 73.7652, "Akurdi, Pune, Maharashtra"),
    "nigdi, pune": (18.6517, 73.7686, "Nigdi, Pune, Maharashtra"),
    "bhosari, pune": (18.6292, 73.8458, "Bhosari, Pune, Maharashtra"),
    "moshi, pune": (18.6776, 73.8473, "Moshi, Pune, Maharashtra"),
    "chikhali, pune": (18.6789, 73.8091, "Chikhali, Pune, Maharashtra"),
    "shivajinagar, pune": (18.5308, 73.8475, "Shivajinagar, Pune, Maharashtra"),
    "deccan, pune": (18.5167, 73.8414, "Deccan Gymkhana, Pune, Maharashtra"),
    "camp, pune": (18.5126, 73.8797, "Camp, Pune, Maharashtra"),
    "yerwada, pune": (18.5529, 73.8797, "Yerwada, Pune, Maharashtra"),
    "keshav nagar, pune": (18.5332, 73.9517, "Keshav Nagar, Pune, Maharashtra"),
    "manjri, pune": (18.4998, 73.9721, "Manjri, Pune, Maharashtra"),
    "manjari, pune": (18.4998, 73.9721, "Manjari, Pune, Maharashtra"),
    "thergaon, pune": (18.6134, 73.7676, "Thergaon, Pimpri-Chinchwad, Pune"),
    "life republic, pune": (18.6061, 73.7192, "Life Republic, Hinjawadi, Pune"),
    "katraj, pune": (18.4529, 73.8652, "Katraj, Pune, Maharashtra"),
    "ambegaon, pune": (18.4488, 73.8384, "Ambegaon, Pune, Maharashtra"),
    "narhe, pune": (18.4479, 73.8229, "Narhe, Pune, Maharashtra"),
    "dhankawadi, pune": (18.4665, 73.8548, "Dhankawadi, Pune, Maharashtra"),
    "bibwewadi, pune": (18.4748, 73.8648, "Bibwewadi, Pune, Maharashtra"),
    "nibm, pune": (18.4728, 73.8965, "NIBM Road, Pune, Maharashtra"),
    "wanowrie, pune": (18.4879, 73.9001, "Wanowrie, Pune, Maharashtra"),
    "salunke vihar, pune": (18.4807, 73.9021, "Salunke Vihar, Pune, Maharashtra"),
    "mohammadwadi, pune": (18.4744, 73.9175, "Mohammadwadi, Pune, Maharashtra"),
    "undri, pune": (18.4526, 73.9114, "Undri, Pune, Maharashtra"),
    "handewadi, pune": (18.4722, 73.9412, "Handewadi, Pune, Maharashtra"),
    "karve nagar, pune": (18.4910, 73.8169, "Karve Nagar, Pune, Maharashtra"),
    "erandwane, pune": (18.5082, 73.8322, "Erandwane, Pune, Maharashtra"),
    "khadki, pune": (18.5625, 73.8407, "Khadki, Pune, Maharashtra"),
    "vishrantwadi, pune": (18.5734, 73.8780, "Vishrantwadi, Pune, Maharashtra"),
    "tingre nagar, pune": (18.5830, 73.8935, "Tingre Nagar, Pune, Maharashtra"),
    "wadgaon sheri, pune": (18.5527, 73.9248, "Wadgaon Sheri, Pune, Maharashtra"),
    "chandan nagar, pune": (18.5603, 73.9306, "Chandan Nagar, Pune, Maharashtra"),
    "pirangut, pune": (18.5113, 73.6815, "Pirangut, Pune, Maharashtra"),
    "chakan, pune": (18.7606, 73.8636, "Chakan, Pune, Maharashtra"),
    "talegaon, pune": (18.7376, 73.6746, "Talegaon Dabhade, Pune, Maharashtra"),
    # Major Indian Cities & Localities
    "mumbai, maharashtra": (19.0760, 72.8777, "Mumbai, Maharashtra, India"),
    "mumbai": (19.0760, 72.8777, "Mumbai, Maharashtra, India"),
    "andheri, mumbai": (19.1136, 72.8697, "Andheri, Mumbai, Maharashtra"),
    "bandra, mumbai": (19.0596, 72.8295, "Bandra, Mumbai, Maharashtra"),
    "powai, mumbai": (19.1176, 72.9060, "Powai, Mumbai, Maharashtra"),
    "thane": (19.2183, 72.9781, "Thane, Maharashtra, India"),
    "navi mumbai": (19.0330, 73.0297, "Navi Mumbai, Maharashtra, India"),
    "bengaluru, karnataka": (12.9716, 77.5946, "Bengaluru, Karnataka, India"),
    "bangalore": (12.9716, 77.5946, "Bengaluru, Karnataka, India"),
    "whitefield, bangalore": (12.9698, 77.7499, "Whitefield, Bengaluru"),
    "koramangala, bangalore": (12.9352, 77.6245, "Koramangala, Bengaluru"),
    "indiranagar, bangalore": (12.9784, 77.6408, "Indiranagar, Bengaluru"),
    "hsr layout, bangalore": (12.9121, 77.6446, "HSR Layout, Bengaluru"),
    "electronic city, bangalore": (12.8452, 77.6602, "Electronic City, Bengaluru"),
    "hyderabad, telangana": (17.3850, 78.4867, "Hyderabad, Telangana, India"),
    "hyderabad": (17.3850, 78.4867, "Hyderabad, Telangana, India"),
    "gachibowli, hyderabad": (17.4401, 78.3489, "Gachibowli, Hyderabad"),
    "hitech city, hyderabad": (17.4435, 78.3772, "HITEC City, Hyderabad"),
    "madhapur, hyderabad": (17.4483, 78.3915, "Madhapur, Hyderabad"),
    "kondapur, hyderabad": (17.4600, 78.3568, "Kondapur, Hyderabad"),
    "delhi": (28.6139, 77.2090, "New Delhi, India"),
    "new delhi": (28.6139, 77.2090, "New Delhi, India"),
    "gurgaon": (28.4595, 77.0266, "Gurugram, Haryana, India"),
    "gurugram": (28.4595, 77.0266, "Gurugram, Haryana, India"),
    "noida": (28.5355, 77.3910, "Noida, Uttar Pradesh, India"),
    "chennai": (13.0827, 80.2707, "Chennai, Tamil Nadu, India"),
    "kolkata": (22.5726, 88.3639, "Kolkata, West Bengal, India"),
    "ahmedabad": (23.0225, 72.5714, "Ahmedabad, Gujarat, India"),
    # Global Cities
    "new york, ny": (40.7128, -74.0060, "New York, NY, USA"),
    "new york": (40.7128, -74.0060, "New York, NY, USA"),
    "astoria, new york": (40.7644, -73.9235, "Astoria, Queens, New York"),
    "brooklyn, new york": (40.6782, -73.9442, "Brooklyn, New York"),
    "manhattan, new york": (40.7831, -73.9712, "Manhattan, New York"),
    "queens, new york": (40.7282, -73.7949, "Queens, New York"),
    "london, uk": (51.5072, -0.1276, "London, United Kingdom"),
    "london": (51.5072, -0.1276, "London, United Kingdom"),
    "san francisco, ca": (37.7749, -122.4194, "San Francisco, CA, USA"),
    "chicago, il": (41.8781, -87.6298, "Chicago, IL, USA"),
    "austin, tx": (30.2672, -97.7431, "Austin, TX, USA"),
    "seattle, wa": (47.6062, -122.3321, "Seattle, WA, USA"),
    "boston, ma": (42.3601, -71.0589, "Boston, MA, USA"),
    "toronto": (43.6532, -79.3832, "Toronto, ON, Canada"),
    "singapore": (1.3521, 103.8198, "Singapore"),
}

_cache: Dict[str, Any] = {}
_nominatim_lock = asyncio.Lock()
_last_nominatim_call = 0.0


def _load_cache() -> None:
    if os.path.exists(CACHE_PATH):
        try:
            with open(CACHE_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                _cache.update(data)
        except Exception:
            pass


def _save_cache() -> None:
    try:
        os.makedirs(DOWNLOADS_DIR, exist_ok=True)
        # Bound cache size to latest 500 entries
        if len(_cache) > 500:
            keys = list(_cache.keys())[-500:]
            trimmed = {k: _cache[k] for k in keys}
            _cache.clear()
            _cache.update(trimmed)
        with open(CACHE_PATH, "w", encoding="utf-8") as f:
            json.dump(_cache, f, ensure_ascii=False)
    except Exception:
        pass


_load_cache()


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute great-circle distance in kilometers between two WGS84 points."""
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def _normalize_place_key(query: str) -> str:
    return re.sub(r"\s+", " ", (query or "").strip().lower())


def _deterministic_jitter(seed_text: str, radius_deg: float = 0.0022) -> Tuple[float, float]:
    """Small deterministic offset (~200m) so properties sharing a locality centroid don't stack identically."""
    digest = hashlib.sha256(seed_text.encode("utf-8")).digest()
    angle = (int.from_bytes(digest[:2], "big") / 65535.0) * 2 * math.pi
    dist = (0.25 + 0.75 * (int.from_bytes(digest[2:4], "big") / 65535.0)) * radius_deg
    return round(math.sin(angle) * dist, 6), round(math.cos(angle) * dist, 6)


def _lookup_seed(query: str) -> Optional[Tuple[float, float, str]]:
    key = _normalize_place_key(query)
    if key in SEED_COORDINATES:
        return SEED_COORDINATES[key]
    # Try normalized city + locality aliases (e.g. 'bengaluru' -> 'bangalore')
    alt = key.replace("bengaluru", "bangalore").replace("gurugram", "gurgaon")
    if alt in SEED_COORDINATES:
        return SEED_COORDINATES[alt]
    # Try matching first + last comma segment
    parts = [p.strip() for p in alt.split(",") if p.strip()]
    if len(parts) >= 2:
        pair = f"{parts[0]}, {parts[-1]}"
        if pair in SEED_COORDINATES:
            return SEED_COORDINATES[pair]
    # Try matching locality prefix inside known seeds, longest/most-specific head first,
    # and never match a bare city key (no comma) against a multi-part locality string.
    alt_has_comma = "," in alt
    sorted_seeds = sorted(
        SEED_COORDINATES.items(),
        key=lambda kv: len(kv[0].split(",")[0].strip()),
        reverse=True,
    )
    for seed_key, coords in sorted_seeds:
        seed_head = seed_key.split(",")[0].strip()
        if "," not in seed_key and alt_has_comma:
            continue
        if len(seed_head) >= 4 and re.search(rf"\b{re.escape(seed_head)}\b", alt):
            if not alt_has_comma or "," not in seed_key or seed_key.split(",")[-1].strip() in alt:
                return coords
    return None


# Curated major Transit, IT Park, Hospital & School POIs for instant nearby-distance calculation
POI_CATALOG: List[Dict[str, Any]] = [
    # Pune Metro & Rail
    {"category": "Metro", "name": "Hinjewadi Phase 1 Metro", "lat": 18.5919, "lng": 73.7385},
    {"category": "Metro", "name": "Balewadi Phata Metro", "lat": 18.5734, "lng": 73.7779},
    {"category": "Metro", "name": "Wakad Chowk Metro", "lat": 18.5992, "lng": 73.7623},
    {"category": "Metro", "name": "Shivajinagar Metro", "lat": 18.5324, "lng": 73.8482},
    {"category": "Metro", "name": "Vanaz Metro", "lat": 18.5084, "lng": 73.8065},
    {"category": "Metro", "name": "Garware College Metro", "lat": 18.5142, "lng": 73.8371},
    {"category": "Metro", "name": "Ruby Hall Metro", "lat": 18.5328, "lng": 73.8766},
    {"category": "Metro", "name": "Ramwadi Metro", "lat": 18.5554, "lng": 73.9136},
    {"category": "Metro", "name": "PCMC Metro", "lat": 18.6279, "lng": 73.8012},
    # Pune IT Parks & Business Hubs
    {"category": "IT Park", "name": "Hinjewadi Infotech Park", "lat": 18.5913, "lng": 73.7389},
    {"category": "IT Park", "name": "Balewadi High Street", "lat": 18.5738, "lng": 73.7760},
    {"category": "IT Park", "name": "EON IT Park Kharadi", "lat": 18.5517, "lng": 73.9516},
    {"category": "IT Park", "name": "Magarpatta Cybercity", "lat": 18.5158, "lng": 73.9272},
    {"category": "IT Park", "name": "Panchshil Tech Park Yerwada", "lat": 18.5529, "lng": 73.8902},
    # Pune Hospitals
    {"category": "Hospital", "name": "Jupiter Hospital Baner", "lat": 18.5625, "lng": 73.7772},
    {"category": "Hospital", "name": "Ruby Hall Clinic Hinjewadi", "lat": 18.5915, "lng": 73.7438},
    {"category": "Hospital", "name": "Sahyadri Hospital Kothrud", "lat": 18.5072, "lng": 73.8126},
    {"category": "Hospital", "name": "Manipal Hospital Kharadi", "lat": 18.5511, "lng": 73.9410},
    {"category": "Hospital", "name": "Aditya Birla Hospital Chinchwad", "lat": 18.6248, "lng": 73.7768},
    # Pune Schools & Universities
    {"category": "School", "name": "Vibgyor High Balewadi", "lat": 18.5761, "lng": 73.7745},
    {"category": "School", "name": "Symbiosis Infotech Campus", "lat": 18.5947, "lng": 73.7368},
    {"category": "School", "name": "MIT-WPU Kothrud", "lat": 18.5177, "lng": 73.8152},
    {"category": "School", "name": "Bishop's School Kalyani Nagar", "lat": 18.5488, "lng": 73.9045},
    # Mumbai / Bengaluru / Hyderabad / NY quick POIs
    {"category": "Metro", "name": "Andheri Metro Station", "lat": 19.1197, "lng": 72.8464},
    {"category": "IT Park", "name": "BKC Business District", "lat": 19.0653, "lng": 72.8682},
    {"category": "Metro", "name": "Indiranagar Metro", "lat": 12.9783, "lng": 77.6408},
    {"category": "IT Park", "name": "ITPL Whitefield", "lat": 12.9850, "lng": 77.7366},
    {"category": "Metro", "name": "HITEC City Metro", "lat": 17.4488, "lng": 78.3832},
    {"category": "IT Park", "name": "Mindspace Madhapur", "lat": 17.4416, "lng": 78.3812},
    {"category": "Metro", "name": "Times Square Subway", "lat": 40.7580, "lng": -73.9855},
    {"category": "Metro", "name": "King's Cross Underground", "lat": 51.5308, "lng": -0.1238},
]

# Pre-seeded society coordinates for instant 0ms building-level placement
SEED_SOCIETIES: Dict[str, Tuple[float, float]] = {
    "life republic": (18.6095, 73.7198),
    "kolte patil life republic": (18.6095, 73.7198),
    "blue ridge": (18.5798, 73.7395),
    "megapolis": (18.5754, 73.6881),
    "joyville": (18.6001, 73.7267),
    "shapoorji pallonji joyville": (18.6001, 73.7267),
    "godrej park ridge": (18.5042, 73.9729),
    "amanora": (18.5186, 73.9389),
    "magarpatta": (18.5158, 73.9272),
    "gera": (18.5542, 73.9488),
    "blue pearl": (18.5478, 73.7532),
    "yashone": (18.5982, 73.7346),
    "gk atlanta": (18.5974, 73.7568),
    "pethkar siyona": (18.6304, 73.7376),
    "rahul downtown": (18.6331, 73.7314),
    "kalpataru jade": (18.5568, 73.7764),
    "aditya breeze park": (18.5739, 73.7755),
    "mahindra tathawade": (18.6224, 73.7495),
}


def compute_nearby_pois(lat: float, lng: float, max_km: float = 20.0) -> List[Dict[str, Any]]:
    """Return the closest POI per category (Metro, IT Park, Hospital, School) within max_km."""
    best_by_cat: Dict[str, Dict[str, Any]] = {}
    for poi in POI_CATALOG:
        dist = haversine_km(lat, lng, poi["lat"], poi["lng"])
        if dist > max_km:
            continue
        cat = poi["category"]
        if cat not in best_by_cat or dist < best_by_cat[cat]["distance_km"]:
            best_by_cat[cat] = {"category": cat, "name": poi["name"], "distance_km": dist}
    return sorted(best_by_cat.values(), key=lambda x: x["distance_km"])


async def _query_photon(query: str) -> Optional[Tuple[float, float]]:
    """Fast keyless OSM Photon geocoder for building/society-level coordinates."""
    try:
        async with httpx.AsyncClient(timeout=3.5) as client:
            resp = await client.get(
                "https://photon.komoot.io/api/",
                params={"q": query, "limit": 1},
                headers=NOMINATIM_HEADERS,
            )
        if resp.status_code == 200:
            feats = resp.json().get("features") or []
            if feats:
                coords = feats[0].get("geometry", {}).get("coordinates")
                if isinstance(coords, list) and len(coords) >= 2:
                    return round(float(coords[1]), 6), round(float(coords[0]), 6)
    except Exception:
        pass
    return None


def _lookup_seed_society(text: str) -> Optional[Tuple[float, float]]:
    low = _normalize_place_key(text)
    if not low:
        return None
    for key in sorted(SEED_SOCIETIES, key=len, reverse=True):
        if key in low:
            return SEED_SOCIETIES[key]
    return None


async def _query_nominatim(endpoint: str, params: Dict[str, Any]) -> Any:
    global _last_nominatim_call
    async with _nominatim_lock:
        elapsed = time.monotonic() - _last_nominatim_call
        if elapsed < 1.05:
            await asyncio.sleep(1.05 - elapsed)
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(
                    f"https://nominatim.openstreetmap.org/{endpoint}",
                    params={**params, "format": "jsonv2"},
                    headers=NOMINATIM_HEADERS,
                )
            _last_nominatim_call = time.monotonic()
            if resp.status_code == 200:
                return resp.json()
        except Exception:
            _last_nominatim_call = time.monotonic()
    return None


async def geocode_query(query: str, limit: int = 5) -> List[Dict[str, Any]]:
    """Return matching map locations for autocomplete or center resolution."""
    key = _normalize_place_key(query)
    if not key or len(key) < 2:
        return []

    cache_key = f"search:{key}:{limit}"
    if cache_key in _cache:
        return _cache[cache_key]

    matches: List[Dict[str, Any]] = []
    seed = _lookup_seed(key)
    if seed:
        matches.append(
            {
                "display_name": seed[2],
                "short_name": seed[2].split(",")[0].strip(),
                "lat": seed[0],
                "lng": seed[1],
            }
        )

    # Also match multiple seeds for partial autocomplete queries (e.g., "ban", "pune")
    for s_key, (lat, lng, disp) in SEED_COORDINATES.items():
        if key in s_key and not any(abs(m["lat"] - lat) < 1e-4 and abs(m["lng"] - lng) < 1e-4 for m in matches):
            matches.append({"display_name": disp, "short_name": disp.split(",")[0].strip(), "lat": lat, "lng": lng})
        if len(matches) >= limit:
            break

    if len(matches) < limit:
        data = await _query_nominatim("search", {"q": query, "limit": limit, "addressdetails": 1})
        if isinstance(data, list):
            for row in data:
                try:
                    lat = float(row["lat"])
                    lng = float(row["lon"])
                    disp = row.get("display_name", query)
                    short = disp.split(",")[0].strip()
                    if not any(abs(m["lat"] - lat) < 1e-4 and abs(m["lng"] - lng) < 1e-4 for m in matches):
                        matches.append({"display_name": disp, "short_name": short, "lat": lat, "lng": lng})
                except (KeyError, TypeError, ValueError):
                    continue

    result = matches[:limit]
    if result:
        _cache[cache_key] = result
        _save_cache()
    return result


async def reverse_geocode(lat: float, lng: float) -> Dict[str, Any]:
    """Convert map click coordinates into a clean city/locality string for rental search."""
    cache_key = f"rev:{round(lat, 3)}:{round(lng, 3)}"
    if cache_key in _cache:
        return _cache[cache_key]

    data = await _query_nominatim("reverse", {"lat": lat, "lon": lng, "zoom": 14, "addressdetails": 1})
    if isinstance(data, dict) and data.get("address"):
        addr = data["address"]
        locality = addr.get("suburb") or addr.get("neighbourhood") or addr.get("city_district") or addr.get("town") or ""
        city = addr.get("city") or addr.get("town") or addr.get("county") or addr.get("state_district") or ""
        state = addr.get("state") or ""
        parts = [p for p in (locality, city) if p and p.lower() != city.lower() or p == city]
        # Deduplicate while preserving order
        seen = set()
        clean_parts = []
        for p in (locality, city, state if not locality else ""):
            if p and p.lower() not in seen:
                seen.add(p.lower())
                clean_parts.append(p)
        loc_str = ", ".join(clean_parts[:2]) or data.get("display_name", f"{lat:.4f}, {lng:.4f}")
        res = {"location": loc_str, "display_name": data.get("display_name", loc_str), "lat": lat, "lng": lng}
        _cache[cache_key] = res
        _save_cache()
        return res

    # Offline / fallback nearest seed lookup
    nearest_name = f"{lat:.4f}, {lng:.4f}"
    best_dist = 50.0
    for _, (s_lat, s_lng, s_disp) in SEED_COORDINATES.items():
        d = haversine_km(lat, lng, s_lat, s_lng)
        if d < best_dist:
            best_dist = d
            nearest_name = ", ".join(s_disp.split(",")[:2]).strip()
    return {"location": nearest_name, "display_name": nearest_name, "lat": lat, "lng": lng}


async def resolve_location_center(location: str) -> Optional[Dict[str, Any]]:
    """Resolve a user-entered location string to a center coordinate."""
    seed = _lookup_seed(location)
    if seed:
        return {"lat": seed[0], "lng": seed[1], "display_name": seed[2]}
    results = await geocode_query(location, limit=1)
    if results:
        return {"lat": results[0]["lat"], "lng": results[0]["lng"], "display_name": results[0]["display_name"]}
    return None


async def enrich_listings_coordinates(
    listings: List[Dict],
    center_lat: Optional[float],
    center_lng: Optional[float],
    fallback_location: str,
) -> List[Dict]:
    """Attach exact/society/neighborhood lat/lng, distance_km, and nearby POIs to each listing."""
    # Gather unique society + locality queries not yet cached
    society_queries: List[Tuple[str, str]] = []
    seen_soc = set()
    unresolved_queries: List[str] = []
    seen_queries = set()

    for item in listings:
        if isinstance(item.get("lat"), (int, float)) and isinstance(item.get("lng"), (int, float)):
            continue
        soc = (item.get("society") or "").strip()
        loc_str = (item.get("location") or fallback_location or "").strip()
        addr_str = (item.get("address") or "").strip()
        name_str = (item.get("name") or item.get("title") or "").strip()

        if soc and not _lookup_seed_society(soc) and not _lookup_seed_society(name_str):
            soc_key = _normalize_place_key(f"{soc}, {loc_str}")
            if soc_key not in seen_soc and f"soc:{soc_key}" not in _cache:
                seen_soc.add(soc_key)
                society_queries.append((soc_key, f"{soc}, {loc_str}"))

        if not loc_str or _lookup_seed(loc_str) or (addr_str and _lookup_seed(addr_str)):
            continue
        norm = _normalize_place_key(loc_str)
        if norm not in seen_queries and f"point:{norm}" not in _cache:
            seen_queries.add(norm)
            unresolved_queries.append(loc_str)

    # Resolve up to 6 unique societies concurrently via Photon (fast, keyless)
    if society_queries[:6]:
        photon_results = await asyncio.gather(
            *[_query_photon(q) for _, q in society_queries[:6]],
            return_exceptions=True,
        )
        for (soc_key, _), res in zip(society_queries[:6], photon_results):
            if isinstance(res, tuple):
                # Validate society hit is reasonably close to search center (<= 60 km) so bad matches are ignored
                if center_lat is None or center_lng is None or haversine_km(center_lat, center_lng, res[0], res[1]) <= 60.0:
                    _cache[f"soc:{soc_key}"] = res

    # Cap live Nominatim locality lookups per job to keep searches responsive
    for q in unresolved_queries[:4]:
        norm = _normalize_place_key(q)
        found = await geocode_query(q, limit=1)
        if found:
            _cache[f"point:{norm}"] = (found[0]["lat"], found[0]["lng"])
    if society_queries[:6] or unresolved_queries[:4]:
        _save_cache()

    enriched: List[Dict] = []
    for idx, item in enumerate(listings):
        lat = item.get("lat")
        lng = item.get("lng")
        precision = item.get("coord_precision") or "exact"

        if not (isinstance(lat, (int, float)) and isinstance(lng, (int, float))):
            loc_str = (item.get("location") or "").strip()
            addr_str = (item.get("address") or "").strip()
            name_str = (item.get("name") or item.get("title") or "").strip()
            soc_str = (item.get("society") or "").strip()

            soc_seed = _lookup_seed_society(soc_str) or _lookup_seed_society(addr_str) or _lookup_seed_society(name_str)
            soc_cache_key = f"soc:{_normalize_place_key(f'{soc_str}, {loc_str or fallback_location}')}" if soc_str else ""

            if soc_seed:
                precision = "society"
                d_lat, d_lng = _deterministic_jitter(f"{item.get('link', '')}|{idx}", radius_deg=0.0005)
                lat = round(soc_seed[0] + d_lat, 6)
                lng = round(soc_seed[1] + d_lng, 6)
            elif soc_cache_key and soc_cache_key in _cache:
                precision = "society"
                s_lat, s_lng = _cache[soc_cache_key]
                d_lat, d_lng = _deterministic_jitter(f"{item.get('link', '')}|{idx}", radius_deg=0.0005)
                lat = round(s_lat + d_lat, 6)
                lng = round(s_lng + d_lng, 6)
            else:
                precision = "neighborhood"
                norm = _normalize_place_key(loc_str)
                seed = (
                    (_lookup_seed(loc_str) if loc_str else None)
                    or (_lookup_seed(addr_str) if addr_str else None)
                    or (_lookup_seed(name_str) if name_str else None)
                )
                if seed:
                    base_lat, base_lng = seed[0], seed[1]
                elif norm and f"point:{norm}" in _cache:
                    base_lat, base_lng = _cache[f"point:{norm}"]
                elif not loc_str or loc_str.lower() == (fallback_location or "").strip().lower():
                    fb_seed = _lookup_seed(fallback_location)
                    if fb_seed:
                        base_lat, base_lng = fb_seed[0], fb_seed[1]
                    elif center_lat is not None and center_lng is not None:
                        base_lat, base_lng = center_lat, center_lng
                    else:
                        base_lat, base_lng = None, None
                else:
                    base_lat, base_lng = None, None

                if base_lat is not None and base_lng is not None:
                    d_lat, d_lng = _deterministic_jitter(f"{item.get('title', '')}|{item.get('link', '')}|{idx}")
                    lat = round(base_lat + d_lat, 6)
                    lng = round(base_lng + d_lng, 6)

        item_copy = dict(item)
        if isinstance(lat, (int, float)) and isinstance(lng, (int, float)):
            item_copy["lat"] = lat
            item_copy["lng"] = lng
            item_copy["coord_precision"] = precision
            item_copy["nearby_pois"] = compute_nearby_pois(lat, lng)
            if center_lat is not None and center_lng is not None:
                item_copy["distance_km"] = haversine_km(center_lat, center_lng, lat, lng)
        enriched.append(item_copy)

    return enriched
