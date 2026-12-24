"use client";

/**
 * SliderScrollbar — visible, draggable scrollbar bar under sliders.
 * Drag the yellow thumb with mouse/touch (RTL-aware), or click the track
 * to jump. Thumb reflects scroll position.
 */
import { useEffect, useRef, useState } from "react";

export default function SliderScrollbar({ targetId, label }: { targetId: string; label?: string }) {
  const [thumb, setThumb] = useState<{ width: number; offset: number; progress: number } | null>(null);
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
      setThumb({ width, offset: progress * (100 - width), progress });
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


  if (!thumb) return null;

  return (
    <div
      ref={trackRef}
      role="scrollbar"
      aria-label={label ? `نوار اسلایدر ${label}` : "نوار اسلایدر"}
      aria-orientation="horizontal"
      aria-controls={targetId}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(thumb.progress * 100)}
      tabIndex={0}
      onKeyDown={(e) => {
        const el = document.getElementById(targetId);
        if (!el) return;
        const max = el.scrollWidth - el.clientWidth;
        const step = el.clientWidth * 0.8;
        // RTL: ArrowLeft moves toward end of list, ArrowRight toward start.
        if (e.key === "ArrowLeft") { e.preventDefault(); el.scrollBy({ left: -step, behavior: "smooth" }); }
        else if (e.key === "ArrowRight") { e.preventDefault(); el.scrollBy({ left: step, behavior: "smooth" }); }
        else if (e.key === "Home") { e.preventDefault(); el.scrollTo({ left: 0, behavior: "smooth" }); }
        else if (e.key === "End") { e.preventDefault(); el.scrollTo({ left: -max, behavior: "smooth" }); }
      }}
      className="relative mx-1 mt-1 block cursor-grab touch-none select-none py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/70 active:cursor-grabbing"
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
    >
      <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-neutral-800 lg:h-2" />
      <div
        className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full bg-yellow-400 lg:h-3"
        style={{ width: `${thumb.width}%`, right: `${thumb.offset}%` }}
      />
    </div>
  );
}
