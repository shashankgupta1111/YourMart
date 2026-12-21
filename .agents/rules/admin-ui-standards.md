---
trigger: glob
globs: apps/admin-panel/**/*
description: Enforces shared UI components, global toaster notifications, and responsive layouts across the YourMart Admin Panel.
---

# YourMart Admin Panel UI & Responsiveness Rules

1. **Always Use Common Components** (`apps/admin-panel/src/components`):
   - Use `PageHeader` for page title, description, optional icon, and wrapping actions toolbar.
   - Use `RefreshButton` for reload actions.
   - Use `DataTableCard` (which includes `overflow-x-auto`) around every `<table>`, and set an appropriate `min-w-[680px..780px]` on `<table>` so columns never clip or squish on mobile/tablet.
   - Use `StatusBadge` for status pills and `ErrorBanner` for load failures.
2. **Global Toaster Only — Never `alert()`**:
   - Use `const toast = useToast()` (`toast.success`, `toast.error`, `toast.warning`, `toast.info`) for all mutation feedback and validation warnings.
   - Never call native `window.alert(...)` in admin pages.
3. **Mobile-First Responsive Layout**:
   - Outer page containers must use `p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6`.
   - Navigation relies on `AdminShell` + `AdminSidebar` (sticky desktop sidebar on `lg+`, sticky top bar + slide-over drawer on `< lg`).
   - Modals must use `max-h-[90vh] flex flex-col` with `overflow-y-auto` on the body so action buttons remain accessible on short viewports.
