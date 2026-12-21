import './globals.css';
import type { Metadata } from 'next';
import { AdminShell, ToastProvider } from '../components';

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
        <ToastProvider>
          <AdminShell>{children}</AdminShell>
        </ToastProvider>
      </body>
    </html>
  );
}
