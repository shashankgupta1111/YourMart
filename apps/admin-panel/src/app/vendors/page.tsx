'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle, XCircle, FileText, RefreshCw, Plus, X } from 'lucide-react';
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
  const [showAddModal, setShowAddModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [formState, setFormState] = useState({
    businessName: '',
    ownerName: '',
    phone: '',
    email: '',
    gstin: '',
    pan: '',
  });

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

  async function handleCreateVendor(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      await fetchWithAuth('/admin/vendors', {
        method: 'POST',
        body: JSON.stringify({
          businessName: formState.businessName.trim(),
          ownerName: formState.ownerName.trim(),
          phone: formState.phone.trim(),
          ...(formState.email.trim() ? { email: formState.email.trim() } : {}),
          ...(formState.gstin.trim() ? { gstin: formState.gstin.trim() } : {}),
          ...(formState.pan.trim() ? { pan: formState.pan.trim() } : {}),
        }),
      });
      setShowAddModal(false);
      setFormState({
        businessName: '',
        ownerName: '',
        phone: '',
        email: '',
        gstin: '',
        pan: '',
      });
      await loadVendors();
    } catch (err) {
      setCreateError((err as Error).message || 'Failed to add vendor partner.');
    } finally {
      setCreating(false);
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
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setShowAddModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" /> Add Vendor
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
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Add Vendor Partner</h2>
                <p className="text-xs text-slate-500">
                  Manually onboard and immediately approve a vendor partner account.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateVendor(e)} className="p-6 space-y-4">
              {createError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Business Name *
                </label>
                <input
                  type="text"
                  required
                  value={formState.businessName}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, businessName: e.target.value }))
                  }
                  placeholder="e.g. Sharma Fresh Mart LLP"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Owner Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.ownerName}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, ownerName: e.target.value }))
                    }
                    placeholder="e.g. Rajesh Sharma"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={formState.phone}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, phone: e.target.value }))
                    }
                    placeholder="9876543210"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email (Optional)
                </label>
                <input
                  type="email"
                  value={formState.email}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, email: e.target.value }))
                  }
                  placeholder="owner@business.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    value={formState.gstin}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, gstin: e.target.value }))
                    }
                    placeholder="29ABCDE1234F1Z5"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PAN (Optional)
                  </label>
                  <input
                    type="text"
                    value={formState.pan}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, pan: e.target.value }))
                    }
                    placeholder="ABCDE1234F"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"
                >
                  {creating ? 'Creating...' : 'Create & Approve Vendor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
