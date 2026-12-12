"use client";

/**
 * HeroSlider — big, edge-to-edge banner carousel (Digikala/Technolife style):
 *   - Mobile is FULL-BLEED (`px-0`, `rounded-xl`): the banner owns the whole
 *     width with zero outer padding; `sm+` keeps the site container padding.
 *   - The frame is ALWAYS large: `min-h-[180px] sm:min-h-[260px]
 *     md:min-h-[380px] max-h-[540px]` + `object-cover object-center`, so the
 *     image fills 100% of the frame with ZERO black bars (cropping beats
 *     letterboxing) at every breakpoint.
 *   - Responsive art: the dedicated mobile image (`mobileFileId`) is served
 *     via `<picture media="(max-width: 767px)">` when available; the desktop
 *     image is the universal fallback (and the no-image gradient keeps the
 *     frame height).
 *   - NO forced overlays: the readability scrim + title/description/CTA
 *     render ONLY when the banner row has `showOverlay = true`, and the
 *     button NEVER defaults to «مشاهده محصولات» — it renders only when an
 *     explicit `ctaText` (and `link`) is set. Graphic banners that already
 *     carry their own text show untouched.
 *   - When no overlay is shown and the banner has a `link`, the ENTIRE
 *     banner wraps in a `<Link>`.
 *   - Arrows & dots are subtle and compact on mobile so they never cover
 *     the banner artwork (only rendered when slides.length > 1).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

interface BannerDto {
  id: string;
  title: string;
  description: string | null;
  desktopFileId: string | null;
  desktopStorageProvider: string;
  mobileFileId: string | null;
  mobileStorageProvider: string;
  link: string | null;
  sortOrder: number;
  isActive: boolean;
  /** Text/CTA overlay flag — graphic banners keep this off (default). */
  showOverlay?: boolean;
  /** Explicit CTA label; the button renders only when set. */
  ctaText?: string | null;
}

interface HeroSliderProps {
  banners: BannerDto[];
}

const DEFAULT_BANNER: BannerDto = {
  id: "default",
  title: "",
  description: null,
  desktopFileId: null,
  desktopStorageProvider: "telegram",
  mobileFileId: null,
  mobileStorageProvider: "telegram",
  link: "/products",
  sortOrder: 0,
  isActive: true,
  showOverlay: false,
  ctaText: null,
};

export default function HeroSlider({ banners }: HeroSliderProps) {
  const slides = banners.length > 0 ? banners : [DEFAULT_BANNER];
  const [activeIndex, setActiveIndex] = useState(0);
  // fileId of a resource that failed (upstream 404/502) — keyed by fileId so
  // a failure of one variant (mobile/desktop) never hides the other.
  const [failedId, setFailedId] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const goToSlide = useCallback((index: number) => {
    setActiveIndex(((index % slides.length) + slides.length) % slides.length);
  }, [slides.length]);

  const nextSlide = useCallback(() => {
    goToSlide(activeIndex + 1);
  }, [activeIndex, goToSlide]);

  const prevSlide = useCallback(() => {
    goToSlide(activeIndex - 1);
  }, [activeIndex, goToSlide]);

  useEffect(() => {
    intervalRef.current = setInterval(nextSlide, 5000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [nextSlide]);

  const current = slides[activeIndex];
  const desktopId = current.desktopFileId || null;
  const mobileId = current.mobileFileId || null;
  const desktopUrl = desktopId ? `/api/media/${desktopId}` : null;
  const mobileUrl = mobileId ? `/api/media/${mobileId}` : null;
  // Universal fallback = desktop art; the dedicated mobile art is preferred
  // on small screens until it fails, then we degrade to the desktop image.
  const primaryId = desktopId ?? mobileId;
  const primaryUrl = desktopUrl ?? mobileUrl;
  const mobileActive = Boolean(mobileUrl && primaryUrl && failedId !== mobileId);
  const activeId = mobileActive ? mobileId : primaryId;
  const activeUrl = mobileActive ? mobileUrl : primaryUrl;
  const showImage = Boolean(activeUrl) && failedId !== activeId;

  // Overlay policy (graphic banners stay untouched):
  const hasText = Boolean(current.title?.trim() || current.description?.trim());
  const overlayOn = current.showOverlay === true && hasText;
  const ctaLabel = current.ctaText?.trim() ?? "";
  const linkHref = current.link?.trim() || null;
  const showCta = overlayOn && ctaLabel.length > 0 && linkHref !== null;
  // Whole-banner link only when the graphic is NOT covered by an overlay.
  const wrapInLink = !overlayOn && linkHref !== null;

  function handleImageError(event: React.SyntheticEvent<HTMLImageElement>) {
    const el = event.currentTarget;
    const url = el.currentSrc || el.src || "";
    const key = url.split("/").pop();
    setFailedId(key || primaryId);
  }

  const media = (
    <picture>
      {mobileActive && mobileUrl ? (
        <source media="(max-width: 767px)" srcSet={mobileUrl} />
      ) : null}
      <img
        src={primaryUrl ?? undefined}
        alt={current.title || "بنر موبوتک"}
        loading="eager"
        fetchPriority="high"
        decoding="async"
        onError={handleImageError}
        className="absolute inset-0 w-full h-full object-cover object-center"
      />
    </picture>
  );

  const frame = showImage && primaryUrl ? (
    // Desktop frame: 21:9 (1600:540) aspect ratio — matches crop output.
    // Mobile frame: 3:2 (900:600) — handled by the <picture> source swap.
    // The container has a locked aspect so the image fills 100% edge-to-edge
    // with object-cover — zero black bars, zero letterboxing.
    <div
      className="relative w-full overflow-hidden rounded-xl md:rounded-3xl border border-neutral-800 bg-black"
      style={{ aspectRatio: mobileActive ? "3/2" : "80/27" }}
    >
      {media}
    </div>
  ) : (
    // No image (or every variant failed): an in-flow gradient keeps the
    // exact same frame aspect so the layout never collapses.
    <div
      className="relative w-full overflow-hidden rounded-xl md:rounded-3xl border border-neutral-800 bg-gradient-to-br from-neutral-900 via-neutral-950 to-neutral-900"
      style={{ aspectRatio: "80/27" }}
    />
  );

  return (
    <section className="relative w-full mx-auto max-w-7xl px-0 sm:px-6 lg:px-8">
      {/* Mobile is full-bleed (zero outer padding) so the banner is big and
          prominent; `sm+` returns to the site container. */}
      <div className="relative w-full overflow-hidden rounded-xl md:rounded-3xl border border-neutral-800 bg-black">
        {/* 1) Image layer — always large & bar-free: min-h guarantees a big
            frame on every breakpoint, max-h caps ultra-wide, and
            object-cover fills 100% (cropping instead of letterboxing). */}
        {wrapInLink ? (
          <Link
            href={linkHref ?? "/products"}
            className="block"
            aria-label={current.title || "بنر موبوتک"}
          >
            {frame}
          </Link>
        ) : (
          frame
        )}

        {/* 2) Overlay — ONLY for banners explicitly opted in
            (showOverlay = true). Graphic banners with baked-in text render
            completely untouched: no scrim, no title, no button. */}
        {overlayOn && (
          <>
            <div className="absolute inset-0 z-10 bg-gradient-to-l from-black/75 via-black/40 to-transparent" />
            <div className="absolute inset-0 z-20 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col justify-center pt-4 md:pt-8">
              <div className="max-w-2xl">
                <h1 className="text-2xl md:text-3xl font-bold text-neutral-50 mb-2 leading-tight line-clamp-2">
                  {current.title}
                </h1>
                {current.description && (
                  <p className="text-sm md:text-base text-neutral-300 mb-4 line-clamp-2">
                    {current.description}
                  </p>
                )}
                {/* The button NEVER falls back to a default label — only an
                    explicit ctaText (plus a link) can render it. */}
                {showCta && (
                  <Link
                    href={linkHref ?? "/products"}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg text-sm transition-colors"
                  >
                    {ctaLabel}
                    <ChevronRight size={16} />
                  </Link>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Navigation arrows + dots — subtle & compact on mobile, only with
          more than one slide. */}
      {slides.length > 1 && (
        <>
          <button
            type="button"
            onClick={prevSlide}
            className="absolute left-1.5 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-black/30 hover:bg-yellow-400 text-neutral-100 hover:text-neutral-950 transition-colors flex items-center justify-center"
            aria-label="اسلاید قبلی"
          >
            <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <button
            type="button"
            onClick={nextSlide}
            className="absolute right-1.5 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-black/30 hover:bg-yellow-400 text-neutral-100 hover:text-neutral-950 transition-colors flex items-center justify-center"
            aria-label="اسلاید بعدی"
          >
            <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          {/* Dots */}
          <div className="absolute bottom-2 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 flex gap-1.5 sm:gap-2">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => goToSlide(idx)}
                className={`w-1.5 h-1.5 sm:w-2.5 sm:h-2.5 rounded-full transition-colors ${activeIndex === idx ? "bg-yellow-400" : "bg-neutral-600/60"}`}
                aria-label={`اسلاید ${idx + 1}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
