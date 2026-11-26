/**
 * /api/admin/brands/[id]
 *
 *  - GET    → single brand (including soft-deleted for edit/restore)
 *  - PATCH  → update brand (slug, logo, etc.)
 *  - DELETE → soft delete (blocked if products exist)
 *  - POST to /restore → restore from trash
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import { getBrand, updateBrand, softDeleteBrand, restoreBrand } from "@/services/db/brands";
import type { BrandInput } from "@/services/db/brands";

const patchBrandSchema = z.object({
  name: z.string().trim().min(1, "نام برند الزامی است").max(120).optional(),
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

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const brand = await getBrand(id);
  if (!brand) {
    return NextResponse.json({ error: "برند مورد نظر یافت نشد" }, { status: 404 });
  }
  return NextResponse.json({ item: brand });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "brands:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = patchBrandSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  try {
    const brand = await updateBrand(id, parsed.data as BrandInput, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: brand });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "بروزرسانی برند ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : message.includes("اسلاگ") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "brands:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  const result = await softDeleteBrand(id, {
    adminId: auth.session.id,
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
  });

  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      return NextResponse.json(
        { error: "برند مورد نظر یافت نشد" },
        { status: 404 },
      );
    }
    return NextResponse.json(
      {
        error: `این برند ${result.count} محصول فعال دارد و نمی‌تواند حذف شود`,
        code: result.code,
        count: result.count,
      },
      { status: 409 },
    );
  }

  return NextResponse.json({ ok: true });
}