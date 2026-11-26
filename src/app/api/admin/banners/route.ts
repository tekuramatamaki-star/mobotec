/**
 * GET /api/admin/banners — list banners with filters
 * POST /api/admin/banners — create new banner
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/guard";
import {
  listBanners,
  createBanner,
} from "@/services/db/appearance";
import { z } from "zod";

const listQuerySchema = z.object({
  search: z.string().trim().optional(),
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
      { error: "پارامترهای کوئری نامعتبر", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    const banners = await listBanners(parsed.data);
    return NextResponse.json(banners);
  } catch (error) {
    console.error("[GET /api/admin/banners]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

const createBodySchema = z.object({
  title: z.string().trim().min(1, "عنوان بنر الزامی است").max(200),
  description: z.string().trim().max(500).optional().nullable(),
  storageProvider: z.string().trim().default("telegram"),
  desktopFileId: z.string().trim().optional().nullable(),
  mobileFileId: z.string().trim().optional().nullable(),
  link: z.string().trim().url("لینک نامعتبر است").max(500).optional().nullable().or(z.literal("")),
  startsAt: z.string().datetime().optional().nullable(),
  endsAt: z.string().datetime().optional().nullable(),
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
        { error: "داده‌های ورودی نامعتبر است", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const banner = await createBanner(parsed.data, auth.session.id, ip);
    return NextResponse.json(banner, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[POST /api/admin/banners]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}