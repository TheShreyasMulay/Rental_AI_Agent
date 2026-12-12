import React, { useMemo } from 'react';
import {
  BarChart3,
  Building2,
  Download,
  History,
  MapPin,
  Sparkles,
  TrendingUp,
  UserCheck,
  Bookmark,
  ArrowUpRight,
} from 'lucide-react';
import { JobHistoryItem, JobStatus, Property } from '../types';

interface Props {
  status: JobStatus | null;
  results: Property[];
  history: JobHistoryItem[];
  shortlistCount: number;
  apiBase: string;
  clientId: string;
  onLoadJob: (id: string) => void;
  onOpenMap: () => void;
  onOpenDetail: (prop: Property) => void;
  onDownload?: (url: string, filename: string) => void;
}

export const AnalyticsDashboard: React.FC<Props> = ({
  status,
  results,
  history,
  shortlistCount,
  apiBase,
  clientId,
  onLoadJob,
  onOpenMap,
  onOpenDetail,
  onDownload,
}) => {
  const currency = status?.summary?.currency || '₹';

  const localityStats = useMemo(() => {
    const groups = new Map<string, { rents: number[]; count: number }>();
    results.forEach((p) => {
      const loc = (p.location || 'Other').split(',')[0].trim() || 'Other';
      const entry = groups.get(loc) || { rents: [], count: 0 };
      entry.count += 1;
      if (typeof p.rent_value === 'number' && p.rent_value > 0) {
        entry.rents.push(p.rent_value);
      }
      groups.set(loc, entry);
    });
    const list = [...groups.entries()]
      .map(([name, data]) => ({
        name,
        count: data.count,
        avgRent: data.rents.length ? Math.round(data.rents.reduce((a, b) => a + b, 0) / data.rents.length) : 0,
      }))
      .sort((a, b) => b.count - a.count || b.avgRent - a.avgRent)
      .slice(0, 7);
    const maxAvg = Math.max(...list.map((i) => i.avgRent), 1);
    return { list, maxAvg };
  }, [results]);

  const bhkBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    results.forEach((p) => {
      const label = p.beds && p.beds !== 'N/A' ? `${p.beds} BHK` : 'Other';
      counts.set(label, (counts.get(label) || 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [results]);

  const furnishingBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    results.forEach((p) => {
      const raw = (p.furnishing || 'N/A').trim();
      const label = raw === 'N/A' || !raw ? 'Unspecified' : raw;
      counts.set(label, (counts.get(label) || 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [results]);

  const sourceBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    results.forEach((p) => {
      counts.set(p.source || 'Web', (counts.get(p.source || 'Web') || 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [results]);

  const ownerPct = useMemo(() => {
    if (!results.length) return 0;
    const owners = results.filter((r) => r.listed_by === 'By Owner').length;
    return Math.round((owners / results.length) * 100);
  }, [results]);

  const bestValueDeals = useMemo(() => {
    return [...results]
      .filter((r) => typeof r.rent_value === 'number' && r.rent_value > 0)
      .sort((a, b) => (a.rent_value || 0) - (b.rent_value || 0))
      .slice(0, 4);
  }, [results]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6 rounded-3xl glass border border-slate-200 dark:border-white/10">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400">
            <BarChart3 className="w-4 h-4" /> Market Intelligence Dashboard
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {status?.query?.location ? `Rental Analytics — ${status.query.location}` : 'Workspace Overview'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Live rent distribution, locality benchmarks, owner ratio, and recent agent runs.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenMap}
          className="px-4 py-2.5 rounded-xl premium-gradient text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 shrink-0"
        >
          <MapPin className="w-4 h-4" /> Open Map Explorer
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl glass-card border border-slate-200 dark:border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">Active Listings</span>
            <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">{results.length}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {status?.query?.radius_km ? `Within ${status.query.radius_km} km radius` : 'Across selected area'}
          </p>
        </div>

        <div className="p-5 rounded-3xl glass-card border border-slate-200 dark:border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">Average Rent</span>
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
            {status?.summary?.avg_rent ? `${currency}${status.summary.avg_rent.toLocaleString()}` : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Median:{' '}
            {status?.summary?.median_rent ? `${currency}${status.summary.median_rent.toLocaleString()}` : 'N/A'}
          </p>
        </div>

        <div className="p-5 rounded-3xl glass-card border border-slate-200 dark:border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">Direct Owners</span>
            <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-3xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-2">{ownerPct}%</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {results.filter((r) => r.listed_by === 'By Owner').length} zero/low-brokerage listings
          </p>
        </div>

        <div className="p-5 rounded-3xl glass-card border border-slate-200 dark:border-white/10">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">Saved Shortlist</span>
            <Bookmark className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          </div>
          <p className="text-3xl font-extrabold text-purple-700 dark:text-purple-300 mt-2">{shortlistCount}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{history.length} recent searches stored</p>
        </div>
      </div>

      {/* Charts Grid */}
      {results.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Locality Rent Bar Chart */}
          <div className="lg:col-span-7 p-5 sm:p-6 rounded-3xl glass border border-slate-200 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                Average Rent by Neighborhood
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">{localityStats.list.length} localities</span>
            </div>

            <div className="space-y-3">
              {localityStats.list.map((loc) => {
                const widthPct = Math.max(Math.round((loc.avgRent / localityStats.maxAvg) * 100), 12);
                return (
                  <div key={loc.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate pr-2">
                        {loc.name}{' '}
                        <span className="text-slate-500 font-normal">({loc.count} flats)</span>
                      </span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 shrink-0">
                        {loc.avgRent ? `${currency}${loc.avgRent.toLocaleString()}/mo` : 'N/A'}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-900/90 overflow-hidden border border-slate-300/60 dark:border-white/5">
                      <div
                        className="h-full rounded-full premium-gradient transition-all duration-500"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mix & Sources Breakdown */}
          <div className="lg:col-span-5 p-5 sm:p-6 rounded-3xl glass border border-slate-200 dark:border-white/10 space-y-5">
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">BHK Distribution</h3>
              <div className="flex flex-wrap gap-2">
                {bhkBreakdown.map(([label, cnt]) => (
                  <div
                    key={label}
                    className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs flex items-center gap-2"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white">{label}</span>
                    <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 font-mono text-[11px]">
                      {cnt}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">Furnishing Status</h3>
              <div className="space-y-2">
                {furnishingBreakdown.map(([label, cnt]) => {
                  const pct = Math.round((cnt / results.length) * 100);
                  return (
                    <div key={label} className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-700 dark:text-slate-300">
                        <span>{label}</span>
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          {cnt} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-900 overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider">Data Sources</h3>
              <div className="flex flex-wrap gap-2">
                {sourceBreakdown.map(([src, cnt]) => (
                  <span
                    key={src}
                    className="px-3 py-1.5 rounded-xl bg-purple-500/15 border border-purple-500/30 text-xs font-medium text-purple-700 dark:text-purple-200"
                  >
                    {src}: <strong>{cnt}</strong>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-10 rounded-3xl glass border border-dashed border-slate-300 dark:border-white/15 text-center space-y-2">
          <p className="text-base font-semibold text-slate-900 dark:text-white">No active search loaded yet</p>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Run a search on the Explore &amp; Map tab or load any recent search below to inspect analytics.
          </p>
        </div>
      )}

      {/* Best Value Picks + Recent Searches */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {bestValueDeals.length > 0 && (
          <div className="lg:col-span-5 p-5 sm:p-6 rounded-3xl glass border border-slate-200 dark:border-white/10 space-y-3.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500 dark:text-amber-400" /> Lowest Rent Picks
            </h3>
            <div className="space-y-2.5">
              {bestValueDeals.map((deal, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onOpenDetail(deal)}
                  className="w-full text-left p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] hover:bg-slate-100 dark:hover:bg-white/[0.07] border border-slate-200 dark:border-white/10 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{deal.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {deal.location} • {deal.beds} BHK
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300">{deal.rent}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className={`${bestValueDeals.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'} p-5 sm:p-6 rounded-3xl glass border border-slate-200 dark:border-white/10 space-y-4`}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <History className="w-4 h-4 text-blue-600 dark:text-blue-400" /> Recent Search Runs
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">{history.length} saved</span>
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-slate-500">Your recent searches will appear here automatically.</p>
          ) : (
            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {item.query?.location || 'Search'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.count} properties • BHK: {item.query?.bhk || 'Any'} • AI:{' '}
                      <span className="text-purple-700 dark:text-purple-300">{item.ai_provider_used || 'heuristic'}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.download_url && (
                      onDownload ? (
                        <button
                          type="button"
                          onClick={() => onDownload(item.download_url!, 'rentals.xlsx')}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" /> XLSX
                        </button>
                      ) : (
                        <a
                          href={`${apiBase}${item.download_url}?client_id=${encodeURIComponent(clientId)}`}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" /> XLSX
                        </a>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onLoadJob(item.id);
                        onOpenMap();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-blue-600/15 dark:bg-blue-600/25 hover:bg-blue-600/30 border border-blue-500/40 text-blue-700 dark:text-blue-200 text-xs font-semibold flex items-center gap-1"
                    >
                      View <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
