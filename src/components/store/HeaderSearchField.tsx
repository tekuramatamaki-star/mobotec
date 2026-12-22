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
import { Search } from "lucide-react";

export const SEARCH_PLACEHOLDER_TEXT = "جستجوی گوشی، برند، لوازم جانبی...";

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
      <Search
        size={18}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder=""
        aria-label={SEARCH_PLACEHOLDER_TEXT}
        autoFocus={autoFocus}
        className={inputClassName}
      />
      {showOverlay && (
        <div
          ref={overlayRef}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-4 left-10 flex items-center overflow-hidden text-sm text-neutral-400 ${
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
