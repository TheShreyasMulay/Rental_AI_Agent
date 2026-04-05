import React, { useState, useEffect } from 'react';
import { 
  Search, 
  MapPin, 
  DollarSign, 
  Home, 
  Download, 
  Loader2, 
  Building, 
  CheckCircle2, 
  ArrowRight,
  Filter,
  LayoutDashboard,
  Zap
} from 'lucide-react';
import axios from 'axios';

const API_BASE = 'http://localhost:8000';

interface Property {
  name: string;
  rent: string;
  location: string;
  address: string;
  beds: string;
  baths: string;
  amenities: string[];
  listed_by: string;
  source: string;
}

interface JobStatus {
  status: 'pending' | 'scraping' | 'processing_ai' | 'generating_excel' | 'completed' | 'failed';
  results?: Property[];
  download_url?: string;
  error?: string;
}

const App: React.FC = () => {
  const [location, setLocation] = useState('Pune, Maharashtra');
  const [minPrice, setMinPrice] = useState('10000');
  const [maxPrice, setMaxPrice] = useState('50000');
  const [bhk, setBhk] = useState('Any');
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  // Poll status when a job is active
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (jobId && status?.status !== 'completed' && status?.status !== 'failed') {
      interval = setInterval(async () => {
        try {
          const res = await axios.get(`${API_BASE}/status/${jobId}`);
          setStatus(res.data);
          if (res.data.status === 'completed' || res.data.status === 'failed') {
            setIsSearching(false);
          }
        } catch (e) {
          console.error("Status check failed", e);
        }
      }, 2000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [jobId, status?.status]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSearching(true);
    setStatus({ status: 'pending' });
    try {
      const res = await axios.post(`${API_BASE}/search`, {
        location,
        min_price: parseInt(minPrice),
        max_price: parseInt(maxPrice),
        bhk: bhk
      });
      setJobId(res.data.job_id);
    } catch (e) {
      setIsSearching(false);
      setStatus({ status: 'failed', error: 'Could not connect to backend.' });
    }
  };

  const getStatusText = () => {
    switch (status?.status) {
      case 'pending': return 'Initializing Agent...';
      case 'scraping': return 'Crawling Facebook Marketplace...';
      case 'processing_ai': return 'AI Extracting Details...';
      case 'generating_excel': return 'Compiling Excel Report...';
      case 'completed': return 'Search Complete!';
      case 'failed': return 'Error: ' + status.error;
      default: return 'Ready to Search';
    }
  };

  return (
    <div className="min-h-screen p-4 md:p-8">
      {/* Header */}
      <header className="max-w-6xl mx-auto mb-12 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl premium-gradient">
            <Home className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight premium-text-gradient">RentalAgent.ai</h1>
            <p className="text-slate-400 text-sm">Smart Property Discovery</p>
          </div>
        </div>
        <div className="hidden md:flex gap-4">
          <button className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors border border-white/10 text-sm font-medium">Documentation</button>
          <button className="px-4 py-2 rounded-xl bg-white text-black hover:bg-slate-200 transition-colors text-sm font-medium flex items-center gap-2">
            <Zap className="w-4 h-4" /> Go Pro
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Panel: Search Form */}
          <div className="lg:col-span-4 space-y-6">
            <div className="p-8 rounded-3xl glass backdrop-blur-xl space-y-8">
              <div className="space-y-2">
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <Filter className="w-5 h-5 text-blue-400" />
                  Search Filters
                </h2>
                <p className="text-slate-400 text-sm">Set your criteria for the AI agent.</p>
              </div>

              <form onSubmit={handleSearch} className="space-y-6">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs uppercase tracking-widest font-semibold text-slate-500">Location</label>
                    <div className="relative group">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-hover:text-blue-400 transition-colors" />
                      <input 
                        type="text" 
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="e.g. Pune, Baner, Hinjewadi"
                        className="w-full bg-slate-900/50 border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:outline-none focus:border-blue-500/50 focus:ring-4 focus:ring-blue-500/10 transition-all placeholder:text-slate-600"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="text-xs uppercase tracking-widest font-semibold text-slate-500">Min Rent (₹)</label>
                      <div className="relative group">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-hover:text-emerald-400 transition-colors font-bold text-sm">₹</span>
                        <input 
                          type="number" 
                          value={minPrice}
                          onChange={(e) => setMinPrice(e.target.value)}
                          className="w-full bg-slate-900/50 border border-white/10 rounded-2xl py-4 pl-10 pr-4 focus:outline-none focus:border-emerald-500/50 focus:ring-4 focus:ring-emerald-500/10 transition-all"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-xs uppercase tracking-widest font-semibold text-slate-500">Max Rent (₹)</label>
                      <div className="relative group">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-hover:text-emerald-400 transition-colors font-bold text-sm">₹</span>
                        <input 
                          type="number" 
                          value={maxPrice}
                          onChange={(e) => setMaxPrice(e.target.value)}
                          className="w-full bg-slate-900/50 border border-white/10 rounded-2xl py-4 pl-10 pr-4 focus:outline-none focus:border-emerald-500/50 focus:ring-4 focus:ring-emerald-500/10 transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 pt-2">
                    <label className="text-xs uppercase tracking-widest font-semibold text-slate-500">Bedrooms (BHK)</label>
                    <div className="flex gap-2">
                      {['Any', '1', '2', '3'].map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setBhk(opt)}
                          className={`flex-1 py-3 rounded-xl border text-sm font-semibold transition-all ${
                            bhk === opt 
                              ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-500/20' 
                              : 'bg-slate-900/50 border-white/5 text-slate-400 hover:border-white/10 hover:bg-slate-800'
                          }`}
                        >
                          {opt === 'Any' ? 'Any' : `${opt} BHK`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button 
                  disabled={isSearching}
                  className="w-full premium-gradient p-4 rounded-2xl font-bold flex justify-center items-center gap-3 hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:active:scale-100"
                >
                  {isSearching ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Search className="w-5 h-5" />
                  )}
                  {isSearching ? 'Agent is Working...' : 'Launch AI Agent'}
                </button>
              </form>
            </div>

            {/* Status Tracking */}
            {jobId && (
              <div className="p-6 rounded-3xl glass backdrop-blur-xl border-l-4 border-l-blue-500 animate-in slide-in-from-left-4 duration-500">
                <h3 className="text-sm font-semibold mb-4 text-slate-300 uppercase tracking-wider">Agent Lifecycle</h3>
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${status?.status === 'scraping' ? 'bg-blue-500 animate-ping' : status?.status !== 'pending' ? 'bg-emerald-500' : 'bg-slate-700'}`} />
                    <p className={`text-sm ${status?.status === 'scraping' ? 'text-blue-400 font-medium' : 'text-slate-500'}`}>Targeting Meta Marketplace</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${status?.status === 'processing_ai' ? 'bg-purple-500 animate-ping' : ['completed', 'generating_excel'].includes(status?.status || '') ? 'bg-emerald-500' : 'bg-slate-700'}`} />
                    <p className={`text-sm ${status?.status === 'processing_ai' ? 'text-purple-400 font-medium' : 'text-slate-500'}`}>Gemini AI Pattern Extraction</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className={`w-2 h-2 rounded-full ${status?.status === 'completed' ? 'bg-emerald-500' : 'bg-slate-700'}`} />
                    <p className={`text-sm ${status?.status === 'completed' ? 'text-emerald-400 font-medium' : 'text-slate-500'}`}>Exporting Datasets</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Panel: Results */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            <div className="flex justify-between items-center p-4 bg-slate-900/40 rounded-2xl border border-white/5 backdrop-blur-sm">
              <div className="flex items-center gap-2">
                <LayoutDashboard className="w-5 h-5 text-blue-400" />
                <span className="text-sm font-medium text-slate-300">Live Dashboard</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                <span className="text-xs font-mono text-emerald-500/80 uppercase tracking-tighter">Connected</span>
              </div>
            </div>

            {!status?.results && !isSearching ? (
              <div className="flex-1 flex flex-col items-center justify-center p-20 glass rounded-3xl border-dashed border-2 border-white/10 text-center">
                <div className="w-16 h-16 rounded-full bg-blue-500/10 flex items-center justify-center mb-4">
                  <Building className="w-8 h-8 text-blue-400/50" />
                </div>
                <h3 className="text-xl font-semibold mb-2">No active searches</h3>
                <p className="text-slate-400 max-w-xs">Start a search to begin crawling rental sources and extracting data.</p>
              </div>
            ) : isSearching ? (
              <div className="flex-1 flex flex-col items-center justify-center p-20 glass rounded-3xl text-center space-y-6">
                <div className="relative">
                  <div className="w-20 h-20 rounded-full border-4 border-blue-500/20 border-t-blue-500 animate-spin" />
                  <Home className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 text-blue-500/50" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-2xl font-bold tracking-tight">{getStatusText()}</h3>
                  <p className="text-slate-400">Please wait while the agent processes the listings.</p>
                </div>
              </div>
            ) : status?.results ? (
              <div className="space-y-6 animate-in fade-in duration-700">
                <div className="flex justify-between items-end">
                  <div className="space-y-1">
                    <h3 className="text-2xl font-bold px-2">{status.results.length} Properties Found</h3>
                    <p className="text-slate-400 px-2 text-sm">Source: Facebook Marketplace + AI Refined | Pune, Maharashtra</p>
                  </div>
                  {status.download_url && (
                    <a 
                      href={`${API_BASE}${status.download_url}`}
                      className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-emerald-500 text-white font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20 active:scale-95"
                    >
                      <Download className="w-5 h-5" />
                      Export to Excel
                    </a>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {status.results.map((prop, idx) => (
                    <div key={idx} className="p-6 rounded-3xl glass-card relative group overflow-hidden shimmer">
                      <div className="flex justify-between items-start mb-4">
                        <div className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20">
                          <Building className="w-5 h-5 text-blue-400" />
                        </div>
                        <span className="text-2xl font-bold text-white">{prop.rent}</span>
                      </div>
                      <h4 className="font-bold text-lg mb-1 line-clamp-1 group-hover:text-blue-400 transition-colors">{prop.name}</h4>
                      <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
                        <MapPin className="w-4 h-4 shrink-0" />
                        <span className="line-clamp-1">{prop.location}</span>
                      </div>
                      {prop.address && prop.address !== 'N/A' && prop.address !== 'Not specified' && (
                        <div className="flex items-start gap-2 text-slate-500 text-xs mb-3">
                          <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
                          <span className="line-clamp-2">{prop.address}</span>
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-2 mb-4">
                        <div className="flex items-center gap-2 text-xs bg-white/5 py-2 px-3 rounded-xl border border-white/5">
                          <span className="text-slate-500">Beds:</span>
                          <span className="font-semibold text-slate-200">{prop.beds}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs bg-white/5 py-2 px-3 rounded-xl border border-white/5">
                          <span className="text-slate-500">Baths:</span>
                          <span className="font-semibold text-slate-200">{prop.baths}</span>
                        </div>
                      </div>
                      <div className="flex justify-between items-center pt-4 border-t border-white/5">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] uppercase tracking-widest font-bold text-blue-500/80">{prop.source}</span>
                          {prop.listed_by && prop.listed_by !== 'N/A' && (
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                              prop.listed_by === 'By Owner'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-purple-500/20 text-purple-400'
                            }`}>{prop.listed_by}</span>
                          )}
                        </div>
                        <button className="text-slate-300 hover:text-white transition-colors flex items-center gap-1 text-xs font-medium">
                          View details <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </main>

      <footer className="max-w-6xl mx-auto mt-20 pt-8 border-t border-white/5 text-center text-slate-500 text-xs">
        <p>© 2026 RentalAgent.ai. All data is processed securely via Google Gemini. Always verify properties before payment.</p>
      </footer>
    </div>
  );
};

export default App;
