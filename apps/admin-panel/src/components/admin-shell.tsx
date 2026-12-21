'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Menu } from 'lucide-react';
import { AdminSidebar, getAdminPageTitle } from './sidebar';

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  if (pathname === '/login') {
    return <>{children}</>;
  }

  const activeTitle = getAdminPageTitle(pathname);

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50">
      {/* Mobile / Tablet Sticky Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-3 bg-slate-900 px-4 py-3 text-white border-b border-slate-800 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 -ml-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="w-7 h-7 rounded-md bg-brand-500 text-white font-black flex items-center justify-center text-xs shrink-0">
            YM
          </div>
          <span className="font-bold text-sm tracking-tight truncate">{activeTitle}</span>
        </div>
        <span className="text-[11px] font-medium text-slate-400 shrink-0">Admin</span>
      </header>

      <AdminSidebar
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <main className="flex-1 flex flex-col min-w-0 overflow-x-hidden">{children}</main>
    </div>
  );
}
