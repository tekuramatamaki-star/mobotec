/**
 * /api/admin/pages/[id]
 *
 *  - GET    → single page (including soft-deleted for edit/restore)
 *  - PATCH  → update page (title, slug, content, seo, status)
 *  - DELETE → soft delete (sets deletedAt)
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  getPage,
  updatePage,
  softDeletePage,
  restorePage,
  CONTENT_BLOCK_TYPES,
} from "@/services/db/content";
import type { PageInput } from "@/services/db/content";

const patchPageSchema = z.object({
  title: z.string().trim().min(1, "عنوان صفحه الزامی است").max(200).optional(),
  slug: z.string().trim().max(200).optional(),
  content: z
    .array(
      z.object({
        id: z.string(),
        type: z.enum(CONTENT_BLOCK_TYPES),
        data: z.record(z.string(), z.unknown()),
      })
    )
    .optional(),
  seo: z
    .object({
      title: z.string().trim().max(200).optional().or(z.literal("")),
      description: z.string().trim().max(320).optional().or(z.literal("")),
    })
    .optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"] as const).optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const page = await getPage(id);
  if (!page) {
    return NextResponse.json({ error: "صفحه مورد نظر یافت نشد" }, { status: 404 });
  }
  return NextResponse.json({ item: page });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "content:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = patchPageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  try {
    const page = await updatePage(id, parsed.data as PageInput, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: page });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "بروزرسانی صفحه ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : message.includes("اسلاگ") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "content:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const result = await softDeletePage(id, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: "صفحه مورد نظر یافت نشد" },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    // Never let an unexpected Prisma/DB failure become an opaque 500/HTML page.
    console.error("DELETE /api/admin/pages/[id] failed:", error);
    return NextResponse.json(
      { error: "حذف صفحه ناموفق بود؛ لطفاً دوباره تلاش کنید" },
      { status: 500 },
    );
  }
}

/**
 * POST with action=restore → restore from trash
 */
export async function POST(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "content:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = z.object({ action: z.literal("restore") }).safeParse(body);
  if (!parsed.success || parsed.data.action !== "restore") {
    return NextResponse.json({ error: "عملیات نامعتبر است" }, { status: 400 });
  }

  try {
    const page = await restorePage(id, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: page });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "بازیابی صفحه ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}