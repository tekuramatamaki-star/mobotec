"use client";

/**
 * HeroSlider — responsive rounded carousel with desktop/mobile banner support:
 *   - The banner image SIZES THE FRAME NATURALLY (`block w-full h-auto`):
 *     no fixed heights and no aspect-ratio boxes, so the frame hugs the
 *     image edge-to-edge with zero black bars (top/bottom on mobile,
 *     left/right on desktop) and zero cropping.
 *   - Dark RTL gradient overlay + title, subtitle, yellow CTA — the text
 *     overlay is absolutely positioned and only rendered when the slide
 *     actually carries text.
 *   - Dots & prev/next arrows (absolute, only when slides.length > 1)
 *   - Falls back to a sleek Mobotech welcome hero when no banners exist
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
};

export default function HeroSlider({ banners }: HeroSliderProps) {
  const slides = banners.length > 0 ? banners : [DEFAULT_BANNER];
  const [activeIndex, setActiveIndex] = useState(0);
  // Set when `/api/media/<fileId>` fails (upstream 404/502) so we fall back to
  // the gradient instead of leaving a broken/empty black box.
  const [failedImageId, setFailedImageId] = useState<string | null>(null);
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
  // نگاشت فیلدها: desktopFileId اولویت دارد و در نبود آن (null/""/undefined)
  // mobileFileId — هر دو همان فیلدی هستند که در DB ذخیره شده → /api/media/<fileId>
  const imageId = current.desktopFileId || current.mobileFileId || null;
  const imageUrl = imageId ? `/api/media/${imageId}` : null;
  const showImage = imageUrl !== null && failedImageId !== imageId;
  // The text/CTA overlay (with its readability scrim) is absolutely
  // positioned over the image, so it is only rendered when the slide
  // actually carries text — a pure-image banner shows untouched.
  const hasText = Boolean(current.title?.trim() || current.description?.trim());

  return (
    <section className="relative w-full mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      {/* The banner image owns the height: it is an in-flow block with
          `h-auto`, so the frame hugs the image edge-to-edge — no fixed
          heights, no letterbox bars, no cropping. When there is NO image,
          the fallback gradient mirrors the cropper output ratios (3:2
          mobile, 1600×540 desktop) so the box never collapses to 0px and
          `overflow-hidden` can't clip the welcome hero to a black box. */}
      <div className="relative w-full overflow-hidden rounded-2xl md:rounded-3xl border border-neutral-800 bg-black">
        {/* 1) Image layer — in-flow `block w-full h-auto` so its intrinsic
            aspect ratio dictates the frame height exactly; `object-cover`
            keeps it centered without distortion if ratios ever differ. */}
        {showImage && imageUrl ? (
          <img
            src={imageUrl}
            alt={current.title}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            onError={() => setFailedImageId(imageId)}
            className="block w-full h-auto object-cover object-center"
          />
        ) : (
          <div className="relative z-0 w-full aspect-[3/2] sm:aspect-[16/9] md:aspect-auto md:h-[460px] lg:h-[520px] bg-gradient-to-br from-neutral-900 via-neutral-950 to-neutral-900" />
        )}

        {/* 2) Readability overlay + 3) content — absolute over the image so
            the frame height stays driven purely by the banner image; only
            rendered when the slide has text (RTL: dark on the right where
            the text sits, clear on the left). The overlay sits ABOVE the
            image (z-10) and the content ABOVE the overlay (z-20), so text
            is never hidden behind the image. */}
        {hasText && (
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
                <Link
                  href={current.link ?? "/products"}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg text-sm transition-colors"
                >
                  مشاهده محصولات
                  <ChevronRight size={16} />
                </Link>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Navigation arrows + dots — only meaningful with more than one slide */}
      {slides.length > 1 && (
        <>
          <button
            type="button"
            onClick={prevSlide}
            className="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/40 hover:bg-yellow-400 text-neutral-100 hover:text-neutral-950 transition-colors flex items-center justify-center"
            aria-label="اسلاید قبلی"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            type="button"
            onClick={nextSlide}
            className="absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/40 hover:bg-yellow-400 text-neutral-100 hover:text-neutral-950 transition-colors flex items-center justify-center"
            aria-label="اسلاید بعدی"
          >
            <ChevronRight size={20} />
          </button>

          {/* Dots */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex gap-2">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => goToSlide(idx)}
                className={`w-2.5 h-2.5 rounded-full transition-colors ${activeIndex === idx ? "bg-yellow-400" : "bg-neutral-600/50"}`}
                aria-label={`اسلاید ${idx + 1}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
