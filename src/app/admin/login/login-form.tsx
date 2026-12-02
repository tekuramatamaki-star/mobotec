'use client';

import { useState } from 'react'
import { useRouter } from 'next/navigation';

/**
 * Admin Login Page — /admin/login
 * 100% Persian UI. Accepts Persian/English digits in the identifier field.
 * Submits to /api/admin/auth/login (API route) which sets the HttpOnly session cookie.
 *
 * Client component rendered by `./page.tsx` (which exports the `noindex` metadata).
 */

export function LoginForm() {
  return (
    <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-4">
      <LoginFormFields />
    </div>
  );
}

/// Abort the login request after 15s so the button never stays stuck on
/// «در حال ورود...» when the server is unreachable.
const LOGIN_TIMEOUT_MS = 15_000;

/**
 * Extracts a safe Persian message from an API error body.
 * Handles: `{ error: string }`, `{ error: { fieldErrors } }`, `{ message }`.
 */
function extractErrorMessage(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;

  const error = record.error;
  if (typeof error === "string" && error.trim().length > 0) return error;
  if (error && typeof error === "object") {
    const flat = Object.values(error as Record<string, string[]>)
      .flat()
      .filter((value): value is string => typeof value === "string" && value.length > 0);
    if (flat.length > 0) return flat.join("، ");
  }

  const message = record.message;
  if (typeof message === "string" && message.trim().length > 0) return message;

  return null;
}

function LoginFormFields() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const router = useRouter();

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setPending(true);

    const formData = new FormData(event.currentTarget);
    const emailOrUsername = formData.get('emailOrUsername') as string;
    const password = formData.get('password') as string;

    // 15s watchdog: aborts a hung request so `finally` always re-enables the button.
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), LOGIN_TIMEOUT_MS);

    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailOrUsername, password }),
        signal: controller.signal,
      });

      if (!res.ok) {
        // Non-OK: surface the server's Persian error immediately — no redirect,
        // no extra work between the response and `setError`.
        const data = await res.json().catch(() => null);
        setError(
          extractErrorMessage(data) ?? 'نام کاربری یا رمز عبور اشتباه است',
        );
        return;
      }

      const data = await res.json().catch(() => null);
      const record = data && typeof data === 'object'
        ? (data as Record<string, unknown>)
        : null;
      setSuccess(
        typeof record?.message === 'string' && record.message.length > 0
          ? record.message
          : 'ورود با موفقیت انجام شد',
      );
      setTimeout(() => {
        router.push('/admin');
      }, 800);
    } catch (err) {
      const isAbortError =
        (err instanceof DOMException || err instanceof Error) &&
        err.name === 'AbortError';
      if (isAbortError) {
        setError('پاسخ سرور بیش از حد طول کشید. لطفاً دوباره تلاش کنید.');
      } else {
        setError('خطا در برقراری ارتباط با سرور. لطفاً دوباره تلاش کنید.');
      }
    } finally {
      window.clearTimeout(timeoutId);
      setPending(false);
    }
  }

  return (
    <div className="w-full max-w-md">
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl p-8">
        <div className="mb-6 text-center">
          <div className="flex items-center justify-center gap-2 mb-3">
            <img
              src="/brand/logo-icon.jpg"
              alt="موبوتک"
              className="size-9 rounded-xl"
              style={{ mixBlendMode: 'lighten' as const }}
            />
            <span className="text-xl font-bold text-neutral-50">موبوتک</span>
          </div>
          <h1 className="text-2xl font-bold text-neutral-50">ورود به پنل مدیریت</h1>
          <p className="mt-1 text-sm text-neutral-400">
            موبوتک — سامانه مدیریت فروش موبایل
          </p>
        </div>

        {success && (
          <div className="mb-4 p-3 rounded-lg bg-green-900/20 border border-green-500/30 text-green-400 text-sm font-medium text-center">
            {success}
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-500/30 text-red-400 text-sm font-medium text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="emailOrUsername"
              className="block text-sm font-medium text-neutral-300 mb-1"
            >
              نام کاربری یا ایمیل
            </label>
            <input
              id="emailOrUsername"
              name="emailOrUsername"
              type="text"
              autoComplete="username"
              required
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400 focus:ring-1 focus:ring-yellow-400 transition-colors"
              dir="auto"
              placeholder="نام کاربری یا ایمیل"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-neutral-300 mb-1"
            >
              رمز عبور
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400 focus:ring-1 focus:ring-yellow-400 transition-colors"
              dir="ltr"
              placeholder="••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={pending}
            className="w-full flex items-center justify-center gap-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold py-2.5 rounded-lg transition-colors disabled:bg-neutral-700 disabled:text-neutral-400 disabled:cursor-not-allowed"
          >
            {pending ? 'در حال ورود...' : 'ورود'}
          </button>
        </form>
      </div>
    </div>
  );
}
