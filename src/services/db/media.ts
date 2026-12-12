/**
 * Media Library DB service (module 5: `MediaAsset`).
 *
 * All Prisma access for the media library lives here (AGENTS.md §1):
 * list/search/filter, create, update alt/category, and the SAFE delete check
 * that warns or blocks when a `fileId` is still referenced by active
 * Products, Categories or Brands.
 */
import { getPrisma } from "@/lib/prisma";
import { safeDeleteStoredFile } from "@/services/storage";

import { logActivity } from "./activity";
import { searchVariants } from "./search";
import { ServiceError, paginate, toPage, toPageSize } from "./types";

import type { Paginated } from "./types";
import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// DTO (JSON-serializable — dates are ISO strings)
// ---------------------------------------------------------------------------

export interface MediaAssetDto {
  id: string;
  fileId: string;
  storageProvider: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  altText: string | null;
  category: string | null;
  createdAt: string;
}

type MediaAssetRow = {
  id: string;
  fileId: string;
  storageProvider: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  altText: string | null;
  category: string | null;
  createdAt: Date;
};

/**
 * Maps a `MediaAsset` row to its JSON-safe DTO.
 *
 * Fields are picked explicitly: the row now carries `messageId: BigInt`
 * (never serialized — BigInt breaks `JSON.stringify`) and any future
 * internal column must not leak into API responses either.
 */
export function toMediaDto(row: MediaAssetRow): MediaAssetDto {
  return {
    id: row.id,
    fileId: row.fileId,
    storageProvider: row.storageProvider,
    filename: row.filename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
    altText: row.altText,
    category: row.category,
    createdAt: row.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Usage report (safe delete)
// ---------------------------------------------------------------------------

export interface MediaUsageReference {
  /** Persian module label, e.g. «محصولات». */
  module: string;
  count: number;
}

export interface MediaUsageReport {
  total: number;
  references: MediaUsageReference[];
}

/**
 * Counts ACTIVE references to one or more `fileId`s across:
 *   ProductImage (non-deleted products) · Category.imageFileId ·
 *   Brand.logoFileId · Banner desktop/mobile · Article.coverFileId (blog) ·
 *   SiteSetting JSON (logo / favicon / hero images — draft AND published).
 *
 * One query set covers every id (groupBy / findMany), so bulk deletes stay
 * cheap. Returns a Map keyed by fileId; unknown ids get an empty report.
 */
export async function checkMediaUsageFor(
  fileIds: string[],
): Promise<Map<string, MediaUsageReport>> {
  const reports = new Map<string, MediaUsageReport>();
  for (const fileId of fileIds) reports.set(fileId, { total: 0, references: [] });
  if (fileIds.length === 0) return reports;

  const add = (fileId: string | null | undefined, module: string, count: number) => {
    if (!fileId || count <= 0) return;
    const report = reports.get(fileId);
    if (!report) return;
    report.references.push({ module, count });
    report.total += count;
  };

  const prisma = getPrisma();
  const [productImages, categories, brands, articles, banners, settings] =
    await Promise.all([
      prisma.productImage.groupBy({
        by: ["fileId"],
        where: { fileId: { in: fileIds }, product: { deletedAt: null } },
        _count: { _all: true },
      }),
      prisma.category.groupBy({
        by: ["imageFileId"],
        where: { imageFileId: { in: fileIds }, deletedAt: null },
        _count: { _all: true },
      }),
      prisma.brand.groupBy({
        by: ["logoFileId"],
        where: { logoFileId: { in: fileIds }, deletedAt: null },
        _count: { _all: true },
      }),
      prisma.article.groupBy({
        by: ["coverFileId"],
        where: { coverFileId: { in: fileIds }, deletedAt: null },
        _count: { _all: true },
      }),
      prisma.banner.findMany({
        where: {
          OR: [{ desktopFileId: { in: fileIds } }, { mobileFileId: { in: fileIds } }],
        },
        select: { desktopFileId: true, mobileFileId: true },
      }),
      prisma.siteSetting.findMany({
        select: { draftValue: true, publishedValue: true },
      }),
    ]);

  for (const row of productImages) add(row.fileId, "محصولات", row._count._all);
  for (const row of categories) add(row.imageFileId, "دسته‌بندی‌ها", row._count._all);
  for (const row of brands) add(row.logoFileId, "برندها", row._count._all);
  for (const row of articles) add(row.coverFileId, "مقالات و وبلاگ", row._count._all);
  for (const banner of banners) {
    add(banner.desktopFileId, "بنرها", 1);
    add(banner.mobileFileId, "بنرها", 1);
  }
  // Settings hold image ids inside free-form JSON (logo, favicon, hero…).
  for (const setting of settings) {
    for (const fileId of fileIds) {
      if (
        jsonContainsFileId(setting.draftValue, fileId) ||
        jsonContainsFileId(setting.publishedValue, fileId)
      ) {
        add(fileId, "تنظیمات سایت", 1);
      }
    }
  }

  return reports;
}

/** Single-file convenience wrapper around {@link checkMediaUsageFor}. */
export async function checkMediaUsage(fileId: string): Promise<MediaUsageReport> {
  const reports = await checkMediaUsageFor([fileId]);
  return reports.get(fileId) ?? { total: 0, references: [] };
}

/** Recursively looks for `fileId` inside a settings JSON value. */
function jsonContainsFileId(value: unknown, fileId: string): boolean {
  if (typeof value === "string") return value.includes(fileId);
  if (Array.isArray(value)) return value.some((item) => jsonContainsFileId(item, fileId));
  if (value && typeof value === "object") {
    return Object.values(value).some((item) => jsonContainsFileId(item, fileId));
  }
  return false;
}

/** Merges several usage reports (bulk delete reports one combined 409). */
export function mergeUsageReports(reports: MediaUsageReport[]): MediaUsageReport {
  const counts = new Map<string, number>();
  for (const report of reports) {
    for (const ref of report.references) {
      counts.set(ref.module, (counts.get(ref.module) ?? 0) + ref.count);
    }
  }
  const references = [...counts].map(([module, count]) => ({ module, count }));
  return {
    total: references.reduce((sum, ref) => sum + ref.count, 0),
    references,
  };
}

/**
 * The Persian 409 headline, e.g.
 * «این تصویر در بنرها، محصولات در حال استفاده است و قابل حذف نیست».
 */
export function inUseMessage(usage: MediaUsageReport, count = 1): string {
  const modules = usage.references.map((ref) => ref.module).join("، ");
  return count > 1
    ? `برخی تصاویر در ${modules} در حال استفاده است و قابل حذف نیستند`
    : `این تصویر در ${modules} در حال استفاده است و قابل حذف نیست`;
}

// ---------------------------------------------------------------------------
// List / search
// ---------------------------------------------------------------------------

export interface ListMediaParams {
  search?: string;
  category?: string;
  /** Page/page size accept query-string values (NaN-safe via `toPage`). */
  page?: number | string;
  pageSize?: number | string;
}

export async function listMediaAssets(
  params: ListMediaParams = {},
): Promise<Paginated<MediaAssetDto>> {
  const page = toPage(params.page);
  const pageSize = toPageSize(params.pageSize, 24, 60);

  const and: Prisma.MediaAssetWhereInput[] = [];
  const term = params.search?.trim();
  if (term) {
    // Raw + normalized spellings so `ی/ی` and half-spaces still match.
    const variants = searchVariants(term);
    and.push({
      OR: variants.flatMap((variant) => [
        { filename: { contains: variant, mode: "insensitive" as const } },
        { altText: { contains: variant, mode: "insensitive" as const } },
      ]),
    });
  }
  if (params.category) {
    and.push({ category: params.category });
  }

  // Derived banner crops (desktop/mobile WebP auto-crops) are served straight
  // from Telegram by fileId and must never clutter the Media Library grid or
  // Media Picker. Exclude any previously generated rows whose filename matches
  // the banner-crop pattern (`*-desktop-*.webp` / `*-mobile-*.webp`) so the
  // existing clutter disappears immediately without touching active banners.
  and.push({
    NOT: {
      OR: [
        { filename: { contains: "-desktop-", mode: "insensitive", endsWith: ".webp" } },
        { filename: { contains: "-mobile-", mode: "insensitive", endsWith: ".webp" } },
      ],
    },
  });

  const where: Prisma.MediaAssetWhereInput = and.length > 0 ? { AND: and } : {};

  const prisma = getPrisma();
  const [total, rows] = await Promise.all([
    prisma.mediaAsset.count({ where }),
    prisma.mediaAsset.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return paginate(rows.map(toMediaDto), total, page, pageSize);
}

/** Distinct non-empty media categories, sorted (for the filter dropdown). */
export async function listMediaCategories(): Promise<string[]> {
  const rows = await getPrisma().mediaAsset.findMany({
    where: { category: { not: null } },
    distinct: ["category"],
    select: { category: true },
    orderBy: { category: "asc" },
  });
  return rows
    .map((row) => row.category)
    .filter((value): value is string => Boolean(value));
}

// ---------------------------------------------------------------------------
// Read / create / update
// ---------------------------------------------------------------------------

export async function getMediaAsset(id: string): Promise<MediaAssetDto | null> {
  const row = await getPrisma().mediaAsset.findUnique({ where: { id } });
  return row ? toMediaDto(row) : null;
}

/**
 * Returns the stored `mimeType` for a `fileId` (`null` when unknown or when
 * the database is unreachable).
 *
 * Used by the public media proxy (`/api/media/[fileId]`) so it can always send
 * a real `image/*` Content-Type: Telegram serves documents as
 * `application/octet-stream`, which browsers refuse to render when
 * `X-Content-Type-Options: nosniff` is set. Serving media must never fail
 * because of a lookup problem, hence the swallowed error.
 */
export async function getMediaMimeType(fileId: string): Promise<string | null> {
  try {
    const row = await getPrisma().mediaAsset.findUnique({
      where: { fileId },
      select: { mimeType: true },
    });
    return row?.mimeType ?? null;
  } catch {
    return null;
  }
}

export interface CreateMediaAssetInput {
  storageProvider: string;
  fileId: string;
  /** Telegram channel post id carrying the file — enables later cleanup. */
  messageId?: bigint | null;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
  altText?: string | null;
  category?: string | null;
  /**
   * When `false`, the file is uploaded to storage but NOT persisted to the
   * Media Library table. Used for derived banner crops (desktop/mobile WebP
   * auto-crops) that must not clutter the library grid or picker. Their
   * `fileId` keeps serving through `/api/media/[fileId]` because that proxy
   * resolves straight from Telegram and needs no Media row.
   */
  saveToLibrary?: boolean;
}

/**
 * Persists a freshly uploaded asset (unless `saveToLibrary` is false).
 *
 * Telegram may return the SAME `file_id` for byte-identical files, and the
 * column is `@unique` — a duplicate upload therefore resolves to the existing
 * row instead of failing (idempotent upsert-by-fileId). An existing row with
 * no stored `messageId` gets backfilled so the file stays deletable.
 */
export async function createMediaAsset(
  input: CreateMediaAssetInput,
): Promise<MediaAssetDto> {
  const { saveToLibrary = true } = input;

  // Derived banner crops are not library assets: skip the Media row entirely
  // so they never appear in GET /api/admin/media or the Media Picker modal.
  // Their fileId still serves through /api/media/[fileId] (Telegram-backed,
  // no Media row required).
  if (!saveToLibrary) {
    return {
      id: input.fileId,
      fileId: input.fileId,
      storageProvider: input.storageProvider,
      filename: input.filename.slice(0, 255),
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      width: input.width ?? null,
      height: input.height ?? null,
      altText: null,
      category: null,
      createdAt: new Date().toISOString(),
    };
  }

  const prisma = getPrisma();
  const existing = await prisma.mediaAsset.findUnique({
    where: { fileId: input.fileId },
  });
  if (existing) {
    if (existing.messageId == null && input.messageId != null) {
      const updated = await prisma.mediaAsset.update({
        where: { id: existing.id },
        data: { messageId: input.messageId },
      });
      return toMediaDto(updated);
    }
    return toMediaDto(existing);
  }

  const row = await prisma.mediaAsset.create({
    data: {
      storageProvider: input.storageProvider,
      fileId: input.fileId,
      messageId: input.messageId ?? null,
      filename: input.filename.slice(0, 255),
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      width: input.width ?? null,
      height: input.height ?? null,
      altText: input.altText?.trim() || null,
      category: input.category?.trim() || null,
    },
  });
  return toMediaDto(row);
}

export interface UpdateMediaAssetInput {
  altText?: string | null;
  category?: string | null;
}

export async function updateMediaAsset(
  id: string,
  input: UpdateMediaAssetInput,
  adminId: string,
): Promise<MediaAssetDto> {
  const prisma = getPrisma();
  const before = await prisma.mediaAsset.findUnique({ where: { id } });
  if (!before) throw new ServiceError("رسانه مورد نظر یافت نشد", "NOT_FOUND");

  const data: Prisma.MediaAssetUpdateInput = {};
  if (input.altText !== undefined) {
    data.altText = input.altText == null ? null : input.altText.trim() || null;
  }
  if (input.category !== undefined) {
    data.category = input.category == null ? null : input.category.trim() || null;
  }

  const after = await prisma.mediaAsset.update({ where: { id }, data });

  await logActivity({
    adminId,
    action: "UPDATE",
    module: "media",
    entityId: id,
    before: { altText: before.altText, category: before.category },
    after: { altText: after.altText, category: after.category },
  });

  return toMediaDto(after);
}

// ---------------------------------------------------------------------------
// Safe delete
// ---------------------------------------------------------------------------

export type DeleteMediaResult =
  | {
      ok: true;
      deleted: Array<{ id: string; fileId: string; filename: string }>;
      /** Ids requested but no longer present (0 for single deletes). */
      notFound: number;
      /**
       * Merged usage of assets deleted via `force` while still referenced —
       * their Telegram copy was intentionally kept (see below).
       */
      usage: MediaUsageReport;
      /** Best-effort Telegram `deleteMessage` outcome counters. */
      telegram: { deleted: number; skipped: number; failed: number };
    }
  | { ok: false; code: "NOT_FOUND"; usage: MediaUsageReport }
  | {
      ok: false;
      code: "IN_USE";
      usage: MediaUsageReport;
      /** Ids that blocked the delete (all of them, when `force` is off). */
      blockedIds: string[];
    };

/**
 * Deletes one or more assets (the media library's single + bulk delete).
 *
 * Safety rules:
 *  - Usage is checked across ALL modules (products, categories, brands,
 *    banners, blog covers, site settings) in one query set. Without `force`
 *    ANY referenced asset blocks the whole batch with an `IN_USE` report —
 *    no partial deletes.
 *  - With `force` the rows are removed anyway, but the remote Telegram copy
 *    of a still-referenced image is KEPT: content that keeps rendering
 *    through the media proxy must not turn into broken images.
 *  - Remote cleanup is best-effort (`safeDeleteStoredFile` never throws):
 *    Telegram refuses `deleteMessage` for posts older than 48h, and that
 *    must never roll back the PostgreSQL delete.
 */
export async function deleteMediaAssets(
  ids: string[],
  options: { force?: boolean; adminId: string },
): Promise<DeleteMediaResult> {
  const prisma = getPrisma();
  const unique = [...new Set(ids.filter((id) => id.length > 0))];
  const emptyUsage: MediaUsageReport = { total: 0, references: [] };
  if (unique.length === 0) {
    return { ok: false, code: "NOT_FOUND", usage: emptyUsage };
  }

  const assets = await prisma.mediaAsset.findMany({
    where: { id: { in: unique } },
    select: { id: true, fileId: true, filename: true, messageId: true },
  });
  if (assets.length === 0) {
    return { ok: false, code: "NOT_FOUND", usage: emptyUsage };
  }

  // One query set covers every candidate id (cheap for bulk selects).
  const reports = await checkMediaUsageFor(assets.map((asset) => asset.fileId));
  const referenced = assets.filter(
    (asset) => (reports.get(asset.fileId)?.total ?? 0) > 0,
  );

  if (!options.force && referenced.length > 0) {
    return {
      ok: false,
      code: "IN_USE",
      usage: mergeUsageReports(
        referenced.map((asset) => reports.get(asset.fileId) ?? emptyUsage),
      ),
      blockedIds: referenced.map((asset) => asset.id),
    };
  }

  const deletedRows = await prisma.mediaAsset.deleteMany({
    where: { id: { in: assets.map((asset) => asset.id) } },
  });
  if (deletedRows.count === 0) {
    return { ok: false, code: "NOT_FOUND", usage: emptyUsage };
  }

  for (const asset of assets) {
    await logActivity({
      adminId: options.adminId,
      action: "DELETE",
      module: "media",
      entityId: asset.id,
      before: {
        filename: asset.filename,
        fileId: asset.fileId,
        forced: Boolean(options.force),
      },
    });
  }

  // Best-effort remote cleanup — keep the Telegram message when the image is
  // still referenced (force delete) so existing content keeps rendering.
  const telegram = { deleted: 0, skipped: 0, failed: 0 };
  let forcedUsage = emptyUsage;
  for (const asset of assets) {
    const report = reports.get(asset.fileId) ?? emptyUsage;
    if (report.total > 0) {
      telegram.skipped += 1;
      forcedUsage = mergeUsageReports([forcedUsage, report]);
      continue;
    }
    const status = await safeDeleteStoredFile(asset.fileId, {
      messageId: asset.messageId,
    });
    if (status === "deleted") telegram.deleted += 1;
    else if (status === "failed") telegram.failed += 1;
    else telegram.skipped += 1;
  }

  return {
    ok: true,
    deleted: assets.map(({ id, fileId, filename }) => ({ id, fileId, filename })),
    notFound: unique.length - assets.length,
    usage: forcedUsage,
    telegram,
  };
}
