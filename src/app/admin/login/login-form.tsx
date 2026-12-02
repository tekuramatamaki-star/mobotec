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

    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailOrUsername, password }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setSuccess(data.message ?? 'ورود با موفقیت انجام شد');
        setTimeout(() => {
          router.push('/admin');
        }, 800);
        return;
      }

      setError(
        data.error ?? data.message ?? 'نام کاربری یا رمز عبور اشتباه است',
      );
    } catch {
      setError('خطا در برقراری ارتباط با سرور. لطفاً دوباره تلاش کنید.');
    } finally {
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
