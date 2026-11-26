/**
 * GET /api/admin/imei — list IMEIs with filters
 * POST /api/admin/imei — create new IMEI (unique 15-digit, accepts Persian/English digits)
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/guard";
import { listDeviceImeis, createDeviceImei } from "@/services/db/inventory";
import { z } from "zod";

const listImeiQuerySchema = z.object({
  productId: z.string().cuid().optional(),
  status: z.enum(["IN_STOCK", "RESERVED", "SOLD", "DEFECTIVE"]).optional(),
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const parsed = listImeiQuerySchema.safeParse(Object.fromEntries(searchParams));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "پارامترهای کوئری نامعتبر", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const imeiList = await listDeviceImeis(parsed.data);
  return NextResponse.json(imeiList);
}

const createImeiBodySchema = z.object({
  productId: z.string().cuid().optional().nullable(),
  imei: z.string().trim(),
  serialNumber: z.string().trim().max(100).optional().nullable(),
  model: z.string().trim().max(100).optional().nullable(),
  color: z.string().trim().max(50).optional().nullable(),
  storage: z.string().trim().max(50).optional().nullable(),
  entryDate: z.string().datetime().optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = createImeiBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "داده‌های ورودی نامعتبر است", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = {
      ...parsed.data,
      productId: parsed.data.productId ?? undefined,
      entryDate: parsed.data.entryDate ? new Date(parsed.data.entryDate) : undefined,
    };
    const imei = await createDeviceImei(input, auth.session.id);
    return NextResponse.json(imei, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[POST /api/admin/imei]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}