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

const createBodySchemaBase = z.object({
  title: z.string().trim().min(1, "عنوان بنر الزامی است").max(200, "عنوان نباید بیش از ۲۰۰ کاراکتر باشد"),
  description: z.string().trim().max(500).optional().nullable().or(z.literal("")),
  storageProvider: z.string().trim().default("telegram"),
  desktopFileId: z.string().trim().optional().nullable().or(z.literal("")),
  mobileFileId: z.string().trim().optional().nullable().or(z.literal("")),
  link: z.string().trim().max(500).optional().nullable().or(z.literal("")),
  startsAt: z.string().datetime().optional().nullable().or(z.literal("")),
  endsAt: z.string().datetime().optional().nullable().or(z.literal("")),
  sortOrder: z.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

const bannerDateRangeRefine = (data: { startsAt?: string | null; endsAt?: string | null }) => {
  if (data.startsAt && data.endsAt) {
    const start = new Date(data.startsAt);
    const end = new Date(data.endsAt);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) return false;
    if (start.getFullYear() < 2000 || end.getFullYear() < 2000) return false;
    return end > start;
  }
  return true;
};

const createBodySchema = createBodySchemaBase.refine(bannerDateRangeRefine, {
  message: "تاریخ پایان باید بعد از تاریخ شروع باشد",
  path: ["endsAt"],
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();

    // Normalize empty strings to null for optional fields
    const normalizedBody = {
      ...body,
      description: body.description === "" ? null : body.description,
      link: body.link === "" ? null : body.link,
      desktopFileId: body.desktopFileId === "" ? null : body.desktopFileId,
      mobileFileId: body.mobileFileId === "" ? null : body.mobileFileId,
      startsAt: body.startsAt === "" ? null : body.startsAt,
      endsAt: body.endsAt === "" ? null : body.endsAt,
    };

    const parsed = createBodySchema.safeParse(normalizedBody);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0]);
        if (field && !fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      }
      return NextResponse.json(
        { error: "لطفاً خطاهای زیر را برطرف کنید", fieldErrors },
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