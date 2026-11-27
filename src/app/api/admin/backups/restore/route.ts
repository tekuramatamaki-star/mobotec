/**
 * POST /api/admin/backups/restore — restore backup snapshot
 * Body: JSON string of the backup payload
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { restoreBackupSnapshot } from "@/services/db/backups";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const rawPayload = await request.text();

    const result = await restoreBackupSnapshot(rawPayload, {
      adminId: auth.session.id,
      ip,
    });

    return NextResponse.json({ ok: true, restoredCounts: result.restoredCounts });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[POST /api/admin/backups/restore]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}
