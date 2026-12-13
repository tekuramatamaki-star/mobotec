/**
 * Products DB service (module 2: advanced list + full CRUD + audit trail).
 *
 * Highlights:
 *  - Normalized Persian search (`translate` on the STORED value in SQL, so
 *    `ی/ی`, `ک/ک`, ZWNJ and Persian digits all match regardless of how the
 *    data was typed) — only `id`s come back raw; everything else is typed
 *    Prisma.
 *  - Filters: category, brand, status, availability, stock status; 6 sorts;
 *    offset pagination.
 *  - `ProductHistory` rows are written automatically whenever price, stock or
 *    a description changes (field-level old -> new).
 *  - Gallery (`ProductImage`) is synced on every save; exactly one primary.
 *  - Duplicate + bulk actions (publish/draft/trash...) with one ActivityLog.
 *  - Soft delete (`deletedAt`) with restore.
 */
import { z } from "zod";

import { getPrisma } from "@/lib/prisma";
import { normalizePersianText, toEnglishDigits, toPersianDigits } from "@/lib/persian";

import { logActivity } from "./activity";
import { ensureUniqueSlug, isValidSlug, slugify } from "./slug";
import {
  ServiceError,
  paginate,
  parseSeo,
  seoSchema,
  specValueSchema,
  toPage,
  toPageSize,
} from "./types";

import type {
  Paginated,
  SeoFields,
  SpecValue,
} from "./types";
import { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// DTOs (JSON-serializable — dates are ISO strings)
// ---------------------------------------------------------------------------

export type ProductStatusValue = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type PricingStatusValue = "REGULAR" | "SALE" | "CALL_FOR_PRICE" | "HIDDEN";

export interface ProductImageDto {
  id: string;
  fileId: string;
  storageProvider: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

export interface ProductListItem {
  id: string;
  name: string;
  slug: string;
  sku: string;
  price: number | null;
  compareAtPrice: number | null;
  showPrice: boolean;
  pricingStatus: PricingStatusValue;
  stock: number;
  lowStockThreshold: number;
  isAvailable: boolean;
  status: ProductStatusValue;
  isFeatured: boolean;
  isNew: boolean;
  showOnHome: boolean;
  isRecommended: boolean;
  customBadge: string | null;
  sortOrder: number;
  viewCount: number;
  categoryId: string;
  categoryName: string | null;
  brandId: string | null;
  brandName: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  primaryImage: { fileId: string; storageProvider: string; altText: string | null } | null;
  imageCount: number;
}

export interface ProductHistoryDto {
  id: string;
  field: string;
  oldValue: unknown;
  newValue: unknown;
  createdAt: string;
  adminUsername: string;
  adminRole: string;
}

export interface ProductDetailDto extends ProductListItem {
  shortDescription: string | null;
  fullDescription: string | null;
  tags: string[];
  specs: SpecValue[];
  contactSettings: { customInquiry: boolean; defaultMessage: string };
  seo: SeoFields;
  images: ProductImageDto[];
  history: ProductHistoryDto[];
}

// ---------------------------------------------------------------------------
// Input schema
// ---------------------------------------------------------------------------

export interface ProductImageInput {
  fileId: string;
  storageProvider?: string;
  altText?: string | null;
  isPrimary?: boolean;
}

export interface ProductInput {
  name: string;
  slug?: string;
  sku: string;
  categoryId: string;
  brandId?: string | null;
  shortDescription?: string | null;
  fullDescription?: string | null;
  tags?: string[];
  status?: ProductStatusValue;
  price?: number | null;
  compareAtPrice?: number | null;
  showPrice?: boolean;
  pricingStatus?: PricingStatusValue;
  stock?: number;
  lowStockThreshold?: number;
  isAvailable?: boolean;
  specs?: SpecValue[];
  images?: ProductImageInput[];
  isFeatured?: boolean;
  isNew?: boolean;
  showOnHome?: boolean;
  isRecommended?: boolean;
  customBadge?: string | null;
  sortOrder?: number;
  contactSettings?: { customInquiry?: boolean; defaultMessage?: string };
  seo?: SeoFields;
}

const statusSchema = z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]);
const pricingStatusSchema = z.enum(["REGULAR", "SALE", "CALL_FOR_PRICE", "HIDDEN"]);

const imageInputSchema = z.object({
  fileId: z.string().trim().min(1, "شناسه تصویر نامعتبر است").max(256),
  storageProvider: z.string().trim().max(32).optional(),
  altText: z.string().trim().max(255).nullable().optional(),
  isPrimary: z.boolean().optional(),
});

const contactSettingsSchema = z.object({
  customInquiry: z.boolean().default(false),
  defaultMessage: z.string().trim().max(2000).default(""),
});

// ---------------------------------------------------------------------------
// Input normalization (empty strings, Persian digits, thousand separators)
// ---------------------------------------------------------------------------
//
// The admin form / API clients may send `""` for "not set". Prisma must never
// receive `""` for nullable text columns or foreign keys (`brandId`), and the
// unique `sku` constraint treats `""` as a real value — so every optional
// string is coerced to `null` / `undefined` BEFORE validation.

/** `""` / whitespace-only -> `undefined` (field omitted instead of sent as `""`). */
function emptyToUndefined(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? undefined : value;
}

/** `""` / whitespace-only -> `null` (nullable columns/FKs must never get `""`). */
function emptyToNull(value: unknown): unknown {
  return typeof value === "string" && value.trim() === "" ? null : value;
}

/**
 * Accepts numbers and numeric strings written with Persian/Arabic digits
 * (`۰-۹`, `٠-٩`) or thousand separators (`,` `،` `٬` NBSP) and returns a real
 * number, so `NaN` can never reach Prisma. Unparseable non-empty input is
 * passed through untouched so zod rejects it with a field-specific message
 * instead of silently coercing garbage to `null`.
 */
function normalizeNumericInput(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const digitsOnly = toEnglishDigits(value).replace(/[\s,\u066C\u060C\u00A0]/g, "");
  if (digitsOnly === "") return null;
  const parsed = Number(digitsOnly);
  return Number.isNaN(parsed) ? value : parsed;
}

/** Drops empty/whitespace tags instead of failing the whole payload. */
function dropEmptyTags(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return value.filter((tag) => typeof tag === "string" && tag.trim() !== "");
}

/**
 * For NON-nullable ints (`stock`, `lowStockThreshold`, `sortOrder`): an empty
 * string means "not provided" -> `undefined`, so the Prisma default (or the
 * stored value on PATCH) applies instead of failing validation.
 */
function normalizeOptionalInt(value: unknown): unknown {
  const normalized = normalizeNumericInput(value);
  return normalized === null ? undefined : normalized;
}

// ---------------------------------------------------------------------------
// Persian issue messages (shared with POST /api/admin/products)
// ---------------------------------------------------------------------------

/** Structural view of a zod issue (zod v4 issue shape). */
export interface ZodIssueLike {
  code?: string;
  path: readonly PropertyKey[];
  message: string;
  expected?: string;
  minimum?: number | bigint;
  maximum?: number | bigint;
  origin?: string;
}

const FIELD_LABELS: Record<string, string> = {
  name: "نام محصول",
  slug: "اسلاگ",
  sku: "کد کالا (SKU)",
  categoryId: "دسته‌بندی",
  brandId: "برند",
  shortDescription: "توضیح کوتاه",
  fullDescription: "توضیح کامل",
  tags: "برچسب‌ها",
  status: "وضعیت",
  price: "قیمت",
  compareAtPrice: "قیمت مقایسه",
  showPrice: "نمایش قیمت",
  pricingStatus: "وضعیت قیمت‌گذاری",
  stock: "موجودی انبار",
  lowStockThreshold: "آستانه موجودی کم",
  isAvailable: "قابل خرید",
  specs: "مشخصات فنی",
  images: "تصاویر",
  isFeatured: "محصول ویژه",
  isNew: "محصول جدید",
  showOnHome: "نمایش در صفحه اصلی",
  isRecommended: "پیشنهاد شده",
  customBadge: "برچسب سفارشی",
  sortOrder: "ترتیب نمایش",
  contactSettings: "تنظیمات تماس",
  seo: "سئو",
};

function issueLabel(issue: ZodIssueLike): string {
  const [head, ...rest] = issue.path;
  const key = typeof head === "string" ? head : undefined;
  const label = (key && FIELD_LABELS[key]) || key || "اطلاعات واردشده";
  const index = rest.find((part) => typeof part === "number");
  return typeof index === "number"
    ? `${label} (ردیف ${toPersianDigits(index + 1)})`
    : label;
}

/**
 * Turns a zod issue into an actionable Persian message naming the field.
 *
 * Custom messages defined in this codebase are already Persian and are kept
 * verbatim; zod's default English messages are translated from the field
 * label. Shared by `parseInput` (service) and `POST /api/admin/products`.
 */
export function describeZodIssue(issue: ZodIssueLike): string {
  if (/[\u0600-\u06FF]/.test(issue.message)) return issue.message;

  const label = issueLabel(issue);
  switch (issue.code) {
    case "too_small":
      if (issue.origin === "string" && Number(issue.minimum) === 1) {
        return `«${label}» الزامی است`;
      }
      if (issue.origin === "string") {
        return `«${label}» باید حداقل ${toPersianDigits(Number(issue.minimum ?? 1))} کاراکتر باشد`;
      }
      return `«${label}» باید حداقل ${toPersianDigits(Number(issue.minimum ?? 0))} باشد`;
    case "too_big":
      if (issue.origin === "string") {
        return `«${label}» باید حداکثر ${toPersianDigits(Number(issue.maximum ?? 0))} کاراکتر باشد`;
      }
      return `«${label}» باید حداکثر ${toPersianDigits(Number(issue.maximum ?? 0))} باشد`;
    case "invalid_type":
      return issue.message.includes("undefined") || issue.message.includes("null")
        ? `«${label}» الزامی است`
        : `«${label}» نامعتبر است`;
    case "invalid_value":
      return `مقدار انتخاب‌شده برای «${label}» نامعتبر است`;
    case "invalid_format":
      return `قالب «${label}» نامعتبر است`;
    default:
      return `«${label}» نامعتبر است`;
  }
}

export const productInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "نام محصول الزامی است")
    .max(200, "نام محصول نباید بیش از ۲۰۰ کاراکتر باشد"),
  slug: z.preprocess(
    emptyToUndefined,
    z.string().trim().max(200, "اسلاگ نباید بیش از ۲۰۰ کاراکتر باشد").optional(),
  ),
  sku: z
    .string()
    .trim()
    .min(1, "کد کالا (SKU) الزامی است")
    .max(64, "کد کالا (SKU) نباید بیش از ۶۴ کاراکتر باشد"),
  categoryId: z.string().trim().min(1, "دسته‌بندی الزامی است"),
  brandId: z.preprocess(
    emptyToNull,
    z.string().trim().min(1, "برند انتخاب‌شده نامعتبر است").nullable().optional(),
  ),
  shortDescription: z.preprocess(
    emptyToNull,
    z.string().trim().max(500, "توضیح کوتاه نباید بیش از ۵۰۰ کاراکتر باشد").nullable().optional(),
  ),
  fullDescription: z.preprocess(
    emptyToNull,
    z.string().trim().max(20000, "توضیح کامل نباید بیش از ۲۰۰۰۰ کاراکتر باشد").nullable().optional(),
  ),
  tags: z.preprocess(
    dropEmptyTags,
    z.array(z.string().trim().min(1).max(40, "هر برچسب حداکثر ۴۰ کاراکتر است")).max(30).optional(),
  ),
  status: statusSchema.optional(),
  price: z.preprocess(
    normalizeNumericInput,
    z.number().int().min(0, "قیمت نمی‌تواند منفی باشد").nullable().optional(),
  ),
  compareAtPrice: z.preprocess(
    normalizeNumericInput,
    z.number().int().min(0, "قیمت مقایسه نمی‌تواند منفی باشد").nullable().optional(),
  ),
  showPrice: z.boolean().optional(),
  pricingStatus: pricingStatusSchema.optional(),
  stock: z.preprocess(
    normalizeOptionalInt,
    z.number().int().min(0, "موجودی انبار نمی‌تواند منفی باشد").optional(),
  ),
  lowStockThreshold: z.preprocess(
    normalizeOptionalInt,
    z.number().int().min(0, "آستانه موجودی کم نمی‌تواند منفی باشد").optional(),
  ),
  isAvailable: z.boolean().optional(),
  specs: z.array(specValueSchema).max(60).optional(),
  images: z.array(imageInputSchema).max(12).optional(),
  isFeatured: z.boolean().optional(),
  isNew: z.boolean().optional(),
  showOnHome: z.boolean().optional(),
  isRecommended: z.boolean().optional(),
  customBadge: z.preprocess(
    emptyToNull,
    z.string().trim().max(60, "برچسب سفارشی نباید بیش از ۶۰ کاراکتر باشد").nullable().optional(),
  ),
  sortOrder: z.preprocess(
    normalizeOptionalInt,
    z.number().int().min(0, "ترتیب نمایش نمی‌تواند منفی باشد").optional(),
  ),
  contactSettings: contactSettingsSchema.optional(),
  seo: seoSchema.optional(),
});

export type ParsedProductInput = z.infer<typeof productInputSchema>;

function parseInput(input: ProductInput): ParsedProductInput {
  const result = productInputSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new ServiceError(
      issue ? describeZodIssue(issue) : "اطلاعات واردشده نامعتبر است",
      "VALIDATION",
    );
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Normalized Persian search — SQL side (only ids are fetched raw)
// ---------------------------------------------------------------------------

/**
 * Characters folded on the STORED side before comparison:
 * Arabic Yeh/Alef Maksura -> Persian Yeh, Arabic Kaf -> Persian Kaf,
 * ZWNJ/ZWJ -> space, Persian + Arabic-Indic digits -> ASCII digits.
 * (The query itself is normalized by `normalizePersianText` + `toEnglishDigits`.)
 */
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

/**
 * Runs the SQL-level constraints (search term and/or low-stock) and returns
 * the matching product ids, or `null` when no raw constraint is needed.
 */
async function rawMatchIds(
  term: string | undefined,
  lowStock: boolean,
): Promise<string[] | null> {
  const clauses: Prisma.Sql[] = [];

  if (lowStock) {
    clauses.push(Prisma.sql`"stock" > 0 AND "stock" <= "lowStockThreshold"`);
  }

  const trimmed = term?.trim();
  if (trimmed) {
    const pattern = likePattern(trimmed);
    clauses.push(
      Prisma.sql`(${fold(Prisma.sql`"name"`)} ILIKE ${pattern}
        OR ${fold(Prisma.sql`"slug"`)} ILIKE ${pattern}
        OR lower("sku") ILIKE ${pattern}
        OR EXISTS (
          SELECT 1 FROM unnest("tags") AS t(tag)
          WHERE ${fold(Prisma.sql`t.tag`)} ILIKE ${pattern}
        ))`,
    );
  }

  if (clauses.length === 0) return null;

  const rows = await getPrisma().$queryRaw<Array<{ id: string }>>`
    SELECT "id" FROM "Product"
    WHERE "deletedAt" IS NULL
      AND ${Prisma.join(clauses, " AND ")}
  `;
  return rows.map((row) => row.id);
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

export const PRODUCT_SORTS = {
  newest: [{ createdAt: "desc" }],
  oldest: [{ createdAt: "asc" }],
  priceAsc: [{ price: { sort: "asc", nulls: "last" } }],
  priceDesc: [{ price: { sort: "desc", nulls: "last" } }],
  nameAsc: [{ name: "asc" }],
  stockAsc: [{ stock: "asc" }],
} satisfies Record<string, Prisma.ProductOrderByWithRelationInput[]>;

export type ProductSortKey = keyof typeof PRODUCT_SORTS;

export interface ListProductsParams {
  search?: string;
  categoryId?: string;
  brandId?: string;
  status?: ProductStatusValue;
  /** `true` = only available, `false` = only unavailable. */
  isAvailable?: boolean;
  /** `in` = stock > 0, `out` = stock = 0, `low` = 0 < stock <= threshold. */
  stock?: "in" | "out" | "low";
  sort?: ProductSortKey;
  /** Page/page size accept query-string values (NaN-safe via `toPage`). */
  page?: number | string;
  pageSize?: number | string;
  /** Trash view: `true` = only soft-deleted, `false` (default) = only live. */
  onlyDeleted?: boolean;
}

export async function listProducts(
  params: ListProductsParams = {},
): Promise<Paginated<ProductListItem>> {
  const page = toPage(params.page);
  const pageSize = toPageSize(params.pageSize, 20, 100);
  const orderBy =
    PRODUCT_SORTS[params.sort ?? "newest"] ?? PRODUCT_SORTS.newest;

  // SQL-level constraints first (search normalizes stored text; low stock
  // compares two columns, which Prisma `where` cannot express).
  const rawIds = await rawMatchIds(params.search, params.stock === "low");
  if (rawIds !== null && rawIds.length === 0) {
    return paginate([], 0, page, pageSize);
  }

  const and: Prisma.ProductWhereInput[] = [];
  if (rawIds) and.push({ id: { in: rawIds } });
  if (params.onlyDeleted) and.push({ deletedAt: { not: null } });
  else and.push({ deletedAt: null });
  if (params.categoryId) and.push({ categoryId: params.categoryId });
  if (params.brandId) and.push({ brandId: params.brandId });
  if (params.status) and.push({ status: params.status });
  if (params.isAvailable !== undefined) and.push({ isAvailable: params.isAvailable });
  if (params.stock === "in") and.push({ stock: { gt: 0 } });
  if (params.stock === "out") and.push({ stock: 0 });

  const where: Prisma.ProductWhereInput = { AND: and };
  const prisma = getPrisma();

  const [total, rows] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      select: {
        id: true,
        name: true,
        slug: true,
        sku: true,
        price: true,
        compareAtPrice: true,
        showPrice: true,
        pricingStatus: true,
        stock: true,
        lowStockThreshold: true,
        isAvailable: true,
        status: true,
        isFeatured: true,
        isNew: true,
        showOnHome: true,
        isRecommended: true,
        customBadge: true,
        sortOrder: true,
        viewCount: true,
        categoryId: true,
        brandId: true,
        deletedAt: true,
        createdAt: true,
        updatedAt: true,
        category: { select: { name: true } },
        brand: { select: { name: true } },
        images: {
          where: { isPrimary: true },
          take: 1,
          select: { fileId: true, storageProvider: true, altText: true },
        },
        _count: { select: { images: true } },
      },
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const items: ProductListItem[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    sku: row.sku,
    price: row.price,
    compareAtPrice: row.compareAtPrice,
    showPrice: row.showPrice,
    pricingStatus: row.pricingStatus,
    stock: row.stock,
    lowStockThreshold: row.lowStockThreshold,
    isAvailable: row.isAvailable,
    status: row.status,
    isFeatured: row.isFeatured,
    isNew: row.isNew,
    showOnHome: row.showOnHome,
    isRecommended: row.isRecommended,
    customBadge: row.customBadge,
    sortOrder: row.sortOrder,
    viewCount: row.viewCount,
    categoryId: row.categoryId,
    categoryName: row.category?.name ?? null,
    brandId: row.brandId,
    brandName: row.brand?.name ?? null,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    primaryImage: row.images[0]
      ? {
          fileId: row.images[0].fileId,
          storageProvider: row.images[0].storageProvider,
          altText: row.images[0].altText,
        }
      : null,
    imageCount: row._count.images,
  }));

  return paginate(items, total, page, pageSize);
}

// ---------------------------------------------------------------------------
// Detail
// ---------------------------------------------------------------------------

function parseContactSettings(value: unknown): {
  customInquiry: boolean;
  defaultMessage: string;
} {
  const parsed = contactSettingsSchema.safeParse(value ?? {});
  return parsed.success
    ? parsed.data
    : { customInquiry: false, defaultMessage: "" };
}

function parseSpecValues(value: unknown): SpecValue[] {
  // Deliberately lax on READ: stored JSON must never make the edit form lose
  // data just because one entry is longer than the write-side limits.
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as Record<string, unknown>;
    if (
      typeof record.key !== "string" ||
      typeof record.label !== "string" ||
      typeof record.value !== "string"
    ) {
      return [];
    }
    return [
      {
        key: record.key,
        label: record.label,
        value: record.value,
        unit: typeof record.unit === "string" ? record.unit : undefined,
      },
    ];
  });
}

export async function getProduct(id: string): Promise<ProductDetailDto | null> {
  const row = await getPrisma().product.findUnique({
    where: { id },
    include: {
      category: { select: { name: true } },
      brand: { select: { name: true } },
      images: { orderBy: { sortOrder: "asc" } },
      history: {
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { admin: { select: { username: true, role: true } } },
      },
    },
  });
  if (!row) return null;

  const primary =
    row.images.find((image) => image.isPrimary) ?? row.images[0] ?? null;

  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sku: row.sku,
    price: row.price,
    compareAtPrice: row.compareAtPrice,
    showPrice: row.showPrice,
    pricingStatus: row.pricingStatus,
    stock: row.stock,
    lowStockThreshold: row.lowStockThreshold,
    isAvailable: row.isAvailable,
    status: row.status,
    isFeatured: row.isFeatured,
    isNew: row.isNew,
    showOnHome: row.showOnHome,
    isRecommended: row.isRecommended,
    customBadge: row.customBadge,
    sortOrder: row.sortOrder,
    viewCount: row.viewCount,
    categoryId: row.categoryId,
    categoryName: row.category?.name ?? null,
    brandId: row.brandId,
    brandName: row.brand?.name ?? null,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    primaryImage: primary
      ? {
          fileId: primary.fileId,
          storageProvider: primary.storageProvider,
          altText: primary.altText,
        }
      : null,
    imageCount: row.images.length,
    shortDescription: row.shortDescription,
    fullDescription: row.fullDescription,
    tags: row.tags,
    specs: parseSpecValues(row.specs),
    contactSettings: parseContactSettings(row.contactSettings),
    seo: parseSeo(row.seo),
    images: row.images.map((image) => ({
      id: image.id,
      fileId: image.fileId,
      storageProvider: image.storageProvider,
      altText: image.altText,
      sortOrder: image.sortOrder,
      isPrimary: image.isPrimary,
    })),
    history: row.history.map((entry) => ({
      id: entry.id,
      field: entry.field,
      oldValue: entry.oldValue,
      newValue: entry.newValue,
      createdAt: entry.createdAt.toISOString(),
      adminUsername: entry.admin.username,
      adminRole: entry.admin.role,
    })),
  };
}

// ---------------------------------------------------------------------------
// Shared validation helpers
// ---------------------------------------------------------------------------

async function assertCategory(categoryId: string): Promise<void> {
  const category = await getPrisma().category.findUnique({
    where: { id: categoryId },
    select: { deletedAt: true },
  });
  if (!category || category.deletedAt) {
    throw new ServiceError("دسته‌بندی انتخاب‌شده یافت نشد", "CATEGORY_NOT_FOUND");
  }
}

async function assertBrand(brandId: string | null | undefined): Promise<void> {
  if (!brandId) return;
  const brand = await getPrisma().brand.findUnique({
    where: { id: brandId },
    select: { deletedAt: true },
  });
  if (!brand || brand.deletedAt) {
    throw new ServiceError("برند انتخاب‌شده یافت نشد", "BRAND_NOT_FOUND");
  }
}

async function assertSkuFree(sku: string, excludeId?: string): Promise<void> {
  const clash = await getPrisma().product.findFirst({
    where: { sku, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true },
  });
  if (clash) {
    throw new ServiceError(`کد کالا (SKU) «${sku}» قبلاً استفاده شده است`, "SKU_TAKEN");
  }
}

/**
 * Resolves the slug for a create/update.
 *
 * CREATE (`excludeId === undefined`) never fails because of the slug:
 *  - an empty/invalid (e.g. Persian, uppercase, spaced) slug is slugified and
 *    falls back to the product name, then made unique (`-2`, `-3`, ...);
 *  - a colliding slug (including soft-deleted rows — the `@unique` constraint
 *    applies to them too) gets a unique suffix instead of throwing.
 *
 * UPDATE (`excludeId` set) keeps the strict behaviour: a caller that
 * explicitly sends a slug taken by ANOTHER product (or an invalid one) gets a
 * clear Persian error instead of being silently redirected to a different URL.
 */
async function resolveSlug(name: string, provided: string | undefined, excludeId?: string): Promise<string> {
  const isTaken = async (candidate: string): Promise<boolean> =>
    Boolean(
      await getPrisma().product.findFirst({
        where: {
          slug: candidate,
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
        select: { id: true },
      }),
    );

  const preferred = provided?.trim();
  if (preferred) {
    if (isValidSlug(preferred)) {
      if (!(await isTaken(preferred))) return preferred;
      if (excludeId !== undefined) {
        throw new ServiceError(`اسلاگ «${preferred}» قبلاً استفاده شده است`, "SLUG_TAKEN");
      }
      // Create: derive `preferred-2`, `preferred-3`, ... instead of failing.
      return ensureUniqueSlug(preferred, "product", isTaken);
    }
    if (excludeId !== undefined) {
      throw new ServiceError(
        "اسلاگ فقط باید شامل حروف کوچک انگلیسی، اعداد و خط تیره باشد",
        "SLUG_INVALID",
      );
    }
    // Create with an invalid slug (Persian, uppercase, spaces, ...): derive a
    // clean slug from it; when nothing latin survives, fall back to the name.
    const derived = slugify(preferred);
    if (derived) return ensureUniqueSlug(derived, "product", isTaken);
  }
  // Regenerate from the name — `excludeId` MUST be honoured here too, otherwise
  // a PATCH that omits `slug` would "clash" with the product's own row and
  // silently rename the URL (breaking every shared link to it).
  return ensureUniqueSlug(slugify(name), "product", isTaken);
}

interface NormalizedImage {
  fileId: string;
  storageProvider: string;
  altText: string | null;
  sortOrder: number;
  isPrimary: boolean;
}

/** Dedupes by fileId, assigns sortOrder = index, enforces ONE primary. */
function normalizeImages(images: ProductImageInput[]): NormalizedImage[] {
  const seen = new Set<string>();
  const unique = images.filter((image) => {
    if (seen.has(image.fileId)) return false;
    seen.add(image.fileId);
    return true;
  });

  const primaryIndex = Math.max(
    0,
    unique.findIndex((image) => image.isPrimary),
  );

  return unique.map((image, index) => ({
    fileId: image.fileId,
    storageProvider: image.storageProvider ?? "telegram",
    altText: image.altText?.trim() || null,
    sortOrder: index,
    isPrimary: index === primaryIndex,
  }));
}

function productSnapshot(row: {
  name: string;
  slug: string;
  sku: string;
  status: string;
  price: number | null;
  stock: number;
  categoryId: string;
  brandId: string | null;
}): Record<string, unknown> {
  return {
    name: row.name,
    slug: row.slug,
    sku: row.sku,
    status: row.status,
    price: row.price,
    stock: row.stock,
    categoryId: row.categoryId,
    brandId: row.brandId,
  };
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

/**
 * Extracts the column names of a `P2002` unique-constraint violation, or
 * `null` when the error is not a unique violation. Used to turn a race
 * condition into a clear Persian message (or a one-shot slug retry) instead
 * of a raw driver error.
 */
function uniqueViolationTarget(error: unknown): string[] | null {
  if (typeof error !== "object" || error === null) return null;
  const candidate = error as { code?: unknown; meta?: { target?: unknown } };
  if (candidate.code !== "P2002") return null;
  const target = candidate.meta?.target;
  if (typeof target === "string") return [target];
  if (Array.isArray(target)) {
    return target.filter((entry): entry is string => typeof entry === "string");
  }
  return []; // P2002 with unknown target — treat as a slug collision.
}

export async function createProduct(
  input: ProductInput,
  ctx: { adminId: string; ip?: string },
): Promise<ProductDetailDto> {
  const data = parseInput(input);
  await assertCategory(data.categoryId);
  await assertBrand(data.brandId);
  await assertSkuFree(data.sku);
  const slug = await resolveSlug(data.name, data.slug);
  const images = normalizeImages(data.images ?? []);

  const runCreate = (finalSlug: string) =>
    getPrisma().product.create({
      data: {
        name: data.name,
        slug: finalSlug,
        sku: data.sku,
        shortDescription: data.shortDescription || null,
        fullDescription: data.fullDescription || null,
        price: data.price ?? null,
        compareAtPrice: data.compareAtPrice ?? null,
        showPrice: data.showPrice ?? true,
        isAvailable: data.isAvailable ?? true,
        pricingStatus: data.pricingStatus ?? "REGULAR",
        stock: data.stock ?? 0,
        lowStockThreshold: data.lowStockThreshold ?? 5,
        specs: (data.specs ?? []) as Prisma.InputJsonValue,
        tags: data.tags ?? [],
        // New products default to PUBLISHED so they show up immediately in the
        // storefront and admin list; DRAFT only when explicitly selected.
        status: data.status ?? "PUBLISHED",
        isFeatured: data.isFeatured ?? false,
        isNew: data.isNew ?? false,
        showOnHome: data.showOnHome ?? false,
        isRecommended: data.isRecommended ?? false,
        customBadge: data.customBadge || null,
        sortOrder: data.sortOrder ?? 0,
        contactSettings: (data.contactSettings ?? {
          customInquiry: false,
          defaultMessage: "",
        }) as Prisma.InputJsonValue,
        seo: (data.seo ?? {}) as Prisma.InputJsonValue,
        categoryId: data.categoryId,
        brandId: data.brandId ?? null,
        images: {
          create: images.map((image) => ({
            storageProvider: image.storageProvider,
            fileId: image.fileId,
            altText: image.altText,
            sortOrder: image.sortOrder,
            isPrimary: image.isPrimary,
          })),
        },
      },
    });

  let created: Awaited<ReturnType<typeof runCreate>>;
  try {
    created = await runCreate(slug);
  } catch (error) {
    const target = uniqueViolationTarget(error);
    if (target && target.includes("sku")) {
      // Lost a race against a concurrent create — same clear message as
      // `assertSkuFree`, never a raw P2002.
      throw new ServiceError(`کد کالا (SKU) «${data.sku}» قبلاً استفاده شده است`, "SKU_TAKEN");
    }
    if (!target) throw error;
    // Slug collision (e.g. a concurrent create won the race, or a soft-deleted
    // row slipped between the pre-check and the INSERT): derive a fresh unique
    // slug and retry exactly once — a duplicate slug must never fail a create.
    const fallbackSlug = await ensureUniqueSlug(slug, "product", async (candidate) =>
      Boolean(
        await getPrisma().product.findFirst({
          where: { slug: candidate },
          select: { id: true },
        }),
      ),
    );
    created = await runCreate(fallbackSlug);
  }

  await logActivity({
    adminId: ctx.adminId,
    action: "CREATE",
    module: "products",
    entityId: created.id,
    after: productSnapshot(created),
    ip: ctx.ip,
  });

  const detail = await getProduct(created.id);
  if (!detail) throw new ServiceError("خطا در خواندن محصول ایجادشده", "NOT_FOUND");
  return detail;
}

// ---------------------------------------------------------------------------
// Update (with automatic ProductHistory)
// ---------------------------------------------------------------------------

interface HistoryChange {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

function jsonOrDbNull(value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull {
  if (value === null || value === undefined) return Prisma.DbNull;
  return value as Prisma.InputJsonValue;
}

function diffHistory(
  existing: {
    price: number | null;
    stock: number;
    shortDescription: string | null;
    fullDescription: string | null;
  },
  data: ParsedProductInput,
): HistoryChange[] {
  const changes: HistoryChange[] = [];

  const nextPrice = data.price !== undefined ? data.price : existing.price;
  if (nextPrice !== existing.price) {
    changes.push({ field: "price", oldValue: existing.price, newValue: nextPrice });
  }

  const nextStock = data.stock !== undefined ? data.stock : existing.stock;
  if (nextStock !== existing.stock) {
    changes.push({ field: "stock", oldValue: existing.stock, newValue: nextStock });
  }

  const nextShort =
    data.shortDescription !== undefined
      ? data.shortDescription || null
      : existing.shortDescription;
  if (nextShort !== existing.shortDescription) {
    changes.push({
      field: "shortDescription",
      oldValue: existing.shortDescription,
      newValue: nextShort,
    });
  }

  const nextFull =
    data.fullDescription !== undefined
      ? data.fullDescription || null
      : existing.fullDescription;
  if (nextFull !== existing.fullDescription) {
    changes.push({
      field: "fullDescription",
      oldValue: existing.fullDescription,
      newValue: nextFull,
    });
  }

  return changes;
}

async function syncImages(
  tx: Prisma.TransactionClient,
  productId: string,
  existing: ProductImageDto[],
  incoming: NormalizedImage[],
): Promise<void> {
  const keep = new Set(incoming.map((image) => image.fileId));

  // Remove images that are no longer selected.
  const removeIds = existing
    .filter((image) => !keep.has(image.fileId))
    .map((image) => image.id);
  if (removeIds.length > 0) {
    await tx.productImage.deleteMany({ where: { id: { in: removeIds } } });
  }

  const byFileId = new Map(existing.map((image) => [image.fileId, image]));
  for (const image of incoming) {
    const current = byFileId.get(image.fileId);
    if (current) {
      if (
        current.altText !== image.altText ||
        current.sortOrder !== image.sortOrder ||
        current.isPrimary !== image.isPrimary
      ) {
        await tx.productImage.update({
          where: { id: current.id },
          data: {
            altText: image.altText,
            sortOrder: image.sortOrder,
            isPrimary: image.isPrimary,
          },
        });
      }
    } else {
      await tx.productImage.create({
        data: {
          productId,
          storageProvider: image.storageProvider,
          fileId: image.fileId,
          altText: image.altText,
          sortOrder: image.sortOrder,
          isPrimary: image.isPrimary,
        },
      });
    }
  }
}

export async function updateProduct(
  id: string,
  input: ProductInput,
  ctx: { adminId: string; ip?: string },
): Promise<ProductDetailDto> {
  const prisma = getPrisma();
  const existing = await prisma.product.findUnique({
    where: { id },
    include: { images: true },
  });
  if (!existing) throw new ServiceError("محصول مورد نظر یافت نشد", "NOT_FOUND");
  if (existing.deletedAt) {
    throw new ServiceError(
      "محصول در سطل زباله است؛ ابتدا آن را بازیابی کنید",
      "SOFT_DELETED",
    );
  }

  // PATCH semantics: partial input is merged onto the existing row *before*
  // validation, so `name`/`sku`/`categoryId` are only enforced when actually
  // sent (a partial body like `{ isAvailable: false }` must not 500).
  // `??` (not spread order) fills the gaps — zod emits absent optional keys as
  // `undefined`, which would otherwise clobber the fallbacks.
  const existingContact = (existing.contactSettings ?? {}) as unknown as {
    customInquiry?: boolean;
    defaultMessage?: string;
  };
  const existingSeo = parseSeo(existing.seo);
  const data = parseInput({
    ...input,
    name: input.name ?? existing.name,
    sku: input.sku ?? existing.sku,
    categoryId: input.categoryId ?? existing.categoryId,
    // Nested objects are replaced wholesale by `?? existing.x` below, so merge
    // their *omitted* keys onto the stored value first — otherwise zod
    // `.default()`s (contactSettings) or a partial body (seo) would reset
    // fields the caller never sent.
    ...(input.contactSettings === undefined
      ? {}
      : {
          contactSettings: {
            customInquiry: input.contactSettings.customInquiry ?? existingContact.customInquiry ?? false,
            defaultMessage: input.contactSettings.defaultMessage ?? existingContact.defaultMessage ?? "",
          },
        }),
    ...(input.seo === undefined
      ? {}
      : {
          seo: {
            title: input.seo.title ?? existingSeo.title,
            description: input.seo.description ?? existingSeo.description,
          },
        }),
  });
  await assertCategory(data.categoryId);
  await assertBrand(data.brandId);
  await assertSkuFree(data.sku, id);
  // PATCH must NEVER regenerate the slug: it is only rewritten when the caller
  // explicitly sends a non-empty `slug`. Omitting it (e.g. `{ name }` only)
  // keeps `existing.slug`, even when the name changes — regenerating would
  // silently break every shared link to the product (404).
  const slug =
    data.slug !== undefined && data.slug.length > 0
      ? await resolveSlug(data.name, data.slug, id)
      : existing.slug;

  const changes = diffHistory(existing, data);
  const incomingImages =
    data.images === undefined ? undefined : normalizeImages(data.images);

  await prisma.$transaction(async (tx) => {
    await tx.product.update({
      where: { id },
      data: {
        name: data.name,
        slug,
        sku: data.sku,
        shortDescription:
          data.shortDescription === undefined
            ? existing.shortDescription
            : data.shortDescription || null,
        fullDescription:
          data.fullDescription === undefined
            ? existing.fullDescription
            : data.fullDescription || null,
        price: data.price === undefined ? existing.price : data.price,
        compareAtPrice:
          data.compareAtPrice === undefined
            ? existing.compareAtPrice
            : data.compareAtPrice,
        showPrice: data.showPrice ?? existing.showPrice,
        isAvailable: data.isAvailable ?? existing.isAvailable,
        pricingStatus: data.pricingStatus ?? existing.pricingStatus,
        stock: data.stock ?? existing.stock,
        lowStockThreshold: data.lowStockThreshold ?? existing.lowStockThreshold,
        specs: (data.specs ?? (existing.specs as unknown)) as Prisma.InputJsonValue,
        tags: data.tags ?? existing.tags,
        status: data.status ?? existing.status,
        isFeatured: data.isFeatured ?? existing.isFeatured,
        isNew: data.isNew ?? existing.isNew,
        showOnHome: data.showOnHome ?? existing.showOnHome,
        isRecommended: data.isRecommended ?? existing.isRecommended,
        customBadge:
          data.customBadge === undefined ? existing.customBadge : data.customBadge || null,
        sortOrder: data.sortOrder ?? existing.sortOrder,
        contactSettings: (data.contactSettings ??
          (existing.contactSettings as unknown)) as Prisma.InputJsonValue,
        seo: (data.seo ?? (existing.seo as unknown)) as Prisma.InputJsonValue,
        categoryId: data.categoryId,
        brandId: data.brandId === undefined ? existing.brandId : data.brandId ?? null,
      },
    });

    if (changes.length > 0) {
      await tx.productHistory.createMany({
        data: changes.map((change) => ({
          productId: id,
          adminId: ctx.adminId,
          field: change.field,
          oldValue: jsonOrDbNull(change.oldValue),
          newValue: jsonOrDbNull(change.newValue),
        })),
      });
    }

    if (incomingImages) {
      const existingDtos: ProductImageDto[] = existing.images.map((image) => ({
        id: image.id,
        fileId: image.fileId,
        storageProvider: image.storageProvider,
        altText: image.altText,
        sortOrder: image.sortOrder,
        isPrimary: image.isPrimary,
      }));
      await syncImages(tx, id, existingDtos, incomingImages);
    }
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "products",
    entityId: id,
    before: productSnapshot(existing),
    after: productSnapshot({
      name: data.name,
      slug,
      sku: data.sku,
      status: data.status ?? existing.status,
      price: data.price === undefined ? existing.price : data.price,
      stock: data.stock ?? existing.stock,
      categoryId: data.categoryId,
      brandId: data.brandId === undefined ? existing.brandId : data.brandId ?? null,
    }),
    ip: ctx.ip,
  });

  const detail = await getProduct(id);
  if (!detail) throw new ServiceError("خطا در خواندن محصول", "NOT_FOUND");
  return detail;
}

// ---------------------------------------------------------------------------
// Duplicate
// ---------------------------------------------------------------------------

async function uniqueSku(base: string): Promise<string> {
  const taken = async (sku: string) =>
    Boolean(
      await getPrisma().product.findFirst({
        where: { sku },
        select: { id: true },
      }),
    );

  if (!(await taken(base))) return base;
  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!(await taken(candidate))) return candidate;
  }
  throw new ServiceError("ایجاد کد کالای یکتا ناموفق بود", "SKU_TAKEN");
}

/** Copies a product as a new DRAFT (same gallery fileIds, fresh ids). */
export async function duplicateProduct(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<ProductDetailDto> {
  const source = await getProduct(id);
  if (!source) throw new ServiceError("محصول مورد نظر یافت نشد", "NOT_FOUND");

  const name = `${source.name} (کپی)`.slice(0, 200);
  const slug = await ensureUniqueSlug(slugify(name), "product", async (candidate) =>
    Boolean(
      await getPrisma().product.findFirst({
        where: { slug: candidate },
        select: { id: true },
      }),
    ),
  );
  const sku = await uniqueSku(`${source.sku}-COPY`);

  const created = await getPrisma().product.create({
    data: {
      name,
      slug,
      sku,
      shortDescription: source.shortDescription,
      fullDescription: source.fullDescription,
      price: source.price,
      compareAtPrice: source.compareAtPrice,
      showPrice: source.showPrice,
      isAvailable: source.isAvailable,
      pricingStatus: source.pricingStatus,
      stock: source.stock,
      lowStockThreshold: source.lowStockThreshold,
      specs: source.specs as unknown as Prisma.InputJsonValue,
      tags: source.tags,
      // Copies always start as drafts so nothing goes live by accident.
      status: "DRAFT",
      isFeatured: false,
      isNew: false,
      showOnHome: false,
      isRecommended: false,
      customBadge: source.customBadge,
      sortOrder: source.sortOrder,
      viewCount: 0,
      contactSettings: source.contactSettings as unknown as Prisma.InputJsonValue,
      seo: source.seo as unknown as Prisma.InputJsonValue,
      categoryId: source.categoryId,
      brandId: source.brandId,
      images: {
        create: source.images.map((image) => ({
          storageProvider: image.storageProvider,
          fileId: image.fileId,
          altText: image.altText,
          sortOrder: image.sortOrder,
          isPrimary: image.isPrimary,
        })),
      },
    },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "DUPLICATE",
    module: "products",
    entityId: created.id,
    after: { sourceId: source.id, name: created.name, sku: created.sku },
    ip: ctx.ip,
  });

  const detail = await getProduct(created.id);
  if (!detail) throw new ServiceError("خطا در خواندن محصول کپی‌شده", "NOT_FOUND");
  return detail;
}

// ---------------------------------------------------------------------------
// Bulk actions
// ---------------------------------------------------------------------------

export type BulkProductAction = "publish" | "draft" | "archive" | "trash" | "restore";

const BULK_ACTION_LABELS: Record<BulkProductAction, string> = {
  publish: "انتشار",
  draft: "پیش‌نویس",
  archive: "بایگانی",
  trash: "انتقال به سطل زباله",
  restore: "بازیابی",
};

export async function bulkProductAction(
  ids: string[],
  action: BulkProductAction,
  ctx: { adminId: string; ip?: string },
): Promise<number> {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new ServiceError("هیچ محصولی انتخاب نشده است", "EMPTY_SELECTION");
  }
  if (ids.length > 500) {
    throw new ServiceError("در هر نوبت حداکثر ۵۰۰ محصول قابل پردازش است", "TOO_MANY");
  }

  const uniqueIds = [...new Set(ids)];
  const now = new Date();

  const data: Prisma.ProductUpdateManyMutationInput =
    action === "publish"
      ? { status: "PUBLISHED" }
      : action === "draft"
        ? { status: "DRAFT" }
        : action === "archive"
          ? { status: "ARCHIVED" }
          : action === "trash"
            ? { deletedAt: now }
            : { deletedAt: null };

  const result = await getPrisma().product.updateMany({
    where: { id: { in: uniqueIds } },
    data,
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "BULK",
    module: "products",
    after: {
      productAction: action,
      label: BULK_ACTION_LABELS[action],
      count: result.count,
      ids: uniqueIds.slice(0, 50),
    },
    ip: ctx.ip,
  });

  return result.count;
}

// ---------------------------------------------------------------------------
// Soft delete / restore
// ---------------------------------------------------------------------------

export type ProductDeleteResult =
  | { ok: true }
  | { ok: false; code: "NOT_FOUND" }
  | { ok: false; code: "ALREADY_DELETED" };

export async function softDeleteProduct(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<ProductDeleteResult> {
  const prisma = getPrisma();
  const existing = await prisma.product.findUnique({
    where: { id },
    select: { id: true, deletedAt: true, name: true, slug: true, sku: true, status: true, price: true, stock: true, categoryId: true, brandId: true },
  });
  if (!existing) return { ok: false, code: "NOT_FOUND" };
  if (existing.deletedAt) return { ok: false, code: "ALREADY_DELETED" };

  await prisma.product.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "DELETE",
    module: "products",
    entityId: id,
    before: productSnapshot(existing),
    ip: ctx.ip,
  });
  return { ok: true };
}

export async function restoreProduct(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<ProductDetailDto> {
  const prisma = getPrisma();
  const existing = await prisma.product.findUnique({
    where: { id },
    select: { id: true, deletedAt: true },
  });
  if (!existing) throw new ServiceError("محصول مورد نظر یافت نشد", "NOT_FOUND");
  if (!existing.deletedAt) {
    const current = await getProduct(id);
    if (!current) throw new ServiceError("محصول مورد نظر یافت نشد", "NOT_FOUND");
    return current;
  }

  await prisma.product.update({ where: { id }, data: { deletedAt: null } });

  await logActivity({
    adminId: ctx.adminId,
    action: "RESTORE",
    module: "products",
    entityId: id,
    ip: ctx.ip,
  });

  const detail = await getProduct(id);
  if (!detail) throw new ServiceError("خطا در خواندن محصول", "NOT_FOUND");
  return detail;
}
