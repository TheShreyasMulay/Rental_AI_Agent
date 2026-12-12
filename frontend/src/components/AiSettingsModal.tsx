import React, { useState } from 'react';
import axios from 'axios';
import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  Save,
  ShieldCheck,
  Sparkles,
  X,
  AlertCircle,
} from 'lucide-react';
import { AIConfigResponse } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  apiBase: string;
  config: AIConfigResponse | null;
  onConfigUpdated: (next: AIConfigResponse) => void;
}

export const AiSettingsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  apiBase,
  config,
  onConfigUpdated,
}) => {
  const [tab, setTab] = useState<'keys' | 'guide'>('keys');
  const [activeProvider, setActiveProvider] = useState<string>(config?.active_provider || 'auto');
  const [draftKeys, setDraftKeys] = useState<Record<string, string>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  React.useEffect(() => {
    if (config?.active_provider) {
      setActiveProvider(config.active_provider);
    }
  }, [config]);

  React.useEffect(() => {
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

  const handleTest = async (providerId: string, envVar: string) => {
    setTestingId(providerId);
    setTestResults((prev) => ({ ...prev, [providerId]: { ok: false, msg: 'Testing...' } }));
    try {
      const res = await axios.post(`${apiBase}/config/ai/test`, {
        provider: providerId,
        api_key: draftKeys[envVar]?.trim() || undefined,
      });
      if (res.data.ok) {
        setTestResults((prev) => ({
          ...prev,
          [providerId]: { ok: true, msg: `Connected (${res.data.model})` },
        }));
      } else {
        setTestResults((prev) => ({
          ...prev,
          [providerId]: { ok: false, msg: res.data.error || 'Connection failed' },
        }));
      }
    } catch (e: any) {
      setTestResults((prev) => ({
        ...prev,
        [providerId]: { ok: false, msg: e?.response?.data?.detail || 'Backend unreachable' },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage(null);
    try {
      const payloadKeys: Record<string, string> = {};
      for (const [k, v] of Object.entries(draftKeys)) {
        if (v.trim()) payloadKeys[k] = v.trim();
      }
      const res = await axios.post(`${apiBase}/config/ai`, {
        active_provider: activeProvider,
        keys: payloadKeys,
      });
      onConfigUpdated(res.data);
      setDraftKeys({});
      setSaveMessage('AI settings saved to .env!');
    } catch (e: any) {
      setSaveMessage(e?.response?.data?.detail || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/65 dark:bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-settings-title"
    >
      <div className="w-full max-w-3xl max-h-[92vh] overflow-hidden rounded-3xl bg-white dark:bg-[#0b1120] border border-slate-200 dark:border-white/15 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-purple-500/15 border border-purple-500/30 shrink-0">
              <KeyRound className="w-5 h-5 text-purple-600 dark:text-purple-300" />
            </div>
            <div className="min-w-0">
              <h2 id="ai-settings-title" className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                AI Engine &amp; Free API Keys
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Configure free LLM providers with automatic fallback &amp; built-in heuristic mode.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI settings modal"
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-4 sm:px-6 pt-3 sm:pt-4 flex gap-2 border-b border-slate-200 dark:border-white/10 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('keys')}
            className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-t-xl border-b-2 transition-colors whitespace-nowrap ${
              tab === 'keys'
                ? 'border-blue-600 dark:border-blue-500 text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-white/5'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Configure &amp; Test Keys
          </button>
          <button
            type="button"
            onClick={() => setTab('guide')}
            className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-t-xl border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap ${
              tab === 'guide'
                ? 'border-emerald-600 dark:border-emerald-500 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-white/5'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Where to Get Free API Keys
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {tab === 'keys' ? (
            <>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-white/10 space-y-2">
                <label className="text-xs uppercase tracking-widest font-semibold text-slate-500 dark:text-slate-400">
                  Preferred AI Provider
                </label>
                <select
                  value={activeProvider}
                  onChange={(e) => setActiveProvider(e.target.value)}
                  className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="auto">Auto (Best Configured Free Provider + Fallback)</option>
                  {config?.providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.configured ? '✓ Ready' : '(Key Needed)'}
                    </option>
                  ))}
                  <option value="heuristic">Built-in Zero-Key Heuristic Parser (No API Key Needed)</option>
                </select>
              </div>

              <div className="space-y-3">
                {config?.providers.map((p) => {
                  const testRes = testResults[p.id];
                  return (
                    <div
                      key={p.id}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white text-sm">{p.name}</span>
                            {p.configured ? (
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-medium flex items-center gap-1">
                                <ShieldCheck className="w-3 h-3" /> Configured ({p.masked_key})
                              </span>
                            ) : (
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300">
                                Not configured
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Env: <code className="text-slate-700 dark:text-slate-300">{p.env_var}</code> • Model:{' '}
                            <code className="text-blue-700 dark:text-blue-300">{p.default_model}</code>
                          </p>
                        </div>
                        <a
                          href={p.signup_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 flex items-center gap-1 font-medium"
                        >
                          Get Free Key <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="password"
                          value={draftKeys[p.env_var] || ''}
                          onChange={(e) =>
                            setDraftKeys((prev) => ({ ...prev, [p.env_var]: e.target.value }))
                          }
                          placeholder={
                            p.configured
                              ? `Leave blank to keep ${p.masked_key}, or paste new key`
                              : `Paste ${p.env_var} here...`
                          }
                          className="flex-1 bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleTest(p.id, p.env_var)}
                          disabled={testingId === p.id || (!p.configured && !draftKeys[p.env_var]?.trim())}
                          className="px-4 py-2.5 rounded-xl bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/15 text-xs font-semibold text-slate-800 dark:text-white disabled:opacity-40 flex items-center justify-center gap-1.5 transition-colors shrink-0"
                        >
                          {testingId === p.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          Test Key
                        </button>
                      </div>

                      {testRes && (
                        <div
                          className={`text-xs flex items-center gap-1.5 ${
                            testRes.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {testRes.ok ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="line-clamp-2">{testRes.msg}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-800 dark:text-emerald-200">
                All 6 providers below offer <strong>free API keys with no credit card required</strong>.
                Configuring 2+ keys (e.g., Gemini + Groq) gives automatic fallback if one hits a rate limit!
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {config?.providers.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-slate-900 dark:text-white text-sm">{p.name}</h3>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300">
                          {p.env_var}
                        </span>
                      </div>
                      <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">{p.free_tier}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{p.notes}</p>
                    </div>
                    <a
                      href={p.signup_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600/15 dark:bg-blue-600/20 hover:bg-blue-600/25 border border-blue-500/30 text-blue-700 dark:text-blue-300 text-xs font-semibold transition-colors"
                    >
                      Open {p.name.split(' ')[0]} Key Portal <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60">
          <div className="text-xs text-emerald-700 dark:text-emerald-400">{saveMessage || 'Keys are stored locally in .env'}</div>
          <div className="flex gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-200/70 dark:bg-white/5 hover:bg-slate-300/70 dark:hover:bg-white/10 text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Close
            </button>
            {tab === 'keys' && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-5 py-2.5 rounded-xl premium-gradient text-sm font-bold text-white flex items-center gap-2 hover:opacity-90 disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Settings
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
