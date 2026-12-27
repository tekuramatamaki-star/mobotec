import { z } from "zod";

import { getEnv } from "@/lib/env";
import { getMediaMimeType } from "@/services/db/media";
/** S3 fileIds are `s3_` + base64url(object key); inlined so this route has no storage-module dependency. */
function decodeS3FileId(fileId: string): string | null {
  if (!fileId.startsWith("s3_")) return null;
  try {
    const key = Buffer.from(fileId.slice(3), "base64url").toString("utf8");
    return /^[A-Za-z0-9_./-]+$/.test(key) && !key.includes("..") ? key : null;
  } catch {
    return null;
  }
}
function s3PublicUrl(key: string): string | null {
  const encoded = key.split("/").map(encodeURIComponent).join("/");
  const base = process.env.S3_PUBLIC_BASE_URL?.replace(/\/$/, "");
  if (base) return `${base}/${encoded}`;
  const endpoint = process.env.S3_ENDPOINT?.replace(/\/$/, "");
  const bucket = process.env.S3_BUCKET;
  if (endpoint && bucket) return `${endpoint}/${bucket}/${encoded}`;
  return null;
}

/**
 * Secure media delivery proxy (AGENTS.md rule 2).
 *
 * Flow: browser requests `/api/media/<fileId>` -> server calls Telegram
 * `getFile` to resolve the internal `file_path` -> server fetches the binary
 * from `https://api.telegram.org/file/bot<TOKEN>/<file_path>` -> resolves the
 * REAL image MIME type (DB lookup, then magic-byte sniffing, then upstream
 * header) -> serves it back with aggressive immutable CDN caching.
 *
 * SECURITY INVARIANTS:
 *  - TELEGRAM_BOT_TOKEN never appears in headers, bodies or error messages
 *    (the token only ever exists inside server-side fetch URLs).
 *  - `fileId` and `file_path` are validated with zod before being interpolated
 *    into Telegram URLs (prevents path/URL injection).
 *  - All failure responses are generic JSON without upstream detail.
 */

const TELEGRAM_API_BASE = "https://api.telegram.org";

/** Telegram file_id uses the URL-safe base64 alphabet (A-Za-z0-9_-). */
const fileIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,256}$/);

/** Telegram file_path, e.g. `photos/file_123.jpg` - strict allow-list. */
const filePathSchema = z.string().regex(/^[A-Za-z0-9_./-]{1,512}$/);

interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  error_code?: number;
  description?: string;
}

interface TelegramFile {
  file_path?: string;
}

/** Generic error body - never echoes upstream data or configuration. */
function jsonError(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

/** Strips any `; charset=...` suffix and lower-cases a media type. */
function cleanMimeType(value: string | null | undefined): string | null {
  if (!value) return null;
  const mime = value.split(";")[0]?.trim().toLowerCase() ?? "";
  return mime.length > 0 ? mime : null;
}

/**
 * Magic-byte sniffing for the formats our media library actually stores.
 * Returns `null` when the buffer does not look like a known image.
 */
function sniffMediaMimeType(buffer: ArrayBuffer): string | null {
  const bytes = new Uint8Array(buffer);

  // PNG: 89 50 4E 47
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  // WEBP: "RIFF" .... "WEBP"
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  // MP4: bytes 4-8 = "ftyp"
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return "video/mp4";
  }
  // WebM: EBML header 1A 45 DF A3
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return "video/webm";
  }
  // GIF: "GIF8"
  if (bytes.length >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return "image/gif";
  }
  return null;
}

/**
 * Resolves the Content-Type actually sent to the browser.
 *
 * Telegram answers document downloads with `application/octet-stream`; with
 * `X-Content-Type-Options: nosniff` a browser (Safari/iOS especially) then
 * refuses to render the image. Priority:
 *   1. `MediaAsset.mimeType` from the database when it is an `image/*`.
 *   2. Magic-byte sniffing of the downloaded buffer.
 *   3. Upstream header, but only when it is already an `image/*`.
 *   4. `image/jpeg` as the safe last resort — the response is always `image/*`.
 */
function resolveMediaContentType(
  storedMimeType: string | null,
  buffer: ArrayBuffer,
  upstreamMimeType: string | null,
): string {
  const stored = cleanMimeType(storedMimeType);
  if (stored?.startsWith("image/") || stored === "video/mp4" || stored === "video/webm") return stored;

  const sniffed = sniffMediaMimeType(buffer);
  if (sniffed) return sniffed;

  const upstream = cleanMimeType(upstreamMimeType);
  if (upstream?.startsWith("image/") || upstream === "video/mp4" || upstream === "video/webm") return upstream;

  return "image/jpeg";
}

export async function GET(
  request: Request,
  context: { params: Promise<{ fileId: string }> },
): Promise<Response> {
  const { fileId } = await context.params;

  // 1) Validate the public file id before it touches any upstream URL.
  if (!fileIdSchema.safeParse(fileId).success) {
    return jsonError(400, "Invalid media file id.");
  }

  // S3-backed files: redirect to public object (fast, direct from Paasta).
  const s3Key = decodeS3FileId(fileId);
  if (s3Key) {
    const url = s3PublicUrl(s3Key);
    if (!url) return jsonError(500, "Media service is not configured.");
    return Response.redirect(url, 308);
  }

  // 2) Server-side credentials (lazy zod validation from src/lib/env.ts).
  let token: string;
  try {
    token = getEnv().TELEGRAM_BOT_TOKEN;
  } catch {
    // ZodError messages can echo raw env values - surface a generic message.
    return jsonError(500, "Media service is not configured.");
  }

  // 3) Resolve the Telegram-internal file_path via getFile (server only).
  let filePath: string;
  try {
    const res = await fetch(
      `${TELEGRAM_API_BASE}/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`,
    );
    const payload = (await res.json()) as TelegramApiResponse<TelegramFile>;
    if (!payload.ok || !payload.result?.file_path) {
      // Never log the request URL (it contains the bot token).
      console.warn("[media] Telegram getFile rejected", {
        fileId,
        httpStatus: res.status,
        telegramCode: payload.error_code ?? null,
        reason: payload.description ?? "missing file_path",
        // Telegram answers an invalid/expired token with 404 "Not Found",
        // while a bad file_id is a 400 — surface the distinction for ops.
        likelyCause:
          payload.error_code === 404 && payload.description === "Not Found"
            ? "invalid TELEGRAM_BOT_TOKEN"
            : payload.error_code === 400
              ? "unknown or expired file_id"
              : "upstream rejected the request",
      });
      return jsonError(404, "Media not found.");
    }
    filePath = payload.result.file_path;
  } catch (error) {
    // Network or JSON-parse failure - request URL (token) is never surfaced.
    console.error("[media] Telegram getFile request failed", {
      fileId,
      reason: error instanceof Error ? error.message : "unknown",
    });
    return jsonError(502, "Media service unavailable.");
  }

  // 4) Defense in depth: allow-list the resolved path before download.
  if (!filePathSchema.safeParse(filePath).success) {
    console.warn("[media] Telegram returned an unexpected file path", { fileId });
    return jsonError(502, "Media service returned an unexpected file path.");
  }

  // 5) Authoritative MIME from the media library (never fails the response).
  const storedMimeType = await getMediaMimeType(fileId);

  // 6) Download the binary from Telegram. It is buffered (not streamed) so the
  //    real MIME type can be resolved before any byte reaches the browser.
  let upstream: Response;
  try {
    upstream = await fetch(`${TELEGRAM_API_BASE}/file/bot${token}/${filePath}`);
  } catch (error) {
    console.error("[media] Telegram file download failed", {
      fileId,
      reason: error instanceof Error ? error.message : "unknown",
    });
    return jsonError(502, "Media service unavailable.");
  }

  if (!upstream.ok) {
    console.warn("[media] Telegram file download rejected", {
      fileId,
      httpStatus: upstream.status,
      statusText: upstream.statusText || null,
      // 404 here means the file_path expired/was revoked upstream;
      // anything else is a transient Telegram/network problem (retryable).
      likelyCause:
        upstream.status === 404
          ? "file no longer available upstream"
          : "upstream download failed",
    });
    return jsonError(
      upstream.status === 404 ? 404 : 502,
      upstream.status === 404
        ? "Media not found."
        : "Media service unavailable.",
    );
  }

  let buffer: ArrayBuffer;
  try {
    buffer = await upstream.arrayBuffer();
  } catch (error) {
    console.error("[media] Telegram file body read failed", {
      fileId,
      reason: error instanceof Error ? error.message : "unknown",
    });
    return jsonError(502, "Media service unavailable.");
  }

  if (buffer.byteLength === 0) {
    // An empty 200 would render as naturalWidth=0 in the browser.
    console.warn("[media] Telegram returned an empty body", { fileId });
    return jsonError(502, "Media service unavailable.");
  }

  // 7) Allow-listed image/video type, otherwise `nosniff` can block rendering.
  const contentType = resolveMediaContentType(
    storedMimeType,
    buffer,
    upstream.headers.get("content-type"),
  );

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
  };
  // Range support so <video> can seek without re-downloading the whole file.
  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    const total = buffer.byteLength;
    const start = range[1] ? Number(range[1]) : Math.max(0, total - Number(range[2]));
    let end = range[1] && range[2] ? Number(range[2]) : total - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= total) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
    }
    end = Math.min(end, total - 1);
    const slice = buffer.slice(start, end + 1);
    headers["Content-Range"] = `bytes ${start}-${end}/${total}`;
    headers["Content-Length"] = String(slice.byteLength);
    return new Response(slice, { status: 206, headers });
  }
  headers["Content-Length"] = String(buffer.byteLength);
  return new Response(buffer, { status: 200, headers });
}
