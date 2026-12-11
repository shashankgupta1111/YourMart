import './globals.css';
import type { Metadata } from 'next';
import { AdminShell } from '../components/admin-shell';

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
        <AdminShell>{children}</AdminShell>
      </body>
    </html>
  );
}
