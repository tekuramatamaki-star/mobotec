"use client";
import { mediaUrl } from "@/lib/media";

/**
 * ProductGallery — Interactive image gallery for product detail page.
 *
 *   - Main image preview via /api/media/[fileId]
 *   - Clickable thumbnails below
 *   - Zoom/lightbox modal on main image click
 *   - Dark placeholder when no image
 */
import { useEffect, useRef, useState } from "react";
import { X, Maximize, ChevronLeft, ChevronRight } from "lucide-react";
import { toPersianDigits } from "@/lib/persian";

interface ProductGalleryProps {
  /** Product name — alt-text fallback when an image has no altText. */
  productName?: string;
  images: Array<{
    id: string;
    fileId: string;
    storageProvider: string;
    altText: string | null;
    sortOrder: number;
    isPrimary: boolean;
  }>;
}

export default function ProductGallery({ images, productName }: ProductGalleryProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const mainRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const closeLightbox = () => {
    setLightboxOpen(false);
    // Return focus to the gallery trigger (keyboard users land back here).
    mainRef.current?.focus();
  };

  // Lightbox keyboard: Escape closes, arrows navigate (RTL: left = next).
  useEffect(() => {
    if (!lightboxOpen) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeLightbox();
      else if (e.key === "ArrowLeft")
        setSelectedIndex((i) => (i + 1) % images.length);
      else if (e.key === "ArrowRight")
        setSelectedIndex((i) => (i - 1 + images.length) % images.length);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [lightboxOpen, images.length]);

  const primary = images.find((img) => img.isPrimary) ?? images[0];
  const active = images[selectedIndex] ?? primary;

  if (!images || images.length === 0) {
    return (
      <div className="h-[320px] sm:h-auto sm:aspect-[4/5] w-full max-w-[320px] sm:max-w-[480px] mx-auto rounded-xl border border-neutral-800 bg-neutral-800 flex items-center justify-center">
        <svg className="w-16 h-16 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2-2v12a2 2 0 002 2z" />
        </svg>
      </div>
    );
  }

  return (
    <div className="space-y-3 w-full max-w-[320px] sm:max-w-[480px] mx-auto">
      {/* Main image — standard fixed frame (max 480px square); the image
          fits/crops inside the frame, the frame never grows for the image. */}
      <div
        ref={mainRef}
        className="relative h-[320px] sm:h-auto sm:aspect-[4/5] w-full rounded-xl border border-neutral-800 bg-neutral-800 overflow-hidden cursor-pointer group"
        onClick={() => setLightboxOpen(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setLightboxOpen(true);
          }
        }}
        aria-label="بزرگنمایی تصویر محصول"
      >
        {active.fileId ? (
          <img
            src={mediaUrl(active.fileId)}
            alt={active.altText ?? productName ?? ""}
            width={1024}
            height={1280}
            className="w-full h-full object-contain object-center p-2 transition-transform duration-300 group-hover:scale-[1.03]"
            loading="eager"
            fetchPriority="high"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-neutral-600">
            <svg className="w-16 h-16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2-2v12a2 2 0 002 2z" />
            </svg>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
        <div className="absolute bottom-4 left-4 flex items-center gap-2 bg-black/40 px-2 py-1 rounded-md">
          <Maximize size={16} className="text-yellow-400" />
          <span className="text-xs text-neutral-100">بزرگنمایی</span>
        </div>
        {images.length > 1 && (
          <div className="absolute top-4 right-4 flex items-center gap-1 bg-black/40 px-2 py-1 rounded-md">
            <span className="text-xs text-neutral-100 dir-ltr">
              {toPersianDigits(selectedIndex + 1)}
            </span>
            <span className="text-xs text-neutral-500 dir-ltr">/{toPersianDigits(images.length)}</span>
          </div>
        )}
      </div>

      {/* Thumbnails (hidden when there is only one image) */}
      {images.length > 1 && (
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
        {images.map((img, idx) => (
          <button
            key={img.id}
            type="button"
            onClick={() => setSelectedIndex(idx)}
            className={`flex-shrink-0 w-16 h-16 rounded-lg border-2 overflow-hidden ${
              selectedIndex === idx
                ? "border-yellow-400 bg-yellow-400/10"
                : "border-transparent hover:border-neutral-600"
            }`}
            aria-label={`تصویر ${idx + 1}`}
            aria-pressed={selectedIndex === idx}
          >
            {img.fileId ? (
              <img
                src={mediaUrl(img.fileId)}
                alt={img.altText ?? productName ?? ""}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-neutral-600">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2-2v12a2 2 0 002 2z" />
                </svg>
              </div>
            )}
          </button>
        ))}
      </div>
      )}

      {/* Lightbox modal */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={closeLightbox}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative max-w-4xl max-h-[85vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              ref={closeRef}
              type="button"
              onClick={closeLightbox}
              className="absolute top-0 right-0 z-10 p-2 text-neutral-400 hover:text-white"
              aria-label="بستن"
            >
              <X size={24} />
            </button>
            {active.fileId ? (
              <img
                src={mediaUrl(active.fileId)}
                alt={active.altText ?? productName ?? ""}
                className="max-w-full max-h-[85vh] object-contain"
                loading="lazy"
              />
            ) : null}
            {images.length > 1 && (
              <>
                {/* RTL: next is on the left (ChevronLeft), prev on the right. */}
                <button
                  type="button"
                  onClick={() => setSelectedIndex((i) => (i + 1) % images.length)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  aria-label="تصویر بعدی"
                >
                  <ChevronLeft size={22} className="text-neutral-200" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIndex((i) => (i - 1 + images.length) % images.length)
                  }
                  className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  aria-label="تصویر قبلی"
                >
                  <ChevronRight size={22} className="text-neutral-200" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
