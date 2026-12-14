/**
 * GET /api/admin/pages
 *
 * Paginated pages listing with search, status filter, and includeDeleted option.
 * Response: `{ items, total, page, pageSize, totalPages }`
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { listPages } from "@/services/db/content";
import { CONTENT_BLOCK_TYPES } from "@/services/db/content";

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const params = request.nextUrl.searchParams;
  const search = params.get("search") ?? undefined;
  const status = params.get("status") ?? "all";
  const includeDeleted = params.get("includeDeleted") === "true";
  const page = params.get("page") ? parseInt(params.get("page")!, 10) : undefined;
  const pageSize = params.get("pageSize")
    ? parseInt(params.get("pageSize")!, 10)
    : undefined;

  const result = await listPages({
    search,
    status: status as "DRAFT" | "PUBLISHED" | "ARCHIVED" | "all",
    includeDeleted,
    page,
    pageSize,
  });

  return NextResponse.json(result);
}

/**
 * POST /api/admin/pages
 *
 * Creates a new page with slug uniqueness, SEO, and ActivityLog entry.
 */
import { z } from "zod";
import { createPage } from "@/services/db/content";

const createPageSchema = z.object({
  title: z.string().trim().min(1, "عنوان صفحه الزامی است").max(200),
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

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "content:manage"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = createPageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  try {
    const page = await createPage(parsed.data, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: page }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "ایجاد صفحه ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : message.includes("اسلاگ") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}