'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, RefreshCw, CheckCircle2, ShieldAlert } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';
import { ErrorBanner } from '../../components/page-feedback';

interface ShopItem {
  id: string;
  name: string;
  street: string;
  city: string;
  deliveryRadiusKm: number | string;
  isOpen: boolean;
  isVerified: boolean;
  minOrderAmount: number | string;
  createdAt: string;
  vendor: {
    id?: string;
    businessName: string;
    ownerName?: string;
    user?: { name?: string | null; phone?: string };
  };
}

interface ShopsListResponse {
  items: ShopItem[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export default function ShopsAdminPage() {
  const [shops, setShops] = useState<ShopItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadShops = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWithAuth<ShopsListResponse | ShopItem[]>('/admin/shops');
      setShops(Array.isArray(res) ? res : res.items ?? []);
    } catch (err) {
      setError((err as Error).message || 'Failed to load shops.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadShops();
  }, [loadShops]);

  async function toggleVerify(shop: ShopItem) {
    const nextState = !shop.isVerified;
    const verb = nextState ? 'verify' : 'unverify';
    if (!confirm(`Are you sure you want to ${verb} "${shop.name}"?`)) {
      return;
    }

    setUpdatingId(shop.id);
    try {
      await fetchWithAuth(`/admin/shops/${shop.id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ isVerified: nextState }),
      });
      await loadShops();
    } catch (err) {
      alert(`Error updating shop verification: ${(err as Error).message}`);
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Shop Governance &amp; Locations
          </h1>
          <p className="text-sm text-slate-500">
            Monitor shop operating status, delivery radius coverage, and marketplace verification.
          </p>
        </div>
        <button
          type="button"
          onClick={loadShops}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-xs disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadShops} />}

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50/70 border-b border-slate-200 text-xs uppercase font-semibold text-slate-500">
            <tr>
              <th className="px-6 py-4">Shop Name</th>
              <th className="px-6 py-4">Vendor Partner</th>
              <th className="px-6 py-4">Location &amp; Delivery Range</th>
              <th className="px-6 py-4">Min Order</th>
              <th className="px-6 py-4">Storefront</th>
              <th className="px-6 py-4 text-right">Verification</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-400">
                  Loading shops...
                </td>
              </tr>
            ) : shops.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-400">
                  No shops registered yet.
                </td>
              </tr>
            ) : (
              shops.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-900">{s.name}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{s.street}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-slate-800">{s.vendor?.businessName}</div>
                    <div className="text-xs text-slate-500">
                      {s.vendor?.ownerName || s.vendor?.user?.name || 'Merchant'}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1.5 text-xs text-slate-700">
                      <MapPin className="w-3.5 h-3.5 text-rose-500" /> {s.city}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      Delivery Radius:{' '}
                      <strong className="text-slate-700">{Number(s.deliveryRadiusKm)} km</strong>
                    </div>
                  </td>
                  <td className="px-6 py-4 font-semibold text-slate-800">
                    ₹{Number(s.minOrderAmount)}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        s.isOpen
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500 border border-slate-200'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          s.isOpen ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      {s.isOpen ? 'Open' : 'Closed'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      type="button"
                      disabled={updatingId === s.id}
                      onClick={() => toggleVerify(s)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-50 ${
                        s.isVerified
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      {s.isVerified ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-3.5 h-3.5" /> Verify Shop
                        </>
                      )}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
