/**
 * Trash & Recovery DB service (AGENTS.md §7 soft-delete recovery).
 *
 * Queries all soft-deleted (`deletedAt != null`) items across Product,
 * Category, Brand, Page, and Article. Supports restore, permanent delete,
 * and age-based purge. Every mutation logs to ActivityLog (module: "trash").
 */
import { getPrisma } from "@/lib/prisma";

import { logActivity } from "./activity";
import { paginate } from "./types";

import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type TrashEntityType = "product" | "category" | "brand" | "page" | "article";

export interface TrashItem {
  id: string;
  entityType: TrashEntityType;
  title: string;
  slug?: string | null;
  deletedAt: string | null;
  dependentsCount: number;
}

export interface TrashListResult {
  items: TrashItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ---------------------------------------------------------------------------
// Count dependents for a product (blocking permanent delete)
// ---------------------------------------------------------------------------

async function countProductDependents(prisma: ReturnType<typeof getPrisma>, id: string): Promise<number> {
  const [images, imes, movements, histories] = await Promise.all([
    prisma.productImage.count({ where: { productId: id } }),
    prisma.deviceImei.count({ where: { productId: id } }),
    prisma.inventoryMovement.count({ where: { productId: id } }),
    prisma.productHistory.count({ where: { productId: id } }),
  ]);
  return images + imes + movements + histories;
}

async function countCategoryDependents(prisma: ReturnType<typeof getPrisma>, id: string): Promise<number> {
  const [products, children] = await Promise.all([
    prisma.product.count({ where: { categoryId: id } }),
    prisma.category.count({ where: { parentId: id } }),
  ]);
  return products + children;
}

async function countBrandDependents(prisma: ReturnType<typeof getPrisma>, id: string): Promise<number> {
  return prisma.product.count({ where: { brandId: id } });
}

// ---------------------------------------------------------------------------
// Query all soft-deleted items
// ---------------------------------------------------------------------------

export async function listTrashItems(
  entityType?: TrashEntityType | null,
  page = 1,
  pageSize = 20,
): Promise<TrashListResult> {
  const prisma = getPrisma();
  const types: TrashEntityType[] = entityType ? [entityType] : ["product", "category", "brand", "page", "article"];

  const items: TrashItem[] = [];

  for (const t of types) {
    switch (t) {
      case "product": {
        const rows = await prisma.product.findMany({
          where: { deletedAt: { not: null } },
          select: { id: true, name: true, slug: true, deletedAt: true },
          orderBy: { deletedAt: "desc" },
          take: pageSize,
          skip: (page - 1) * pageSize,
        });
        for (const r of rows) {
          items.push({
            id: r.id,
            entityType: "product",
            title: r.name,
            slug: r.slug ?? null,
            deletedAt: r.deletedAt?.toISOString() ?? null,
            dependentsCount: await countProductDependents(prisma, r.id),
          });
        }
        break;
      }
      case "category": {
        const rows = await prisma.category.findMany({
          where: { deletedAt: { not: null } },
          select: { id: true, name: true, slug: true, deletedAt: true },
          orderBy: { deletedAt: "desc" },
          take: pageSize,
          skip: (page - 1) * pageSize,
        });
        for (const r of rows) {
          items.push({
            id: r.id,
            entityType: "category",
            title: r.name,
            slug: r.slug ?? null,
            deletedAt: r.deletedAt?.toISOString() ?? null,
            dependentsCount: await countCategoryDependents(prisma, r.id),
          });
        }
        break;
      }
      case "brand": {
        const rows = await prisma.brand.findMany({
          where: { deletedAt: { not: null } },
          select: { id: true, name: true, slug: true, deletedAt: true },
          orderBy: { deletedAt: "desc" },
          take: pageSize,
          skip: (page - 1) * pageSize,
        });
        for (const r of rows) {
          items.push({
            id: r.id,
            entityType: "brand",
            title: r.name,
            slug: r.slug ?? null,
            deletedAt: r.deletedAt?.toISOString() ?? null,
            dependentsCount: await countBrandDependents(prisma, r.id),
          });
        }
        break;
      }
      case "page": {
        const rows = await prisma.page.findMany({
          where: { deletedAt: { not: null } },
          select: { id: true, title: true, slug: true, deletedAt: true },
          orderBy: { deletedAt: "desc" },
          take: pageSize,
          skip: (page - 1) * pageSize,
        });
        for (const r of rows) {
          items.push({
            id: r.id,
            entityType: "page",
            title: r.title,
            slug: r.slug ?? null,
            deletedAt: r.deletedAt?.toISOString() ?? null,
            dependentsCount: 0,
          });
        }
        break;
      }
      case "article": {
        const rows = await prisma.article.findMany({
          where: { deletedAt: { not: null } },
          select: { id: true, title: true, slug: true, deletedAt: true },
          orderBy: { deletedAt: "desc" },
          take: pageSize,
          skip: (page - 1) * pageSize,
        });
        for (const r of rows) {
          items.push({
            id: r.id,
            entityType: "article",
            title: r.title,
            slug: r.slug ?? null,
            deletedAt: r.deletedAt?.toISOString() ?? null,
            dependentsCount: 0,
          });
        }
        break;
      }
    }
  }

  items.sort((a, b) => (b.deletedAt ?? "").localeCompare(a.deletedAt ?? ""));
  return paginate(items, items.length, page, pageSize);
}

// ---------------------------------------------------------------------------
// Restore a soft-deleted item
// ---------------------------------------------------------------------------

export async function restoreTrashItem(
  entityType: TrashEntityType,
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<TrashItem> {
  const prisma = getPrisma();

  let before: Record<string, unknown> | null = null;
  let result: TrashItem | null = null;

  switch (entityType) {
    case "product": {
      const existing = await prisma.product.findUnique({ where: { id } });
      if (!existing || !existing.deletedAt) {
        throw new Error("محصول مورد نظر در سطل زباله یافت نشد");
      }
      before = { deletedAt: existing.deletedAt?.toISOString() ?? null };
      const updated = await prisma.product.update({
        where: { id },
        data: { deletedAt: null },
      });
      result = {
        id: updated.id,
        entityType: "product",
        title: updated.name,
        slug: updated.slug ?? null,
        deletedAt: null,
        dependentsCount: 0,
      };
      break;
    }
    case "category": {
      const existing = await prisma.category.findUnique({ where: { id } });
      if (!existing || !existing.deletedAt) {
        throw new Error("دسته‌بندی مورد نظر در سطل زباله یافت نشد");
      }
      before = { deletedAt: existing.deletedAt?.toISOString() ?? null };
      const updated = await prisma.category.update({
        where: { id },
        data: { deletedAt: null },
      });
      result = {
        id: updated.id,
        entityType: "category",
        title: updated.name,
        slug: updated.slug ?? null,
        deletedAt: null,
        dependentsCount: 0,
      };
      break;
    }
    case "brand": {
      const existing = await prisma.brand.findUnique({ where: { id } });
      if (!existing || !existing.deletedAt) {
        throw new Error("برند مورد نظر در سطل زباله یافت نشد");
      }
      before = { deletedAt: existing.deletedAt?.toISOString() ?? null };
      const updated = await prisma.brand.update({
        where: { id },
        data: { deletedAt: null },
      });
      result = {
        id: updated.id,
        entityType: "brand",
        title: updated.name,
        slug: updated.slug ?? null,
        deletedAt: null,
        dependentsCount: 0,
      };
      break;
    }
    case "page": {
      const existing = await prisma.page.findUnique({ where: { id } });
      if (!existing || !existing.deletedAt) {
        throw new Error("صفحه مورد نظر در سطل زباله یافت نشد");
      }
      before = { deletedAt: existing.deletedAt?.toISOString() ?? null };
      const updated = await prisma.page.update({
        where: { id },
        data: { deletedAt: null },
      });
      result = {
        id: updated.id,
        entityType: "page",
        title: updated.title,
        slug: updated.slug ?? null,
        deletedAt: null,
        dependentsCount: 0,
      };
      break;
    }
    case "article": {
      const existing = await prisma.article.findUnique({ where: { id } });
      if (!existing || !existing.deletedAt) {
        throw new Error("مقاله مورد نظر در سطل زباله یافت نشد");
      }
      before = { deletedAt: existing.deletedAt?.toISOString() ?? null };
      const updated = await prisma.article.update({
        where: { id },
        data: { deletedAt: null },
      });
      result = {
        id: updated.id,
        entityType: "article",
        title: updated.title,
        slug: updated.slug ?? null,
        deletedAt: null,
        dependentsCount: 0,
      };
      break;
    }
  }

  if (!result) throw new Error("بازیابی ناموفق بود");

  await logActivity({
    adminId: ctx.adminId,
    action: "RESTORE",
    module: "trash",
    entityId: id,
    before,
    after: { deletedAt: null },
    ip: ctx.ip,
  });

  return result;
}

// ---------------------------------------------------------------------------
// Permanent delete (hard delete) with dependency safety
// ---------------------------------------------------------------------------

export async function permanentDeleteTrashItem(
  entityType: TrashEntityType,
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<{ ok: boolean }> {
  const prisma = getPrisma();

  let dependentsCount = 0;
  let before: Record<string, unknown> | null = null;

  switch (entityType) {
    case "product": {
      const existing = await prisma.product.findUnique({ where: { id } });
      if (!existing) throw new Error("محصول مورد نظر یافت نشد");
      dependentsCount = await countProductDependents(prisma, id);
      before = { id: existing.id, name: existing.name };
      break;
    }
    case "category": {
      const existing = await prisma.category.findUnique({ where: { id } });
      if (!existing) throw new Error("دسته‌بندی مورد نظر یافت نشد");
      dependentsCount = await countCategoryDependents(prisma, id);
      before = { id: existing.id, name: existing.name };
      break;
    }
    case "brand": {
      const existing = await prisma.brand.findUnique({ where: { id } });
      if (!existing) throw new Error("برند مورد نظر یافت نشد");
      dependentsCount = await countBrandDependents(prisma, id);
      before = { id: existing.id, name: existing.name };
      break;
    }
    case "page": {
      const existing = await prisma.page.findUnique({ where: { id }, select: { id: true, title: true } });
      if (!existing) throw new Error("صفحه مورد نظر یافت نشد");
      before = { id: existing.id, title: existing.title };
      break;
    }
    case "article": {
      const existing = await prisma.article.findUnique({ where: { id }, select: { id: true, title: true } });
      if (!existing) throw new Error("مقاله مورد نظر یافت نشد");
      before = { id: existing.id, title: existing.title };
      break;
    }
  }

  if (dependentsCount > 0) {
    throw new Error(
      `حذف دائم امکان‌پذیر نیست؛ ${dependentsCount} وابستگی blocking یافت شد`,
    );
  }

  switch (entityType) {
    case "product": await prisma.product.delete({ where: { id } }); break;
    case "category": await prisma.category.delete({ where: { id } }); break;
    case "brand": await prisma.brand.delete({ where: { id } }); break;
    case "page": await prisma.page.delete({ where: { id } }); break;
    case "article": await prisma.article.delete({ where: { id } }); break;
  }

  await logActivity({
    adminId: ctx.adminId,
    action: "DELETE",
    module: "trash",
    entityId: id,
    before,
    after: { permanentDelete: true },
    ip: ctx.ip,
  });

  return { ok: true };
}

// ---------------------------------------------------------------------------
// Purge old trash items older than N days
// ---------------------------------------------------------------------------

export async function purgeOldTrash(
  days: number,
  ctx: { adminId: string; ip?: string },
): Promise<{ purged: number; byType: Record<string, number> }> {
  const prisma = getPrisma();
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);

  const byType: Record<string, number> = {};
  let purged = 0;

  const types: TrashEntityType[] = ["product", "category", "brand", "page", "article"];

  for (const type of types) {
    let count = 0;
    let ids: string[] = [];

    switch (type) {
      case "product": {
        const rows = await prisma.product.findMany({
          where: { deletedAt: { lt: cutoff } },
          select: { id: true },
        });
        ids = rows.map((r) => r.id);
        count = rows.length;
        if (ids.length > 0) await prisma.product.deleteMany({ where: { id: { in: ids } } });
        break;
      }
      case "category": {
        const rows = await prisma.category.findMany({
          where: { deletedAt: { lt: cutoff } },
          select: { id: true },
        });
        ids = rows.map((r) => r.id);
        count = rows.length;
        if (ids.length > 0) await prisma.category.deleteMany({ where: { id: { in: ids } } });
        break;
      }
      case "brand": {
        const rows = await prisma.brand.findMany({
          where: { deletedAt: { lt: cutoff } },
          select: { id: true },
        });
        ids = rows.map((r) => r.id);
        count = rows.length;
        if (ids.length > 0) await prisma.brand.deleteMany({ where: { id: { in: ids } } });
        break;
      }
      case "page": {
        const rows = await prisma.page.findMany({
          where: { deletedAt: { lt: cutoff } },
          select: { id: true },
        });
        ids = rows.map((r) => r.id);
        count = rows.length;
        if (ids.length > 0) await prisma.page.deleteMany({ where: { id: { in: ids } } });
        break;
      }
      case "article": {
        const rows = await prisma.article.findMany({
          where: { deletedAt: { lt: cutoff } },
          select: { id: true },
        });
        ids = rows.map((r) => r.id);
        count = rows.length;
        if (ids.length > 0) await prisma.article.deleteMany({ where: { id: { in: ids } } });
        break;
      }
    }

    byType[type] = count;
    purged += count;
  }

  await logActivity({
    adminId: ctx.adminId,
    action: "DELETE",
    module: "trash",
    before: { purgeDays: days, byType },
    after: { purgedTotal: purged },
    ip: ctx.ip,
  });

  return { purged, byType };
}
