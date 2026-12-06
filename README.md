# RentalAgent.ai — Multi-Source Rental Property Agent

An AI-powered rental property discovery agent with a FastAPI backend, React + Tailwind CSS dashboard, multi-source live property fetching, multi-provider free AI extraction, and styled Excel/CSV exports.

## Features

- **Multi-Source Real Data Fetching**
  - **India:** MagicBricks & SquareYards (supports Pune, Bengaluru, Mumbai, Hyderabad, Delhi NCR, Chennai, Kolkata, and locality hints like `Baner, Pune`).
  - **US / Canada / UK / Global:** Craigslist (`New York`, `San Francisco`, `Austin`, `Chicago`, `London`, `Toronto`, etc.).
  - **Optional Facebook Marketplace & Groups:** Fixed Playwright stealth scraper (requires optional `FB_EMAIL` / `FB_PASSWORD` if gated).
- **Multi-Provider Free AI Support (with Automatic Fallback)**
  - Google Gemini (AI Studio), Groq Cloud, OpenRouter (`:free` models), Cerebras, Mistral AI, Hugging Face Inference, plus a built-in zero-key heuristic parser.
  - Manage, test, and save API keys directly inside the web UI (**Free AI Keys** modal) or via `.env`.
- **Interactive Dashboard & Exports**
  - Market insights (average/median rent, rent range, direct owner count).
  - Live pipeline progress, source breakdown, search history, sorting/filtering, and property detail modal.
  - Multi-sheet `.xlsx` report (with clickable listing links + summary metrics) and `.csv` export.

## Where to Get Free AI API Keys (Optional — No Credit Card Required)

| Provider | Env Variable | Free Tier Highlights | Get Key |
| :--- | :--- | :--- | :--- |
| **Google AI Studio (Gemini)** | `GEMINI_API_KEY` | Free Flash/Flash-Lite models, huge context | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| **Groq Cloud** | `GROQ_API_KEY` | Ultra-fast LPU inference for Llama 3.3 70B | [console.groq.com/keys](https://console.groq.com/keys) |
| **OpenRouter** | `OPENROUTER_API_KEY` | Free models tagged `:free` | [openrouter.ai/keys](https://openrouter.ai/keys) |
| **Cerebras** | `CEREBRAS_API_KEY` | Generous ~1M free tokens/day | [cloud.cerebras.ai](https://cloud.cerebras.ai/) |
| **Mistral AI** | `MISTRAL_API_KEY` | Free Experiment tier (phone verification) | [console.mistral.ai/api-keys](https://console.mistral.ai/api-keys/) |
| **Hugging Face** | `HF_TOKEN` | Free monthly serverless inference credits | [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens) |

## Quick Start

### 1. Backend (macOS / Linux / Git Bash)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

### 1. Backend (Windows PowerShell)
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Running Tests
```bash
python -m unittest discover -s tests -v
```

## Known Issues & QA Report
See [ISSUES.md](./ISSUES.md) for a full log of resolved bugs (with root causes and expected results) and open SaaS roadmap items.
