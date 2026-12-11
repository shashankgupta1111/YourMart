'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Mail, Eye, EyeOff, ShieldCheck, AlertCircle } from 'lucide-react';
import {
  adminGoogleLogin,
  adminLogin,
  getPublicAuthConfig,
  PublicAuthConfig,
} from '../../lib/api';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          prompt: () => void;
        };
      };
    };
  }
}

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authConfig, setAuthConfig] = useState<PublicAuthConfig | null>(null);
  const [showDevGoogleForm, setShowDevGoogleForm] = useState(false);
  const [devGoogleEmail, setDevGoogleEmail] = useState('admin@yourmart.com');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('expired') === '1') {
      setError('Your admin session has expired. Please sign in again.');
    }

    let active = true;
    getPublicAuthConfig()
      .then((cfg) => {
        if (active) {
          setAuthConfig(cfg);
        }
      })
      .catch(() => {
        // Default to standard email/password sign-in when config is unreachable
      });

    return () => {
      active = false;
    };
  }, []);

  function navigateAfterLogin() {
    let target = '/';
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const nextParam = params.get('next');
      if (nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')) {
        target = nextParam;
      }
    }
    router.replace(target);
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your admin email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await adminLogin(trimmedEmail, password);
      navigateAfterLogin();
    } catch (err) {
      setError((err as Error).message || 'Unable to sign in. Please verify your credentials.');
    } finally {
      setSubmitting(false);
    }
  }

  async function completeGoogleSignIn(idToken: string) {
    setError(null);
    setGoogleSubmitting(true);
    try {
      await adminGoogleLogin(idToken);
      navigateAfterLogin();
    } catch (err) {
      setError((err as Error).message || 'Google sign-in failed.');
    } finally {
      setGoogleSubmitting(false);
    }
  }

  async function handleGoogleButtonClick() {
    setError(null);
    if (!authConfig?.googleLoginEnabled) {
      return;
    }

    if (authConfig.googleClientId) {
      // Load Google Identity Services script on demand
      const existingScript = document.getElementById('google-gsi-script');
      const triggerPrompt = () => {
        const gsi = window.google?.accounts?.id;
        if (!gsi || !authConfig.googleClientId) {
          setError('Google Identity Services failed to initialize.');
          return;
        }
        gsi.initialize({
          client_id: authConfig.googleClientId,
          callback: (resp) => {
            if (resp.credential) {
              void completeGoogleSignIn(resp.credential);
            } else {
              setError('Google sign-in did not return a credential.');
            }
          },
        });
        gsi.prompt();
      };

      if (existingScript && window.google?.accounts?.id) {
        triggerPrompt();
        return;
      }

      const script = document.createElement('script');
      script.id = 'google-gsi-script';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = triggerPrompt;
      script.onerror = () => setError('Unable to load Google Sign-In script.');
      document.head.appendChild(script);
      return;
    }

    if (authConfig.devGoogleAuthAvailable) {
      setShowDevGoogleForm((prev) => !prev);
      return;
    }

    setError('Google OAuth Client ID is not configured on the server.');
  }

  async function handleDevGoogleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = devGoogleEmail.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      setError('Enter a valid admin Google email.');
      return;
    }
    await completeGoogleSignIn(`dev-google:${cleaned}`);
  }

  return (
    <div className="min-h-screen w-full bg-slate-950 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 px-8 py-7 text-white border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 text-slate-950 font-black flex items-center justify-center text-lg shadow-sm">
              YM
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">YourMart Admin Console</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Operations &amp; Governance Sign-In
              </p>
            </div>
          </div>
        </div>

        <div className="p-8 space-y-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div>
              <label htmlFor="admin-email" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Admin Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="admin-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="admin@yourmart.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || googleSubmitting}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-sm transition-colors shadow-sm"
            >
              {submitting ? 'Signing in...' : 'Sign In to Admin Console'}
            </button>
          </form>

          {authConfig?.googleLoginEnabled && (
            <div className="space-y-3">
              <div className="relative flex items-center justify-center">
                <div className="border-t border-slate-200 w-full" />
                <span className="bg-white px-3 text-xs font-medium uppercase tracking-wider text-slate-400">
                  or
                </span>
                <div className="border-t border-slate-200 w-full" />
              </div>

              <button
                type="button"
                disabled={submitting || googleSubmitting}
                onClick={() => void handleGoogleButtonClick()}
                className="w-full py-2.5 px-4 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-60 border border-slate-300 text-slate-800 font-semibold text-sm transition-colors flex items-center justify-center gap-2.5 shadow-sm"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                  />
                </svg>
                {googleSubmitting ? 'Signing in with Google...' : 'Continue with Google'}
              </button>

              {showDevGoogleForm && authConfig.devGoogleAuthAvailable && (
                <form
                  onSubmit={handleDevGoogleSubmit}
                  className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5"
                >
                  <p className="text-xs text-slate-600">
                    Local Dev Google Sign-In (no <code className="font-mono">GOOGLE_CLIENT_ID</code> set):
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={devGoogleEmail}
                      onChange={(e) => setDevGoogleEmail(e.target.value)}
                      placeholder="admin@yourmart.com"
                      className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="submit"
                      disabled={googleSubmitting}
                      className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-60"
                    >
                      Sign In
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Protected by httpOnly Session Cookies &amp; RBAC</span>
          </div>
        </div>
      </div>
    </div>
  );
}
