/**
 * HorizontalSlider — sleek RTL-friendly horizontal scroll carousel.
 *
 * SERVER COMPONENT on purpose: the track (items, links, images) is fully
 * server-rendered and streamed in the initial HTML/RSC payload — it is
 * never hydrated on the client. Only the navigation arrows are a tiny
 * client island (`SliderArrows`), which keeps main-thread hydration work
 * (and therefore Lighthouse TBT) low.
 *
 * Features:
 * - Smooth horizontal scrolling with CSS scroll-snap (snap-mandatory)
 * - Hidden native scrollbar, touch-swipe friendly
 * - Partial peek of next card on mobile so users know it's scrollable
 * - Left/Right circular navigation arrows (working properly in RTL)
 * - Every item wraps in a Next.js `<Link>` when an `href` is provided
 * - `className` merge allows further styling overrides
 */
import Link from "next/link";
import SliderArrows from "@/components/store/SliderArrows";
import SliderScrollbar from "@/components/store/SliderScrollbar";

interface HorizontalSliderProps {
  /** Array of items to display. Each item: { key, children, href? } */
  items: React.ReactNode[];
  /** Optional section title displayed above the slider */
  title?: string;
  /** Optional href for each item. If provided, each item wraps in a <Link>. */
  itemHrefs?: string[];
  /** Optional className string to append to the root slider container */
  className?: string;
  /** Render custom content per item — receives index and returns ReactNode */
  renderItem?: (index: number) => React.ReactNode;
  /** Explicit DOM id for the track (when the heading is rendered outside). */
  id?: string;
  /** Width classes for each item wrapper (basis-… per breakpoint). */
  itemClassName?: string;
}

/**
 * Module-level counter used only when a slider has no `title`: ids must be
 * unique within a single rendered document, and server components are never
 * re-executed on the client (their output ships in the RSC payload), so a
 * monotonic counter cannot cause a hydration mismatch.
 */
let untitledSliderCounter = 0;

/**
 * Stable DOM id for the scrollable track — derived from the Persian title
 * (letters/digits kept, everything else collapsed to `-`) so identical
 * titles on one page still get distinct ids via the fallback counter.
 */
function buildSliderId(title?: string): string {
  const trimmed = title?.trim();
  if (trimmed) {
    const slug = trimmed
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "");
    if (slug) return `slider-${slug}`;
  }
  untitledSliderCounter += 1;
  return `slider-${untitledSliderCounter}`;
}

/**
 * Default item wrapper: if itemHrefs is provided, each child wraps in a Link.
 * Otherwise, the child is rendered as-is.
 */
function ItemWrapper({
  children,
  index,
  href,
  itemClassName,
}: { children: React.ReactNode; index: number; href?: string; itemClassName?: string }) {
  // Standard product-card size (Round 5): fixed frame, image fits inside it.
  // Mobile ~46% = 2 cards + peek, sm ~31% = 3 + peek, lg ~23% = 4 + peek.
  const width = `shrink-0 snap-start ${itemClassName ?? "basis-[46%] sm:basis-[31%] lg:basis-[23%]"}`;
  if (href) {
    return (
      <Link
        key={index}
        href={href}
        className={`${width} flex flex-col items-center gap-2 rounded-xl border border-neutral-800 hover:border-yellow-500/60 transition-colors p-4`}
      >
        {children}
      </Link>
    );
  }
  return (
    <div key={index} className={width}>
      {children}
    </div>
  );
}

export default function HorizontalSlider({
  items,
  title,
  itemHrefs,
  className: appendedClassName,
  renderItem,
  id,
  itemClassName,
}: HorizontalSliderProps) {
  const sliderId = id ?? buildSliderId(title);

  return (
    <div className="space-y-4">
      {/* Section title */}
      {title && (
        <h2 className="text-lg font-bold text-neutral-100 px-4 sm:px-6">{title}</h2>
      )}

      <div className="relative">
        <div
          id={sliderId}
          className={`relative flex flex-nowrap items-start overflow-x-auto snap-x snap-mandatory scroll-smooth gap-4 no-scrollbar ${appendedClassName ?? ""}`}
        >
          {items.map((child, index) => {
            const href = itemHrefs?.[index];
            const item = renderItem ? renderItem(index) : child;
            return (
              <ItemWrapper key={index} index={index} href={href} itemClassName={itemClassName}>
                {item}
              </ItemWrapper>
            );
          })}

        </div>

        {/* Navigation arrows — two independent 44×44px circles at the slider
            edges (WCAG target size), hidden on mobile where users swipe.
            Rendered by the only client island of this component. */}
        <SliderArrows targetId={sliderId} count={items.length} label={title} />
        {/* Visible scrollbar bar on desktop (Ya request) */}
        <SliderScrollbar targetId={sliderId} label={title} />
      </div>
    </div>
  );
}
