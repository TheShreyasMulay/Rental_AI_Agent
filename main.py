import sys
import asyncio
import os
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import uuid
from dotenv import load_dotenv

# Fix for Windows Python 3.9: Use ProactorEventLoop to support subprocesses
if sys.platform == 'win32':
    asyncio.set_event_loop_policy(asyncio.WindowsProactorEventLoopPolicy())

# Import our logic (now in root)
from scraper import PropertyScraper
from ai_processor import AIProcessor
from excel_generator import ExcelGenerator

load_dotenv()

app = FastAPI(title="Rental Property Agent API")

# Enable CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory store for background jobs
jobs = {}

class SearchRequest(BaseModel):
    location: str
    min_price: Optional[int] = 0
    max_price: Optional[int] = 100000
    bhk: Optional[str] = "Any"
    property_type: Optional[str] = "Any"

async def run_property_agent(job_id: str, request: SearchRequest):
    jobs[job_id]["status"] = "scraping"
    try:
        scraper = PropertyScraper()
        raw_data = await scraper.scrape_facebook_marketplace(
            location=request.location,
            min_price=request.min_price,
            max_price=request.max_price,
            bhk=request.bhk
        )
        
        jobs[job_id]["status"] = "processing_ai"
        ai_service = AIProcessor()
        structured_data = await ai_service.process_listings(raw_data)
        
        jobs[job_id]["status"] = "generating_excel"
        excel_gen = ExcelGenerator()
        file_path = excel_gen.generate(structured_data, job_id)
        
        jobs[job_id]["status"] = "completed"
        jobs[job_id]["results"] = structured_data
        jobs[job_id]["download_url"] = f"/download/{job_id}"
        
    except Exception as e:
        print(f"Job failed: {e}")
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["error"] = str(e)

@app.post("/search")
async def start_search(request: SearchRequest, background_tasks: BackgroundTasks):
    job_id = str(uuid.uuid4())
    jobs[job_id] = {"status": "pending", "id": job_id}
    background_tasks.add_task(run_property_agent, job_id, request)
    return {"job_id": job_id}

@app.get("/status/{job_id}")
async def get_status(job_id: str):
    if job_id not in jobs:
        raise HTTPException(status_code=404, detail="Job not found")
    return jobs[job_id]

@app.get("/download/{job_id}")
async def download_file(job_id: str):
    if job_id not in jobs or jobs[job_id]["status"] != "completed":
        raise HTTPException(status_code=404, detail="File not ready")
    
    file_path = f"downloads/{job_id}.xlsx"
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File missing")
    
    from fastapi.responses import FileResponse
    return FileResponse(file_path, filename=f"properties_{job_id}.xlsx")

if __name__ == "__main__":
    import uvicorn
    if not os.path.exists("downloads"):
        os.makedirs("downloads")
    uvicorn.run(app, host="0.0.0.0", port=8000)
