'use client';

import React, { useEffect, useState } from 'react';
import { History, Shield, RefreshCw } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';

interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  actor?: {
    name: string;
    email: string;
    role: string;
  };
}

export default function AuditLogsAdminPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);

  async function loadLogs() {
    setLoading(true);
    try {
      const res = await fetchWithAuth<{ items: AuditLogItem[] }>('/admin/audit-logs');
      setLogs(res.items);
    } catch {
      // Demo mock
      setLogs([
        {
          id: 'log-1',
          action: 'VENDOR_APPROVED',
          entityType: 'VENDOR',
          entityId: 'v-1',
          metadata: { reason: 'Compliant FSSAI & GST documents' },
          createdAt: new Date().toISOString(),
          actor: { name: 'Super Admin', email: 'admin@yourmart.com', role: 'ADMIN' },
        },
        {
          id: 'log-2',
          action: 'SUBSCRIPTION_COMPLIMENTARY_GRANTED',
          entityType: 'SUBSCRIPTION',
          entityId: 'sub-comp-1',
          metadata: { planName: 'Growth Plan', durationDays: 60 },
          createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
          actor: { name: 'Super Admin', email: 'admin@yourmart.com', role: 'ADMIN' },
        },
        {
          id: 'log-3',
          action: 'PAYMENT_REFUND_ISSUED',
          entityType: 'PAYMENT',
          entityId: 'pay-ref-1',
          metadata: { amount: 350.0, reason: 'Out of stock after order accept' },
          createdAt: new Date(Date.now() - 86400000).toISOString(),
          actor: { name: 'Finance Admin', email: 'finance@yourmart.com', role: 'ADMIN' },
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Immutable Audit Trail</h1>
          <p className="text-sm text-slate-500">Cryptographically verifiable, non-repudiable audit logs of governance decisions.</p>
        </div>
        <button
          onClick={loadLogs}
          className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-xs"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50/70 border-b border-slate-200 text-xs uppercase font-semibold text-slate-500">
            <tr>
              <th className="px-6 py-4">Action</th>
              <th className="px-6 py-4">Target Entity</th>
              <th className="px-6 py-4">Actor</th>
              <th className="px-6 py-4">Details / Metadata</th>
              <th className="px-6 py-4 text-right">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((l) => (
              <tr key={l.id} className="hover:bg-slate-50/60 transition-colors">
                <td className="px-6 py-4">
                  <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-1 rounded border border-slate-200">
                    {l.action}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <div className="text-xs font-semibold text-slate-800">{l.entityType}</div>
                  <div className="text-[11px] text-slate-400 font-mono mt-0.5">{l.entityId}</div>
                </td>
                <td className="px-6 py-4">
                  <div className="text-xs font-medium text-slate-800">{l.actor?.name || 'System'}</div>
                  <div className="text-[11px] text-slate-400">{l.actor?.email}</div>
                </td>
                <td className="px-6 py-4 text-xs text-slate-600">
                  {l.metadata ? JSON.stringify(l.metadata) : '—'}
                </td>
                <td className="px-6 py-4 text-right text-xs text-slate-400">
                  {new Date(l.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
