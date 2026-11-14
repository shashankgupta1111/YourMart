---
name: tailwind-css
description: Tailwind CSS styling standards, design tokens, utility patterns, dark mode support, and responsive layouts for the YourMart admin dashboard. Use when styling web components, creating responsive layouts, configuring Tailwind theme variables, or building UI widgets.
---

# Tailwind CSS Styling Standards for YourMart Admin

The YourMart administrative dashboard relies on Tailwind CSS v3+ configured with strict brand design tokens and consistent layout patterns.

## 1. Tailwind Configuration & Theme Tokens (`tailwind.config.ts`)

```typescript
import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#ecfdf5',
          100: '#d1fae5',
          500: '#10b981', // YourMart Emerald
          600: '#059669',
          700: '#047857',
        },
        surface: {
          subtle: '#f9fafb',
          card: '#ffffff',
          dark: '#111827',
          darkCard: '#1f2937',
        },
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [require('@tailwindcss/forms')],
};
export default config;
```

## 2. Reusable Utility Patterns

### Standard Table Styling
```tsx
<div className="overflow-x-auto rounded-lg border border-gray-200 shadow-sm">
  <table className="min-w-full divide-y divide-gray-200 text-sm">
    <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
      <tr>
        <th className="px-6 py-3">Shop / Business</th>
        <th className="px-6 py-3">Category</th>
        <th className="px-6 py-3">Status</th>
        <th className="px-6 py-3">Revenue (MTD)</th>
        <th className="px-6 py-3 text-right">Actions</th>
      </tr>
    </thead>
    <tbody className="divide-y divide-gray-100 bg-white">
      {/* Table rows */}
    </tbody>
  </table>
</div>
```

### Status Badge Pills
```tsx
export function StatusBadge({ status }: { status: 'ACTIVE' | 'PENDING' | 'REJECTED' | 'SUSPENDED' }) {
  const styles = {
    ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
    REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
    SUSPENDED: 'bg-gray-50 text-gray-700 border-gray-200',
  }[status];

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles}`}>
      {status}
    </span>
  );
}
```

## 3. Best Practices
1. **Never Use Arbitrary Inline Pixel Values**: Avoid `w-[327px]` or `mt-[13px]`. Use standard Tailwind spacing scale (`w-80`, `mt-3`).
2. **Accessible Contrast Ratios**: Ensure all text meets WCAG AA contrast against background colors.
3. **Responsive Breakpoints**: Design desktop-first for Admin (`lg:`, `xl:`), but ensure clean layout down to tablet viewport (`md:`).
