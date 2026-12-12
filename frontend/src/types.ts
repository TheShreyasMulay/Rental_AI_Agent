export interface NearbyPOI {
  category: string;
  name: string;
  distance_km: number;
}

export interface Property {
  name: string;
  rent: string;
  rent_value?: number | null;
  location: string;
  address: string;
  society?: string;
  beds: string;
  baths: string;
  area_sqft?: string;
  furnishing?: string;
  amenities: string[];
  listed_by: string;
  property_type?: string;
  posted_date?: string;
  source: string;
  link?: string;
  ai_summary?: string;
  lat?: number | null;
  lng?: number | null;
  coord_precision?: 'exact' | 'society' | 'neighborhood';
  distance_km?: number | null;
  nearby_pois?: NearbyPOI[];
}

export interface MapCenter {
  lat: number | null;
  lng: number | null;
  radius_km?: number | null;
}

export interface GeocodeResult {
  display_name: string;
  short_name: string;
  lat: number;
  lng: number;
}

export interface JobSummaryStats {
  total: number;
  currency: string;
  avg_rent: number | null;
  median_rent: number | null;
  min_rent: number | null;
  max_rent: number | null;
  owner_count: number;
  agent_count: number;
}

export interface JobStatus {
  id: string;
  status: 'pending' | 'scraping' | 'processing_ai' | 'generating_excel' | 'completed' | 'failed';
  progress_pct?: number;
  created_at?: string;
  is_cached?: boolean;
  cached_at?: string;
  map_center?: MapCenter;
  query?: {
    location?: string;
    min_price?: number;
    max_price?: number;
    bhk?: string;
    property_type?: string;
    furnishing?: string;
    sources?: string[];
    center_lat?: number | null;
    center_lng?: number | null;
    radius_km?: number | null;
  };
  logs?: string[];
  source_stats?: Record<string, number>;
  ai_provider_used?: string;
  ai_model_used?: string;
  results?: Property[];
  summary?: JobSummaryStats;
  download_url?: string;
  csv_url?: string;
  error?: string;
}

export interface JobHistoryItem {
  id: string;
  status: string;
  created_at: string;
  query: {
    location?: string;
    min_price?: number;
    max_price?: number;
    bhk?: string;
  };
  count: number;
  ai_provider_used?: string;
  download_url?: string;
}

export interface AIProviderInfo {
  id: string;
  name: string;
  env_var: string;
  configured: boolean;
  masked_key: string;
  signup_url: string;
  free_tier: string;
  default_model: string;
  notes: string;
}

export interface AIConfigResponse {
  active_provider: string;
  providers: AIProviderInfo[];
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  created_at?: string;
}
