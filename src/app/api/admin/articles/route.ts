/**
 * GET /api/admin/articles
 *
 * Paginated articles listing with search, category filter, status filter.
 * Response: `{ items, total, page, pageSize, totalPages }`
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { listArticles, getArticleCategories } from "@/services/db/content";

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const params = request.nextUrl.searchParams;
  const search = params.get("search") ?? undefined;
  const category = params.get("category") ?? undefined;
  const status = params.get("status") ?? "all";
  const includeDeleted = params.get("includeDeleted") === "true";
  const page = params.get("page") ? parseInt(params.get("page")!, 10) : undefined;
  const pageSize = params.get("pageSize")
    ? parseInt(params.get("pageSize")!, 10)
    : undefined;

  const [result, categories] = await Promise.all([
    listArticles({
      search,
      category: category || null,
      status: status as "DRAFT" | "PUBLISHED" | "ARCHIVED" | "all",
      includeDeleted,
      page,
      pageSize,
    }),
    getArticleCategories(),
  ]);

  return NextResponse.json({ ...result, categories });
}

/**
 * POST /api/admin/articles
 *
 * Creates a new article with slug uniqueness, cover image, tags, SEO, and ActivityLog.
 */
import { z } from "zod";
import { createArticle, CONTENT_BLOCK_TYPES, safeMediaUrlField } from "@/services/db/content";

const createArticleSchema = z.object({
  title: z.string().trim().min(1, "عنوان مقاله الزامی است").max(200),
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

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "content:manage"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = createArticleSchema.safeParse(body);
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
    const article = await createArticle(payload, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: article }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "ایجاد مقاله ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : message.includes("اسلاگ") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}