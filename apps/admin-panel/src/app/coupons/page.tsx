'use client';

import React, { useEffect, useState } from 'react';
import { TicketPercent, Plus, RefreshCw } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';

interface CouponItem {
  id: string;
  code: string;
  discountType: string;
  discountValue: number;
  minOrderValue: number;
  maxDiscount?: number;
  validUntil: string;
  isActive: boolean;
}

export default function CouponsAdminPage() {
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadCoupons() {
    setLoading(true);
    try {
      const res = await fetchWithAuth<CouponItem[]>('/admin/coupons');
      setCoupons(res);
    } catch {
      // Demo mock
      setCoupons([
        {
          id: 'cpn-1',
          code: 'WELCOME50',
          discountType: 'PERCENTAGE',
          discountValue: 50,
          minOrderValue: 200,
          maxDiscount: 100,
          validUntil: new Date(Date.now() + 86400000 * 30).toISOString(),
          isActive: true,
        },
        {
          id: 'cpn-2',
          code: 'FREESHIP',
          discountType: 'FIXED',
          discountValue: 40,
          minOrderValue: 350,
          validUntil: new Date(Date.now() + 86400000 * 15).toISOString(),
          isActive: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCoupons();
  }, []);

  async function handleCreateCoupon() {
    const code = prompt('Enter coupon promo code (e.g. FESTIVE20):');
    if (!code) return;

    const discountType = prompt('Discount type: PERCENTAGE or FIXED:', 'PERCENTAGE');
    if (!discountType) return;

    const discountValue = prompt('Discount value (e.g. 20 for 20% or 50 for ₹50):', '20');
    if (!discountValue) return;

    const minOrderValue = prompt('Minimum order value (e.g. 250):', '250');
    if (!minOrderValue) return;

    try {
      await fetchWithAuth('/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code,
          discountType: discountType.toUpperCase(),
          discountValue: Number(discountValue),
          minOrderValue: Number(minOrderValue),
          validFrom: new Date().toISOString(),
          validUntil: new Date(Date.now() + 86400000 * 30).toISOString(),
          isActive: true,
        }),
      });
      alert('Coupon created successfully!');
      loadCoupons();
    } catch (err) {
      alert(`Error creating coupon: ${(err as Error).message}`);
    }
  }

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Promotional Coupons</h1>
          <p className="text-sm text-slate-500">Configure marketplace promo codes, cart thresholds, and discount caps.</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleCreateCoupon}
            className="flex items-center gap-2 px-3.5 py-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" /> Create Coupon
          </button>
          <button
            onClick={loadCoupons}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-xs"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-left text-sm text-slate-600">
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
            {coupons.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50/60 transition-colors">
                <td className="px-6 py-4 font-bold text-slate-900 tracking-wide">
                  <span className="px-2.5 py-1 rounded bg-slate-100 text-slate-800 border border-slate-200 font-mono">
                    {c.code}
                  </span>
                </td>
                <td className="px-6 py-4 text-slate-800 font-semibold">
                  {c.discountType === 'PERCENTAGE' ? `${c.discountValue}% OFF` : `₹${c.discountValue} OFF`}
                </td>
                <td className="px-6 py-4 text-slate-600">
                  ₹{c.minOrderValue}
                </td>
                <td className="px-6 py-4 text-slate-600">
                  {c.maxDiscount ? `₹${c.maxDiscount}` : 'No cap'}
                </td>
                <td className="px-6 py-4 text-xs text-slate-400">
                  {new Date(c.validUntil).toLocaleDateString()}
                </td>
                <td className="px-6 py-4 text-right">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                      c.isActive ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {c.isActive ? 'Active' : 'Expired'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
