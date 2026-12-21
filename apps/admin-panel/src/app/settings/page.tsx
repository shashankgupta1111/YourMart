'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  SlidersHorizontal,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Smartphone,
  Save,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import {
  ErrorBanner,
  PageHeader,
  RefreshButton,
  useToast,
} from '../../components';
import {
  FeatureFlagRecord,
  MobileAppVersionPolicyRecord,
  MobilePlatform,
  listAppVersionPolicies,
  listFeatureFlags,
  updateAppVersionPolicy,
  updateFeatureFlag,
} from '../../lib/api';
import { extractErrorMessage } from '../../lib/helpers';

interface PolicyDraft {
  latestVersion: string;
  minSupportedVersion: string;
  softUpdateEnabled: boolean;
  forceUpdateEnabled: boolean;
  storeUrl: string;
  updateTitle: string;
  updateMessage: string;
}

interface FlagMeta {
  category: 'Operations' | 'Payments & Checkout' | 'Discovery & Growth' | 'Auth & Engagement';
  dangerWhenEnabled?: boolean;
}

const FLAG_META: Record<string, FlagMeta> = {
  maintenance_mode: { category: 'Operations', dangerWhenEnabled: true },
  order_cancellation_enabled: { category: 'Operations' },
  live_tracking_enabled: { category: 'Operations' },
  auto_dispatch_enabled: { category: 'Operations' },
  cod_enabled: { category: 'Payments & Checkout' },
  online_payments_enabled: { category: 'Payments & Checkout' },
  coupons_enabled: { category: 'Payments & Checkout' },
  cod_floating_cash_limit_enabled: { category: 'Payments & Checkout' },
  shop_discovery_radius_km: { category: 'Discovery & Growth' },
  vendor_self_registration_enabled: { category: 'Discovery & Growth' },
  delivery_partner_registration_enabled: { category: 'Discovery & Growth' },
  one_tap_reorder_enabled: { category: 'Discovery & Growth' },
  product_variants_enabled: { category: 'Discovery & Growth' },
  google_login_enabled: { category: 'Auth & Engagement' },
  ratings_reviews_enabled: { category: 'Auth & Engagement' },
};

const CATEGORY_ORDER: FlagMeta['category'][] = [
  'Operations',
  'Payments & Checkout',
  'Discovery & Growth',
  'Auth & Engagement',
];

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
  const toast = useToast();
  const [flags, setFlags] = useState<FeatureFlagRecord[]>([]);
  const [flagValueDrafts, setFlagValueDrafts] = useState<Record<string, string>>({});
  const [policies, setPolicies] = useState<MobileAppVersionPolicyRecord[]>([]);
  const [drafts, setDrafts] = useState<Record<string, PolicyDraft>>({});
  const [loading, setLoading] = useState(true);
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [savingPlatform, setSavingPlatform] = useState<MobilePlatform | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [flagData, policyData] = await Promise.all([
        listFeatureFlags(),
        listAppVersionPolicies(),
      ]);
      setFlags(flagData);
      const nextFlagValues: Record<string, string> = {};
      for (const f of flagData) {
        if (f.value !== undefined && f.value !== null) {
          nextFlagValues[f.key] = f.value;
        } else if (f.key === 'shop_discovery_radius_km') {
          nextFlagValues[f.key] = '10';
        }
      }
      setFlagValueDrafts(nextFlagValues);
      setPolicies(policyData);
      const nextDrafts: Record<string, PolicyDraft> = {};
      for (const p of policyData) {
        nextDrafts[p.platform] = toDraft(p);
      }
      setDrafts(nextDrafts);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load platform settings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function handleToggle(flag: FeatureFlagRecord) {
    setUpdatingKey(flag.key);
    try {
      const nextValue = !flag.enabled;
      const updated = await updateFeatureFlag(flag.key, nextValue);
      setFlags((prev) => prev.map((item) => (item.key === updated.key ? updated : item)));
      toast.success(
        `${updated.name} is now ${updated.enabled ? 'ENABLED' : 'DISABLED'} across Admin and Mobile apps.`,
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update feature flag.'));
    } finally {
      setUpdatingKey(null);
    }
  }

  async function handleSaveFlagValue(flag: FeatureFlagRecord, overrideValue?: string) {
    const rawValue = (overrideValue ?? flagValueDrafts[flag.key] ?? flag.value ?? '').trim();
    if (flag.key === 'shop_discovery_radius_km') {
      const parsed = Number(rawValue);
      if (!rawValue || !Number.isFinite(parsed) || parsed < 0.5 || parsed > 20000) {
        toast.warning('Shop visibility radius must be a number between 0.5 and 20,000 km.');
        return;
      }
    }
    setUpdatingKey(flag.key);
    try {
      const updated = await updateFeatureFlag(flag.key, flag.enabled, rawValue);
      setFlags((prev) => prev.map((item) => (item.key === updated.key ? updated : item)));
      if (updated.value !== undefined && updated.value !== null) {
        setFlagValueDrafts((prev) => ({ ...prev, [updated.key]: updated.value ?? '' }));
      }
      toast.success(
        `${updated.name} updated to ${updated.value ?? rawValue} km (${updated.enabled ? 'ENABLED' : 'DISABLED'}).`,
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save feature flag value.'));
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
      toast.success(
        `${platform === 'android' ? 'Android' : 'iOS'} update policy saved (Latest v${updated.latestVersion}, Min v${updated.minSupportedVersion}).`,
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, `Failed to save ${platform} update policy.`));
    } finally {
      setSavingPlatform(null);
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <PageHeader
        title="Platform Settings & App Updates"
        description="Control feature flags, soft updates, and mandatory force updates across the Mobile App."
        icon={<SlidersHorizontal className="w-6 h-6 text-brand-600 shrink-0" />}
        actions={<RefreshButton loading={loading} onClick={() => void loadSettings()} />}
      />

      {error && <ErrorBanner message={error} onRetry={() => void loadSettings()} />}

      {/* Mobile App Force & Soft Update Control */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-brand-600" />
            <h2 className="text-sm font-semibold text-slate-800">
              Mobile App Force &amp; Soft Update Policies
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
            Evaluated live on app launch &amp; foreground resume
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading mobile version policies...
          </div>
        ) : (
          <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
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
                  <div className="flex flex-wrap items-center justify-between gap-2">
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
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
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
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
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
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
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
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
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSavePolicy(platform)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60 transition"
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
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-800">
            Platform Feature Toggles ({flags.length})
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
            Every change is live &amp; recorded in Audit Trail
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
            {[...flags]
              .sort((a, b) => {
                const catA = CATEGORY_ORDER.indexOf(
                  FLAG_META[a.key]?.category ?? 'Auth & Engagement',
                );
                const catB = CATEGORY_ORDER.indexOf(
                  FLAG_META[b.key]?.category ?? 'Auth & Engagement',
                );
                if (catA !== catB) return catA - catB;
                return a.name.localeCompare(b.name);
              })
              .map((flag) => {
                const isBusy = updatingKey === flag.key;
                const meta = FLAG_META[flag.key];
                const isDangerActive = Boolean(meta?.dangerWhenEnabled && flag.enabled);
                return (
                  <div
                    key={flag.key}
                    className={`p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${
                      isDangerActive ? 'bg-rose-50/60' : ''
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {meta?.category && (
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase tracking-wider">
                            {meta.category}
                          </span>
                        )}
                        <span className="text-base font-semibold text-slate-900">
                          {flag.name}
                        </span>
                        <code className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-xs font-mono">
                          {flag.key}
                        </code>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            isDangerActive
                              ? 'bg-rose-100 text-rose-800'
                              : flag.enabled
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {flag.enabled ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              {isDangerActive ? 'Active (Orders Paused)' : 'Enabled'}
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

                    {flag.key === 'shop_discovery_radius_km' && (
                      <div className="pt-2 flex flex-wrap items-center gap-2.5">
                        <label
                          htmlFor="shop-discovery-radius-input"
                          className="text-xs font-semibold text-slate-700"
                        >
                          Max Distance (km):
                        </label>
                        <input
                          id="shop-discovery-radius-input"
                          type="number"
                          min={0.5}
                          max={20000}
                          step={0.5}
                          value={flagValueDrafts[flag.key] ?? flag.value ?? '10'}
                          onChange={(e) =>
                            setFlagValueDrafts((prev) => ({
                              ...prev,
                              [flag.key]: e.target.value,
                            }))
                          }
                          disabled={isBusy}
                          className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSaveFlagValue(flag)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-600 text-white text-xs font-semibold hover:bg-brand-700 disabled:opacity-60"
                        >
                          <Save className="w-3.5 h-3.5" />
                          Save Radius
                        </button>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {['5', '10', '20', '50', '500', '3000'].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setFlagValueDrafts((prev) => ({
                                  ...prev,
                                  [flag.key]: preset,
                                }));
                                void handleSaveFlagValue(flag, preset);
                              }}
                              className={`px-2 py-1 rounded-md text-xs font-semibold border transition-colors ${
                                (flagValueDrafts[flag.key] ?? flag.value ?? '10') === preset
                                  ? 'bg-brand-50 border-brand-400 text-brand-700'
                                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {preset} km
                            </button>
                          ))}
                        </div>
                      </div>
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
                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:opacity-50 ${
                      flag.enabled ? 'bg-brand-600' : 'bg-slate-300'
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
