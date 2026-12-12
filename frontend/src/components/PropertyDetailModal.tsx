import React, { useEffect } from 'react';
import {
  Building2,
  Calendar,
  ExternalLink,
  Layers,
  MapPin,
  Maximize2,
  Navigation,
  Sofa,
  Sparkles,
  TrainFront,
  UserCheck,
  X,
} from 'lucide-react';
import { Property } from '../types';

interface Props {
  property: Property | null;
  onClose: () => void;
}

export const PropertyDetailModal: React.FC<Props> = ({ property, onClose }) => {
  useEffect(() => {
    if (!property) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prev?.focus?.();
    };
  }, [property, onClose]);

  if (!property) return null;

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/65 dark:bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="property-detail-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-white/10 flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] uppercase tracking-widest font-bold px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-700 dark:text-blue-300">
                {property.source}
              </span>
              {property.listed_by && property.listed_by !== 'N/A' && (
                <span
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                    property.listed_by === 'By Owner'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
                  }`}
                >
                  {property.listed_by}
                </span>
              )}
              {property.posted_date && (
                <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> {property.posted_date}
                </span>
              )}
            </div>
            <h2 id="property-detail-title" className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white pt-1">
              {property.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close property details modal"
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-6 flex-1 min-h-0 overflow-y-auto">
          {/* Price + Location */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">Monthly Rent</p>
              <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">{property.rent}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">Location</p>
              <p className="text-sm font-semibold text-blue-700 dark:text-blue-300 flex items-center sm:justify-end gap-1">
                <MapPin className="w-4 h-4 shrink-0" />
                {property.location}
              </p>
              {typeof property.distance_km === 'number' && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {property.distance_km} km from search center
                  {property.coord_precision === 'society'
                    ? ' (Society pin)'
                    : property.coord_precision === 'neighborhood'
                    ? ' (Approx. area)'
                    : ''}
                </p>
              )}
            </div>
          </div>

          {/* Specs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-white/5">
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" /> Beds / BHK
              </p>
              <p className="text-base font-bold text-slate-900 dark:text-white mt-1">{property.beds || 'N/A'}</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-white/5">
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" /> Bathrooms
              </p>
              <p className="text-base font-bold text-slate-900 dark:text-white mt-1">{property.baths || 'N/A'}</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-white/5">
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Maximize2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Area
              </p>
              <p className="text-base font-bold text-slate-900 dark:text-white mt-1">{property.area_sqft || 'N/A'}</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-white/5">
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Sofa className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" /> Furnishing
              </p>
              <p className="text-base font-bold text-slate-900 dark:text-white mt-1">{property.furnishing || 'N/A'}</p>
            </div>
          </div>

          {/* Address */}
          {property.address && (
            <div className="space-y-1.5">
              <h3 className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400">
                Address &amp; Society
              </h3>
              <p className="text-sm text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-white/[0.03] p-3.5 rounded-xl border border-slate-200 dark:border-white/5">
                {property.address}
              </p>
            </div>
          )}

          {/* AI Summary */}
          {property.ai_summary && (
            <div className="space-y-1.5">
              <h3 className="text-xs uppercase tracking-widest font-semibold text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> AI Summary
              </h3>
              <p className="text-sm text-slate-800 dark:text-slate-200 bg-purple-500/10 p-3.5 rounded-xl border border-purple-500/20">
                {property.ai_summary}
              </p>
            </div>
          )}

          {/* Nearby Transit & Landmarks */}
          {property.nearby_pois && property.nearby_pois.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs uppercase tracking-widest font-semibold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                <TrainFront className="w-3.5 h-3.5" /> Nearby Transit &amp; Hubs
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {property.nearby_pois.map((poi, idx) => (
                  <div
                    key={idx}
                    className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                        {poi.category}
                      </span>
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate block">{poi.name}</span>
                    </div>
                    <span className="text-blue-700 dark:text-blue-300 font-mono font-semibold shrink-0 flex items-center gap-1">
                      <Navigation className="w-3 h-3" /> {poi.distance_km} km
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Amenities */}
          <div className="space-y-2">
            <h3 className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400">
              Amenities &amp; Highlights
            </h3>
            {property.amenities && property.amenities.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {property.amenities.map((am, i) => (
                  <span
                    key={i}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    {am}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No extra amenities listed.</p>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60 shrink-0">
          <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            Verify details directly on source before booking.
          </span>
          <div className="flex gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-200/70 dark:bg-white/5 hover:bg-slate-300/70 dark:hover:bg-white/10 text-sm font-medium text-slate-800 dark:text-slate-300"
            >
              Close
            </button>
            {property.link && (
              <a
                href={property.link}
                target="_blank"
                rel="noreferrer"
                className="px-5 py-2.5 rounded-xl premium-gradient text-sm font-bold text-white flex items-center gap-2 hover:opacity-90"
              >
                Open Listing <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
