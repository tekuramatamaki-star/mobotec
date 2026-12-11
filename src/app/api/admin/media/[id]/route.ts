/**
 * /api/admin/media/[id]
 *
 *  - GET    → single asset (used by pickers/details)
 *  - PATCH  → update `altText` / `category`
 *  - DELETE → SAFE delete: blocked with 409 + Persian usage report while the
 *             file is referenced by active Products/Categories/Brands/
 *             Banners/Blog covers/Site settings, unless `?force=true` is
 *             passed (the UI confirms explicitly first). On success the
 *             Telegram copy is removed best-effort (48h limit tolerated).
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  deleteMediaAssets,
  getMediaAsset,
  inUseMessage,
  updateMediaAsset,
} from "@/services/db/media";

const patchSchema = z.object({
  altText: z.string().trim().max(255).nullable().optional(),
  category: z.string().trim().max(64).nullable().optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const asset = await getMediaAsset(id);
  if (!asset) {
    return NextResponse.json({ error: "رسانه مورد نظر یافت نشد" }, { status: 404 });
  }
  return NextResponse.json({ item: asset });
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "media:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  try {
    const item = await updateMediaAsset(id, parsed.data, auth.session.id);
    return NextResponse.json({ ok: true, item });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "بروزرسانی رسانه ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "media:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const force = request.nextUrl.searchParams.get("force") === "true";

  const result = await deleteMediaAssets([id], {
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
    // IN_USE: tell the client exactly where the file is still referenced.
    return NextResponse.json(
      {
        error: inUseMessage(result.usage),
        usage: result.usage,
      },
      { status: 409 },
    );
  }

  return NextResponse.json({
    ok: true,
    deleted: result.deleted.length,
    telegramCleanup: result.telegram,
  });
}
