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

const updateBodySchema = z.object({
  title: z.string().trim().min(1, "عنوان بنر الزامی است").max(200).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  storageProvider: z.string().trim().optional(),
  desktopFileId: z.string().trim().optional().nullable(),
  mobileFileId: z.string().trim().optional().nullable(),
  link: z.string().trim().url("لینک نامعتبر است").max(500).optional().nullable().or(z.literal("")),
  startsAt: z.string().datetime().optional().nullable(),
  endsAt: z.string().datetime().optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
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
    const parsed = updateBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "داده‌های ورودی نامعتبر است", details: parsed.error.flatten() },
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