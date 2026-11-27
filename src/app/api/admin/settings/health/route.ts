/**
 * GET /api/admin/settings/health — system health check
 * Returns DB connectivity, storage/telegram presence booleans, record counts.
 * Never exposes secret values.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { getSystemHealth } from "@/services/db/settings";

export async function GET(_request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const health = await getSystemHealth();
    return NextResponse.json(health);
  } catch (error) {
    console.error("[GET /api/admin/settings/health]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}
