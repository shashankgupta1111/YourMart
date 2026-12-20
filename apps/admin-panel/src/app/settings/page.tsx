'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  SlidersHorizontal,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ShieldCheck,
  Smartphone,
  Save,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import {
  FeatureFlagRecord,
  MobileAppVersionPolicyRecord,
  MobilePlatform,
  listAppVersionPolicies,
  listFeatureFlags,
  updateAppVersionPolicy,
  updateFeatureFlag,
} from '../../lib/api';

interface PolicyDraft {
  latestVersion: string;
  minSupportedVersion: string;
  softUpdateEnabled: boolean;
  forceUpdateEnabled: boolean;
  storeUrl: string;
  updateTitle: string;
  updateMessage: string;
}

function toDraft(record: MobileAppVersionPolicyRecord): PolicyDraft {
  return {
    latestVersion: record.latestVersion,
    minSupportedVersion: record.minSupportedVersion,
    softUpdateEnabled: record.softUpdateEnabled,
    forceUpdateEnabled: record.forceUpdateEnabled,
    storeUrl: record.storeUrl ?? '',
    updateTitle: record.updateTitle ?? '',
    updateMessage: record.updateMessage ?? '',
  };
}

export default function FeatureFlagsPage() {
  const [flags, setFlags] = useState<FeatureFlagRecord[]>([]);
  const [policies, setPolicies] = useState<MobileAppVersionPolicyRecord[]>([]);
  const [drafts, setDrafts] = useState<Record<string, PolicyDraft>>({});
  const [loading, setLoading] = useState(true);
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [savingPlatform, setSavingPlatform] = useState<MobilePlatform | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [flagData, policyData] = await Promise.all([
        listFeatureFlags(),
        listAppVersionPolicies(),
      ]);
      setFlags(flagData);
      setPolicies(policyData);
      const nextDrafts: Record<string, PolicyDraft> = {};
      for (const p of policyData) {
        nextDrafts[p.platform] = toDraft(p);
      }
      setDrafts(nextDrafts);
    } catch (err) {
      setError((err as Error).message || 'Failed to load platform settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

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

  function updateDraftField<K extends keyof PolicyDraft>(
    platform: MobilePlatform,
    field: K,
    value: PolicyDraft[K],
  ) {
    setDrafts((prev) => {
      const current = prev[platform];
      if (!current) return prev;
      return {
        ...prev,
        [platform]: {
          ...current,
          [field]: value,
        },
      };
    });
  }

  async function handleSavePolicy(platform: MobilePlatform) {
    const draft = drafts[platform];
    if (!draft) return;

    setSavingPlatform(platform);
    setError(null);
    setSuccessMessage(null);
    try {
      const updated = await updateAppVersionPolicy(platform, {
        latestVersion: draft.latestVersion.trim(),
        minSupportedVersion: draft.minSupportedVersion.trim(),
        softUpdateEnabled: draft.softUpdateEnabled,
        forceUpdateEnabled: draft.forceUpdateEnabled,
        storeUrl: draft.storeUrl.trim() || null,
        updateTitle: draft.updateTitle.trim() || null,
        updateMessage: draft.updateMessage.trim() || null,
      });
      setPolicies((prev) =>
        prev.map((item) => (item.platform === updated.platform ? updated : item)),
      );
      setDrafts((prev) => ({
        ...prev,
        [updated.platform]: toDraft(updated),
      }));
      setSuccessMessage(
        `${platform === 'android' ? 'Android' : 'iOS'} update policy saved (Latest v${updated.latestVersion}, Min v${updated.minSupportedVersion}).`,
      );
    } catch (err) {
      setError((err as Error).message || `Failed to save ${platform} update policy.`);
    } finally {
      setSavingPlatform(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-6 h-6 text-emerald-600" />
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              Platform Settings &amp; App Updates
            </h1>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Control feature flags, soft updates, and mandatory force updates across the Mobile App.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadSettings()}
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

      {/* Mobile App Force & Soft Update Control */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-semibold text-slate-800">
              Mobile App Force &amp; Soft Update Policies
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            Evaluated live on app launch &amp; foreground resume
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading mobile version policies...
          </div>
        ) : (
          <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
            {policies.map((policy) => {
              const platform = policy.platform;
              const draft = drafts[platform] ?? toDraft(policy);
              const isSaving = savingPlatform === platform;
              const label = platform === 'android' ? 'Android (Play Store)' : 'iOS (App Store)';

              return (
                <div
                  key={platform}
                  className="rounded-xl border border-slate-200 bg-slate-50/40 p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{label}</h3>
                      <p className="text-xs text-slate-500">
                        Last updated: {new Date(policy.updatedAt).toLocaleString()}
                      </p>
                    </div>

                    {draft.forceUpdateEnabled ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Force Update On
                      </span>
                    ) : draft.softUpdateEnabled ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                        <Sparkles className="w-3.5 h-3.5" />
                        Soft Update On
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-200 text-slate-700">
                        Updates Off
                      </span>
                    )}
                  </div>

                  {/* Version Inputs */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Latest Version (Soft)
                      </label>
                      <input
                        type="text"
                        value={draft.latestVersion}
                        onChange={(e) =>
                          updateDraftField(platform, 'latestVersion', e.target.value)
                        }
                        placeholder="1.2.0"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Min Supported (Force)
                      </label>
                      <input
                        type="text"
                        value={draft.minSupportedVersion}
                        onChange={(e) =>
                          updateDraftField(platform, 'minSupportedVersion', e.target.value)
                        }
                        placeholder="1.1.0"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  {/* Toggles */}
                  <div className="space-y-2.5 bg-white rounded-lg border border-slate-200 p-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          Soft Update Prompt
                        </p>
                        <p className="text-xs text-slate-500">
                          Dismissible banner/modal for apps below Latest Version
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={draft.softUpdateEnabled}
                        aria-label={`Toggle Soft Update for ${platform}`}
                        onClick={() =>
                          updateDraftField(
                            platform,
                            'softUpdateEnabled',
                            !draft.softUpdateEnabled,
                          )
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                          draft.softUpdateEnabled ? 'bg-amber-500' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                            draft.softUpdateEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="border-t border-slate-100 pt-2.5 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          Force Update (Blocking)
                        </p>
                        <p className="text-xs text-slate-500">
                          Blocks app usage until updated if below Min Supported Version
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={draft.forceUpdateEnabled}
                        aria-label={`Toggle Force Update for ${platform}`}
                        onClick={() =>
                          updateDraftField(
                            platform,
                            'forceUpdateEnabled',
                            !draft.forceUpdateEnabled,
                          )
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                          draft.forceUpdateEnabled ? 'bg-rose-600' : 'bg-slate-300'
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                            draft.forceUpdateEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Store URL & Copy */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Store URL
                      </label>
                      <input
                        type="url"
                        value={draft.storeUrl}
                        onChange={(e) =>
                          updateDraftField(platform, 'storeUrl', e.target.value)
                        }
                        placeholder="https://play.google.com/store/apps/details?id=..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Prompt Title
                      </label>
                      <input
                        type="text"
                        value={draft.updateTitle}
                        onChange={(e) =>
                          updateDraftField(platform, 'updateTitle', e.target.value)
                        }
                        placeholder="New YourMart Update Available"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Release Notes / Message
                      </label>
                      <textarea
                        rows={2}
                        value={draft.updateMessage}
                        onChange={(e) =>
                          updateDraftField(platform, 'updateMessage', e.target.value)
                        }
                        placeholder="What's new in this release..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSavePolicy(platform)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 transition"
                  >
                    <Save className="w-4 h-4" />
                    {isSaving
                      ? 'Saving Policy...'
                      : `Save ${platform === 'android' ? 'Android' : 'iOS'} Policy`}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Feature Flags Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800">
            Authentication &amp; Platform Feature Flags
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
