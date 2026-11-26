/**
 * GET /api/admin/seo — global SEO settings (published)
 * PUT /api/admin/seo — save global SEO draft
 * POST /api/admin/seo — publish / discard draft ({ action: "publish" | "discard" })
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  getGlobalSeo,
  saveGlobalSeoDraft,
  publishGlobalSeo,
  discardGlobalSeoDraft,
} from "@/services/db/seo";

const publishBodySchema = z.object({
  action: z.enum(["publish", "discard"] as const),
});

export async function GET(): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const seo = await getGlobalSeo();
    return NextResponse.json(seo);
  } catch (error) {
    console.error("[GET /api/admin/seo]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SEO_MANAGER", "seo:manage"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const seo = await saveGlobalSeoDraft(body, {
      adminId: auth.session.id,
      ip,
    });
    return NextResponse.json(seo);
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[PUT /api/admin/seo]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SEO_MANAGER", "seo:manage"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = publishBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "عملیات نامعتبر است" },
        { status: 400 },
      );
    }

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (parsed.data.action === "publish") {
      const seo = await publishGlobalSeo({ adminId: auth.session.id, ip });
      return NextResponse.json({ ok: true, seo });
    } else {
      const seo = await discardGlobalSeoDraft({ adminId: auth.session.id, ip });
      return NextResponse.json({ ok: true, seo });
    }
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[POST /api/admin/seo]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}