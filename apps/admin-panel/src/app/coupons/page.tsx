'use client';

import React, { useCallback } from 'react';
import { Plus } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';
import { extractErrorMessage, extractListItems, useAdminQuery } from '../../lib/helpers';
import {
  DataTableCard,
  ErrorBanner,
  PageHeader,
  RefreshButton,
  useToast,
} from '../../components';

interface CouponItem {
  id: string;
  code: string;
  discountType: string;
  discountValue: number | string;
  minOrderValue: number | string;
  maxDiscount?: number | string | null;
  validUntil: string;
  isActive: boolean;
}

export default function CouponsAdminPage() {
  const toast = useToast();

  const fetchCoupons = useCallback(async () => {
    const res = await fetchWithAuth<CouponItem[]>('/admin/coupons');
    return extractListItems(res);
  }, []);

  const {
    data: coupons,
    loading,
    error,
    reload: loadCoupons,
  } = useAdminQuery(fetchCoupons, [], 'Failed to load coupons.');

  async function handleCreateCoupon() {
    const code = prompt('Enter coupon promo code (e.g. FESTIVE20):');
    if (!code || !code.trim()) return;

    const discountType = prompt('Discount type: PERCENTAGE or FIXED:', 'PERCENTAGE');
    if (!discountType) return;
    const normalizedType = discountType.trim().toUpperCase();
    if (normalizedType !== 'PERCENTAGE' && normalizedType !== 'FIXED') {
      toast.warning('Discount type must be PERCENTAGE or FIXED.');
      return;
    }

    const discountValue = prompt('Discount value (e.g. 20 for 20% or 50 for ₹50):', '20');
    if (!discountValue) return;
    const parsedDiscountValue = Number(discountValue.trim());
    if (Number.isNaN(parsedDiscountValue) || parsedDiscountValue < 1) {
      toast.warning('Discount value must be a valid number >= 1.');
      return;
    }

    const minOrderValue = prompt('Minimum order value (e.g. 250):', '250');
    if (!minOrderValue) return;
    const parsedMinOrderValue = Number(minOrderValue.trim());
    if (Number.isNaN(parsedMinOrderValue) || parsedMinOrderValue < 0) {
      toast.warning('Minimum order value must be a valid number >= 0.');
      return;
    }

    try {
      await fetchWithAuth('/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim(),
          discountType: normalizedType,
          discountValue: parsedDiscountValue,
          minOrderValue: parsedMinOrderValue,
          validFrom: new Date().toISOString(),
          validUntil: new Date(Date.now() + 86400000 * 30).toISOString(),
          isActive: true,
        }),
      });
      toast.success(`Coupon "${code.trim().toUpperCase()}" created.`);
      await loadCoupons();
    } catch (err) {
      toast.error(`Error creating coupon: ${extractErrorMessage(err, 'Unable to create coupon.')}`);
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <PageHeader
        title="Promotional Coupons"
        description="Configure marketplace promo codes, cart thresholds, and discount caps."
        actions={
          <>
            <button
              type="button"
              onClick={handleCreateCoupon}
              className="flex items-center gap-2 px-3.5 py-2 text-sm font-semibold bg-brand-600 hover:bg-brand-700 text-white rounded-lg shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" /> Create Coupon
            </button>
            <RefreshButton loading={loading} onClick={loadCoupons} />
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadCoupons} />}

      <DataTableCard>
        <table className="w-full min-w-[700px] text-left text-sm text-slate-600">
          <thead className="bg-slate-50/70 border-b border-slate-200 text-xs uppercase font-semibold text-slate-500">
            <tr>
              <th className="px-6 py-4">Promo Code</th>
              <th className="px-6 py-4">Discount</th>
              <th className="px-6 py-4">Min Order</th>
              <th className="px-6 py-4">Max Discount</th>
              <th className="px-6 py-4">Valid Until</th>
              <th className="px-6 py-4 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-400">
                  Loading coupons...
                </td>
              </tr>
            ) : coupons.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-400">
                  No promotional coupons created yet.
                </td>
              </tr>
            ) : (
              coupons.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-6 py-4 font-bold text-slate-900 tracking-wide">
                    <span className="px-2.5 py-1 rounded bg-slate-100 text-slate-800 border border-slate-200 font-mono">
                      {c.code}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-slate-800 font-semibold">
                    {c.discountType === 'PERCENTAGE'
                      ? `${Number(c.discountValue)}% OFF`
                      : `₹${Number(c.discountValue)} OFF`}
                  </td>
                  <td className="px-6 py-4 text-slate-600">₹{Number(c.minOrderValue)}</td>
                  <td className="px-6 py-4 text-slate-600">
                    {c.maxDiscount ? `₹${Number(c.maxDiscount)}` : 'No cap'}
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-400">
                    {new Date(c.validUntil).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                        c.isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {c.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </DataTableCard>
    </div>
  );
}
