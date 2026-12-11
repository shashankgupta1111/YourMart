'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Truck, CheckCircle2, RefreshCw } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';
import { ErrorBanner } from '../../components/page-feedback';

interface DriverItem {
  id: string;
  vehicleType: string;
  isOnline: boolean;
  isVerified: boolean;
  lastLocationAt?: string | null;
  user?: {
    name: string | null;
    phone: string;
  };
}

export default function DeliveryAdminPage() {
  const [drivers, setDrivers] = useState<DriverItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWithAuth<DriverItem[]>('/admin/delivery/partners');
      setDrivers(Array.isArray(res) ? res : []);
    } catch (err) {
      setError((err as Error).message || 'Failed to load delivery partners.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDrivers();
  }, [loadDrivers]);

  async function handleApprove(driverId: string) {
    if (
      !confirm(
        'Approve this driver KYC? They will be permitted to go online and accept delivery dispatches.',
      )
    ) {
      return;
    }

    setApprovingId(driverId);
    try {
      await fetchWithAuth(`/admin/delivery/partners/${driverId}/approve`, { method: 'POST' });
      await loadDrivers();
    } catch (err) {
      alert(`Approval error: ${(err as Error).message}`);
    } finally {
      setApprovingId(null);
    }
  }

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Delivery Fleet Management
          </h1>
          <p className="text-sm text-slate-500">
            Monitor driver availability, vehicle credentials, and KYC verification approvals.
          </p>
        </div>
        <button
          type="button"
          onClick={loadDrivers}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-xs disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadDrivers} />}

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50/70 border-b border-slate-200 text-xs uppercase font-semibold text-slate-500">
            <tr>
              <th className="px-6 py-4">Driver Name &amp; Contact</th>
              <th className="px-6 py-4">Vehicle Type</th>
              <th className="px-6 py-4">Online Status</th>
              <th className="px-6 py-4">KYC Verification</th>
              <th className="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-400">
                  Loading delivery fleet...
                </td>
              </tr>
            ) : drivers.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-400">
                  No delivery partners registered yet.
                </td>
              </tr>
            ) : (
              drivers.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-900">
                      {d.user?.name || 'Delivery Partner'}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{d.user?.phone}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                      <Truck className="w-3.5 h-3.5" /> {d.vehicleType}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                        d.isOnline
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          d.isOnline ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      {d.isOnline ? 'Online' : 'Offline'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                        d.isVerified
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {d.isVerified ? 'Verified' : 'Pending Approval'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    {!d.isVerified && (
                      <button
                        type="button"
                        disabled={approvingId === d.id}
                        onClick={() => handleApprove(d.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-xs disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve KYC
                      </button>
                    )}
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
