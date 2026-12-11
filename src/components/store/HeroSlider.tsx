"use client";

/**
 * HeroSlider — responsive rounded-3xl carousel with desktop/mobile banner support:
 *   - Heights match the admin cropper targets: mobile `h-[320px] sm:h-[380px]`
 *     (3:2 = 900×600 slot), tablet/desktop `md:h-[460px] lg:h-[540px]`
 *     (1600×540 slot)
 *   - Dark RTL gradient overlay
 *   - Title, subtitle, yellow CTA button
 *   - Dots & prev/next arrows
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

  return (
    <section className="relative w-full mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      {/* The container owns the height: every layer inside is absolutely
          positioned, so without an explicit height the box collapsed to 0px
          and `overflow-hidden` clipped the image entirely (black box).
          Heights mirror the cropper output ratios (3:2 mobile, 1600×540
          desktop) so the cropped banner always has generous breathing room. */}
      <div className="relative aspect-[3/2] sm:aspect-[16/9] md:aspect-auto md:h-[460px] lg:h-[520px] rounded-3xl border border-neutral-800 bg-black overflow-hidden">
        {/* 1) Image layer — absolute + inset-0 + object-cover object-center,
            so it always fills the box, stays centered, and is never hidden
            behind a background. */}
        {showImage && imageUrl ? (
          <img
            src={imageUrl}
            alt={current.title}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            onError={() => setFailedImageId(imageId)}
            className=\"absolute inset-0 z-0 w-full h-full object-contain md:object-cover object-center\"
          />
        ) : (
          <div className="absolute inset-0 z-0 bg-gradient-to-br from-neutral-900 via-neutral-950 to-neutral-900" />
        )}

        {/* 2) Readability overlay — sits ABOVE the image and is transparent
            (RTL: dark on the right where the text sits, clear on the left). */}
        <div className="absolute inset-0 z-10 bg-gradient-to-l from-black/75 via-black/40 to-transparent" />

        {/* 3) Content — above the overlay, never below the image. */}
        {current.title?.trim() || current.description?.trim() ? (
          <div className="max-w-2xl">
            {current.title && (
              <h1 className="text-2xl md:text-3xl font-bold text-neutral-50 mb-2 leading-tight line-clamp-2">
                {current.title}
              </h1>
            )}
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
      </div>

      {/* Navigation arrows */}
      {slides.length > 1 ? (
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
        </>
      ) : null}

      {/* Dots */}
      {slides.length > 1 ? (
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
      ) : null}
    </section>
  );
}
