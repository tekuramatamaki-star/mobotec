/**
 * POST /api/admin/trash/purge — purge soft-deleted items older than N days
 * Body: { days: number }
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import { purgeOldTrash } from "@/services/db/trash";

const purgeSchema = z.object({
  days: z.coerce.number().int().min(1).max(3650),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const parsed = purgeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "تعداد روز نامعتبر است" },
        { status: 400 },
      );
    }

    const result = await purgeOldTrash(parsed.data.days, {
      adminId: auth.session.id,
      ip,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[POST /api/admin/trash/purge]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}
