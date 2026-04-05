import os
import json
from dotenv import load_dotenv

load_dotenv()

class AIProcessor:
    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY")
        self.client = None
        
        if not self.api_key or "your_api_key_here" in self.api_key:
            print("WARNING: GEMINI_API_KEY not found. Using fallback mock logic.")
        else:
            try:
                from google import genai
                self.client = genai.Client(api_key=self.api_key)
                print("✅ Gemini AI client initialized (google-genai).")
            except ImportError:
                # Fallback to old library if new one not installed
                try:
                    import google.generativeai as genai_old
                    genai_old.configure(api_key=self.api_key)
                    self.client = genai_old.GenerativeModel('gemini-pro')
                    self._use_old_api = True
                    print("✅ Gemini AI client initialized (google-generativeai fallback).")
                except Exception as e:
                    print(f"WARNING: Could not initialize Gemini: {e}")
                    self.client = None
            except Exception as e:
                print(f"WARNING: Could not initialize Gemini: {e}")
                self.client = None

    async def process_listings(self, listings):
        if not self.client or not listings:
            # Fallback: return raw parsed data without AI
            return [
                {
                    "name": l.get("title", "Unknown Property"),
                    "rent": l.get("price", "N/A"),
                    "location": l.get("location", "N/A"),
                    "address": l.get("address", "Not specified"),
                    "beds": "N/A",
                    "baths": "N/A",
                    "amenities": "N/A",
                    "listed_by": "N/A",
                    "source": l.get("source", "Facebook")
                }
                for l in listings
            ]

        prompt = """Extract rental property information from these raw text snippets.
Return a valid JSON array of objects with these exact keys:
- name: concise property title
- rent: rent with currency symbol (e.g. \u20b915000/mo)
- location: neighborhood or area (e.g. Baner, Pune)
- address: full street address if available, else "Not specified"
- beds: number of bedrooms (e.g. "2")
- baths: number of bathrooms (e.g. "1")
- amenities: brief comma-separated list of amenities
- listed_by: "By Owner" if listed directly by owner, otherwise "By Agent"
- source: source of listing ("Facebook Marketplace" or "Facebook Group")

Only return valid JSON array, no markdown, no explanation.

Snippets:
{snippets}
"""
        snippets = "\n---\n".join([l["raw_text"] for l in listings[:10]])

        try:
            # Try new google-genai API first
            if hasattr(self, '_use_old_api'):
                response = self.client.generate_content(prompt.format(snippets=snippets))
                text = response.text
            else:
                from google import genai
                response = self.client.models.generate_content(
                    model='gemini-2.0-flash',
                    contents=prompt.format(snippets=snippets)
                )
                text = response.text

            text = text.replace("```json", "").replace("```", "").strip()
            return json.loads(text)

        except Exception as e:
            print(f"⚠️ Gemini extraction failed: {e}. Using raw data fallback.")
            return [
                {
                    "name": l.get("title", "Unknown Property"),
                    "rent": l.get("price", "N/A"),
                    "location": l.get("location", "N/A"),
                    "address": l.get("address", "Not specified"),
                    "beds": "N/A",
                    "baths": "N/A",
                    "amenities": "N/A",
                    "listed_by": "N/A",
                    "source": l.get("source", "Facebook")
                }
                for l in listings
            ]
