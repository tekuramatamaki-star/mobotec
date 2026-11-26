/**
 * GET /api/admin/inventory/[id] — movement history for a product
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/guard";
import { listInventoryMovements } from "@/services/db/inventory";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);

  const movements = await listInventoryMovements({
    productId: id,
    type: searchParams.get("type") as "INITIAL" | "IN" | "OUT" | "ADJUSTMENT" | undefined,
    page: Number(searchParams.get("page") ?? 1),
    pageSize: Number(searchParams.get("pageSize") ?? 20),
  });

  return NextResponse.json(movements);
}