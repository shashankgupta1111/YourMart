'use client';

import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  message: string;
  title?: string;
}

interface ToastContextValue {
  show: (variant: ToastVariant, message: string, options?: { title?: string; durationMs?: number }) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<
  ToastVariant,
  { container: string; iconClass: string; Icon: typeof CheckCircle2 }
> = {
  success: {
    container: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    iconClass: 'text-emerald-600',
    Icon: CheckCircle2,
  },
  error: {
    container: 'bg-rose-50 border-rose-200 text-rose-900',
    iconClass: 'text-rose-600',
    Icon: AlertCircle,
  },
  warning: {
    container: 'bg-amber-50 border-amber-200 text-amber-900',
    iconClass: 'text-amber-600',
    Icon: AlertTriangle,
  },
  info: {
    container: 'bg-blue-50 border-blue-200 text-blue-900',
    iconClass: 'text-blue-600',
    Icon: Info,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const show = useCallback(
    (
      variant: ToastVariant,
      message: string,
      options?: { title?: string; durationMs?: number },
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const durationMs = options?.durationMs ?? (variant === 'error' ? 5000 : 3800);

      setToasts((prev) => [...prev.slice(-3), { id, variant, message, title: options?.title }]);

      const timer = setTimeout(() => {
        dismiss(id);
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [dismiss],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      show,
      success: (message: string, title?: string) => show('success', message, { title }),
      error: (message: string, title?: string) => show('error', message, { title }),
      warning: (message: string, title?: string) => show('warning', message, { title }),
      info: (message: string, title?: string) => show('info', message, { title }),
      dismiss,
    }),
    [dismiss, show],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Global Responsive Toast Viewport */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 sm:w-96 z-[60] flex flex-col gap-2.5 pointer-events-none"
      >
        {toasts.map((item) => {
          const style = VARIANT_STYLES[item.variant];
          const Icon = style.Icon;
          return (
            <div
              key={item.id}
              role={item.variant === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg transition-all ${style.container}`}
            >
              <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${style.iconClass}`} />
              <div className="flex-1 min-w-0 text-sm">
                {item.title && <div className="font-semibold leading-snug">{item.title}</div>}
                <div className="text-xs sm:text-sm leading-snug break-words">{item.message}</div>
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="p-1 rounded-md opacity-60 hover:opacity-100 transition-opacity shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
