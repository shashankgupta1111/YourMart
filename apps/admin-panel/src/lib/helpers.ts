'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * Safely extract a human-readable error message from any thrown value.
 */
export function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  if (typeof error === 'string' && error.trim().length > 0) {
    return error;
  }
  return fallback;
}

/**
 * Normalize API list responses that may return either a raw array or `{ items: T[] }`.
 */
export function extractListItems<T>(
  response: T[] | { items?: T[] | null } | null | undefined,
): T[] {
  if (!response) return [];
  if (Array.isArray(response)) return response;
  return Array.isArray(response.items) ? response.items : [];
}

/**
 * Build a URL query string from defined, non-empty parameter entries.
 */
export function buildQueryString(
  params: Record<string, string | number | boolean | null | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      search.set(key, String(value).trim());
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

/**
 * Format an INR amount with Indian digit grouping (e.g. ₹1,25,000).
 */
export function formatInr(amount: number | string | null | undefined): string {
  const parsed = Number(amount ?? 0);
  if (!Number.isFinite(parsed)) {
    return '₹0';
  }
  return `₹${parsed.toLocaleString('en-IN')}`;
}

/**
 * Validate an external URL before rendering in `<a href>` to prevent `javascript:` XSS.
 */
export function sanitizeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export interface AdminQueryState<T> {
  data: T;
  setData: React.Dispatch<React.SetStateAction<T>>;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * Shared data-fetching hook for Admin Panel pages.
 * Eliminates repeated loading/error/reload/useEffect boilerplate.
 */
export function useAdminQuery<T>(
  fetcher: () => Promise<T>,
  initialValue: T,
  fallbackError: string,
): AdminQueryState<T> {
  const [data, setData] = useState<T>(initialValue);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetcher();
      setData(result);
    } catch (err) {
      setError(extractErrorMessage(err, fallbackError));
    } finally {
      setLoading(false);
    }
  }, [fetcher, fallbackError]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, setData, loading, error, reload };
}
