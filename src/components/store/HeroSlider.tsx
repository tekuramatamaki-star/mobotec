"use client";
import { mediaUrl } from "@/lib/media";

/**
 * HeroSlider — smooth horizontal sliding banner carousel.
 *
 * Features:
 *   - NO overlay arrows (prev/next removed completely)
 *   - Smooth CSS transform-based horizontal sliding (flex + transition-transform)
 *   - Auto-play with pause on hover/touch
 *   - Touch swipe on mobile, mouse drag on desktop
 *   - Pagination dots below the banner card (never covering the image)
 *   - Optional below-image caption & CTA bar (never covers artwork)
 *   - Zero CLS: every slide reserves its exact height up-front from the
 *     artwork's intrinsic aspect ratio (`MediaAsset`/Banner dimensions,
 *     falling back to the canonical admin banner slot), so nothing shifts
 *     while images load
 *   - Zero cropping: the box uses the artwork's TRUE aspect ratio and the
 *     image renders `object-contain`, so the whole banner (top logo, bottom
 *     graphics, side art) is always 100% visible on desktop and mobile
 *     (an unknown/stale size can letterbox on the black backdrop — it can
 *     never crop)
 *   - Lightweight delivery: artworks are rendered through `next/image`
 *     (AVIF/WebP, viewport-sized) instead of the raw multi-megabyte file
 *   - Only the first slide's mobile artwork is eager + fetchPriority=high
 *     (LCP); every other artwork lazy-loads
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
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
  /** Explicit CTA label for overlay; the button renders only when set. */
  ctaText?: string | null;
  /** Optional caption rendered in the bar BELOW the banner image. */
  caption?: string | null;
  /** Optional label of the gold CTA button in that below-image bar. */
  buttonText?: string | null;
  /** Intrinsic pixel size of the desktop artwork (null when unknown). */
  desktopWidth?: number | null;
  desktopHeight?: number | null;
  /** Intrinsic pixel size of the mobile artwork (null when unknown). */
  mobileWidth?: number | null;
  mobileHeight?: number | null;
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
  caption: null,
  buttonText: null,
};

/**
 * Canonical banner slot ratios — identical to the admin crop tool
 * (`/admin/appearance` → BannerCropModal: desktop 1600×540, mobile 900×600).
 * Used whenever `MediaAsset` has no intrinsic size for an artwork, so the
 * slide still reserves its height before a single image byte arrives.
 */
const DESKTOP_SLOT_ASPECT = 1600 / 540;
const MOBILE_SLOT_ASPECT = 900 / 600;

/** Hero is capped at `max-w-6xl` minus the `lg:px-8` gutters (1152 − 64). */
const HERO_SIZES = "(min-width: 1280px) 1088px, 100vw";

/** Aspect ratio of an artwork, or the canonical slot ratio when unknown. */
function aspectOf(
  width?: number | null,
  height?: number | null,
  fallback = 16 / 9,
): number {
  return width && height && width > 0 && height > 0 ? width / height : fallback;
}

/**
 * A single banner artwork: a fixed-aspect box (reserves the exact rendered
 * height → no layout shift) with a viewport-sized `next/image`.
 *
 * The box ratio comes from the artwork's REAL dimensions whenever they are
 * known, and `object-contain` guarantees the ENTIRE artwork stays visible —
 * `object-cover` here is what cropped the top/bottom of banners whose file
 * did not match the canonical slot ratio. With a correct ratio contain and
 * cover are pixel-identical, so nothing changes visually for slot-sized
 * files; only mismatched/unknown files behave differently (letterbox, not
 * crop).
 */
function SlideArtwork({
  src,
  alt,
  width,
  height,
  slotAspect,
  sizes,
  eager,
  className,
  onFailed,
}: {
  src: string;
  alt: string;
  width?: number | null;
  height?: number | null;
  /** Canonical aspect used when the intrinsic size is unknown. */
  slotAspect: number;
  sizes: string;
  /** Only the first slide's mobile-visible artwork is eager (LCP). */
  eager: boolean;
  /** Responsive visibility (`md:hidden` / `hidden md:block`) or `""`. */
  className: string;
  onFailed: () => void;
}) {
  return (
    <div
      className={`relative w-full shrink-0 overflow-hidden bg-black rounded-xl md:rounded-3xl ${className}`}
      style={{ aspectRatio: String(aspectOf(width, height, slotAspect)) }}
    >
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        quality={75}
        priority={eager}
        loading={eager ? undefined : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        className="select-none object-contain"
        draggable={false}
        onError={onFailed}
      />
    </div>
  );
}

/** The artwork rendered on a viewport: preferred variant, else the other one. */
interface Artwork {
  url: string;
  fileId: string;
  width?: number | null;
  height?: number | null;
  slotAspect: number;
}

function pickArtwork(
  preferred: { url: string | null; fileId: string | null; width?: number | null; height?: number | null; slotAspect: number },
  fallback: { url: string | null; fileId: string | null; width?: number | null; height?: number | null; slotAspect: number },
  failedIds: ReadonlySet<string>,
): Artwork | null {
  if (preferred.url && preferred.fileId && !failedIds.has(preferred.fileId)) {
    return { url: preferred.url, fileId: preferred.fileId, width: preferred.width, height: preferred.height, slotAspect: preferred.slotAspect };
  }
  if (fallback.url && fallback.fileId && !failedIds.has(fallback.fileId)) {
    return { url: fallback.url, fileId: fallback.fileId, width: fallback.width, height: fallback.height, slotAspect: fallback.slotAspect };
  }
  return null;
}

export default function HeroSlider({ banners }: HeroSliderProps) {
  const slides = banners.length > 0 ? banners : [DEFAULT_BANNER];
  const [activeIndex, setActiveIndex] = useState(0);
  /** Live drag offset in px, layered on top of the index-based % transform. */
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);

  const trackRef = useRef<HTMLDivElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isPausedRef = useRef(false);

  // fileIds of artworks that failed upstream (404/502) — each variant fails
  // independently, so the slider can fall back to the other artwork.
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(() => new Set());
  const markFailed = useCallback((fileId: string | null) => {
    if (!fileId) return;
    setFailedIds((prev) => (prev.has(fileId) ? prev : new Set(prev).add(fileId)));
  }, []);

  // NOTE: the track transform is purely percentage-based
  // (`translate3d(calc(-index * 100% + dragOffsetPx px))`) and resolves against
  // the clipped LTR card width, so it stays correct on resize with no bookkeeping.

  const goToSlide = useCallback((index: number) => {
    setActiveIndex(((index % slides.length) + slides.length) % slides.length);
  }, [slides.length]);

  const nextSlide = useCallback(() => {
    goToSlide(activeIndex + 1);
  }, [activeIndex, goToSlide]);

  // Auto-play with pause on hover/touch (disabled for reduced-motion users)
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    intervalRef.current = setInterval(() => {
      if (!isPausedRef.current) {
        nextSlide();
      }
    }, 5000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [nextSlide]);

  // Pause on hover/touch
  const handleMouseEnter = useCallback(() => {
    isPausedRef.current = true;
  }, []);

  const handleMouseLeave = useCallback(() => {
    isPausedRef.current = false;
  }, []);

  // Touch/mouse drag handlers — the offset is relative to the current slide
  // and is reset to 0 the instant the pointer/touch is released.
  const handleDragStart = useCallback((clientX: number) => {
    if (slides.length <= 1) return;
    setIsDragging(true);
    setDragStartX(clientX);
    setDragOffsetPx(0);
    isPausedRef.current = true;
  }, [slides.length]);

  const handleDragMove = useCallback((clientX: number) => {
    if (!isDragging || slides.length <= 1) return;
    const delta = clientX - dragStartX;
    let offset = delta;
    // Resistance at the first/last slide edges
    if (activeIndex === 0 && offset > 0) offset *= 0.3;
    if (activeIndex === slides.length - 1 && offset < 0) offset *= 0.3;
    setDragOffsetPx(offset);
  }, [isDragging, slides.length, activeIndex, dragStartX]);

  const handleDragEnd = useCallback(() => {
    if (!isDragging) return;
    setIsDragging(false);
    isPausedRef.current = false;
    const slideWidth = trackRef.current?.clientWidth ?? 0;
    const threshold = slideWidth * 0.25; // 25% of slide width to trigger slide change

    if (dragOffsetPx < -threshold && activeIndex < slides.length - 1) {
      goToSlide(activeIndex + 1);
    } else if (dragOffsetPx > threshold && activeIndex > 0) {
      goToSlide(activeIndex - 1);
    }
    // Reset the live drag offset immediately on release so the track snaps
    // back onto the index-based percentage transform.
    setDragOffsetPx(0);
  }, [isDragging, activeIndex, dragOffsetPx, slides.length, goToSlide]);

  // Mouse events
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    handleDragStart(e.clientX);
  }, [handleDragStart]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    handleDragMove(e.clientX);
  }, [handleDragMove]);

  const handleMouseUp = useCallback(() => {
    handleDragEnd();
  }, [handleDragEnd]);

  // Touch events
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    handleDragStart(e.touches[0].clientX);
  }, [handleDragStart]);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    handleDragMove(e.touches[0].clientX);
  }, [handleDragMove]);

  const handleTouchEnd = useCallback(() => {
    handleDragEnd();
  }, [handleDragEnd]);

  return (
    <section className="relative w-full mx-auto max-w-6xl px-0 sm:px-6 lg:px-8">
      <div
        className="relative w-full"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* Clipped LTR banner card — the single clipping viewport for the track.
            dir="ltr" + direction:ltr force slide 0 to start at 0%, slide 1 at
            100%, slide 2 at 200% … regardless of the page's RTL direction. */}
        <div
          dir="ltr"
          style={{ direction: "ltr" }}
          className="relative w-full overflow-hidden rounded-2xl md:rounded-3xl bg-neutral-950 border border-neutral-800/80"
        >
          {/* Sliding track — the % transform resolves against the card width */}
          <div
            ref={trackRef}
            className="flex w-full transition-transform duration-500 ease-out"
            style={{
              transform: `translate3d(calc(-${activeIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
              touchAction: "pan-y",
            }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {slides.map((slide, index) => {
              const slideDesktopId = slide.desktopFileId || null;
              const slideMobileId = slide.mobileFileId || null;
              const slideDesktopUrl = slideDesktopId ? mediaUrl(slideDesktopId) : null;
              const slideMobileUrl = slideMobileId ? mediaUrl(slideMobileId) : null;

              // Artwork rendered on each viewport: the matching variant first,
              // the other one as fallback when it is missing or failed to load.
              const mobileArtwork = pickArtwork(
                {
                  url: slideMobileUrl,
                  fileId: slideMobileId,
                  width: slide.mobileWidth,
                  height: slide.mobileHeight,
                  slotAspect: MOBILE_SLOT_ASPECT,
                },
                {
                  url: slideDesktopUrl,
                  fileId: slideDesktopId,
                  width: slide.desktopWidth,
                  height: slide.desktopHeight,
                  slotAspect: DESKTOP_SLOT_ASPECT,
                },
                failedIds,
              );
              const desktopArtwork = pickArtwork(
                {
                  url: slideDesktopUrl,
                  fileId: slideDesktopId,
                  width: slide.desktopWidth,
                  height: slide.desktopHeight,
                  slotAspect: DESKTOP_SLOT_ASPECT,
                },
                {
                  url: slideMobileUrl,
                  fileId: slideMobileId,
                  width: slide.mobileWidth,
                  height: slide.mobileHeight,
                  slotAspect: MOBILE_SLOT_ASPECT,
                },
                failedIds,
              );

              const slideAlt = slide.title || `بنر ${index + 1}`;
              const isFirstSlide = index === 0;

              const slideFrame = mobileArtwork && desktopArtwork ? (
                <div className="relative w-full shrink-0">
                  {/* Mobile viewport artwork — the LCP image of slide 1 is
                      preloaded/everything else lazy-loads. */}
                  <SlideArtwork
                    className="md:hidden"
                    src={mobileArtwork.url}
                    alt={slideAlt}
                    width={mobileArtwork.width}
                    height={mobileArtwork.height}
                    slotAspect={mobileArtwork.slotAspect}
                    sizes={HERO_SIZES}
                    eager={isFirstSlide}
                    onFailed={() => markFailed(mobileArtwork.fileId)}
                  />
                  {/* Desktop viewport artwork — hidden on mobile, so it never
                      contributes bytes to the mobile payload. */}
                  <SlideArtwork
                    className="hidden md:block"
                    src={desktopArtwork.url}
                    alt={slideAlt}
                    width={desktopArtwork.width}
                    height={desktopArtwork.height}
                    slotAspect={desktopArtwork.slotAspect}
                    sizes={HERO_SIZES}
                    eager={false}
                    onFailed={() => markFailed(desktopArtwork.fileId)}
                  />
                </div>
              ) : (
                <div className="relative w-full min-h-[180px] sm:min-h-[260px] md:min-h-[380px] overflow-hidden bg-gradient-to-br from-neutral-900 via-neutral-950 to-neutral-900 rounded-xl md:rounded-3xl shrink-0" />
              );

              // Overlay for this slide (if enabled)
              const slideHasText = Boolean(slide.title?.trim() || slide.description?.trim());
              const slideOverlayOn = slide.showOverlay === true && slideHasText;
              const slideCtaLabel = slide.ctaText?.trim() ?? "";
              const slideLinkHref = slide.link?.trim() || null;
              const slideShowCta = slideOverlayOn && slideCtaLabel.length > 0 && slideLinkHref !== null;
              const slideWrapInLink = !slideOverlayOn && slideLinkHref !== null;

              // Below-image bar for this slide (only when caption/buttonText exist)
              const slideCaptionText = slide.caption?.trim() ?? slide.title?.trim() ?? "";
              const slideButtonText = slide.buttonText?.trim() ?? "";
              const slideShowBelowBar = slideCaptionText.length > 0 || slideButtonText.length > 0;

              return (
                <div
                  key={slide.id}
                  className="w-full min-w-full max-w-full shrink-0 grow-0 basis-full flex flex-col"
                  aria-hidden={index !== activeIndex}
                  inert={index !== activeIndex}
                >
                  {/* Top image area — anchored so overlays never leak onto other slides */}
                  <div className="relative w-full">
                    {slideWrapInLink ? (
                      <Link
                        href={slideLinkHref ?? "/products"}
                        className="block"
                        aria-label={slide.title || `بنر ${index + 1}`}
                      >
                        {slideFrame}
                      </Link>
                    ) : (
                      slideFrame
                    )}

                    {slideOverlayOn && (
                      <>
                        <div className="absolute inset-0 z-10 bg-gradient-to-l from-black/75 via-black/40 to-transparent rounded-xl md:rounded-3xl pointer-events-none" />
                        <div
                          dir="rtl"
                          style={{ direction: "rtl" }}
                          className="absolute inset-0 z-20 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 flex flex-col justify-center pt-4 md:pt-8 pointer-events-none"
                        >
                          <div className="max-w-2xl">
                            <h2 className="text-2xl md:text-3xl font-bold text-neutral-50 mb-2 leading-tight line-clamp-2">
                              {slide.title}
                            </h2>
                            {slide.description && (
                              <p className="text-sm md:text-base text-neutral-300 mb-4 line-clamp-2">
                                {slide.description}
                              </p>
                            )}
                            {slideShowCta && (
                              <Link
                                href={slideLinkHref ?? "/products"}
                                className="inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg text-sm transition-colors pointer-events-auto"
                              >
                                {slideCtaLabel}
                              </Link>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Bottom caption & CTA bar — forced RTL so Persian text and
                      the gold CTA stay right-aligned inside the LTR card */}
                  {slideShowBelowBar && (
                    <div
                      dir="rtl"
                      style={{ direction: "rtl" }}
                      className="border-t border-neutral-800/80 bg-neutral-950/95 px-4 py-3.5 md:px-6 md:py-4 pointer-events-auto"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        {slideCaptionText && (
                          <div className="text-right flex-1">
                            <p className="text-sm md:text-base font-medium text-neutral-100 leading-snug">{slideCaptionText}</p>
                          </div>
                        )}
                        {slideButtonText && slideLinkHref && (
                          <div className="shrink-0">
                            {slideLinkHref.startsWith("http://") || slideLinkHref.startsWith("https://") ? (
                              <a
                                href={slideLinkHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 transition shrink-0"
                              >
                                {slideButtonText}
                              </a>
                            ) : (
                              <Link
                                href={slideLinkHref}
                                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 transition shrink-0"
                              >
                                {slideButtonText}
                              </Link>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Pagination dots — cleanly below the card, LTR order = slide order
            (dot 1 → slide 0 on the left, dot 2 → slide 1, …). Each dot keeps
            its sleek 6–10px visual while the button carries a 44×44px touch
            target for mobile (WCAG 2.5.8 / Lighthouse target-size). */}
        {slides.length > 1 && (
          <div dir="ltr" className="mt-1 flex flex-wrap items-center justify-center">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => goToSlide(idx)}
                className="flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-400"
                aria-label={`اسلاید ${idx + 1}`}
                aria-current={activeIndex === idx ? "true" : undefined}
              >
                <span
                  className={`block h-2 rounded-full transition-all ${activeIndex === idx ? "w-7 bg-yellow-400" : "w-2 bg-white/60"}`}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
