/**
 * Product Image Studio — 100% free, fully client-side processing pipeline.
 *
 * Used by `ProductImageStudioModal` (admin product gallery uploads) to turn
 * any picked photo into a standard e-commerce frame:
 *
 *   Step A — AI background removal via `@imgly/background-removal`
 *            (default CDN mode — model assets are fetched on demand).
 *   Step B — Tight alpha bounding-box trim + auto-center on a pure white
 *            `#FFFFFF` `1000×1000` canvas with a 10 % safe padding on every
 *            side (product keeps its exact aspect ratio — never stretched
 *            or clipped).
 *   Step C — Lightweight `image/webp` (quality 0.92) export wrapped in a
 *            `File` that the existing `/api/admin/media/upload` pipeline
 *            accepts (`image/webp` is in its MIME allow-list).
 *
 * SSR SAFETY (critical): `@imgly/background-removal` ships WASM/ONNX
 * runtime code that must NEVER be bundled or executed on the server.
 * It is therefore loaded exclusively through a dynamic `import()` inside
 * `removeImageBackground()`, which only ever runs from browser event
 * handlers — Next.js SSR and Vercel server builds stay 100 % clean.
 */

/** Default output frame: a 1:1 square product image. */
export const PRODUCT_FRAME_SIZE = 1000;
/** Default safe margin on every side of the frame (percent of the frame). */
export const PRODUCT_FRAME_PADDING = 10;
/** Slider bounds exposed in the UI. */
export const PADDING_MIN = 5;
export const PADDING_MAX = 20;

/** Alpha above this counts as "product pixel" when finding the trim box. */
const ALPHA_THRESHOLD = 15;
/** WebP quality for the exported file. */
const OUTPUT_QUALITY = 0.92;

export type ProductImageProgressStage =
  | "preparing"
  | "downloading"
  | "processing"
  | "composing"
  | "exporting"
  | "done";

export interface ProcessProductImageOptions {
  /** Run the AI background-removal step first. */
  removeBg: boolean;
  /** Safe margin (%) on every side — default 10 → product sits in the inner 80 %. */
  paddingPercent?: number;
  /** Output square size in px — default 1000. */
  outputSize?: number;
  /** Progress callback: `(stage, percent)` with `percent` in 0…100. */
  onProgress?: (stage: string, percent: number) => void;
}

export interface BoundingBox {
  minX: number;
  minY: number;
  /** Exclusive — `maxX = minX + width`. */
  maxX: number;
  /** Exclusive — `maxY = minY + height`. */
  maxY: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function report(
  onProgress: ProcessProductImageOptions["onProgress"],
  stage: ProductImageProgressStage,
  percent: number,
): void {
  onProgress?.(stage, Math.round(clamp(percent, 0, 100)));
}

// ---------------------------------------------------------------------------
// Step A — AI background removal (dynamic import ⇒ SSR stays clean)
// ---------------------------------------------------------------------------

/**
 * Removes the background of `file` and returns a transparent PNG `Blob`.
 *
 * Uses the default CDN configuration (no `publicPath`), so the model assets
 * are downloaded by the browser on first use and cached afterwards.
 * The module itself is imported lazily — never at module scope.
 */
export async function removeImageBackground(
  file: File,
  onProgress?: ProcessProductImageOptions["onProgress"],
): Promise<Blob> {
  // Dynamic import: keeps @imgly/background-removal (WASM/ONNX runtime)
  // out of the server bundle entirely.
  const { removeBackground } = await import("@imgly/background-removal");

  return removeBackground(file, {
    progress: (key, current, total) => {
      const ratio = total > 0 ? clamp(current / total, 0, 1) : 0;
      if (key.startsWith("fetch:")) {
        // Model/ONNX assets are being downloaded from the CDN.
        report(onProgress, "downloading", 5 + ratio * 45);
      } else {
        // decode → inference → mask → encode
        report(onProgress, "processing", 55 + ratio * 45);
      }
    },
  });
}

// ---------------------------------------------------------------------------
// Image loading & alpha bounding-box scan
// ---------------------------------------------------------------------------

/** Loads a `Blob`/URL into an `HTMLImageElement` (browser only). */
export function loadImageElement(source: Blob | string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const isBlob = typeof source !== "string";
    const url = isBlob ? URL.createObjectURL(source as Blob) : (source as string);
    const cleanup = () => {
      if (isBlob) URL.revokeObjectURL(url);
    };
    const image = new Image();
    image.onload = () => {
      cleanup();
      resolve(image);
    };
    image.onerror = () => {
      cleanup();
      reject(new Error("خواندن تصویر ممکن نشد؛ فایل دیگری را امتحان کنید"));
    };
    image.src = url;
  });
}

/**
 * Finds the tight bounding box of the product by scanning the alpha channel
 * (`alpha > ALPHA_THRESHOLD`). Returns `null` when the image is fully
 * transparent so the caller can safely fall back to the full image bounds.
 */
export function findOpaqueBounds(
  image: HTMLImageElement,
  threshold: number = ALPHA_THRESHOLD,
): BoundingBox | null {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (!(width > 0 && height > 0)) return null;

  const scratch = document.createElement("canvas");
  scratch.width = width;
  scratch.height = height;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, width, height);

  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, width, height).data;
  } catch {
    // Tainted canvas (cross-origin) — caller falls back to full bounds.
    return null;
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (data[(row + x) * 4 + 3] > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < 0 || maxY < 0) return null; // nothing opaque — full bounds
  return { minX, minY, maxX: maxX + 1, maxY: maxY + 1 };
}

// ---------------------------------------------------------------------------
// Step B — white frame composition
// ---------------------------------------------------------------------------

export interface RenderWhiteFrameOptions {
  /** Safe margin (%) on every side — default 10. */
  paddingPercent?: number;
  /** Output square size — default 1000. */
  outputSize?: number;
  /** Trim the tight alpha bounding box first (only after AI cut-out). */
  trim?: boolean;
}

/**
 * Renders the source onto a `outputSize × outputSize` canvas filled with
 * pure white `#FFFFFF`, trims (optional) and centers the product inside the
 * inner safe box while preserving its exact aspect ratio.
 */
export async function renderWhiteFrame(
  source: Blob | HTMLImageElement,
  options: RenderWhiteFrameOptions = {},
): Promise<HTMLCanvasElement> {
  const paddingPercent = clamp(options.paddingPercent ?? PRODUCT_FRAME_PADDING, 0, 45);
  const outputSize = Math.max(1, Math.round(options.outputSize ?? PRODUCT_FRAME_SIZE));
  const trim = options.trim ?? false;

  const image =
    source instanceof HTMLImageElement ? source : await loadImageElement(source);

  const fullWidth = image.naturalWidth;
  const fullHeight = image.naturalHeight;
  if (!(fullWidth > 0 && fullHeight > 0)) {
    throw new Error("تصویر انتخاب‌شده معتبر نیست");
  }

  // Trim the empty space around the cut-out product (falls back to the full
  // image bounds when no opaque pixel is found).
  const bounds: BoundingBox = trim
    ? (findOpaqueBounds(image) ?? {
        minX: 0,
        minY: 0,
        maxX: fullWidth,
        maxY: fullHeight,
      })
    : { minX: 0, minY: 0, maxX: fullWidth, maxY: fullHeight };

  const boxWidth = Math.max(1, bounds.maxX - bounds.minX);
  const boxHeight = Math.max(1, bounds.maxY - bounds.minY);

  const canvas = document.createElement("canvas");
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("پردازش تصویر در این مرورگر پشتیبانی نمی‌شود");

  // Pure solid white frame.
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, outputSize, outputSize);

  // Inner safe box: `paddingPercent` margin on EVERY side → inner size is
  // (100 − 2·padding) % of the frame (10 % → the inner 80 % box).
  const innerSize = outputSize * (1 - 2 * (paddingPercent / 100));
  const scale = Math.min(innerSize / boxWidth, innerSize / boxHeight);
  const drawWidth = boxWidth * scale;
  const drawHeight = boxHeight * scale;
  const drawX = (outputSize - drawWidth) / 2;
  const drawY = (outputSize - drawHeight) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    bounds.minX,
    bounds.minY,
    boxWidth,
    boxHeight,
    drawX,
    drawY,
    drawWidth,
    drawHeight,
  );

  return canvas;
}

// ---------------------------------------------------------------------------
// Step C — export
// ---------------------------------------------------------------------------

function canvasToBlob(canvas: HTMLCanvasElement, mime: string): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(resolve, mime, OUTPUT_QUALITY);
    } catch {
      resolve(null);
    }
  });
}

/** Feature-detect WebP on the actual canvas (cheap, synchronous). */
function supportsWebp(canvas: HTMLCanvasElement): boolean {
  try {
    return canvas.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    return false;
  }
}

/**
 * Exports the canvas as `image/webp` (quality 0.92 — `image/jpeg` fallback
 * when WebP is unsupported or `toBlob` returns `null`) and wraps it in a
 * `File` named `<originalName>-studio.webp`.
 */
export async function exportFrameFile(
  canvas: HTMLCanvasElement,
  originalName: string,
): Promise<File> {
  const mime: string = supportsWebp(canvas) ? "image/webp" : "image/jpeg";
  let blob = await canvasToBlob(canvas, mime);
  if (!blob && mime !== "image/jpeg") {
    blob = await canvasToBlob(canvas, "image/jpeg");
  }
  if (!blob) throw new Error("خروجی تصویر ساخته نشد؛ مرورگر دیگری را امتحان کنید");

  const finalMime = blob.type || mime;
  const ext = finalMime === "image/webp" ? "webp" : "jpg";
  const base = originalName.replace(/\.[^.]+$/, "").trim() || "product";
  return new File([blob], `${base}-studio.${ext}`, { type: finalMime });
}

// ---------------------------------------------------------------------------
// Full pipeline
// ---------------------------------------------------------------------------

/**
 * Turns a picked product image into a standard `1000×1000` pure-white frame.
 *
 * @param file    the original image picked by the admin
 * @param options `removeBg` (AI step), `paddingPercent`, `outputSize`,
 *                `onProgress(stage, percent)`
 * @returns a lightweight `File` ready for `/api/admin/media/upload`
 */
export async function processProductImage(
  file: File,
  options: ProcessProductImageOptions,
): Promise<File> {
  const {
    removeBg,
    paddingPercent = PRODUCT_FRAME_PADDING,
    outputSize = PRODUCT_FRAME_SIZE,
    onProgress,
  } = options;

  report(onProgress, "preparing", 0);

  let source: Blob = file;
  if (removeBg) {
    source = await removeImageBackground(file, onProgress);
  }

  report(onProgress, "composing", 92);
  const canvas = await renderWhiteFrame(source, {
    paddingPercent,
    outputSize,
    trim: removeBg,
  });

  report(onProgress, "exporting", 96);
  const output = await exportFrameFile(canvas, file.name);

  report(onProgress, "done", 100);
  return output;
}
