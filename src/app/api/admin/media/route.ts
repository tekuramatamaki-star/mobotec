/**
 * GET /api/admin/media
 *
 * Paginated Media Library listing (search + category filter) used by the
 * `MediaPickerModal` and the media page's client grid.
 * Response: `{ items, total, page, pageSize, totalPages, categories }`.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { listMediaAssets, listMediaCategories } from "@/services/db/media";

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const params = request.nextUrl.searchParams;
  const [assets, categories] = await Promise.all([
    listMediaAssets({
      search: params.get("search") ?? undefined,
      category: params.get("category") ?? undefined,
      page: params.get("page") ?? undefined,
      pageSize: params.get("pageSize") ?? undefined,
    }),
    listMediaCategories(),
  ]);

  return NextResponse.json({ ...assets, categories });
}
