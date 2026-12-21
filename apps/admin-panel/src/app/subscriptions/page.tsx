'use client';

import React, { useCallback } from 'react';
import { CreditCard, Gift, Check } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';
import {
  extractErrorMessage,
  extractListItems,
  formatInr,
  useAdminQuery,
} from '../../lib/helpers';
import { ErrorBanner, PageHeader, RefreshButton, useToast } from '../../components';

interface PlanFeatures {
  delivery?: string;
  deliveryModes?: string[];
  offers?: boolean;
  analytics?: string;
  staffAccounts?: number;
}

interface PlanItem {
  id: string;
  tier: string;
  name: string;
  description?: string | null;
  monthlyPrice: number | string;
  annualPrice: number | string;
  maxShops: number;
  maxProductsPerShop: number;
  features?: PlanFeatures | null;
}

function formatDeliveryFeature(features?: PlanFeatures | null): string {
  if (!features) return 'Fleet & Vendor';
  if (Array.isArray(features.deliveryModes) && features.deliveryModes.length > 0) {
    return features.deliveryModes.join(', ');
  }
  if (typeof features.delivery === 'string' && features.delivery.length > 0) {
    return features.delivery;
  }
  return 'Fleet & Vendor';
}

export default function SubscriptionsAdminPage() {
  const toast = useToast();

  const fetchPlans = useCallback(async () => {
    const res = await fetchWithAuth<PlanItem[]>('/subscriptions/plans');
    return extractListItems(res);
  }, []);

  const {
    data: plans,
    loading,
    error,
    reload: loadPlans,
  } = useAdminQuery(fetchPlans, [], 'Failed to load subscription plans.');

  async function handleGrantComplimentary() {
    const vendorId = prompt('Enter Vendor UUID to grant complimentary subscription:');
    if (!vendorId || !vendorId.trim()) return;

    const planId = prompt('Enter Plan ID:', plans[1]?.id || plans[0]?.id || '');
    if (!planId || !planId.trim()) return;

    const durationDays = prompt('Enter duration in days (e.g. 30):', '30');
    if (!durationDays) return;
    const parsedDays = Number(durationDays.trim());
    if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 365) {
      toast.warning('Duration must be a whole number between 1 and 365 days.');
      return;
    }

    try {
      await fetchWithAuth('/admin/subscriptions/complimentary', {
        method: 'POST',
        body: JSON.stringify({
          vendorId: vendorId.trim(),
          planId: planId.trim(),
          durationDays: parsedDays,
          reason: 'Admin promotional grant',
        }),
      });
      toast.success('Complimentary subscription granted and logged to audit trail.');
    } catch (err) {
      toast.error(
        `Error granting complimentary subscription: ${extractErrorMessage(err, 'Unable to grant subscription.')}`,
      );
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6 sm:space-y-8">
      <PageHeader
        title="Vendor Subscriptions & Monetization"
        description="Tier pricing, entitlement quotas, and complimentary subscription grants."
        actions={
          <>
            <button
              type="button"
              onClick={handleGrantComplimentary}
              className="flex items-center gap-2 px-3.5 py-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs transition-colors"
            >
              <Gift className="w-4 h-4" /> Grant Complimentary
            </button>
            <RefreshButton loading={loading} onClick={loadPlans} />
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadPlans} />}

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-400">
          Loading subscription plans...
        </div>
      ) : plans.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-400">
          No subscription plans configured.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((p) => (
            <div
              key={p.id}
              className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {p.tier}
                  </span>
                  <CreditCard className="w-4 h-4 text-slate-400" />
                </div>
                <h2 className="text-xl font-bold text-slate-900">{p.name}</h2>
                <p className="text-xs text-slate-500 mt-1">{p.description}</p>

                <div className="my-6">
                  <div className="text-3xl font-black text-slate-900">
                    {formatInr(p.monthlyPrice)}
                    <span className="text-xs font-normal text-slate-400"> / month</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Annual: {formatInr(p.annualPrice)} / year
                  </div>
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>
                      Max Shops: <strong className="text-slate-800">{p.maxShops}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>
                      Max Products / Shop:{' '}
                      <strong className="text-slate-800">{p.maxProductsPerShop}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>
                      Delivery:{' '}
                      <strong className="text-slate-800">
                        {formatDeliveryFeature(p.features)}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100">
                <span className="text-[11px] text-slate-400 block text-center font-mono">
                  ID: {p.id}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
