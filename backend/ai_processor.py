import os
import google.generativeai as genai
import json
from dotenv import load_dotenv

load_dotenv()

class AIProcessor:
    def __init__(self):
        api_key = os.getenv("GEMINI_API_KEY")
        if not api_key:
            # For demo if no key, we'll return mock structured data
            self.model = None
            print("WARNING: GEMINI_API_KEY not found. Using fallback mock logic.")
        else:
            genai.configure(api_key=api_key)
            self.model = genai.GenerativeModel('gemini-pro')

    async def process_listings(self, listings):
        if not self.model:
            # Mock structure logic for demonstration
            return [
                {
                    "name": l["title"],
                    "rent": l["price"],
                    "location": l["location"],
                    "beds": "1-3 (Estimated)",
                    "source": "Facebook",
                    "short_description": l["raw_text"][:100]
                }
                for l in listings
            ]

        # Process in batches or one by one
        structured_results = []
        
        # We'll create a prompt that takes the raw text and outputs JSON
        prompt_template = """
        Extract rental property information from these raw text snippets.
        Return a valid JSON array of objects with the following keys:
        - name: Concise title of the property
        - rent: Numeric rent value with currency symbol (e.g., $1500)
        - location: Full address or general neighborhood
        - beds: Number of bedrooms
        - baths: Number of bathrooms
        - amenities: Short list of key amenities
        - source: "Facebook"
        
        Snippets:
        {snippets}
        
        JSON:
        """
        
        # Process top 10 for efficiency
        snippets = "\n---\n".join([l["raw_text"] for l in listings[:10]])
        
        try:
            response = self.model.generate_content(prompt_template.format(snippets=snippets))
            # Clean response text from potential markdown block indicators
            text = response.text.replace("```json", "").replace("```", "").strip()
            structured_results = json.loads(text)
        except Exception as e:
            print(f"Error calling Gemini: {e}")
            # Fallback to simple parsing
            structured_results = [
                {
                    "name": l["title"],
                    "rent": l["price"],
                    "location": l["location"],
                    "beds": "N/A",
                    "baths": "N/A",
                    "amenities": [],
                    "source": "Facebook"
                }
                for l in listings
            ]
            
        return structured_results
