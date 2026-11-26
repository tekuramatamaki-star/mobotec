/**
 * POST /api/admin/brands/[id]/restore
 *
 * Restores a soft-deleted brand.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { restoreBrand } from "@/services/db/brands";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "brands:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const brand = await restoreBrand(id, {
      adminId: auth.session.id,
      ip: _request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: brand });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "بازیابی برند ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}