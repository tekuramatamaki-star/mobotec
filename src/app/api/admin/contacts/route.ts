/**
 * GET /api/admin/contacts — list contact channels with filters
 * POST /api/admin/contacts — create new contact channel
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/guard";
import { listContactChannels, createContactChannel } from "@/services/db/contacts";
import { z } from "zod";

const listQuerySchema = z.object({
  search: z.string().trim().optional(),
  type: z.enum(["WHATSAPP", "INSTAGRAM", "TELEGRAM", "EITAA", "BALE", "RUBIKA", "PHONE", "OTHER"]).optional(),
  isActive: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const parsed = listQuerySchema.safeParse(Object.fromEntries(searchParams));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "داده‌های ورودی نامعتبر است", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const channels = await listContactChannels(parsed.data);
  return NextResponse.json(channels);
}

const createBodySchema = z.object({
  name: z.string().trim().min(1, "نام کانال الزامی است").max(100),
  type: z.enum(["WHATSAPP", "INSTAGRAM", "TELEGRAM", "EITAA", "BALE", "RUBIKA", "PHONE", "OTHER"]),
  icon: z.string().trim().max(50).optional().nullable(),
  color: z.string().trim().max(7).optional().nullable(),
  link: z.string().trim().url("لینک نامعتبر است").max(500).optional().nullable().or(z.literal("")),
  phoneNumber: z.string().trim().max(20).optional().nullable(),
  identifier: z.string().trim().max(100).optional().nullable(),
  messageTemplate: z.string().trim().max(2000).optional().nullable(),
  displayLocations: z.array(z.string().trim().min(1).max(50)).max(10).optional().default([]),
  sortOrder: z.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = createBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "داده‌های ورودی نامعتبر است", fieldErrors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const channel = await createContactChannel(parsed.data, auth.session.id, ip);
    return NextResponse.json(channel, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[POST /api/admin/contacts]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}