"use client";

/**
 * SliderScrollbar — visible scrollbar bar under sliders on desktop (lg+).
 * Ya asked for the bar back for desktop users; native scrollbars can be
 * overlay/hidden depending on the browser, so this renders a real track +
 * thumb that reflects scroll position and can be clicked/dragged.
 */
import { useEffect, useRef, useState } from "react";

export default function SliderScrollbar({ targetId }: { targetId: string }) {
  const [thumb, setThumb] = useState<{ width: number; offset: number } | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = document.getElementById(targetId);
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 4) {
        setThumb(null);
        return;
      }
      const width = Math.max(12, (el.clientWidth / el.scrollWidth) * 100);
      // RTL: scrollLeft goes 0 -> -max in modern browsers.
      const progress = Math.min(1, Math.abs(el.scrollLeft) / max);
      setThumb({ width, offset: progress * (100 - width) });
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [targetId]);

  if (!thumb) return null;

  const jump = (clientX: number) => {
    const el = document.getElementById(targetId);
    const track = trackRef.current;
    if (!el || !track) return;
    const rect = track.getBoundingClientRect();
    // RTL track: right edge = start.
    const ratio = 1 - (clientX - rect.left) / rect.width;
    const max = el.scrollWidth - el.clientWidth;
    el.scrollTo({ left: -ratio * max, behavior: "smooth" });
  };

  return (
    <div
      ref={trackRef}
      role="scrollbar"
      aria-label="نوار اسلایدر"
      aria-orientation="horizontal"
      className="relative mx-1 mt-3 hidden h-2 cursor-pointer rounded-full bg-neutral-800 lg:block"
      onPointerDown={(e) => jump(e.clientX)}
    >
      <div
        className="absolute top-0 h-2 rounded-full bg-yellow-400"
        style={{ width: `${thumb.width}%`, right: `${thumb.offset}%` }}
      />
    </div>
  );
}
