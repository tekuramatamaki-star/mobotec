/**
 * GET    /api/admin/media → paginated Media Library listing (search +
 *          category filter) used by the `MediaPickerModal` and the media
 *          page's client grid. Response: `{ items, total, page, pageSize,
 *          totalPages, categories }`.
 *
 * DELETE /api/admin/media → reference-safe BULK delete: `{ ids: string[],
 *          force?: boolean }` (max 100 per call). 409 when any image is still
 *          referenced (nothing deleted), 404 when no id exists, otherwise 200
 *          with `{ deleted, notFound, telegramCleanup }` — the Telegram copy
 *          is removed best-effort and never blocks the DB delete.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  deleteMediaAssets,
  inUseMessage,
  listMediaAssets,
  listMediaCategories,
} from "@/services/db/media";

const bulkDeleteSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(100),
  force: z.boolean().optional(),
});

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

export async function DELETE(request: NextRequest) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "media:manage"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = bulkDeleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "فهرست شناسه‌ها نامعتبر است",
      },
      { status: 400 },
    );
  }

  const { ids, force = false } = parsed.data;
  const result = await deleteMediaAssets(ids, {
    force,
    adminId: auth.session.id,
  });

  if (!result.ok) {
    if (result.code === "NOT_FOUND") {
      return NextResponse.json(
        { error: "رسانه مورد نظر یافت نشد" },
        { status: 404 },
      );
    }
    // IN_USE: whole batch is blocked (no partial deletes).
    return NextResponse.json(
      {
        error: inUseMessage(result.usage, result.blockedIds.length),
        usage: result.usage,
        blockedIds: result.blockedIds,
      },
      { status: 409 },
    );
  }

  return NextResponse.json({
    ok: true,
    deleted: result.deleted.length,
    notFound: result.notFound,
    telegramCleanup: result.telegram,
    ...(result.usage.total > 0 ? { usage: result.usage } : {}),
  });
}
