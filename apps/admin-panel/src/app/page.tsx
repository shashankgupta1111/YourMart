'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ShoppingBag,
  Store,
  TrendingUp,
  ShieldCheck,
  ArrowUpRight,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { fetchWithAuth } from '../lib/api';
import { ErrorBanner } from '../components/page-feedback';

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
    totalAmount: number | string;
    status: string;
    createdAt: string;
    shop?: { name: string };
    user?: { name: string | null; phone: string };
  }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
    actor?: { name: string | null; email: string | null };
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWithAuth<DashboardData>('/admin/dashboard');
      setData(res);
    } catch (err) {
      setError((err as Error).message || 'Failed to load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  const kpis = data?.kpi;

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Platform Operations Console
          </h1>
          <p className="text-sm text-slate-500">
            Live marketplace activity across active clusters &amp; delivery zones.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {!error && !loading && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-xs">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Backend Services Healthy
            </span>
          )}
          <button
            type="button"
            onClick={loadMetrics}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-slate-700 shadow-xs disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadMetrics} />}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Gross Merchandise Value
            </span>
            <TrendingUp className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {loading ? '—' : `₹${(kpis?.totalGmvRupees ?? 0).toLocaleString('en-IN')}`}
          </div>
          <p className="text-xs text-emerald-600 font-medium mt-1 flex items-center gap-1">
            <ArrowUpRight className="w-3.5 h-3.5" /> ₹
            {(kpis?.todayGmvRupees ?? 0).toLocaleString('en-IN')} today
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Orders</span>
            <ShoppingBag className="w-5 h-5 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {loading ? '—' : (kpis?.totalOrders ?? 0).toLocaleString('en-IN')}
          </div>
          <p className="text-xs text-blue-600 font-medium mt-1">
            {kpis?.todayOrders ?? 0} orders processed today
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Active Shops</span>
            <Store className="w-5 h-5 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {loading ? '—' : kpis?.openShopsCount ?? 0}
            <span className="text-sm font-normal text-slate-400">
              {' '}
              / {kpis?.totalShops ?? 0}
            </span>
          </div>
          <p className="text-xs text-indigo-600 font-medium mt-1">
            {kpis?.pendingVendorsCount ?? 0} vendor KYC reviews pending
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">
              Subscription Revenue
            </span>
            <TrendingUp className="w-5 h-5 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {loading ? '—' : `₹${(kpis?.totalSubscriptionRevenue ?? 0).toLocaleString('en-IN')}`}
          </div>
          <p className="text-xs text-amber-600 font-medium mt-1">
            {kpis?.onlineDriversCount ?? 0} / {kpis?.deliveryPartnersCount ?? 0} drivers online
          </p>
        </div>
      </div>

      {/* Grid: Recent Orders & Audit Events */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center bg-slate-50/50">
            <h2 className="font-semibold text-slate-900">Live Order Stream</h2>
            <span className="text-xs text-slate-500 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Real-time
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-400">Loading recent orders...</div>
            ) : data?.recentOrders && data.recentOrders.length > 0 ? (
              data.recentOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="p-4 px-6 flex items-center justify-between hover:bg-slate-50/70 transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900">
                        {ord.orderNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                        {ord.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {ord.shop?.name || 'Shop'} &bull; Customer:{' '}
                      {ord.user?.name || ord.user?.phone || 'Customer'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-slate-900 text-sm">
                      ₹{Number(ord.totalAmount).toFixed(2)}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {new Date(ord.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-sm text-slate-400">
                No recent orders recorded.
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/50">
            <h2 className="font-semibold text-slate-900">Platform Audit Trail</h2>
          </div>

          <div className="divide-y divide-slate-100">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-400">Loading audit events...</div>
            ) : data?.recentAuditLogs && data.recentAuditLogs.length > 0 ? (
              data.recentAuditLogs.map((log) => (
                <div key={log.id} className="p-4 px-6">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">{log.action}</span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(log.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Actor: {log.actor?.name || log.actor?.email || 'System Admin'}
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-sm text-slate-400">
                No audit logs recorded.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
