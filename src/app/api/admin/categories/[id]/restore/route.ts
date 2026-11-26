/**
 * POST /api/admin/categories/[id]/restore
 *
 * Restores a soft-deleted category.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { restoreCategory } from "@/services/db/categories";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "categories:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const category = await restoreCategory(id, {
      adminId: auth.session.id,
      ip: _request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: category });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "بازیابی دسته‌بندی ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}