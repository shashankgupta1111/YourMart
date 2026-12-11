'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle, XCircle, FileText, RefreshCw } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';
import { ErrorBanner } from '../../components/page-feedback';

interface VendorDocument {
  id: string;
  documentType: string;
  fileUrl: string;
}

interface VendorItem {
  id: string;
  businessName: string;
  ownerName?: string;
  gstin?: string | null;
  pan?: string | null;
  verificationStatus: string;
  createdAt: string;
  user: {
    id?: string;
    name?: string | null;
    phone: string;
    email?: string | null;
  };
  _count?: {
    documents: number;
    shops: number;
  };
  documents?: VendorDocument[];
}

interface VendorsListResponse {
  items: VendorItem[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export default function VendorsAdminPage() {
  const [vendors, setVendors] = useState<VendorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [loadedDocs, setLoadedDocs] = useState<Record<string, VendorDocument[]>>({});

  const loadVendors = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const endpoint = statusFilter
        ? `/admin/vendors?status=${encodeURIComponent(statusFilter)}`
        : '/admin/vendors';
      const res = await fetchWithAuth<VendorsListResponse | VendorItem[]>(endpoint);
      const list = Array.isArray(res) ? res : res.items ?? [];
      setVendors(list);
    } catch (err) {
      setError((err as Error).message || 'Failed to load vendors.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadVendors();
  }, [loadVendors]);

  async function handleInspectDocuments(vendorId: string) {
    try {
      const detail = await fetchWithAuth<VendorItem>(`/admin/vendors/${vendorId}`);
      setLoadedDocs((prev) => ({
        ...prev,
        [vendorId]: detail.documents ?? [],
      }));
    } catch (err) {
      alert(`Failed to load documents: ${(err as Error).message}`);
    }
  }

  async function handleApprove(vendorId: string) {
    if (
      !confirm(
        'Are you sure you want to approve this vendor? Their KYC status will be marked APPROVED.',
      )
    ) {
      return;
    }
    setActionInProgress(vendorId);
    try {
      await fetchWithAuth(`/admin/vendors/${vendorId}/approve`, { method: 'POST' });
      await loadVendors();
    } catch (err) {
      alert(`Approval error: ${(err as Error).message}`);
    } finally {
      setActionInProgress(null);
    }
  }

  async function handleReject(vendorId: string) {
    const reason = prompt('Please enter the reason for rejection:');
    if (!reason || !reason.trim()) return;

    setActionInProgress(vendorId);
    try {
      await fetchWithAuth(`/admin/vendors/${vendorId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      });
      await loadVendors();
    } catch (err) {
      alert(`Rejection error: ${(err as Error).message}`);
    } finally {
      setActionInProgress(null);
    }
  }

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Vendor Onboarding &amp; KYC Reviews
          </h1>
          <p className="text-sm text-slate-500">
            Review business registration documents, GSTIN compliance, and grant shop authorization.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg shadow-xs text-slate-700 font-medium"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="APPROVED">APPROVED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
          <button
            type="button"
            onClick={loadVendors}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-xs disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadVendors} />}

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50/70 border-b border-slate-200 text-xs uppercase font-semibold text-slate-500">
            <tr>
              <th className="px-6 py-4">Business / Owner</th>
              <th className="px-6 py-4">Tax &amp; PAN</th>
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4">Documents</th>
              <th className="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-400">
                  Loading vendor applications...
                </td>
              </tr>
            ) : vendors.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-400">
                  No vendor applications match the current filter.
                </td>
              </tr>
            ) : (
              vendors.map((v) => {
                const docs = v.documents ?? loadedDocs[v.id];
                const docCount = docs?.length ?? v._count?.documents ?? 0;
                const isPending = v.verificationStatus === 'PENDING';

                return (
                  <tr key={v.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-semibold text-slate-900">{v.businessName}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {v.ownerName || v.user?.name || 'Owner'} &bull; {v.user?.phone}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-xs font-semibold text-slate-700">
                        GSTIN: {v.gstin || 'Unregistered'}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        PAN: {v.pan || 'Not provided'}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                          v.verificationStatus === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : isPending
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {v.verificationStatus}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {docs && docs.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {docs.map((d) => (
                            <a
                              key={d.id}
                              href={d.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                            >
                              <FileText className="w-3.5 h-3.5" /> {d.documentType}
                            </a>
                          ))}
                        </div>
                      ) : docCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => handleInspectDocuments(v.id)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" /> View {docCount} document
                          {docCount === 1 ? '' : 's'}
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">None uploaded</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {isPending && (
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleApprove(v.id)}
                            disabled={actionInProgress === v.id}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors disabled:opacity-50"
                          >
                            <CheckCircle className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReject(v.id)}
                            disabled={actionInProgress === v.id}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
