'use client';

import React, { useCallback, useState } from 'react';
import { fetchWithAuth } from '../../lib/api';
import { buildQueryString, extractListItems, useAdminQuery } from '../../lib/helpers';
import { DataTableCard, ErrorBanner, PageHeader, RefreshButton } from '../../components';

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
  const [entityType, setEntityType] = useState('');

  const fetchLogs = useCallback(async () => {
    const res = await fetchWithAuth<{ items: AuditLogItem[] }>(
      `/admin/audit-logs${buildQueryString({ entityType })}`,
    );
    return extractListItems(res);
  }, [entityType]);

  const {
    data: logs,
    loading,
    error,
    reload: loadLogs,
  } = useAdminQuery(fetchLogs, [], 'Failed to load audit logs.');

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <PageHeader
        title="Immutable Audit Trail"
        description="Verifiable, non-repudiable audit logs of administrative governance actions."
        actions={
          <>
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
            <RefreshButton loading={loading} onClick={loadLogs} />
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadLogs} />}

      <DataTableCard>
        <table className="w-full min-w-[760px] text-left text-sm text-slate-600">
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
      </DataTableCard>
    </div>
  );
}
