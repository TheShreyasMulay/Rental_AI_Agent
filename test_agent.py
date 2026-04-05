import asyncio
import os
from scraper import PropertyScraper
from ai_processor import AIProcessor
from excel_generator import ExcelGenerator
from dotenv import load_dotenv

load_dotenv()

async def main():
    print("=" * 60)
    print("🚀 Rental Property Agent — LIVE MODE (Facebook)")
    print("=" * 60)

    # Validate credentials
    fb_email = os.getenv("FB_EMAIL", "")
    fb_password = os.getenv("FB_PASSWORD", "")
    gemini_key = os.getenv("GEMINI_API_KEY", "")

    print("\n🔑 Checking Configuration...")
    if not fb_email or "example.com" in fb_email:
        print("❌ FB_EMAIL not set in .env")
        return
    if not fb_password or "your_facebook_password" in fb_password:
        print("❌ FB_PASSWORD not set in .env")
        return
    print(f"   ✅ Facebook account: {fb_email}")

    if not gemini_key or "your_api_key" in gemini_key:
        print("   ⚠️  GEMINI_API_KEY not set — AI extraction will use fallback")
    else:
        print(f"   ✅ Gemini Key: {gemini_key[:10]}...")

    # ── Search Configuration ──────────────────────────────────────────────────
    LOCATION   = "Pune, Maharashtra"
    MIN_PRICE  = 10000   # ₹ per month
    MAX_PRICE  = 50000   # ₹ per month

    print(f"\n📍 Target: {LOCATION}")
    print(f"💰 Budget: ₹{MIN_PRICE:,} – ₹{MAX_PRICE:,}/month\n")

    # ── Step 1: Scrape Facebook ───────────────────────────────────────────────
    print("🔍 Step 1: Launching Browser & Logging into Facebook...")
    scraper = PropertyScraper()
    try:
        raw_listings = await scraper.scrape_facebook_marketplace(
            location=LOCATION,
            min_price=MIN_PRICE,
            max_price=MAX_PRICE
        )
        if not raw_listings:
            print("⚠️  No listings found. Possible reasons:")
            print("   - Facebook blocked headless browser (try non-headless)")
            print("   - No rentals in this price range on Marketplace")
            print("   - Login failed (wrong credentials or 2FA enabled)")
            print("   → Check scraper logs above for details.")
            return
        print(f"✅ Scraped {len(raw_listings)} raw listings from Facebook.\n")
        for i, l in enumerate(raw_listings[:3], 1):
            print(f"   [{i}] {l.get('title')} — {l.get('price')} @ {l.get('location')}")
        if len(raw_listings) > 3:
            print(f"   ... and {len(raw_listings) - 3} more.\n")
    except Exception as e:
        print(f"❌ Scraper failed: {e}")
        return

    # ── Step 2: AI Structuring ────────────────────────────────────────────────
    print("\n🧠 Step 2: Gemini AI Extracting Structured Data...")
    ai = AIProcessor()
    try:
        structured = await ai.process_listings(raw_listings)
        print(f"✅ Structured {len(structured)} listings via AI.")
        print(f"   Sample: {structured[0].get('name')} | {structured[0].get('rent')} | Listed By: {structured[0].get('listed_by')}")
    except Exception as e:
        print(f"❌ AI processing failed: {e}")
        return

    # ── Step 3: Excel Export ──────────────────────────────────────────────────
    print("\n📊 Step 3: Generating Excel Report...")
    excel = ExcelGenerator(output_dir="results")
    try:
        file_path = excel.generate(structured, "pune_rentals_live")
        abs_path = os.path.abspath(file_path)
        print(f"✅ Excel saved at: {abs_path}")
    except Exception as e:
        print(f"❌ Excel generation failed: {e}")
        return

    print("\n" + "=" * 60)
    print("🎉 LIVE TEST COMPLETE — Real data collected!")
    print("=" * 60)
    print(f"\n📋 Results Summary:")
    print(f"   • Listings collected : {len(raw_listings)}")
    print(f"   • AI structured      : {len(structured)}")
    print(f"   • Excel file         : {abs_path}")

if __name__ == "__main__":
    asyncio.run(main())
