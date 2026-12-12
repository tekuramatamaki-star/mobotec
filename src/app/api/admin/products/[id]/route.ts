/**
 * /api/admin/products/[id]
 *
 *  - GET    → single product detail (with images, specs, history)
 *  - PATCH  → update product (full sync + ProductHistory for price/stock/descriptions)
 *  - DELETE → soft delete
 *  - POST to /restore → restore from trash
 *  - POST to /duplicate → duplicate as new draft
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  getProduct,
  updateProduct,
  softDeleteProduct,
} from "@/services/db/products";
import type { ProductInput } from "@/services/db/products";

const productImageInputSchema = z.object({
  fileId: z.string().trim().min(1, "شناسه تصویر نامعتبر است").max(256),
  storageProvider: z.string().trim().max(32).optional(),
  altText: z.string().trim().max(255).nullable().optional(),
  isPrimary: z.boolean().optional(),
});

// PATCH: nested keys stay optional (NO `.default()`) — omitted fields must
// never be reset to ""/false; the service merges them onto the stored row.
const contactSettingsSchema = z.object({
  customInquiry: z.boolean().optional(),
  defaultMessage: z.string().trim().max(2000).optional(),
});

const patchProductSchema = z.object({
  name: z.string().trim().min(1, "نام محصول الزامی است").max(200).optional(),
  slug: z.string().trim().max(200).optional(),
  sku: z.string().trim().min(1, "کد کالا (SKU) الزامی است").max(64).optional(),
  categoryId: z.string().trim().min(1, "دسته‌بندی الزامی است").optional(),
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

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const product = await getProduct(id);
  if (!product) {
    return NextResponse.json({ error: "محصول مورد نظر یافت نشد" }, { status: 404 });
  }
  return NextResponse.json({ item: product });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["PRODUCT_MANAGER", "products:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = patchProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  try {
    // Capture the pre-update slug so a slug change also invalidates the old URL.
    const existing = await getProduct(id);
    const product = await updateProduct(id, parsed.data as ProductInput, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    revalidatePath("/");
    revalidatePath("/products");
    if (existing?.slug) revalidatePath(`/products/${existing.slug}`);
    revalidatePath(`/products/${product.slug}`);
    revalidatePath("/admin/products");
    revalidatePath("/category/[slug]", "page");
    return NextResponse.json({ ok: true, item: product });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "بروزرسانی محصول ناموفق بود";
    let status = 500;
    if (message.includes("یافت نشد")) status = 404;
    else if (message.includes("کد کالا") || message.includes("اسلاگ") || message.includes("سطل زباله"))
      status = 409;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["PRODUCT_MANAGER", "products:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  // Capture the slug before the row is soft-deleted (needed for revalidation).
  const existing = await getProduct(id);

  const result = await softDeleteProduct(id, {
    adminId: auth.session.id,
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
  });

  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      return NextResponse.json(
        { error: "محصول مورد نظر یافت نشد" },
        { status: 404 },
      );
    }
    return NextResponse.json(
      { error: "این محصول قبلاً در سطل زباله است" },
      { status: 409 },
    );
  }

  revalidatePath("/");
  revalidatePath("/products");
  if (existing?.slug) revalidatePath(`/products/${existing.slug}`);
  revalidatePath("/admin/products");
  revalidatePath("/category/[slug]", "page");
  return NextResponse.json({ ok: true });
}