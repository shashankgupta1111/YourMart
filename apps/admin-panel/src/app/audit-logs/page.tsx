'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';
import { ErrorBanner } from '../../components/page-feedback';

interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  actor?: {
    name: string | null;
    email: string | null;
    role: string;
  };
}

export default function AuditLogsAdminPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [entityType, setEntityType] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const endpoint = entityType
        ? `/admin/audit-logs?entityType=${encodeURIComponent(entityType)}`
        : '/admin/audit-logs';
      const res = await fetchWithAuth<{ items: AuditLogItem[] }>(endpoint);
      setLogs(res.items ?? []);
    } catch (err) {
      setError((err as Error).message || 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [entityType]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Immutable Audit Trail
          </h1>
          <p className="text-sm text-slate-500">
            Verifiable, non-repudiable audit logs of administrative governance actions.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg shadow-xs text-slate-700 font-medium"
          >
            <option value="">All Entities</option>
            <option value="USER">USER</option>
            <option value="VENDOR">VENDOR</option>
            <option value="SHOP">SHOP</option>
            <option value="ORDER">ORDER</option>
            <option value="PAYMENT">PAYMENT</option>
            <option value="SUBSCRIPTION">SUBSCRIPTION</option>
            <option value="COUPON">COUPON</option>
          </select>
          <button
            type="button"
            onClick={loadLogs}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-xs disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadLogs} />}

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
            {loading ? (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-400">
                  Loading audit logs...
                </td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-400">
                  No audit log entries recorded.
                </td>
              </tr>
            ) : (
              logs.map((l) => (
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
                    <div className="text-xs font-medium text-slate-800">
                      {l.actor?.name || 'System'}
                    </div>
                    <div className="text-[11px] text-slate-400">{l.actor?.email}</div>
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-600 max-w-xs truncate">
                    {l.metadata ? JSON.stringify(l.metadata) : '—'}
                  </td>
                  <td className="px-6 py-4 text-right text-xs text-slate-400">
                    {new Date(l.createdAt).toLocaleString()}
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
