"use client";

/**
 * BackButton — Back arrow at the physical top-left corner (end side in RTL)
 * of the storefront, shown on every inner page and hidden on `/`.
 *
 * Rendered inside `StoreHeader` (top row) and inside the sticky title-bar
 * headers / breadcrumb rows of the inner `(store)` pages, so it participates
 * in the page chrome instead of floating over titles, images or hero content.
 *
 * Click behaviour:
 *   - Internal navigation (`history.length > 1` and the referrer is empty or
 *     same-origin) → `router.back()`.
 *   - Direct external landing (Google, Instagram, …) → clean `router.push`
 *     to the logical parent: `/products/...` → `/products`,
 *     `/blog/...` → `/blog`, anything else → `/`.
 */
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";

/** Logical parent route used when `history.back()` is not available. */
function parentRoute(pathname: string): string {
  if (pathname.startsWith("/products/")) return "/products";
  if (pathname.startsWith("/blog/")) return "/blog";
  return "/";
}

export default function BackButton() {
  const pathname = usePathname();
  const router = useRouter();

  // Never show on the homepage.
  if (!pathname || pathname === "/") return null;

  const handleClick = () => {
    // Blog: deterministic parent (history/referrer can be a no-op there).
    if (pathname === "/blog" || pathname.startsWith("/blog/")) {
      router.push(parentRoute(pathname));
      return;
    }
    const internalNavigation =
      window.history.length > 1 &&
      (document.referrer === "" ||
        document.referrer.startsWith(window.location.origin));

    if (internalNavigation) {
      router.back();
    } else {
      router.push(parentRoute(pathname));
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="بازگشت"
      title="بازگشت"
      className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border border-neutral-800 bg-neutral-900/90 text-neutral-200 hover:border-yellow-400/60 hover:text-yellow-400 active:scale-95 transition shrink-0"
    >
      <ArrowRight className="h-5 w-5 shrink-0" />
      <span className="hidden md:inline text-xs font-medium">بازگشت</span>
    </button>
  );
}
