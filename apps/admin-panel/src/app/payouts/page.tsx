'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  DataTableCard,
  ErrorBanner,
  PageHeader,
  RefreshButton,
  StatusBadge,
  useToast,
} from '../../components';
import {
  AdminCodFloatingPartner,
  AdminPayoutLedgerEntry,
  listAdminCodFloatingCash,
  listAdminPayouts,
  recordAdminCodDeposit,
  settleAdminPayouts,
} from '../../lib/api';

function formatInr(amount: number | string): string {
  const num = Number(amount);
  return `₹${(Number.isFinite(num) ? num : 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function AdminPayoutsPage() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<'payouts' | 'cod'>('payouts');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [payouts, setPayouts] = useState<AdminPayoutLedgerEntry[]>([]);
  const [payoutSummary, setPayoutSummary] = useState({
    pendingTotal: 0,
    paidTotal: 0,
    commissionTotal: 0,
  });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [settlementRef, setSettlementRef] = useState('');
  const [settling, setSettling] = useState(false);

  const [codPartners, setCodPartners] = useState<AdminCodFloatingPartner[]>([]);
  const [codSummary, setCodSummary] = useState({
    totalFloatingCash: 0,
    overLimitCount: 0,
    partnerCount: 0,
  });
  const [depositPartnerId, setDepositPartnerId] = useState<string | null>(null);
  const [depositAmount, setDepositAmount] = useState('');
  const [depositRef, setDepositRef] = useState('');
  const [submittingDeposit, setSubmittingDeposit] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [payoutRes, codRes] = await Promise.all([
        listAdminPayouts({ limit: 50 }),
        listAdminCodFloatingCash(),
      ]);
      setPayouts(payoutRes.items ?? []);
      setPayoutSummary(payoutRes.summary);
      setCodPartners(codRes.items ?? []);
      setCodSummary(codRes.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payout ledger');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  async function handleSettleSelected() {
    if (selectedIds.length === 0 || !settlementRef.trim()) {
      toast.error('Select pending entries and enter a UTR/settlement reference.');
      return;
    }
    setSettling(true);
    try {
      const res = await settleAdminPayouts(selectedIds, settlementRef.trim());
      toast.success(`Settled ${res.settledCount} payout(s) (${res.settlementRef}).`);
      setSelectedIds([]);
      setSettlementRef('');
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to settle payouts');
    } finally {
      setSettling(false);
    }
  }

  async function handleRecordDeposit() {
    if (!depositPartnerId || !depositAmount || !depositRef.trim()) {
      toast.error('Enter deposit amount and payment reference.');
      return;
    }
    setSubmittingDeposit(true);
    try {
      await recordAdminCodDeposit({
        partnerId: depositPartnerId,
        amount: Number(depositAmount),
        reference: depositRef.trim(),
      });
      toast.success('COD cash deposit recorded successfully.');
      setDepositPartnerId(null);
      setDepositAmount('');
      setDepositRef('');
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record COD deposit');
    } finally {
      setSubmittingDeposit(false);
    }
  }

  return (
    <div className="space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        title="Payouts & COD Reconciliation"
        description="Settle vendor and delivery partner ledgers and reconcile rider COD floating cash."
        actions={<RefreshButton onClick={() => void loadData()} loading={loading} />}
      />

      {error ? <ErrorBanner message={error} onRetry={() => void loadData()} /> : null}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Pending Payouts
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-600">
            {formatInr(payoutSummary.pendingTotal)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Settled Payouts
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">
            {formatInr(payoutSummary.paidTotal)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Platform Commission
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {formatInr(payoutSummary.commissionTotal)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Fleet COD Floating Cash
          </p>
          <p className="mt-1 text-2xl font-bold text-rose-600">
            {formatInr(codSummary.totalFloatingCash)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {codSummary.overLimitCount} partner(s) over limit
          </p>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('payouts')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'payouts'
              ? 'bg-emerald-600 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Payout Ledger ({payouts.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('cod')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'cod'
              ? 'bg-emerald-600 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          COD Floating Cash ({codPartners.length})
        </button>
      </div>

      {activeTab === 'payouts' ? (
        <div className="space-y-4">
          {selectedIds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <span className="text-sm font-semibold text-emerald-900">
                {selectedIds.length} entry(s) selected
              </span>
              <input
                type="text"
                placeholder="UTR / Bank Batch Ref"
                value={settlementRef}
                onChange={(e) => setSettlementRef(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                disabled={settling}
                onClick={() => void handleSettleSelected()}
                className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {settling ? 'Settling...' : 'Mark Paid'}
              </button>
            </div>
          ) : null}

          <DataTableCard>
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading payout ledger...</div>
            ) : payouts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No payout ledger entries recorded yet.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Select</th>
                    <th className="px-4 py-3">Recipient</th>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Gross</th>
                    <th className="px-4 py-3">Commission / TDS</th>
                    <th className="px-4 py-3">Net Payout</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Ref</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {payouts.map((entry) => {
                    const canSelect = entry.status === 'PENDING' || entry.status === 'PROCESSING';
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          {canSelect ? (
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(entry.id)}
                              onChange={() => toggleSelect(entry.id)}
                            />
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {entry.recipientType === 'VENDOR'
                              ? entry.vendor?.businessName || 'Vendor'
                              : entry.partner?.user?.name || 'Delivery Partner'}
                          </div>
                          <div className="text-xs text-slate-500">{entry.recipientType}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">
                          {entry.order?.orderNumber || entry.orderId.slice(0, 8)}
                        </td>
                        <td className="px-4 py-3">{formatInr(entry.grossAmount)}</td>
                        <td className="px-4 py-3 text-slate-600">
                          {formatInr(entry.commissionAmount)} / {formatInr(entry.taxWithheld)}
                        </td>
                        <td className="px-4 py-3 font-bold text-slate-900">
                          {formatInr(entry.netPayout)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            tone={
                              entry.status === 'PAID'
                                ? 'success'
                                : entry.status === 'FAILED'
                                  ? 'danger'
                                  : 'warning'
                            }
                          >
                            {entry.status}
                          </StatusBadge>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-500">
                          {entry.settlementRef || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </DataTableCard>
        </div>
      ) : (
        <div className="space-y-4">
          {depositPartnerId ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <span className="text-sm font-semibold text-amber-900">
                Record COD Cash Deposit
              </span>
              <input
                type="number"
                min="1"
                step="0.01"
                placeholder="Amount (₹)"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="w-36 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
              <input
                type="text"
                placeholder="UPI / Bank UTR Ref"
                value={depositRef}
                onChange={(e) => setDepositRef(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                disabled={submittingDeposit}
                onClick={() => void handleRecordDeposit()}
                className="rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submittingDeposit ? 'Saving...' : 'Confirm Deposit'}
              </button>
              <button
                type="button"
                onClick={() => setDepositPartnerId(null)}
                className="text-sm font-semibold text-slate-600 hover:text-slate-900"
              >
                Cancel
              </button>
            </div>
          ) : null}

          <DataTableCard>
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Loading COD floating cash balances...
              </div>
            ) : codPartners.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No delivery partners found.
              </div>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Delivery Partner</th>
                    <th className="px-4 py-3">Floating Cash</th>
                    <th className="px-4 py-3">Limit</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {codPartners.map((partner) => (
                    <tr key={partner.partnerId} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{partner.name}</div>
                        <div className="text-xs text-slate-500">{partner.phone}</div>
                      </td>
                      <td className="px-4 py-3 font-bold text-slate-900">
                        {formatInr(partner.floatingCashBalance)}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {formatInr(partner.floatingCashLimit)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={partner.codLimitExceeded ? 'danger' : 'success'}>
                          {partner.codLimitExceeded ? 'OVER LIMIT' : 'WITHIN LIMIT'}
                        </StatusBadge>
                      </td>
                      <td className="px-4 py-3">
                        {partner.floatingCashBalance > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDepositPartnerId(partner.partnerId);
                              setDepositAmount(String(partner.floatingCashBalance));
                            }}
                            className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            Record Deposit
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Settled</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </DataTableCard>
        </div>
      )}
    </div>
  );
}
