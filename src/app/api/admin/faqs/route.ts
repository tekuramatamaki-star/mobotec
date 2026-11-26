/**
 * GET /api/admin/faqs
 *
 * Paginated FAQs listing with category filter.
 * Response: `{ items, total, page, pageSize, totalPages, categories }`
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { listFaqs, getFaqCategories } from "@/services/db/content";

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const params = request.nextUrl.searchParams;
  const category = params.get("category") ?? undefined;
  const includeInactive = params.get("includeInactive") === "true";
  const page = params.get("page") ? parseInt(params.get("page")!, 10) : undefined;
  const pageSize = params.get("pageSize")
    ? parseInt(params.get("pageSize")!, 10)
    : undefined;

  const [result, categories] = await Promise.all([
    listFaqs({
      category: category || null,
      includeInactive,
      page,
      pageSize,
    }),
    getFaqCategories(),
  ]);

  return NextResponse.json({ ...result, categories });
}

/**
 * POST /api/admin/faqs
 *
 * Creates a new FAQ with ActivityLog.
 */
import { z } from "zod";
import { createFaq } from "@/services/db/content";

const createFaqSchema = z.object({
  question: z.string().trim().min(1, "سوال الزامی است").max(500),
  answer: z.string().trim().min(1, "پاسخ الزامی است").max(5000),
  category: z.string().trim().max(120).nullable().optional(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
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

  const parsed = createFaqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  try {
    const faq = await createFaq(parsed.data, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: faq }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "ایجاد سوال متداول ناموفق بود";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}