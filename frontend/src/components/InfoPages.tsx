import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  FileText,
  Home,
  Mail,
  Moon,
  Shield,
  Sparkles,
  Sun,
} from 'lucide-react';

export type PublicPageId = 'privacy' | 'terms' | 'about' | 'pricing' | 'contact';

interface Props {
  page: PublicPageId;
  onNavigate: (page: PublicPageId | null) => void;
  appTheme: 'dark' | 'light';
  onToggleTheme: () => void;
  isAuthenticated: boolean;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export const InfoPages: React.FC<Props> = ({
  page,
  onNavigate,
  appTheme,
  onToggleTheme,
  isAuthenticated,
  onOpenAuth,
}) => {
  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#030712]/85 backdrop-blur-xl">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate(null)}
              className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-white transition-colors"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <div className="p-1.5 rounded-lg premium-gradient">
                <Home className="w-4 h-4 text-white" />
              </div>
              <span className="premium-text-gradient font-extrabold">RentalAgent.ai</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={appTheme === 'dark' ? 'Switch to Day Theme' : 'Switch to Dark Theme'}
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-sky-100/90 dark:bg-white/5 hover:bg-sky-200/80 dark:hover:bg-white/10 border border-sky-300/80 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"
            >
              {appTheme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span className="hidden sm:inline">Day</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-indigo-600" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>
            {!isAuthenticated ? (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-3.5 py-1.5 rounded-xl premium-gradient text-white text-xs font-bold"
              >
                Sign In
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate(null)}
                className="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold"
              >
                Back to Workspace
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Secondary Sub-Nav */}
      <div className="border-b border-slate-200/70 dark:border-white/5 bg-slate-100/60 dark:bg-white/[0.02]">
        <div className="max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center gap-2 overflow-x-auto">
          {(
            [
              { id: 'privacy', label: 'Privacy Policy' },
              { id: 'terms', label: 'Terms of Service' },
              { id: 'pricing', label: 'Pricing & Free AI' },
              { id: 'about', label: 'About & Data' },
              { id: 'contact', label: 'Contact & Support' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                page === item.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Page Content */}
      <main className="max-w-[920px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex-1">
        {page === 'privacy' && (
          <article className="p-6 sm:p-10 rounded-3xl glass border border-slate-200 dark:border-white/10 space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-blue-500/15 border border-blue-500/30">
                <Shield className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  Privacy Policy
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Last Updated: December 2026
                </p>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              <section className="space-y-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  1. Information We Collect
                </h2>
                <p>
                  When you register an account on RentalAgent.ai, we store your full name, email address, and a
                  salted PBKDF2-SHA256 password hash in the application database (PostgreSQL in production when{' '}
                  <code>DATABASE_URL</code> is configured, or local SQLite during development). We never store
                  plaintext passwords.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  2. Saved Shortlists &amp; Search History
                </h2>
                <p>
                  Your shortlisted rental properties and search query history are scoped to your authenticated user
                  session via HMAC-SHA256 bearer tokens so only your signed-in account can read or export them. Signing
                  out immediately revokes your active session token on the server.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  3. Third-Party Map, Geocoding &amp; AI Services
                </h2>
                <p>
                  Map rendering uses keyless OpenFreeMap vector tiles and geocoding queries public OpenStreetMap
                  Nominatim / Photon endpoints using only the neighborhood or coordinates you search. If you configure
                  optional free AI API keys (Gemini, Groq, OpenRouter, Cerebras, Mistral, or Hugging Face), listing
                  snippets are sent only to your selected provider for structured extraction; keys are masked in API
                  responses and never displayed in plaintext.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  4. Browser Storage &amp; Preferences
                </h2>
                <p>
                  We use browser <code>localStorage</code> strictly for essential product functionality: your Day/Dark
                  theme selection, signed authentication token, and temporary offline shortlist sync—no third-party ad
                  trackers or behavioral profiling cookies are used.
                </p>
              </section>
            </div>
          </article>
        )}

        {page === 'terms' && (
          <article className="p-6 sm:p-10 rounded-3xl glass border border-slate-200 dark:border-white/10 space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-purple-500/15 border border-purple-500/30">
                <FileText className="w-6 h-6 text-purple-600 dark:text-purple-400" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  Terms of Service
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Last Updated: December 2026
                </p>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              <section className="space-y-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  1. Discovery &amp; Informational Purpose Only
                </h2>
                <p>
                  RentalAgent.ai aggregates publicly available rental listings, neighborhood estimates, and curated
                  nearby transit/landmark distances to assist house-hunting research. Listing availability, rent
                  amounts, furnishing status, and brokerage terms originate from third-party portals and can change at
                  any time.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  2. Independent Verification Before Payment
                </h2>
                <p>
                  You are responsible for verifying property ownership, exact pin location, lease terms, and identity on
                  the original listing portal or in person before paying any security deposit, token amount, or booking
                  fee.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  3. Acceptable Use &amp; Account Security
                </h2>
                <p>
                  You agree not to abuse automated search endpoints for high-volume commercial redistribution or bypass
                  rate controls on third-party property portals or map tile servers. Keep your account password and
                  configured AI API keys confidential.
                </p>
              </section>
            </div>
          </article>
        )}

        {page === 'pricing' && (
          <div className="space-y-6">
            <div className="p-6 sm:p-8 rounded-3xl glass border border-slate-200 dark:border-white/10 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                <Sparkles className="w-4 h-4" /> Free &amp; Open Architecture
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                Transparent Tiers — Zero Card Required
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Run RentalAgent.ai out of the box with zero API keys, or bring your own free LLM tier keys for deeper
                AI property summaries.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="p-6 rounded-3xl glass border border-slate-200 dark:border-white/10 space-y-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Starter / Built-In Mode
                  </span>
                  <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1">$0 / mo</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Works immediately with zero API keys configured.
                  </p>
                </div>
                <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  {[
                    'Keyless OpenFreeMap 3D Vector Atlas & Clustering',
                    'Society-level & neighborhood geocoding + nearby hubs',
                    'Zero-key heuristic parser & rent analytics',
                    'Synced Postgres/SQLite Shortlist & CSV/Excel exports',
                  ].map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-6 rounded-3xl glass border-2 border-blue-500/40 space-y-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                    Free AI Keys (BYO Key)
                  </span>
                  <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1">Free Tiers</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Plug in Gemini, Groq, OpenRouter, Cerebras, Mistral, or Hugging Face.
                  </p>
                </div>
                <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  {[
                    'Everything in Starter plus LLM listing normalization',
                    'Automatic multi-provider failover on rate limits',
                    'Rich 1-line AI property highlights & amenity extraction',
                    'In-app key tester & guided provider setup',
                  ].map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {page === 'about' && (
          <article className="p-6 sm:p-10 rounded-3xl glass border border-slate-200 dark:border-white/10 space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/30">
                <BookOpen className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  About RentalAgent.ai &amp; Data Sources
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Spatial rental intelligence engineered with FastAPI, MapLibre GL JS &amp; PostgreSQL
                </p>
              </div>
            </div>

            <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              <p>
                RentalAgent.ai was built to solve a frustrating real-world problem: rental portals scatter listings
                across duplicate tabs, hide exact society locations, and make comparing rent per square foot or Metro
                commutes difficult.
              </p>
              <p>
                Our platform unifies public sources (MagicBricks &amp; SquareYards for Indian cities; Craigslist for
                North American, UK &amp; global metros), enriches every listing with AI or heuristic extraction, maps
                properties in 3D with OpenFreeMap vector tiles, and computes distances to nearby transit stations, IT
                parks, hospitals, and schools.
              </p>
            </div>
          </article>
        )}

        {page === 'contact' && (
          <article className="p-6 sm:p-10 rounded-3xl glass border border-slate-200 dark:border-white/10 space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-blue-500/15 border border-blue-500/30">
                <Mail className="w-6 h-6 text-blue-600 dark:text-blue-400" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  Contact &amp; Support
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Feedback, bug reports, data source requests, or deployment questions
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-2">
                <h2 className="font-bold text-slate-900 dark:text-white">Repository &amp; Issues</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Found a scraping edge case or want another city/landmark catalog added? Open an issue in the
                  project GitHub repository.
                </p>
                <a
                  href="https://github.com/TheShreyasMulay/Rental_AI_Agent/issues"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Open GitHub Issues →
                </a>
              </div>
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-2">
                <h2 className="font-bold text-slate-900 dark:text-white">Security &amp; Account Help</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  For self-hosted production Postgres configuration (<code>DATABASE_URL</code>,{' '}
                  <code>AUTH_SECRET</code>, <code>APP_ADMIN_TOKEN</code>), review <code>.env.example</code> or the
                  in-app Docs guide.
                </p>
              </div>
            </div>
          </article>
        )}
      </main>

      {/* Footer */}
      <footer className="max-w-[1180px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <p>© 2026 RentalAgent.ai — Smart Rental Discovery</p>
        <div className="flex flex-wrap gap-4">
          <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-blue-600 dark:hover:text-white">
            Privacy Policy
          </button>
          <button type="button" onClick={() => onNavigate('terms')} className="hover:text-blue-600 dark:hover:text-white">
            Terms of Service
          </button>
          <button type="button" onClick={() => onNavigate('pricing')} className="hover:text-blue-600 dark:hover:text-white">
            Pricing
          </button>
          <button type="button" onClick={() => onNavigate('about')} className="hover:text-blue-600 dark:hover:text-white">
            About
          </button>
          <button type="button" onClick={() => onNavigate('contact')} className="hover:text-blue-600 dark:hover:text-white">
            Contact
          </button>
        </div>
      </footer>
    </div>
  );
};
