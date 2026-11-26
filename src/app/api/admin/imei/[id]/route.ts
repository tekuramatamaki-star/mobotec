/**
 * PATCH /api/admin/imei/[id] — update IMEI status/notes
 * DELETE /api/admin/imei/[id] — delete IMEI
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/guard";
import { updateDeviceImei, deleteDeviceImei } from "@/services/db/inventory";
import { z } from "zod";

const updateImeiBodySchema = z.object({
  productId: z.string().cuid().optional().nullable(),
  status: z.enum(["IN_STOCK", "RESERVED", "SOLD", "DEFECTIVE"]).optional(),
  serialNumber: z.string().trim().max(100).optional().nullable(),
  model: z.string().trim().max(100).optional().nullable(),
  color: z.string().trim().max(50).optional().nullable(),
  storage: z.string().trim().max(50).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const body = await request.json();
    const parsed = updateImeiBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "داده‌های ورودی نامعتبر است", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const imei = await updateDeviceImei(id, parsed.data, auth.session.id);
    return NextResponse.json(imei);
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[PATCH /api/admin/imei/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    await deleteDeviceImei(id, auth.session.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[DELETE /api/admin/imei/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}