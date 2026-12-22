/**
 * Root 404 Page — any URL that matches no route in the app.
 *
 * This file renders OUTSIDE the `(store)` route group, so it must provide the
 * full storefront shell itself (header + footer + mobile nav) — otherwise an
 * unmatched URL would lose all site navigation.
 *
 * `generateMetadata` gives the tab a Persian title; the shared body lives in
 * `src/components/store/NotFoundContent.tsx`.
 */
import { StoreHeader } from "@/components/store/StoreHeader";
import StoreFooter from "@/components/store/StoreFooter";
import MobileBottomNav from "@/components/store/MobileBottomNav";
import FloatingContactWidget from "@/components/store/FloatingContactWidget";
import NotFoundContent from "@/components/store/NotFoundContent";
import {
  getStorefrontShellData,
  getNavCategories,
  getContactChannelsByLocation,
} from "@/services/db/storefront";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "صفحه پیدا نشد | موبوتک",
  description:
    "صفحه مورد نظر شما پیدا نشد. جستجو کنید یا به صفحه اصلی و محصولات موبوتک بازگردید.",
};

export default async function NotFound() {
  const [shell, navCategories, channels] = await Promise.all([
    getStorefrontShellData(),
    getNavCategories(),
    getContactChannelsByLocation(),
  ]);

  return (
    <div className="flex-1 min-h-dvh flex-col bg-[#0A0A0A] text-neutral-100 pb-20 md:pb-0">
      <StoreHeader
        shell={shell}
        headerChannels={channels.header}
        navCategories={navCategories}
      />
      <NotFoundContent />
      <StoreFooter shell={shell} footerChannels={channels.footer} />
      <MobileBottomNav />
      <FloatingContactWidget channels={channels.floating} />
    </div>
  );
}
