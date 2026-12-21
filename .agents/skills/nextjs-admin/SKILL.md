---
name: nextjs-admin
description: Next.js administrative dashboard development, App Router patterns, data tables, server-side pagination, filters, and role-guarded pages for YourMart. Use when creating admin pages, building data tables, implementing KYC review flows, or configuring admin state.
---

# Next.js Administrative Dashboard for YourMart

The YourMart Admin Panel (`apps/admin-panel`) provides platform operators with complete management over vendors, catalog categorization, subscription billing, service areas, and disputes.

## 1. Project Architecture (Next.js 14+ App Router)

```text
apps/admin-panel/
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   └── login/page.tsx
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx                # Sidebar, header, auth guard
│   │   │   ├── page.tsx                  # High-level KPI metrics & charts
│   │   │   ├── vendors/
│   │   │   │   ├── page.tsx              # Vendor table with status filters
│   │   │   │   └── [id]/page.tsx         # Vendor KYC review & document viewer
│   │   │   ├── shops/page.tsx            # Shop listings and verification
│   │   │   ├── categories/page.tsx       # Dynamic categories & custom attributes
│   │   │   ├── subscriptions/page.tsx    # Plan definitions & subscriber list
│   │   │   ├── orders/page.tsx           # Platform-wide live order monitor
│   │   │   ├── delivery-partners/page.tsx# Fleet management & active map view
│   │   │   └── settings/page.tsx         # Platform configurations
│   ├── components/
│   │   ├── ui/                           # Button, Input, Modal, Dropdown (Tailwind)
│   │   ├── tables/                       # Generic DataTable with pagination/sorting
│   │   └── kpi-card.tsx                  # Stat summary widgets
│   ├── hooks/
│   ├── lib/
│   │   └── api-client.ts                 # Axios / Fetch client with auth cookies
│   └── types/
```

## 2. Server-Driven Data Table Pattern

All tables support URL-driven state for pagination, search, and filtering (e.g. `?page=2&status=PENDING_REVIEW&search=Kirana`):

```tsx
// Example hook using TanStack Query
export function useVendorsList(searchParams: { page?: number; status?: string; query?: string }) {
  const page = searchParams.page || 1;
  const status = searchParams.status || 'ALL';
  const query = searchParams.query || '';

  return useQuery({
    queryKey: ['vendors', { page, status, query }],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/admin/vendors', {
        params: { page, limit: 15, status: status === 'ALL' ? undefined : status, query },
      });
      return res.data;
    },
    keepPreviousData: true,
  });
}
```

## 3. Vendor KYC Verification Workflow Component

The vendor detail page enables one-click approval or rejection with reason:

```tsx
export function VendorKycAction({ vendorId, documents }: { vendorId: string; documents: any[] }) {
  const [rejectReason, setRejectReason] = useState('');
  const [isRejectOpen, setIsRejectOpen] = useState(false);

  const approveMutation = useMutation({
    mutationFn: () => apiClient.post(`/api/v1/admin/vendors/${vendorId}/approve`),
    onSuccess: () => toast.success('Vendor verified and activated!'),
  });

  const rejectMutation = useMutation({
    mutationFn: () => apiClient.post(`/api/v1/admin/vendors/${vendorId}/reject`, { reason: rejectReason }),
    onSuccess: () => toast.error('Vendor application rejected.'),
  });

  return (
    <div className="flex gap-4 items-center">
      <button 
        onClick={() => approveMutation.mutate()} 
        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md font-medium"
      >
        Approve Vendor & Activate
      </button>
      <button 
        onClick={() => setIsRejectOpen(true)} 
        className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-md font-medium"
      >
        Reject Application
      </button>
    </div>
  );
}
```

## 4. Shared Admin UI Primitives, Toaster & Responsive Layout

All admin pages (`apps/admin-panel/src/app/**/page.tsx`) share common components exported from `apps/admin-panel/src/components/index.ts`:

- **Layout Shell**: `AdminShell` + `AdminSidebar` provide a sticky desktop sidebar (`lg:sticky lg:top-0 lg:h-screen`) and a mobile/tablet sticky header bar with a slide-over navigation drawer (`< lg`, dismissible via backdrop, `X`, `Escape`, or route change).
- **Global Toaster**: `ToastProvider` is mounted in `app/layout.tsx`. Always use `const toast = useToast()` (`toast.success`, `toast.error`, `toast.warning`, `toast.info`) instead of native browser `alert()`.
- **Common Primitives**:
  - `PageHeader` — responsive title, description, optional icon, and wrapping `actions` toolbar.
  - `RefreshButton` — standard reload button with spin animation.
  - `DataTableCard` — white rounded card with `overflow-x-auto` wrapper around `<table>` (pair with `min-w-[680px..780px]` on `<table>`).
  - `StatusBadge` — standardized status pill (`success`, `warning`, `danger`, `info`, `neutral`).
  - `ErrorBanner` — standardized load-failure alert with retry action.

## 5. Best Practices
1. **Server-Side Auth Validation**: Protect admin routes using Next.js Middleware (`middleware.ts`) that checks the session cookie and verifies the `ADMIN` role claim before rendering.
2. **Tabular Figures**: Format monetary amounts and numbers with `font-mono` or tabular figures to prevent jitter in tables.
3. **Responsive Spacing & Modals**: Use `p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full` on page containers and `max-h-[90vh] flex flex-col` + `overflow-y-auto` on modal forms.
4. **Phone Validation**: Sanitize and validate Indian mobile numbers (10 digits starting with `6–9`) on entry and before submission.
