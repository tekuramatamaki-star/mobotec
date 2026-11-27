/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect */
"use client";

/**
 * HeroSlider — 16:7 rounded-3xl carousel with desktop/mobile banner support:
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
  title: "به موبوتک خوش آمدید",
  description: "نخستین مرجع تخصصی خرید موبایل، تبلت و لوازم جانبی با ضمانت اصالت و بهترین قیمت",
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
  const imageId = current.desktopFileId;
  const imageUrl = imageId ? `/api/media/${imageId}` : null;

  return (
    <section className="relative w-full overflow-hidden">
      {/* Background image */}
      <div className="absolute inset-0 z-0">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={current.title}
            className="w-full h-[200px] md:h-[280px] object-cover"
          />
        ) : (
          <div className="w-full h-[200px] md:h-[280px] bg-gradient-to-br from-neutral-900 via-neutral-950 to-neutral-900">
            <div className="absolute inset-0 flex items-center justify-center">
              <svg className="w-16 h-16 text-neutral-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M3 10h18M3 10l3 9m-3-9h3.642c.312 0 .608.15.79.37l1.19.6c.35.19.61.53.72.92l.35 1.2c.16.55.16 1.16.16 1.81v2.5c0 .65-.1 1.31-.28 1.91l-.36 1.2c-.22.73-.56 1.35-.99 1.78l-1.19.6c-.39.22-.84.36-1.31.36h-3.64c-.6 0-1.16-.2-1.56-.54l-1.19-.6c-.54-.3-.94-.86-1.06-1.48l-.35-1.2c-.18-.59-.18-1.25-.18-1.91v-2.5c0-.65.1-1.31.28-1.91l.36-1.2c.22-.73.56-1.35.99-1.78l1.19-.6c.39-.22.84-.36 1.31-.36z" />
              </svg>
            </div>
          </div>
        )}
        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/40 to-transparent" />
      </div>

      {/* Content */}
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-[200px] md:h-[280px] flex flex-col justify-center pt-4 md:pt-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl md:text-3xl font-bold text-neutral-50 mb-2 leading-tight">
            {current.title}
          </h2>
          {current.description && (
            <p className="text-sm md:text-base text-neutral-300 mb-4 line-clamp-2">
              {current.description}
            </p>
          )}
          <Link
            href={current.link ?? "/products"}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg text-sm transition-colors"
          >
            ب Brandenها را ببینید
            <ChevronRight size={16} />
          </Link>
        </div>
      </div>

      {/* Navigation arrows */}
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
    </section>
  );
}
