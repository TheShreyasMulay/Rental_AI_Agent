import os
import random
import time
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
from playwright_stealth import Stealth
from dotenv import load_dotenv

load_dotenv()

_executor = ThreadPoolExecutor(max_workers=2)

# ── Helpers ───────────────────────────────────────────────────────────────────

def _city_slug(location: str) -> str:
    """Convert 'Pune, Maharashtra' → 'pune' for FB Marketplace URL."""
    # Take only the first part (city name) before any comma
    city = location.split(",")[0].strip().lower().replace(" ", "_")
    return city


def _is_rental_text(text: str) -> bool:
    """Check if text block looks like a rental listing."""
    keywords = ["₹", "rs.", "rs ", "/month", "bhk", "bhk", "flat", "apartment",
                "rent", "furnished", "bedroom", "pg", "1rk", "studio"]
    text_lower = text.lower()
    return any(k in text_lower for k in keywords)


# ── Facebook Login ────────────────────────────────────────────────────────────

def _login_facebook(page) -> bool:
    email = os.getenv("FB_EMAIL", "")
    password = os.getenv("FB_PASSWORD", "")

    if not email or not password or "example.com" in email:
        print("[FB] No credentials — scraping as guest.")
        return False

    print(f"[FB] Logging in as {email} ...")
    try:
        page.goto("https://www.facebook.com/", wait_until="domcontentloaded", timeout=20000)
        page.wait_for_timeout(3000)

        # Accept cookies if dialog appears
        try:
            page.click('button[title*="Allow"], button[title*="Accept"], [data-testid="cookie-policy-manage-dialog-accept-button"]', timeout=3000)
            page.wait_for_timeout(1000)
        except:
            pass

        # Fill login form
        try:
            page.fill('#email', email)
            time.sleep(random.uniform(0.5, 1))
            page.fill('#pass', password)
            time.sleep(random.uniform(0.5, 1))
            page.click('[name="login"]')
        except:
            # Try alternate selectors
            page.fill('input[name="email"]', email)
            time.sleep(random.uniform(0.5, 1))
            page.fill('input[name="pass"]', password)
            time.sleep(random.uniform(0.5, 1))
            page.click('button[name="login"]')

        page.wait_for_timeout(6000)

        # Check login status
        if "checkpoint" in page.url:
            print("[FB] ⚠️  Security checkpoint detected. Please complete it manually in the browser (30s window)...")
            page.wait_for_timeout(30000)
        
        if "login" in page.url:
            print("[FB] ❌ Login failed — check credentials.")
            page.screenshot(path="debug_login_fail.png")
            return False

        print("[FB] ✅ Logged in successfully.")
        return True

    except Exception as e:
        print(f"[FB] Login error: {e}")
        page.screenshot(path="debug_login_error.png")
        return False


# ── Marketplace Scraping ──────────────────────────────────────────────────────

def _scrape_marketplace_listings(page, location: str, min_price: int, max_price: int, bhk: str) -> list:
    listings = []
    city = _city_slug(location)
    bhk_query = f"+{bhk}+bhk" if bhk != 'Any' else ""

    # Try city-specific URL first, fall back to India-wide
    urls_to_try = [
        f"https://www.facebook.com/marketplace/{city}/propertyrentals?minPrice={min_price}&maxPrice={max_price}&query=rent{bhk_query}",
        f"https://www.facebook.com/marketplace/india/propertyrentals?minPrice={min_price}&maxPrice={max_price}&query={city}{bhk_query}",
        f"https://www.facebook.com/marketplace/propertyrentals?city_id=&query=rent+{city}{bhk_query}&minPrice={min_price}&maxPrice={max_price}",
    ]

    for url in urls_to_try:
        print(f"[Marketplace] Trying: {url}")
        try:
            page.goto(url, wait_until="domcontentloaded", timeout=30000)
            page.wait_for_timeout(4000)
            
            # Take a debug screenshot
            page.screenshot(path=f"debug_marketplace_{city}.png")
            print(f"[Marketplace] Screenshot saved → debug_marketplace_{city}.png")

            # Scroll to lazy-load more listings
            for _ in range(6):
                page.mouse.wheel(0, 2000)
                time.sleep(random.uniform(1.2, 2.0))

            # Try multiple selector strategies for Marketplace card grid
            found = _extract_cards(page, location)
            if found:
                listings.extend(found)
                print(f"[Marketplace] ✅ {len(found)} listings found from {url}")
                break
            else:
                print(f"[Marketplace] 0 listings from this URL, trying next...")
        except Exception as e:
            print(f"[Marketplace] Error: {e}")
            continue

    return listings


def _extract_cards(page, fallback_location: str) -> list:
    """Try multiple selector strategies to extract listing cards."""
    results = []

    selector_sets = [
        # Strategy 1: Marketplace item grid links
        'a[href*="/marketplace/item/"]',
        # Strategy 2: Main content area divs with price
        'div[role="main"] div[style*="border-radius"]',
        # Strategy 3: Article elements
        'div[role="main"] > div > div > div > div > div > div',
        # Strategy 4: Any element with marketplace in testid
        '[data-testid*="marketplace"]',
    ]

    for selector in selector_sets:
        try:
            cards = page.query_selector_all(selector)
            if not cards:
                continue

            print(f"[Extract] Selector '{selector[:40]}' → {len(cards)} elements")
            for card in cards[:40]:
                try:
                    text = card.inner_text().strip()
                    if not text or len(text) < 10:
                        continue
                    if not _is_rental_text(text):
                        continue

                    lines = [l.strip() for l in text.split('\n') if l.strip()]

                    # Get link if this is an <a> tag or contains one
                    link = ""
                    try:
                        if card.get_attribute("href"):
                            link = card.get_attribute("href")
                        else:
                            link_el = card.query_selector('a[href*="/marketplace/item/"]')
                            if link_el:
                                link = link_el.get_attribute("href") or ""
                        if link and not link.startswith("http"):
                            link = "https://www.facebook.com" + link
                    except:
                        pass

                    results.append({
                        "raw_text": text,
                        "price": lines[0] if lines else "N/A",
                        "title": lines[1] if len(lines) > 1 else lines[0],
                        "location": lines[2] if len(lines) > 2 else fallback_location,
                        "address": lines[3] if len(lines) > 3 else "Not specified",
                        "link": link,
                        "source": "Facebook Marketplace"
                    })
                except:
                    continue

            if results:
                break  # Found results, stop trying selectors

        except Exception as e:
            print(f"[Extract] Selector error: {e}")
            continue

    # Also dump full page text as last resort
    if not results:
        print("[Extract] All selectors failed — dumping page text for debug...")
        try:
            body_text = page.inner_text("body")
            with open("debug_page_text.txt", "w", encoding="utf-8") as f:
                f.write(body_text)
            print("[Extract] Page text saved → debug_page_text.txt")
        except:
            pass

    return results


# ── Facebook Groups Scraping ──────────────────────────────────────────────────

def _scrape_fb_groups(page, location: str, min_price: int, max_price: int, bhk: str) -> list:
    listings = []
    city = location.split(",")[0].strip()
    bhk_suffix = f" {bhk} BHK" if bhk != 'Any' else ""
    keywords = [f"rent flat {city}{bhk_suffix}", f"{bhk} BHK rent {city}" if bhk != 'Any' else f"BHK rent {city}", f"apartment {city}{bhk_suffix} rent"]

    for keyword in keywords[:2]:
        try:
            encoded = keyword.replace(" ", "%20")
            search_url = f"https://www.facebook.com/search/groups?q={encoded}"
            print(f"[Groups] Searching: {search_url}")
            page.goto(search_url, wait_until="domcontentloaded", timeout=20000)
            page.wait_for_timeout(4000)

            for _ in range(3):
                page.mouse.wheel(0, 2000)
                time.sleep(random.uniform(1, 1.5))

            posts = page.query_selector_all('div[role="article"]')
            print(f"[Groups] Found {len(posts)} posts for '{keyword}'")

            for post in posts[:10]:
                try:
                    text = post.inner_text()
                    if not _is_rental_text(text):
                        continue
                    lines = [l.strip() for l in text.split('\n') if l.strip()]
                    listings.append({
                        "raw_text": text[:500],
                        "price": "See post",
                        "title": lines[0][:80] if lines else keyword,
                        "location": city,
                        "address": "Check Facebook Group post",
                        "link": page.url,
                        "source": "Facebook Group"
                    })
                except:
                    continue
        except Exception as e:
            print(f"[Groups] Error: {e}")

    return listings


# ── Main sync entry ───────────────────────────────────────────────────────────

def _scrape_sync(location: str, min_price: int, max_price: int, bhk: str) -> list:
    stealth = Stealth()
    all_listings = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=False,   # visible so you can handle 2FA / CAPTCHA
            args=["--start-maximized"]
        )
        context = browser.new_context(
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/119.0.0.0 Safari/537.36"
            ),
            locale="en-IN",
            timezone_id="Asia/Kolkata",
            viewport={"width": 1280, "height": 800},
        )
        page = context.new_page()
        stealth.apply_stealth_sync(page)

        # Login
        logged_in = _login_facebook(page)

        # Marketplace
        market = _scrape_marketplace_listings(page, location, min_price, max_price)
        all_listings.extend(market)
        print(f"[Total] Marketplace: {len(market)}")

        # Groups (only if logged in)
        if logged_in and len(all_listings) < 5:
            groups = _scrape_fb_groups(page, location, min_price, max_price)
            all_listings.extend(groups)
            print(f"[Total] Groups: {len(groups)}")

        browser.close()

    print(f"[Scraper] Grand total: {len(all_listings)} listings.")
    return all_listings


class PropertyScraper:
    async def scrape_facebook_marketplace(self, location: str, min_price: int, max_price: int, bhk: str = "Any") -> list:
        import asyncio
        loop = asyncio.get_event_loop()
        try:
            return await loop.run_in_executor(_executor, _scrape_sync, location, min_price, max_price, bhk)
        except Exception as e:
            print(f"[Scraper] Fatal: {e}")
            return []
