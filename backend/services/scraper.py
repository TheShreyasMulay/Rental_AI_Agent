import asyncio
import os
import random
import re
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Callable, Dict, List, Optional, Tuple
from urllib.parse import quote_plus

import httpx
from bs4 import BeautifulSoup
from dotenv import load_dotenv

load_dotenv()

_executor = ThreadPoolExecutor(max_workers=2)

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}

INDIAN_CITY_SLUGS = {
    "pune": "pune",
    "mumbai": "mumbai",
    "navi mumbai": "navi-mumbai",
    "thane": "thane",
    "bangalore": "bangalore",
    "bengaluru": "bangalore",
    "hyderabad": "hyderabad",
    "delhi": "new-delhi",
    "new delhi": "new-delhi",
    "gurgaon": "gurgaon",
    "gurugram": "gurgaon",
    "noida": "noida",
    "greater noida": "greater-noida",
    "chennai": "chennai",
    "kolkata": "kolkata",
    "ahmedabad": "ahmedabad",
    "jaipur": "jaipur",
    "chandigarh": "chandigarh",
    "kochi": "kochi",
    "indore": "indore",
    "nagpur": "nagpur",
    "surat": "surat",
    "lucknow": "lucknow",
    "coimbatore": "coimbatore",
    "vadodara": "vadodara",
    "bhopal": "bhopal",
    "visakhapatnam": "visakhapatnam",
    "bhubaneswar": "bhubaneswar",
    "mysore": "mysore",
    "mysuru": "mysore",
    "nashik": "nashik",
}

SQUAREYARDS_CITY_SLUGS = {
    "new-delhi": "delhi",
    "bangalore": "bangalore",
    "navi-mumbai": "navi-mumbai",
    "greater-noida": "greater-noida",
}

CRAIGSLIST_SUBDOMAINS = {
    "new york": "newyork",
    "nyc": "newyork",
    "manhattan": "newyork",
    "brooklyn": "newyork",
    "san francisco": "sfbay",
    "sf": "sfbay",
    "bay area": "sfbay",
    "oakland": "sfbay",
    "san jose": "sfbay",
    "los angeles": "losangeles",
    "la": "losangeles",
    "chicago": "chicago",
    "boston": "boston",
    "seattle": "seattle",
    "austin": "austin",
    "denver": "denver",
    "miami": "miami",
    "atlanta": "atlanta",
    "dallas": "dallas",
    "houston": "houston",
    "washington": "washingtondc",
    "dc": "washingtondc",
    "philadelphia": "philadelphia",
    "san diego": "sandiego",
    "portland": "portland",
    "phoenix": "phoenix",
    "toronto": "toronto",
    "vancouver": "vancouver",
    "montreal": "montreal",
    "london": "london",
    "berlin": "berlin",
    "paris": "paris",
    "amsterdam": "amsterdam",
    "dublin": "dublin",
    "sydney": "sydney",
    "melbourne": "melbourne",
    "singapore": "singapore",
    "tokyo": "tokyo",
}

DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")

FB_NAV_NOISE = (
    "shop by category",
    "townhouses for rent",
    "condos for rent",
    "apartments for rent",
    "श्रेणीनुसार",
    "भाडे तत्त्वावरील",
    "create new listing",
    "marketplace",
    "log in",
)


def normalize_digits(text: str) -> str:
    """Convert Devanagari digits to ASCII digits and normalize whitespace."""
    if not text:
        return ""
    return re.sub(r"\s+", " ", text.translate(DEVANAGARI_DIGITS)).strip()


def parse_location_parts(location: str) -> Tuple[Optional[str], str, str]:
    """
    Parse user location string into (locality_hint, city_display, city_slug).
    Examples:
      'Pune, Maharashtra' -> (None, 'Pune', 'pune')
      'Baner, Pune' -> ('Baner', 'Pune', 'pune')
      'Hinjewadi, Pune, Maharashtra' -> ('Hinjewadi', 'Pune', 'pune')
      'New York, NY' -> (None, 'New York', 'new york')
    """
    parts = [p.strip() for p in location.split(",") if p.strip()]
    if not parts:
        return None, "Pune", "pune"

    # Check if any segment matches a known city directly
    matched_idx = None
    matched_slug = None
    for idx, part in enumerate(parts):
        key = part.lower()
        if key in INDIAN_CITY_SLUGS:
            matched_idx = idx
            matched_slug = INDIAN_CITY_SLUGS[key]
            break
        if key in CRAIGSLIST_SUBDOMAINS:
            matched_idx = idx
            matched_slug = key
            break

    if matched_idx is not None:
        city_display = parts[matched_idx]
        locality = parts[0] if matched_idx > 0 else None
        return locality, city_display, matched_slug or city_display.lower()

    # Fallback: first part is city
    city_display = parts[0]
    city_slug = city_display.lower().replace(" ", "-")
    return None, city_display, city_slug


def is_indian_location(location: str) -> bool:
    """Detect whether the requested location is in India (INR) or international."""
    loc_lower = location.lower()
    # Check recognized city first so e.g. 'Little India, Singapore' resolves to Singapore
    _, _, slug = parse_location_parts(location)
    if slug in INDIAN_CITY_SLUGS.values():
        return True
    if slug in CRAIGSLIST_SUBDOMAINS:
        return False
    if any(k in loc_lower for k in ("india", "maharashtra", "karnataka", "telangana", "tamil nadu", "delhi", "gujarat", "kerala", "uttar pradesh", "haryana", "rajasthan", "west bengal")):
        return True
    return False


def parse_rent_amount(price_text: str) -> Optional[int]:
    """Extract numeric monthly rent from strings like '₹ 25,000', '₹1.2 Lac', '$95', '$2,450/mo'."""
    if not price_text:
        return None
    cleaned = normalize_digits(price_text).lower()
    # Handle Lac / Lakh (e.g. 1.2 lac -> 120000)
    lac_match = re.search(r"(\d+(?:\.\d+)?)\s*(?:lac|lakh|l)\b", cleaned)
    if lac_match:
        return int(float(lac_match.group(1)) * 100000)
    # Handle 'k' suffix (e.g. 25k -> 25000)
    k_match = re.search(r"(\d+(?:\.\d+)?)\s*k\b", cleaned)
    if k_match:
        return int(float(k_match.group(1)) * 1000)
    # Standard digits with commas (3+ digits) or currency-prefixed small amounts ($95)
    num_match = re.search(r"(?:[₹$£€]\s*(\d[\d,]*)|(\d[\d,]{2,}))", cleaned)
    if num_match:
        raw_num = num_match.group(1) or num_match.group(2)
        try:
            return int(raw_num.replace(",", ""))
        except ValueError:
            return None
    return None


def _extract_rent_from_post_text(text: str) -> Optional[int]:
    """Extract rent only from currency- or rent-labeled phrases so '850 sqft' is not mistaken for rent."""
    cleaned = normalize_digits(text)
    labeled = re.search(
        r"(?:[₹$£€]\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:lac|lakh|k))?|(?:rent|rs\.?|inr)\s*[:\-]?\s*(?:[₹$£€]\s*)?\d[\d,]*(?:\.\d+)?(?:\s*(?:lac|lakh|k))?)",
        cleaned,
        re.IGNORECASE,
    )
    if not labeled:
        return None
    return parse_rent_amount(labeled.group(0))


def extract_bhk_number(text: str) -> Optional[str]:
    """Extract bedroom count from text such as '2 BHK Flat' or '3 Bedroom Apartment'."""
    if not text:
        return None
    m = re.search(r"(\d+)\s*(?:bhk|bed(?:room)?s?|br\b)", text, re.IGNORECASE)
    if m:
        return m.group(1)
    if re.search(r"\b(?:studio|1\s*rk)\b", text, re.IGNORECASE):
        return "1"
    return None


def _is_rental_text(text: str) -> bool:
    """Check if text block looks like a real rental listing rather than UI chrome."""
    text_lower = normalize_digits(text).lower()
    if any(noise in text_lower for noise in FB_NAV_NOISE) and len(text_lower) < 160:
        return False
    keywords = [
        "₹", "rs.", "rs ", "$", "£", "€", "/month", "/mo", "per month",
        "bhk", "flat", "apartment", "rent", "furnished", "bedroom", "1rk", "studio",
    ]
    return any(k in text_lower for k in keywords)


# ── Source 1: MagicBricks ─────────────────────────────────────────────────────

def _build_magicbricks_url(city_slug: str, bhk: str, property_type: str) -> str:
    base_slug = f"flats-for-rent-in-{city_slug}-pppfr"
    if property_type and property_type.lower() in ("house", "independent house", "villa", "house / villa"):
        base_slug = f"independent-house-for-rent-in-{city_slug}-pppfr"
    elif property_type and property_type.lower() in ("pg", "pg / studio", "pg / shared"):
        base_slug = f"pg-hostels-in-{city_slug}-pppfr"

    url = f"https://www.magicbricks.com/{base_slug}"
    params = []
    if bhk and bhk != "Any" and "+" not in bhk:
        bhk_num = bhk.replace("+", "")
        if bhk_num.isdigit():
            params.append(f"bedrooms={bhk_num}-BHK")
    if params:
        url += "?" + "&".join(params)
    return url


def _parse_magicbricks_cards(html: str, city_display: str, locality_hint: Optional[str]) -> List[Dict]:
    soup = BeautifulSoup(html, "html.parser")
    cards = soup.select(".mb-srp__card")
    listings: List[Dict] = []

    for card in cards:
        try:
            title_el = card.select_one(".mb-srp__card--title")
            title = normalize_digits(title_el.get_text(" ", strip=True)) if title_el else ""
            if not title:
                continue

            price_el = card.select_one(".mb-srp__card__price--amount")
            price = normalize_digits(price_el.get_text(" ", strip=True)) if price_el else "N/A"
            rent_val = parse_rent_amount(price)

            owner_el = card.select_one(".mb-srp__card__ads--name")
            owner_text = normalize_digits(owner_el.get_text(" ", strip=True)) if owner_el else ""
            listed_by = "By Owner" if "owner" in owner_text.lower() else ("By Agent" if owner_text else "N/A")

            posted_el = card.select_one(".mb-srp__card__photo__fig--post")
            posted_date = normalize_digits(posted_el.get_text(" ", strip=True)).replace("Posted:", "").strip() if posted_el else "Recent"

            # Extract summary attribute pairs (Furnishing, Bathroom, Super Area, Tenant Preferred, Society, etc.)
            attrs: Dict[str, str] = {}
            for item in card.select(".mb-srp__card__summary__list--item"):
                label_el = item.select_one(".mb-srp__card__summary--label")
                val_el = item.select_one(".mb-srp__card__summary--value")
                if label_el and val_el:
                    attrs[normalize_digits(label_el.get_text(" ", strip=True)).lower()] = normalize_digits(
                        val_el.get_text(" ", strip=True)
                    )

            desc_el = card.select_one(".mb-srp__card--desc")
            desc = normalize_digits(desc_el.get_text(" ", strip=True)) if desc_el else ""

            link_el = card.find("a", href=True)
            link = link_el["href"] if link_el else ""
            if link and not link.startswith("http"):
                link = "https://www.magicbricks.com" + link

            society = attrs.get("society") or attrs.get("project") or ""
            # Extract locality from title "... in Hinjawadi, Pune"
            loc_match = re.search(r"\bin\s+([^,]+(?:,\s*[^,]+)?)$", title, re.IGNORECASE)
            extracted_loc = loc_match.group(1).strip() if loc_match else city_display
            if society and society.lower() not in extracted_loc.lower():
                address = f"{society}, {extracted_loc}"
            else:
                address = extracted_loc

            area_sqft = attrs.get("super area") or attrs.get("carpet area") or "N/A"
            furnishing = attrs.get("furnishing") or "N/A"
            baths = attrs.get("bathroom") or "N/A"
            beds = extract_bhk_number(title) or "N/A"
            tenant = attrs.get("tenant preferred") or ""
            floor_info = attrs.get("floor") or ""

            amenities = []
            if furnishing != "N/A":
                amenities.append(furnishing)
            if tenant:
                amenities.append(f"Preferred: {tenant}")
            if floor_info:
                amenities.append(f"Floor {floor_info}")
            if "no brokerage" in desc.lower():
                amenities.append("No Brokerage")
            if "parking" in desc.lower():
                amenities.append("Parking")

            # Collect nearby landmarks as extra context for AI
            nearby_items = [
                normalize_digits(n.get_text(" ", strip=True))
                for n in card.select(".mb-srp__card__nearby__item")[:4]
            ]
            raw_parts = [title, f"Rent: {price}", f"Location: {extracted_loc}"]
            if society:
                raw_parts.append(f"Society: {society}")
            if area_sqft != "N/A":
                raw_parts.append(f"Area: {area_sqft}")
            if furnishing != "N/A":
                raw_parts.append(f"Furnishing: {furnishing}")
            if baths != "N/A":
                raw_parts.append(f"Bathrooms: {baths}")
            if owner_text:
                raw_parts.append(owner_text)
            if desc:
                raw_parts.append(desc[:300])
            if nearby_items:
                raw_parts.append("Nearby: " + ", ".join(nearby_items))

            listings.append(
                {
                    "title": title,
                    "price": f"{price}/mo" if "/mo" not in price.lower() and price != "N/A" else price,
                    "rent_value": rent_val,
                    "location": extracted_loc,
                    "address": address,
                    "society": society,
                    "beds": beds,
                    "baths": baths,
                    "area_sqft": area_sqft,
                    "furnishing": furnishing,
                    "amenities": amenities,
                    "listed_by": listed_by,
                    "posted_date": posted_date,
                    "property_type": "Independent House" if "house" in title.lower() or "villa" in title.lower() else "Apartment",
                    "link": link,
                    "source": "MagicBricks",
                    "raw_text": " | ".join(raw_parts),
                    "_locality_match": bool(locality_hint and locality_hint.lower() in (extracted_loc + " " + address).lower()),
                }
            )
        except Exception:
            continue

    return listings


async def fetch_magicbricks(
    client: httpx.AsyncClient,
    location: str,
    bhk: str,
    property_type: str,
) -> List[Dict]:
    locality_hint, city_display, city_slug = parse_location_parts(location)
    mb_city = INDIAN_CITY_SLUGS.get(city_slug, city_slug)
    url = _build_magicbricks_url(mb_city, bhk, property_type)
    try:
        resp = await client.get(url, headers=DEFAULT_HEADERS, timeout=18.0, follow_redirects=True)
        if resp.status_code != 200 or len(resp.text) < 5000:
            return []
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(None, _parse_magicbricks_cards, resp.text, city_display, locality_hint)
    except Exception as e:
        print(f"[MagicBricks] Fetch error: {e}")
        return []


# ── Source 2: SquareYards ─────────────────────────────────────────────────────

def _parse_squareyards_cards(html: str, city_display: str, locality_hint: Optional[str]) -> List[Dict]:
    soup = BeautifulSoup(html, "html.parser")
    articles = soup.select("article")
    listings: List[Dict] = []

    for art in articles:
        try:
            full_text = normalize_digits(art.get_text(" | ", strip=True))
            if "₹" not in full_text or len(full_text) < 25:
                continue

            # Title usually contains "BHK ... for Rent in ..."
            title = ""
            for seg in [s.strip() for s in full_text.split("|")]:
                if re.search(r"(?:bhk|flat|apartment|villa|house|studio|pg).*for\s+rent", seg, re.IGNORECASE):
                    title = seg
                    break
            if not title:
                h_el = art.select_one("h2, h3")
                title = normalize_digits(h_el.get_text(" ", strip=True)) if h_el else ""
            if not title:
                continue

            price_match = re.search(r"₹\s*[\d,]+(?:\.\d+)?(?:\s*(?:Lac|Lakh|K))?", full_text, re.IGNORECASE)
            price = price_match.group(0).strip() if price_match else "N/A"
            rent_val = parse_rent_amount(price)

            loc_match = re.search(r"\bin\s+([^|]+)$", title, re.IGNORECASE)
            extracted_loc = loc_match.group(1).strip() if loc_match else city_display

            beds = extract_bhk_number(title) or "N/A"
            bath_match = re.search(r"(\d+)\s*Bath", full_text, re.IGNORECASE)
            baths = bath_match.group(1) if bath_match else "N/A"

            area_match = re.search(r"(\d[\d,]*)\s*Sq\.?\s*Ft\.?", full_text, re.IGNORECASE)
            area_sqft = f"{area_match.group(1)} sqft" if area_match else "N/A"

            furn_match = re.search(r"(Semi-Furnished|Fully Furnished|Furnished|Unfurnished)", full_text, re.IGNORECASE)
            furnishing = furn_match.group(1) if furn_match else "N/A"

            listed_by = "By Owner" if "contact owner" in full_text.lower() else ("By Agent" if "contact agent" in full_text.lower() else "N/A")

            amenities = []
            if furnishing != "N/A":
                amenities.append(furnishing)
            facing_match = re.search(r"((?:East|West|North|South)(?:-[A-Za-z]+)?\s+Facing)", full_text, re.IGNORECASE)
            if facing_match:
                amenities.append(facing_match.group(1))
            park_match = re.search(r"Parking\s*\|\s*([^|]+)", full_text, re.IGNORECASE)
            if park_match and "no" not in park_match.group(1).lower():
                amenities.append(f"Parking: {park_match.group(1).strip()}")
            floor_match = re.search(r"(\d+(?:st|nd|rd|th)?\s*Floor)", full_text, re.IGNORECASE)
            if floor_match:
                amenities.append(floor_match.group(1))

            link = ""
            for a in art.find_all("a", href=True):
                href = a["href"]
                if href and not href.startswith("#") and "javascript" not in href:
                    link = href if href.startswith("http") else "https://www.squareyards.com" + href
                    break
            if not link:
                # Fallback to search page URL with project query if available
                slug_loc = re.sub(r"[^a-z0-9]+", "-", city_display.lower()).strip("-")
                link = f"https://www.squareyards.com/rent/property-for-rent-in-{slug_loc}"

            listings.append(
                {
                    "title": title,
                    "price": f"{price}/mo" if price != "N/A" else "N/A",
                    "rent_value": rent_val,
                    "location": extracted_loc,
                    "address": extracted_loc,
                    "beds": beds,
                    "baths": baths,
                    "area_sqft": area_sqft,
                    "furnishing": furnishing,
                    "amenities": amenities,
                    "listed_by": listed_by,
                    "posted_date": "Recently Added",
                    "property_type": "Independent House" if "house" in title.lower() or "villa" in title.lower() else "Apartment",
                    "link": link,
                    "source": "SquareYards",
                    "raw_text": full_text[:600],
                    "_locality_match": bool(locality_hint and locality_hint.lower() in full_text.lower()),
                }
            )
        except Exception:
            continue

    return listings


async def fetch_squareyards(
    client: httpx.AsyncClient,
    location: str,
) -> List[Dict]:
    locality_hint, city_display, city_slug = parse_location_parts(location)
    sy_city = SQUAREYARDS_CITY_SLUGS.get(city_slug, INDIAN_CITY_SLUGS.get(city_slug, city_slug))
    url = f"https://www.squareyards.com/rent/property-for-rent-in-{sy_city}"
    try:
        resp = await client.get(url, headers=DEFAULT_HEADERS, timeout=18.0, follow_redirects=True)
        if resp.status_code != 200 or len(resp.text) < 5000:
            return []
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(None, _parse_squareyards_cards, resp.text, city_display, locality_hint)
    except Exception as e:
        print(f"[SquareYards] Fetch error: {e}")
        return []


# ── Source 3: Craigslist (US / CA / UK / Global) ──────────────────────────────

def _resolve_craigslist_subdomain(location: str) -> Optional[str]:
    parts = [p.strip().lower() for p in location.split(",") if p.strip()]
    for part in parts:
        if part in CRAIGSLIST_SUBDOMAINS:
            return CRAIGSLIST_SUBDOMAINS[part]
    loc_lower = location.lower()
    # Match aliases on word boundaries (longest first) so 'Dallas, TX' never matches 'la'
    for key in sorted(CRAIGSLIST_SUBDOMAINS, key=len, reverse=True):
        if re.search(rf"\b{re.escape(key)}\b", loc_lower):
            return CRAIGSLIST_SUBDOMAINS[key]
    return None


def _parse_craigslist_cards(html: str, city_display: str, fallback_url: str) -> List[Dict]:
    soup = BeautifulSoup(html, "html.parser")
    cards = soup.select("li.cl-static-search-result, .cl-search-result")
    listings: List[Dict] = []

    for card in cards[:40]:
        title_el = card.select_one(".title") or card.find("a")
        price_el = card.select_one(".price")
        loc_el = card.select_one(".location")
        link_el = card.find("a", href=True)

        title = normalize_digits(title_el.get_text(" ", strip=True)) if title_el else ""
        price = normalize_digits(price_el.get_text(" ", strip=True)) if price_el else "N/A"
        hood = normalize_digits(loc_el.get_text(" ", strip=True)) if loc_el else city_display
        link = link_el["href"] if link_el else fallback_url
        if not title:
            continue

        beds = extract_bhk_number(title) or "N/A"
        rent_val = parse_rent_amount(price)

        listings.append(
            {
                "title": title,
                "price": f"{price}/mo" if price != "N/A" and "/mo" not in price.lower() else price,
                "rent_value": rent_val,
                "location": f"{hood}, {city_display}" if hood and hood.lower() != city_display.lower() else city_display,
                "address": hood or city_display,
                "beds": beds,
                "baths": "N/A",
                "area_sqft": "N/A",
                "furnishing": "N/A",
                "amenities": [],
                "listed_by": "N/A",
                "posted_date": "Recent",
                "property_type": "Apartment",
                "link": link,
                "source": "Craigslist",
                "raw_text": f"{title} | Rent: {price} | Area: {hood}, {city_display}",
                "_locality_match": True,
            }
        )
    return listings


async def fetch_craigslist(
    client: httpx.AsyncClient,
    location: str,
    min_price: int,
    max_price: int,
    bhk: str,
) -> List[Dict]:
    sub = _resolve_craigslist_subdomain(location)
    if not sub:
        return []

    params = []
    if min_price and min_price > 0:
        params.append(f"min_price={min_price}")
    if max_price and max_price > 0:
        params.append(f"max_price={max_price}")
    if bhk and bhk != "Any":
        bhk_num = bhk.replace("+", "")
        if bhk_num.isdigit():
            if "+" in bhk:
                params.append(f"min_bedrooms={bhk_num}")
            else:
                params.append(f"min_bedrooms={bhk_num}&max_bedrooms={bhk_num}")

    url = f"https://{sub}.craigslist.org/search/apa"
    if params:
        url += "?" + "&".join(params)

    try:
        resp = await client.get(url, headers=DEFAULT_HEADERS, timeout=18.0, follow_redirects=True)
        if resp.status_code != 200:
            return []
        _, city_display, _ = parse_location_parts(location)
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(None, _parse_craigslist_cards, resp.text, city_display, url)
    except Exception as e:
        print(f"[Craigslist] Fetch error: {e}")
        return []


# ── Source 4: Facebook Marketplace & Groups (Playwright, Optional) ────────────

def _fb_city_slug(location: str) -> str:
    _, city_display, _ = parse_location_parts(location)
    return city_display.lower().replace(" ", "_")


def _login_facebook(page) -> bool:
    email = os.getenv("FB_EMAIL", "")
    password = os.getenv("FB_PASSWORD", "")

    if not email or not password or "example.com" in email:
        print("[FB] No credentials configured — attempting guest browse.")
        return False

    print("[FB] Attempting Facebook login...")
    try:
        page.goto("https://www.facebook.com/", wait_until="domcontentloaded", timeout=20000)
        page.wait_for_timeout(2500)

        try:
            page.click(
                'button[title*="Allow"], button[title*="Accept"], [data-testid="cookie-policy-manage-dialog-accept-button"]',
                timeout=2500,
            )
            page.wait_for_timeout(800)
        except Exception:
            pass

        try:
            page.fill("#email", email)
            time.sleep(random.uniform(0.3, 0.7))
            page.fill("#pass", password)
            time.sleep(random.uniform(0.3, 0.7))
            page.click('[name="login"]')
        except Exception:
            page.fill('input[name="email"]', email)
            time.sleep(random.uniform(0.3, 0.7))
            page.fill('input[name="pass"]', password)
            time.sleep(random.uniform(0.3, 0.7))
            page.click('button[name="login"]')

        page.wait_for_timeout(5000)

        if "checkpoint" in page.url:
            print("[FB] Security checkpoint detected — cannot proceed automatically.")
            return False
        if "login" in page.url:
            print("[FB] Login did not complete.")
            return False

        print("[FB] Logged in successfully.")
        return True
    except Exception as e:
        print(f"[FB] Login error: {e}")
        return False


def _extract_fb_cards(page, fallback_location: str) -> List[Dict]:
    results: List[Dict] = []
    seen_links = set()

    # Focus strictly on individual marketplace item links so we never merge adjacent cards or nav menus
    cards = page.query_selector_all('a[href*="/marketplace/item/"]')
    for card in cards[:35]:
        try:
            raw_multiline = card.inner_text() or ""
            lines = [normalize_digits(l) for l in raw_multiline.split("\n")]
            lines = [l for l in lines if l and l.lower() not in ("just listed", "new", "sponsored")]
            raw = " | ".join(lines)
            if not raw or len(raw) < 12 or not _is_rental_text(raw):
                continue

            href = card.get_attribute("href") or ""
            if href and not href.startswith("http"):
                href = "https://www.facebook.com" + href
            clean_link = href.split("?")[0]
            if clean_link in seen_links:
                continue
            seen_links.add(clean_link)

            if not lines:
                continue

            price = "N/A"
            title = ""
            loc = fallback_location
            for line in lines:
                if price == "N/A" and re.search(r"[₹$£€]", line):
                    price = line
                elif not title:
                    title = line
                elif loc == fallback_location:
                    loc = line

            if not title or any(noise in title.lower() for noise in FB_NAV_NOISE):
                continue

            results.append(
                {
                    "title": title,
                    "price": price,
                    "rent_value": parse_rent_amount(price),
                    "location": loc,
                    "address": loc,
                    "beds": extract_bhk_number(raw) or "N/A",
                    "baths": "N/A",
                    "area_sqft": "N/A",
                    "furnishing": "N/A",
                    "amenities": [],
                    "listed_by": "N/A",
                    "posted_date": "Recent",
                    "property_type": "Apartment",
                    "link": href,
                    "source": "Facebook Marketplace",
                    "raw_text": raw[:500],
                    "_locality_match": True,
                }
            )
        except Exception:
            continue
    return results


def _scrape_marketplace_listings(page, location: str, min_price: int, max_price: int, bhk: str) -> List[Dict]:
    listings: List[Dict] = []
    city = _fb_city_slug(location)
    bhk_query = f"+{bhk}+bhk" if bhk and bhk != "Any" else ""

    urls_to_try = [
        f"https://www.facebook.com/marketplace/{city}/propertyrentals?minPrice={min_price}&maxPrice={max_price}&query=rent{bhk_query}",
        f"https://www.facebook.com/marketplace/propertyrentals?query={quote_plus(location + (' ' + bhk + ' bhk' if bhk != 'Any' else ''))}&minPrice={min_price}&maxPrice={max_price}",
    ]

    for url in urls_to_try:
        try:
            page.goto(url, wait_until="domcontentloaded", timeout=25000)
            page.wait_for_timeout(3500)
            for _ in range(4):
                page.mouse.wheel(0, 1800)
                time.sleep(random.uniform(0.8, 1.4))
            found = _extract_fb_cards(page, location)
            if found:
                listings.extend(found)
                break
        except Exception as e:
            print(f"[FB Marketplace] Error: {e}")
    return listings


def _scrape_fb_groups(page, location: str, min_price: int, max_price: int, bhk: str) -> List[Dict]:
    listings: List[Dict] = []
    _, city, _ = parse_location_parts(location)
    bhk_suffix = f" {bhk} BHK" if bhk and bhk != "Any" else ""
    keywords = [f"rent flat {city}{bhk_suffix}", f"apartment rent {city}{bhk_suffix}"]

    for keyword in keywords[:1]:
        try:
            search_url = f"https://www.facebook.com/search/posts?q={quote_plus(keyword)}"
            page.goto(search_url, wait_until="domcontentloaded", timeout=20000)
            page.wait_for_timeout(3000)
            posts = page.query_selector_all('div[role="article"]')
            for post in posts[:10]:
                raw_post = post.inner_text() or ""
                lines = [normalize_digits(l) for l in raw_post.split("\n") if l.strip()]
                text = " ".join(lines)
                if not _is_rental_text(text) or len(text) < 40:
                    continue
                rent_val = _extract_rent_from_post_text(text)
                if min_price and rent_val and rent_val < min_price:
                    continue
                if max_price and rent_val and rent_val > max_price:
                    continue
                listings.append(
                    {
                        "title": (lines[0][:90] if lines else keyword),
                        "price": f"₹{rent_val:,}/mo" if rent_val else "See post",
                        "rent_value": rent_val,
                        "location": city,
                        "address": f"Facebook Group ({city})",
                        "beds": extract_bhk_number(text) or "N/A",
                        "baths": "N/A",
                        "area_sqft": "N/A",
                        "furnishing": "N/A",
                        "amenities": [],
                        "listed_by": "N/A",
                        "posted_date": "Recent",
                        "property_type": "Apartment",
                        "link": page.url,
                        "source": "Facebook Group",
                        "raw_text": text[:500],
                        "_locality_match": True,
                    }
                )
        except Exception as e:
            print(f"[FB Groups] Error: {e}")
    return listings


def _scrape_facebook_sync(location: str, min_price: int, max_price: int, bhk: str) -> List[Dict]:
    try:
        from playwright.sync_api import sync_playwright
        from playwright_stealth import Stealth
    except ImportError as e:
        print(f"[FB] Playwright unavailable: {e}")
        return []

    headless = os.getenv("FB_HEADLESS", "true").lower() != "false"
    stealth = Stealth()
    all_listings: List[Dict] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=headless)
        context = browser.new_context(
            user_agent=DEFAULT_HEADERS["User-Agent"],
            locale="en-US",
            timezone_id="Asia/Kolkata" if is_indian_location(location) else "America/New_York",
            viewport={"width": 1280, "height": 800},
            extra_http_headers={"Accept-Language": "en-US,en;q=0.9"},
        )
        page = context.new_page()
        stealth.apply_stealth_sync(page)

        logged_in = _login_facebook(page)
        market = _scrape_marketplace_listings(page, location, min_price, max_price, bhk)
        all_listings.extend(market)

        if logged_in and len(all_listings) < 5:
            groups = _scrape_fb_groups(page, location, min_price, max_price, bhk)
            all_listings.extend(groups)

        browser.close()
    return all_listings


# ── Unified Multi-Source Orchestrator ─────────────────────────────────────────

class PropertyScraper:
    async def scrape_all(
        self,
        location: str,
        min_price: int = 0,
        max_price: int = 0,
        bhk: str = "Any",
        property_type: str = "Any",
        furnishing: str = "Any",
        sources: Optional[List[str]] = None,
        max_results: int = 30,
        on_log: Optional[Callable[[str], None]] = None,
    ) -> Tuple[List[Dict], Dict[str, int]]:
        """Fetch real rental listings from enabled public sources, filter, and deduplicate."""

        def log(msg: str) -> None:
            print(msg)
            if on_log:
                on_log(msg)

        indian = is_indian_location(location)
        if not sources:
            sources = ["magicbricks", "squareyards"] if indian else ["craigslist"]

        requested = {s.lower() for s in sources}
        raw_results: List[Dict] = []
        source_stats: Dict[str, int] = {}

        async with httpx.AsyncClient() as client:
            tasks = []
            task_names = []

            if "magicbricks" in requested and indian:
                log(f"Fetching MagicBricks rental listings for {location}...")
                tasks.append(fetch_magicbricks(client, location, bhk, property_type))
                task_names.append("MagicBricks")

            if "squareyards" in requested and indian:
                log(f"Fetching SquareYards rental listings for {location}...")
                tasks.append(fetch_squareyards(client, location))
                task_names.append("SquareYards")

            if "craigslist" in requested:
                if _resolve_craigslist_subdomain(location):
                    log(f"Fetching Craigslist rental listings for {location}...")
                    tasks.append(fetch_craigslist(client, location, min_price, max_price, bhk))
                    task_names.append("Craigslist")

            if tasks:
                results_per_source = await asyncio.gather(*tasks, return_exceptions=True)
                for name, res in zip(task_names, results_per_source):
                    if isinstance(res, Exception):
                        log(f"{name} encountered an error: {res}")
                        source_stats[name] = 0
                    else:
                        source_stats[name] = len(res)
                        log(f"{name}: fetched {len(res)} raw listings")
                        raw_results.extend(res)

        if "facebook" in requested:
            log(f"Checking Facebook Marketplace for {location}...")
            loop = asyncio.get_event_loop()
            try:
                fb_listings = await loop.run_in_executor(
                    _executor, _scrape_facebook_sync, location, min_price, max_price, bhk
                )
                source_stats["Facebook"] = len(fb_listings)
                log(f"Facebook: fetched {len(fb_listings)} listings")
                raw_results.extend(fb_listings)
            except Exception as e:
                source_stats["Facebook"] = 0
                log(f"Facebook scraper skipped/failed: {e}")

        filtered = self._filter_and_deduplicate(
            raw_results,
            min_price=min_price,
            max_price=max_price,
            bhk=bhk,
            property_type=property_type,
            furnishing=furnishing,
            max_results=max_results,
        )
        log(f"Filtered to {len(filtered)} matching listings across sources.")
        return filtered, source_stats

    def _filter_and_deduplicate(
        self,
        items: List[Dict],
        min_price: int,
        max_price: int,
        bhk: str,
        property_type: str,
        furnishing: str,
        max_results: int,
    ) -> List[Dict]:
        seen = set()
        kept: List[Dict] = []

        # Prioritize locality matches first if user specified e.g. "Baner, Pune"
        ordered = sorted(items, key=lambda x: (not x.get("_locality_match", False)))

        for item in ordered:
            rent_val = item.get("rent_value")
            if rent_val is not None:
                if min_price and rent_val < min_price:
                    continue
                if max_price and max_price > 0 and rent_val > max_price:
                    continue

            if bhk and bhk != "Any":
                beds = str(item.get("beds", ""))
                bhk_num = bhk.replace("+", "")
                if beds.isdigit() and bhk_num.isdigit():
                    if "+" in bhk:
                        if int(beds) < int(bhk_num):
                            continue
                    elif beds != bhk_num:
                        continue

            if property_type and property_type != "Any":
                pt_lower = property_type.lower()
                title_lower = item.get("title", "").lower()
                item_pt = item.get("property_type", "").lower()
                if "house" in pt_lower or "villa" in pt_lower:
                    if not any(w in title_lower or w in item_pt for w in ("house", "villa", "bungalow", "row")):
                        continue
                elif "pg" in pt_lower or "studio" in pt_lower:
                    if not any(w in title_lower or w in item_pt for w in ("pg", "studio", "1rk", "hostel", "shared")):
                        continue
                elif "apartment" in pt_lower or "flat" in pt_lower:
                    if any(w in title_lower or w in item_pt for w in ("house", "villa", "bungalow", "row", "pg", "hostel")):
                        continue

            if furnishing and furnishing != "Any":
                item_furn = str(item.get("furnishing", "")).strip().lower()
                if item_furn and item_furn != "n/a":
                    norm_item = "furnished" if item_furn == "fully furnished" else item_furn
                    norm_req = "furnished" if furnishing.strip().lower() == "fully furnished" else furnishing.strip().lower()
                    if norm_item != norm_req:
                        continue

            raw_link = (item.get("link") or "").split("?")[0].strip()
            is_specific_link = bool(raw_link) and not raw_link.rstrip("/").endswith(f"property-for-rent-in-{parse_location_parts(item.get('location', ''))[2]}") and "/search/" not in raw_link
            if is_specific_link:
                dedup_key = ("url", raw_link)
            else:
                dedup_key = (
                    "title",
                    re.sub(r"\W+", "", item.get("title", "").lower())[:40],
                    rent_val or 0,
                    item.get("source", ""),
                )
            if dedup_key in seen:
                continue
            seen.add(dedup_key)

            item.pop("_locality_match", None)
            kept.append(item)
            if len(kept) >= max_results:
                break

        return kept

    async def scrape_facebook_marketplace(
        self,
        location: str,
        min_price: int = 0,
        max_price: int = 100000,
        bhk: str = "Any",
    ) -> List[Dict]:
        """Backward-compatible helper for legacy callers / test_agent.py."""
        results, _ = await self.scrape_all(
            location=location,
            min_price=min_price,
            max_price=max_price,
            bhk=bhk,
            sources=["magicbricks", "squareyards", "craigslist", "facebook"]
            if os.getenv("FB_EMAIL")
            else ["magicbricks", "squareyards", "craigslist"],
        )
        return results
