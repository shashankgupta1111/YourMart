'use client';

import React, { useCallback, useState } from 'react';
import { fetchWithAuth } from '../../lib/api';
import { buildQueryString, extractListItems, useAdminQuery } from '../../lib/helpers';
import { DataTableCard, ErrorBanner, PageHeader, RefreshButton } from '../../components';

interface OrderItem {
  id: string;
  orderNumber: string;
  totalAmount: number | string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  createdAt: string;
  shop?: { name: string; city: string };
  user?: { name: string | null; phone: string };
}

export default function OrdersAdminPage() {
  const [statusFilter, setStatusFilter] = useState<string>('');

  const fetchOrders = useCallback(async () => {
    const res = await fetchWithAuth<{ items: OrderItem[] }>(
      `/admin/orders${buildQueryString({ status: statusFilter })}`,
    );
    return extractListItems(res);
  }, [statusFilter]);

  const {
    data: orders,
    loading,
    error,
    reload: loadOrders,
  } = useAdminQuery(fetchOrders, [], 'Failed to load orders.');

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <PageHeader
        title="Orders Governance"
        description="Live order fulfillment, payment settlement, and delivery tracking across all shops."
        actions={
          <>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg shadow-xs text-slate-700 font-medium"
            >
              <option value="">All Statuses</option>
              <option value="PENDING">PENDING</option>
              <option value="ACCEPTED">ACCEPTED</option>
              <option value="PREPARING">PREPARING</option>
              <option value="READY_FOR_PICKUP">READY_FOR_PICKUP</option>
              <option value="ASSIGNED">ASSIGNED</option>
              <option value="PICKED_UP">PICKED_UP</option>
              <option value="OUT_FOR_DELIVERY">OUT_FOR_DELIVERY</option>
              <option value="DELIVERED">DELIVERED</option>
              <option value="CANCELLED">CANCELLED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
            <RefreshButton loading={loading} onClick={loadOrders} />
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadOrders} />}

      <DataTableCard>
        <table className="w-full min-w-[720px] text-left text-sm text-slate-600">
          <thead className="bg-slate-50/70 border-b border-slate-200 text-xs uppercase font-semibold text-slate-500">
            <tr>
              <th className="px-6 py-4">Order ID &amp; Date</th>
              <th className="px-6 py-4">Customer</th>
              <th className="px-6 py-4">Shop</th>
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4">Payment</th>
              <th className="px-6 py-4 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-400">
                  Loading orders...
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-400">
                  No orders found for the selected filter.
                </td>
              </tr>
            ) : (
              orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-900">{ord.orderNumber}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {new Date(ord.createdAt).toLocaleString([], {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-slate-800">{ord.user?.name || 'Customer'}</div>
                    <div className="text-xs text-slate-500">{ord.user?.phone}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-slate-800">{ord.shop?.name}</div>
                    <div className="text-xs text-slate-500">{ord.shop?.city}</div>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                      {ord.status}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-xs font-semibold text-slate-700">{ord.paymentMethod}</div>
                    <span
                      className={`inline-block text-[11px] font-medium ${
                        ord.paymentStatus === 'COMPLETED' ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {ord.paymentStatus}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right font-bold text-slate-900">
                    ₹{Number(ord.totalAmount).toFixed(2)}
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
