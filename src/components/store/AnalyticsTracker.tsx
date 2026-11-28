"use client";

/**
 * AnalyticsTracker — Lightweight client component that fires non-blocking
 * POST /api/analytics/event (keepalive: true) for:
 *   - PAGE_VIEW on every route change
 *   - PRODUCT_VIEW via <ProductViewTracker productId={...} /> on product pages
 *   - CONTACT_CLICK via trackContactClick(channelId, productId?) wired into
 *     ProductContactActions, FloatingContactWidget and /contact channel links.
 *
 * Mount `<AnalyticsTracker />` once in the store layout. All requests are
 * fire-and-forget: analytics must never block or break navigation.
 */
import { useEffect } from "react";
import { usePathname } from "next/navigation";

interface AnalyticsEventPayload {
  type: "PAGE_VIEW" | "PRODUCT_VIEW" | "CONTACT_CLICK";
  path: string;
  productId?: string;
  channelId?: string;
  deviceType?: string;
  os?: string;
  referrer?: string;
}

function getOS(): string {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent;
  if (/windows/i.test(ua)) return "Windows";
  if (/macintosh|mac os x/i.test(ua)) return "macOS";
  if (/iphone|ipad|ipod/i.test(ua)) return "iOS";
  if (/android/i.test(ua)) return "Android";
  if (/linux/i.test(ua)) return "Linux";
  return "unknown";
}

function getDeviceType(): string {
  if (typeof navigator === "undefined") return "desktop";
  return navigator.userAgent.includes("Mobi") ? "mobile" : "desktop";
}

/** Fire-and-forget POST /api/analytics/event — never throws, never blocks. */
function sendAnalyticsEvent(payload: AnalyticsEventPayload): void {
  if (typeof window === "undefined") return;

  try {
    void fetch("/api/analytics/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        deviceType: getDeviceType(),
        os: getOS(),
        referrer: typeof document !== "undefined" ? document.referrer || "" : "",
      }),
      keepalive: true,
    }).catch(() => {
      // Analytics failures must stay silent.
    });
  } catch {
    // Never let tracking break the page.
  }
}

/**
 * Tracks a page view on every route change (pathname).
 */
export function AnalyticsTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;
    sendAnalyticsEvent({ type: "PAGE_VIEW", path: pathname });
  }, [pathname]);

  return null;
}

/**
 * Tracks a product detail view exactly once per mount.
 * Render inside the product detail page body.
 */
export function ProductViewTracker({ productId }: { productId: string }) {
  useEffect(() => {
    if (!productId) return;
    sendAnalyticsEvent({
      type: "PRODUCT_VIEW",
      productId,
      path: window.location.pathname,
    });
  }, [productId]);

  return null;
}

/**
 * Tracks a contact channel click. Call from click handlers on contact buttons.
 *
 * @param channelId - The ContactChannel ID
 * @param productId - Optional product ID when clicked from a product page
 */
export function trackContactClick(channelId: string, productId?: string): void {
  sendAnalyticsEvent({
    type: "CONTACT_CLICK",
    channelId,
    productId,
    path: typeof window !== "undefined" ? window.location.pathname : "/",
  });
}
