"use client";

/**
 * SliderArrows — the ONLY client part of HorizontalSlider.
 *
 * The slider track (items, links, images) is server-rendered by
 * `HorizontalSlider` so the browser never has to hydrate ~15 cards per
 * slider. These two arrow buttons are the sole interactive island: they
 * look up the track by DOM id and scroll it, keeping the client JS and
 * hydration work for this section to a minimum (main-thread / TBT win).
 *
 * Hidden on mobile (`hidden sm:flex`) where users swipe the track —
 * 44×44px circular buttons satisfy WCAG target size on desktop.
 */
interface SliderArrowsProps {
  /** DOM id of the scrollable track element rendered by the server. */
  targetId: string;
  /** Number of items in the track (arrows only render when > 3). */
  count: number;
}

export default function SliderArrows({ targetId, count }: SliderArrowsProps) {
  if (count <= 3) return null;

  const scroll = (direction: "prev" | "next") => {
    const container = document.getElementById(targetId);
    if (!container) return;
    const scrollAmount = direction === "next" ? 300 : -300;
    container.scrollBy({ left: scrollAmount, behavior: "smooth" });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => scroll("prev")}
        className="hidden sm:flex absolute left-1 top-1/2 -translate-y-1/2 h-11 w-11 items-center justify-center rounded-full bg-neutral-900/70 border border-neutral-800 text-neutral-400 hover:bg-yellow-400 hover:text-neutral-950 transition-all z-10"
        aria-label="اسلاید قبلی"
      >
        <svg
          className="w-6 h-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M15 18l-4-4L3 10m14 0l4-4L21 10M1 6l4 4 1.41 1.41" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => scroll("next")}
        className="hidden sm:flex absolute right-1 top-1/2 -translate-y-1/2 h-11 w-11 items-center justify-center rounded-full bg-neutral-900/70 border border-neutral-800 text-neutral-400 hover:bg-yellow-400 hover:text-neutral-950 transition-all z-10"
        aria-label="اسلاید بعدی"
      >
        <svg
          className="w-6 h-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 18l4-4L21 10M9 6l4 4 1.41-1.41" />
        </svg>
      </button>
    </>
  );
}
