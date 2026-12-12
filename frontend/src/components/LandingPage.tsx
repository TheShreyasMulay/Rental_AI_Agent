import React, { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Building2,
  CheckCircle2,
  Compass,
  Cpu,
  Database,
  FileSpreadsheet,
  Globe2,
  Home,
  Layers,
  LogIn,
  MapPin,
  Menu,
  Moon,
  Navigation,
  ShieldCheck,
  Sparkles,
  Sun,
  TrainFront,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';

import { PublicPageId } from './InfoPages';

interface Props {
  appTheme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenDocs: () => void;
  onOpenPage: (page: PublicPageId) => void;
  backendOnline: boolean | null;
}

type PreviewTab = 'map' | 'transit' | 'analytics' | 'compare';

const PREVIEW_LISTINGS = [
  {
    name: '2 BHK in Prachi Residency, Baner',
    rent: '₹34,000/mo',
    tag: 'By Owner',
    dist: '0.48 km',
    poi: 'Jupiter Hospital Baner • 1.55 km',
    sqft: '750 sqft',
    x: '56%',
    y: '42%',
  },
  {
    name: '2 BHK in Vardhman Residency, Wakad',
    rent: '₹34,000/mo',
    tag: 'By Owner',
    dist: '4.35 km',
    poi: 'Wakad Chowk Metro • 1.14 km',
    sqft: '1000 sqft',
    x: '32%',
    y: '28%',
  },
  {
    name: '2 BHK in Kohinoor Tinsel County',
    rent: '₹25,000/mo',
    tag: 'By Owner',
    dist: '6.22 km',
    poi: 'Hinjewadi Infotech Park • 0.07 km',
    sqft: '505 sqft',
    x: '22%',
    y: '58%',
  },
];

export const LandingPage: React.FC<Props> = ({
  appTheme,
  onToggleTheme,
  onOpenAuth,
  onOpenDocs,
  onOpenPage,
  backendOnline,
}) => {
  const [previewTab, setPreviewTab] = useState<PreviewTab>('map');
  const [selectedPin, setSelectedPin] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeListing = PREVIEW_LISTINGS[selectedPin] || PREVIEW_LISTINGS[0];

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      {/* Sticky Minimal SaaS Landing Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-300/80 dark:border-white/10 bg-white/90 dark:bg-[#030712]/85 backdrop-blur-xl shadow-sm dark:shadow-none transition-colors">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl premium-gradient shadow-lg shadow-blue-600/20 shrink-0">
              <Home className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="min-w-0">
              <span className="text-base sm:text-xl font-bold tracking-tight premium-text-gradient whitespace-nowrap block">
                RentalAgent.ai
              </span>
            </div>
          </div>

          {/* Desktop Navigation Anchors */}
          <nav
            aria-label="Landing Navigation"
            className="hidden md:flex items-center gap-4 lg:gap-8 text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            <a
              href="#features"
              className="px-2.5 py-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              Features
            </a>
            <a
              href="#workflow"
              className="px-2.5 py-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              How It Works
            </a>
            <a
              href="#coverage"
              className="px-2.5 py-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              Cities &amp; AI
            </a>
            <button
              type="button"
              onClick={() => onOpenPage('pricing')}
              className="px-2.5 py-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              Pricing
            </button>
            <button
              type="button"
              onClick={onOpenDocs}
              className="px-2.5 py-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              Docs
            </button>
          </nav>

          {/* Desktop CTAs */}
          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={appTheme === 'dark' ? 'Switch to Day Theme' : 'Switch to Dark Theme'}
              className="h-9 px-3.5 rounded-xl bg-sky-100/90 dark:bg-white/5 hover:bg-sky-200/80 dark:hover:bg-white/10 border border-sky-300/80 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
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
              onClick={() => onOpenAuth('login')}
              className="h-9 px-3.5 rounded-xl bg-sky-100/90 dark:bg-white/5 hover:bg-sky-200/80 dark:hover:bg-white/10 border border-sky-300/80 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" /> Sign In
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="h-9 px-4 rounded-xl premium-gradient border border-transparent text-white text-xs font-bold shadow-lg shadow-blue-600/25 hover:opacity-95 flex items-center gap-1.5 transition-all whitespace-nowrap"
            >
              Get Started <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile Quick Actions */}
          <div className="flex md:hidden items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={appTheme === 'dark' ? 'Switch to Day Theme' : 'Switch to Dark Theme'}
              className="h-9 w-9 rounded-xl bg-sky-100/90 dark:bg-white/5 border border-sky-300/80 dark:border-white/10 text-slate-800 dark:text-slate-200 flex items-center justify-center"
            >
              {appTheme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="h-9 px-3 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle landing menu"
              className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#0b1120] px-4 py-4 space-y-3 shadow-xl">
            <div className="flex flex-col gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              <a href="#features" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Features
              </a>
              <a href="#workflow" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                How It Works
              </a>
              <a href="#coverage" onClick={() => setMobileMenuOpen(false)} className="py-1.5">
                Cities &amp; AI
              </a>
              <button
                type="button"
                onClick={() => {
                  onOpenPage('pricing');
                  setMobileMenuOpen(false);
                }}
                className="py-1.5 text-left"
              >
                Pricing &amp; Free AI
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenPage('privacy');
                  setMobileMenuOpen(false);
                }}
                className="py-1.5 text-left"
              >
                Privacy Policy
              </button>
            </div>
            <div className="flex gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  onOpenDocs();
                  setMobileMenuOpen(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Docs
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenAuth('register');
                  setMobileMenuOpen(false);
                }}
                className="flex-1 py-2.5 rounded-xl premium-gradient text-white text-xs font-bold"
              >
                Create Account
              </button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* HERO SECTION */}
        <section className="relative pt-10 pb-14 sm:pt-16 sm:pb-20 overflow-hidden">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-700 dark:text-blue-300 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>3D Vector Atlas • Live Multi-Source Crawler • Free AI</span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.08] text-slate-900 dark:text-white">
                Find Your Next Home With{' '}
                <span className="bg-gradient-to-r from-blue-600 via-indigo-500 to-purple-600 dark:from-blue-400 dark:via-indigo-300 dark:to-purple-400 bg-clip-text text-transparent">
                  3D Spatial Intelligence
                </span>
              </h1>

              <p className="text-sm sm:text-base lg:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Stop jumping across cluttered broker tabs. RentalAgent.ai scrapes live verified rentals, resolves exact
                society pins on an interactive 3D map, measures distances to Metro &amp; IT hubs, and builds side-by-side
                comparisons in seconds.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="px-6 py-3.5 rounded-2xl premium-gradient text-white font-bold text-sm shadow-xl shadow-blue-600/25 hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" /> Create Free Account
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="px-6 py-3.5 rounded-2xl bg-sky-100/90 dark:bg-white/5 hover:bg-sky-200/80 dark:hover:bg-white/10 border border-sky-300/80 dark:border-white/15 text-slate-900 dark:text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition-all"
                >
                  <LogIn className="w-4 h-4 text-blue-600 dark:text-blue-400" /> Sign In to Workspace
                </button>
              </div>

              {/* Metrics / Status Strip */}
              <div className="grid grid-cols-3 gap-3 pt-4 border-t border-slate-200/80 dark:border-white/10 max-w-lg">
                <div>
                  <p className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">3D</p>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">OpenFreeMap Atlas</p>
                </div>
                <div>
                  <p className="text-lg sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">6 Free</p>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">AI LLM Providers</p>
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        backendOnline === true ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'
                      }`}
                    />
                    <p className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">Live</p>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">Postgres &amp; Crawler</p>
                </div>
              </div>
            </div>

            {/* Interactive Product Preview Showcase */}
            <div className="lg:col-span-6">
              <div className="rounded-3xl glass border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden">
                {/* Preview Browser Chrome */}
                <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 bg-slate-100/80 dark:bg-slate-950/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    <span className="ml-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 hidden sm:inline">
                      workspace / baner-pune
                    </span>
                  </div>
                  <div className="flex items-center gap-1 p-0.5 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-[11px]">
                    {(
                      [
                        { id: 'map', label: '3D Map' },
                        { id: 'transit', label: 'Hubs' },
                        { id: 'analytics', label: 'Analytics' },
                        { id: 'compare', label: 'Compare' },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setPreviewTab(t.id)}
                        className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                          previewTab === t.id
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Preview Body */}
                <div className="p-4 sm:p-5 bg-slate-50/70 dark:bg-[#070d1b] min-h-[340px] flex flex-col justify-between gap-4">
                  {previewTab === 'map' && (
                    <>
                      <div className="relative h-56 sm:h-64 rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-gradient-to-br from-slate-200 via-blue-100/60 to-slate-200 dark:from-[#081226] dark:via-[#0d1c3a] dark:to-[#071122]">
                        {/* Subtle Spatial Grid */}
                        <svg className="absolute inset-0 w-full h-full opacity-35 dark:opacity-25" aria-hidden="true">
                          <defs>
                            <pattern id="landingGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                              <path
                                d="M 32 0 L 0 0 0 32"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="0.7"
                                className="text-slate-400 dark:text-blue-400"
                              />
                            </pattern>
                          </defs>
                          <rect width="100%" height="100%" fill="url(#landingGrid)" />
                        </svg>

                        {/* Dashed Radius Circle */}
                        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-44 sm:w-52 sm:h-52 rounded-full border-2 border-dashed border-blue-500/60 bg-blue-500/10 pointer-events-none" />
                        <div
                          title="Search Center Pin"
                          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-lg ring-4 ring-blue-500/30"
                        />

                        {/* Interactive Sample Property Pills */}
                        {PREVIEW_LISTINGS.map((item, idx) => (
                          <button
                            key={item.name}
                            type="button"
                            onClick={() => setSelectedPin(idx)}
                            style={{ left: item.x, top: item.y }}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-full text-[11px] font-extrabold shadow-lg border transition-transform ${
                              selectedPin === idx
                                ? 'bg-purple-600 text-white border-purple-300 scale-110 z-20'
                                : 'bg-emerald-600 text-white border-emerald-300 hover:scale-105 z-10'
                            }`}
                          >
                            {item.rent.replace('/mo', '').replace(',000', 'k')}
                          </button>
                        ))}

                        <div className="absolute top-3 left-3 px-2.5 py-1 rounded-xl bg-white/90 dark:bg-slate-950/85 border border-slate-200 dark:border-white/15 text-[10px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                          <Layers className="w-3 h-3 text-blue-600 dark:text-blue-400" /> 3D Buildings • 10 km Radius
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                              {activeListing.tag}
                            </span>
                            <span className="text-[11px] text-blue-600 dark:text-blue-300 font-medium">
                              {activeListing.dist} from pin
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate mt-1">
                            {activeListing.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                            <TrainFront className="w-3 h-3 text-blue-500 shrink-0" />
                            <span className="truncate">{activeListing.poi}</span>
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-base font-extrabold text-slate-900 dark:text-white">{activeListing.rent}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{activeListing.sqft}</p>
                        </div>
                      </div>
                    </>
                  )}

                  {previewTab === 'transit' && (
                    <div className="space-y-3 my-auto">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                          <TrainFront className="w-4 h-4" /> Nearby Transit, IT Parks &amp; Landmarks
                        </h3>
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-300 font-semibold">
                          Society-level pin accuracy
                        </span>
                      </div>
                      {[
                        { cat: 'IT Park', name: 'Hinjewadi Infotech Park Phase 1', dist: '0.07 km' },
                        { cat: 'Metro', name: 'Wakad Chowk Metro Station', dist: '1.14 km' },
                        { cat: 'Hospital', name: 'Jupiter Hospital Baner', dist: '1.55 km' },
                        { cat: 'Tech Hub', name: 'Balewadi High Street', dist: '2.30 km' },
                      ].map((poi) => (
                        <div
                          key={poi.name}
                          className="p-3 rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <span className="text-[10px] uppercase tracking-wider text-slate-500 block">{poi.cat}</span>
                            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate block">
                              {poi.name}
                            </span>
                          </div>
                          <span className="text-xs font-mono font-bold text-blue-600 dark:text-blue-300 flex items-center gap-1 shrink-0">
                            <Navigation className="w-3 h-3" /> {poi.dist}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {previewTab === 'analytics' && (
                    <div className="space-y-4 my-auto">
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="p-3 rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10">
                          <p className="text-[10px] text-slate-500 uppercase">Avg Rent</p>
                          <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">₹29,812</p>
                        </div>
                        <div className="p-3 rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10">
                          <p className="text-[10px] text-slate-500 uppercase">Median</p>
                          <p className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">₹27,500</p>
                        </div>
                        <div className="p-3 rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10">
                          <p className="text-[10px] text-slate-500 uppercase">By Owner</p>
                          <p className="text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-300">
                            63%
                          </p>
                        </div>
                      </div>
                      <div className="space-y-2.5 p-3.5 rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10">
                        {[
                          { loc: 'Baner', rent: '₹33,000/mo', w: '82%' },
                          { loc: 'Wakad', rent: '₹31,500/mo', w: '76%' },
                          { loc: 'Hinjewadi', rent: '₹26,500/mo', w: '64%' },
                          { loc: 'Sus', rent: '₹22,000/mo', w: '54%' },
                        ].map((row) => (
                          <div key={row.loc} className="space-y-1">
                            <div className="flex justify-between text-xs font-semibold text-slate-800 dark:text-slate-200">
                              <span>{row.loc}</span>
                              <span className="font-mono text-emerald-700 dark:text-emerald-300">{row.rent}</span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div className="h-full rounded-full premium-gradient" style={{ width: row.w }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {previewTab === 'compare' && (
                    <div className="rounded-2xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 overflow-hidden my-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-slate-900/70">
                            <th className="p-2.5 text-slate-500">Metric</th>
                            <th className="p-2.5 text-slate-900 dark:text-white font-bold">Prachi Residency</th>
                            <th className="p-2.5 text-slate-900 dark:text-white font-bold">Vardhman Res.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-white/5">
                          <tr>
                            <td className="p-2.5 text-slate-500">Rent</td>
                            <td className="p-2.5 font-bold text-emerald-700 dark:text-emerald-300">₹34,000/mo</td>
                            <td className="p-2.5 font-bold text-emerald-700 dark:text-emerald-300">₹34,000/mo</td>
                          </tr>
                          <tr>
                            <td className="p-2.5 text-slate-500">Rate/SqFt</td>
                            <td className="p-2.5 font-mono text-slate-800 dark:text-slate-200">₹45/sqft</td>
                            <td className="p-2.5 font-mono text-slate-800 dark:text-slate-200">₹34/sqft</td>
                          </tr>
                          <tr>
                            <td className="p-2.5 text-slate-500">Nearest Hub</td>
                            <td className="p-2.5 text-slate-700 dark:text-slate-300">Jupiter Hosp. (1.55 km)</td>
                            <td className="p-2.5 text-slate-700 dark:text-slate-300">Wakad Metro (1.14 km)</td>
                          </tr>
                          <tr>
                            <td className="p-2.5 text-slate-500">Listed By</td>
                            <td className="p-2.5 text-emerald-700 dark:text-emerald-300 font-semibold">By Owner</td>
                            <td className="p-2.5 text-emerald-700 dark:text-emerald-300 font-semibold">By Owner</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* BENTO FEATURES GRID */}
        <section id="features" className="py-14 border-t border-slate-200/80 dark:border-white/10">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <p className="text-xs font-bold uppercase tracking-widest text-blue-600 dark:text-blue-400">
                Built for Modern Renters
              </p>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
                Everything Needed to Research &amp; Shortlist Faster
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
              {[
                {
                  icon: Layers,
                  color: 'text-blue-600 dark:text-blue-400',
                  bg: 'bg-blue-500/10',
                  title: '3D Vector Map + Clustering',
                  desc: 'Keyless OpenFreeMap tiles with Night/Day 3D building extrusions, radius rings, and clickable cluster bubbles.',
                },
                {
                  icon: MapPin,
                  color: 'text-emerald-600 dark:text-emerald-400',
                  bg: 'bg-emerald-500/10',
                  title: 'Society-Precision Geocoding',
                  desc: 'Resolves apartment societies and complexes directly via Photon & curated landmarks rather than coarse city pins.',
                },
                {
                  icon: TrainFront,
                  color: 'text-purple-600 dark:text-purple-400',
                  bg: 'bg-purple-500/10',
                  title: 'Metro, IT Park & Hub Distances',
                  desc: 'Automatic proximity badges to Metro stations, Hinjewadi/Magarpatta/Manyata IT hubs, hospitals, and schools.',
                },
                {
                  icon: Cpu,
                  color: 'text-amber-600 dark:text-amber-400',
                  bg: 'bg-amber-500/10',
                  title: '6 Free AI Providers + Fallback',
                  desc: 'Use Gemini, Groq, OpenRouter, Cerebras, Mistral, or Hugging Face with automatic zero-key heuristic fallback.',
                },
                {
                  icon: Bookmark,
                  color: 'text-pink-600 dark:text-pink-400',
                  bg: 'bg-pink-500/10',
                  title: 'Synced Shortlist & Side-by-Side Compare',
                  desc: 'Bookmark top flats into your account database and compare ₹/sqft, furnishing, and hubs across up to 4 homes.',
                },
                {
                  icon: FileSpreadsheet,
                  color: 'text-cyan-600 dark:text-cyan-400',
                  bg: 'bg-cyan-500/10',
                  title: 'Analytics & Excel / CSV Exports',
                  desc: 'Neighborhood average rent charts, direct-owner percentage metrics, and multi-sheet formula-safe .xlsx downloads.',
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="p-6 rounded-3xl glass-card border border-slate-200 dark:border-white/10 space-y-3"
                  >
                    <div className={`w-11 h-11 rounded-2xl ${feat.bg} flex items-center justify-center`}>
                      <Icon className={`w-5 h-5 ${feat.color}`} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{feat.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{feat.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* WORKFLOW SECTION */}
        <section id="workflow" className="py-14 border-t border-slate-200/80 dark:border-white/10">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-purple-600 dark:text-purple-400">
                  3-Step Workflow
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
                  From Search Pin to Decision in Under a Minute
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="px-4 py-2 rounded-xl bg-blue-600/10 dark:bg-blue-600/20 border border-blue-500/30 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto"
              >
                Try It Free <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  step: '01',
                  title: 'Drop a Pin & Set Radius',
                  desc: 'Type a neighborhood or drag the 3D map pin around Pune, Bengaluru, Mumbai, NYC, or London (2 km to 25 km).',
                  icon: Compass,
                },
                {
                  step: '02',
                  title: 'Live Crawl & AI Enrichment',
                  desc: 'The FastAPI agent fetches MagicBricks, SquareYards & Craigslist results, extracts rent/sqft, and computes transit hubs.',
                  icon: TrendingUp,
                },
                {
                  step: '03',
                  title: 'Shortlist, Compare & Export',
                  desc: 'Save top flats to your synced Postgres shortlist, compare side-by-side, inspect dashboard KPIs, or export Excel/CSV.',
                  icon: Database,
                },
              ].map((s) => {
                const Icon = s.icon;
                return (
                  <div
                    key={s.step}
                    className="p-6 rounded-3xl glass border border-slate-200 dark:border-white/10 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-blue-600 text-white">
                        STEP {s.step}
                      </span>
                      <Icon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{s.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{s.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* COVERAGE & AI TRUST STRIP */}
        <section id="coverage" className="py-12 border-t border-slate-200/80 dark:border-white/10">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="p-6 sm:p-10 rounded-3xl glass border border-slate-200 dark:border-white/15 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
              <div className="space-y-3 max-w-xl">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
                  <Globe2 className="w-4 h-4" /> Multi-City Currency &amp; Security
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  Built for Local Dev &amp; Production Postgres
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Sign in securely with PBKDF2-SHA256 authentication backed by PostgreSQL in production. Switch smoothly
                  between Day and Dark modes across desktop, tablet, and mobile.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {[
                    'Pune & Baner (₹)',
                    'Bengaluru (₹)',
                    'Mumbai (₹)',
                    'Hyderabad (₹)',
                    'New York ($)',
                    'London (£)',
                  ].map((city) => (
                    <span
                      key={city}
                      className="text-xs px-3 py-1 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 font-medium flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> {city}
                    </span>
                  ))}
                </div>
              </div>

              <div className="w-full lg:w-auto flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="px-6 py-3.5 rounded-2xl premium-gradient text-white font-bold text-sm shadow-xl shadow-blue-600/20 flex items-center justify-center gap-2 hover:opacity-95"
                >
                  <ShieldCheck className="w-4 h-4" /> Create Account &amp; Start
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="px-6 py-3.5 rounded-2xl bg-sky-100/90 dark:bg-white/5 hover:bg-sky-200/80 dark:hover:bg-white/10 border border-sky-300/80 dark:border-white/10 text-slate-800 dark:text-white font-bold text-sm flex items-center justify-center gap-2"
                >
                  <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" /> Already Registered? Sign In
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 border-t border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-slate-400">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 pb-8 border-b border-slate-200/80 dark:border-white/5">
          <div className="col-span-2 sm:col-span-1 space-y-2">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg premium-gradient">
                <Home className="w-3.5 h-3.5 text-white" />
              </div>
              <span className="font-bold text-sm text-slate-900 dark:text-white">RentalAgent.ai</span>
            </div>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              3D Spatial Rental Discovery, Free AI Enrichment &amp; Live Market Analytics.
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-slate-900 dark:text-white">Product</h4>
            <ul className="space-y-1.5">
              <li><a href="#features" className="hover:text-blue-600 dark:hover:text-white">Features</a></li>
              <li><a href="#workflow" className="hover:text-blue-600 dark:hover:text-white">How It Works</a></li>
              <li><button type="button" onClick={() => onOpenPage('pricing')} className="hover:text-blue-600 dark:hover:text-white">Pricing &amp; Free AI</button></li>
              <li><button type="button" onClick={() => onOpenAuth('register')} className="hover:text-blue-600 dark:hover:text-white">Get Started</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-slate-900 dark:text-white">Resources</h4>
            <ul className="space-y-1.5">
              <li><button type="button" onClick={onOpenDocs} className="hover:text-blue-600 dark:hover:text-white">Documentation</button></li>
              <li><button type="button" onClick={() => onOpenPage('about')} className="hover:text-blue-600 dark:hover:text-white">About &amp; Data Sources</button></li>
              <li><button type="button" onClick={() => onOpenPage('contact')} className="hover:text-blue-600 dark:hover:text-white">Contact &amp; Support</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-slate-900 dark:text-white">Legal</h4>
            <ul className="space-y-1.5">
              <li><button type="button" onClick={() => onOpenPage('privacy')} className="hover:text-blue-600 dark:hover:text-white">Privacy Policy</button></li>
              <li><button type="button" onClick={() => onOpenPage('terms')} className="hover:text-blue-600 dark:hover:text-white">Terms of Service</button></li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-slate-500">
          <p>© 2026 RentalAgent.ai — Always verify listings directly before payment.</p>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => onOpenPage('privacy')} className="hover:text-blue-600 dark:hover:text-white">Privacy</button>
            <button type="button" onClick={() => onOpenPage('terms')} className="hover:text-blue-600 dark:hover:text-white">Terms</button>
            <button type="button" onClick={() => onOpenPage('contact')} className="hover:text-blue-600 dark:hover:text-white">Contact</button>
          </div>
        </div>
      </footer>
    </div>
  );
};
