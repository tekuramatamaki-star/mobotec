"use client";

/**
 * ProductImageStudioModal — client-side «استودیو تصویر محصول» for the Admin
 * Panel product gallery uploads (products only — never banners/categories/
 * brands/blog images).
 *
 * Flow:
 *   1. On open, the picked file runs through `product-image-processor`:
 *      AI background removal (default CDN mode, `@imgly/background-removal`
 *      loaded via dynamic import ⇒ SSR-safe) → tight alpha trim → pure white
 *      `#FFFFFF` `1000×1000` frame with a 10 % safe padding, centered.
 *   2. The padding slider (5 %–20 %) re-renders the white frame straight
 *      from the already-cutout transparent blob — the AI is NEVER re-run.
 *   3. Before / After previews (stacked on mobile) + progress bar with
 *      Persian status text.
 *   4. «تأیید و آپلود عکس استاندارد» hands the processed `File` to the
 *      existing `/api/admin/media/upload` pipeline through `onConfirm`;
 *      «آپلود عکس اصلی بدون تغییر» hands the RAW original through
 *      `onUseOriginal` so the admin is never blocked (always clickable,
 *      even when the model download/processing fails).
 *
 * Batches: the parent (MediaPickerModal) passes the current file of a queue.
 * After a confirm, `autoProcessRemaining` decides whether the rest of the
 * batch keeps going through the studio or is uploaded untouched.
 */
import { useEffect, useRef, useState } from "react";

import { Modal, Toggle } from "@/components/admin/ui";
import { toPersianDigits } from "@/lib/persian";
import {
  PADDING_MAX,
  PADDING_MIN,
  PRODUCT_FRAME_PADDING,
  PRODUCT_FRAME_SIZE,
  exportFrameFile,
  removeImageBackground,
  renderWhiteFrame,
} from "@/lib/product-image-processor";

export interface ProductImageStudioModalProps {
  open: boolean;
  /** The image currently being processed (first file of the batch). */
  file: File | null;
  /** How many files are in this batch (current + queued). */
  queueTotal?: number;
  /** Uploads the confirmed, processed `File` — returns an error or `null`. */
  onConfirm: (file: File, autoProcessRemaining: boolean) => Promise<string | null>;
  /** Uploads the RAW original `File` — returns an error or `null`. */
  onUseOriginal: (file: File, autoProcessRemaining: boolean) => Promise<string | null>;
  /** Cancels the batch. */
  onClose: () => void;
}

type StudioStatus = "processing" | "ready" | "error";

interface Progress {
  stage: string;
  percent: number;
}

const STAGE_LABELS: Record<string, string> = {
  preparing: "در حال آماده‌سازی تصویر...",
  downloading: "در حال آماده‌سازی مدل هوش مصنوعی (فقط بار اول)...",
  processing: "در حال حذف پس‌زمینه و کادربندی...",
  composing: "در حال قرار دادن محصول در قاب سفید...",
  exporting: "در حال ساخت فایل نهایی...",
  done: "تصویر آماده آپلود است",
};

function persianError(err: unknown): string {
  const detail = err instanceof Error && err.message ? err.message : "";
  return detail
    ? `پردازش تصویر ناموفق بود: ${detail}`
    : "پردازش تصویر ناموفق بود؛ می‌توانید عکس اصلی را بدون تغییر آپلود کنید";
}

export function ProductImageStudioModal({
  open,
  file,
  queueTotal = 1,
  onConfirm,
  onUseOriginal,
  onClose,
}: ProductImageStudioModalProps) {
  const [removeBg, setRemoveBg] = useState(true);
  const [paddingPercent, setPaddingPercent] = useState(PRODUCT_FRAME_PADDING);
  const [autoRemaining, setAutoRemaining] = useState(true);

  const [status, setStatus] = useState<StudioStatus>("processing");
  const [progress, setProgress] = useState<Progress>({ stage: "preparing", percent: 0 });
  const [error, setError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [sourceBlob, setSourceBlob] = useState<Blob | null>(null);
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  /** Object-URL caches — created once per file/blob and revoked on replace. */
  const originalRef = useRef<{ file: File; url: string } | null>(null);
  const previewRef = useRef<string | null>(null);
  /** AI cut-out cache: padding/preview changes must never re-run the model. */
  const cutoutCacheRef = useRef<{ file: File; blob: Blob } | null>(null);
  /** Only the latest compose may publish its preview (slider races). */
  const composeTokenRef = useRef(0);

  useEffect(() => {
    if (!open) return;
    // Revoke the previous previews when the batch finishes/closes.
    return () => {
      if (previewRef.current) {
        URL.revokeObjectURL(previewRef.current);
        previewRef.current = null;
      }
      if (originalRef.current) {
        URL.revokeObjectURL(originalRef.current.url);
        originalRef.current = null;
      }
    };
  }, [open]);

  // ---- Step A: original preview + optional AI background removal ----------
  useEffect(() => {
    if (!open || !file) return;
    let cancelled = false;
    void (async () => {
      // One stable object URL per file (keeps the <img> from flickering
      // when the remove-bg toggle flips).
      if (originalRef.current?.file !== file) {
        if (originalRef.current) URL.revokeObjectURL(originalRef.current.url);
        originalRef.current = { file, url: URL.createObjectURL(file) };
        // New batch file → drop the previous result entirely.
        if (previewRef.current) {
          URL.revokeObjectURL(previewRef.current);
          previewRef.current = null;
        }
        setPreviewUrl(null);
        setResultFile(null);
      }
      setOriginalUrl(originalRef.current?.url ?? null);
      setUploadError(null);
      setError(null);
      setSourceBlob(null);
      setStatus("processing");
      setProgress({ stage: removeBg ? "downloading" : "preparing", percent: 0 });

      if (!removeBg) {
        setSourceBlob(file);
        return;
      }

      try {
        const cached = cutoutCacheRef.current;
        const blob =
          cached && cached.file === file
            ? cached.blob
            : await removeImageBackground(file, (stage, percent) => {
                if (!cancelled) setProgress({ stage, percent });
              });
        if (cancelled) return;
        cutoutCacheRef.current = { file, blob };
        setSourceBlob(blob);
      } catch (err) {
        if (cancelled) return;
        setError(persianError(err));
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, file, removeBg]);

  // ---- Step B: white frame (re-runs on padding change — NO AI) -----------
  useEffect(() => {
    if (!open || !sourceBlob || !file) return;
    let cancelled = false;
    composeTokenRef.current += 1;
    const token = composeTokenRef.current;
    void (async () => {
      try {
        const canvas = await renderWhiteFrame(sourceBlob, {
          paddingPercent,
          outputSize: PRODUCT_FRAME_SIZE,
          trim: removeBg,
        });
        const output = await exportFrameFile(canvas, file.name);
        if (cancelled || token !== composeTokenRef.current) return;
        if (previewRef.current) URL.revokeObjectURL(previewRef.current);
        const url = URL.createObjectURL(output);
        previewRef.current = url;
        setPreviewUrl(url);
        setResultFile(output);
        setStatus((prev) => (prev === "error" ? prev : "ready"));
      } catch (err) {
        if (cancelled || token !== composeTokenRef.current) return;
        setError(persianError(err));
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, sourceBlob, file, paddingPercent, removeBg]);

  // ---- Actions ------------------------------------------------------------
  async function handleConfirm(): Promise<void> {
    if (!resultFile || busy) return;
    setBusy(true);
    setUploadError(null);
    try {
      const message = await onConfirm(resultFile, autoRemaining);
      if (message) setUploadError(message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUseOriginal(): Promise<void> {
    if (!file || busy) return;
    setBusy(true);
    setUploadError(null);
    try {
      const message = await onUseOriginal(file, autoRemaining);
      if (message) setUploadError(message);
    } finally {
      setBusy(false);
    }
  }

  // ---- Render -------------------------------------------------------------
  const isOpen = open && file !== null;
  const stageLabel =
    STAGE_LABELS[progress.stage] ?? "در حال پردازش تصویر...";
  const shownError = uploadError ?? error;

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title="استودیو تصویر محصول"
      description={
        queueTotal > 1
          ? `تصویر ${toPersianDigits(1)} از ${toPersianDigits(queueTotal)} — حذف پس‌زمینه با هوش مصنوعی و کادربندی استاندارد`
          : "حذف پس‌زمینه با هوش مصنوعی و قرار دادن محصول در قاب سفید استاندارد"
      }
      size="xl"
      portal
      elevated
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
            onClick={() => void handleUseOriginal()}
            disabled={busy}
            className="px-4 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-200 hover:bg-neutral-700 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {busy ? "در حال بارگذاری..." : "آپلود عکس اصلی بدون تغییر"}
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={status !== "ready" || !resultFile || busy}
            className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            تأیید و آپلود عکس استاندارد
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {/* ---- Controls ---- */}
        <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4 space-y-4">
          <Toggle
            checked={removeBg}
            onChange={setRemoveBg}
            label="حذف خودکار پس‌زمینه (هوش مصنوعی)"
            disabled={busy}
          />

          <div>
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="studio-padding"
                className="text-sm text-neutral-300"
              >
                حاشیه امن اطراف محصول
              </label>
              <span className="text-xs font-medium text-yellow-400">
                {toPersianDigits(paddingPercent)}٪
              </span>
            </div>
            <input
              id="studio-padding"
              type="range"
              dir="ltr"
              min={PADDING_MIN}
              max={PADDING_MAX}
              step={1}
              value={paddingPercent}
              disabled={busy}
              onChange={(event) => setPaddingPercent(Number(event.target.value))}
              className="w-full accent-yellow-400"
            />
            <div className="mt-1 flex justify-between text-[11px] text-neutral-500">
              <span>{toPersianDigits(PADDING_MIN)}٪</span>
              <span>محصول داخل کادر {toPersianDigits(100 - 2 * paddingPercent)}٪ قرار می‌گیرد</span>
              <span>{toPersianDigits(PADDING_MAX)}٪</span>
            </div>
          </div>
        </div>

        {/* ---- Progress ---- */}
        {status === "processing" ? (
          <div className="rounded-xl border border-neutral-800 bg-neutral-950 p-4">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm text-neutral-300">{stageLabel}</p>
              <span className="text-xs text-yellow-400">
                {toPersianDigits(progress.percent)}٪
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="پیشرفت پردازش تصویر"
              aria-valuenow={progress.percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2 w-full overflow-hidden rounded-full bg-neutral-800"
            >
              <div
                className="h-full rounded-full bg-yellow-400 transition-all duration-300"
                style={{ width: `${Math.max(4, progress.percent)}%` }}
              />
            </div>
          </div>
        ) : status === "ready" ? (
          <div className="flex items-center gap-2 rounded-xl border border-green-800/60 bg-green-900/20 px-4 py-2.5 text-sm text-green-400">
            {STAGE_LABELS.done}
          </div>
        ) : null}

        {/* ---- Errors (original upload stays available) ---- */}
        {shownError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-800 bg-red-900/20 p-3 text-sm text-red-400"
          >
            {shownError}
            {status === "error" ? (
              <span className="mt-1 block text-xs text-neutral-400">
                دکمه «آپلود عکس اصلی بدون تغییر» همچنان فعال است.
              </span>
            ) : null}
          </div>
        ) : null}

        {/* ---- Before / After ---- */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <p className="mb-1.5 text-xs font-medium text-neutral-400">
              تصویر اصلی
            </p>
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950">
              {originalUrl ? (
                <img
                  src={originalUrl}
                  alt="تصویر اصلی محصول"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="text-xs text-neutral-600">در حال بارگذاری...</span>
              )}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-yellow-400">
              تصویر نهایی — {toPersianDigits(PRODUCT_FRAME_SIZE)}×
              {toPersianDigits(PRODUCT_FRAME_SIZE)} · زمینه سفید
            </p>
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-neutral-700 bg-white">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="پیش‌نمایش تصویر استاندارد محصول"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-xs text-neutral-500">
                  {status === "error" ? "پیش‌نمایش در دسترس نیست" : "در حال پردازش..."}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ---- Batch mode ---- */}
        {queueTotal > 1 ? (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-neutral-300">
            <input
              type="checkbox"
              checked={autoRemaining}
              onChange={(event) => setAutoRemaining(event.target.checked)}
              className="h-4 w-4 accent-yellow-400"
            />
            بقیهٔ {toPersianDigits(queueTotal - 1)} تصویر انتخاب‌شده هم با همین
            تنظیمات پردازش شوند
          </label>
        ) : null}

        {/* ---- Meta badges ---- */}
        <div className="flex flex-wrap gap-2 text-[11px] text-neutral-500">
          <span className="rounded bg-neutral-800 px-2 py-0.5">
            خروجی {toPersianDigits(PRODUCT_FRAME_SIZE)}×
            {toPersianDigits(PRODUCT_FRAME_SIZE)} (۱:۱)
          </span>
          <span className="rounded bg-neutral-800 px-2 py-0.5">زمینه #FFFFFF</span>
          <span className="rounded bg-neutral-800 px-2 py-0.5">WebP · کیفیت {toPersianDigits(92)}٪</span>
          <span className="rounded bg-green-900/40 px-2 py-0.5 text-green-400">
            پردازش کاملاً رایگان و در مرورگر شما
          </span>
        </div>
      </div>
    </Modal>
  );
}
