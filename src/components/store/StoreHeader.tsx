"use client";

/**
 * StoreHeader — Sticky header matching the reference two-row layout:
 *   Top row: mobile drawer trigger, Mobotech logo, central rounded search bar,
 *            quick contact button(s) from header ContactChannels.
 *   Bottom nav row (desktop): «دسته‌بندی کالاها» dropdown + links
 *   (پیشنهادهای ویژه, محصولات, وبلاگ, سوالات متداول, تماس با ما).
 *
 * Client component for drawer/search state. Receives shell data as props.
 */
import { useEffect, useRef, useState } from "react";
import { Search, Menu, X, Phone, ArrowRight } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

interface StoreHeaderProps {
  shell: {
    shopName: string;
    siteName: string;
    siteTagline: string;
    logoFileId: string | null;
    logoStorageProvider: string;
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

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/products?q=${encodeURIComponent(searchQuery.trim())}`);
    }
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
      return `tel:${channel.phoneNumber}`;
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
      <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-6 md:py-3.5">
        {/* Mobile drawer trigger */}
        <button
          type="button"
          onClick={() => setDrawerOpen(!drawerOpen)}
          className="md:hidden p-2 rounded-lg text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100 transition-colors"
          aria-label="فهرست"
        >
          <Menu size={20} />
        </button>

        {/* Logo */}
        <Link
          href="/"
          className="flex items-center gap-2 md:gap-3"
          aria-label="صفحه اصلی موبوتک"
        >
          {shell.logoFileId ? (
            <img
              src={`/api/media/${shell.logoFileId}`}
              alt={shell.siteName}
              className="h-10 sm:h-11 w-auto object-contain"
            />
          ) : (
            <>
              {/* Mobile: square icon logo */}
              <img
                src="/brand/logo-icon.jpg"
                alt={shell.siteName}
                className="h-8 w-8 md:hidden object-contain rounded-lg"
                style={{ mixBlendMode: 'lighten' as const }}
              />
              {/* Desktop: full horizontal logo */}
              <img
                src="/brand/logo-full.jpg"
                alt={shell.siteName}
                className="hidden md:block h-10 sm:h-11 w-auto object-contain"
                style={{ mixBlendMode: 'lighten' as const }}
              />
            </>
          )}
        </Link>

        {/* Central search bar */}
        {shell.headerShowSearch && (
          <div className="hidden md:flex-1 max-w-xl">
            <form
              onSubmit={handleSearchSubmit}
              className="relative"
            >
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی گوشی، برند، لوازم جانبی..."
                className="w-full bg-neutral-900 border border-neutral-700 rounded-full pl-10 pr-4 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 placeholder-neutral-500"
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
            className="hidden md:flex items-center gap-2 px-3 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 text-xs font-semibold rounded-full transition-colors"
          >
            <Phone size={16} /> {shell.headerContactButtonText}
          </button>
        )}
      </div>

      {/* Bottom nav row (desktop) */}
      <nav className="hidden md:flex items-center justify-center gap-1 border-t border-neutral-800 bg-neutral-900/50 px-6 py-2">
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
            <ArrowRight
              size={14}
              className={`text-xs transition-transform ${categoriesOpen ? "-rotate-90" : ""}`}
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
          سوالات متداول
        </Link>
        <Link
          href="/contact"
          className="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800"
        >
          تماس با ما
        </Link>
      </nav>

      {/* Mobile drawer overlay */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="absolute top-4 right-4"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="p-2 rounded-lg bg-neutral-800 text-neutral-400 hover:text-neutral-100"
            >
              <X size={20} />
            </button>
          </div>
          <nav className="text-right space-y-4 px-8">
            <Link
              href="/"
              onClick={() => setDrawerOpen(false)}
              className="block px-4 py-2 rounded-lg text-lg font-medium text-neutral-100 hover:bg-neutral-800"
            >
              خانه
            </Link>
            <Link
              href="/products"
              onClick={() => setDrawerOpen(false)}
              className="block px-4 py-2 rounded-lg text-lg font-medium text-neutral-100 hover:bg-neutral-800"
            >
              محصولات
            </Link>
            <Link
              href="/blog"
              onClick={() => setDrawerOpen(false)}
              className="block px-4 py-2 rounded-lg text-lg font-medium text-neutral-100 hover:bg-neutral-800"
            >
              وبلاگ
            </Link>
            <Link
              href="/faq"
              onClick={() => setDrawerOpen(false)}
              className="block px-4 py-2 rounded-lg text-lg font-medium text-neutral-100 hover:bg-neutral-800"
            >
              سوالات متداول
            </Link>
            <Link
              href="/contact"
              onClick={() => setDrawerOpen(false)}
              className="block px-4 py-2 rounded-lg text-lg font-medium text-neutral-100 hover:bg-neutral-800"
            >
              تماس با ما
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
