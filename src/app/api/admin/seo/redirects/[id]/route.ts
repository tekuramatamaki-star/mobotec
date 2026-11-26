/**
 * GET /api/admin/seo/redirects/[id] — single redirect rule
 * PATCH /api/admin/seo/redirects/[id] — update a redirect rule
 * DELETE /api/admin/seo/redirects/[id] — delete a redirect rule
 * POST /api/admin/seo/redirects/[id] — toggle isActive ({ action: "toggle" })
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  getRedirectRule,
  updateRedirectRule,
  deleteRedirectRule,
  toggleRedirectRule,
} from "@/services/db/seo";

const toggleBodySchema = z.object({
  action: z.literal("toggle"),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const rule = await getRedirectRule(id);
    if (!rule) {
      return NextResponse.json({ error: "ریدایرکت یافت نشد" }, { status: 404 });
    }
    return NextResponse.json({ item: rule });
  } catch (error) {
    console.error("[GET /api/admin/seo/redirects/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const auth = await requireAdminApi(["SEO_MANAGER", "seo:manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const rule = await updateRedirectRule(id, body, {
      adminId: auth.session.id,
      ip,
    });
    return NextResponse.json({ ok: true, item: rule });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[PATCH /api/admin/seo/redirects/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const auth = await requireAdminApi(["SEO_MANAGER", "seo:manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const result = await deleteRedirectRule(id, {
      adminId: auth.session.id,
      ip,
    });
    if (!result.ok) {
      return NextResponse.json({ error: "ریدایرکت یافت نشد" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[DELETE /api/admin/seo/redirects/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function POST(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const auth = await requireAdminApi(["SEO_MANAGER", "seo:manage"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = toggleBodySchema.safeParse(body);
    if (!parsed.success || parsed.data.action !== "toggle") {
      return NextResponse.json({ error: "عملیات نامعتبر است" }, { status: 400 });
    }

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const rule = await toggleRedirectRule(id, {
      adminId: auth.session.id,
      ip,
    });
    return NextResponse.json({ ok: true, item: rule });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[POST /api/admin/seo/redirects/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}