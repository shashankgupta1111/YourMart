'use client';

import React, { useEffect, useState } from 'react';
import { Users, Search, Ban, CheckCircle, RefreshCw } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';

interface UserItem {
  id: string;
  name: string;
  phone: string;
  email?: string;
  role: string;
  isActive: boolean;
  createdAt: string;
}

export default function UsersAdminPage() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  async function loadUsers() {
    setLoading(true);
    try {
      const url = search ? `/admin/users?search=${encodeURIComponent(search)}` : '/admin/users';
      const res = await fetchWithAuth<{ items: UserItem[] }>(url);
      setUsers(res.items);
    } catch {
      // Demo mock
      setUsers([
        {
          id: 'u-1',
          name: 'Shashank Gupta',
          phone: '+91 99999 99999',
          email: 'admin@yourmart.com',
          role: 'ADMIN',
          isActive: true,
          createdAt: new Date().toISOString(),
        },
        {
          id: 'u-2',
          name: 'Manoj Kumar',
          phone: '+91 98450 11223',
          email: 'manoj@royalfruits.com',
          role: 'VENDOR',
          isActive: true,
          createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
        },
        {
          id: 'u-3',
          name: 'Karthik Raja',
          phone: '+91 97410 88990',
          role: 'DELIVERY_PARTNER',
          isActive: true,
          createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
        },
        {
          id: 'u-4',
          name: 'Priya Sharma',
          phone: '+91 98765 43210',
          email: 'priya@gmail.com',
          role: 'CUSTOMER',
          isActive: true,
          createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, [search]);

  async function toggleStatus(userId: string, currentStatus: boolean) {
    const nextStatus = !currentStatus;
    const actionName = nextStatus ? 'activate' : 'suspend';
    if (!confirm(`Are you sure you want to ${actionName} this user account?`)) {
      return;
    }

    try {
      await fetchWithAuth(`/admin/users/${userId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: nextStatus }),
      });
      alert(`User account ${actionName}d successfully.`);
      loadUsers();
    } catch (err) {
      alert(`Error updating user status: ${(err as Error).message}`);
    }
  }

  return (
    <div className="p-8 max-w-7xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Platform Users & Access Governance</h1>
          <p className="text-sm text-slate-500">Manage customer accounts, vendor access credentials, and delivery partners.</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search name, phone, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg shadow-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <button
            onClick={loadUsers}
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
              <th className="px-6 py-4">User</th>
              <th className="px-6 py-4">Phone / Contact</th>
              <th className="px-6 py-4">Role</th>
              <th className="px-6 py-4">Account Status</th>
              <th className="px-6 py-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50/60 transition-colors">
                <td className="px-6 py-4">
                  <div className="font-semibold text-slate-900">{u.name}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{u.email || 'No email attached'}</div>
                </td>
                <td className="px-6 py-4 font-mono text-xs text-slate-700">
                  {u.phone}
                </td>
                <td className="px-6 py-4">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                      u.role === 'ADMIN'
                        ? 'bg-purple-50 text-purple-700 border border-purple-200'
                        : u.role === 'VENDOR'
                        ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        : u.role === 'DELIVERY_PARTNER'
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {u.role}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                      u.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {u.isActive ? 'Active' : 'Suspended'}
                  </span>
                </td>
                <td className="px-6 py-4 text-right">
                  {u.role !== 'ADMIN' && (
                    <button
                      onClick={() => toggleStatus(u.id, u.isActive)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        u.isActive
                          ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      }`}
                    >
                      {u.isActive ? (
                        <>
                          <Ban className="w-3.5 h-3.5" /> Suspend
                        </>
                      ) : (
                        <>
                          <CheckCircle className="w-3.5 h-3.5" /> Activate
                        </>
                      )}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
