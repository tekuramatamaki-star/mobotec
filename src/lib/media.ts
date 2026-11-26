/**
 * Shared media helpers for client AND server code.
 *
 * SECURITY (AGENTS.md §2): only the permanent `fileId` ever crosses the wire;
 * the public URL always points at our own proxy route — Telegram URLs and the
 * bot token never appear anywhere.
 */
import { toPersianDigits } from "@/lib/persian";

/** Public, cacheable URL for a stored media file (server proxy route). */
export function mediaUrl(fileId: string): string {
  return `/api/media/${encodeURIComponent(fileId)}`;
}

/**
 * Human-readable file size with Persian digits (`۱٫۲ مگابایت`).
 * Uses the binary (1024) steps and the Persian thousands separator.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${toPersianDigits(bytes)} بایت`;

  const units = ["کیلوبایت", "مگابایت", "گیگابایت"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const rounded = value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  // Avoid a locale-dependent decimal separator: build it manually.
  const [intPart, fracPart] = String(rounded).split(".");
  const intPersian = toPersianDigits(Number(intPart));
  const fracPersian = fracPart ? `.${toPersianDigits(fracPart[0])}` : "";
  return `${intPersian}${fracPersian} ${units[unitIndex]}`;
}

/** `۱۲۰۰×۸۰۰` — dimensions in Persian digits, or `null` when unknown. */
export function formatDimensions(
  width: number | null | undefined,
  height: number | null | undefined,
): string | null {
  if (!width || !height) return null;
  return `${toPersianDigits(width)}×${toPersianDigits(height)}`;
}
