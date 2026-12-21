'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Store,
  ShoppingBag,
  Truck,
  CreditCard,
  FileCheck2,
  TicketPercent,
  History,
  Receipt,
  Wallet,
  LogOut,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { adminGetMe, adminLogout, AdminUserProfile } from '../lib/api';

export const NAV_ITEMS = [
  { name: 'Dashboard', href: '/', icon: LayoutDashboard },
  { name: 'Vendors & KYC', href: '/vendors', icon: FileCheck2 },
  { name: 'Shops', href: '/shops', icon: Store },
  { name: 'Orders', href: '/orders', icon: ShoppingBag },
  { name: 'Payments & Refunds', href: '/payments', icon: Receipt },
  { name: 'Payouts & COD', href: '/payouts', icon: Wallet },
  { name: 'Users', href: '/users', icon: Users },
  { name: 'Subscriptions', href: '/subscriptions', icon: CreditCard },
  { name: 'Delivery Fleet', href: '/delivery', icon: Truck },
  { name: 'Coupons', href: '/coupons', icon: TicketPercent },
  { name: 'Feature Flags', href: '/settings', icon: SlidersHorizontal },
  { name: 'Audit Trail', href: '/audit-logs', icon: History },
];

export function getAdminPageTitle(pathname: string): string {
  const match = NAV_ITEMS.find((item) => item.href === pathname);
  return match?.name ?? 'YourMart Admin';
}

interface AdminSidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function AdminSidebar({ mobileOpen = false, onCloseMobile }: AdminSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [adminUser, setAdminUser] = useState<AdminUserProfile | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;
    adminGetMe()
      .then((res) => {
        if (active && res?.user) {
          setAdminUser(res.user);
        }
      })
      .catch(() => {
        // Handled by api.ts 401 redirect or page error banner
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await adminLogout();
    } catch {
      // Clear navigation regardless of network error
    } finally {
      setLoggingOut(false);
      onCloseMobile?.();
      router.replace('/login');
      router.refresh();
    }
  }

  const sidebarBody = (isDrawer: boolean) => (
    <>
      <div className="p-5 sm:p-6 border-b border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-brand-500 text-white font-black flex items-center justify-center text-lg shadow-sm shrink-0">
            YM
          </div>
          <div className="min-w-0">
            <span className="font-bold text-white text-base tracking-tight block truncate">
              YourMart Admin
            </span>
            <span className="text-xs text-slate-400 block truncate">Operations Console</span>
          </div>
        </div>
        {isDrawer && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.name}
              href={item.href}
              onClick={() => {
                if (isDrawer) {
                  onCloseMobile?.();
                }
              }}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
              <span className="truncate">{item.name}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 space-y-3">
        {adminUser && (
          <div className="px-3 py-2.5 rounded-lg bg-slate-800/70 border border-slate-700/60">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-brand-400 shrink-0" />
              <span className="text-xs font-semibold text-white truncate">
                {adminUser.name || 'Admin'}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 truncate mt-0.5">
              {adminUser.email || adminUser.phone}
            </div>
            {adminUser.subRoles.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {adminUser.subRoles.map((role) => (
                  <span
                    key={role}
                    className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-brand-900/60 text-brand-200 border border-brand-700/60"
                  >
                    {role}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors disabled:opacity-50"
        >
          <LogOut className="w-3.5 h-3.5" />
          {loggingOut ? 'Signing out...' : 'Sign Out'}
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:sticky lg:top-0 lg:h-screen bg-slate-900 text-slate-300 flex-col shrink-0">
        {sidebarBody(false)}
      </aside>

      {/* Mobile & Tablet Slide-Over Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin Navigation"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-slate-900 text-slate-300 flex flex-col shadow-2xl">
            {sidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}
