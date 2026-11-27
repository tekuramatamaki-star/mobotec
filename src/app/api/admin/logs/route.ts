/**
 * GET /api/admin/logs — paginated ActivityLog with filters (admin, module, action, date range, search).
 * Append-only: no POST/PATCH/DELETE (audit integrity).
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import { listLogs } from "@/services/db/logs";

const listSchema = z.object({
  admin: z.string().trim().max(64).optional(),
  module: z.string().trim().max(64).optional(),
  action: z.string().trim().max(64).optional(),
  search: z.string().trim().max(200).optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const parsed = listSchema.safeParse({
      admin: searchParams.get("admin") ?? undefined,
      module: searchParams.get("module") ?? undefined,
      action: searchParams.get("action") ?? undefined,
      search: searchParams.get("search") ?? undefined,
      dateFrom: searchParams.get("dateFrom") ?? undefined,
      dateTo: searchParams.get("dateTo") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "پارامترهای نامعتبر است" },
        { status: 400 },
      );
    }

    const result = await listLogs({
      admin: parsed.data.admin,
      module: parsed.data.module,
      action: parsed.data.action,
      search: parsed.data.search,
      dateFrom: parsed.data.dateFrom,
      dateTo: parsed.data.dateTo,
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[GET /api/admin/logs]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

/**
 * POST /api/admin/logs — intentionally unsupported (append-only audit trail).
 */
export async function POST(): Promise<NextResponse> {
  return NextResponse.json(
    { error: "عملیات پشتیبانی نمی‌شود (ثبت^)" },
    { status: 405 },
  );
}
