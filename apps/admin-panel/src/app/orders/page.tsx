'use client';

import React, { useEffect, useState } from 'react';
import { ShoppingBag, RefreshCw, Eye } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';

interface OrderItem {
  id: string;
  orderNumber: string;
  totalAmount: number;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  createdAt: string;
  shop: { name: string; city: string };
  user: { name: string; phone: string };
}

export default function OrdersAdminPage() {
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('');

  async function loadOrders() {
    setLoading(true);
    try {
      const url = statusFilter ? `/admin/orders?status=${statusFilter}` : '/admin/orders';
      const res = await fetchWithAuth<{ items: OrderItem[] }>(url);
      setOrders(res.items);
    } catch {
      // Demo mock
      setOrders([
        {
          id: 'ord-101',
          orderNumber: 'YM-2026-9812',
          totalAmount: 450.0,
          status: 'OUT_FOR_DELIVERY',
          paymentMethod: 'ONLINE_RAZORPAY',
          paymentStatus: 'COMPLETED',
          createdAt: new Date().toISOString(),
          shop: { name: 'Fresh Greens Superstore', city: 'Bangalore' },
          user: { name: 'Priya Sharma', phone: '+91 98765 43210' },
        },
        {
          id: 'ord-102',
          orderNumber: 'YM-2026-9810',
          totalAmount: 890.0,
          status: 'DELIVERED',
          paymentMethod: 'CASH_ON_DELIVERY',
          paymentStatus: 'COMPLETED',
          createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
          shop: { name: 'Modern Daily Mart', city: 'Bangalore' },
          user: { name: 'Anil Kumble', phone: '+91 98765 11111' },
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOrders();
  }, [statusFilter]);

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Orders Governance</h1>
          <p className="text-sm text-slate-500">Live order fulfillment, payment settlement, and delivery tracking across all shops.</p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg shadow-xs text-slate-700 font-medium"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="ACCEPTED">ACCEPTED</option>
            <option value="PREPARING">PREPARING</option>
            <option value="ASSIGNED">ASSIGNED</option>
            <option value="OUT_FOR_DELIVERY">OUT_FOR_DELIVERY</option>
            <option value="DELIVERED">DELIVERED</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="REJECTED">REJECTED</option>
          </select>

          <button
            onClick={loadOrders}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-xs"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <table className="w-full text-left text-sm text-slate-600">
          <thead className="bg-slate-50/70 border-b border-slate-200 text-xs uppercase font-semibold text-slate-500">
            <tr>
              <th className="px-6 py-4">Order ID & Date</th>
              <th className="px-6 py-4">Customer</th>
              <th className="px-6 py-4">Shop</th>
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4">Payment</th>
              <th className="px-6 py-4 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orders.map((ord) => (
              <tr key={ord.id} className="hover:bg-slate-50/60 transition-colors">
                <td className="px-6 py-4">
                  <div className="font-semibold text-slate-900">{ord.orderNumber}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {new Date(ord.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="font-medium text-slate-800">{ord.user?.name}</div>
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
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
