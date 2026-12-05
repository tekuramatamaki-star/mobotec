/**
 * Media Library DB service (module 5: `MediaAsset`).
 *
 * All Prisma access for the media library lives here (AGENTS.md §1):
 * list/search/filter, create, update alt/category, and the SAFE delete check
 * that warns or blocks when a `fileId` is still referenced by active
 * Products, Categories or Brands.
 */
import { getPrisma } from "@/lib/prisma";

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

export function toMediaDto(row: MediaAssetRow): MediaAssetDto {
  return { ...row, createdAt: row.createdAt.toISOString() };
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
 * Counts ACTIVE references to a `fileId` across ProductImage (non-deleted
 * products), Category.imageFileId and Brand.logoFileId.
 */
export async function checkMediaUsage(fileId: string): Promise<MediaUsageReport> {
  const prisma = getPrisma();
  const [productImages, categories, brands] = await Promise.all([
    prisma.productImage.count({
      where: { fileId, product: { deletedAt: null } },
    }),
    prisma.category.count({
      where: { imageFileId: fileId, deletedAt: null },
    }),
    prisma.brand.count({
      where: { logoFileId: fileId, deletedAt: null },
    }),
  ]);

  const references: MediaUsageReference[] = [
    { module: "محصولات", count: productImages },
    { module: "دسته‌بندی‌ها", count: categories },
    { module: "برندها", count: brands },
  ].filter((ref) => ref.count > 0);

  return {
    total: references.reduce((sum, ref) => sum + ref.count, 0),
    references,
  };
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
  filename: string;
  mimeType: string;
  sizeBytes: number;
  width?: number | null;
  height?: number | null;
  altText?: string | null;
  category?: string | null;
}

/**
 * Persists a freshly uploaded asset.
 *
 * Telegram may return the SAME `file_id` for byte-identical files, and the
 * column is `@unique` — a duplicate upload therefore resolves to the existing
 * row instead of failing (idempotent upsert-by-fileId).
 */
export async function createMediaAsset(
  input: CreateMediaAssetInput,
): Promise<MediaAssetDto> {
  const prisma = getPrisma();
  const existing = await prisma.mediaAsset.findUnique({
    where: { fileId: input.fileId },
  });
  if (existing) return toMediaDto(existing);

  const row = await prisma.mediaAsset.create({
    data: {
      storageProvider: input.storageProvider,
      fileId: input.fileId,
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
  | { ok: true }
  | { ok: false; code: "NOT_FOUND" }
  | { ok: false; code: "IN_USE"; usage: MediaUsageReport };

/**
 * Deletes an asset. When it is still referenced by active Products,
 * Categories or Brands the delete is BLOCKED with a usage report unless
 * `force` is set (the UI shows a warning modal first).
 */
export async function deleteMediaAsset(
  id: string,
  options: { force?: boolean; adminId: string },
): Promise<DeleteMediaResult> {
  const prisma = getPrisma();
  const asset = await prisma.mediaAsset.findUnique({ where: { id } });
  if (!asset) return { ok: false, code: "NOT_FOUND" };

  if (!options.force) {
    const usage = await checkMediaUsage(asset.fileId);
    if (usage.total > 0) {
      return { ok: false, code: "IN_USE", usage };
    }
  }

  await prisma.mediaAsset.delete({ where: { id } });

  await logActivity({
    adminId: options.adminId,
    action: "DELETE",
    module: "media",
    entityId: id,
    before: {
      filename: asset.filename,
      fileId: asset.fileId,
      forced: Boolean(options.force),
    },
  });

  return { ok: true };
}
