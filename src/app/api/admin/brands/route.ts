/**
 * GET /api/admin/brands
 *
 * Paginated brands listing with search, includeDeleted filter.
 * Response: `{ items, total, page, pageSize, totalPages }`.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { listBrands, listBrandsFlat } from "@/services/db/brands";

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const params = request.nextUrl.searchParams;
  const search = params.get("search") ?? undefined;
  const includeDeleted = params.get("includeDeleted") === "true";
  const flat = params.get("flat") === "true";
  const page = params.get("page") ? parseInt(params.get("page")!, 10) : undefined;
  const pageSize = params.get("pageSize")
    ? parseInt(params.get("pageSize")!, 10)
    : undefined;

  if (flat) {
    const brands = await listBrandsFlat();
    return NextResponse.json({ items: brands });
  }

  const result = await listBrands({
    search,
    includeDeleted,
    page,
    pageSize,
  });

  return NextResponse.json(result);
}

/**
 * POST /api/admin/brands
 *
 * Creates a new brand with slug uniqueness and ActivityLog entry.
 */
import { z } from "zod";
import { createBrand } from "@/services/db/brands";

const createBrandSchema = z.object({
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
  seo: z
    .object({
      title: z.string().trim().max(200).optional().or(z.literal("")),
      description: z.string().trim().max(320).optional().or(z.literal("")),
    })
    .optional(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "brands:manage"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = createBrandSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  try {
    const brand = await createBrand(parsed.data, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: brand }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "ایجاد برند ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : message.includes("اسلاگ") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}