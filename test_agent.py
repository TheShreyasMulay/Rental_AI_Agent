import asyncio
import os
from dotenv import load_dotenv

from backend.agents.listing_ai_agent import AIProcessor
from backend.services.excel_generator import ExcelGenerator
from backend.services.scraper import PropertyScraper

load_dotenv()


async def main():
    print("=" * 60)
    print("Rental Property Agent — Multi-Source Live Test")
    print("=" * 60)

    location = "Pune, Maharashtra"
    min_price = 10000
    max_price = 50000
    bhk = "2"

    print(f"Target: {location} | Budget: ₹{min_price:,} - ₹{max_price:,} | BHK: {bhk}")

    scraper = PropertyScraper()
    raw_listings, stats = await scraper.scrape_all(
        location=location,
        min_price=min_price,
        max_price=max_price,
        bhk=bhk,
        max_results=15,
    )
    print("Source stats:", stats)
    if not raw_listings:
        print("No listings fetched.")
        return

    print(f"Fetched {len(raw_listings)} matching listings. Processing with AI...")
    ai = AIProcessor()
    structured = await ai.process_listings(raw_listings)
    print(f"Processed {len(structured)} listings via {ai.last_provider_used} ({ai.last_model_used}).")
    for idx, item in enumerate(structured[:3], 1):
        print(f"  [{idx}] {item['name']} | {item['rent']} | {item['location']} | {item['listed_by']}")

    excel = ExcelGenerator(output_dir="results")
    path = excel.generate(
        structured,
        "pune_rentals_live",
        metadata={
            "location": location,
            "min_price": min_price,
            "max_price": max_price,
            "bhk": bhk,
            "ai_provider_used": ai.last_provider_used,
            "ai_model_used": ai.last_model_used,
        },
    )
    print(f"Saved Excel report to: {os.path.abspath(path)}")


if __name__ == "__main__":
    asyncio.run(main())
