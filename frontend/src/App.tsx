import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Bookmark,
  Building,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  History,
  Home,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  Moon,
  Navigation,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TrainFront,
  TrendingUp,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import {
  AIConfigResponse,
  AuthUser,
  GeocodeResult,
  JobHistoryItem,
  JobStatus,
  Property,
} from './types';
import { AiSettingsModal } from './components/AiSettingsModal';
import { AuthModal } from './components/AuthModal';
import { PropertyDetailModal } from './components/PropertyDetailModal';
import { DocsModal } from './components/DocsModal';
import { PropertyMap } from './components/PropertyMap';
import { FilterBar, UIFilterState } from './components/FilterBar';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { ShortlistView } from './components/ShortlistView';
import { LandingPage } from './components/LandingPage';
import { InfoPages, PublicPageId } from './components/InfoPages';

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

const SHORTLIST_KEY = 'rental_agent_shortlist_v1';
const THEME_STORAGE_KEY = 'rental_agent_theme_v1';
const AUTH_TOKEN_KEY = 'rental_agent_auth_token_v1';

const getInitialTheme = (): 'dark' | 'light' => {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
};

const getPropertyKey = (p: Property): string =>
  `${(p.link || '').split('?')[0]}|${p.name}|${p.rent}`.toLowerCase();

const CITY_PRESETS = [
  { label: 'Pune', value: 'Pune, Maharashtra', min: '10000', max: '45000', lat: 18.5204, lng: 73.8567 },
  { label: 'Baner, Pune', value: 'Baner, Pune', min: '15000', max: '50000', lat: 18.559, lng: 73.7868 },
  { label: 'Bengaluru', value: 'Bengaluru, Karnataka', min: '15000', max: '60000', lat: 12.9716, lng: 77.5946 },
  { label: 'Mumbai', value: 'Mumbai, Maharashtra', min: '25000', max: '90000', lat: 19.076, lng: 72.8777 },
  { label: 'Hyderabad', value: 'Hyderabad, Telangana', min: '12000', max: '45000', lat: 17.385, lng: 78.4867 },
  { label: 'New York', value: 'New York, NY', min: '1500', max: '4500', lat: 40.7128, lng: -74.006 },
  { label: 'London', value: 'London, UK', min: '1200', max: '3500', lat: 51.5072, lng: -0.1276 },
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

const DEFAULT_UI_FILTERS: UIFilterState = {
  text: '',
  listedBy: 'all',
  bhk: 'Any',
  propertyType: 'Any',
  furnishing: 'Any',
  maxRent: null,
  maxDistanceKm: null,
  amenities: [],
  sortBy: 'default',
};

type ActiveTab = 'explore' | 'dashboard' | 'shortlist';

const readInitialUrlParams = () => {
  const sp = new URLSearchParams(window.location.search);
  const tab = sp.get('tab');
  const view = sp.get('view');
  const sort = sp.get('sort');
  const rad = sp.get('radius');
  return {
    tab: (tab === 'dashboard' || tab === 'shortlist' ? tab : 'explore') as ActiveTab,
    view: (view === 'map' || view === 'grid' ? view : 'split') as 'split' | 'map' | 'grid',
    location: sp.get('q') || 'Pune, Maharashtra',
    minPrice: sp.get('min') || '10000',
    maxPrice: sp.get('max') || '45000',
    bhk: sp.get('bhk') || 'Any',
    radiusKm: rad === 'all' ? null : rad && !Number.isNaN(Number(rad)) ? Number(rad) : 10,
    sortBy: (sort === 'rent_asc' || sort === 'rent_desc' || sort === 'distance_asc'
      ? sort
      : 'default') as UIFilterState['sortBy'],
  };
};

const App: React.FC = () => {
  const initialParams = useMemo(() => readInitialUrlParams(), []);

  const [activeTab, setActiveTab] = useState<ActiveTab>(initialParams.tab);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const [location, setLocation] = useState(initialParams.location);
  const [minPrice, setMinPrice] = useState(initialParams.minPrice);
  const [maxPrice, setMaxPrice] = useState(initialParams.maxPrice);
  const [bhk, setBhk] = useState(initialParams.bhk);
  const [propertyType, setPropertyType] = useState('Any');
  const [furnishing, setFurnishing] = useState('Any');
  const [selectedSources, setSelectedSources] = useState<string[]>(() =>
    isIndianCity(initialParams.location) ? ['magicbricks', 'squareyards'] : ['craigslist']
  );

  // Map & Radius State
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number }>({ lat: 18.5204, lng: 73.8567 });
  const [radiusKm, setRadiusKm] = useState<number | null>(initialParams.radiusKm);
  const [areaDirty, setAreaDirty] = useState(false);
  const [viewMode, setViewMode] = useState<'split' | 'map' | 'grid'>(initialParams.view);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedMapIdx, setSelectedMapIdx] = useState<number | null>(null);
  const [suggestions, setSuggestions] = useState<GeocodeResult[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Job & API State
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [aiConfig, setAiConfig] = useState<AIConfigResponse | null>(null);
  const [history, setHistory] = useState<JobHistoryItem[]>([]);

  // Shortlist State
  const [shortlist, setShortlist] = useState<Property[]>(() => {
    try {
      const saved = window.localStorage.getItem(SHORTLIST_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Interactive Result Filters & Modals
  const [uiFilters, setUiFilters] = useState<UIFilterState>({
    ...DEFAULT_UI_FILTERS,
    sortBy: initialParams.sortBy,
  });
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [showAiModal, setShowAiModal] = useState(false);
  const [showDocsModal, setShowDocsModal] = useState(false);

  // Day/Dark Theme + Auth State
  const [appTheme, setAppTheme] = useState<'dark' | 'light'>(() => getInitialTheme());
  const [authToken, setAuthToken] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(AUTH_TOKEN_KEY);
    } catch {
      return null;
    }
  });
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(() => {
    try {
      return Boolean(window.localStorage.getItem(AUTH_TOKEN_KEY));
    } catch {
      return false;
    }
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const [publicPage, setPublicPage] = useState<PublicPageId | null>(() => {
    const p = new URLSearchParams(window.location.search).get('page');
    if (p === 'privacy' || p === 'terms' || p === 'about' || p === 'pricing' || p === 'contact') {
      return p;
    }
    return null;
  });

  const navigatePublicPage = (next: PublicPageId | null) => {
    setPublicPage(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cardRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const locationInputRef = useRef<HTMLInputElement | null>(null);
  const suppressSuggestRef = useRef(false);

  const clientId = useMemo(() => getClientId(), []);
  const clientHeaders = useMemo(
    () => (authToken ? { 'X-Client-Id': clientId, Authorization: `Bearer ${authToken}` } : { 'X-Client-Id': clientId }),
    [clientId, authToken]
  );
  const currencySymbol = detectCurrencySymbol(location);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', appTheme === 'dark');
    document.documentElement.classList.toggle('light', appTheme === 'light');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, appTheme);
    } catch {
      // ignore storage quota errors
    }
  }, [appTheme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SHORTLIST_KEY, JSON.stringify(shortlist));
    } catch {
      // ignore storage quota errors
    }
  }, [shortlist]);

  const syncRemoteShortlist = useCallback(
    async (items: Property[], tokenOverride?: string | null) => {
      const tok = tokenOverride !== undefined ? tokenOverride : authToken;
      if (!tok) return;
      try {
        await axios.put(
          `${API_BASE}/shortlist`,
          { items },
          { headers: { Authorization: `Bearer ${tok}` } }
        );
      } catch {
        // Keep localStorage copy even if network fails
      }
    },
    [authToken]
  );

  const shortlistKeys = useMemo(() => new Set(shortlist.map(getPropertyKey)), [shortlist]);

  const toggleShortlist = (prop: Property) => {
    const key = getPropertyKey(prop);
    setShortlist((prev) => {
      const next = prev.some((item) => getPropertyKey(item) === key)
        ? prev.filter((item) => getPropertyKey(item) !== key)
        : [prop, ...prev];
      syncRemoteShortlist(next);
      return next;
    });
  };

  const clearAllShortlist = () => {
    setShortlist([]);
    syncRemoteShortlist([]);
  };

  const handleAuthSuccess = async (token: string, user: AuthUser) => {
    setAuthToken(token);
    setAuthUser(user);
    try {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    } catch {
      // ignore storage error
    }
    const headers = { 'X-Client-Id': clientId, Authorization: `Bearer ${token}` };
    try {
      const mergeRes = await axios.post(`${API_BASE}/shortlist/merge`, { items: shortlist }, { headers });
      if (Array.isArray(mergeRes.data?.items)) {
        setShortlist(mergeRes.data.items);
      }
      const jobsRes = await axios.get(`${API_BASE}/jobs`, { headers });
      setHistory(jobsRes.data || []);
    } catch {
      // keep existing local data
    }
  };

  const handleLogout = async () => {
    if (authToken) {
      try {
        await axios.post(`${API_BASE}/auth/logout`, {}, { headers: { Authorization: `Bearer ${authToken}` } });
      } catch {
        // ignore logout network errors
      }
    }
    try {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch {
      // ignore storage error
    }
    setAuthToken(null);
    setAuthUser(null);
    try {
      const jobsRes = await axios.get(`${API_BASE}/jobs`, { headers: { 'X-Client-Id': clientId } });
      setHistory(jobsRes.data || []);
    } catch {
      // ignore
    }
  };

  const handleAuthenticatedDownload = async (relativeUrl: string, fallbackName: string) => {
    try {
      const sep = relativeUrl.includes('?') ? '&' : '?';
      const res = await axios.get(`${API_BASE}${relativeUrl}${sep}client_id=${encodeURIComponent(clientId)}`, {
        headers: clientHeaders,
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = fallbackName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      // ignore download error
    }
  };

  const loadInitialState = async () => {
    try {
      const storedToken = (() => {
        try {
          return window.localStorage.getItem(AUTH_TOKEN_KEY);
        } catch {
          return null;
        }
      })();
      let activeHeaders: Record<string, string> = { 'X-Client-Id': clientId };
      if (storedToken) {
        try {
          const meRes = await axios.get(`${API_BASE}/auth/me`, {
            headers: { Authorization: `Bearer ${storedToken}` },
          });
          if (meRes.data?.user) {
            setAuthUser(meRes.data.user);
            activeHeaders = { 'X-Client-Id': clientId, Authorization: `Bearer ${storedToken}` };
            const mergeRes = await axios.post(
              `${API_BASE}/shortlist/merge`,
              { items: shortlist },
              { headers: { Authorization: `Bearer ${storedToken}` } }
            );
            if (Array.isArray(mergeRes.data?.items)) {
              setShortlist(mergeRes.data.items);
            }
          }
        } catch {
          setAuthToken(null);
          setAuthUser(null);
          try {
            window.localStorage.removeItem(AUTH_TOKEN_KEY);
          } catch {
            // ignore
          }
        }
      }
      setAuthChecking(false);

      const [healthRes, aiRes, jobsRes, cachedRes] = await Promise.all([
        axios.get(`${API_BASE}/health`),
        axios.get(`${API_BASE}/config/ai`),
        axios.get(`${API_BASE}/jobs`, { headers: activeHeaders }),
        axios.get(`${API_BASE}/listings/cached`, { params: { location: initialParams.location } }),
      ]);
      setBackendOnline(healthRes.data?.status === 'ok');
      setAiConfig(aiRes.data);
      setHistory(jobsRes.data || []);

      if (cachedRes.data?.hit && Array.isArray(cachedRes.data.results) && cachedRes.data.results.length > 0) {
        setStatus({
          id: 'cached',
          status: 'completed',
          is_cached: true,
          cached_at: cachedRes.data.cached_at,
          query: cachedRes.data.query,
          map_center: cachedRes.data.map_center,
          summary: cachedRes.data.summary,
          results: cachedRes.data.results,
          source_stats: cachedRes.data.source_stats,
          ai_provider_used: cachedRes.data.ai_provider_used,
          ai_model_used: cachedRes.data.ai_model_used,
        });
        if (cachedRes.data.map_center?.lat && cachedRes.data.map_center?.lng) {
          setMapCenter({ lat: cachedRes.data.map_center.lat, lng: cachedRes.data.map_center.lng });
        }
      }
    } catch {
      setBackendOnline(false);
    } finally {
      setAuthChecking(false);
    }
  };

  useEffect(() => {
    loadInitialState();
  }, []);

  // Sync URL query params for shareable / bookmarkable searches (workspace) or public pages
  useEffect(() => {
    if (publicPage) {
      const sp = new URLSearchParams();
      sp.set('page', publicPage);
      window.history.replaceState(null, '', `${window.location.pathname}?${sp.toString()}`);
      return;
    }
    if (!authUser) {
      if (window.location.search) {
        window.history.replaceState(null, '', window.location.pathname);
      }
      return;
    }
    const sp = new URLSearchParams();
    if (location) sp.set('q', location);
    if (minPrice) sp.set('min', minPrice);
    if (maxPrice) sp.set('max', maxPrice);
    if (bhk !== 'Any') sp.set('bhk', bhk);
    sp.set('radius', radiusKm === null ? 'all' : String(radiusKm));
    if (activeTab !== 'explore') sp.set('tab', activeTab);
    if (viewMode !== 'split') sp.set('view', viewMode);
    if (uiFilters.sortBy !== 'default') sp.set('sort', uiFilters.sortBy);
    const nextUrl = `${window.location.pathname}?${sp.toString()}`;
    window.history.replaceState(null, '', nextUrl);
  }, [authUser, publicPage, location, minPrice, maxPrice, bhk, radiusKm, activeTab, viewMode, uiFilters.sortBy]);

  // '/' keyboard shortcut focuses the search input
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      setActiveTab('explore');
      setMobileSearchOpen(true);
      setTimeout(() => locationInputRef.current?.focus(), 40);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Debounced location autocomplete via /geocode
  useEffect(() => {
    if (suppressSuggestRef.current) {
      suppressSuggestRef.current = false;
      return;
    }
    const q = location.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await axios.get(`${API_BASE}/geocode`, { params: { q, limit: 5 } });
        if (active) setSuggestions(res.data?.results || []);
      } catch {
        if (active) setSuggestions([]);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [location]);

  const handleSelectPreset = (preset: (typeof CITY_PRESETS)[number]) => {
    suppressSuggestRef.current = true;
    setLocation(preset.value);
    setMinPrice(preset.min);
    setMaxPrice(preset.max);
    setMapCenter({ lat: preset.lat, lng: preset.lng });
    setAreaDirty(Boolean(status?.results?.length));
    setShowSuggestions(false);
    if (isIndianCity(preset.value)) {
      setSelectedSources(['magicbricks', 'squareyards']);
    } else {
      setSelectedSources(['craigslist']);
    }
  };

  const handleSelectSuggestion = (item: GeocodeResult) => {
    suppressSuggestRef.current = true;
    const compact = item.display_name.split(',').slice(0, 2).join(',').trim() || item.short_name;
    setLocation(compact);
    setMapCenter({ lat: item.lat, lng: item.lng });
    setAreaDirty(true);
    setShowSuggestions(false);
    if (isIndianCity(item.display_name)) {
      setSelectedSources(['magicbricks', 'squareyards']);
    } else {
      setSelectedSources(['craigslist']);
    }
  };

  const handleMapPickLocation = useCallback(async (lat: number, lng: number) => {
    setMapCenter({ lat, lng });
    setAreaDirty(true);
    try {
      const res = await axios.get(`${API_BASE}/reverse-geocode`, { params: { lat, lng } });
      if (res.data?.location) {
        suppressSuggestRef.current = true;
        setLocation(res.data.location);
        if (isIndianCity(res.data.location)) {
          setSelectedSources(['magicbricks', 'squareyards']);
        } else {
          setSelectedSources(['craigslist']);
        }
      }
    } catch {
      // Keep coordinates even if reverse geocode fails offline
    }
  }, []);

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
        if (res.data.map_center?.lat && res.data.map_center?.lng) {
          setMapCenter({ lat: res.data.map_center.lat, lng: res.data.map_center.lng });
        }
        if (res.data.status === 'completed' || res.data.status === 'failed') {
          setIsSearching(false);
          setAreaDirty(false);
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

  const executeSearch = async (overrideCenter?: { lat: number; lng: number } | null) => {
    setJobId(null);
    setIsSearching(true);
    setAreaDirty(false);
    setSelectedMapIdx(null);
    setHoveredIdx(null);
    setMobileSearchOpen(false);
    setActiveTab('explore');
    setUiFilters(DEFAULT_UI_FILTERS);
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
          max_results: 30,
          center_lat: overrideCenter ? overrideCenter.lat : undefined,
          center_lng: overrideCenter ? overrideCenter.lng : undefined,
          radius_km: radiusKm || undefined,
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

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    await executeSearch(areaDirty ? mapCenter : null);
  };

  const loadHistoricJob = async (id: string) => {
    try {
      const res = await axios.get<JobStatus>(`${API_BASE}/status/${id}`, { headers: clientHeaders });
      setJobId(id);
      setStatus(res.data);
      setIsSearching(false);
      setAreaDirty(false);
      setUiFilters(DEFAULT_UI_FILTERS);
      if (res.data.query?.location) {
        suppressSuggestRef.current = true;
        setLocation(res.data.query.location);
      }
      if (res.data.map_center?.lat && res.data.map_center?.lng) {
        setMapCenter({ lat: res.data.map_center.lat, lng: res.data.map_center.lng });
      }
      if (res.data.query?.radius_km !== undefined) {
        setRadiusKm(res.data.query.radius_km ?? null);
      }
    } catch {
      // ignore
    }
  };

  const rawResults = status?.results || [];

  const rentBounds = useMemo(() => {
    const vals = rawResults
      .map((r) => r.rent_value)
      .filter((v): v is number => typeof v === 'number' && v > 0);
    const currency = status?.summary?.currency || currencySymbol;
    if (!vals.length) return { min: 0, max: 0, currency };
    return { min: Math.min(...vals), max: Math.max(...vals), currency };
  }, [rawResults, status?.summary?.currency, currencySymbol]);

  const availableAmenities = useMemo(() => {
    const counts = new Map<string, number>();
    rawResults.forEach((p) => {
      (p.amenities || []).forEach((a) => {
        const clean = a.trim();
        if (clean && clean.length <= 24) {
          counts.set(clean, (counts.get(clean) || 0) + 1);
        }
      });
    });
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name]) => name);
  }, [rawResults]);

  const filteredResults = useMemo(() => {
    const q = uiFilters.text.trim().toLowerCase();
    const filtered = rawResults.filter((p) => {
      if (uiFilters.listedBy === 'owner' && p.listed_by !== 'By Owner') return false;
      if (uiFilters.listedBy === 'agent' && p.listed_by !== 'By Agent') return false;

      if (uiFilters.bhk !== 'Any') {
        const bedsNum = parseInt(String(p.beds || ''), 10);
        const target = parseInt(uiFilters.bhk.replace('+', ''), 10);
        if (Number.isNaN(bedsNum) || Number.isNaN(target)) return false;
        if (uiFilters.bhk.includes('+')) {
          if (bedsNum < target) return false;
        } else if (bedsNum !== target) {
          return false;
        }
      }

      if (uiFilters.propertyType !== 'Any') {
        const pt = (p.property_type || p.name || '').toLowerCase();
        const req = uiFilters.propertyType.toLowerCase();
        if (req.includes('house') && !/(house|villa|bungalow)/.test(pt)) return false;
        if (req.includes('pg') && !/(pg|studio|1rk|hostel)/.test(pt)) return false;
        if (req === 'apartment' && /(house|villa|bungalow|pg|hostel)/.test(pt)) return false;
      }

      if (uiFilters.furnishing !== 'Any') {
        const f = (p.furnishing || '').trim().toLowerCase();
        const norm = f === 'fully furnished' ? 'furnished' : f;
        if (!norm || norm === 'n/a' || norm !== uiFilters.furnishing.toLowerCase()) return false;
      }

      if (uiFilters.maxRent !== null && (typeof p.rent_value !== 'number' || p.rent_value > uiFilters.maxRent)) {
        return false;
      }

      if (uiFilters.maxDistanceKm !== null && (typeof p.distance_km !== 'number' || p.distance_km > uiFilters.maxDistanceKm)) {
        return false;
      }

      if (uiFilters.amenities.length > 0) {
        const propAm = (p.amenities || []).map((a) => a.toLowerCase());
        const blob = `${p.name} ${p.ai_summary || ''} ${propAm.join(' ')}`.toLowerCase();
        if (!uiFilters.amenities.every((reqAm) => blob.includes(reqAm.toLowerCase()))) return false;
      }

      if (q) {
        const match =
          p.name.toLowerCase().includes(q) ||
          p.location.toLowerCase().includes(q) ||
          (p.address || '').toLowerCase().includes(q) ||
          (p.amenities || []).some((a) => a.toLowerCase().includes(q));
        if (!match) return false;
      }

      return true;
    });

    if (uiFilters.sortBy === 'rent_asc') {
      filtered.sort((a, b) => (a.rent_value || 9999999) - (b.rent_value || 9999999));
    } else if (uiFilters.sortBy === 'rent_desc') {
      filtered.sort((a, b) => (b.rent_value || 0) - (a.rent_value || 0));
    } else if (uiFilters.sortBy === 'distance_asc') {
      filtered.sort((a, b) => (a.distance_km ?? 9999) - (b.distance_km ?? 9999));
    }
    return filtered;
  }, [rawResults, uiFilters]);

  const handleSelectPin = (idx: number) => {
    setSelectedMapIdx(idx);
    const el = cardRefs.current[idx];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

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

  const openAuthModal = (mode: 'login' | 'register') => {
    setAuthModalMode(mode);
    setShowAuthModal(true);
  };

  const toggleAppTheme = () => {
    setAppTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  };

  if (publicPage) {
    return (
      <>
        <InfoPages
          page={publicPage}
          onNavigate={navigatePublicPage}
          appTheme={appTheme}
          onToggleTheme={toggleAppTheme}
          isAuthenticated={Boolean(authUser)}
          onOpenAuth={openAuthModal}
        />
        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          apiBase={API_BASE}
          initialMode={authModalMode}
          onAuthSuccess={(tok, usr) => {
            setPublicPage(null);
            handleAuthSuccess(tok, usr);
          }}
        />
        <DocsModal isOpen={showDocsModal} onClose={() => setShowDocsModal(false)} />
      </>
    );
  }

  if (authChecking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <div className="w-12 h-12 rounded-full border-4 border-blue-500/20 border-t-blue-500 animate-spin" />
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Loading RentalAgent.ai...</p>
      </div>
    );
  }

  if (!authUser) {
    return (
      <>
        <LandingPage
          appTheme={appTheme}
          onToggleTheme={toggleAppTheme}
          onOpenAuth={openAuthModal}
          onOpenDocs={() => setShowDocsModal(true)}
          onOpenPage={navigatePublicPage}
          backendOnline={backendOnline}
        />
        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          apiBase={API_BASE}
          initialMode={authModalMode}
          onAuthSuccess={handleAuthSuccess}
        />
        <DocsModal isOpen={showDocsModal} onClose={() => setShowDocsModal(false)} />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      {/* Sticky SaaS Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#030712]/85 backdrop-blur-xl transition-colors">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="p-1.5 sm:p-2.5 rounded-xl premium-gradient shadow-lg shadow-blue-600/20 shrink-0">
              <Home className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-xl font-bold tracking-tight premium-text-gradient whitespace-nowrap">
                RentalAgent.ai
              </h1>
              <p className="hidden sm:block text-slate-500 dark:text-slate-400 text-[11px] truncate">
                Map Discovery • Multi-Source Crawler • Free AI
              </p>
            </div>
          </div>

          {/* Primary SaaS Navigation Tabs (Desktop) */}
          <nav aria-label="Primary Workspace" className="hidden md:flex items-center gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => setActiveTab('explore')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                activeTab === 'explore'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" /> Explore &amp; Map
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                activeTab === 'dashboard'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" /> Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('shortlist')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                activeTab === 'shortlist'
                  ? 'bg-purple-600 text-white shadow-md shadow-purple-600/25'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" /> Shortlist
              {shortlist.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-white/25 text-[10px] font-bold">
                  {shortlist.length}
                </span>
              )}
            </button>
          </nav>

          {/* Right SaaS Actions (Desktop) */}
          <div className="hidden lg:flex items-center gap-2">
            <div className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center gap-1.5 text-xs">
              <span
                className={`w-2 h-2 rounded-full ${
                  backendOnline === true
                    ? 'bg-emerald-500 dark:bg-emerald-400 animate-pulse'
                    : backendOnline === false
                    ? 'bg-rose-500'
                    : 'bg-amber-400'
                }`}
              />
              <span className="text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap">
                {backendOnline === true ? 'API Connected' : backendOnline === false ? 'API Offline' : 'Checking'}
              </span>
            </div>

            {history.length > 0 && (
              <div className="relative flex items-center">
                <History className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 absolute left-2.5 pointer-events-none" />
                <select
                  value={jobId || ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      loadHistoricJob(e.target.value);
                      setActiveTab('explore');
                    }
                  }}
                  aria-label="Recent searches"
                  className="pl-8 pr-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200/70 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none max-w-[155px]"
                >
                  <option value="" className="bg-white dark:bg-slate-900">
                    History ({history.length})
                  </option>
                  {history.map((h) => (
                    <option key={h.id} value={h.id} className="bg-white dark:bg-slate-900">
                      {h.query?.location || 'Search'} ({h.count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() => setAppTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label={appTheme === 'dark' ? 'Switch to Day Theme' : 'Switch to Dark Theme'}
              title={appTheme === 'dark' ? 'Switch to Day Theme' : 'Switch to Dark Theme'}
              className="h-9 px-3 rounded-xl bg-sky-100/90 dark:bg-white/5 hover:bg-sky-200/80 dark:hover:bg-white/10 border border-sky-300/80 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {appTheme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" /> Day
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-indigo-600" /> Dark
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowDocsModal(true)}
              className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200/80 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" /> Docs
            </button>

            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              className="h-9 px-3 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 hover:opacity-90 transition-colors text-xs font-bold flex items-center gap-1.5 shadow-md whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5 text-purple-300 dark:text-purple-600" />
              AI Keys ({configuredCount})
            </button>

            {authUser ? (
              <div className="flex items-center gap-1.5 pl-1">
                <div className="h-9 px-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-700 dark:text-blue-300 text-xs font-semibold flex items-center gap-1.5 max-w-[140px]">
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{authUser.name}</span>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  title="Sign out"
                  className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-rose-500/15 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-300 flex items-center justify-center transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('login');
                  setShowAuthModal(true);
                }}
                className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-blue-600/20 whitespace-nowrap transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" /> Sign In
              </button>
            )}
          </div>

          {/* Mobile Quick Controls (Theme + Auth + Hamburger) */}
          <div className="flex lg:hidden items-center gap-1">
            <button
              type="button"
              onClick={() => setAppTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label={appTheme === 'dark' ? 'Switch to Day Theme' : 'Switch to Dark Theme'}
              className="p-1.5 sm:p-2 rounded-xl bg-sky-100/90 dark:bg-white/5 border border-sky-300/80 dark:border-white/10 text-slate-800 dark:text-slate-200"
            >
              {appTheme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
            </button>
            {authUser ? (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Account profile"
                className="px-2 py-1.5 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center gap-1 max-w-[78px]"
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{authUser.name.split(' ')[0]}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('login');
                  setShowAuthModal(true);
                }}
                aria-label="Sign In"
                className="px-2 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center gap-1"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign In</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAiModal(true)}
              aria-label="AI Keys"
              className="px-2 py-1.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 text-xs font-bold flex items-center gap-1"
            >
              <KeyRound className="w-3.5 h-3.5 text-purple-300 dark:text-purple-600" />
              <span>({configuredCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="p-1.5 sm:p-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Tabs Bar */}
        <div className="md:hidden border-t border-slate-200/70 dark:border-white/5 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('explore')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap ${
              activeTab === 'explore'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" /> Explore
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap ${
              activeTab === 'dashboard'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" /> Dashboard
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('shortlist')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap ${
              activeTab === 'shortlist'
                ? 'bg-purple-600 text-white'
                : 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" /> Saved ({shortlist.length})
          </button>
        </div>

        {/* Mobile Dropdown Utility Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#0b1120] px-4 py-3 space-y-3 shadow-xl">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Backend Status</span>
              <span className={backendOnline ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-rose-600 dark:text-rose-400 font-semibold'}>
                {backendOnline ? 'API Connected' : 'API Offline'}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Account</span>
              {authUser ? (
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{authUser.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      handleLogout();
                      setMobileMenuOpen(false);
                    }}
                    className="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-300 font-semibold"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalMode('login');
                    setShowAuthModal(true);
                    setMobileMenuOpen(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-semibold"
                >
                  Sign In / Sign Up
                </button>
              )}
            </div>
            {history.length > 0 && (
              <select
                value={jobId || ''}
                onChange={(e) => {
                  if (e.target.value) {
                    loadHistoricJob(e.target.value);
                    setActiveTab('explore');
                    setMobileMenuOpen(false);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="">Recent Searches ({history.length})</option>
                {history.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.query?.location || 'Search'} ({h.count} found)
                  </option>
                ))}
              </select>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowDocsModal(true);
                  setMobileMenuOpen(false);
                }}
                className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5"
              >
                <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" /> Documentation
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAiModal(true);
                  setMobileMenuOpen(false);
                }}
                className="flex-1 py-2 rounded-xl bg-purple-600/15 dark:bg-purple-600/25 border border-purple-500/30 dark:border-purple-500/40 text-xs font-semibold text-purple-700 dark:text-purple-200 flex items-center justify-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5" /> Free AI Keys
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="max-w-[1440px] w-full mx-auto px-4 md:px-6 lg:px-8 py-5 flex-1">
        {activeTab === 'dashboard' ? (
          <AnalyticsDashboard
            status={status}
            results={rawResults}
            history={history}
            shortlistCount={shortlist.length}
            apiBase={API_BASE}
            clientId={clientId}
            onLoadJob={loadHistoricJob}
            onOpenMap={() => setActiveTab('explore')}
            onOpenDetail={setSelectedProperty}
            onDownload={handleAuthenticatedDownload}
          />
        ) : activeTab === 'shortlist' ? (
          <ShortlistView
            items={shortlist}
            onRemove={toggleShortlist}
            onClearAll={clearAllShortlist}
            onOpenDetail={setSelectedProperty}
            onExploreMap={() => setActiveTab('explore')}
          />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6">
            {/* Mobile Search Criteria Drawer Toggle */}
            <div className="xl:hidden flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setMobileSearchOpen((v) => !v)}
                className="w-full px-4 py-3 rounded-2xl glass border border-slate-200 dark:border-white/15 flex items-center justify-between text-sm font-semibold text-slate-900 dark:text-white"
              >
                <span className="flex items-center gap-2 truncate">
                  <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="truncate">
                    {location} • {bhk === 'Any' ? 'All BHK' : `${bhk} BHK`} • {radiusKm ? `${radiusKm} km` : 'All'}
                  </span>
                </span>
                <span className="text-xs text-blue-600 dark:text-blue-400 shrink-0 ml-2">
                  {mobileSearchOpen ? 'Hide' : 'Edit Search'}
                </span>
              </button>
            </div>

            {/* Left Sidebar: Search Form + Pipeline */}
            <div className={`${mobileSearchOpen ? 'block' : 'hidden'} xl:block xl:col-span-3 space-y-5`}>
              <div className="p-5 sm:p-6 rounded-3xl glass backdrop-blur-xl space-y-5">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Filter className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    Search Criteria
                  </h2>
                  <p className="text-slate-500 dark:text-slate-400 text-xs mt-1">
                    Search by name or click on the map to target any neighborhood.
                  </p>
                </div>

                <form onSubmit={handleSearch} className="space-y-4">
                  {/* Location + Autocomplete */}
                  <div className="space-y-2 relative">
                    <label className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400">
                      Location / Landmark
                    </label>
                    <div className="relative group">
                      <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-blue-500 dark:group-hover:text-blue-400 transition-colors" />
                      <input
                        ref={locationInputRef}
                        type="text"
                        value={location}
                        onFocus={() => setShowSuggestions(true)}
                        onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Press / to search (e.g. Baner, Pune)"
                        className="w-full bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-2xl py-3 pl-10 pr-4 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500/50 focus:ring-4 focus:ring-blue-500/10 transition-all placeholder:text-slate-400 dark:placeholder:text-slate-600"
                        required
                      />
                    </div>

                    {showSuggestions && suggestions.length > 0 && (
                      <div className="absolute z-40 left-0 right-0 mt-1 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden">
                        {suggestions.map((sug, i) => (
                          <button
                            key={i}
                            type="button"
                            onMouseDown={() => handleSelectSuggestion(sug)}
                            className="w-full text-left px-3.5 py-2.5 text-xs hover:bg-blue-50 dark:hover:bg-blue-600/20 text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-white/5 last:border-none flex items-center gap-2"
                          >
                            <Compass className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span className="truncate">{sug.display_name}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {CITY_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => handleSelectPreset(p)}
                          className={`text-[11px] px-2.5 py-1 rounded-lg border transition-colors ${
                            location === p.value
                              ? 'bg-blue-600/15 border-blue-500/40 text-blue-700 dark:text-blue-300 font-semibold'
                              : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Search Radius */}
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400 flex items-center justify-between">
                      <span>Search Radius</span>
                      <span className="text-blue-600 dark:text-blue-300 font-mono normal-case">
                        {radiusKm ? `${radiusKm} km` : 'City-wide'}
                      </span>
                    </label>
                    <div className="flex gap-1.5">
                      {[
                        { label: '3 km', val: 3 },
                        { label: '5 km', val: 5 },
                        { label: '10 km', val: 10 },
                        { label: '25 km', val: 25 },
                        { label: 'All', val: null },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setRadiusKm(opt.val)}
                          className={`flex-1 py-2 rounded-xl border text-[11px] font-semibold transition-all ${
                            radiusKm === opt.val
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'bg-slate-100 dark:bg-slate-900/50 border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Budget */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400">
                        Min Rent ({currencySymbol})
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 font-bold text-sm">
                          {currencySymbol}
                        </span>
                        <input
                          type="number"
                          value={minPrice}
                          onChange={(e) => setMinPrice(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-2xl py-2.5 pl-9 pr-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500/50"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400">
                        Max Rent ({currencySymbol})
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 font-bold text-sm">
                          {currencySymbol}
                        </span>
                        <input
                          type="number"
                          value={maxPrice}
                          onChange={(e) => setMaxPrice(e.target.value)}
                          className="w-full bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-2xl py-2.5 pl-9 pr-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500/50"
                        />
                      </div>
                    </div>
                  </div>

                  {/* BHK */}
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400">
                      Bedrooms (BHK)
                    </label>
                    <div className="flex gap-1.5">
                      {['Any', '1', '2', '3', '4+'].map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setBhk(opt)}
                          className={`flex-1 py-2 rounded-xl border text-xs font-semibold transition-all ${
                            bhk === opt
                              ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-500/20'
                              : 'bg-slate-100 dark:bg-slate-900/50 border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-white/10 hover:bg-slate-200 dark:hover:bg-slate-800'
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
                      <label className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400">
                        Type
                      </label>
                      <select
                        value={propertyType}
                        onChange={(e) => setPropertyType(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
                      >
                        <option value="Any" className="bg-white dark:bg-slate-900">Any Type</option>
                        <option value="Apartment" className="bg-white dark:bg-slate-900">Apartment / Flat</option>
                        <option value="Independent House" className="bg-white dark:bg-slate-900">House / Villa</option>
                        <option value="PG / Studio" className="bg-white dark:bg-slate-900">PG / Studio</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400">
                        Furnishing
                      </label>
                      <select
                        value={furnishing}
                        onChange={(e) => setFurnishing(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
                      >
                        <option value="Any" className="bg-white dark:bg-slate-900">Any</option>
                        <option value="Furnished" className="bg-white dark:bg-slate-900">Furnished</option>
                        <option value="Semi-Furnished" className="bg-white dark:bg-slate-900">Semi-Furnished</option>
                        <option value="Unfurnished" className="bg-white dark:bg-slate-900">Unfurnished</option>
                      </select>
                    </div>
                  </div>

                  {/* Sources */}
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400">
                      Data Sources
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {SOURCE_OPTIONS.map((src) => {
                        const active = selectedSources.includes(src.id);
                        return (
                          <button
                            key={src.id}
                            type="button"
                            onClick={() => toggleSource(src.id)}
                            className={`px-2.5 py-2 rounded-xl border text-left text-[11px] font-medium transition-all flex items-center justify-between ${
                              active
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 dark:border-white/5 text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/5'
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
                    className="w-full premium-gradient text-white p-3.5 rounded-2xl font-bold text-sm flex justify-center items-center gap-2.5 hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 shadow-lg shadow-blue-600/20"
                  >
                    {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    {isSearching ? 'Agent is Working...' : 'Search Rentals on Map'}
                  </button>
                </form>
              </div>

              {/* Agent Pipeline & Logs */}
              {status && (
                <div className="p-5 rounded-3xl glass backdrop-blur-xl border-l-4 border-l-blue-500 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Agent Pipeline
                    </h3>
                    <span className="text-xs font-mono text-blue-600 dark:text-blue-400">{status.progress_pct || 0}%</span>
                  </div>

                  <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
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
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300"
                        >
                          {src}: <strong>{cnt}</strong>
                        </span>
                      ))}
                    </div>
                  )}

                  {status.logs && status.logs.length > 0 && (
                    <div className="bg-slate-100 dark:bg-slate-950/70 rounded-xl p-2.5 max-h-28 overflow-y-auto space-y-1 font-mono text-[10px] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/5">
                      {status.logs.map((line, i) => (
                        <div key={i}>{line}</div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Panel: Interactive Map + Results */}
            <div className="xl:col-span-9 flex flex-col gap-5">
              {status?.status === 'failed' ? (
                <div className="flex flex-col items-center justify-center p-10 sm:p-14 glass rounded-3xl border border-rose-500/30 text-center space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-rose-500/15 flex items-center justify-center">
                    <AlertTriangle className="w-7 h-7 text-rose-500 dark:text-rose-400" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">Search Encountered an Issue</h3>
                  <p className="text-sm text-rose-600 dark:text-rose-300 max-w-md">{status.error}</p>
                </div>
              ) : isSearching ? (
                <div className="flex flex-col items-center justify-center p-12 sm:p-20 glass rounded-3xl text-center space-y-6 min-h-[340px]">
                  <div className="relative">
                    <div className="w-20 h-20 rounded-full border-4 border-blue-500/20 border-t-blue-500 animate-spin" />
                    <Home className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 text-blue-500/60" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{getStatusText()}</h3>
                    <p className="text-slate-600 dark:text-slate-400 text-sm">
                      Crawling live listings &amp; resolving map coordinates for <strong>{location}</strong>...
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Results Header + Export + Market Summary */}
                  {status?.results && (
                    <>
                      <div className="flex flex-wrap justify-between items-end gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">{filteredResults.length} Properties Found</h3>
                            {status.is_cached && (
                              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-semibold">
                                Cached Snapshot
                              </span>
                            )}
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 text-xs sm:text-sm flex flex-wrap items-center gap-2">
                            <span>Location: {status.query?.location || location}</span>
                            {radiusKm && (
                              <>
                                <span>•</span>
                                <span className="text-blue-600 dark:text-blue-300 font-medium">Within {radiusKm} km</span>
                              </>
                            )}
                            <span>•</span>
                            <span className="inline-flex items-center gap-1 text-purple-700 dark:text-purple-300 font-medium">
                              <Sparkles className="w-3.5 h-3.5" />
                              AI: {status.ai_provider_used || 'heuristic'} ({status.ai_model_used || 'built-in'})
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {status.is_cached && (
                            <button
                              type="button"
                              onClick={() => executeSearch(mapCenter)}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-700 dark:text-amber-200 text-xs sm:text-sm font-semibold transition-all"
                            >
                              <RefreshCw className="w-3.5 h-3.5" /> Refresh Live
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setActiveTab('dashboard')}
                            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600/15 dark:bg-blue-600/20 hover:bg-blue-600/25 border border-blue-500/30 text-blue-700 dark:text-blue-200 text-xs sm:text-sm font-semibold transition-all"
                          >
                            <BarChart3 className="w-4 h-4" /> Insights
                          </button>
                          {status.download_url && (
                            <button
                              type="button"
                              onClick={() => handleAuthenticatedDownload(status.download_url!, 'rentals.xlsx')}
                              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 text-white text-xs sm:text-sm font-bold hover:bg-emerald-700 dark:hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20"
                            >
                              <FileSpreadsheet className="w-4 h-4" />
                              Excel
                            </button>
                          )}
                          {status.csv_url && (
                            <button
                              type="button"
                              onClick={() => handleAuthenticatedDownload(status.csv_url!, 'rentals.csv')}
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-slate-800 dark:text-white text-xs sm:text-sm font-semibold border border-slate-200 dark:border-white/10 transition-all"
                            >
                              <Download className="w-4 h-4" />
                              CSV
                            </button>
                          )}
                        </div>
                      </div>

                      {status.summary && status.summary.total > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="p-3.5 rounded-2xl glass-card">
                            <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <TrendingUp className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" /> Avg Rent
                            </p>
                            <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-1">
                              {status.summary.avg_rent
                                ? `${status.summary.currency}${status.summary.avg_rent.toLocaleString()}`
                                : 'N/A'}
                            </p>
                          </div>
                          <div className="p-3.5 rounded-2xl glass-card">
                            <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Median Rent</p>
                            <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-1">
                              {status.summary.median_rent
                                ? `${status.summary.currency}${status.summary.median_rent.toLocaleString()}`
                                : 'N/A'}
                            </p>
                          </div>
                          <div className="p-3.5 rounded-2xl glass-card">
                            <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Rent Range</p>
                            <p className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300 mt-1.5">
                              {status.summary.min_rent && status.summary.max_rent
                                ? `${status.summary.currency}${status.summary.min_rent.toLocaleString()} – ${status.summary.currency}${status.summary.max_rent.toLocaleString()}`
                                : 'N/A'}
                            </p>
                          </div>
                          <div className="p-3.5 rounded-2xl glass-card">
                            <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Direct Owner
                            </p>
                            <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-1">
                              {status.summary.owner_count} / {status.summary.total}
                            </p>
                          </div>
                        </div>
                      )}

                      {rawResults.length > 0 && (
                        <FilterBar
                          filters={uiFilters}
                          onChange={(next) => {
                            setUiFilters(next);
                            setSelectedMapIdx(null);
                            setHoveredIdx(null);
                          }}
                          onReset={() => {
                            setUiFilters(DEFAULT_UI_FILTERS);
                            setSelectedMapIdx(null);
                            setHoveredIdx(null);
                          }}
                          availableAmenities={availableAmenities}
                          rentBounds={rentBounds}
                          viewMode={viewMode}
                          onViewModeChange={setViewMode}
                          totalCount={rawResults.length}
                          filteredCount={filteredResults.length}
                        />
                      )}
                    </>
                  )}

                  {/* Interactive Map + Property Cards Split / Map / Grid */}
                  {!status?.results ? (
                    <div className="space-y-4">
                      <div className="h-[320px] sm:h-[440px]">
                        <PropertyMap
                          center={mapCenter}
                          radiusKm={radiusKm}
                          properties={[]}
                          hoveredIndex={null}
                          selectedIndex={null}
                          onSelectProperty={() => {}}
                          onOpenDetail={setSelectedProperty}
                          onMapPickLocation={handleMapPickLocation}
                          onRadiusChange={(km) => {
                            setRadiusKm(km);
                            setAreaDirty(true);
                          }}
                          onSearchThisArea={() => executeSearch(mapCenter)}
                          areaDirty={true}
                          isSearching={isSearching}
                          appTheme={appTheme}
                        />
                      </div>
                      <div className="p-4 rounded-2xl glass border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          Click or drag the blue pin on the map to target any neighborhood, adjust the radius, and hit{' '}
                          <strong className="text-slate-900 dark:text-white">Search This Area</strong>.
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowAiModal(true)}
                          className="px-3.5 py-2 rounded-xl bg-purple-600/15 hover:bg-purple-600/25 border border-purple-500/30 text-purple-700 dark:text-purple-200 text-xs font-semibold flex items-center gap-2 transition-colors"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          Manage Free AI Keys
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={`grid gap-5 ${
                        viewMode === 'split'
                          ? 'grid-cols-1 lg:grid-cols-12 items-start'
                          : 'grid-cols-1'
                      }`}
                    >
                      {viewMode !== 'grid' && (
                        <div
                          className={
                            viewMode === 'split'
                              ? 'lg:col-span-6 lg:sticky lg:top-20 h-[310px] sm:h-[420px] lg:h-[620px]'
                              : 'h-[360px] sm:h-[540px]'
                          }
                        >
                          <PropertyMap
                            center={mapCenter}
                            radiusKm={radiusKm}
                            properties={filteredResults}
                            hoveredIndex={hoveredIdx}
                            selectedIndex={selectedMapIdx}
                            onSelectProperty={handleSelectPin}
                            onOpenDetail={setSelectedProperty}
                            onMapPickLocation={handleMapPickLocation}
                            onRadiusChange={(km) => {
                              setRadiusKm(km);
                              setAreaDirty(true);
                              setUiFilters((prev) => ({ ...prev, maxDistanceKm: km }));
                              setSelectedMapIdx(null);
                              setHoveredIdx(null);
                            }}
                            onSearchThisArea={() => executeSearch(mapCenter)}
                            areaDirty={areaDirty}
                            isSearching={isSearching}
                            appTheme={appTheme}
                          />
                        </div>
                      )}

                      {viewMode !== 'map' && (
                        <div className={viewMode === 'split' ? 'lg:col-span-6' : ''}>
                          {filteredResults.length === 0 ? (
                            <div className="p-10 sm:p-14 glass rounded-3xl text-center space-y-3 border border-slate-200 dark:border-white/10">
                              <h4 className="text-lg font-semibold text-slate-900 dark:text-white">No matching rentals found</h4>
                              <p className="text-sm text-slate-600 dark:text-slate-400">
                                Try widening the search radius on the map, clearing UI filters, or expanding your budget.
                              </p>
                            </div>
                          ) : (
                            <div
                              className={`grid gap-4 ${
                                viewMode === 'split' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
                              }`}
                            >
                              {filteredResults.map((prop, idx) => {
                                const isSelected = idx === selectedMapIdx || idx === hoveredIdx;
                                const isSaved = shortlistKeys.has(getPropertyKey(prop));
                                return (
                                  <div
                                    key={idx}
                                    ref={(el) => {
                                      cardRefs.current[idx] = el;
                                    }}
                                    onMouseEnter={() => setHoveredIdx(idx)}
                                    onMouseLeave={() => setHoveredIdx(null)}
                                    className={`p-4 sm:p-5 rounded-3xl glass-card flex flex-col justify-between gap-3.5 group transition-all ${
                                      isSelected
                                        ? 'border-purple-500/60 ring-2 ring-purple-500/20 bg-blue-50/40 dark:bg-slate-900/75'
                                        : ''
                                    }`}
                                  >
                                    <div>
                                      <div className="flex justify-between items-start gap-2 mb-2.5">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <div className="p-1.5 rounded-xl bg-blue-500/10 border border-blue-500/20">
                                            <Building className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                          </div>
                                          <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                                            {prop.source}
                                          </span>
                                          {typeof prop.distance_km === 'number' && (
                                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-300 font-medium flex items-center gap-1">
                                              <Navigation className="w-2.5 h-2.5" /> {prop.distance_km} km
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                          <span className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                                            {prop.rent}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => toggleShortlist(prop)}
                                            aria-label={isSaved ? 'Remove from shortlist' : 'Save to shortlist'}
                                            className={`p-1.5 rounded-xl border transition-colors ${
                                              isSaved
                                                ? 'bg-purple-600/20 border-purple-500/50 text-purple-700 dark:text-purple-200'
                                                : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                            }`}
                                          >
                                            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                                          </button>
                                        </div>
                                      </div>

                                      <h4
                                        onClick={() => setSelectedProperty(prop)}
                                        className="font-bold text-base text-slate-900 dark:text-white mb-1 line-clamp-2 cursor-pointer group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors"
                                      >
                                        {prop.name}
                                      </h4>

                                      <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 text-xs">
                                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                        <span className="line-clamp-1">{prop.location}</span>
                                      </div>

                                      {prop.nearby_pois && prop.nearby_pois.length > 0 && (
                                        <div className="flex items-center gap-1.5 text-[11px] text-blue-700 dark:text-blue-300/90 mt-1">
                                          <TrainFront className="w-3 h-3 shrink-0" />
                                          <span className="truncate">
                                            Nearest {prop.nearby_pois[0].category}: {prop.nearby_pois[0].name} (
                                            {prop.nearby_pois[0].distance_km} km)
                                          </span>
                                        </div>
                                      )}

                                      {prop.ai_summary && (
                                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mt-2">{prop.ai_summary}</p>
                                      )}

                                      <div className="grid grid-cols-3 gap-2 mt-3.5">
                                        <div className="text-xs bg-slate-100 dark:bg-white/5 py-1.5 px-2 rounded-xl border border-slate-200 dark:border-white/5 text-center">
                                          <span className="text-slate-500 block text-[10px]">Beds</span>
                                          <span className="font-semibold text-slate-800 dark:text-slate-200">{prop.beds || 'N/A'}</span>
                                        </div>
                                        <div className="text-xs bg-slate-100 dark:bg-white/5 py-1.5 px-2 rounded-xl border border-slate-200 dark:border-white/5 text-center">
                                          <span className="text-slate-500 block text-[10px]">Area</span>
                                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                                            {prop.area_sqft || 'N/A'}
                                          </span>
                                        </div>
                                        <div className="text-xs bg-slate-100 dark:bg-white/5 py-1.5 px-2 rounded-xl border border-slate-200 dark:border-white/5 text-center">
                                          <span className="text-slate-500 block text-[10px]">Furnish</span>
                                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">
                                            {prop.furnishing || 'N/A'}
                                          </span>
                                        </div>
                                      </div>

                                      {prop.amenities && prop.amenities.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 mt-3">
                                          {prop.amenities.slice(0, 4).map((am, aIdx) => (
                                            <span
                                              key={aIdx}
                                              className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/5"
                                            >
                                              {am}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </div>

                                    <div className="flex justify-between items-center pt-3 border-t border-slate-200/80 dark:border-white/5">
                                      <div className="flex items-center gap-2">
                                        {prop.listed_by && prop.listed_by !== 'N/A' && (
                                          <span
                                            className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold ${
                                              prop.listed_by === 'By Owner'
                                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                : 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
                                            }`}
                                          >
                                            {prop.listed_by}
                                          </span>
                                        )}
                                        {typeof prop.lat === 'number' && viewMode === 'split' && (
                                          <button
                                            type="button"
                                            onClick={() => handleSelectPin(idx)}
                                            className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-300 transition-colors"
                                          >
                                            Locate on map
                                          </button>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-3">
                                        {prop.link && (
                                          <a
                                            href={prop.link}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-300 transition-colors flex items-center gap-1 text-xs"
                                          >
                                            Source <ExternalLink className="w-3 h-3" />
                                          </a>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => setSelectedProperty(prop)}
                                          className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-white transition-colors flex items-center gap-1 text-xs font-semibold"
                                        >
                                          View details
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="max-w-[1440px] w-full mx-auto px-4 md:px-6 lg:px-8 py-6 border-t border-slate-200 dark:border-white/5 text-slate-500 text-xs flex flex-col sm:flex-row items-center justify-between gap-2">
        <p>RentalAgent.ai — SaaS Rental Discovery &amp; Analytics. Always verify properties before payment.</p>
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" onClick={() => navigatePublicPage('privacy')} className="hover:text-blue-600 dark:hover:text-white">
            Privacy Policy
          </button>
          <button type="button" onClick={() => navigatePublicPage('terms')} className="hover:text-blue-600 dark:hover:text-white">
            Terms of Service
          </button>
          <button type="button" onClick={() => navigatePublicPage('pricing')} className="hover:text-blue-600 dark:hover:text-white">
            Pricing
          </button>
          <button type="button" onClick={() => navigatePublicPage('about')} className="hover:text-blue-600 dark:hover:text-white">
            About
          </button>
          <button type="button" onClick={() => navigatePublicPage('contact')} className="hover:text-blue-600 dark:hover:text-white">
            Contact
          </button>
        </div>
      </footer>

      <AiSettingsModal
        isOpen={showAiModal}
        onClose={() => setShowAiModal(false)}
        apiBase={API_BASE}
        config={aiConfig}
        onConfigUpdated={(next) => setAiConfig(next)}
      />

      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        apiBase={API_BASE}
        initialMode={authModalMode}
        onAuthSuccess={handleAuthSuccess}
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
