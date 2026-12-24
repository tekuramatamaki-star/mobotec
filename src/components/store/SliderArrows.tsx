"use client";

/**
 * SliderArrows — the ONLY client part of HorizontalSlider.
 *
 * RTL semantics: the track starts at the right edge and "next" content
 * lives to the LEFT, so:
 *   - "next" button sits on the left, chevron points left, scrolls left
 *     (negative scrollLeft delta in RTL browsers).
 *   - "prev" button sits on the right, chevron points right, scrolls back.
 * Scroll amount is ~80% of the visible track width (one "page").
 *
 * Hidden below `lg` where users swipe the track — 44×44px circular
 * buttons satisfy WCAG target size on desktop.
 */
interface SliderArrowsProps {
  /** DOM id of the scrollable track element rendered by the server. */
  targetId: string;
  /** Number of items in the track (arrows only render when > 4, i.e. more
   *  than one desktop page of 4 visible cards). */
  count: number;
  label?: string;
}

export default function SliderArrows({ targetId, count, label }: SliderArrowsProps) {
  if (count <= 4) return null;

  const scroll = (direction: "prev" | "next") => {
    const container = document.getElementById(targetId);
    if (!container) return;
    const amount = Math.round(container.clientWidth * 0.8);
    container.scrollBy({
      left: direction === "next" ? -amount : amount,
      behavior: "smooth",
    });
  };

  const buttonClass =
    "hidden lg:flex absolute top-1/2 -translate-y-1/2 h-11 w-11 items-center justify-center rounded-full bg-neutral-900/80 border border-neutral-700 text-neutral-300 shadow-lg hover:bg-yellow-400 hover:text-neutral-950 transition-all z-10";

  return (
    <>
      <button
        type="button"
        onClick={() => scroll("prev")}
        className={`${buttonClass} right-1`}
        aria-label={label ? `اسلاید قبلی ${label}` : "اسلاید قبلی"}
      >
        <svg
          className="w-6 h-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m9 6 6 6-6 6" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => scroll("next")}
        className={`${buttonClass} left-1`}
        aria-label={label ? `اسلاید بعدی ${label}` : "اسلاید بعدی"}
      >
        <svg
          className="w-6 h-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m15 6-6 6 6 6" />
        </svg>
      </button>
    </>
  );
}
