import React, { useEffect } from 'react';
import { BookOpen, CheckCircle2, X } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const DocsModal: React.FC<Props> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prev?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/65 dark:bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="docs-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-500/15 border border-blue-500/30">
              <BookOpen className="w-5 h-5 text-blue-600 dark:text-blue-300" />
            </div>
            <div>
              <h2 id="docs-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
                How RentalAgent.ai Works
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Architecture, Data Sources &amp; Free AI Setup</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close documentation modal"
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 text-sm text-slate-700 dark:text-slate-300 flex-1 min-h-0 overflow-y-auto">
          <div className="space-y-2">
            <h3 className="font-bold text-slate-900 dark:text-white">1. Multi-Source Real Data Fetching</h3>
            <p className="text-slate-600 dark:text-slate-400">
              Instead of relying solely on login-gated Facebook Marketplace, the agent queries live public rental
              portals matching your city: <strong>MagicBricks</strong> &amp; <strong>SquareYards</strong> for Indian
              cities, <strong>Craigslist</strong> for US/Canada/UK/global cities, and optionally{' '}
              <strong>Facebook Marketplace</strong> when enabled.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-slate-900 dark:text-white">2. Multi-Provider Free AI Extraction</h3>
            <p className="text-slate-600 dark:text-slate-400">
              Raw property listings are normalized into structured JSON (rent, BHK, bathrooms, square footage,
              furnishing, owner vs. agent, amenities, and 1-line summary) using your configured free AI key (Google
              Gemini, Groq, OpenRouter, Cerebras, Mistral, or Hugging Face) with automatic fallback to a zero-key
              heuristic parser.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-slate-900 dark:text-white">3. Market Insights &amp; Styled Excel/CSV Export</h3>
            <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                Live market stats (average, median, min/max rent, owner vs. broker split).
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                Downloadable multi-sheet <code>.xlsx</code> workbook with clickable source URLs and summary metrics.
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                Recent search history persisted on the backend so refreshing does not lose results.
              </li>
            </ul>
          </div>
        </div>

        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-white/10 flex justify-end bg-slate-50 dark:bg-slate-950/60 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl premium-gradient text-sm font-bold text-white"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
