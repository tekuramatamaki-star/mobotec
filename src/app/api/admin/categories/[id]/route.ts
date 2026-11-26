/**
 * /api/admin/categories/[id]
 *
 *  - GET    → single category (including soft-deleted for edit/restore)
 *  - PATCH  → update category (slug, parent, specTemplate, etc.)
 *  - DELETE → soft delete (blocked if children/products exist)
 *  - POST with action=restore → restore from trash
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  getCategory,
  updateCategory,
  softDeleteCategory,
  restoreCategory,
} from "@/services/db/categories";
import type { CategoryInput } from "@/services/db/categories";

const patchCategorySchema = z.object({
  name: z.string().trim().min(1, "نام دسته‌بندی الزامی است").max(120).optional(),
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
  specTemplate: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/),
        label: z.string().trim().min(1).max(120),
        unit: z.string().trim().max(32).optional().or(z.literal("")),
        type: z.enum(["string", "number", "boolean", "select"]).optional(),
      })
    )
    .max(60)
    .optional(),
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
  const category = await getCategory(id);
  if (!category) {
    return NextResponse.json({ error: "دسته‌بندی مورد نظر یافت نشد" }, { status: 404 });
  }
  return NextResponse.json({ item: category });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "categories:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = patchCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  try {
    const category = await updateCategory(id, parsed.data as CategoryInput, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: category });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "بروزرسانی دسته‌بندی ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : message.includes("اسلاگ") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "categories:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  const result = await softDeleteCategory(id, {
    adminId: auth.session.id,
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
  });

  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      return NextResponse.json(
        { error: "دسته‌بندی مورد نظر یافت نشد" },
        { status: 404 },
      );
    }
    return NextResponse.json(
      {
        error:
          result.code === "HAS_CHILDREN"
            ? `این دسته‌بندی ${result.count} زیرمجموعه فعال دارد و نمی‌تواند حذف شود`
            : `این دسته‌بندی ${result.count} محصول فعال دارد و نمی‌تواند حذف شود`,
        code: result.code,
        count: result.count,
      },
      { status: 409 },
    );
  }

  return NextResponse.json({ ok: true });
}