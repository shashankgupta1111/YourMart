'use client';

import React, { useCallback, useState } from 'react';
import { CheckCircle, XCircle, FileText, Plus, X } from 'lucide-react';
import {
  sanitizeIndianPhoneInput,
  validateIndianPhoneInput,
} from '@yourmart/shared-utils';
import { fetchWithAuth } from '../../lib/api';
import {
  buildQueryString,
  extractErrorMessage,
  extractListItems,
  sanitizeExternalUrl,
  useAdminQuery,
} from '../../lib/helpers';
import {
  DataTableCard,
  ErrorBanner,
  PageHeader,
  RefreshButton,
  useToast,
} from '../../components';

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
  const toast = useToast();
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

  const fetchVendors = useCallback(async () => {
    const res = await fetchWithAuth<VendorsListResponse | VendorItem[]>(
      `/admin/vendors${buildQueryString({ status: statusFilter })}`,
    );
    return extractListItems(res);
  }, [statusFilter]);

  const {
    data: vendors,
    loading,
    error,
    reload: loadVendors,
  } = useAdminQuery(fetchVendors, [], 'Failed to load vendors.');

  async function handleInspectDocuments(vendorId: string) {
    try {
      const detail = await fetchWithAuth<VendorItem>(`/admin/vendors/${vendorId}`);
      setLoadedDocs((prev) => ({
        ...prev,
        [vendorId]: detail.documents ?? [],
      }));
    } catch (err) {
      toast.error(`Failed to load documents: ${extractErrorMessage(err, 'Unable to load documents.')}`);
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
      toast.success('Vendor approved successfully.');
      await loadVendors();
    } catch (err) {
      toast.error(`Approval error: ${extractErrorMessage(err, 'Unable to approve vendor.')}`);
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
      toast.info('Vendor application rejected.');
      await loadVendors();
    } catch (err) {
      toast.error(`Rejection error: ${extractErrorMessage(err, 'Unable to reject vendor.')}`);
    } finally {
      setActionInProgress(null);
    }
  }

  async function handleCreateVendor(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    const phoneValidation = validateIndianPhoneInput(formState.phone, { live: false });
    if (!phoneValidation.isValid) {
      setCreateError(
        phoneValidation.error ?? 'Please enter a valid 10-digit Indian mobile number starting with 6-9.',
      );
      return;
    }
    const cleanedPhone = phoneValidation.normalized;
    setCreating(true);
    try {
      await fetchWithAuth('/admin/vendors', {
        method: 'POST',
        body: JSON.stringify({
          businessName: formState.businessName.trim(),
          ownerName: formState.ownerName.trim(),
          phone: cleanedPhone,
          ...(formState.email.trim() ? { email: formState.email.trim() } : {}),
          ...(formState.gstin.trim() ? { gstin: formState.gstin.trim() } : {}),
          ...(formState.pan.trim() ? { pan: formState.pan.trim() } : {}),
        }),
      });
      setShowAddModal(false);
      toast.success('Vendor partner onboarded and approved.');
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
      setCreateError(extractErrorMessage(err, 'Failed to add vendor partner.'));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <PageHeader
        title="Vendor Onboarding & KYC Reviews"
        description="Review business registration documents, GSTIN compliance, and grant shop authorization."
        actions={
          <>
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
            <RefreshButton loading={loading} onClick={loadVendors} />
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setShowAddModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-brand-600 text-white rounded-lg hover:bg-brand-700 shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" /> Add Vendor
            </button>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadVendors} />}

      <DataTableCard>
        <table className="w-full min-w-[780px] text-left text-sm text-slate-600">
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
                          {docs.map((d) => {
                            const safeHref = sanitizeExternalUrl(d.fileUrl);
                            if (!safeHref) {
                              return (
                                <span
                                  key={d.id}
                                  className="inline-flex items-center gap-1 text-xs text-slate-400"
                                >
                                  <FileText className="w-3.5 h-3.5" /> {d.documentType}
                                </span>
                              );
                            }
                            return (
                              <a
                                key={d.id}
                                href={safeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                              >
                                <FileText className="w-3.5 h-3.5" /> {d.documentType}
                              </a>
                            );
                          })}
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
      </DataTableCard>
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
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

            <form onSubmit={(e) => void handleCreateVendor(e)} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={10}
                    pattern="[6-9][0-9]{9}"
                    title="Enter a valid 10-digit Indian mobile number starting with 6-9"
                    value={formState.phone}
                    onChange={(e) =>
                      setFormState((s) => ({
                        ...s,
                        phone: sanitizeIndianPhoneInput(e.target.value),
                      }))
                    }
                    placeholder="9876543210"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  />
                  {validateIndianPhoneInput(formState.phone, { live: true }).error && (
                    <p className="mt-1 text-xs text-rose-600">
                      {validateIndianPhoneInput(formState.phone, { live: true }).error}
                    </p>
                  )}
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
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
                  className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 disabled:opacity-60"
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
