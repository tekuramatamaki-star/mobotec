import { z } from "zod";

import { getEnv } from "@/lib/env";

/**
 * Secure media delivery proxy (AGENTS.md rule 2).
 *
 * Flow: browser requests `/api/media/<fileId>` -> server calls Telegram
 * `getFile` to resolve the internal `file_path` -> server fetches the binary
 * from `https://api.telegram.org/file/bot<TOKEN>/<file_path>` and streams it
 * back with aggressive immutable CDN caching.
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

const CONTENT_TYPE_BY_EXTENSION: Record<string, string> = {
  avif: "image/avif",
  bmp: "image/bmp",
  gif: "image/gif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  pdf: "application/pdf",
  png: "image/png",
  svg: "image/svg+xml",
  webm: "video/webm",
  webp: "image/webp",
  mp4: "video/mp4",
};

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

function contentTypeFor(filePath: string): string {
  const extension = filePath.split(".").pop()?.toLowerCase() ?? "";
  return CONTENT_TYPE_BY_EXTENSION[extension] ?? "application/octet-stream";
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ fileId: string }> },
): Promise<Response> {
  const { fileId } = await context.params;

  // 1) Validate the public file id before it touches any upstream URL.
  if (!fileIdSchema.safeParse(fileId).success) {
    return jsonError(400, "Invalid media file id.");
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
      return jsonError(404, "Media not found.");
    }
    filePath = payload.result.file_path;
  } catch {
    // Network or JSON-parse failure - request URL (token) is never surfaced.
    return jsonError(502, "Media service unavailable.");
  }

  // 4) Defense in depth: allow-list the resolved path before download.
  if (!filePathSchema.safeParse(filePath).success) {
    return jsonError(502, "Media service returned an unexpected file path.");
  }

  // 5) Stream the binary from Telegram on the server.
  let upstream: Response;
  try {
    upstream = await fetch(`${TELEGRAM_API_BASE}/file/bot${token}/${filePath}`);
  } catch {
    return jsonError(502, "Media service unavailable.");
  }

  if (!upstream.ok || !upstream.body) {
    return jsonError(
      upstream.status === 404 ? 404 : 502,
      upstream.status === 404
        ? "Media not found."
        : "Media service unavailable.",
    );
  }

  const contentType =
    upstream.headers.get("content-type") ?? contentTypeFor(filePath);

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      // Aggressive immutable CDN caching (AGENTS.md rule 2).
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
