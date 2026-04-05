import asyncio
from playwright.async_api import async_playwright
from playwright_stealth import stealth_async
import random

class PropertyScraper:
    def __init__(self):
        self.browser = None
        self.context = None

    async def scrape_facebook_marketplace(self, location: str, min_price: int, max_price: int):
        listings = []
        async with async_playwright() as p:
            # Launching browser with stealth to avoid detection
            browser = await p.chromium.launch(headless=True)
            context = await browser.new_context(
                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36"
            )
            page = await context.new_page()
            await stealth_async(page)

            # Construct the Marketplace URL
            # Note: Location string might need to be slugified for FB, but usually words with underscores work
            location_slug = location.replace(" ", "_").lower()
            url = f"https://www.facebook.com/marketplace/{location_slug}/propertyrentals?minPrice={min_price}&maxPrice={max_price}&latitude=0&longitude=0&radius=20"
            
            print(f"Scraping: {url}")
            await page.goto(url, wait_until="networkidle")
            
            # Wait for content to load
            await page.wait_for_timeout(5000)
            
            # Auto-scroll to load more listings (lazy loading)
            for _ in range(5):
                await page.mouse.wheel(0, 1500)
                await asyncio.sleep(random.uniform(1, 2))

            # Extract listings
            # Selector for Marketplace listings (subject to change by FB)
            cards = await page.query_selector_all('div[role="main"] div[style*="max-width:"]')
            
            for card in cards[:20]: # Limit to top 20 for demo
                try:
                    text_content = await card.inner_text()
                    if not text_content or "$" not in text_content:
                        continue
                        
                    lines = [l.strip() for l in text_content.split('\n') if l.strip()]
                    
                    # Heuristic parsing from cards
                    # FB cards usually show Price, Title, Location, and sometimes more
                    # [Price, Title, Location]
                    if len(lines) >= 3:
                        listings.append({
                            "raw_text": text_content,
                            "price": lines[0],
                            "title": lines[1],
                            "location": lines[2],
                            "source": "Facebook Marketplace"
                        })
                except Exception as e:
                    print(f"Error parsing card: {e}")
                    continue

            await browser.close()
            return listings

if __name__ == "__main__":
    # Test script
    async def test():
        scraper = PropertyScraper()
        res = await scraper.scrape_facebook_marketplace("New York", 1000, 3000)
        print(res)
    
    asyncio.run(test())
