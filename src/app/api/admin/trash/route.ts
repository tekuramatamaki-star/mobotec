/**
 * GET /api/admin/trash — paginated soft-deleted items across Product/Category/Brand/Page/Article
 * POST /api/admin/trash — restore or permanent delete ({ action: "restore" | "permanent-delete" })
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  listTrashItems,
  restoreTrashItem,
  permanentDeleteTrashItem,
} from "@/services/db/trash";

const listSchema = z.object({
  type: z
    .enum(["product", "category", "brand", "page", "article"] as const)
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const parsed = listSchema.safeParse({
      type: searchParams.get("type") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "پارامترهای نامعتبر است" },
        { status: 400 },
      );
    }

    const result = await listTrashItems(
      parsed.data.type ?? null,
      parsed.data.page,
      parsed.data.pageSize,
    );
    return NextResponse.json(result);
  } catch (error) {
    console.error("[GET /api/admin/trash]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

const actionSchema = z.object({
  action: z.enum(["restore", "permanent-delete"] as const),
  entityType: z.enum([
    "product",
    "category",
    "brand",
    "page",
    "article",
  ] as const),
  id: z.string().trim().min(1),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "پارامترهای نامعتبر است" },
        { status: 400 },
      );
    }

    if (parsed.data.action === "restore") {
      const item = await restoreTrashItem(
        parsed.data.entityType,
        parsed.data.id,
        { adminId: auth.session.id, ip },
      );
      return NextResponse.json({ ok: true, item });
    } else {
      await permanentDeleteTrashItem(
        parsed.data.entityType,
        parsed.data.id,
        { adminId: auth.session.id, ip },
      );
      return NextResponse.json({ ok: true });
    }
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[POST /api/admin/trash]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

/**
 * POST /api/admin/trash/purge — purge items older than N days
 * Body: { days: number }
 */
export async function PURGE(): Promise<NextResponse> {
  return NextResponse.json(
    { error: "متد پشتیبانی نمی‌شود" },
    { status: 405 },
  );
}
