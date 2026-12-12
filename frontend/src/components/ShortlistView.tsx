import React, { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Building,
  Columns2,
  ExternalLink,
  LayoutGrid,
  MapPin,
  Trash2,
} from 'lucide-react';
import { Property } from '../types';

interface Props {
  items: Property[];
  onRemove: (prop: Property) => void;
  onClearAll: () => void;
  onOpenDetail: (prop: Property) => void;
  onExploreMap: () => void;
}

const calcPricePerSqft = (prop: Property): string => {
  if (!prop.rent_value || !prop.area_sqft) return '—';
  const m = prop.area_sqft.replace(/,/g, '').match(/(\d+)/);
  if (!m) return '—';
  const sqft = parseInt(m[1], 10);
  if (!sqft || sqft < 100) return '—';
  const sym = (prop.rent || '').match(/[₹$£€]/)?.[0] || '₹';
  return `${sym}${Math.round(prop.rent_value / sqft)}/sqft`;
};

export const ShortlistView: React.FC<Props> = ({
  items,
  onRemove,
  onClearAll,
  onOpenDetail,
  onExploreMap,
}) => {
  const [compareMode, setCompareMode] = useState<'cards' | 'compare'>('cards');

  const exportCsv = () => {
    if (!items.length) return;
    const headers = ['Name', 'Rent', 'Location', 'Beds', 'Area', 'Furnishing', 'Listed By', 'Source', 'Link'];
    const sanitize = (v: unknown) => {
      let s = String(v ?? '').replace(/"/g, '""');
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return `"${s}"`;
    };
    const rows = items.map((p) =>
      [p.name, p.rent, p.location, p.beds, p.area_sqft, p.furnishing, p.listed_by, p.source, p.link]
        .map(sanitize)
        .join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shortlisted_rentals.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const compareItems = items.slice(0, 4);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6 rounded-3xl glass border border-slate-200 dark:border-white/10">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-purple-700 dark:text-purple-300">
            <Bookmark className="w-4 h-4" /> Saved Shortlist
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {items.length} Shortlisted {items.length === 1 ? 'Property' : 'Properties'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Bookmark listings from the map or cards to compare rent, area, rent/sqft, and nearby hubs side by side.
          </p>
        </div>
        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl bg-slate-100 dark:bg-slate-950/70 p-1 border border-slate-200 dark:border-white/10 text-xs">
              <button
                type="button"
                onClick={() => setCompareMode('cards')}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-semibold whitespace-nowrap ${
                  compareMode === 'cards'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" /> Cards
              </button>
              <button
                type="button"
                onClick={() => setCompareMode('compare')}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-semibold whitespace-nowrap ${
                  compareMode === 'compare'
                    ? 'bg-purple-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" /> Compare ({compareItems.length})
              </button>
            </div>
            <button
              type="button"
              onClick={exportCsv}
              className="px-4 py-2 rounded-xl bg-emerald-600 dark:bg-emerald-500 hover:bg-emerald-700 dark:hover:bg-emerald-600 text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-semibold whitespace-nowrap"
            >
              Clear All
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="p-10 sm:p-12 rounded-3xl glass border border-dashed border-slate-300 dark:border-white/15 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-500/15 flex items-center justify-center">
            <Bookmark className="w-7 h-7 text-purple-600 dark:text-purple-300" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Your shortlist is empty</h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Tap the bookmark icon on any rental card to save it here for side-by-side comparison.
            </p>
          </div>
          <button
            type="button"
            onClick={onExploreMap}
            className="px-5 py-2.5 rounded-xl premium-gradient text-white text-xs sm:text-sm font-bold"
          >
            Browse Rentals on Map
          </button>
        </div>
      ) : compareMode === 'compare' ? (
        <div className="rounded-3xl glass border border-slate-200 dark:border-white/10 overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-slate-950/60">
                <th className="p-3.5 sm:p-4 text-slate-500 dark:text-slate-400 uppercase tracking-wider font-semibold w-36 sm:w-40 sticky left-0 bg-slate-100 dark:bg-[#0b1120] z-10">
                  Metric
                </th>
                {compareItems.map((prop, i) => (
                  <th key={i} className="p-3.5 sm:p-4 text-slate-900 dark:text-white font-bold align-top min-w-[180px] sm:min-w-[200px]">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(prop)}
                        className="text-left hover:text-blue-600 dark:hover:text-blue-400 line-clamp-2"
                      >
                        {prop.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemove(prop)}
                        aria-label="Remove from shortlist"
                        className="p-1 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-500 dark:hover:text-rose-300 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
              <tr>
                <td className="p-3.5 text-slate-600 dark:text-slate-400 font-semibold sticky left-0 bg-white dark:bg-[#0f172a] z-10">Monthly Rent</td>
                {compareItems.map((p, i) => (
                  <td key={i} className="p-3.5 text-base font-extrabold text-emerald-700 dark:text-emerald-300">{p.rent}</td>
                ))}
              </tr>
              <tr>
                <td className="p-3.5 text-slate-600 dark:text-slate-400 font-semibold sticky left-0 bg-white dark:bg-[#0f172a] z-10">Est. Rate / SqFt</td>
                {compareItems.map((p, i) => (
                  <td key={i} className="p-3.5 font-mono text-slate-800 dark:text-slate-200">{calcPricePerSqft(p)}</td>
                ))}
              </tr>
              <tr>
                <td className="p-3.5 text-slate-600 dark:text-slate-400 font-semibold sticky left-0 bg-white dark:bg-[#0f172a] z-10">Location</td>
                {compareItems.map((p, i) => (
                  <td key={i} className="p-3.5 text-slate-800 dark:text-slate-200">{p.location}</td>
                ))}
              </tr>
              <tr>
                <td className="p-3.5 text-slate-600 dark:text-slate-400 font-semibold sticky left-0 bg-white dark:bg-[#0f172a] z-10">Distance from Pin</td>
                {compareItems.map((p, i) => (
                  <td key={i} className="p-3.5 text-blue-600 dark:text-blue-300 font-mono">
                    {typeof p.distance_km === 'number' ? `${p.distance_km} km` : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3.5 text-slate-600 dark:text-slate-400 font-semibold sticky left-0 bg-white dark:bg-[#0f172a] z-10">Beds / Baths</td>
                {compareItems.map((p, i) => (
                  <td key={i} className="p-3.5 text-slate-800 dark:text-slate-200">{p.beds || 'N/A'} BHK / {p.baths || 'N/A'} Bath</td>
                ))}
              </tr>
              <tr>
                <td className="p-3.5 text-slate-600 dark:text-slate-400 font-semibold sticky left-0 bg-white dark:bg-[#0f172a] z-10">Area</td>
                {compareItems.map((p, i) => (
                  <td key={i} className="p-3.5 text-slate-800 dark:text-slate-200">{p.area_sqft || 'N/A'}</td>
                ))}
              </tr>
              <tr>
                <td className="p-3.5 text-slate-600 dark:text-slate-400 font-semibold sticky left-0 bg-white dark:bg-[#0f172a] z-10">Furnishing</td>
                {compareItems.map((p, i) => (
                  <td key={i} className="p-3.5 text-slate-800 dark:text-slate-200">{p.furnishing || 'N/A'}</td>
                ))}
              </tr>
              <tr>
                <td className="p-3.5 text-slate-600 dark:text-slate-400 font-semibold sticky left-0 bg-white dark:bg-[#0f172a] z-10">Listed By</td>
                {compareItems.map((p, i) => (
                  <td key={i} className="p-3.5 text-emerald-700 dark:text-emerald-300 font-semibold">{p.listed_by || 'N/A'}</td>
                ))}
              </tr>
              <tr>
                <td className="p-3.5 text-slate-600 dark:text-slate-400 font-semibold sticky left-0 bg-white dark:bg-[#0f172a] z-10">Nearest Hub</td>
                {compareItems.map((p, i) => (
                  <td key={i} className="p-3.5 text-slate-700 dark:text-slate-300">
                    {p.nearby_pois?.[0]
                      ? `${p.nearby_pois[0].name} (${p.nearby_pois[0].distance_km} km)`
                      : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3.5 text-slate-600 dark:text-slate-400 font-semibold sticky left-0 bg-white dark:bg-[#0f172a] z-10">Amenities</td>
                {compareItems.map((p, i) => (
                  <td key={i} className="p-3.5 text-slate-700 dark:text-slate-300">
                    {(p.amenities || []).slice(0, 4).join(', ') || '—'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((prop, idx) => (
            <div key={idx} className="p-5 rounded-3xl glass-card flex flex-col justify-between gap-4 border border-slate-200 dark:border-white/10">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-xl bg-blue-500/10 border border-blue-500/20">
                      <Building className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    </div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                      {prop.source}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemove(prop)}
                    aria-label="Remove from shortlist"
                    className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-500 dark:hover:text-rose-300 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <p className="text-xl font-extrabold text-slate-900 dark:text-white">{prop.rent}</p>
                  <h4
                    onClick={() => onOpenDetail(prop)}
                    className="font-bold text-sm text-slate-900 dark:text-slate-100 mt-1 line-clamp-2 cursor-pointer hover:text-blue-600 dark:hover:text-blue-400"
                  >
                    {prop.name}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{prop.location}</span>
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-slate-100 dark:bg-white/5 rounded-xl py-1.5 px-2">
                    <span className="text-[10px] text-slate-500 block">Beds</span>
                    <span className="font-semibold text-slate-900 dark:text-white">{prop.beds || 'N/A'}</span>
                  </div>
                  <div className="bg-slate-100 dark:bg-white/5 rounded-xl py-1.5 px-2">
                    <span className="text-[10px] text-slate-500 block">Area</span>
                    <span className="font-semibold text-slate-900 dark:text-white truncate block">{prop.area_sqft || 'N/A'}</span>
                  </div>
                  <div className="bg-slate-100 dark:bg-white/5 rounded-xl py-1.5 px-2">
                    <span className="text-[10px] text-slate-500 block">Furnish</span>
                    <span className="font-semibold text-slate-900 dark:text-white truncate block">{prop.furnishing || 'N/A'}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-white/5">
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">{prop.listed_by || 'Listing'}</span>
                <div className="flex items-center gap-3">
                  {prop.link && (
                    <a
                      href={prop.link}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-300 flex items-center gap-1"
                    >
                      Source <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenDetail(prop)}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-white flex items-center gap-1"
                  >
                    Details <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
