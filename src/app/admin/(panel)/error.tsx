"use client";

import { useEffect } from "react";
import { RefreshCw } from "lucide-react";

/**
 * Admin panel error boundary (`src/app/admin/(panel)/error.tsx`).
 *
 * Catches runtime errors in any admin widget (pages, modals, tables) so a
 * failure in one module never whites out the whole panel. Fully
 * Persian-first / RTL, matching the panel's Black & Yellow design system.
 */
export default function AdminPanelError({
  error,
  reset,
}: {
  error?: Error;
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Admin Panel Error Boundary]", error?.message ?? error);
  }, [error]);

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 bg-neutral-950 text-neutral-400">
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-8 md:p-12 max-w-lg w-full text-center shadow-2xl">
        <RefreshCw size={26} className="mb-4 text-yellow-400 animate-pulse" aria-hidden="true" />
        <h2 className="text-lg font-semibold text-neutral-100 mb-2">
          خطای پیش‌آمده در پنل مدیریت
        </h2>
        <p className="text-sm text-neutral-500 mb-6">
          {error?.message ??
          "یک خطای نامشخص در یکی از بخش‌های پنل رخ داد. بخش‌های باقی‌مانده دچار مشکل نشده‌اند."}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="px-4 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
        >
          <RefreshCw size={16} className="mr-2" />
          تلاش مجدد
        </button>
      </div>
    </div>
  );
}
