/**
 * GET /api/admin/inventory — stock summary
 * POST /api/admin/inventory — create stock movement (atomic stock update + audit)
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/guard";
import { getStockSummary, createInventoryMovement } from "@/services/db/inventory";
import { z } from "zod";

const createMovementBodySchema = z.object({
  productId: z.string().cuid(),
  type: z.enum(["INITIAL", "IN", "OUT", "ADJUSTMENT"]),
  quantityChange: z.number().int(),
  reason: z.string().trim().max(500).optional().nullable(),
});

export async function GET(): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const summary = await getStockSummary();
  return NextResponse.json(summary);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = createMovementBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "داده‌های ورودی نامعتبر است", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const movement = await createInventoryMovement(parsed.data, auth.session.id);
    return NextResponse.json(movement, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[POST /api/admin/inventory]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}