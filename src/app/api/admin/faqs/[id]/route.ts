/**
 * /api/admin/faqs/[id]
 *
 *  - PATCH  → update FAQ (question, answer, category, sortOrder, isActive)
 *  - DELETE → hard delete (FAQ has no soft delete)
 *  - POST with action=toggle → toggle isActive
 *  - POST with action=sort → update sortOrder
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  getFaq,
  updateFaq,
  toggleFaq,
  updateFaqSortOrder,
  deleteFaq,
} from "@/services/db/content";
import type { FaqInput } from "@/services/db/content";

const patchFaqSchema = z.object({
  question: z.string().trim().min(1, "سوال الزامی است").max(500).optional(),
  answer: z.string().trim().min(1, "پاسخ الزامی است").max(5000).optional(),
  category: z.string().trim().max(120).nullable().optional(),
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
  const faq = await getFaq(id);
  if (!faq) {
    return NextResponse.json({ error: "سوال متداول مورد نظر یافت نشد" }, { status: 404 });
  }
  return NextResponse.json({ item: faq });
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

  const parsed = patchFaqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  try {
    const faq = await updateFaq(id, parsed.data as FaqInput, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: faq });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "بروزرسانی سوال متداول ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "content:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const result = await deleteFaq(id, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });

    if (!result.ok) {
      return NextResponse.json(
        { error: "سوال متداول مورد نظر یافت نشد" },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/admin/faqs/[id] failed:", error);
    return NextResponse.json(
      { error: "حذف سوال ناموفق بود؛ لطفاً دوباره تلاش کنید" },
      { status: 500 },
    );
  }
}

/**
 * POST for toggle and sort actions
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

  // Toggle action
  const toggleParsed = z.object({ action: z.literal("toggle") }).safeParse(body);
  if (toggleParsed.success) {
    try {
      const faq = await toggleFaq(id, {
        adminId: auth.session.id,
        ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
      });
      return NextResponse.json({ ok: true, item: faq });
    } catch (error) {
      const message =
        error instanceof Error && error.message.includes("یافت نشد")
          ? error.message
          : "تغییر وضعیت ناموفق بود";
      const status = message.includes("یافت نشد") ? 404 : 500;
      return NextResponse.json({ error: message }, { status });
    }
  }

  // Sort action
  const sortParsed = z
    .object({
      action: z.literal("sort"),
      sortOrder: z.number().int().min(0),
    })
    .safeParse(body);
  if (sortParsed.success) {
    try {
      const faq = await updateFaqSortOrder(id, sortParsed.data.sortOrder, {
        adminId: auth.session.id,
        ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
      });
      return NextResponse.json({ ok: true, item: faq });
    } catch (error) {
      const message =
        error instanceof Error && error.message.includes("یافت نشد")
          ? error.message
          : "بروزرسانی ترتیب ناموفق بود";
      const status = message.includes("یافت نشد") ? 404 : 500;
      return NextResponse.json({ error: message }, { status });
    }
  }

  return NextResponse.json({ error: "عملیات نامعتبر است" }, { status: 400 });
}