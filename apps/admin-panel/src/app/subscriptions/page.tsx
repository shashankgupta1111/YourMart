'use client';

import React, { useEffect, useState } from 'react';
import { CreditCard, Gift, Check, ShieldCheck, RefreshCw } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';

interface PlanItem {
  id: string;
  tier: string;
  name: string;
  description?: string;
  monthlyPrice: number;
  annualPrice: number;
  maxShops: number;
  maxProductsPerShop: number;
  features: Record<string, unknown>;
}

export default function SubscriptionsAdminPage() {
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadPlans() {
    setLoading(true);
    try {
      const res = await fetchWithAuth<PlanItem[]>('/subscriptions/plans');
      setPlans(res);
    } catch {
      // Default fallback
      setPlans([
        {
          id: 'p-1',
          tier: 'STARTER',
          name: 'Starter Plan',
          description: 'For small local grocers',
          monthlyPrice: 299,
          annualPrice: 2990,
          maxShops: 1,
          maxProductsPerShop: 100,
          features: { delivery: 'VENDOR_MANAGED', staff: 1 },
        },
        {
          id: 'p-2',
          tier: 'GROWTH',
          name: 'Growth Plan',
          description: 'For growing merchants with fleet delivery & offers',
          monthlyPrice: 599,
          annualPrice: 5990,
          maxShops: 1,
          maxProductsPerShop: 500,
          features: { delivery: 'BOTH', offers: true, staff: 3 },
        },
        {
          id: 'p-3',
          tier: 'BUSINESS',
          name: 'Business Plan',
          description: 'Multi-shop retail chains & advanced analytics',
          monthlyPrice: 999,
          annualPrice: 9990,
          maxShops: 5,
          maxProductsPerShop: 2000,
          features: { delivery: 'BOTH', offers: true, analytics: 'ADVANCED', staff: 10 },
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlans();
  }, []);

  async function handleGrantComplimentary() {
    const vendorId = prompt('Enter Vendor UUID to grant complimentary subscription:');
    if (!vendorId) return;

    const planId = prompt('Enter Plan ID (or press OK for Growth Plan):', plans[1]?.id || 'p-2');
    if (!planId) return;

    const durationDays = prompt('Enter duration in days (e.g. 30):', '30');
    if (!durationDays) return;

    try {
      await fetchWithAuth('/admin/subscriptions/complimentary', {
        method: 'POST',
        body: JSON.stringify({
          vendorId,
          planId,
          durationDays: Number(durationDays),
          reason: 'Admin promotional grant',
        }),
      });
      alert('Complimentary subscription successfully granted and logged to audit trail!');
    } catch (err) {
      alert(`Error granting complimentary subscription: ${(err as Error).message}`);
    }
  }

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-8">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Vendor Subscriptions & Monetization</h1>
          <p className="text-sm text-slate-500">Tier pricing hypotheses, entitlement quotas, and complimentary subscription grants.</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleGrantComplimentary}
            className="flex items-center gap-2 px-3.5 py-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs transition-colors"
          >
            <Gift className="w-4 h-4" /> Grant Complimentary
          </button>
          <button
            onClick={loadPlans}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-xs"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((p) => (
          <div key={p.id} className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between">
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
                  ₹{Number(p.monthlyPrice).toLocaleString('en-IN')}
                  <span className="text-xs font-normal text-slate-400"> / month</span>
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Annual: ₹{Number(p.annualPrice).toLocaleString('en-IN')} / year (save 16%)
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>Max Shops: <strong className="text-slate-800">{p.maxShops}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>Max Products / Shop: <strong className="text-slate-800">{p.maxProductsPerShop}</strong></span>
                </div>
                <div className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>Delivery: <strong className="text-slate-800">{String((p.features as any)?.delivery || 'Fleet & Vendor')}</strong></span>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100">
              <span className="text-[11px] text-slate-400 block text-center">
                ID: {p.id}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
