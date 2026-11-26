/**
 * Categories DB service (module 2: multi-level `Category` tree with dynamic
 * per-category `specTemplate`).
 *
 * - Soft delete (`deletedAt`) with Trash-style restore; deletion is blocked
 *   while the category has active children or active products.
 * - Slugs are globally unique INCLUDING trashed rows (DB `@unique`).
 * - Every mutation writes an `ActivityLog` row (AGENTS.md §7).
 */
import { z } from "zod";

import { getPrisma } from "@/lib/prisma";

import { logActivity } from "./activity";
import { ensureUniqueSlug, isValidSlug, slugify } from "./slug";
import { matchesNormalized } from "./search";
import {
  ServiceError,
  intSchema,
  parseSeo,
  seoSchema,
  specTemplateSchema,
  type SpecField,
  type SpecTemplate,
  type SeoFields,
} from "./types";

import type { Prisma } from "@/generated/prisma/client";

export type { SpecField, SpecTemplate, SeoFields };

// ---------------------------------------------------------------------------
// DTO (JSON-serializable — dates are ISO strings)
// ---------------------------------------------------------------------------

export interface CategoryImageRef {
  fileId: string;
  storageProvider: string;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  icon: string | null;
  imageFileId: string | null;
  storageProvider: string;
  description: string | null;
  specTemplate: SpecTemplate;
  seo: SeoFields;
  sortOrder: number;
  isActive: boolean;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Count of non-deleted products directly in this category. */
  productCount: number;
}

export interface CategoryNode extends CategoryDto {
  children: CategoryNode[];
}

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  icon: string | null;
  imageFileId: string | null;
  storageProvider: string;
  description: string | null;
  specTemplate: unknown;
  seo: unknown;
  sortOrder: number;
  isActive: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  _count?: { products: number };
}

function parseSpecTemplate(value: unknown): SpecTemplate {
  const parsed = specTemplateSchema.safeParse(value ?? []);
  return parsed.success ? parsed.data : [];
}

export function toCategoryDto(row: CategoryRow): CategoryDto {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    parentId: row.parentId,
    icon: row.icon,
    imageFileId: row.imageFileId,
    storageProvider: row.storageProvider,
    description: row.description,
    specTemplate: parseSpecTemplate(row.specTemplate),
    seo: parseSeo(row.seo),
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    productCount: row._count?.products ?? 0,
  };
}

/** Flattened category row used for parent selectors (no children). */
export interface CategoryFlat {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  productCount: number;
  isActive: boolean;
  specTemplate: SpecTemplate;
}

// ---------------------------------------------------------------------------
// Input schema
// ---------------------------------------------------------------------------

export interface CategoryInput {
  name: string;
  slug?: string;
  parentId?: string | null;
  icon?: string | null;
  /** `undefined` = unchanged, `null` = remove, object = set. */
  image?: CategoryImageRef | null;
  description?: string | null;
  specTemplate?: SpecField[];
  seo?: SeoFields;
  sortOrder?: number;
  isActive?: boolean;
}

const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "نام دسته‌بندی الزامی است").max(120),
  slug: z.string().trim().max(200).optional(),
  parentId: z.string().trim().min(1).nullable().optional(),
  icon: z.string().trim().max(16).nullable().optional(),
  image: z
    .object({
      fileId: z.string().trim().min(1).max(256),
      storageProvider: z.string().trim().max(32).optional(),
    })
    .nullable()
    .optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  specTemplate: specTemplateSchema.optional(),
  seo: seoSchema.optional(),
  sortOrder: intSchema.optional(),
  isActive: z.boolean().optional(),
});

export type ParsedCategoryInput = z.infer<typeof categoryInputSchema>;

function parseInput(input: CategoryInput): ParsedCategoryInput {
  const result = categoryInputSchema.safeParse(input);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(first?.message ?? "اطلاعات واردشده نامعتبر است", "VALIDATION");
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const categoryCountSelect = {
  _count: { select: { products: { where: { deletedAt: null } } } },
} satisfies Prisma.CategorySelect;

const orderByTree: Prisma.CategoryOrderByWithRelationInput[] = [
  { sortOrder: "asc" },
  { name: "asc" },
];

/**
 * Full non-deleted tree, ordered by `sortOrder` then name, each node carrying
 * its active product count. Orphans (deleted parent) are promoted to roots so
 * nothing ever becomes unreachable.
 */
export async function getCategoryTree(
  options: { includeInactive?: boolean } = {},
): Promise<CategoryNode[]> {
  const rows = await getPrisma().category.findMany({
    where: {
      deletedAt: null,
      ...(options.includeInactive === false ? { isActive: true } : {}),
    },
    select: {
      id: true,
      name: true,
      slug: true,
      parentId: true,
      icon: true,
      imageFileId: true,
      storageProvider: true,
      description: true,
      specTemplate: true,
      seo: true,
      sortOrder: true,
      isActive: true,
      deletedAt: true,
      createdAt: true,
      updatedAt: true,
      ...categoryCountSelect,
    },
    orderBy: orderByTree,
  });

  const nodes = new Map<string, CategoryNode>();
  for (const row of rows) {
    nodes.set(row.id, { ...toCategoryDto(row), children: [] });
  }

  const roots: CategoryNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  return roots;
}

/** Flat list (roots and children) for parent selectors — non-deleted only. */
export async function listCategoriesFlat(
  options: { includeInactive?: boolean } = {},
): Promise<CategoryFlat[]> {
  const rows = await getPrisma().category.findMany({
    where: {
      deletedAt: null,
      ...(options.includeInactive === false ? { isActive: true } : {}),
    },
    select: {
      id: true,
      name: true,
      slug: true,
      parentId: true,
      isActive: true,
      specTemplate: true,
      ...categoryCountSelect,
    },
    orderBy: orderByTree,
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    parentId: row.parentId,
    isActive: row.isActive,
    specTemplate: parseSpecTemplate(row.specTemplate),
    productCount: row._count.products,
  }));
}

/** Single category (including soft-deleted — used by edit + restore). */
export async function getCategory(id: string): Promise<CategoryDto | null> {
  const row = await getPrisma().category.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      slug: true,
      parentId: true,
      icon: true,
      imageFileId: true,
      storageProvider: true,
      description: true,
      specTemplate: true,
      seo: true,
      sortOrder: true,
      isActive: true,
      deletedAt: true,
      createdAt: true,
      updatedAt: true,
      ...categoryCountSelect,
    },
  });
  return row ? toCategoryDto(row) : null;
}

/** Case-insensitive name/slug match over the whole tree (JS-normalized). */
export function filterTreeBySearch(tree: CategoryNode[], term: string): CategoryNode[] {
  if (!term.trim()) return tree;
  const keep = (node: CategoryNode): CategoryNode | null => {
    const children = node.children
      .map(keep)
      .filter((child): child is CategoryNode => child !== null);
    const matches =
      matchesNormalized(node.name, term) ||
      matchesNormalized(node.slug, term) ||
      children.length > 0;
    return matches ? { ...node, children } : null;
  };
  return tree.map(keep).filter((node): node is CategoryNode => node !== null);
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

async function assertSlugFree(
  slug: string,
  excludeId?: string,
): Promise<void> {
  const clash = await getPrisma().category.findFirst({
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

async function assertParentValid(
  parentId: string | null | undefined,
  selfId?: string,
): Promise<void> {
  if (!parentId) return;

  const parent = await getPrisma().category.findUnique({
    where: { id: parentId },
    select: { id: true, deletedAt: true },
  });
  if (!parent || parent.deletedAt) {
    throw new ServiceError("دسته‌بندی والد انتخاب‌شده یافت نشد", "PARENT_NOT_FOUND");
  }
  if (selfId && parent.id === selfId) {
    throw new ServiceError("دسته‌بندی نمی‌تواند والد خودش باشد", "CYCLE");
  }

  // Walk up the chain: a parent that (indirectly) points back at `selfId`
  // would create a cycle in the tree.
  if (selfId) {
    let cursor: string | null = parent.id;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor)) {
      if (cursor === selfId) {
        throw new ServiceError(
          "انتخاب این والد باعث ایجاد حلقه در سلسله‌مراتب می‌شود",
          "CYCLE",
        );
      }
      seen.add(cursor);
      const row: { parentId: string | null } | null = await getPrisma().category
        .findUnique({ where: { id: cursor }, select: { parentId: true } });
      cursor = row?.parentId ?? null;
    }
  }
}

function snapshot(row: CategoryDto): Record<string, unknown> {
  return {
    name: row.name,
    slug: row.slug,
    parentId: row.parentId,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
    specTemplate: row.specTemplate,
  };
}

export async function createCategory(
  input: CategoryInput,
  ctx: { adminId: string; ip?: string },
): Promise<CategoryDto> {
  const data = parseInput(input);
  await assertParentValid(data.parentId);

  const slug =
    data.slug && data.slug.trim().length > 0
      ? data.slug.trim()
      : await ensureUniqueSlug(slugify(data.name), "category", async (candidate) =>
          Boolean(
            await getPrisma().category.findFirst({
              where: { slug: candidate },
              select: { id: true },
            }),
          ),
        );

  if (data.slug && data.slug.trim().length > 0) {
    if (!isValidSlug(slug)) {
      throw new ServiceError(
        "اسلاگ فقط باید شامل حروف کوچک انگلیسی، اعداد و خط تیره باشد",
        "SLUG_INVALID",
      );
    }
    await assertSlugFree(slug);
  }

  const created = await getPrisma().category.create({
    data: {
      name: data.name,
      slug,
      parentId: data.parentId ?? null,
      icon: data.icon || null,
      imageFileId: data.image?.fileId ?? null,
      storageProvider: data.image?.storageProvider ?? "telegram",
      description: data.description || null,
      specTemplate: (data.specTemplate ?? []) as Prisma.InputJsonValue,
      seo: (data.seo ?? {}) as Prisma.InputJsonValue,
      sortOrder: data.sortOrder ?? 0,
      isActive: data.isActive ?? true,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      parentId: true,
      icon: true,
      imageFileId: true,
      storageProvider: true,
      description: true,
      specTemplate: true,
      seo: true,
      sortOrder: true,
      isActive: true,
      deletedAt: true,
      createdAt: true,
      updatedAt: true,
      ...categoryCountSelect,
    },
  });

  const dto = toCategoryDto(created);
  await logActivity({
    adminId: ctx.adminId,
    action: "CREATE",
    module: "categories",
    entityId: dto.id,
    after: snapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

export async function updateCategory(
  id: string,
  input: CategoryInput,
  ctx: { adminId: string; ip?: string },
): Promise<CategoryDto> {
  const prisma = getPrisma();
  const existing = await getCategory(id);
  if (!existing || existing.deletedAt) {
    throw new ServiceError("دسته‌بندی مورد نظر یافت نشد", "NOT_FOUND");
  }

  const data = parseInput(input);
  await assertParentValid(data.parentId, id);

  let slug = existing.slug;
  if (data.slug !== undefined && data.slug.trim().length > 0) {
    slug = data.slug.trim();
    if (!isValidSlug(slug)) {
      throw new ServiceError(
        "اسلاگ فقط باید شامل حروف کوچک انگلیسی، اعداد و خط تیره باشد",
        "SLUG_INVALID",
      );
    }
    await assertSlugFree(slug, id);
  }

  const updated = await prisma.category.update({
    where: { id },
    data: {
      name: data.name,
      slug,
      parentId: data.parentId === undefined ? existing.parentId : data.parentId ?? null,
      icon: data.icon === undefined ? existing.icon : data.icon || null,
      imageFileId:
        data.image === undefined
          ? existing.imageFileId
          : data.image?.fileId ?? null,
      storageProvider: data.image?.storageProvider ?? existing.storageProvider,
      description:
        data.description === undefined ? existing.description : data.description || null,
      specTemplate: (data.specTemplate ?? existing.specTemplate) as Prisma.InputJsonValue,
      seo: (data.seo ?? existing.seo) as Prisma.InputJsonValue,
      sortOrder: data.sortOrder ?? existing.sortOrder,
      isActive: data.isActive ?? existing.isActive,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      parentId: true,
      icon: true,
      imageFileId: true,
      storageProvider: true,
      description: true,
      specTemplate: true,
      seo: true,
      sortOrder: true,
      isActive: true,
      deletedAt: true,
      createdAt: true,
      updatedAt: true,
      ...categoryCountSelect,
    },
  });

  const dto = toCategoryDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "categories",
    entityId: id,
    before: snapshot(existing),
    after: snapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

export type CategoryDeleteResult =
  | { ok: true }
  | { ok: false; code: "NOT_FOUND" }
  | { ok: false; code: "HAS_CHILDREN"; count: number }
  | { ok: false; code: "HAS_PRODUCTS"; count: number };

/** Soft delete (`deletedAt`). Blocked while children/products remain active. */
export async function softDeleteCategory(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<CategoryDeleteResult> {
  const prisma = getPrisma();
  const existing = await getCategory(id);
  if (!existing || existing.deletedAt) {
    return { ok: false, code: "NOT_FOUND" };
  }

  const [activeChildren, activeProducts] = await Promise.all([
    prisma.category.count({ where: { parentId: id, deletedAt: null } }),
    prisma.product.count({ where: { categoryId: id, deletedAt: null } }),
  ]);

  if (activeChildren > 0) {
    return { ok: false, code: "HAS_CHILDREN", count: activeChildren };
  }
  if (activeProducts > 0) {
    return { ok: false, code: "HAS_PRODUCTS", count: activeProducts };
  }

  await prisma.category.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "DELETE",
    module: "categories",
    entityId: id,
    before: snapshot(existing),
    ip: ctx.ip,
  });
  return { ok: true };
}

export async function restoreCategory(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<CategoryDto> {
  const prisma = getPrisma();
  const existing = await getCategory(id);
  if (!existing) throw new ServiceError("دسته‌بندی مورد نظر یافت نشد", "NOT_FOUND");
  if (!existing.deletedAt) return existing;

  // The slug may have been re-taken only if the DB constraint allowed it —
  // it does not (unique across all rows), so restore cannot collide.
  const updated = await prisma.category.update({
    where: { id },
    data: { deletedAt: null },
    select: {
      id: true,
      name: true,
      slug: true,
      parentId: true,
      icon: true,
      imageFileId: true,
      storageProvider: true,
      description: true,
      specTemplate: true,
      seo: true,
      sortOrder: true,
      isActive: true,
      deletedAt: true,
      createdAt: true,
      updatedAt: true,
      ...categoryCountSelect,
    },
  });

  const dto = toCategoryDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "RESTORE",
    module: "categories",
    entityId: id,
    after: snapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}
