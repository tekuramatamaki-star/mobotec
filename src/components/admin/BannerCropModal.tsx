"use client";

/**
 * BannerCropModal — client-side crop & auto-resizer for the banner upload
 * form in `/admin/appearance`.
 *
 * Flow (AGENTS.md §4 — no server round-trip until the pixels are final):
 *   1. The admin picks an image (Media Library) → this modal opens with the
 *      aspect ratio locked to the target banner slot:
 *        · desktop → 1600 / 540, output 1600×540
 *        · mobile  →  900 / 600, output  900×600
 *   2. Drag-to-pan + zoom slider (25٪–300٪, never below 100٪ in cover mode)
 *      position the crop window over the image, and a fit-mode toggle
 *      switches between:
 *        · «برش تمیز (پر کردن کادر)» (cover — fills the frame, may crop;
 *          export = true source-rect crop → 100% image, zero bars)
 *        · «آپلود با نسبت اصلی تصویر» (contain — the ORIGINAL image is
 *          exported untouched at its natural size; no padding is ever added)
 *      A dashed overlay marks the SAFE AREA on the physical right side —
 *      where the Persian hero title/CTA is rendered (RTL).
 *   3. Confirm → the crop is drawn to an HTML5 <canvas> and exported as
 *      compressed `image/webp` (quality 0.92, `imageSmoothingQuality:
 *      "high"`, `image/jpeg` fallback when WebP is unsupported).
 *      NO background is ever filled: black padding bars can never be baked
 *      into the saved file.
 *   4. The resulting File is uploaded to `/api/admin/media/upload` and only
 *      the permanent `fileId` is handed back — never a raw URL (AGENTS.md §2).
 *
 * The source is always same-origin (media proxy or a `blob:` URL), so the
 * canvas is never tainted and `toBlob` works.
 *
 * State note: the parent mounts this component with a `key` derived from
 * (field, src), so every crop session starts fresh — no reset-in-effect is
 * needed (which `react-hooks/set-state-in-effect` would reject anyway).
 * The pan offset is stored RELATIVE TO THE CENTERED position: `{0,0}` is
 * always a valid, centered crop, so bounds clamping happens as a pure
 * computation during render/handlers instead of inside an effect.
 */
import { useEffect, useRef, useState } from "react";

import { Modal } from "@/components/admin/ui";
import { toPersianDigits } from "@/lib/persian";

export interface CroppedBannerAsset {
  fileId: string;
  storageProvider: string;
  /**
   * Exact intrinsic size of the EXPORTED file (cover mode → the locked
   * output size, contain mode → the original natural size). Persisted on
   * the Banner row so the storefront can reserve the true height (CLS 0)
   * and render the artwork without any cropping.
   */
  width: number;
  height: number;
}

interface BannerCropModalProps {
  /** Same-origin image URL (media proxy) or a `blob:` object URL. */
  src: string;
  /** Which banner slot this crop feeds — used for the output file name. */
  fileKey: "desktop" | "mobile";
  /** Locked aspect ratio (width / height). */
  aspect: number;
  outputWidth: number;
  outputHeight: number;
  /** Persian label of the target field, e.g. «بنر دسکتاپ». */
  label: string;
  onClose: () => void;
  onCropped: (asset: CroppedBannerAsset) => void;
}

const ZOOM_MIN = 0.25;
const ZOOM_MAX = 3;
/** Zoom level the reset button returns to — the mode's natural fit. */
const ZOOM_DEFAULT = 1;
/** Share of the crop window (physical right edge) reserved for Persian text. */
const SAFE_AREA_RATIO = 0.45;

/**
 * How the image fits the crop frame at zoom 1:
 *  - `cover`   — «برش تمیز (پر کردن کادر)»: fills the whole frame, edges may
 *                crop; the export is a true source-rect crop → 100% image,
 *                NEVER any black bar.
 *  - `contain` — «آپلود با نسبت اصلی تصویر»: the ORIGINAL image is exported
 *                untouched (natural size) → zero padding, zero bars.
 */
type FitMode = "cover" | "contain";

interface Offset {
  x: number;
  y: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Feature-detect WebP on the actual canvas (cheap, synchronous). */
function supportsWebp(canvas: HTMLCanvasElement): boolean {
  try {
    return canvas.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    return false;
  }
}

export function BannerCropModal({
  src,
  fileKey,
  aspect,
  outputWidth,
  outputHeight,
  label,
  onClose,
  onCropped,
}: BannerCropModalProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerX: number;
    pointerY: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const [stage, setStage] = useState({ w: 0, h: 0 });
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [zoom, setZoom] = useState(ZOOM_DEFAULT);
  const [fitMode, setFitMode] = useState<FitMode>("cover");
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load the source once per mount. Setters only run inside the async
  // onload/onerror callbacks — never synchronously in the effect body.
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) setImage(img);
    };
    img.onerror = () => {
      if (!cancelled) setLoadError(true);
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);

  // Measure the crop stage (content box) so pan bounds and the source rect
  // always match what is actually on screen. Async callback → no
  // setState-in-effect violation.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setStage({ w: rect.width, h: rect.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // ---- Geometry (pure, derived during render) ----------------------------
  const naturalW = image?.naturalWidth ?? 0; // contain mode uses natural dimensions
  const naturalH = image?.naturalHeight ?? 0;
  /** Fit scale of the image for a given mode (0 while measuring/loading). */
  function baseScaleFor(mode: FitMode): number {
    if (!(naturalW > 0 && naturalH > 0 && stage.w > 0 && stage.h > 0)) return 0;
    return mode === "contain"
      ? Math.min(stage.w / naturalW, stage.h / naturalH) // whole photo fits
      : Math.max(stage.w / naturalW, stage.h / naturalH); // fills the frame
  }
  // At zoom 1 the image fits the stage according to the active fit mode.
  const baseScale = baseScaleFor(fitMode);
  const scale = baseScale * zoom;
  const dispW = naturalW * scale;
  const dispH = naturalH * scale;

  // Offset is relative to the CENTERED position → {0,0} is always valid.
  const maxDx = Math.max(0, (dispW - stage.w) / 2);
  const maxDy = Math.max(0, (dispH - stage.h) / 2);
  const dx = clamp(offset.x, -maxDx, maxDx);
  const dy = clamp(offset.y, -maxDy, maxDy);
  const left = (stage.w - dispW) / 2 + dx;
  const top = (stage.h - dispH) / 2 + dy;

  // ---- Interaction -------------------------------------------------------
  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    // Original-ratio mode exports the untouched image — pan does nothing.
    if (!image || busy || fitMode === "contain") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      offsetX: offset.x,
      offsetY: offset.y,
    };
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    setOffset({
      x: clamp(drag.offsetX + (event.clientX - drag.pointerX), -maxDx, maxDx),
      y: clamp(drag.offsetY + (event.clientY - drag.pointerY), -maxDy, maxDy),
    });
  }

  function handlePointerEnd(event: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
  }

  /** Zoom below 1 in cover mode would expose the stage background (black
   *  bars) — cover always starts at 1 («پر کردن کادر» = no bars, ever). */
  function minZoomFor(mode: FitMode): number {
    return mode === "cover" ? Math.max(ZOOM_MIN, 1) : ZOOM_MIN;
  }

  /** Zoom and clamp in the same handler — no effect needed. */
  function handleZoomChange(next: number) {
    const clamped = Math.max(next, minZoomFor(fitMode));
    const nextScale = baseScale * clamped;
    const nextMaxDx = Math.max(0, (naturalW * nextScale - stage.w) / 2);
    const nextMaxDy = Math.max(0, (naturalH * nextScale - stage.h) / 2);
    setOffset({
      x: clamp(offset.x, -nextMaxDx, nextMaxDx),
      y: clamp(offset.y, -nextMaxDy, nextMaxDy),
    });
    setZoom(clamped);
  }

  /** Switching fit mode changes the base scale → re-clamp the pan offset. */
  function handleFitModeChange(next: FitMode) {
    if (next === fitMode) return;
    if (next === "contain") {
      // Original-ratio mode: the whole photo fits — reset zoom/pan so the
      // preview (and the exported original) start clean.
      setZoom(ZOOM_DEFAULT);
      setOffset({ x: 0, y: 0 });
      setFitMode(next);
      return;
    }
    // Cover mode: the frame must be filled 100% — never zoom below 1.
    const nextZoom = Math.max(zoom, minZoomFor("cover"));
    const nextScale = baseScaleFor(next) * nextZoom;
    const nextMaxDx = Math.max(0, (naturalW * nextScale - stage.w) / 2);
    const nextMaxDy = Math.max(0, (naturalH * nextScale - stage.h) / 2);
    setOffset({
      x: clamp(offset.x, -nextMaxDx, nextMaxDx),
      y: clamp(offset.y, -nextMaxDy, nextMaxDy),
    });
    setZoom(nextZoom);
    setFitMode(next);
  }

  function resetView() {
    setZoom(ZOOM_DEFAULT);
    setOffset({ x: 0, y: 0 });
  }

  // ---- Export & upload ---------------------------------------------------
  async function confirmCrop() {
    if (!image || busy || stage.w === 0 || scale === 0) return;
    setBusy(true);
    setError(null);
    try {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("پردازش تصویر در این مرورگر پشتیبانی نمی‌شود");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      if (fitMode === "contain") {
        // «آپلود با نسبت اصلی تصویر» — export the ORIGINAL image untouched:
        // no canvas fill, no letterbox, therefore NEVER any black bars.
        canvas.width = naturalW;
        canvas.height = naturalH;
        ctx.drawImage(image, 0, 0, naturalW, naturalH);
      } else {
        // «برش تمیز (پر کردن کادر)» — source-rect crop of exactly what the
        // stage shows, scaled to fill the ENTIRE output canvas: 100% image
        // pixels, zero bars. The cover scale (zoom >= 1) guarantees the rect
        // lies inside the image, so nothing but artwork can be exported.
        canvas.width = outputWidth;
        canvas.height = outputHeight;
        const imgScale = dispW / naturalW; // display px per image px
        const sx = clamp(-left / imgScale, 0, naturalW);
        const sy = clamp(-top / imgScale, 0, naturalH);
        const sw = clamp(stage.w / imgScale, 1, naturalW - sx);
        const sh = clamp(stage.h / imgScale, 1, naturalH - sy);
        ctx.drawImage(image, sx, sy, sw, sh, 0, 0, outputWidth, outputHeight);
      }

      const mime = supportsWebp(canvas) ? "image/webp" : "image/jpeg";
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, mime, 0.92),
      );
      if (!blob) throw new Error("خروجی تصویر ساخته نشد؛ مرورگر دیگری را امتحان کنید");

      const ext = mime === "image/webp" ? "webp" : "jpg";
      const file = new File([blob], `banner-${fileKey}-${Date.now()}.${ext}`, {
        type: mime,
      });

      const form = new FormData();
      form.append("files", file);
      // Derived banner crop: never insert a Media Library row so auto-cropped
      // variants never clutter the Media Library grid or Media Picker modal.
      form.append("saveToLibrary", "false");
      const response = await fetch("/api/admin/media/upload", {
        method: "POST",
        body: form,
      });
      const payload = (await response.json().catch(() => ({}))) as {
        items?: Array<{ fileId?: string; storageProvider?: string }>;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "بارگذاری تصویر ناموفق بود");
      }
      const item = payload.items?.[0];
      if (!item?.fileId) throw new Error("پاسخ بارگذاری تصویر نامعتبر بود");

      onCropped({
        fileId: item.fileId,
        storageProvider: item.storageProvider ?? "telegram",
        width: canvas.width,
        height: canvas.height,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "پردازش تصویر ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  // ---- Render ------------------------------------------------------------
  return (
    <Modal
      open
      portal
      elevated
      onClose={onClose}
      title={`برش تصویر ${label}`}
      description={
        fitMode === "contain"
          ? "خروجی: نسبت اصلی تصویر، بدون هیچ حاشیه‌ای"
          : `خروجی ${toPersianDigits(outputWidth)}×${toPersianDigits(outputHeight)} پیکسل با نسبت قفل‌شده ${toPersianDigits(Math.round(aspect * 1000) / 1000)}`
      }
      size="xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 text-sm disabled:opacity-50"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={() => void confirmCrop()}
            disabled={!image || busy}
            className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {busy ? "در حال پردازش و بارگذاری..." : "برش و بارگذاری"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-3">
          <div
            ref={stageRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            className={`relative w-full overflow-hidden rounded-lg bg-neutral-900 select-none ${
              image && !busy ? "cursor-grab active:cursor-grabbing" : ""
            }`}
            style={{ aspectRatio: String(aspect), touchAction: "none" }}
          >
            {image ? (
              <img
                src={src}
                alt={`پیش‌نمایش برش ${label}`}
                draggable={false}
                className="pointer-events-none absolute max-w-none"
                style={{ left, top, width: dispW, height: dispH }}
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-neutral-500">
                {loadError ? "بارگذاری تصویر ناموفق بود" : "در حال بارگذاری تصویر..."}
              </div>
            )}

            {/* Safe-area hint: physical RIGHT side of the frame (RTL hero
                copy — Persian title + CTA — lives there). */}
            <div
              className="pointer-events-none absolute inset-y-0 right-0 flex items-start justify-start border-r-2 border-dashed border-yellow-400/70 bg-yellow-400/10"
              style={{ width: `${SAFE_AREA_RATIO * 100}%` }}
            >
              <span className="m-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-yellow-200">
                ناحیه امن متن
              </span>
            </div>
          </div>

          {/* Fit mode: fill the frame (cover) vs show the whole photo (contain) */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="shrink-0 text-xs text-neutral-400">حالت نمایش</span>
            <div
              role="group"
              aria-label="حالت نمایش تصویر"
              className="flex overflow-hidden rounded-lg border border-neutral-700"
            >
              <button
                type="button"
                onClick={() => handleFitModeChange("cover")}
                aria-pressed={fitMode === "cover"}
                disabled={busy}
                className={`px-3 py-1.5 text-xs transition-colors disabled:opacity-50 ${
                  fitMode === "cover"
                    ? "bg-yellow-400 text-neutral-950 font-semibold"
                    : "bg-neutral-900 text-neutral-300 hover:text-yellow-400"
                }`}
              >
                برش تمیز (پر کردن کادر)
              </button>
              <button
                type="button"
                onClick={() => handleFitModeChange("contain")}
                aria-pressed={fitMode === "contain"}
                disabled={busy}
                className={`px-3 py-1.5 text-xs transition-colors border-r border-neutral-700 disabled:opacity-50 ${
                  fitMode === "contain"
                    ? "bg-yellow-400 text-neutral-950 font-semibold"
                    : "bg-neutral-900 text-neutral-300 hover:text-yellow-400"
                }`}
              >
                آپلود با نسبت اصلی تصویر
              </button>
            </div>
          </div>
        </div>

        <p className="text-xs text-neutral-400 leading-6">
          با «برش تمیز (پر کردن کادر)» قاب کاملاً با تصویر پر می‌شود و خروجی
          هیچ حاشیهٔ تیره‌ای نخواهد داشت. با «آپلود با نسبت اصلی تصویر»،
          خروجی همان تصویر اصلی است؛ حاشیهٔ تیرهٔ اطراف در پیش‌نمایش فقط
          جهت نمایش است و هرگز ذخیره نمی‌شود. سمت راست قاب برای عنوان و دکمهٔ
          فارسی رزرو شده است.
        </p>

        <div className="flex items-center gap-3">
          <span className="shrink-0 text-xs text-neutral-400">بزرگ‌نمایی</span>
          <input
            type="range"
            dir="ltr"
            min={minZoomFor(fitMode)}
            max={ZOOM_MAX}
            step={0.01}
            value={Math.max(zoom, minZoomFor(fitMode))}
            onChange={(event) => handleZoomChange(Number(event.target.value))}
            disabled={!image || busy || fitMode === "contain"}
            aria-label="بزرگ‌نمایی"
            className="flex-1 accent-yellow-400"
          />
          <span className="w-12 shrink-0 text-center text-xs text-neutral-300">
            {toPersianDigits(Math.round(zoom * 100))}٪
          </span>
          <button
            type="button"
            onClick={resetView}
            disabled={busy}
            className="shrink-0 px-2.5 py-1 rounded bg-neutral-800 border border-neutral-700 text-xs text-neutral-300 hover:text-yellow-400 hover:border-yellow-400 transition-colors disabled:opacity-50"
          >
            بازنشانی
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500">
          <span className="rounded bg-neutral-800 px-2 py-0.5">
            {fitMode === "contain"
              ? "خروجی: نسبت اصلی تصویر"
              : `خروجی: ${toPersianDigits(outputWidth)}×${toPersianDigits(outputHeight)}`}
          </span>
          <span className="rounded bg-neutral-800 px-2 py-0.5">
            WebP · کیفیت {toPersianDigits(92)}٪
          </span>
          <span className="rounded bg-green-900/40 px-2 py-0.5 text-green-400">
            بدون حاشیهٔ تیره
          </span>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}
