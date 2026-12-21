'use client';

import React, { useCallback, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';
import {
  buildQueryString,
  extractErrorMessage,
  extractListItems,
  useAdminQuery,
} from '../../lib/helpers';
import {
  DataTableCard,
  ErrorBanner,
  PageHeader,
  RefreshButton,
  useToast,
} from '../../components';

interface RefundRecord {
  id: string;
  amount: number | string;
  reason?: string | null;
  status: string;
  razorpayRefundId?: string | null;
  createdAt: string;
}

interface PaymentItem {
  id: string;
  provider: string;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  amount: number | string;
  currency: string;
  status: string;
  createdAt: string;
  order?: {
    id: string;
    orderNumber: string;
    status: string;
    shop?: { id: string; name: string };
    user?: { id: string; name: string | null; phone: string };
  };
  refunds?: RefundRecord[];
}

export default function PaymentsAdminPage() {
  const toast = useToast();
  const [statusFilter, setStatusFilter] = useState('');
  const [refundingId, setRefundingId] = useState<string | null>(null);

  const fetchPayments = useCallback(async () => {
    const res = await fetchWithAuth<{ items: PaymentItem[] }>(
      `/admin/payments${buildQueryString({ status: statusFilter })}`,
    );
    return extractListItems(res);
  }, [statusFilter]);

  const {
    data: payments,
    loading,
    error,
    reload: loadPayments,
  } = useAdminQuery(fetchPayments, [], 'Failed to load payments.');

  async function handleIssueRefund(payment: PaymentItem) {
    const reason = prompt('Enter auditable refund reason (e.g. Damaged item):');
    if (!reason || !reason.trim()) return;

    const amountStr = prompt(
      `Enter refund amount in INR (leave blank for full ₹${Number(payment.amount).toFixed(2)}):`,
      '',
    );
    if (amountStr === null) return;

    const parsedAmount = amountStr.trim() ? Number(amountStr.trim()) : undefined;
    if (parsedAmount !== undefined && (Number.isNaN(parsedAmount) || parsedAmount < 1)) {
      toast.warning('Refund amount must be a valid number >= 1.');
      return;
    }

    setRefundingId(payment.id);
    try {
      await fetchWithAuth('/admin/payments/refund', {
        method: 'POST',
        body: JSON.stringify({
          paymentId: payment.id,
          ...(parsedAmount !== undefined ? { amount: parsedAmount } : {}),
          reason: reason.trim(),
        }),
      });
      toast.success('Refund issued and logged to audit trail.');
      await loadPayments();
    } catch (err) {
      toast.error(`Refund failed: ${extractErrorMessage(err, 'Unable to issue refund.')}`);
    } finally {
      setRefundingId(null);
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <PageHeader
        title="Payments & Refunds Ledger"
        description="Track Razorpay settlements, webhook status, and initiate audited customer refunds."
        actions={
          <>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg shadow-xs text-slate-700 font-medium"
            >
              <option value="">All Statuses</option>
              <option value="PENDING">PENDING</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="FAILED">FAILED</option>
              <option value="REFUNDED">REFUNDED</option>
            </select>
            <RefreshButton loading={loading} onClick={loadPayments} />
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadPayments} />}

      <DataTableCard>
        <table className="w-full min-w-[780px] text-left text-sm text-slate-600">
          <thead className="bg-slate-50/70 border-b border-slate-200 text-xs uppercase font-semibold text-slate-500">
            <tr>
              <th className="px-6 py-4">Order &amp; Gateway Ref</th>
              <th className="px-6 py-4">Customer / Shop</th>
              <th className="px-6 py-4">Amount</th>
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4">Refunds</th>
              <th className="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-400">
                  Loading payments...
                </td>
              </tr>
            ) : payments.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-400">
                  No payment transactions found.
                </td>
              </tr>
            ) : (
              payments.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-900">
                      {p.order?.orderNumber || p.id.slice(0, 8)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {p.razorpayPaymentId || p.razorpayOrderId || p.provider}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-slate-800">
                      {p.order?.user?.name || p.order?.user?.phone || 'Customer'}
                    </div>
                    <div className="text-xs text-slate-500">{p.order?.shop?.name || '—'}</div>
                  </td>
                  <td className="px-6 py-4 font-bold text-slate-900">
                    ₹{Number(p.amount).toFixed(2)}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                        p.status === 'COMPLETED'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : p.status === 'REFUNDED'
                            ? 'bg-purple-50 text-purple-700 border border-purple-200'
                            : p.status === 'FAILED'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-600">
                    {p.refunds && p.refunds.length > 0 ? (
                      <div className="space-y-1">
                        {p.refunds.map((r) => (
                          <div key={r.id}>
                            ₹{Number(r.amount).toFixed(2)} ({r.status})
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400">None</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    {p.status === 'COMPLETED' && (
                      <button
                        type="button"
                        disabled={refundingId === p.id}
                        onClick={() => handleIssueRefund(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Issue Refund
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
