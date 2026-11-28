/**
 * Storefront Layout — `(store)` route group
 *
 * Wraps all public storefront routes. Supports maintenance mode:
 * if system.technical.maintenanceMode is true, renders a clean Persian
 * Black & Yellow maintenance screen with active contact channels.
 *
 * NOTE: `<html>` and `<body>` are rendered by the root `src/app/layout.tsx`.
 * This layout only wraps children in a `<div>` to avoid hydration mismatch.
 */
import { getStorefrontShellData } from "@/services/db/storefront";
import { AnalyticsTracker } from "@/components/store/AnalyticsTracker";
import Link from "next/link";
import type { Metadata } from "next";

interface StoreLayoutProps {
  children: React.ReactNode;
}

export const metadata: Metadata = {
  title: "موبوتک | فروشگاه موبایل و لوازم جانبی",
  description: "فروشگاه موبوتک - خرید موبایل، تبلت و لوازم جانبی با ضمانت اصالت و بهترین قیمت",
};

export default async function StoreLayout({
  children,
}: StoreLayoutProps) {
  const shell = await getStorefrontShellData();

  // Maintenance mode overlay
  if (shell.maintenanceMode) {
    return (
      <div className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 bg-neutral-950 text-neutral-50 min-h-dvh">
        <div className="max-w-xl text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-yellow-400/10 text-yellow-400 border border-yellow-400/20 text-sm font-semibold mb-6">
            حالت تعمیر و نگهداری
          </div>
          <h1 className="text-3xl font-bold text-neutral-50 mb-4">
            سایت موبوتک در حال به‌روزرسانی است
          </h1>
          <p className="text-neutral-400 mb-8">
            سایت ما برای ارائه خدمات بهتر و به‌روزرسانی محصولات موقتاً غیرفعال است.
            لطفاً در کوتاه‌ترین زمان ممکن بازدید فرمایید.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/"
              className="px-6 py-3 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
            >
              صفحه اصلی
            </Link>
            <Link
              href="/contact"
              className="px-6 py-3 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 transition-colors"
            >
              تماس با ما
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-dvh flex-col bg-[#0A0A0A] text-neutral-100">
      {/* Non-blocking analytics (PAGE_VIEW on every route change) */}
      <AnalyticsTracker />
      {children}
    </div>
  );
}
