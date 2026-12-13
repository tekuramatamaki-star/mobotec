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
import { ServiceError } from "@/services/db/types";
import {
  createProduct,
  describeZodIssue,
  productInputSchema,
} from "@/services/db/products";

/**
 * Translates Prisma known-request errors (P2002 unique, P2003 FK, P2025
 * missing row) into actionable Persian messages, or `null` for other errors.
 */
function prismaErrorInfo(
  error: unknown,
): { message: string; status: number; code: string } | null {
  if (typeof error !== "object" || error === null) return null;
  const candidate = error as { code?: unknown; meta?: { target?: unknown } };
  if (typeof candidate.code !== "string") return null;
  switch (candidate.code) {
    case "P2002": {
      const target = candidate.meta?.target;
      const columns =
        typeof target === "string" ? [target] : Array.isArray(target) ? target : [];
      if (columns.includes("sku")) {
        return {
          message: "کد کالا (SKU) واردشده قبلاً ثبت شده است؛ کد دیگری استفاده کنید",
          status: 409,
          code: "P2002",
        };
      }
      if (columns.includes("slug")) {
        return {
          message: "اسلاگ واردشده قبلاً ثبت شده است؛ اسلاگ دیگری استفاده کنید",
          status: 409,
          code: "P2002",
        };
      }
      return {
        message: "اطلاعات واردشده تکراری است؛ مقادیر قبلاً ثبت شده‌اند",
        status: 409,
        code: "P2002",
      };
    }
    case "P2003":
      return {
        message: "دسته‌بندی یا برند انتخاب‌شده معتبر نیست",
        status: 400,
        code: "P2003",
      };
    case "P2025":
      return { message: "رکورد مورد نظر یافت نشد", status: 404, code: "P2025" };
    default:
      return null;
  }
}

/** Full error mapping: business (ServiceError) -> Prisma -> generic fallback. */
function mapCreateError(
  error: unknown,
): { message: string; status: number; code?: string } {
  if (error instanceof ServiceError) {
    const status =
      error.code === "VALIDATION"
        ? 400
        : error.code === "CATEGORY_NOT_FOUND" || error.code === "BRAND_NOT_FOUND"
          ? 404
          : error.code === "SKU_TAKEN" ||
              error.code === "SLUG_TAKEN" ||
              error.code === "SLUG_INVALID"
            ? 409
            : 500;
    return { message: error.message, status, code: error.code };
  }
  const prismaInfo = prismaErrorInfo(error);
  if (prismaInfo) return prismaInfo;
  return {
    message:
      "ایجاد محصول ناموفق بود؛ خطای غیرمنتظره‌ای رخ داد (جزئیات در لاگ سرور ثبت شد)",
    status: 500,
    code: "INTERNAL",
  };
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(["PRODUCT_MANAGER", "products:manage"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  // Same schema as the service layer (single source of truth): empty strings
  // are coerced to null/undefined and Persian digits/separators are normalized
  // before any validation runs.
  const parsed = productInputSchema.safeParse(body);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join(".") : "-",
      message: describeZodIssue(issue),
    }));
    const fieldErrors: Record<string, string[]> = {};
    for (const detail of details) {
      (fieldErrors[detail.field] ??= []).push(detail.message);
    }
    console.warn(
      "[POST /api/admin/products] validation failed:",
      JSON.stringify(details),
    );
    return NextResponse.json(
      {
        error: details[0]?.message ?? "داده‌های ورودی نامعتبر است",
        fieldErrors,
        details,
      },
      { status: 400 },
    );
  }

  try {
    const product = await createProduct(parsed.data, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    // Revalidation runs AFTER the row is committed and must never turn a
    // successful create into an error response for the admin.
    try {
      // `/` is statically prerendered — without this, a new product would only
      // show up on the homepage/list after the next `next build`.
      revalidatePath("/");
      revalidatePath("/products");
      revalidatePath(`/products/${product.slug}`);
      revalidatePath("/admin/products");
      revalidatePath("/category/[slug]", "page");
    } catch (revalidateError) {
      console.error(
        "[POST /api/admin/products] revalidatePath failed:",
        revalidateError,
      );
    }
    return NextResponse.json({ ok: true, item: product }, { status: 201 });
  } catch (error) {
    // Never swallow the real cause: log it fully server-side, then return a
    // precise, actionable Persian message (validation / duplicate / FK / ...).
    console.error("[POST /api/admin/products] create failed:", error);
    const { message, status, code } = mapCreateError(error);
    return NextResponse.json(
      { error: message, ...(code ? { code } : {}) },
      { status },
    );
  }
}