/**
 * POST /api/admin/media/upload
 *
 * Multipart upload endpoint for the Media Library and `MediaPickerModal`.
 * Flow (AGENTS.md §2 — server-side only credentials):
 *   1. zod/allow-list validation (image/video MIME types, images <= 15 MB, videos <= 50 MB, <= 10 files)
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
import { getEnv } from "@/lib/env";

/** Hard limits. */
const MAX_IMAGE_SIZE = 15 * 1024 * 1024; // 15 MB
const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50 MB
const MAX_FILES = 10;

/** MIME allow-list (SVG intentionally excluded: XSS vector). */
const ALLOWED_MIME = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/bmp",
  "video/mp4",
  "video/webm",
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
  mp4: "video/mp4",
  webm: "video/webm",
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
  // Some uploaders send MP4/WebM as application/octet-stream (or no type).
  // Accept that only for video extensions; the magic-byte check below still
  // verifies the actual ftyp/WebM signature before storage.
  if (file.type === "application/octet-stream") {
    return fromExtension?.startsWith("video/") ? fromExtension : null;
  }
  // A non-media/unsupported declared type is rejected even if the extension
  // looks fine — mismatched metadata is how disguised files get through.
  if (file.type && !file.type.startsWith("image/") && !file.type.startsWith("video/")) return null;
  if (file.type && !fromExtension) return null;
  return fromExtension ?? null;
}

/** Magic-byte check so a renamed file cannot pass as MP4/WebM. */
function hasValidVideoSignature(buffer: Buffer, mime: string): boolean {
  if (mime === "video/mp4") {
    return buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp";
  }
  if (mime === "video/webm") {
    return buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
  }
  return true;
}


/** Downloads a previously stored chunk (Telegram getFile or S3 public URL). */
async function downloadChunk(fileId: string): Promise<Buffer> {
  if (fileId.startsWith("s3_")) {
    const key = Buffer.from(fileId.slice(3), "base64url").toString("utf8");
    const base = (process.env.S3_PUBLIC_BASE_URL ?? `${process.env.S3_ENDPOINT}/${process.env.S3_BUCKET}`).replace(/\/$/, "");
    const res = await fetch(`${base}/${key.split("/").map(encodeURIComponent).join("/")}`);
    if (!res.ok) throw new Error("دریافت بخش فایل ناموفق بود");
    return Buffer.from(await res.arrayBuffer());
  }
  const token = getEnv().TELEGRAM_BOT_TOKEN;
  const meta = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`);
  const payload = (await meta.json()) as { ok: boolean; result?: { file_path?: string } };
  if (!payload.ok || !payload.result?.file_path) throw new Error("دریافت بخش فایل ناموفق بود");
  const res = await fetch(`https://api.telegram.org/file/bot${token}/${payload.result.file_path}`);
  if (!res.ok) throw new Error("دریافت بخش فایل ناموفق بود");
  return Buffer.from(await res.arrayBuffer());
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

  const mode = form.get("mode");
  if (mode === "chunk") {
    const part = form.get("file");
    if (!(part instanceof File) || part.size === 0 || part.size > 4 * 1024 * 1024) {
      return jsonError(400, "بخش فایل نامعتبر است");
    }
    try {
      const uploaded = await storage.uploadFile(Buffer.from(await part.arrayBuffer()), part.name, "application/octet-stream");
      return NextResponse.json({ chunkId: uploaded.fileId }, { status: 201 });
    } catch {
      return jsonError(502, "بارگذاری بخش فایل ناموفق بود؛ دوباره تلاش کنید");
    }
  }
  if (mode === "finalize") {
    const filename = String(form.get("filename") ?? "");
    const mime = resolveMime(new File([], filename, { type: String(form.get("mimeType") ?? "") }));
    let chunkIds: string[] = [];
    try { chunkIds = JSON.parse(String(form.get("chunkIds") ?? "[]")) as string[]; } catch { /* handled below */ }
    if (!filename || !mime || !Array.isArray(chunkIds) || chunkIds.length === 0 || chunkIds.length > 20) {
      return jsonError(400, "درخواست تکمیل بارگذاری نامعتبر است");
    }
    try {
      const parts: Buffer[] = [];
      for (const id of chunkIds) parts.push(await downloadChunk(String(id)));
      const buffer = Buffer.concat(parts);
      const maxSize = mime.startsWith("video/") ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
      if (buffer.length === 0 || buffer.length > maxSize || !hasValidVideoSignature(buffer, mime)) {
        return jsonError(400, "فایل نهایی معتبر نیست یا حجم آن بیش از حد مجاز است");
      }
      const uploaded = await storage.uploadFile(buffer, filename, mime);
      const rawCat = form.get("category");
      const asset = await createMediaAsset({
        storageProvider: uploaded.provider, fileId: uploaded.fileId,
        messageId: uploaded.messageId ?? null, filename, mimeType: mime,
        sizeBytes: buffer.length, width: null, height: null,
        category: typeof rawCat === "string" && categorySchema.safeParse(rawCat).success ? rawCat : null,
        saveToLibrary: true,
      });
      await logActivity({ adminId: auth.session.id, action: "UPLOAD", module: "media", entityId: asset.id, after: { filename, sizeBytes: buffer.length } });
      return NextResponse.json({ items: [asset] }, { status: 201 });
    } catch (error) {
      return jsonError(502, error instanceof Error ? error.message : "تکمیل بارگذاری ناموفق بود");
    }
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
      firstError = firstError || `فرمت «${file.name}» پشتیبانی نمی‌شود (تصویر یا ویدیوی MP4/WebM)`;
      continue;
    }
    const maxSize = mime.startsWith("video/") ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
    if (file.size > maxSize) {
      failed += 1;
      firstError = firstError || `حجم «${file.name}» بیشتر از ${mime.startsWith("video/") ? "۵۰" : "۱۵"} مگابایت است`;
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
      if (!hasValidVideoSignature(buffer, mime)) {
        throw new Error(`فایل «${file.name}» ویدیوی معتبر MP4/WebM نیست`);
      }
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
    const dimensions = mime.startsWith("image/") ? readImageDimensions(buffer) : null;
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
