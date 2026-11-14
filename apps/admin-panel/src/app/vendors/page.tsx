'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle, XCircle, FileText, AlertCircle, RefreshCw } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';

interface VendorItem {
  id: string;
  businessName: string;
  businessType: string;
  gstin?: string;
  status: string;
  createdAt: string;
  user: {
    name: string;
    phone: string;
    email?: string;
  };
  documents?: Array<{
    id: string;
    documentType: string;
    fileUrl: string;
  }>;
}

export default function VendorsAdminPage() {
  const [vendors, setVendors] = useState<VendorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  async function loadVendors() {
    setLoading(true);
    try {
      const res = await fetchWithAuth<VendorItem[]>('/admin/vendors');
      setVendors(res);
    } catch {
      // Demo mock data
      setVendors([
        {
          id: 'v-1',
          businessName: 'Royal Fruits & Veggies LLP',
          businessType: 'GROCERY',
          gstin: '29ABCDE1234F1Z5',
          status: 'PENDING_VERIFICATION',
          createdAt: new Date().toISOString(),
          user: { name: 'Manoj Kumar', phone: '+91 98450 11223', email: 'manoj@royalfruits.com' },
          documents: [
            { id: 'd-1', documentType: 'GST_CERTIFICATE', fileUrl: 'https://s3.yourmart.com/docs/gst.pdf' },
            { id: 'd-2', documentType: 'FSSAI_LICENSE', fileUrl: 'https://s3.yourmart.com/docs/fssai.pdf' },
          ],
        },
        {
          id: 'v-2',
          businessName: 'Bangalore Dairy Essentials',
          businessType: 'DAIRY',
          gstin: '29XYZDE9876F1Z2',
          status: 'VERIFIED',
          createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
          user: { name: 'Suresh Patel', phone: '+91 98450 55667', email: 'suresh@dairy.com' },
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadVendors();
  }, []);

  async function handleApprove(vendorId: string) {
    if (!confirm('Are you sure you want to approve this vendor? Their role will be promoted to VENDOR.')) {
      return;
    }
    setActionInProgress(vendorId);
    try {
      await fetchWithAuth(`/admin/vendors/${vendorId}/approve`, { method: 'POST' });
      alert('Vendor successfully approved!');
      loadVendors();
    } catch (err) {
      alert(`Approval error: ${(err as Error).message}`);
    } finally {
      setActionInProgress(null);
    }
  }

  async function handleReject(vendorId: string) {
    const reason = prompt('Please enter the reason for rejection:');
    if (!reason) return;

    setActionInProgress(vendorId);
    try {
      await fetchWithAuth(`/admin/vendors/${vendorId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      alert('Vendor rejected.');
      loadVendors();
    } catch (err) {
      alert(`Rejection error: ${(err as Error).message}`);
    } finally {
      setActionInProgress(null);
    }
  }

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Vendor Onboarding & KYC Reviews</h1>
          <p className="text-sm text-slate-500">Review business registration documents, GSTIN compliance, and grant shop authorization.</p>
        </div>
        <button
          onClick={loadVendors}
          className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-xs"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50/70 border-b border-slate-200 text-xs uppercase font-semibold text-slate-500">
            <tr>
              <th className="px-6 py-4">Business / Owner</th>
              <th className="px-6 py-4">Type & GSTIN</th>
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4">Documents</th>
              <th className="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {vendors.map((v) => (
              <tr key={v.id} className="hover:bg-slate-50/60 transition-colors">
                <td className="px-6 py-4">
                  <div className="font-semibold text-slate-900">{v.businessName}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {v.user.name} &bull; {v.user.phone}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="text-xs font-semibold text-slate-700">{v.businessType}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{v.gstin || 'GST Unregistered'}</div>
                </td>
                <td className="px-6 py-4">
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                      v.status === 'VERIFIED'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : v.status === 'PENDING_VERIFICATION'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {v.status}
                  </span>
                </td>
                <td className="px-6 py-4">
                  {v.documents && v.documents.length > 0 ? (
                    <div className="flex items-center gap-2">
                      {v.documents.map((d) => (
                        <a
                          key={d.id}
                          href={d.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                        >
                          <FileText className="w-3.5 h-3.5" /> {d.documentType.split('_')[0]}
                        </a>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">None uploaded</span>
                  )}
                </td>
                <td className="px-6 py-4 text-right">
                  {v.status === 'PENDING_VERIFICATION' && (
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleApprove(v.id)}
                        disabled={actionInProgress === v.id}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        onClick={() => handleReject(v.id)}
                        disabled={actionInProgress === v.id}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
