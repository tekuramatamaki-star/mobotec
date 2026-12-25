"use client";

/**
 * HeaderSearchField — header search input with an animated marquee
 * placeholder (Gemini spec, Ya: desktop placeholder was cut at
 * «لوازم ج…» so the full text must scroll into view).
 *
 * The native placeholder is empty; a custom overlay renders the text
 * instead. The overlay is pointer-events-none, aligned to the input's
 * padding (pr-4 text side, pl-10 icon side), aria-hidden, and only
 * shown while the field is empty and unfocused. It animates (RTL
 * translateX 0 → 50%, two copies, 14s linear infinite) ONLY when the
 * text actually overflows the field; otherwise it sits static.
 * Hover pauses it; prefers-reduced-motion turns it off (global CSS
 * plus `motion-reduce:animate-none`).
 */
import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

export const SEARCH_PLACEHOLDER_TEXT = "جستجو در موبوتک…";

interface HeaderSearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
  /** Vertical padding differs: desktop py-2, mobile py-2.5. */
  inputClassName: string;
}

export function HeaderSearchField({
  value,
  onChange,
  autoFocus = false,
  inputClassName,
}: HeaderSearchFieldProps) {
  const [focused, setFocused] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLSpanElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const showOverlay = value === "" && !focused;

  // Animate only when one copy of the text is wider than the field.
  useEffect(() => {
    if (!showOverlay) return;
    const overlay = overlayRef.current;
    const copy = copyRef.current;
    if (!overlay || !copy) return;

    const measure = () => {
      // scrollWidth includes the pe-10 (40px) gap after the text.
      setOverflowing(copy.scrollWidth - 40 > overlay.clientWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(overlay);
    // Font swap can change text width after first paint.
    document.fonts?.ready.then(measure).catch(() => undefined);
    return () => observer.disconnect();
  }, [showOverlay]);

  return (
    <>
      <input
        ref={inputRef}
        type="search"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder=""
        aria-label="جستجوی محصولات"
        autoFocus={autoFocus}
        style={value ? { paddingLeft: "4.75rem" } : undefined}
        className={`${inputClassName} [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden`}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          aria-label="پاک کردن جستجو"
          title="پاک کردن جستجو"
          className="absolute left-9 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
      <button
        type="submit"
        aria-label="جستجو"
        title="جستجو"
        className="absolute left-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-yellow-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
      >
        <Search size={18} aria-hidden="true" />
      </button>
      {showOverlay && (
        <div
          ref={overlayRef}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-4 left-10 flex items-center overflow-hidden text-sm text-neutral-300 ${
            overflowing
              ? "[mask-image:linear-gradient(to_left,transparent,black_16px,black_calc(100%-16px),transparent)]"
              : ""
          }`}
        >
          <div
            className={`inline-flex whitespace-nowrap ${
              overflowing
                ? "search-placeholder-marquee group-hover:[animation-play-state:paused] motion-reduce:animate-none"
                : ""
            }`}
          >
            <span ref={copyRef} className="pe-10">
              {SEARCH_PLACEHOLDER_TEXT}
            </span>
            {overflowing && (
              <span className="pe-10">{SEARCH_PLACEHOLDER_TEXT}</span>
            )}
          </div>
        </div>
      )}
    </>
  );
}
