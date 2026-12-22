/**
 * Public Storefront Catalog Data Service.
 *
 * Read-only catalog queries for the public storefront:
 *   - getPublicProducts(filters) — paginated, filtered, sorted product list
 *   - getPublicCategoryBySlug(slug) — category with parent/children breadcrumbs
 *   - getPublicBrandBySlug(slug) — brand detail
 *   - getPublicProductBySlug(slug) — full product detail incl. images, specs,
 *     contact channels for product_page, related products
 *
 * All dates ISO strings; prices in Toman (Int); images as storageProvider +
 * fileId only. Normalized Persian search via SQL `translate` (same approach
 * as src/services/db/products.ts).
 */
import { getPrisma } from "@/lib/prisma";
import { normalizePersianText, toEnglishDigits } from "@/lib/persian";
import { paginate, toPage, toPageSize } from "./types";

import { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// DTOs (JSON-serializable)
// ---------------------------------------------------------------------------

export interface PublicProductItem {
  id: string;
  name: string;
  slug: string;
  sku: string | null;
  price: number | null;
  compareAtPrice: number | null;
  showPrice: boolean;
  isAvailable: boolean;
  stock: number;
  brandName: string | null;
  categoryName: string | null;
  imageFileId: string | null;
  imageStorageProvider: string;
  discountPercent: number | null;
  customBadge: string | null;
}

export interface PublicProductList {
  items: PublicProductItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface PublicProductImage {
  id: string;
  fileId: string;
  storageProvider: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

export interface PublicCategory {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  parent: { id: string; name: string; slug: string } | null;
  children: PublicCategory[];
  imageFileId: string | null;
  storageProvider: string;
  description: string | null;
  seo: Record<string, unknown>;
  sortOrder: number;
  isActive: boolean;
}

export interface PublicBrand {
  id: string;
  name: string;
  slug: string;
  logoFileId: string | null;
  storageProvider: string;
  description: string | null;
  seo: Record<string, unknown>;
  sortOrder: number;
  isActive: boolean;
}

export interface PublicContactChannel {
  id: string;
  name: string;
  type: string;
  icon: string | null;
  color: string | null;
  link: string | null;
  phoneNumber: string | null;
  identifier: string | null;
  messageTemplate: string | null;
  sortOrder: number;
}

export interface PublicProductDetail {
  id: string;
  name: string;
  slug: string;
  sku: string | null;
  shortDescription: string | null;
  fullDescription: string | null;
  price: number | null;
  compareAtPrice: number | null;
  showPrice: boolean;
  isAvailable: boolean;
  stock: number;
  lowStockThreshold: number;
  pricingStatus: string;
  tags: string[];
  specs: Array<{ key: string; label: string; value: string; unit: string | null }>;
  /// Product inquiry settings: `customInquiry` toggle + `defaultMessage`
  /// (may contain {placeholders} resolved by `contact-template.ts`).
  contactSettings: { customInquiry: boolean; defaultMessage: string };
  customBadge: string | null;
  sortOrder: number;
  viewCount: number;
  category: PublicCategory | null;
  brand: PublicBrand | null;
  images: PublicProductImage[];
  contactChannels: PublicContactChannel[];
  seo: Record<string, unknown>;
  relatedProducts: PublicProductItem[];
}

export interface PublicProductsFilters {
  search?: string | null;
  categorySlug?: string | null;
  brandSlug?: string | null;
  inStockOnly?: boolean;
  minPrice?: number | null;
  maxPrice?: number | null;
  sort?: "newest" | "price_asc" | "price_desc" | "popular";
  page?: number | string;
  pageSize?: number | string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mediaFileId(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function toJsonObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function parseSpecValues(value: unknown): PublicProductDetail["specs"] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as Record<string, unknown>;
    if (
      typeof record.key !== "string" ||
      typeof record.label !== "string" ||
      typeof record.value !== "string" ||
      record.value.trim() === "بدون برند"
    ) {
      return [];
    }
    return [
      {
        key: record.key,
        label: record.label,
        value: record.value,
        unit: typeof record.unit === "string" ? record.unit : null,
      },
    ];
  });
}

/** Safely reads the `contactSettings Json` column on Product. */
function parseContactSettings(value: unknown): PublicProductDetail["contactSettings"] {
  const record =
    value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    customInquiry: typeof record.customInquiry === "boolean" ? record.customInquiry : false,
    defaultMessage: typeof record.defaultMessage === "string" ? record.defaultMessage : "",
  };
}

// ---------------------------------------------------------------------------
// Normalized Persian search (SQL side, same as products.ts)
// ---------------------------------------------------------------------------

const FOLD_SOURCE =
  "\u064A\u0649\u0643\u200C\u200D" +
  "\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9" +
  "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669";
const FOLD_TARGET =
  "\u06CC\u06CC\u06A9  " + "0123456789" + "0123456789";

function fold(expr: Prisma.Sql): Prisma.Sql {
  return Prisma.sql`translate(lower(${expr}), ${FOLD_SOURCE}, ${FOLD_TARGET})`;
}

function likePattern(term: string): string {
  const normalized = toEnglishDigits(normalizePersianText(term));
  const escaped = normalized.replace(/[\\%_]/g, (char) => `\\${char}`);
  return `%${escaped}%`;
}

async function matchProductIds(
  term: string | undefined,
): Promise<string[] | null> {
  const trimmed = term?.trim();
  if (!trimmed) return null;

  const ALIASES: Record<string, string[]> = {
    qcy: ["کیو سی وای", "کیوسیوای"],
    anker: ["انکر"],
    soundcore: ["ساندکور", "انکر"],
    xiaomi: ["شیائومی"],
    samsung: ["سامسونگ"],
    apple: ["اپل"],
    realme: ["ریلمی"],
    huawei: ["هواوی"],
    honor: ["آنر", "هانر"],
    airpod: ["ایرپاد"],
    airpods: ["ایرپاد"],
  };
  const terms = [trimmed, ...(ALIASES[trimmed.toLowerCase()] ?? [])];
  const patterns = terms.map(likePattern);
  const rows = await getPrisma().$queryRaw<Array<{ id: string }>>`
    SELECT p."id" FROM "Product" p
    LEFT JOIN "Brand" b ON b."id" = p."brandId"
    LEFT JOIN "Category" c ON c."id" = p."categoryId"
    WHERE p."deletedAt" IS NULL
      AND EXISTS (
        SELECT 1 FROM unnest(${patterns}::text[]) AS pat(pattern)
        WHERE ${fold(Prisma.sql`p."name"`)} ILIKE pat.pattern
          OR ${fold(Prisma.sql`p."slug"`)} ILIKE pat.pattern
          OR lower(p."sku") ILIKE pat.pattern
          OR ${fold(Prisma.sql`coalesce(b."name", '')`)} ILIKE pat.pattern
          OR lower(coalesce(b."slug", '')) ILIKE pat.pattern
          OR ${fold(Prisma.sql`coalesce(c."name", '')`)} ILIKE pat.pattern
          OR EXISTS (
            SELECT 1 FROM unnest(p."tags") AS t(tag)
            WHERE ${fold(Prisma.sql`t.tag`)} ILIKE pat.pattern
          )
      )
  `;
  return rows.map((row) => row.id);
}

// ---------------------------------------------------------------------------
// Public products list
// ---------------------------------------------------------------------------

export async function getPublicProducts(
  filters: PublicProductsFilters = {},
): Promise<PublicProductList> {
  const page = toPage(filters.page);
  const pageSize = toPageSize(filters.pageSize, 24, 100);

  const rawIds = await matchProductIds(filters.search ?? undefined);
  if (rawIds !== null && rawIds.length === 0) {
    return paginate([], 0, page, pageSize);
  }

  const and: Prisma.ProductWhereInput[] = [];
  if (rawIds) and.push({ id: { in: rawIds } });
  and.push({ deletedAt: null, status: "PUBLISHED" });

  if (filters.categorySlug) {
    and.push({
      category: { slug: filters.categorySlug, deletedAt: null, isActive: true },
    });
  }
  if (filters.brandSlug) {
    and.push({
      brand: { slug: filters.brandSlug, deletedAt: null, isActive: true },
    });
  }
  if (filters.inStockOnly) and.push({ isAvailable: true, stock: { gt: 0 } });
  if (filters.minPrice !== null && filters.minPrice !== undefined)
    and.push({ price: { gte: filters.minPrice } });
  if (filters.maxPrice !== null && filters.maxPrice !== undefined)
    and.push({ price: { lte: filters.maxPrice } });

  const orderBy: Prisma.ProductOrderByWithRelationInput[] =
    filters.sort === "price_asc"
      ? [{ price: { sort: "asc", nulls: "last" } }]
      : filters.sort === "price_desc"
        ? [{ price: { sort: "desc", nulls: "last" } }]
        : filters.sort === "popular"
          ? [{ viewCount: "desc" }]
          : [{ createdAt: "desc" }];

  const prisma = getPrisma();
  const [total, rows] = await Promise.all([
    prisma.product.count({ where: { AND: and } }),
    prisma.product.findMany({
      where: { AND: and },
      select: {
        id: true,
        name: true,
        slug: true,
        sku: true,
        price: true,
        compareAtPrice: true,
        showPrice: true,
        isAvailable: true,
        stock: true,
        customBadge: true,
        category: { select: { name: true } },
        brand: { select: { name: true } },
        images: {
          where: { isPrimary: true },
          take: 1,
          orderBy: { sortOrder: "asc" },
          select: { fileId: true, storageProvider: true },
        },
      },
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const items: PublicProductItem[] = rows.map((row) => {
    const price = row.price;
    const compareAtPrice = row.compareAtPrice;
    const discountPercent =
      price && compareAtPrice && compareAtPrice > price
        ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100)
        : null;

    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      sku: row.sku ?? null,
      price,
      compareAtPrice,
      showPrice: row.showPrice,
      isAvailable: row.isAvailable,
      stock: row.stock,
      brandName: row.brand && row.brand.name.trim() !== "بدون برند" ? row.brand.name : null,
      categoryName: row.category?.name ?? null,
      imageFileId: mediaFileId(row.images[0]?.fileId),
      imageStorageProvider: row.images[0]?.storageProvider ?? "telegram",
      discountPercent,
      customBadge: row.customBadge ?? null,
    };
  });

  return paginate(items, total, page, pageSize);
}

// ---------------------------------------------------------------------------
// Category by slug
// ---------------------------------------------------------------------------

export async function getPublicCategoryBySlug(
  slug: string,
): Promise<PublicCategory | null> {
  const prisma = getPrisma();

  const row = await prisma.category.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      parentId: true,
      imageFileId: true,
      storageProvider: true,
      description: true,
      seo: true,
      sortOrder: true,
      isActive: true,
      deletedAt: true,
      parent: {
        select: { id: true, name: true, slug: true },
      },
      children: {
        where: { deletedAt: null, isActive: true },
        select: {
          id: true,
          name: true,
          slug: true,
          imageFileId: true,
          storageProvider: true,
          sortOrder: true,
          isActive: true,
        },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      },
    },
  });

  if (!row || row.deletedAt || !row.isActive) return null;

  const parent = row.parent
    ? {
        id: row.parent.id,
        name: row.parent.name,
        slug: row.parent.slug,
      }
    : null;

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    parentId: row.parentId ?? null,
    parent,
    children: row.children.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      parentId: row.id,
      parent: null,
      children: [],
      imageFileId: c.imageFileId,
      storageProvider: c.storageProvider,
      description: null,
      seo: {},
      sortOrder: c.sortOrder,
      isActive: c.isActive,
    })),
    imageFileId: row.imageFileId,
    storageProvider: row.storageProvider,
    description: row.description ?? null,
    seo: toJsonObject(row.seo),
    sortOrder: row.sortOrder,
    isActive: row.isActive,
  };
}

// ---------------------------------------------------------------------------
// Brand by slug
// ---------------------------------------------------------------------------

export async function getPublicBrandBySlug(
  slug: string,
): Promise<PublicBrand | null> {
  const prisma = getPrisma();

  const row = await prisma.brand.findUnique({
    where: { slug },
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
    },
  });

  if (!row || row.deletedAt || !row.isActive) return null;

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    logoFileId: mediaFileId(row.logoFileId),
    storageProvider: row.storageProvider,
    description: row.description ?? null,
    seo: toJsonObject(row.seo),
    sortOrder: row.sortOrder,
    isActive: row.isActive,
  };
}

// ---------------------------------------------------------------------------
// Product by slug (full detail)
// ---------------------------------------------------------------------------

export async function getPublicProductBySlug(
  slug: string,
): Promise<PublicProductDetail | null> {
  const prisma = getPrisma();

  const row = await prisma.product.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      sku: true,
      shortDescription: true,
      fullDescription: true,
      price: true,
      compareAtPrice: true,
      showPrice: true,
      isAvailable: true,
      stock: true,
      lowStockThreshold: true,
      pricingStatus: true,
      status: true,
      tags: true,
      specs: true,
      contactSettings: true,
      customBadge: true,
      sortOrder: true,
      viewCount: true,
      seo: true,
      deletedAt: true,
      categoryId: true,
      category: {
        select: {
          id: true,
          name: true,
          slug: true,
          parentId: true,
          imageFileId: true,
          storageProvider: true,
          description: true,
          seo: true,
          sortOrder: true,
          isActive: true,
          parent: { select: { id: true, name: true, slug: true } },
          children: {
            where: { deletedAt: null, isActive: true },
            select: {
              id: true,
              name: true,
              slug: true,
              imageFileId: true,
              storageProvider: true,
              sortOrder: true,
              isActive: true,
            },
            orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
          },
        },
      },
      brand: {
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
        },
      },
      images: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          fileId: true,
          storageProvider: true,
          altText: true,
          sortOrder: true,
          isPrimary: true,
        },
      },
    },
  });

  // Public visibility = not trashed + PUBLISHED (same filter as the list page).
  // NOTE: `isAvailable` is intentionally NOT part of this check — an out-of-stock
  // product stays reachable (the list links it) and the detail page renders its
  // «ناموجود در انبار» badge; 404-ing here would break list → detail navigation.
  if (!row || row.deletedAt || row.status !== "PUBLISHED") return null;

  const category = row.category
    ? {
        id: row.category.id,
        name: row.category.name,
        slug: row.category.slug,
        parentId: row.category.parentId ?? null,
        parent: row.category.parent
          ? {
              id: row.category.parent.id,
              name: row.category.parent.name,
              slug: row.category.parent.slug,
            }
          : null,
        children: row.category.children.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          parentId: row.category.id,
          parent: null,
          children: [],
          imageFileId: c.imageFileId,
          storageProvider: c.storageProvider,
          description: null,
          seo: {},
          sortOrder: c.sortOrder,
          isActive: c.isActive,
        })),
        imageFileId: row.category.imageFileId,
        storageProvider: row.category.storageProvider,
        description: row.category.description ?? null,
        seo: toJsonObject(row.category.seo),
        sortOrder: row.category.sortOrder,
        isActive: row.category.isActive,
      }
    : null;

  const brand = row.brand && row.brand.name.trim() !== "بدون برند"
    ? {
        id: row.brand.id,
        name: row.brand.name,
        slug: row.brand.slug,
        logoFileId: mediaFileId(row.brand.logoFileId),
        storageProvider: row.brand.storageProvider,
        description: row.brand.description ?? null,
        seo: toJsonObject(row.brand.seo),
        sortOrder: row.brand.sortOrder,
        isActive: row.brand.isActive,
      }
    : null;

  // Contact channels enabled for product_page
  const contactChannels = await prisma.contactChannel.findMany({
    where: {
      isActive: true,
      displayLocations: { has: "product_page" },
    },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      type: true,
      icon: true,
      color: true,
      link: true,
      phoneNumber: true,
      identifier: true,
      messageTemplate: true,
      sortOrder: true,
    },
  });

  // Related products: same category, published, available, exclude self
  const relatedRows = await prisma.product.findMany({
    where: {
      id: { not: row.id },
      deletedAt: null,
      status: "PUBLISHED",
      isAvailable: true,
      categoryId: row.categoryId,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      sku: true,
      price: true,
      compareAtPrice: true,
      showPrice: true,
      isAvailable: true,
      stock: true,
      brand: { select: { name: true } },
      images: {
        where: { isPrimary: true },
        take: 1,
        orderBy: { sortOrder: "asc" },
        select: { fileId: true, storageProvider: true },
      },
      customBadge: true,
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    take: 4,
  });

  const relatedProducts: PublicProductItem[] = relatedRows.map((r) => {
    const price = r.price;
    const compareAtPrice = r.compareAtPrice;
    const discountPercent =
      price && compareAtPrice && compareAtPrice > price
        ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100)
        : null;

    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      sku: r.sku ?? null,
      price,
      compareAtPrice,
      showPrice: r.showPrice,
      isAvailable: r.isAvailable,
      stock: r.stock,
      brandName: r.brand && r.brand.name.trim() !== "بدون برند" ? r.brand.name : null,
      categoryName: null,
      imageFileId: mediaFileId(r.images[0]?.fileId),
      imageStorageProvider: r.images[0]?.storageProvider ?? "telegram",
      discountPercent,
      customBadge: r.customBadge ?? null,
    };
  });

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sku: row.sku ?? null,
    shortDescription: row.shortDescription ?? null,
    fullDescription: row.fullDescription ?? null,
    price: row.price,
    compareAtPrice: row.compareAtPrice,
    showPrice: row.showPrice,
    isAvailable: row.isAvailable,
    stock: row.stock,
    lowStockThreshold: row.lowStockThreshold,
    pricingStatus: row.pricingStatus,
    tags: row.tags,
    specs: parseSpecValues(row.specs),
    contactSettings: parseContactSettings(row.contactSettings),
    customBadge: row.customBadge ?? null,
    sortOrder: row.sortOrder,
    viewCount: row.viewCount,
    category,
    brand,
    images: row.images.map((image) => ({
      id: image.id,
      fileId: image.fileId,
      storageProvider: image.storageProvider,
      altText: image.altText,
      sortOrder: image.sortOrder,
      isPrimary: image.isPrimary,
    })),
    contactChannels: contactChannels.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      icon: c.icon,
      color: c.color,
      link: c.link,
      phoneNumber: c.phoneNumber,
      identifier: c.identifier,
      messageTemplate: c.messageTemplate,
      sortOrder: c.sortOrder,
    })),
    seo: toJsonObject(row.seo),
    relatedProducts,
  };
}
