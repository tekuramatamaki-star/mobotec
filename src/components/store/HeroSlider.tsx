"use client";

/**
 * HeroSlider — full-bleed banner carousel that displays the image at its
 * NATURAL aspect ratio (zero cropping, zero black bars):
 *   - The wrapper is simply `relative w-full overflow-hidden bg-black` so the
 *     frame automatically matches the image's intrinsic dimensions.
 *   - The `<img>` is `block w-full h-auto select-none` — it scales to 100%
 *     width and its height follows the natural aspect ratio.
 *   - Mobile art (if provided) is preferred on ≤767px via `<picture>`.
 *   - NO forced overlays: scrim/title/CTA render only when `showOverlay=true`
 *     and the button NEVER defaults to «مشاهده محصولات».
 *   - When no overlay and the banner has a `link`, the ENTIRE banner wraps
 *     in a `<Link>`.
 *   - Arrows & dots are glassmorphic, centered vertically inside the image
 *     wrapper, never clipped.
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
        className="block w-full h-auto select-none"
      />
    </picture>
  );

  const frame = showImage && primaryUrl ? (
    // Wrapper simply follows the image's natural aspect ratio.
    <div className="relative w-full overflow-hidden bg-black rounded-xl md:rounded-3xl">
      {media}
    </div>
  ) : (
    // No image (or every variant failed): a minimal gradient placeholder.
    <div className="relative w-full min-h-[180px] sm:min-h-[260px] md:min-h-[380px] overflow-hidden bg-gradient-to-br from-neutral-900 via-neutral-950 to-neutral-900 rounded-xl md:rounded-3xl" />
  );

  return (
    <section className="relative w-full mx-auto max-w-6xl px-0 sm:px-6 lg:px-8">
      {/* Mobile is full-bleed (zero outer padding); `sm+` returns to the site container. */}
      <div className="relative w-full">
        {/* 1) Image layer — displays at 100% natural aspect ratio, no cropping. */}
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
            <div className="absolute inset-0 z-10 bg-gradient-to-l from-black/75 via-black/40 to-transparent rounded-xl md:rounded-3xl" />
            <div className="absolute inset-0 z-20 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 flex flex-col justify-center pt-4 md:pt-8">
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

        {/* Navigation arrows — glassmorphic, centered vertically inside the image wrapper. */}
        {slides.length > 1 && (
          <>
            <button
              type="button"
              onClick={prevSlide}
              className="absolute start-3 md:start-5 top-1/2 -translate-y-1/2 z-20 h-10 w-10 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-white hover:bg-yellow-400 hover:text-black transition flex items-center justify-center"
              aria-label="اسلاید قبلی"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={nextSlide}
              className="absolute end-3 md:end-5 top-1/2 -translate-y-1/2 z-20 h-10 w-10 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-white hover:bg-yellow-400 hover:text-black transition flex items-center justify-center"
              aria-label="اسلاید بعدی"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Pagination dots — cleanly positioned at bottom center. */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex gap-1.5 sm:gap-2">
              {slides.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => goToSlide(idx)}
                  className={`w-1.5 h-1.5 sm:w-2.5 sm:h-2.5 rounded-full transition-colors ${activeIndex === idx ? "bg-yellow-400" : "bg-white/60"}`}
                  aria-label={`اسلاید ${idx + 1}`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
