import './globals.css';
import type { Metadata } from 'next';
import { AdminSidebar } from '../components/sidebar';

export const metadata: Metadata = {
  title: 'YourMart — Operations & Governance Console',
  description: 'Administrative management console for YourMart Hyperlocal Marketplace',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased font-sans bg-slate-50 text-slate-900">
        <div className="flex min-h-screen">
          <AdminSidebar />
          <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
            {children}
          </div>
        </div>
      </body>
    </html>
  );
}
