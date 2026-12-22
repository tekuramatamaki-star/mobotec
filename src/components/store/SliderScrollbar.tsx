"use client";

/**
 * SliderScrollbar — visible, draggable scrollbar bar under sliders.
 * Drag the yellow thumb with mouse/touch (RTL-aware), or click the track
 * to jump. Thumb reflects scroll position.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export default function SliderScrollbar({ targetId }: { targetId: string }) {
  const [thumb, setThumb] = useState<{ width: number; offset: number } | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startX: number; startOffset: number } | null>(null);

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
      const progress = Math.min(1, Math.abs(el.scrollLeft) / max);
      setThumb({ width, offset: progress * (100 - width) });
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      ro.disconnect();
    };
  }, [targetId]);

  const scrollToClientX = useCallback(
    (clientX: number, smooth: boolean) => {
      const el = document.getElementById(targetId);
      const track = trackRef.current;
      if (!el || !track) return;
      const rect = track.getBoundingClientRect();
      // RTL: right edge of track = start of list.
      const ratio = Math.min(1, Math.max(0, 1 - (clientX - rect.left) / rect.width));
      const max = el.scrollWidth - el.clientWidth;
      el.scrollTo({ left: -ratio * max, behavior: smooth ? "smooth" : "auto" });
    },
    [targetId],
  );

  if (!thumb) return null;

  return (
    <div
      ref={trackRef}
      role="scrollbar"
      aria-label="نوار اسلایدر"
      aria-orientation="horizontal"
      className="relative mx-1 mt-1 block cursor-grab touch-none select-none py-2.5 active:cursor-grabbing"
      onPointerDown={(e) => {
        const el = document.getElementById(targetId);
        if (!el) return;
        drag.current = { startX: e.clientX, startOffset: Math.abs(el.scrollLeft) };
        el.style.scrollSnapType = "none";
        el.style.scrollBehavior = "auto";
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const el = document.getElementById(targetId);
        const track = trackRef.current;
        if (!el || !track || !drag.current) return;
        const max = el.scrollWidth - el.clientWidth;
        const thumbPx = (thumb.width / 100) * track.clientWidth;
        const ratio = max / Math.max(1, track.clientWidth - thumbPx);
        const deltaX = drag.current.startX - e.clientX;
        const next = Math.min(max, Math.max(0, drag.current.startOffset + deltaX * ratio));
        el.scrollLeft = -next;
      }}
      onPointerUp={(e) => {
        const el = document.getElementById(targetId);
        if (el) {
          el.style.scrollSnapType = "";
          el.style.scrollBehavior = "";
        }
        drag.current = null;
        e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onClick={(e) => {
        // Click on rail (not a drag) jumps; drag already handled above.
        if (Math.abs(e.clientX - (drag.current?.startX ?? e.clientX)) < 2) return;
      }}
    >
      <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-neutral-800 lg:h-2" />
      <div
        className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-yellow-400 lg:h-3"
        style={{ width: `${thumb.width}%`, right: `${thumb.offset}%` }}
      />
    </div>
  );
}
