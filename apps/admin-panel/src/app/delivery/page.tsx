'use client';

import React, { useCallback, useState } from 'react';
import { Truck, CheckCircle2 } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';
import { extractErrorMessage, extractListItems, useAdminQuery } from '../../lib/helpers';
import {
  DataTableCard,
  ErrorBanner,
  PageHeader,
  RefreshButton,
  useToast,
} from '../../components';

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
  const toast = useToast();
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const fetchDrivers = useCallback(async () => {
    const res = await fetchWithAuth<DriverItem[]>('/admin/delivery/partners');
    return extractListItems(res);
  }, []);

  const {
    data: drivers,
    loading,
    error,
    reload: loadDrivers,
  } = useAdminQuery(fetchDrivers, [], 'Failed to load delivery partners.');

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
      toast.success('Delivery partner approved successfully.');
      await loadDrivers();
    } catch (err) {
      toast.error(`Approval error: ${extractErrorMessage(err, 'Unable to approve partner.')}`);
    } finally {
      setApprovingId(null);
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <PageHeader
        title="Delivery Fleet Management"
        description="Monitor driver availability, vehicle credentials, and KYC verification approvals."
        actions={<RefreshButton loading={loading} onClick={loadDrivers} />}
      />

      {error && <ErrorBanner message={error} onRetry={loadDrivers} />}

      <DataTableCard>
        <table className="w-full min-w-[680px] text-left text-sm text-slate-600">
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
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 text-white hover:bg-brand-700 transition-colors shadow-xs disabled:opacity-50"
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
      </DataTableCard>
    </div>
  );
}
