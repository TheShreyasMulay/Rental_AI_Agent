import React from 'react';
import { Bookmark, ExternalLink, MapPin, Trash2, ArrowRight, Building } from 'lucide-react';
import { Property } from '../types';

interface Props {
  items: Property[];
  onRemove: (prop: Property) => void;
  onClearAll: () => void;
  onOpenDetail: (prop: Property) => void;
  onExploreMap: () => void;
}

export const ShortlistView: React.FC<Props> = ({
  items,
  onRemove,
  onClearAll,
  onOpenDetail,
  onExploreMap,
}) => {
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

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6 rounded-3xl glass border border-white/10">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-purple-300">
            <Bookmark className="w-4 h-4" /> Saved Shortlist
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white mt-1">
            {items.length} Shortlisted {items.length === 1 ? 'Property' : 'Properties'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Bookmark listings from the map or cards to compare rent, area, and owner details side by side.
          </p>
        </div>
        {items.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold transition-colors"
            >
              Export Shortlist CSV
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-semibold"
            >
              Clear All
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="p-12 rounded-3xl glass border border-dashed border-white/15 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-purple-500/15 flex items-center justify-center">
            <Bookmark className="w-7 h-7 text-purple-300" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-white">Your shortlist is empty</h3>
            <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
              Tap the bookmark icon on any rental card to save it here for quick comparison across neighborhoods.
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
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {items.map((prop, idx) => (
            <div key={idx} className="p-5 rounded-3xl glass-card flex flex-col justify-between gap-4 border border-white/10">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-xl bg-blue-500/10 border border-blue-500/20">
                      <Building className="w-4 h-4 text-blue-400" />
                    </div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-400">
                      {prop.source}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemove(prop)}
                    aria-label="Remove from shortlist"
                    className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <p className="text-xl font-extrabold text-white">{prop.rent}</p>
                  <h4
                    onClick={() => onOpenDetail(prop)}
                    className="font-bold text-sm text-slate-100 mt-1 line-clamp-2 cursor-pointer hover:text-blue-400"
                  >
                    {prop.name}
                  </h4>
                  <p className="text-xs text-slate-400 flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{prop.location}</span>
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="bg-white/5 rounded-xl py-1.5 px-2">
                    <span className="text-[10px] text-slate-500 block">Beds</span>
                    <span className="font-semibold text-white">{prop.beds || 'N/A'}</span>
                  </div>
                  <div className="bg-white/5 rounded-xl py-1.5 px-2">
                    <span className="text-[10px] text-slate-500 block">Area</span>
                    <span className="font-semibold text-white truncate block">{prop.area_sqft || 'N/A'}</span>
                  </div>
                  <div className="bg-white/5 rounded-xl py-1.5 px-2">
                    <span className="text-[10px] text-slate-500 block">Furnish</span>
                    <span className="font-semibold text-white truncate block">{prop.furnishing || 'N/A'}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-white/5">
                <span className="text-[11px] font-semibold text-emerald-300">{prop.listed_by || 'Listing'}</span>
                <div className="flex items-center gap-3">
                  {prop.link && (
                    <a
                      href={prop.link}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-slate-400 hover:text-blue-300 flex items-center gap-1"
                    >
                      Source <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenDetail(prop)}
                    className="text-xs font-semibold text-blue-400 hover:text-white flex items-center gap-1"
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
