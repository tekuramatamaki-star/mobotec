/**
 * Storefront Layout — `(store)` route group
 *
 * Wraps all public storefront routes. Supports maintenance mode:
 * if system.technical.maintenanceMode is true, renders a clean Persian
 * Black & Yellow maintenance screen with active contact channels.
 *
 * NOTE: `<html>` and `<body>` are rendered by the root `src/app/layout.tsx`.
 * This layout wraps children in the persistent storefront shell (header,
 * footer, mobile bottom nav, floating contact widget) so no internal page can
 * ever lose site navigation.
 */
import {
  getStorefrontShellData,
  getNavCategories,
  getContactChannelsByLocation,
} from "@/services/db/storefront";
import { AnalyticsTracker } from "@/components/store/AnalyticsTracker";
import { StoreHeader } from "@/components/store/StoreHeader";
import StoreFooter from "@/components/store/StoreFooter";
import MobileBottomNav from "@/components/store/MobileBottomNav";
import FloatingContactWidget from "@/components/store/FloatingContactWidget";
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
  const [shell, navCategories, channels] = await Promise.all([
    getStorefrontShellData(),
    getNavCategories(),
    getContactChannelsByLocation(),
  ]);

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

  /**
   * The site chrome (header + footer + mobile/floating navigation) is owned
   * by this layout so EVERY storefront page — `/products`, `/category/*`,
   * `/brand/*`, `/blog/*`, `/contact`, `/faq`, `/pages/*` and the 404 page —
   * keeps full site navigation. The homepage must NOT render it again.
   *
   * `pb-20 md:pb-0` reserves room for the fixed mobile bottom nav so the
   * footer's copyright row is never hidden behind it.
   */
  return (
    <div className="flex-1 min-h-dvh flex-col bg-[#0A0A0A] text-neutral-100 pb-20 md:pb-0">
      {/* Non-blocking analytics (PAGE_VIEW on every route change) */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:right-2 focus:z-[100] focus:rounded-lg focus:bg-yellow-400 focus:px-4 focus:py-2 focus:font-semibold focus:text-neutral-950"
      >
        پرش به محتوای اصلی
      </a>
      <AnalyticsTracker />
      <StoreHeader
        shell={shell}
        headerChannels={channels.header}
        navCategories={navCategories}
      />
      <div id="main-content" tabIndex={-1}>
        {children}
      </div>
      <StoreFooter shell={shell} footerChannels={channels.footer} />
      <MobileBottomNav />
      <FloatingContactWidget channels={channels.floating} />
    </div>
  );
}
