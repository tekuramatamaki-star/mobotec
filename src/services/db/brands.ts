/**
 * Brands DB service (module 2: `Brand` with product counts + soft delete).
 *
 * - Soft delete (`deletedAt`) with restore; blocked while active products
 *   still reference the brand (so product cards never show a trashed brand).
 * - Slugs are globally unique INCLUDING trashed rows (DB `@unique`).
 * - Every mutation writes an `ActivityLog` row (AGENTS.md §7).
 */
import { z } from "zod";

import { getPrisma } from "@/lib/prisma";

import { logActivity } from "./activity";
import { ensureUniqueSlug, isValidSlug, slugify } from "./slug";
import { searchVariants } from "./search";
import {
  ServiceError,
  intSchema,
  paginate,
  parseSeo,
  seoSchema,
  toPage,
  toPageSize,
} from "./types";

import type { Paginated, SeoFields } from "./types";
import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// DTO (JSON-serializable — dates are ISO strings)
// ---------------------------------------------------------------------------

export interface BrandDto {
  id: string;
  name: string;
  slug: string;
  logoFileId: string | null;
  storageProvider: string;
  description: string | null;
  seo: SeoFields;
  sortOrder: number;
  isActive: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  productCount: number;
}

interface BrandRow {
  id: string;
  name: string;
  slug: string;
  logoFileId: string | null;
  storageProvider: string;
  description: string | null;
  seo: unknown;
  sortOrder: number;
  isActive: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  _count?: { products: number };
}

export function toBrandDto(row: BrandRow): BrandDto {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    logoFileId: row.logoFileId,
    storageProvider: row.storageProvider,
    description: row.description,
    seo: parseSeo(row.seo),
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    productCount: row._count?.products ?? 0,
  };
}

const brandSelect = {
  _count: { select: { products: { where: { deletedAt: null } } } },
} satisfies Prisma.BrandSelect;

// ---------------------------------------------------------------------------
// Input schema
// ---------------------------------------------------------------------------

export interface BrandInput {
  name: string;
  slug?: string;
  /** `undefined` = unchanged, `null` = remove, object = set. */
  logo?: { fileId: string; storageProvider?: string } | null;
  description?: string | null;
  seo?: SeoFields;
  sortOrder?: number;
  isActive?: boolean;
}

const brandInputSchema = z.object({
  name: z.string().trim().min(1, "نام برند الزامی است").max(120),
  slug: z.string().trim().max(200).optional(),
  logo: z
    .object({
      fileId: z.string().trim().min(1).max(256),
      storageProvider: z.string().trim().max(32).optional(),
    })
    .nullable()
    .optional(),
  description: z.string().trim().max(4000).nullable().optional(),
  seo: seoSchema.optional(),
  sortOrder: intSchema.optional(),
  isActive: z.boolean().optional(),
});

type ParsedBrandInput = z.infer<typeof brandInputSchema>;

function parseInput(input: BrandInput): ParsedBrandInput {
  const result = brandInputSchema.safeParse(input);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(first?.message ?? "اطلاعات واردشده نامعتبر است", "VALIDATION");
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export interface ListBrandsParams {
  search?: string;
  includeDeleted?: boolean;
  /** Page/page size accept query-string values (NaN-safe via `toPage`). */
  page?: number | string;
  pageSize?: number | string;
}

export async function listBrands(
  params: ListBrandsParams = {},
): Promise<Paginated<BrandDto>> {
  const page = toPage(params.page);
  const pageSize = toPageSize(params.pageSize, 24, 100);

  const and: Prisma.BrandWhereInput[] = [];
  if (!params.includeDeleted) and.push({ deletedAt: null });

  const term = params.search?.trim();
  if (term) {
    const variants = searchVariants(term);
    and.push({
      OR: variants.flatMap((variant) => [
        { name: { contains: variant, mode: "insensitive" as const } },
        { slug: { contains: variant, mode: "insensitive" as const } },
      ]),
    });
  }

  const where: Prisma.BrandWhereInput = and.length > 0 ? { AND: and } : {};
  const prisma = getPrisma();
  const [total, rows] = await Promise.all([
    prisma.brand.count({ where }),
    prisma.brand.findMany({
      where,
      select: {
        id: true,
        name: true,
        slug: true,
        logoFileId: true,
        storageProvider: true,
        description: true,
        seo: true,
        sortOrder: true,
        isActive: true,
        deletedAt: true,
        createdAt: true,
        updatedAt: true,
        ...brandSelect,
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return paginate(rows.map(toBrandDto), total, page, pageSize);
}

/** All non-deleted brands (product-card selects, filter dropdowns). */
export async function listBrandsFlat(): Promise<
  Array<{ id: string; name: string; slug: string; productCount: number }>
> {
  const rows = await getPrisma().brand.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true, slug: true, ...brandSelect },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    productCount: row._count.products,
  }));
}

export async function getBrand(id: string): Promise<BrandDto | null> {
  const row = await getPrisma().brand.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      slug: true,
      logoFileId: true,
      storageProvider: true,
      description: true,
      seo: true,
      sortOrder: true,
      isActive: true,
      deletedAt: true,
      createdAt: true,
      updatedAt: true,
      ...brandSelect,
    },
  });
  return row ? toBrandDto(row) : null;
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

async function assertSlugFree(slug: string, excludeId?: string): Promise<void> {
  const clash = await getPrisma().brand.findFirst({
    where: { slug, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true, deletedAt: true },
  });
  if (clash) {
    throw new ServiceError(
      `اسلاگ «${slug}» قبلاً استفاده شده است${clash.deletedAt ? " (حتی در سطل زباله)" : ""}`,
      "SLUG_TAKEN",
    );
  }
}

async function resolveSlug(input: ParsedBrandInput, excludeId?: string): Promise<string> {
  if (input.slug && input.slug.trim().length > 0) {
    const slug = input.slug.trim();
    if (!isValidSlug(slug)) {
      throw new ServiceError(
        "اسلاگ فقط باید شامل حروف کوچک انگلیسی، اعداد و خط تیره باشد",
        "SLUG_INVALID",
      );
    }
    await assertSlugFree(slug, excludeId);
    return slug;
  }
  return ensureUniqueSlug(slugify(input.name), "brand", async (candidate) =>
    Boolean(
      await getPrisma().brand.findFirst({
        where: { slug: candidate },
        select: { id: true },
      }),
    ),
  );
}

function snapshot(row: BrandDto): Record<string, unknown> {
  return {
    name: row.name,
    slug: row.slug,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    description: row.description,
  };
}

const brandResultSelect = {
  id: true,
  name: true,
  slug: true,
  logoFileId: true,
  storageProvider: true,
  description: true,
  seo: true,
  sortOrder: true,
  isActive: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
  ...brandSelect,
} satisfies Prisma.BrandSelect;

export async function createBrand(
  input: BrandInput,
  ctx: { adminId: string; ip?: string },
): Promise<BrandDto> {
  const data = parseInput(input);
  const slug = await resolveSlug(data);

  const created = await getPrisma().brand.create({
    data: {
      name: data.name,
      slug,
      logoFileId: data.logo?.fileId ?? null,
      storageProvider: data.logo?.storageProvider ?? "telegram",
      description: data.description || null,
      seo: (data.seo ?? {}) as Prisma.InputJsonValue,
      sortOrder: data.sortOrder ?? 0,
      isActive: data.isActive ?? true,
    },
    select: brandResultSelect,
  });

  const dto = toBrandDto(created);
  await logActivity({
    adminId: ctx.adminId,
    action: "CREATE",
    module: "brands",
    entityId: dto.id,
    after: snapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

export async function updateBrand(
  id: string,
  input: BrandInput,
  ctx: { adminId: string; ip?: string },
): Promise<BrandDto> {
  const prisma = getPrisma();
  const existing = await getBrand(id);
  if (!existing || existing.deletedAt) {
    throw new ServiceError("برند مورد نظر یافت نشد", "NOT_FOUND");
  }

  const data = parseInput(input);
  const slug = await resolveSlug(data, id);

  const updated = await prisma.brand.update({
    where: { id },
    data: {
      name: data.name,
      slug,
      logoFileId: data.logo === undefined ? existing.logoFileId : data.logo?.fileId ?? null,
      storageProvider: data.logo?.storageProvider ?? existing.storageProvider,
      description:
        data.description === undefined ? existing.description : data.description || null,
      seo: (data.seo ?? existing.seo) as Prisma.InputJsonValue,
      sortOrder: data.sortOrder ?? existing.sortOrder,
      isActive: data.isActive ?? existing.isActive,
    },
    select: brandResultSelect,
  });

  const dto = toBrandDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "brands",
    entityId: id,
    before: snapshot(existing),
    after: snapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

export type BrandDeleteResult =
  | { ok: true }
  | { ok: false; code: "NOT_FOUND" }
  | { ok: false; code: "HAS_PRODUCTS"; count: number };

/** Soft delete (`deletedAt`). Blocked while active products use the brand. */
export async function softDeleteBrand(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<BrandDeleteResult> {
  const prisma = getPrisma();
  const existing = await getBrand(id);
  if (!existing || existing.deletedAt) return { ok: false, code: "NOT_FOUND" };

  const activeProducts = await prisma.product.count({
    where: { brandId: id, deletedAt: null },
  });
  if (activeProducts > 0) {
    return { ok: false, code: "HAS_PRODUCTS", count: activeProducts };
  }

  await prisma.brand.update({ where: { id }, data: { deletedAt: new Date() } });

  await logActivity({
    adminId: ctx.adminId,
    action: "DELETE",
    module: "brands",
    entityId: id,
    before: snapshot(existing),
    ip: ctx.ip,
  });
  return { ok: true };
}

export async function restoreBrand(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<BrandDto> {
  const prisma = getPrisma();
  const existing = await getBrand(id);
  if (!existing) throw new ServiceError("برند مورد نظر یافت نشد", "NOT_FOUND");
  if (!existing.deletedAt) return existing;

  const updated = await prisma.brand.update({
    where: { id },
    data: { deletedAt: null },
    select: brandResultSelect,
  });

  const dto = toBrandDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "RESTORE",
    module: "brands",
    entityId: id,
    after: snapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}
