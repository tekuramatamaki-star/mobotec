"use client";
import { mediaUrl } from "@/lib/media";

/**
 * StoreHeader — Sticky header matching the reference two-row layout:
 *   Top row: mobile drawer trigger, Mobotech logo, central rounded search bar
 *            (desktop), compact search trigger + collapsible search bar
 *            (mobile), quick contact button(s) from header ContactChannels.
 *   Bottom nav row (desktop): «دسته‌بندی کالاها» dropdown + links
 *   (پیشنهادهای ویژه, محصولات, وبلاگ, سؤالات متداول, تماس با ما).
 *
 * Every search submits straight to `/products?q=<query>`.
 * The back arrow is NOT rendered here: each internal page already carries
 * its own `BackButton` in its breadcrumb/title row, and duplicating it in the
 * site chrome would show two arrows side by side.
 *
 * Client component for drawer/search state. Receives shell data as props.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Menu, X, Phone, ChevronDown } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { parsePhoneNumbers } from "@/lib/contact-template";
import { HeaderSearchField } from "@/components/store/HeaderSearchField";

/** Intrinsic size of the bundled fallback logo (`public/brand/logo-full.jpg`). */
const LOGO_WIDTH = 3584;
const LOGO_HEIGHT = 1184;

/** Shared row style for the links inside the mobile drawer (44px tap area). */
const DRAWER_LINK_CLASS =
  "flex min-h-[44px] items-center rounded-lg px-4 text-lg font-medium text-neutral-100 hover:bg-neutral-800 transition-colors";

interface StoreHeaderProps {
  shell: {
    shopName: string;
    siteName: string;
    siteTagline: string;
    logoFileId: string | null;
    logoStorageProvider: string;
    /** Intrinsic pixel size of the logo (explicit width/height → no CLS). */
    logoWidth: number | null;
    logoHeight: number | null;
    headerSticky: boolean;
    headerShowSearch: boolean;
    headerShowContactButton: boolean;
    headerContactButtonText: string;
    headerBackgroundColor: string;
    headerTextColor: string;
  };
  headerChannels: {
    id: string;
    name: string;
    type: string;
    icon: string | null;
    link: string | null;
    phoneNumber: string | null;
    identifier: string | null;
    displayLocations: string[];
  }[];
  navCategories: {
    id: string;
    name: string;
    slug: string;
    children: { id: string; name: string; slug: string }[];
  }[];
}

export function StoreHeader({ shell, headerChannels, navCategories }: StoreHeaderProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Accordion state for «دسته‌بندی کالاها» inside the mobile drawer.
  const [mobileCategoriesOpen, setMobileCategoriesOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const router = useRouter();
  const pathname = usePathname();
  // «دسته‌بندی کالاها» dropdown — closed by default, opened ONLY by click
  // (never hover-stuck): toggled by the button, closed by outside click,
  // Escape, or navigating away.
  //
  // Stored as "the path it was opened on" rather than a bare boolean, so a
  // route change makes the value stale and the menu closes by itself — no
  // `setState`-in-effect needed.
  const [openedAtPath, setOpenedAtPath] = useState<string | null>(null);
  const categoriesOpen = openedAtPath === pathname;
  const categoriesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!categoriesOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        categoriesRef.current &&
        !categoriesRef.current.contains(event.target as Node)
      ) {
        setOpenedAtPath(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenedAtPath(null);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [categoriesOpen]);

  // Single close path: every drawer link, the overlay and the X button share
  // it, so dismissing the menu also collapses the categories accordion.
  const closeDrawer = () => {
    setDrawerOpen(false);
    setMobileCategoriesOpen(false);
  };

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Dismiss the mobile keyboard once the search is submitted.
    event.currentTarget
      .querySelector<HTMLInputElement>('input[type="search"]')
      ?.blur();
    const query = searchQuery.trim();
    // Global search always lands on the catalog: /products?q=<query>
    router.push(query ? `/products?q=${encodeURIComponent(query)}` : "/products");
  };

  const buildContactLink = (channel: {
    type: string;
    link: string | null;
    phoneNumber: string | null;
    identifier: string | null;
  }): string | null => {
    if (channel.link) return channel.link;
    if (channel.type === "WHATSAPP" && channel.phoneNumber) {
      return `https://wa.me/${channel.phoneNumber}`;
    }
    if (channel.type === "TELEGRAM" && channel.identifier) {
      return `https://t.me/${channel.identifier}`;
    }
    if (channel.type === "PHONE" && channel.phoneNumber) {
      // First parsed number — hyphen-free ASCII digits, even when the
      // channel stores several newline/hyphen-separated numbers.
      const phone = parsePhoneNumbers(channel.phoneNumber)[0];
      return phone ? `tel:${phone}` : null;
    }
    return null;
  };

  const headerChannelsWithLinks = headerChannels.filter(
    (c) => c.displayLocations.includes("header"),
  );

  return (
    <header
      className="sticky top-0 z-50 border-b border-neutral-800 bg-[#0A0A0A]/95 backdrop-blur-md text-FAFAFA"
    >
      {/* Top row */}
      <div className="mx-auto flex w-full max-w-[1440px] items-center gap-3 px-4 py-3 md:gap-6 md:px-6 md:py-3.5">

        {/* Logo — the FULL brand logo (icon + «موبوتک» wordmark) on every
            viewport. The old split hid `logo-full.jpg` behind `hidden md:block`
            and showed only the square icon on mobile. 3584x1184 renders ~121px
            wide at h-10 (40px), well inside a 390px header row (no overflow). */}
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 md:gap-3"
          aria-label="صفحه اصلی موبوتک"
        >
          {shell.logoFileId ? (
            <Image
              src={mediaUrl(shell.logoFileId)}
              alt={shell.siteName}
              width={shell.logoWidth ?? LOGO_WIDTH}
              height={shell.logoHeight ?? LOGO_HEIGHT}
              quality={75}
              sizes="(max-width: 640px) 130px, 145px"
              className="h-10 sm:h-11 w-auto object-contain rounded-md"
              style={{ mixBlendMode: "lighten" }}
            />
          ) : (
            <Image
              src="/brand/logo-full.jpg"
              alt={shell.siteName}
              width={LOGO_WIDTH}
              height={LOGO_HEIGHT}
              quality={75}
              sizes="(max-width: 640px) 130px, 145px"
              className="h-10 sm:h-11 w-auto object-contain"
              style={{ mixBlendMode: "lighten" }}
            />
          )}
        </Link>

        {/* Central search bar */}
        {shell.headerShowSearch && (
          <div className="hidden min-w-0 md:flex md:flex-1 md:max-w-3xl md:mx-auto">
            <form
              onSubmit={handleSearchSubmit}
              className="group relative w-full"
            >
              <HeaderSearchField
                value={searchQuery}
                onChange={setSearchQuery}
                inputClassName="w-full bg-neutral-900 border border-neutral-700 rounded-full pl-10 pr-4 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              />
            </form>
          </div>
        )}

        {/* Quick contact button */}
        {shell.headerShowContactButton && headerChannelsWithLinks.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const link = buildContactLink(headerChannelsWithLinks[0]);
              if (link) window.location.href = link;
            }}
            className="hidden shrink-0 md:flex items-center gap-2 px-3 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 text-xs font-semibold rounded-full transition-colors"
          >
            <Phone size={16} /> {shell.headerContactButtonText}
          </button>
        )}
        {!(shell.headerShowContactButton && headerChannelsWithLinks.length > 0) && (
          <Link href="/contact" className="hidden shrink-0 items-center gap-2 rounded-full border border-neutral-700 px-3 py-2 text-xs font-semibold text-neutral-100 transition-colors hover:border-yellow-400 hover:text-yellow-400 md:flex">
            <Phone size={16} aria-hidden="true" /> تماس با ما
          </Link>
        )}

        {/* Mobile drawer trigger */}
        <button
          type="button"
          onClick={() => {
            if (drawerOpen) closeDrawer();
            else setDrawerOpen(true);
          }}
          aria-expanded={drawerOpen}
          aria-controls="mobile-drawer"
          className="ms-auto md:hidden flex min-h-[44px] min-w-[44px] items-center justify-center p-2 rounded-lg text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100 transition-colors"
          aria-label={drawerOpen ? "بستن فهرست" : "باز کردن فهرست"}
        >
          <Menu size={20} aria-hidden="true" />
        </button>
      </div>

      {/* Mobile search bar — the single search field on mobile (no separate
          trigger pill above it, which read as a duplicate bar). */}
      {shell.headerShowSearch && (
        <div
          id="mobile-search-bar"
          className="md:hidden border-t border-neutral-800 bg-[#0A0A0A] px-4 py-2.5"
        >
          <form onSubmit={handleSearchSubmit} className="group relative">
            <HeaderSearchField
              value={searchQuery}
              onChange={setSearchQuery}
              inputClassName="w-full bg-neutral-900 border border-neutral-700 rounded-full pl-10 pr-4 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            />
          </form>
        </div>
      )}

      {/* Bottom nav row (desktop) */}
      <nav
        aria-label="ناوبری اصلی"
        className="mx-auto hidden w-full max-w-[1440px] items-center justify-start gap-1 border-t border-neutral-800 bg-neutral-900/50 px-6 py-2 md:flex"
      >
        <Link
          href="/"
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
            pathname === "/"
              ? "bg-yellow-400 text-neutral-950"
              : "text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800"
          }`}
        >
          خانه
        </Link>
        <div ref={categoriesRef} className="relative">
          <button
            type="button"
            onClick={() =>
              setOpenedAtPath(categoriesOpen ? null : pathname)
            }
            aria-expanded={categoriesOpen}
            aria-haspopup="menu"
            aria-controls="store-categories-menu"
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              categoriesOpen
                ? "bg-yellow-400 text-neutral-950"
                : "text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800"
            }`}
          >
            دسته‌بندی کالاها
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={`shrink-0 transition-transform ${categoriesOpen ? "rotate-180" : ""}`}
            />
          </button>
          {categoriesOpen && navCategories.length > 0 && (
            <div
              id="store-categories-menu"
              role="menu"
              // RTL: right edge of the panel aligns with the trigger's right
              // edge; z-50 keeps it above the hero slider and page content.
              className="absolute right-0 top-full mt-2 w-56 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl z-50 overflow-hidden"
            >
              {navCategories.map((cat) => (
                <Link
                  key={cat.id}
                  role="menuitem"
                  href={`/category/${cat.slug}`}
                  onClick={() => setOpenedAtPath(null)}
                  className="block px-4 py-2 text-sm text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          )}
        </div>
        <Link
          href="/products"
          className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800"
        >
          محصولات
        </Link>
        <Link
          href="/blog"
          className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800"
        >
          وبلاگ
        </Link>
        <Link
          href="/faq"
          className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800"
        >
          سؤالات متداول
        </Link>
        <Link
          href="/contact"
          className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800"
        >
          تماس با ما
        </Link>
      </nav>

      {/* Mobile drawer — solid opaque panel: `bg-neutral-950` (AGENTS.md §5
          #0A0A0A) fully covers the hero, so banner text can never bleed
          through the menu. RTL: the panel slides in from the right.
          Rendered through a portal into <body>: this header has
          `backdrop-blur-md`, which makes it the containing block for
          `position: fixed` descendants, so an in-header drawer would be
          clipped to the 64px header box instead of covering the viewport. */}
      {drawerOpen &&
        createPortal(
          <div
            id="mobile-drawer"
            className="fixed inset-0 z-[70] bg-black/70"
            onClick={closeDrawer}
          >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="فهرست ناوبری"
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-y-0 right-0 flex w-[86%] max-w-sm flex-col border-l border-neutral-800 bg-neutral-950 shadow-2xl"
          >
            {/* Panel header */}
            <div className="flex items-center justify-between gap-3 border-b border-neutral-800 px-4 py-3">
              <span className="flex items-center gap-2 text-sm font-bold text-neutral-100"><Image src="/brand/logo-icon.jpg" alt="" width={36} height={36} className="size-9 shrink-0 rounded-lg bg-black object-contain" />فهرست</span>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="بستن فهرست"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center p-2 rounded-lg bg-neutral-800 text-neutral-400 hover:text-neutral-100 transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            {/* Links — every one of them closes the menu via closeDrawer() */}
            <nav
              aria-label="لینک‌های ناوبری"
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-1.5 pb-6"
            >
              <Link href="/" onClick={closeDrawer} className={DRAWER_LINK_CLASS}>
                خانه
              </Link>
              <Link href="/products" onClick={closeDrawer} className={DRAWER_LINK_CLASS}>
                محصولات
              </Link>

              {/* «دسته‌بندی کالاها» — expandable accordion over the SAME
                  active categories prop used by the desktop dropdown. */}
              {navCategories.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setMobileCategoriesOpen((open) => !open)}
                    aria-expanded={mobileCategoriesOpen}
                    aria-controls="mobile-categories"
                    className={`flex w-full items-center justify-start gap-2 rounded-lg px-4 py-2.5 text-lg font-medium transition-colors ${
                      mobileCategoriesOpen
                        ? "bg-yellow-400 text-neutral-950"
                        : "text-neutral-100 hover:bg-neutral-800"
                    }`}
                  >
                    دسته‌بندی کالاها
                    <ChevronDown
                      aria-hidden="true"
                      size={18}
                      className={`transition-transform ${mobileCategoriesOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                  {mobileCategoriesOpen && (
                    <div
                      id="mobile-categories"
                      className="mt-1 mr-3 border-r border-neutral-800 pr-3 space-y-1"
                    >
                      {navCategories.map((cat) => (
                        <div key={cat.id}>
                          <Link
                            href={`/category/${cat.slug}`}
                            onClick={closeDrawer}
                            className="flex min-h-[44px] items-center rounded-lg px-3 text-base text-neutral-200 hover:bg-neutral-800 hover:text-neutral-50 transition-colors"
                          >
                            {cat.name}
                          </Link>
                          {cat.children.length > 0 && (
                            <div className="mr-4">
                              {cat.children.map((child) => (
                                <Link
                                  key={child.id}
                                  href={`/category/${child.slug}`}
                                  onClick={closeDrawer}
                                  className="flex min-h-[44px] items-center rounded-lg px-3 text-sm text-neutral-400 hover:bg-neutral-800 hover:text-neutral-50 transition-colors"
                                >
                                  {child.name}
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <Link href="/blog" onClick={closeDrawer} className={DRAWER_LINK_CLASS}>
                وبلاگ
              </Link>
              <Link href="/faq" onClick={closeDrawer} className={DRAWER_LINK_CLASS}>
                سؤالات متداول
              </Link>
              <Link href="/contact" onClick={closeDrawer} className={DRAWER_LINK_CLASS}>
                تماس با ما
              </Link>
            </nav>
            <div className="shrink-0 border-t border-neutral-800 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Link href="/products" onClick={closeDrawer} className="flex min-h-[44px] items-center justify-center rounded-xl bg-yellow-400 px-4 text-sm font-bold text-neutral-950 transition-colors hover:bg-yellow-300">
                مشاهده محصولات
              </Link>
            </div>
          </div>
          </div>,
          document.body,
        )}
    </header>
  );
}
