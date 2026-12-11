'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  SlidersHorizontal,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import {
  FeatureFlagRecord,
  listFeatureFlags,
  updateFeatureFlag,
} from '../../lib/api';

export default function FeatureFlagsPage() {
  const [flags, setFlags] = useState<FeatureFlagRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadFlags = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listFeatureFlags();
      setFlags(data);
    } catch (err) {
      setError((err as Error).message || 'Failed to load feature flags.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFlags();
  }, [loadFlags]);

  async function handleToggle(flag: FeatureFlagRecord) {
    setUpdatingKey(flag.key);
    setError(null);
    setSuccessMessage(null);
    try {
      const nextValue = !flag.enabled;
      const updated = await updateFeatureFlag(flag.key, nextValue);
      setFlags((prev) => prev.map((item) => (item.key === updated.key ? updated : item)));
      setSuccessMessage(
        `${updated.name} is now ${updated.enabled ? 'ENABLED' : 'DISABLED'} across Admin and Mobile apps.`,
      );
    } catch (err) {
      setError((err as Error).message || 'Failed to update feature flag.');
    } finally {
      setUpdatingKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-6 h-6 text-emerald-600" />
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Feature Flags
            </h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Toggle platform capabilities in real time across the Admin Console and Unified Mobile App.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadFlags()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800">
            Authentication &amp; Platform Controls
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Every change is recorded in Audit Trail
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading feature flags...
          </div>
        ) : flags.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No feature flags configured.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {flags.map((flag) => {
              const isBusy = updatingKey === flag.key;
              return (
                <div
                  key={flag.key}
                  className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="text-base font-semibold text-slate-900">
                        {flag.name}
                      </span>
                      <code className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-xs font-mono">
                        {flag.key}
                      </code>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          flag.enabled
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {flag.enabled ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            Enabled
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3" />
                            Disabled
                          </>
                        )}
                      </span>
                    </div>
                    {flag.description && (
                      <p className="text-sm text-slate-600 max-w-2xl">
                        {flag.description}
                      </p>
                    )}
                    <p className="text-xs text-slate-400">
                      Last updated: {new Date(flag.updatedAt).toLocaleString()}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={flag.enabled}
                    aria-label={`Toggle ${flag.name}`}
                    disabled={isBusy}
                    onClick={() => void handleToggle(flag)}
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:opacity-50 ${
                      flag.enabled ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ${
                        flag.enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
