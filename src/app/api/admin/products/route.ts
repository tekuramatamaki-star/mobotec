/**
 * GET /api/admin/products
 *
 * Advanced product listing with:
 * - Normalized Persian search (via raw SQL)
 * - Filters: category, brand, status, availability, stock
 * - Sorting: 6 options
 * - Offset pagination
 * - Trash view (onlyDeleted)
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { requireAdminApi } from "@/lib/auth/guard";
import { listProducts } from "@/services/db/products";

// The admin product list must always read the database fresh — never serve a
// cached/stale listing after a create/update/delete.
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const params = request.nextUrl.searchParams;
  const search = params.get("search") ?? undefined;
  const categoryId = params.get("categoryId") ?? undefined;
  const brandId = params.get("brandId") ?? undefined;
  const status = (params.get("status") as
    | "DRAFT"
    | "PUBLISHED"
    | "ARCHIVED"
    | undefined) ?? undefined;
  const isAvailable = params.get("isAvailable")
    ? params.get("isAvailable") === "true"
    : undefined;
  const stock = (params.get("stock") as "in" | "out" | "low" | undefined) ?? undefined;
  const sort = (params.get("sort") as
    | "newest"
    | "oldest"
    | "priceAsc"
    | "priceDesc"
    | "nameAsc"
    | "stockAsc"
    | undefined) ?? undefined;
  const page = params.get("page") ? parseInt(params.get("page")!, 10) : undefined;
  const pageSize = params.get("pageSize")
    ? parseInt(params.get("pageSize")!, 10)
    : undefined;
  const onlyDeleted = params.get("onlyDeleted") === "true";

  const result = await listProducts({
    search,
    categoryId,
    brandId,
    status,
    isAvailable,
    stock,
    sort,
    page,
    pageSize,
    onlyDeleted,
  });

  return NextResponse.json(result);
}

/**
 * POST /api/admin/products
 *
 * Creates a new product with:
 * - SKU uniqueness
 * - Category/Brand validation
 * - Slug uniqueness (auto-generated from name)
 * - Gallery images sync (exactly one primary)
 * - ProductHistory audit trail for price/stock/descriptions
 * - ActivityLog entry
 */
import { z } from "zod";
import { createProduct } from "@/services/db/products";

const productImageInputSchema = z.object({
  fileId: z.string().trim().min(1, "شناسه تصویر نامعتبر است").max(256),
  storageProvider: z.string().trim().max(32).optional(),
  altText: z.string().trim().max(255).nullable().optional(),
  isPrimary: z.boolean().optional(),
});

const contactSettingsSchema = z.object({
  customInquiry: z.boolean().default(false),
  defaultMessage: z.string().trim().max(2000).default(""),
});

const createProductSchema = z.object({
  name: z.string().trim().min(1, "نام محصول الزامی است").max(200),
  slug: z.string().trim().max(200).optional(),
  sku: z.string().trim().min(1, "کد کالا (SKU) الزامی است").max(64),
  categoryId: z.string().trim().min(1, "دسته‌بندی الزامی است"),
  brandId: z.string().trim().min(1).nullable().optional(),
  shortDescription: z.string().trim().max(500).nullable().optional(),
  fullDescription: z.string().trim().max(20000).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
  price: z.number().int().min(0).nullable().optional(),
  compareAtPrice: z.number().int().min(0).nullable().optional(),
  showPrice: z.boolean().optional(),
  pricingStatus: z.enum(["REGULAR", "SALE", "CALL_FOR_PRICE", "HIDDEN"]).optional(),
  stock: z.number().int().min(0).optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
  isAvailable: z.boolean().optional(),
  specs: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(64),
        label: z.string().trim().min(1).max(120),
        value: z.string().trim().max(500),
        unit: z.string().trim().max(32).optional().or(z.literal("")),
      })
    )
    .max(60)
    .optional(),
  images: z.array(productImageInputSchema).max(12).optional(),
  isFeatured: z.boolean().optional(),
  isNew: z.boolean().optional(),
  showOnHome: z.boolean().optional(),
  isRecommended: z.boolean().optional(),
  customBadge: z.string().trim().max(60).nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
  contactSettings: contactSettingsSchema.optional(),
  seo: z
    .object({
      title: z.string().trim().max(200).optional().or(z.literal("")),
      description: z.string().trim().max(320).optional().or(z.literal("")),
    })
    .optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(["PRODUCT_MANAGER", "products:manage"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = createProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "داده‌های ورودی نامعتبر است", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  try {
    const product = await createProduct(parsed.data, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    // `/` is statically prerendered — without this, a new product would only
    // show up on the homepage/list after the next `next build`.
    revalidatePath("/");
    revalidatePath("/products");
    revalidatePath(`/products/${product.slug}`);
    revalidatePath("/admin/products");
    revalidatePath("/category/[slug]", "page");
    return NextResponse.json({ ok: true, item: product }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "ایجاد محصول ناموفق بود";
    let status = 500;
    if (message.includes("یافت نشد")) status = 404;
    else if (message.includes("کد کالا") || message.includes("اسلاگ")) status = 409;
    return NextResponse.json({ error: message }, { status });
  }
}