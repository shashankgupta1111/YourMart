'use client';

import React, { useCallback, useState } from 'react';
import { Search, Ban, CheckCircle } from 'lucide-react';
import { fetchWithAuth } from '../../lib/api';
import {
  buildQueryString,
  extractErrorMessage,
  extractListItems,
  useAdminQuery,
} from '../../lib/helpers';
import {
  DataTableCard,
  ErrorBanner,
  PageHeader,
  RefreshButton,
  useToast,
} from '../../components';

interface UserItem {
  id: string;
  name: string | null;
  phone: string;
  email?: string | null;
  role: string;
  isActive: boolean;
  createdAt: string;
}

export default function UsersAdminPage() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    const res = await fetchWithAuth<{ items: UserItem[] }>(
      `/admin/users${buildQueryString({ search, role: roleFilter })}`,
    );
    return extractListItems(res);
  }, [search, roleFilter]);

  const {
    data: users,
    loading,
    error,
    reload: loadUsers,
  } = useAdminQuery(fetchUsers, [], 'Failed to load users.');

  async function toggleStatus(userId: string, currentStatus: boolean) {
    const nextStatus = !currentStatus;
    const actionName = nextStatus ? 'activate' : 'suspend';
    if (!confirm(`Are you sure you want to ${actionName} this user account?`)) {
      return;
    }

    setTogglingId(userId);
    try {
      await fetchWithAuth(`/admin/users/${userId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: nextStatus }),
      });
      toast.success(`User account ${nextStatus ? 'activated' : 'suspended'}.`);
      await loadUsers();
    } catch (err) {
      toast.error(
        `Error updating user status: ${extractErrorMessage(err, 'Unable to update user status.')}`,
      );
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      <PageHeader
        title="Platform Users & Access Governance"
        description="Manage customer accounts, vendor access credentials, and delivery partners."
        actions={
          <>
            <div className="relative w-full sm:w-auto">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search name, phone, email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full sm:w-56 pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg shadow-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg shadow-xs text-slate-700 font-medium"
            >
              <option value="">All Roles</option>
              <option value="CUSTOMER">CUSTOMER</option>
              <option value="VENDOR">VENDOR</option>
              <option value="DELIVERY_PARTNER">DELIVERY_PARTNER</option>
              <option value="ADMIN">ADMIN</option>
            </select>

            <RefreshButton loading={loading} onClick={loadUsers} />
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadUsers} />}

      <DataTableCard>
        <table className="w-full min-w-[700px] text-left text-sm text-slate-600">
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
            {loading ? (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-400">
                  Loading users...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-sm text-slate-400">
                  No users match the current search or role filter.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-slate-900">{u.name || 'Unnamed User'}</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {u.email || 'No email attached'}
                    </div>
                  </td>
                  <td className="px-6 py-4 font-mono text-xs text-slate-700">{u.phone}</td>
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
                        type="button"
                        disabled={togglingId === u.id}
                        onClick={() => toggleStatus(u.id, u.isActive)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors disabled:opacity-50 ${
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
              ))
            )}
          </tbody>
        </table>
      </DataTableCard>
    </div>
  );
}
