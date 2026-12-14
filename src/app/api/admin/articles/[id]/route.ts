/**
 * /api/admin/articles/[id]
 *
 *  - GET    → single article (including soft-deleted for edit/restore)
 *  - PATCH  → update article (title, slug, content, cover, category, tags, seo, status)
 *  - DELETE → soft delete (sets deletedAt)
 *  - POST with action=restore → restore from trash
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  getArticle,
  updateArticle,
  softDeleteArticle,
  restoreArticle,
  CONTENT_BLOCK_TYPES,
  safeMediaUrlField,
} from "@/services/db/content";
import type { ArticleInput } from "@/services/db/content";

const patchArticleSchema = z.object({
  title: z.string().trim().min(1, "عنوان مقاله الزامی است").max(200).optional(),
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
  coverFileId: z.string().trim().min(1).max(256).nullable().optional(),
  storageProvider: z.string().trim().max(32).optional(),
  videoUrl: safeMediaUrlField("لینک مستقیم ویدیو HTML5"),
  videoPoster: safeMediaUrlField("لینک تصویر پوستر ویدیو"),
  videoCaption: z.string().trim().max(500).nullable().optional(),
  category: z.string().trim().max(120).nullable().optional(),
  tags: z.array(z.string().trim().max(60)).max(20).optional(),
  seo: z
    .object({
      title: z.string().trim().max(200).optional().or(z.literal("")),
      description: z.string().trim().max(320).optional().or(z.literal("")),
    })
    .optional(),
  publishedAt: z.string().datetime().nullable().optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"] as const).optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const article = await getArticle(id);
  if (!article) {
    return NextResponse.json({ error: "مقاله مورد نظر یافت نشد" }, { status: 404 });
  }
  return NextResponse.json({ item: article });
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

  const parsed = patchArticleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  // Ensure storageProvider is not undefined when coverFileId is provided
  const payload = {
    ...parsed.data,
    storageProvider: parsed.data.coverFileId
      ? parsed.data.storageProvider ?? "telegram"
      : "telegram",
  };

  try {
    const article = await updateArticle(id, payload as ArticleInput, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: article });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "بروزرسانی مقاله ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : message.includes("اسلاگ") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "content:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const result = await softDeleteArticle(id, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: "مقاله مورد نظر یافت نشد" },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/admin/articles/[id] failed:", error);
    return NextResponse.json(
      { error: "حذف مقاله ناموفق بود؛ لطفاً دوباره تلاش کنید" },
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
    const article = await restoreArticle(id, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: article });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "بازیابی مقاله ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}