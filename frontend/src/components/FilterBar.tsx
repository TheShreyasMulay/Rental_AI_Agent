import React from 'react';
import {
  ArrowUpDown,
  LayoutGrid,
  Map as MapIcon,
  Columns2,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';

export interface UIFilterState {
  text: string;
  listedBy: 'all' | 'owner' | 'agent';
  bhk: string;
  propertyType: string;
  furnishing: string;
  maxRent: number | null;
  maxDistanceKm: number | null;
  amenities: string[];
  sortBy: 'default' | 'distance_asc' | 'rent_asc' | 'rent_desc';
}

interface Props {
  filters: UIFilterState;
  onChange: (next: UIFilterState) => void;
  onReset: () => void;
  availableAmenities: string[];
  rentBounds: { min: number; max: number; currency: string };
  viewMode: 'split' | 'map' | 'grid';
  onViewModeChange: (mode: 'split' | 'map' | 'grid') => void;
  totalCount: number;
  filteredCount: number;
}

export const FilterBar: React.FC<Props> = ({
  filters,
  onChange,
  onReset,
  availableAmenities,
  rentBounds,
  viewMode,
  onViewModeChange,
  totalCount,
  filteredCount,
}) => {
  const activeCount =
    (filters.text ? 1 : 0) +
    (filters.listedBy !== 'all' ? 1 : 0) +
    (filters.bhk !== 'Any' ? 1 : 0) +
    (filters.propertyType !== 'Any' ? 1 : 0) +
    (filters.furnishing !== 'Any' ? 1 : 0) +
    (filters.maxRent !== null ? 1 : 0) +
    (filters.maxDistanceKm !== null ? 1 : 0) +
    filters.amenities.length;

  const toggleAmenity = (am: string) => {
    const exists = filters.amenities.includes(am);
    onChange({
      ...filters,
      amenities: exists ? filters.amenities.filter((x) => x !== am) : [...filters.amenities, am],
    });
  };

  return (
    <div className="p-3.5 sm:p-4 rounded-3xl glass-card border border-slate-200 dark:border-white/10 space-y-3.5">
      {/* Row 1: Search + View Mode + Sort */}
      <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 sm:items-center justify-between">
        <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.text}
            onChange={(e) => onChange({ ...filters, text: e.target.value })}
            placeholder="Filter results by locality, society, or keyword..."
            className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 rounded-xl py-2 pl-9 pr-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-blue-500/50"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
          {/* Sort */}
          <div className="relative flex items-center">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
            <select
              value={filters.sortBy}
              onChange={(e) => onChange({ ...filters, sortBy: e.target.value as UIFilterState['sortBy'] })}
              className="pl-8 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
            >
              <option value="default" className="bg-white dark:bg-slate-900">Sort: Relevance</option>
              <option value="distance_asc" className="bg-white dark:bg-slate-900">Distance: Closest</option>
              <option value="rent_asc" className="bg-white dark:bg-slate-900">Rent: Low → High</option>
              <option value="rent_desc" className="bg-white dark:bg-slate-900">Rent: High → Low</option>
            </select>
          </div>

          {/* View Mode Toggle */}
          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-950/70 p-1 border border-slate-200 dark:border-white/10 text-xs">
            <button
              type="button"
              onClick={() => onViewModeChange('split')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 font-medium transition-colors ${
                viewMode === 'split'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Split Map + List"
            >
              <Columns2 className="w-3.5 h-3.5" /> Split
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('map')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 font-medium transition-colors ${
                viewMode === 'map'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Full Map View"
            >
              <MapIcon className="w-3.5 h-3.5" /> Map
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('grid')}
              className={`px-2.5 py-1 rounded-lg flex items-center gap-1 font-medium transition-colors ${
                viewMode === 'grid'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Cards Grid"
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Grid
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Instant Facet Controls */}
      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 mr-1">
          <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" /> Filters:
        </span>

        {/* Listed By */}
        <div className="flex rounded-xl bg-slate-100 dark:bg-slate-950/60 p-0.5 border border-slate-200 dark:border-white/10 text-[11px] shrink-0">
          {(['all', 'owner', 'agent'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => onChange({ ...filters, listedBy: opt })}
              className={`px-2.5 py-1 rounded-lg capitalize font-medium whitespace-nowrap transition-colors ${
                filters.listedBy === opt
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt === 'all' ? 'All Sellers' : opt === 'owner' ? 'By Owner' : 'By Agent'}
            </button>
          ))}
        </div>

        {/* BHK */}
        <select
          value={filters.bhk}
          onChange={(e) => onChange({ ...filters, bhk: e.target.value })}
          className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none"
        >
          <option value="Any" className="bg-white dark:bg-slate-900">BHK: Any</option>
          <option value="1" className="bg-white dark:bg-slate-900">1 BHK</option>
          <option value="2" className="bg-white dark:bg-slate-900">2 BHK</option>
          <option value="3" className="bg-white dark:bg-slate-900">3 BHK</option>
          <option value="4+" className="bg-white dark:bg-slate-900">4+ BHK</option>
        </select>

        {/* Property Type */}
        <select
          value={filters.propertyType}
          onChange={(e) => onChange({ ...filters, propertyType: e.target.value })}
          className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none"
        >
          <option value="Any" className="bg-white dark:bg-slate-900">Type: Any</option>
          <option value="Apartment" className="bg-white dark:bg-slate-900">Apartment</option>
          <option value="Independent House" className="bg-white dark:bg-slate-900">House / Villa</option>
          <option value="PG / Studio" className="bg-white dark:bg-slate-900">PG / Studio</option>
        </select>

        {/* Furnishing */}
        <select
          value={filters.furnishing}
          onChange={(e) => onChange({ ...filters, furnishing: e.target.value })}
          className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none"
        >
          <option value="Any" className="bg-white dark:bg-slate-900">Furnishing: Any</option>
          <option value="Furnished" className="bg-white dark:bg-slate-900">Furnished</option>
          <option value="Semi-Furnished" className="bg-white dark:bg-slate-900">Semi-Furnished</option>
          <option value="Unfurnished" className="bg-white dark:bg-slate-900">Unfurnished</option>
        </select>

        {/* Distance cap */}
        <select
          value={filters.maxDistanceKm === null ? 'any' : String(filters.maxDistanceKm)}
          onChange={(e) =>
            onChange({
              ...filters,
              maxDistanceKm: e.target.value === 'any' ? null : Number(e.target.value),
            })
          }
          className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none"
        >
          <option value="any" className="bg-white dark:bg-slate-900">Distance: Any</option>
          <option value="2" className="bg-white dark:bg-slate-900">Within 2 km</option>
          <option value="5" className="bg-white dark:bg-slate-900">Within 5 km</option>
          <option value="10" className="bg-white dark:bg-slate-900">Within 10 km</option>
          <option value="20" className="bg-white dark:bg-slate-900">Within 20 km</option>
        </select>

        {/* Interactive Max Rent Slider */}
        {rentBounds.max > rentBounds.min && (
          <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10">
            <span className="text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Max:{' '}
              <strong className="text-emerald-700 dark:text-emerald-300">
                {filters.maxRent !== null
                  ? `${rentBounds.currency}${filters.maxRent.toLocaleString()}`
                  : 'All'}
              </strong>
            </span>
            <input
              type="range"
              min={rentBounds.min}
              max={rentBounds.max}
              step={Math.max(Math.round((rentBounds.max - rentBounds.min) / 20), 100)}
              value={filters.maxRent ?? rentBounds.max}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChange({ ...filters, maxRent: v >= rentBounds.max ? null : v });
              }}
              className="w-24 accent-emerald-500 cursor-pointer"
            />
          </div>
        )}

        {activeCount > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="ml-auto px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-[11px] font-semibold flex items-center gap-1 transition-colors"
          >
            <RotateCcw className="w-3 h-3" /> Reset ({activeCount})
          </button>
        )}
      </div>

      {/* Row 3: Amenity Chips + Match Count */}
      {availableAmenities.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200 dark:border-white/5">
          <div className="flex flex-wrap gap-1.5 items-center">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 mr-1 whitespace-nowrap">Amenities:</span>
            {availableAmenities.map((am) => {
              const active = filters.amenities.includes(am);
              return (
                <button
                  key={am}
                  type="button"
                  onClick={() => toggleAmenity(am)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-purple-600/20 border-purple-500/50 text-purple-700 dark:text-purple-200'
                      : 'bg-slate-100 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/10'
                  }`}
                >
                  {am}
                </button>
              );
            })}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Showing <strong className="text-slate-900 dark:text-white">{filteredCount}</strong> of {totalCount}
          </span>
        </div>
      )}
    </div>
  );
};
