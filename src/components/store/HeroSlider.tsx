"use client";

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
 *   - Zero cropping: images display at natural aspect ratio
 */
import { useCallback, useEffect, useRef, useState } from "react";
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

export default function HeroSlider({ banners }: HeroSliderProps) {
  const slides = banners.length > 0 ? banners : [DEFAULT_BANNER];
  const [activeIndex, setActiveIndex] = useState(0);
  const [translateX, setTranslateX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragStartTranslate, setDragStartTranslate] = useState(0);

  const trackRef = useRef<HTMLDivElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isPausedRef = useRef(false);
  const animationFrameRef = useRef<number | null>(null);

  // fileId of a resource that failed (upstream 404/502)
  const [failedId, setFailedId] = useState<string | null>(null);

  // Calculate translateX based on activeIndex
  const updateTranslate = useCallback(() => {
    if (trackRef.current) {
      const slideWidth = trackRef.current.clientWidth;
      setTranslateX(-activeIndex * slideWidth);
    }
  }, [activeIndex]);

  // Update translate on resize
  useEffect(() => {
    const handleResize = () => updateTranslate();
    window.addEventListener("resize", handleResize);
    updateTranslate();
    return () => window.removeEventListener("resize", handleResize);
  }, [updateTranslate]);

  const goToSlide = useCallback((index: number) => {
    setActiveIndex(((index % slides.length) + slides.length) % slides.length);
  }, [slides.length]);

  const nextSlide = useCallback(() => {
    goToSlide(activeIndex + 1);
  }, [activeIndex, goToSlide]);

  const prevSlide = useCallback(() => {
    goToSlide(activeIndex - 1);
  }, [activeIndex, goToSlide]);

  // Auto-play with pause on hover/touch
  useEffect(() => {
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

  // Touch/mouse drag handlers
  const handleDragStart = useCallback((clientX: number) => {
    if (slides.length <= 1) return;
    setIsDragging(true);
    setDragStartX(clientX);
    setDragStartTranslate(translateX);
    isPausedRef.current = true;
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
  }, [slides.length, translateX]);

  const handleDragMove = useCallback((clientX: number) => {
    if (!isDragging || slides.length <= 1 || !trackRef.current) return;
    const delta = clientX - dragStartX;
    const slideWidth = trackRef.current.clientWidth;
    const maxTranslate = -(slides.length - 1) * slideWidth;
    const minTranslate = 0;
    let newTranslate = dragStartTranslate - delta;
    // Add resistance at edges
    if (newTranslate > minTranslate) newTranslate = minTranslate + (newTranslate - minTranslate) * 0.3;
    if (newTranslate < maxTranslate) newTranslate = maxTranslate + (newTranslate - maxTranslate) * 0.3;
    setTranslateX(newTranslate);
  }, [isDragging, slides.length, dragStartX, dragStartTranslate]);

  const handleDragEnd = useCallback(() => {
    if (!isDragging || slides.length <= 1 || !trackRef.current) {
      setIsDragging(false);
      isPausedRef.current = false;
      return;
    }
    setIsDragging(false);
    isPausedRef.current = false;
    const slideWidth = trackRef.current.clientWidth;
    const draggedDistance = translateX - dragStartTranslate;
    const threshold = slideWidth * 0.25; // 25% of slide width to trigger slide change

    if (draggedDistance < -threshold && activeIndex < slides.length - 1) {
      goToSlide(activeIndex + 1);
    } else if (draggedDistance > threshold && activeIndex > 0) {
      goToSlide(activeIndex - 1);
    } else {
      // Snap back to current slide
      goToSlide(activeIndex);
    }
  }, [isDragging, slides.length, activeIndex, translateX, dragStartTranslate, goToSlide]);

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

  const current = slides[activeIndex];
  const desktopId = current.desktopFileId || null;
  const mobileId = current.mobileFileId || null;
  const desktopUrl = desktopId ? `/api/media/${desktopId}` : null;
  const mobileUrl = mobileId ? `/api/media/${mobileId}` : null;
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
  const wrapInLink = !overlayOn && linkHref !== null;

  // Below-image bar: show if caption/buttonText exist, or fall back to title for text
  const captionText = current.caption?.trim() ?? current.title?.trim() ?? "";
  const buttonText = current.buttonText?.trim() ?? "";
  const showBelowBar = captionText.length > 0 || buttonText.length > 0;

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
        className="block w-full h-auto select-none pointer-events-none"
      />
    </picture>
  );

  const frame = showImage && primaryUrl ? (
    <div className="relative w-full overflow-hidden bg-black rounded-xl md:rounded-3xl">
      {media}
    </div>
  ) : (
    <div className="relative w-full min-h-[180px] sm:min-h-[260px] md:min-h-[380px] overflow-hidden bg-gradient-to-br from-neutral-900 via-neutral-950 to-neutral-900 rounded-xl md:rounded-3xl" />
  );

  // Below-image caption & CTA bar
  const belowBar = showBelowBar ? (
    <div className="border-t border-neutral-800/80 bg-neutral-950/95 px-4 py-3.5 md:px-6 md:py-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {captionText && (
          <div className="text-right flex-1">
            <p className="text-sm md:text-base font-medium text-neutral-100 leading-snug">{captionText}</p>
          </div>
        )}
        {buttonText && linkHref && (
          <div className="shrink-0">
            {linkHref.startsWith("http://") || linkHref.startsWith("https://") ? (
              <a
                href={linkHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 transition shrink-0"
              >
                {buttonText}
              </a>
            ) : (
              <Link
                href={linkHref}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 transition shrink-0"
              >
                {buttonText}
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  ) : null;

  return (
    <section className="relative w-full mx-auto max-w-6xl px-0 sm:px-6 lg:px-8">
      <div
        className="relative w-full"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        {/* Sliding track with smooth transform */}
        <div
          ref={trackRef}
          className="flex transition-transform duration-500 ease-out"
          style={{
            transform: isDragging ? `translateX(${translateX}px)` : `translateX(${translateX}px)`,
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
            const slideDesktopUrl = slideDesktopId ? `/api/media/${slideDesktopId}` : null;
            const slideMobileUrl = slideMobileId ? `/api/media/${slideMobileId}` : null;
            const slidePrimaryId = slideDesktopId ?? slideMobileId;
            const slidePrimaryUrl = slideDesktopUrl ?? slideMobileUrl;
            const slideMobileActive = Boolean(slideMobileUrl && slidePrimaryUrl && failedId !== slideMobileId);
            const slideActiveUrl = slideMobileActive ? slideMobileUrl : slidePrimaryUrl;
            const slideShowImage = Boolean(slideActiveUrl) && failedId !== slidePrimaryId;

            const slideMedia = (
              <picture key={slide.id}>
                {slideMobileActive && slideMobileUrl ? (
                  <source media="(max-width: 767px)" srcSet={slideMobileUrl} />
                ) : null}
                <img
                  src={slidePrimaryUrl ?? undefined}
                  alt={slide.title || `بنر ${index + 1}`}
                  loading={index === 0 ? "eager" : "lazy"}
                  fetchPriority={index === 0 ? "high" : "auto"}
                  decoding="async"
                  onError={handleImageError}
                  className="block w-full h-auto select-none pointer-events-none"
                />
              </picture>
            );

            const slideFrame = slideShowImage && slidePrimaryUrl ? (
              <div className="relative w-full overflow-hidden bg-black rounded-xl md:rounded-3xl flex-shrink-0" style={{ width: "100%" }}>
                {slideMedia}
              </div>
            ) : (
              <div className="relative w-full min-h-[180px] sm:min-h-[260px] md:min-h-[380px] overflow-hidden bg-gradient-to-br from-neutral-900 via-neutral-950 to-neutral-900 rounded-xl md:rounded-3xl flex-shrink-0" style={{ width: "100%" }} />
            );

            // Overlay for this slide (if enabled)
            const slideHasText = Boolean(slide.title?.trim() || slide.description?.trim());
            const slideOverlayOn = slide.showOverlay === true && slideHasText;
            const slideCtaLabel = slide.ctaText?.trim() ?? "";
            const slideLinkHref = slide.link?.trim() || null;
            const slideShowCta = slideOverlayOn && slideCtaLabel.length > 0 && slideLinkHref !== null;
            const slideWrapInLink = !slideOverlayOn && slideLinkHref !== null;

            return (
              <div key={slide.id} className="w-full flex-shrink-0" style={{ width: "100%" }}>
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
                    <div className="absolute inset-0 z-20 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 flex flex-col justify-center pt-4 md:pt-8 pointer-events-none">
                      <div className="max-w-2xl">
                        <h1 className="text-2xl md:text-3xl font-bold text-neutral-50 mb-2 leading-tight line-clamp-2">
                          {slide.title}
                        </h1>
                        {slide.description && (
                          <p className="text-sm md:text-base text-neutral-300 mb-4 line-clamp-2">
                            {slide.description}
                          </p>
                        )}
                        {slideShowCta && (
                          <Link
                            href={slideLinkHref ?? "/products"}
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg text-sm transition-colors pointer-events-auto"
                          >
                            {slideCtaLabel}
                          </Link>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* Below-image bar for this slide */}
                {(() => {
                  const slideCaptionText = slide.caption?.trim() ?? slide.title?.trim() ?? "";
                  const slideButtonText = slide.buttonText?.trim() ?? "";
                  const slideShowBelowBar = slideCaptionText.length > 0 || slideButtonText.length > 0;
                  if (!slideShowBelowBar) return null;
                  return (
                    <div className="border-t border-neutral-800/80 bg-neutral-950/95 px-4 py-3.5 md:px-6 md:py-4 pointer-events-auto">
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
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 transition shrink-0"
                              >
                                {slideButtonText}
                              </a>
                            ) : (
                              <Link
                                href={slideLinkHref}
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 py-2.5 text-sm font-bold text-black hover:bg-yellow-300 transition shrink-0"
                              >
                                {slideButtonText}
                              </Link>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>

        {/* Pagination dots — below the banner card, not covering image */}
        {slides.length > 1 && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex gap-1.5 sm:gap-2 pointer-events-auto">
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
        )}
      </div>
    </section>
  );
}