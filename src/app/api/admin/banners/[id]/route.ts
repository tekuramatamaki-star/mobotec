/**
 * PATCH /api/admin/banners/[id] — update banner (including active toggle, sortOrder)
 * DELETE /api/admin/banners/[id] — delete banner
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/guard";
import {
  updateBanner,
  deleteBanner,
  toggleBannerActive,
  updateBannersSortOrder,
} from "@/services/db/appearance";
import { z } from "zod";

const updateBodySchemaBase = z.object({
  title: z.string().trim().min(1, "عنوان بنر الزامی است").max(200).optional(),
  description: z.string().trim().max(500).optional().nullable().or(z.literal("")),
  storageProvider: z.string().trim().optional(),
  desktopFileId: z.string().trim().optional().nullable().or(z.literal("")),
  mobileFileId: z.string().trim().optional().nullable().or(z.literal("")),
  link: z.string().trim().max(500).optional().nullable().or(z.literal("")),
  startsAt: z.string().datetime().optional().nullable().or(z.literal("")),
  endsAt: z.string().datetime().optional().nullable().or(z.literal("")),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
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

const updateBodySchema = updateBodySchemaBase.partial().refine(bannerDateRangeRefine, {
  message: "تاریخ پایان باید بعد از تاریخ شروع باشد",
  path: ["endsAt"],
});

const sortOrderBodySchema = z.object({
  updates: z.array(z.object({
    id: z.string().cuid(),
    sortOrder: z.number().int().min(0),
  })).min(1),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");

  try {
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();

    // Handle bulk sort order update
    if (action === "sort-order") {
      const parsed = sortOrderBodySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "داده‌های ورودی نامعتبر است", details: parsed.error.flatten() },
          { status: 400 }
        );
      }
      await updateBannersSortOrder(parsed.data, auth.session.id, ip);
      return NextResponse.json({ ok: true });
    }

    // Handle active toggle
    if (action === "toggle-active") {
      const { isActive } = z.object({ isActive: z.boolean() }).parse(body);
      const banner = await toggleBannerActive(id, isActive, auth.session.id, ip);
      return NextResponse.json(banner);
    }

    // Regular update
    const normalizedBody = {
      description: body.description === "" ? null : body.description,
      link: body.link === "" ? null : body.link,
      desktopFileId: body.desktopFileId === "" ? null : body.desktopFileId,
      mobileFileId: body.mobileFileId === "" ? null : body.mobileFileId,
      startsAt: body.startsAt === "" ? null : body.startsAt,
      endsAt: body.endsAt === "" ? null : body.endsAt,
    };

    // Only override fields that are present in body
    const mergedBody = { ...body, ...normalizedBody };

    const parsed = updateBodySchema.safeParse(mergedBody);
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

    const banner = await updateBanner(id, parsed.data, auth.session.id, ip);
    return NextResponse.json(banner);
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      const status = serviceError.code === "BANNER_NOT_FOUND" ? 404 : 400;
      return NextResponse.json({ error: serviceError.message }, { status });
    }
    console.error("[PATCH /api/admin/banners/[id]]", error);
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
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    await deleteBanner(id, auth.session.id, ip);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      const status = serviceError.code === "BANNER_NOT_FOUND" ? 404 : 400;
      return NextResponse.json({ error: serviceError.message }, { status });
    }
    console.error("[DELETE /api/admin/banners/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}