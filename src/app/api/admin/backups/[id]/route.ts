/**
 * DELETE /api/admin/backups/[id] — delete a backup record
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { deleteBackup } from "@/services/db/backups";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function DELETE(
  _request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const ip = _request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    await deleteBackup(id, { adminId: auth.session.id, ip });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[DELETE /api/admin/backups/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}
