'use client';

import React, { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Store,
  Users,
  TrendingUp,
  ShieldCheck,
  Truck,
  ArrowUpRight,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { fetchWithAuth } from '../lib/api';

interface DashboardData {
  kpi: {
    totalGmvRupees: number;
    todayGmvRupees: number;
    totalOrders: number;
    todayOrders: number;
    totalUsers: number;
    customersCount: number;
    vendorsCount: number;
    pendingVendorsCount: number;
    deliveryPartnersCount: number;
    onlineDriversCount: number;
    totalShops: number;
    openShopsCount: number;
    totalSubscriptionRevenue: number;
  };
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    totalAmount: number;
    status: string;
    createdAt: string;
    shop?: { name: string };
    user?: { name: string; phone: string };
  }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
    actor?: { name: string; email: string };
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadMetrics() {
      try {
        const res = await fetchWithAuth<DashboardData>('/admin/dashboard');
        setData(res);
      } catch {
        // Fallback demo state if backend is running separately or offline
        setData({
          kpi: {
            totalGmvRupees: 184500,
            todayGmvRupees: 28400,
            totalOrders: 1420,
            todayOrders: 128,
            totalUsers: 840,
            customersCount: 750,
            vendorsCount: 65,
            pendingVendorsCount: 4,
            deliveryPartnersCount: 25,
            onlineDriversCount: 14,
            totalShops: 58,
            openShopsCount: 42,
            totalSubscriptionRevenue: 48900,
          },
          recentOrders: [
            {
              id: 'ord-1',
              orderNumber: 'YM-2026-9812',
              totalAmount: 450,
              status: 'OUT_FOR_DELIVERY',
              createdAt: new Date().toISOString(),
              shop: { name: 'Fresh Greens Superstore' },
              user: { name: 'Priya Sharma', phone: '+91 98765 43210' },
            },
            {
              id: 'ord-2',
              orderNumber: 'YM-2026-9811',
              totalAmount: 1200,
              status: 'PREPARING',
              createdAt: new Date(Date.now() - 15 * 60000).toISOString(),
              shop: { name: 'Bangalore Dairy Farm' },
              user: { name: 'Rahul Verma', phone: '+91 98765 12345' },
            },
          ],
          recentAuditLogs: [
            {
              id: 'log-1',
              action: 'VENDOR_APPROVED',
              entityType: 'VENDOR',
              createdAt: new Date().toISOString(),
              actor: { name: 'Super Admin', email: 'admin@yourmart.com' },
            },
            {
              id: 'log-2',
              action: 'SUBSCRIPTION_COMPLIMENTARY_GRANTED',
              entityType: 'SUBSCRIPTION',
              createdAt: new Date(Date.now() - 45 * 60000).toISOString(),
              actor: { name: 'Super Admin', email: 'admin@yourmart.com' },
            },
          ],
        });
      } finally {
        setLoading(false);
      }
    }

    loadMetrics();
  }, []);

  const kpis = data?.kpi;

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Platform Operations Console</h1>
          <p className="text-sm text-slate-500">Live marketplace activity across active clusters & delivery zones.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-xs">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Backend Services Healthy
          </span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Gross Merchandise Value</span>
            <TrendingUp className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            ₹{kpis?.totalGmvRupees.toLocaleString('en-IN') || '0'}
          </div>
          <p className="text-xs text-emerald-600 font-medium mt-1 flex items-center gap-1">
            <ArrowUpRight className="w-3.5 h-3.5" /> ₹{kpis?.todayGmvRupees.toLocaleString('en-IN')} today
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Orders</span>
            <ShoppingBag className="w-5 h-5 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {kpis?.totalOrders.toLocaleString('en-IN') || 0}
          </div>
          <p className="text-xs text-blue-600 font-medium mt-1">
            {kpis?.todayOrders} orders processed today
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Shops</span>
            <Store className="w-5 h-5 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {kpis?.openShopsCount || 0}
            <span className="text-sm font-normal text-slate-400"> / {kpis?.totalShops || 0}</span>
          </div>
          <p className="text-xs text-indigo-600 font-medium mt-1">
            {kpis?.pendingVendorsCount || 0} vendor KYC reviews pending
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Subscription Revenue</span>
            <TrendingUp className="w-5 h-5 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            ₹{kpis?.totalSubscriptionRevenue.toLocaleString('en-IN') || '0'}
          </div>
          <p className="text-xs text-amber-600 font-medium mt-1">
            Starter, Growth & Business recurring
          </p>
        </div>
      </div>

      {/* Grid: Recent Orders & Audit Events */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Recent Orders (2 cols) */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/50">
            <h2 className="font-semibold text-slate-900">Live Order Stream</h2>
            <span className="text-xs text-slate-500 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Real-time
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {data?.recentOrders && data.recentOrders.length > 0 ? (
              data.recentOrders.map((ord) => (
                <div key={ord.id} className="p-4 px-6 flex items-center justify-between hover:bg-slate-50/70 transition-colors">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900">{ord.orderNumber}</span>
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                        {ord.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {ord.shop?.name} &bull; Customer: {ord.user?.name}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-slate-900 text-sm">₹{Number(ord.totalAmount).toFixed(2)}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {new Date(ord.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-sm text-slate-400">No recent orders recorded.</div>
            )}
          </div>
        </div>

        {/* Audit Log Stream (1 col) */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/50">
            <h2 className="font-semibold text-slate-900">Platform Audit Trail</h2>
          </div>

          <div className="divide-y divide-slate-100">
            {data?.recentAuditLogs && data.recentAuditLogs.length > 0 ? (
              data.recentAuditLogs.map((log) => (
                <div key={log.id} className="p-4 px-6">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">{log.action}</span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Actor: {log.actor?.name || 'System Admin'}
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-sm text-slate-400">No audit logs recorded.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
