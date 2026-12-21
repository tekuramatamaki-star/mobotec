/**
 * GET /api/admin/inquiries — paginated inquiries with search + status filter.
 *
 * Returns the list plus per-status counts so the admin page can render its
 * filter tabs without a second request.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { listInquiries, parseListInquiries } from "@/services/db/inquiries";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const parsed = parseListInquiries({
      search: searchParams.get("search") ?? undefined,
      status: searchParams.get("status") ?? "all",
      page: Number(searchParams.get("page") ?? "1"),
      pageSize: Number(searchParams.get("pageSize") ?? "50"),
    });

    const result = await listInquiries({
      search: parsed.search,
      status: parsed.status,
      page: parsed.page,
      pageSize: parsed.pageSize,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[GET /api/admin/inquiries]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}
