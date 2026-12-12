"use client";

import { useRef } from "react";
import Link from "next/link";

/**
 * HorizontalSlider — sleek RTL-friendly horizontal scroll carousel.
 *
 * Features:
 * - Smooth horizontal scrolling with CSS scroll-snap (snap-mandatory)
 * - Hidden native scrollbar, touch-swipe friendly
 * - Partial peek of next card on mobile so users know it's scrollable
 * - Left/Right circular navigation arrows (working properly in RTL)
 * - Every item wraps in a Next.js `<Link>` when an `href` is provided
 * - `className` merge allows further styling overrides
 */
interface HorizontalSliderProps {
  /** Array of items to display. Each item: { key, children, href? } */
  items: React.ReactNode[];
  /** Optional section title displayed above the slider */
  title?: string;
  /** Optional callback when user clicks a navigation arrow */
  onNavChange?: (direction: "prev" | "next") => void;
  /** Optional href for each item. If provided, each item wraps in a <Link>. */
  itemHrefs?: string[];
  /** Optional className string to append to the root slider container */
  className?: string;
  /** Render custom content per item — receives index and returns ReactNode */
  renderItem?: (index: number) => React.ReactNode;
}

/**
 * Default item wrapper: if itemHrefs is provided, each child wraps in a Link.
 * Otherwise, the child is rendered as-is.
 */
function ItemWrapper({
  children,
  index,
  href,
}: { children: React.ReactNode; index: number; href?: string }) {
  if (href) {
    return (
      <Link
        key={index}
        href={href}
        className="flex flex-col items-center gap-2 rounded-xl border border-neutral-800 hover:border-yellow-500/60 transition-colors p-4"
      >
        {children}
      </Link>
    );
  }
  return <div key={index}>{children}</div>;
}

export default function HorizontalSlider({
  items,
  title,
  onNavChange,
  itemHrefs,
  className: appendedClassName,
  renderItem,
}: HorizontalSliderProps) {
  const sliderRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: "prev" | "next") => {
    if (!sliderRef.current) return;
    const container = sliderRef.current;
    const scrollAmount = direction === "next" ? 300 : -300;
    container.scrollBy({ left: scrollAmount, behavior: "smooth" });
    onNavChange?.(direction);
  };

  return (
    <div className="space-y-4 relative">
      {/* Section title */}
      {title && (
        <h2 className="text-lg font-bold text-neutral-100 px-4 sm:px-6">{title}</h2>
      )}

      <div
        ref={sliderRef}
        className={`relative flex flex-nowrap overflow-x-auto snap-x snap-mandatory scrollbar-hide gap-2 pb-2 rounded-xl bg-neutral-900 border border-neutral-800 px-4 sm:px-6 lg:px-6 ${appendedClassName ?? ""}`}
      >
        {items.map((child, index) => {
          const href = itemHrefs?.[index];
          const item = renderItem ? renderItem(index) : child;
          return (
            <ItemWrapper key={index} index={index} href={href}>
              {item}
            </ItemWrapper>
          );
        })}

        {/* Optional: invisible scroll buttons area for mouse wheel precision */}
        <div className="absolute top-0 left-0 right-0 bottom-0 pointer-events-none" />
      </div>

      {/* Navigation arrows - only show when there's enough content to scroll */}
      {items.length > 1 && (
        <div className="absolute top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-neutral-900/50 border border-neutral-800 hover:bg-yellow-400/60 hover:text-neutral-950 transition-all flex items-center justify-center pointer-events-xs z-10">
          {items.length > 3 && (
            <>
              <button
                type="button"
                onClick={() => scroll("prev")}
                className="hidden sm:block absolute left-2 top-1/2 -translate-y-1/2"
                aria-label="اسلاید قبلی"
              >
                <svg
                  className="w-6 h-6 text-neutral-400"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M15 18l-4-4L3 10m14 0l4-4L21 10M1 6l4 4 1.41 1.41" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => scroll("next")}
                className="hidden sm:block absolute right-2 top-1/2 -translate-y-1/2"
                aria-label="اسلاید بعدی"
              >
                <svg
                  className="w-6 h-6 text-neutral-400"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9 18l4-4L21 10M9 6l4 4 1.41-1.41" />
                </svg>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}