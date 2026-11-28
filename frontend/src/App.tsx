import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  Building,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  History,
  Home,
  KeyRound,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  TrendingUp,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';
import { AIConfigResponse, JobHistoryItem, JobStatus, Property } from './types';
import { AiSettingsModal } from './components/AiSettingsModal';
import { PropertyDetailModal } from './components/PropertyDetailModal';
import { DocsModal } from './components/DocsModal';

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000';

const getClientId = (): string => {
  const key = 'rental_agent_client_id';
  let id = window.localStorage.getItem(key);
  if (!id) {
    id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `client-${Date.now()}`;
    window.localStorage.setItem(key, id);
  }
  return id;
};

const CITY_PRESETS = [
  { label: 'Pune', value: 'Pune, Maharashtra', min: '10000', max: '45000' },
  { label: 'Baner, Pune', value: 'Baner, Pune', min: '15000', max: '50000' },
  { label: 'Bengaluru', value: 'Bengaluru, Karnataka', min: '15000', max: '60000' },
  { label: 'Mumbai', value: 'Mumbai, Maharashtra', min: '25000', max: '90000' },
  { label: 'Hyderabad', value: 'Hyderabad, Telangana', min: '12000', max: '45000' },
  { label: 'New York', value: 'New York, NY', min: '1500', max: '4500' },
  { label: 'London', value: 'London, UK', min: '1200', max: '3500' },
];

const SOURCE_OPTIONS = [
  { id: 'magicbricks', label: 'MagicBricks (India)' },
  { id: 'squareyards', label: 'SquareYards (India)' },
  { id: 'craigslist', label: 'Craigslist (US/Global)' },
  { id: 'facebook', label: 'Facebook (Optional)' },
];

const INDIAN_LOC_HINTS = [
  'pune', 'mumbai', 'navi mumbai', 'thane', 'bengaluru', 'bangalore', 'hyderabad',
  'delhi', 'gurgaon', 'gurugram', 'noida', 'chennai', 'kolkata', 'ahmedabad',
  'jaipur', 'chandigarh', 'kochi', 'indore', 'nagpur', 'surat', 'lucknow',
  'india', 'maharashtra', 'karnataka', 'telangana', 'tamil nadu',
];

const UK_LOC_HINTS = ['london', 'manchester', 'uk', 'united kingdom', 'england'];
const EU_LOC_HINTS = ['paris', 'berlin', 'amsterdam', 'dublin', 'france', 'germany', 'netherlands', 'ireland'];
const USD_LOC_HINTS = [
  'new york', 'nyc', 'manhattan', 'brooklyn', 'san francisco', 'sf', 'los angeles',
  'chicago', 'boston', 'seattle', 'austin', 'dallas', 'houston', 'denver', 'miami',
  'atlanta', 'toronto', 'vancouver', 'montreal', 'sydney', 'melbourne', 'singapore', 'usa', 'canada',
];

const detectCurrencySymbol = (loc: string): string => {
  const low = loc.toLowerCase();
  if (UK_LOC_HINTS.some((c) => low.includes(c))) return '£';
  if (EU_LOC_HINTS.some((c) => low.includes(c))) return '€';
  if (USD_LOC_HINTS.some((c) => low.includes(c))) return '$';
  if (INDIAN_LOC_HINTS.some((c) => low.includes(c))) return '₹';
  return '$';
};

const isIndianCity = (loc: string) => detectCurrencySymbol(loc) === '₹';

const App: React.FC = () => {
  const [location, setLocation] = useState('Pune, Maharashtra');
  const [minPrice, setMinPrice] = useState('10000');
  const [maxPrice, setMaxPrice] = useState('45000');
  const [bhk, setBhk] = useState('Any');
  const [propertyType, setPropertyType] = useState('Any');
  const [furnishing, setFurnishing] = useState('Any');
  const [selectedSources, setSelectedSources] = useState<string[]>(['magicbricks', 'squareyards']);

  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [aiConfig, setAiConfig] = useState<AIConfigResponse | null>(null);
  const [history, setHistory] = useState<JobHistoryItem[]>([]);

  // UI Filters & Modals
  const [resultFilterText, setResultFilterText] = useState('');
  const [listedByFilter, setListedByFilter] = useState<'all' | 'owner' | 'agent'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'rent_asc' | 'rent_desc'>('default');
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [showAiModal, setShowAiModal] = useState(false);
  const [showDocsModal, setShowDocsModal] = useState(false);

  const clientId = useMemo(() => getClientId(), []);
  const clientHeaders = useMemo(() => ({ 'X-Client-Id': clientId }), [clientId]);
  const currencySymbol = detectCurrencySymbol(location);

  const loadInitialState = async () => {
    try {
      const [healthRes, aiRes, jobsRes] = await Promise.all([
        axios.get(`${API_BASE}/health`),
        axios.get(`${API_BASE}/config/ai`),
        axios.get(`${API_BASE}/jobs`, { headers: clientHeaders }),
      ]);
      setBackendOnline(healthRes.data?.status === 'ok');
      setAiConfig(aiRes.data);
      setHistory(jobsRes.data || []);
    } catch {
      setBackendOnline(false);
    }
  };

  useEffect(() => {
    loadInitialState();
  }, []);

  // Switch default sources smartly when toggling between Indian and international cities
  const handleSelectPreset = (preset: (typeof CITY_PRESETS)[number]) => {
    setLocation(preset.value);
    setMinPrice(preset.min);
    setMaxPrice(preset.max);
    if (isIndianCity(preset.value)) {
      setSelectedSources(['magicbricks', 'squareyards']);
    } else {
      setSelectedSources(['craigslist']);
    }
  };

  const toggleSource = (id: string) => {
    setSelectedSources((prev) =>
      prev.includes(id) ? (prev.length > 1 ? prev.filter((s) => s !== id) : prev) : [...prev, id]
    );
  };

  // Poll active job status safely without stale-response races
  useEffect(() => {
    if (!jobId || status?.status === 'completed' || status?.status === 'failed') {
      return;
    }
    let cancelled = false;
    let failCount = 0;
    const activeJobId = jobId;

    const interval = setInterval(async () => {
      try {
        const res = await axios.get<JobStatus>(`${API_BASE}/status/${activeJobId}`, {
          headers: clientHeaders,
        });
        if (cancelled || res.data.id !== activeJobId) return;
        failCount = 0;
        setStatus(res.data);
        if (res.data.status === 'completed' || res.data.status === 'failed') {
          setIsSearching(false);
          axios
            .get(`${API_BASE}/jobs`, { headers: clientHeaders })
            .then((h) => {
              if (!cancelled) setHistory(h.data || []);
            })
            .catch(() => {});
        }
      } catch {
        if (cancelled) return;
        failCount += 1;
        if (failCount >= 5) {
          setIsSearching(false);
          setStatus((prev) => ({
            id: activeJobId,
            status: 'failed',
            logs: prev?.logs || [],
            error: 'Lost connection to backend while polling job status.',
          }));
        }
      }
    }, 1500);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [jobId, status?.status, clientHeaders]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setJobId(null);
    setIsSearching(true);
    setResultFilterText('');
    setListedByFilter('all');
    setSortBy('default');
    setStatus({ id: '', status: 'pending', progress_pct: 5, logs: ['Submitting job...'] });

    try {
      const res = await axios.post(
        `${API_BASE}/search`,
        {
          location: location.trim(),
          min_price: parseInt(minPrice || '0', 10) || 0,
          max_price: parseInt(maxPrice || '0', 10) || 0,
          bhk,
          property_type: propertyType,
          furnishing,
          sources: selectedSources,
          max_results: 24,
        },
        { headers: clientHeaders }
      );
      setBackendOnline(true);
      setJobId(res.data.job_id);
    } catch {
      setIsSearching(false);
      setBackendOnline(false);
      setStatus({
        id: '',
        status: 'failed',
        error: `Could not reach backend at ${API_BASE}. Make sure FastAPI is running on port 8000.`,
      });
    }
  };

  const loadHistoricJob = async (id: string) => {
    try {
      const res = await axios.get<JobStatus>(`${API_BASE}/status/${id}`, { headers: clientHeaders });
      setJobId(id);
      setStatus(res.data);
      setIsSearching(false);
      if (res.data.query?.location) setLocation(res.data.query.location);
    } catch {
      // ignore
    }
  };

  const filteredResults = useMemo(() => {
    const list = [...(status?.results || [])];
    const q = resultFilterText.trim().toLowerCase();
    const filtered = list.filter((p) => {
      if (listedByFilter === 'owner' && p.listed_by !== 'By Owner') return false;
      if (listedByFilter === 'agent' && p.listed_by !== 'By Agent') return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        (p.address || '').toLowerCase().includes(q) ||
        (p.amenities || []).some((a) => a.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'rent_asc') {
      filtered.sort((a, b) => (a.rent_value || 9999999) - (b.rent_value || 9999999));
    } else if (sortBy === 'rent_desc') {
      filtered.sort((a, b) => (b.rent_value || 0) - (a.rent_value || 0));
    }
    return filtered;
  }, [status?.results, resultFilterText, listedByFilter, sortBy]);

  const configuredCount = aiConfig?.providers.filter((p) => p.configured).length || 0;

  const getStatusText = () => {
    switch (status?.status) {
      case 'pending':
        return 'Initializing Agent...';
      case 'scraping':
        return 'Fetching Live Property Listings...';
      case 'processing_ai':
        return 'AI Structuring & Enriching Results...';
      case 'generating_excel':
        return 'Building Styled Excel & CSV Reports...';
      case 'completed':
        return 'Search Complete!';
      case 'failed':
        return `Error: ${status.error}`;
      default:
        return 'Ready to Search';
    }
  };

  return (
    <div className="min-h-screen p-4 md:p-8">
      {/* Header */}
      <header className="max-w-7xl mx-auto mb-8 flex flex-wrap justify-between items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl premium-gradient shadow-lg shadow-blue-600/20">
            <Home className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight premium-text-gradient">RentalAgent.ai</h1>
            <p className="text-slate-400 text-xs sm:text-sm">
              Multi-Source Property Crawler &amp; Free-Tier AI Extractor
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Backend Status */}
          <div className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 flex items-center gap-2 text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                backendOnline === true
                  ? 'bg-emerald-400 animate-pulse'
                  : backendOnline === false
                  ? 'bg-rose-500'
                  : 'bg-amber-400'
              }`}
            />
            <span className="text-slate-300 font-medium">
              {backendOnline === true ? 'API Connected' : backendOnline === false ? 'API Offline' : 'Checking API'}
            </span>
          </div>

          {/* History selector */}
          {history.length > 0 && (
            <div className="relative flex items-center">
              <History className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <select
                value={jobId || ''}
                onChange={(e) => e.target.value && loadHistoricJob(e.target.value)}
                className="pl-9 pr-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-200 focus:outline-none max-w-[200px]"
              >
                <option value="" className="bg-slate-900">
                  Recent Searches ({history.length})
                </option>
                {history.map((h) => (
                  <option key={h.id} value={h.id} className="bg-slate-900">
                    {h.query?.location || 'Search'} ({h.count} found)
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={() => setShowDocsModal(true)}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 transition-colors border border-white/10 text-xs sm:text-sm font-medium flex items-center gap-1.5"
          >
            <BookOpen className="w-4 h-4 text-blue-400" /> Docs
          </button>

          <button
            onClick={() => setShowAiModal(true)}
            className="px-4 py-2 rounded-xl bg-white text-slate-950 hover:bg-slate-200 transition-colors text-xs sm:text-sm font-bold flex items-center gap-2 shadow-lg shadow-white/10"
          >
            <KeyRound className="w-4 h-4 text-purple-600" />
            Free AI Keys ({configuredCount})
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Sidebar: Search Form + Lifecycle */}
          <div className="lg:col-span-4 space-y-6">
            <div className="p-6 sm:p-7 rounded-3xl glass backdrop-blur-xl space-y-6">
              <div>
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <Filter className="w-5 h-5 text-blue-400" />
                  Search Criteria
                </h2>
                <p className="text-slate-400 text-xs mt-1">
                  Supports Indian cities (MagicBricks, SquareYards) &amp; US/Global (Craigslist).
                </p>
              </div>

              <form onSubmit={handleSearch} className="space-y-5">
                {/* Location + Quick Presets */}
                <div className="space-y-2">
                  <label className="text-xs uppercase tracking-widest font-semibold text-slate-400">
                    Location / Locality
                  </label>
                  <div className="relative group">
                    <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-hover:text-blue-400 transition-colors" />
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Baner, Pune or New York, NY"
                      className="w-full bg-slate-900/60 border border-white/10 rounded-2xl py-3.5 pl-10 pr-4 text-sm focus:outline-none focus:border-blue-500/50 focus:ring-4 focus:ring-blue-500/10 transition-all placeholder:text-slate-600"
                      required
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {CITY_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => handleSelectPreset(p)}
                        className={`text-[11px] px-2.5 py-1 rounded-lg border transition-colors ${
                          location === p.value
                            ? 'bg-blue-500/20 border-blue-500/40 text-blue-300'
                            : 'bg-white/5 border-white/5 text-slate-400 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Budget */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-widest font-semibold text-slate-400">
                      Min Rent ({currencySymbol})
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-sm">
                        {currencySymbol}
                      </span>
                      <input
                        type="number"
                        value={minPrice}
                        onChange={(e) => setMinPrice(e.target.value)}
                        className="w-full bg-slate-900/60 border border-white/10 rounded-2xl py-3 pl-9 pr-3 text-sm focus:outline-none focus:border-emerald-500/50"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-widest font-semibold text-slate-400">
                      Max Rent ({currencySymbol})
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-sm">
                        {currencySymbol}
                      </span>
                      <input
                        type="number"
                        value={maxPrice}
                        onChange={(e) => setMaxPrice(e.target.value)}
                        className="w-full bg-slate-900/60 border border-white/10 rounded-2xl py-3 pl-9 pr-3 text-sm focus:outline-none focus:border-emerald-500/50"
                      />
                    </div>
                  </div>
                </div>

                {/* BHK */}
                <div className="space-y-2">
                  <label className="text-xs uppercase tracking-widest font-semibold text-slate-400">
                    Bedrooms (BHK)
                  </label>
                  <div className="flex gap-1.5">
                    {['Any', '1', '2', '3', '4+'].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setBhk(opt)}
                        className={`flex-1 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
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

                {/* Property Type & Furnishing */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-widest font-semibold text-slate-400">
                      Property Type
                    </label>
                    <select
                      value={propertyType}
                      onChange={(e) => setPropertyType(e.target.value)}
                      className="w-full bg-slate-900/60 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none"
                    >
                      <option value="Any" className="bg-slate-900">Any Type</option>
                      <option value="Apartment" className="bg-slate-900">Apartment / Flat</option>
                      <option value="Independent House" className="bg-slate-900">House / Villa</option>
                      <option value="PG / Studio" className="bg-slate-900">PG / Studio</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-widest font-semibold text-slate-400">
                      Furnishing
                    </label>
                    <select
                      value={furnishing}
                      onChange={(e) => setFurnishing(e.target.value)}
                      className="w-full bg-slate-900/60 border border-white/10 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none"
                    >
                      <option value="Any" className="bg-slate-900">Any</option>
                      <option value="Furnished" className="bg-slate-900">Furnished</option>
                      <option value="Semi-Furnished" className="bg-slate-900">Semi-Furnished</option>
                      <option value="Unfurnished" className="bg-slate-900">Unfurnished</option>
                    </select>
                  </div>
                </div>

                {/* Sources */}
                <div className="space-y-2">
                  <label className="text-xs uppercase tracking-widest font-semibold text-slate-400">
                    Data Sources
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {SOURCE_OPTIONS.map((src) => {
                      const active = selectedSources.includes(src.id);
                      return (
                        <button
                          key={src.id}
                          type="button"
                          onClick={() => toggleSource(src.id)}
                          className={`px-3 py-2 rounded-xl border text-left text-xs font-medium transition-all flex items-center justify-between ${
                            active
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-slate-900/40 border-white/5 text-slate-400 hover:bg-white/5'
                          }`}
                        >
                          <span className="truncate">{src.label}</span>
                          {active && <CheckCircle2 className="w-3.5 h-3.5 shrink-0 ml-1" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  disabled={isSearching}
                  className="w-full premium-gradient p-4 rounded-2xl font-bold flex justify-center items-center gap-3 hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50"
                >
                  {isSearching ? <Loader2 className="w-5 h-5 animate-spin" /> : <Search className="w-5 h-5" />}
                  {isSearching ? 'Agent is Working...' : 'Launch Rental Agent'}
                </button>
              </form>
            </div>

            {/* Agent Pipeline & Logs */}
            {status && (
              <div className="p-6 rounded-3xl glass backdrop-blur-xl border-l-4 border-l-blue-500 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                    Agent Pipeline
                  </h3>
                  <span className="text-xs font-mono text-blue-400">{status.progress_pct || 0}%</span>
                </div>

                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full premium-gradient transition-all duration-500"
                    style={{ width: `${status.progress_pct || 0}%` }}
                  />
                </div>

                {status.source_stats && Object.keys(status.source_stats).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(status.source_stats).map(([src, cnt]) => (
                      <span
                        key={src}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-300"
                      >
                        {src}: <strong>{cnt}</strong>
                      </span>
                    ))}
                  </div>
                )}

                {status.logs && status.logs.length > 0 && (
                  <div className="bg-slate-950/70 rounded-xl p-3 max-h-32 overflow-y-auto space-y-1 font-mono text-[11px] text-slate-400 border border-white/5">
                    {status.logs.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Panel: Results & Analytics */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            {status?.status === 'failed' ? (
              <div className="flex-1 flex flex-col items-center justify-center p-14 glass rounded-3xl border border-rose-500/30 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-rose-500/15 flex items-center justify-center">
                  <AlertTriangle className="w-7 h-7 text-rose-400" />
                </div>
                <h3 className="text-xl font-bold text-white">Search Encountered an Issue</h3>
                <p className="text-sm text-rose-300 max-w-md">{status.error}</p>
              </div>
            ) : isSearching ? (
              <div className="flex-1 flex flex-col items-center justify-center p-20 glass rounded-3xl text-center space-y-6">
                <div className="relative">
                  <div className="w-20 h-20 rounded-full border-4 border-blue-500/20 border-t-blue-500 animate-spin" />
                  <Home className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 text-blue-500/60" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-2xl font-bold tracking-tight">{getStatusText()}</h3>
                  <p className="text-slate-400 text-sm">
                    Crawling live listings for <strong>{location}</strong>...
                  </p>
                </div>
              </div>
            ) : status?.results ? (
              <div className="space-y-6 animate-in fade-in duration-500">
                {/* Header + Export */}
                <div className="flex flex-wrap justify-between items-end gap-4">
                  <div className="space-y-1">
                    <h3 className="text-2xl font-bold">{filteredResults.length} Properties Found</h3>
                    <p className="text-slate-400 text-sm flex flex-wrap items-center gap-2">
                      <span>Location: {status.query?.location || location}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 text-purple-300">
                        <Sparkles className="w-3.5 h-3.5" />
                        AI: {status.ai_provider_used || 'heuristic'} ({status.ai_model_used || 'built-in'})
                      </span>
                    </p>
                  </div>

                  {status.download_url && (
                    <div className="flex gap-2">
                      <a
                        href={`${API_BASE}${status.download_url}?client_id=${encodeURIComponent(clientId)}`}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-bold hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        Excel (.xlsx)
                      </a>
                      {status.csv_url && (
                        <a
                          href={`${API_BASE}${status.csv_url}&client_id=${encodeURIComponent(clientId)}`}
                          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-semibold border border-white/10 transition-all"
                        >
                          <Download className="w-4 h-4" />
                          CSV
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* Market Insights Strip */}
                {status.summary && status.summary.total > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-4 rounded-2xl glass-card">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5 text-blue-400" /> Avg Rent
                      </p>
                      <p className="text-lg font-bold text-white mt-1">
                        {status.summary.avg_rent
                          ? `${status.summary.currency}${status.summary.avg_rent.toLocaleString()}`
                          : 'N/A'}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl glass-card">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">Median Rent</p>
                      <p className="text-lg font-bold text-white mt-1">
                        {status.summary.median_rent
                          ? `${status.summary.currency}${status.summary.median_rent.toLocaleString()}`
                          : 'N/A'}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl glass-card">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">Rent Range</p>
                      <p className="text-sm font-bold text-emerald-300 mt-1.5">
                        {status.summary.min_rent && status.summary.max_rent
                          ? `${status.summary.currency}${status.summary.min_rent.toLocaleString()} – ${status.summary.currency}${status.summary.max_rent.toLocaleString()}`
                          : 'N/A'}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl glass-card">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5 text-emerald-400" /> Direct Owner
                      </p>
                      <p className="text-lg font-bold text-white mt-1">
                        {status.summary.owner_count} / {status.summary.total}
                      </p>
                    </div>
                  </div>
                )}

                {/* Filter & Sort Toolbar */}
                {status.results.length > 0 && (
                  <div className="flex flex-wrap gap-3 items-center justify-between p-3.5 rounded-2xl bg-slate-900/50 border border-white/10">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={resultFilterText}
                        onChange={(e) => setResultFilterText(e.target.value)}
                        placeholder="Filter by locality, society, or amenity..."
                        className="w-full bg-slate-950/60 border border-white/10 rounded-xl py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500/40"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex rounded-xl bg-slate-950/60 p-1 border border-white/10 text-xs">
                        {(['all', 'owner', 'agent'] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setListedByFilter(f)}
                            className={`px-2.5 py-1 rounded-lg capitalize font-medium transition-colors ${
                              listedByFilter === f ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                      <div className="relative flex items-center">
                        <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                        <select
                          value={sortBy}
                          onChange={(e) => setSortBy(e.target.value as any)}
                          className="pl-8 pr-3 py-2 rounded-xl bg-slate-950/60 border border-white/10 text-xs text-slate-200 focus:outline-none"
                        >
                          <option value="default" className="bg-slate-900">Sort: Relevance</option>
                          <option value="rent_asc" className="bg-slate-900">Rent: Low → High</option>
                          <option value="rent_desc" className="bg-slate-900">Rent: High → Low</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {filteredResults.length === 0 ? (
                  <div className="p-14 glass rounded-3xl text-center space-y-2 border border-white/10">
                    <h4 className="text-lg font-semibold text-white">No matching rentals found</h4>
                    <p className="text-sm text-slate-400">
                      Try widening your budget range, switching BHK to &ldquo;Any&rdquo;, or checking another city.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredResults.map((prop, idx) => (
                      <div
                        key={idx}
                        className="p-6 rounded-3xl glass-card flex flex-col justify-between gap-4 group"
                      >
                        <div>
                          <div className="flex justify-between items-start gap-3 mb-3">
                            <div className="flex items-center gap-2">
                              <div className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/20">
                                <Building className="w-4 h-4 text-blue-400" />
                              </div>
                              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                                {prop.source}
                              </span>
                            </div>
                            <span className="text-xl font-extrabold text-white whitespace-nowrap">
                              {prop.rent}
                            </span>
                          </div>

                          <h4
                            onClick={() => setSelectedProperty(prop)}
                            className="font-bold text-base mb-1.5 line-clamp-2 cursor-pointer group-hover:text-blue-400 transition-colors"
                          >
                            {prop.name}
                          </h4>

                          <div className="flex items-center gap-1.5 text-slate-300 text-xs mb-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="line-clamp-1">{prop.location}</span>
                          </div>

                          {prop.ai_summary && (
                            <p className="text-xs text-slate-400 line-clamp-2 mt-2">{prop.ai_summary}</p>
                          )}

                          <div className="grid grid-cols-3 gap-2 mt-4">
                            <div className="text-xs bg-white/5 py-1.5 px-2.5 rounded-xl border border-white/5 text-center">
                              <span className="text-slate-500 block text-[10px]">Beds</span>
                              <span className="font-semibold text-slate-200">{prop.beds || 'N/A'}</span>
                            </div>
                            <div className="text-xs bg-white/5 py-1.5 px-2.5 rounded-xl border border-white/5 text-center">
                              <span className="text-slate-500 block text-[10px]">Area</span>
                              <span className="font-semibold text-slate-200 truncate block">
                                {prop.area_sqft || 'N/A'}
                              </span>
                            </div>
                            <div className="text-xs bg-white/5 py-1.5 px-2.5 rounded-xl border border-white/5 text-center">
                              <span className="text-slate-500 block text-[10px]">Furnish</span>
                              <span className="font-semibold text-slate-200 truncate block">
                                {prop.furnishing || 'N/A'}
                              </span>
                            </div>
                          </div>

                          {prop.amenities && prop.amenities.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-3">
                              {prop.amenities.slice(0, 3).map((am, aIdx) => (
                                <span
                                  key={aIdx}
                                  className="text-[10px] px-2 py-0.5 rounded-md bg-white/5 text-slate-300 border border-white/5"
                                >
                                  {am}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex justify-between items-center pt-3 border-t border-white/5">
                          <div className="flex items-center gap-2">
                            {prop.listed_by && prop.listed_by !== 'N/A' && (
                              <span
                                className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold ${
                                  prop.listed_by === 'By Owner'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-purple-500/20 text-purple-300'
                                }`}
                              >
                                {prop.listed_by}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            {prop.link && (
                              <a
                                href={prop.link}
                                target="_blank"
                                rel="noreferrer"
                                className="text-slate-400 hover:text-blue-300 transition-colors flex items-center gap-1 text-xs"
                                title="Open original listing"
                              >
                                Source <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedProperty(prop)}
                              className="text-blue-400 hover:text-white transition-colors flex items-center gap-1 text-xs font-semibold"
                            >
                              View details <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-16 glass rounded-3xl border-dashed border-2 border-white/10 text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-blue-500/10 flex items-center justify-center">
                  <Building className="w-8 h-8 text-blue-400/70" />
                </div>
                <div className="space-y-1.5 max-w-md">
                  <h3 className="text-xl font-bold text-white">Ready to Discover Rentals</h3>
                  <p className="text-slate-400 text-sm">
                    Pick a city preset or enter any neighborhood, choose your budget and BHK, and click{' '}
                    <strong>Launch Rental Agent</strong> to fetch live listings and export to Excel.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAiModal(true)}
                  className="px-4 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-200 text-xs font-semibold flex items-center gap-2 transition-colors"
                >
                  <KeyRound className="w-4 h-4" />
                  Manage AI Keys &amp; Free Providers
                </button>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="max-w-7xl mx-auto mt-16 pt-6 border-t border-white/5 text-center text-slate-500 text-xs">
        <p>RentalAgent.ai — Multi-source real-time rental discovery. Always verify properties before payment.</p>
      </footer>

      <AiSettingsModal
        isOpen={showAiModal}
        onClose={() => setShowAiModal(false)}
        apiBase={API_BASE}
        config={aiConfig}
        onConfigUpdated={(next) => setAiConfig(next)}
      />

      <PropertyDetailModal
        property={selectedProperty}
        onClose={() => setSelectedProperty(null)}
      />

      <DocsModal isOpen={showDocsModal} onClose={() => setShowDocsModal(false)} />
    </div>
  );
};

export default App;
