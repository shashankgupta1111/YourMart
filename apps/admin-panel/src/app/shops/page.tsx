'use client';

import React, { useEffect, useState } from 'react';
import { Store, MapPin, RefreshCw, CheckCircle2, Ban } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';

interface ShopItem {
  id: string;
  name: string;
  street: string;
  city: string;
  deliveryRadiusKm: number;
  isOpen: boolean;
  minOrderAmount: number;
  createdAt: string;
  vendor: {
    businessName: string;
    user: { name: string; phone: string };
  };
}

export default function ShopsAdminPage() {
  const [shops, setShops] = useState<ShopItem[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadShops() {
    setLoading(true);
    try {
      const res = await fetchWithAuth<ShopItem[]>('/admin/shops');
      setShops(res);
    } catch {
      // Demo mock
      setShops([
        {
          id: 'shp-1',
          name: 'Fresh Greens Superstore',
          street: '12th Main Road, Indiranagar',
          city: 'Bangalore',
          deliveryRadiusKm: 8,
          isOpen: true,
          minOrderAmount: 150,
          createdAt: new Date().toISOString(),
          vendor: {
            businessName: 'Royal Fruits & Veggies LLP',
            user: { name: 'Manoj Kumar', phone: '+91 98450 11223' },
          },
        },
        {
          id: 'shp-2',
          name: 'Bangalore Dairy Essentials',
          street: 'Koramangala 4th Block',
          city: 'Bangalore',
          deliveryRadiusKm: 5,
          isOpen: true,
          minOrderAmount: 99,
          createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
          vendor: {
            businessName: 'Bangalore Dairy Essentials',
            user: { name: 'Suresh Patel', phone: '+91 98450 55667' },
          },
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadShops();
  }, []);

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Shop Governance & Locations</h1>
          <p className="text-sm text-slate-500">Monitor shop operating hours, delivery radius coverage, and merchant performance.</p>
        </div>
        <button
          onClick={loadShops}
          className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-xs"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50/70 border-b border-slate-200 text-xs uppercase font-semibold text-slate-500">
            <tr>
              <th className="px-6 py-4">Shop Name</th>
              <th className="px-6 py-4">Vendor Partner</th>
              <th className="px-6 py-4">Location & Delivery Range</th>
              <th className="px-6 py-4">Min Order</th>
              <th className="px-6 py-4 text-right">Storefront Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shops.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50/60 transition-colors">
                <td className="px-6 py-4">
                  <div className="font-semibold text-slate-900">{s.name}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{s.street}</div>
                </td>
                <td className="px-6 py-4">
                  <div className="font-medium text-slate-800">{s.vendor.businessName}</div>
                  <div className="text-xs text-slate-500">{s.vendor.user.name} ({s.vendor.user.phone})</div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-1.5 text-xs text-slate-700">
                    <MapPin className="w-3.5 h-3.5 text-rose-500" /> {s.city}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Delivery Radius: <strong className="text-slate-700">{s.deliveryRadiusKm} km</strong>
                  </div>
                </td>
                <td className="px-6 py-4 font-semibold text-slate-800">
                  ₹{s.minOrderAmount}
                </td>
                <td className="px-6 py-4 text-right">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                      s.isOpen
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${s.isOpen ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    {s.isOpen ? 'Open & Active' : 'Temporarily Closed'}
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
