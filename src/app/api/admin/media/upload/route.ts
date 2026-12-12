/**
 * POST /api/admin/media/upload
 *
 * Multipart upload endpoint for the Media Library and `MediaPickerModal`.
 * Flow (AGENTS.md §2 — server-side only credentials):
 *   1. zod/allow-list validation (image MIME types, <= 15 MB, <= 10 files)
 *   2. buffer -> `@/services/storage` (Telegram) -> permanent `file_id`
 *   3. header-based dimension sniffing + `MediaAsset` row
 *   4. `ActivityLog` entry
 *
 * Response: 201 `{ items: MediaAssetDto[], failed?: number, warning?: string }`.
 * Errors are Persian `{ error }` JSON; bot token never appears anywhere.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import { readImageDimensions } from "@/lib/image-size";
import { storage } from "@/services/storage";
import { createMediaAsset } from "@/services/db/media";
import { logActivity } from "@/services/db/activity";

/** Hard limits. */
const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB
const MAX_FILES = 10;

/** MIME allow-list (SVG intentionally excluded: XSS vector). */
const ALLOWED_MIME = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/bmp",
] as const;

/** Fallback for browsers that send an empty `File.type`. */
const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  bmp: "image/bmp",
};

const categorySchema = z.string().trim().max(64);

function jsonError(status: number, error: string): NextResponse {
  return NextResponse.json({ error }, { status });
}

function extensionOf(filename: string): string {
  return filename.split(".").pop()?.toLowerCase() ?? "";
}

/** Resolves a validated MIME type, or `null` when the file must be rejected. */
function resolveMime(file: File): string | null {
  if (file.type && (ALLOWED_MIME as readonly string[]).includes(file.type)) {
    return file.type;
  }
  const fromExtension = EXT_TO_MIME[extensionOf(file.name)];
  // A non-image/unsupported declared type is rejected even if the extension
  // looks fine — mismatched metadata is how disguised files get through.
  if (file.type && !file.type.startsWith("image/")) return null;
  if (file.type && file.type.startsWith("image/") && !fromExtension) return null;
  return fromExtension ?? null;
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "media:manage"]);
  if (!auth.ok) return auth.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "درخواست نامعتبر است؛ فایل‌ها را به‌درستی ارسال کنید");
  }

  const files = form
    .getAll("files")
    .concat(form.getAll("file"))
    .filter((entry): entry is File => entry instanceof File);

  if (files.length === 0) {
    return jsonError(400, "فایلی برای بارگذاری ارسال نشده است");
  }
  if (files.length > MAX_FILES) {
    return jsonError(400, "در هر نوبت حداکثر ۱۰ فایل قابل بارگذاری است");
  }

  const rawCategory = form.get("category");
  const category =
    typeof rawCategory === "string" && categorySchema.safeParse(rawCategory).success
      ? categorySchema.parse(rawCategory)
      : null;

  // `saveToLibrary=false` opts out of inserting a Media Library row — used by
  // derived banner crops so they never clutter the grid/picker. Defaults to
  // `true` so manual library uploads ("بارگذاری جدید") keep appearing in the
  // library. Accepted as a FormData field or a query param.
  const rawSaveToLibrary = form.get("saveToLibrary");
  let saveToLibrary = true;
  if (typeof rawSaveToLibrary === "string") {
    saveToLibrary = rawSaveToLibrary !== "false";
  } else {
    const rawQuery = request.nextUrl.searchParams.get("saveToLibrary");
    if (rawQuery !== null) saveToLibrary = rawQuery !== "false";
  }

  const items: Awaited<ReturnType<typeof createMediaAsset>>[] = [];
  let failed = 0;
  let firstError = "";

  for (const file of files) {
    // 1) Type + size validation.
    const mime = resolveMime(file);
    if (!mime) {
      failed += 1;
      firstError = firstError || `فرمت «${file.name}» پشتیبانی نمی‌شود (JPEG، PNG، WebP، GIF، AVIF یا BMP)`;
      continue;
    }
    if (file.size > MAX_FILE_SIZE) {
      failed += 1;
      firstError = firstError || `حجم «${file.name}» بیشتر از ۱۵ مگابایت است`;
      continue;
    }
    if (file.size === 0) {
      failed += 1;
      firstError = firstError || `فایل «${file.name}» خالی است`;
      continue;
    }

    // 2) Upload to storage (server-side credentials only).
    let buffer: Buffer;
    let uploaded: { provider: string; fileId: string; messageId?: bigint | null };
    try {
      buffer = Buffer.from(await file.arrayBuffer());
      uploaded = await storage.uploadFile(buffer, file.name, mime);
    } catch (error) {
      failed += 1;
      firstError =
        firstError ||
        (error instanceof Error
          ? error.message
          : "بارگذاری فایل ناموفق بود؛ دوباره تلاش کنید");
      continue;
    }

    // 3) Persist metadata (best-effort dimensions from the header).
    const dimensions = readImageDimensions(buffer);
    const asset = await createMediaAsset({
      storageProvider: uploaded.provider,
      fileId: uploaded.fileId,
      messageId: uploaded.messageId ?? null,
      filename: file.name,
      mimeType: mime,
      sizeBytes: file.size,
      width: dimensions?.width ?? null,
      height: dimensions?.height ?? null,
      category,
      saveToLibrary,
    });

    // 4) Audit trail — library assets only; derived banner crops have no row.
    if (saveToLibrary) {
      await logActivity({
        adminId: auth.session.id,
        action: "UPLOAD",
        module: "media",
        entityId: asset.id,
        after: { filename: asset.filename, sizeBytes: asset.sizeBytes },
      });
    }

    items.push(asset);
  }

  if (items.length === 0) {
    return jsonError(502, firstError || "بارگذاری فایل ناموفق بود؛ دوباره تلاش کنید");
  }

  return NextResponse.json(
    {
      items,
      ...(failed > 0
        ? { failed, warning: `${failed} فایل بارگذاری نشد: ${firstError}` }
        : {}),
    },
    { status: 201 },
  );
}
