/**
 * PATCH /api/admin/banners/[id] — update banner (including active toggle, sortOrder)
 * DELETE /api/admin/banners/[id] — delete banner
 */
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdminApi } from "@/lib/auth/guard";
import {
  updateBanner,
  deleteBanner,
  toggleBannerActive,
  updateBannersSortOrder,
  bannerScheduleFieldSchema,
  bannerDimensionFieldSchema,
} from "@/services/db/appearance";
import { z } from "zod";

const updateBodySchemaBase = z.object({
  title: z.string().trim().min(1, "عنوان بنر الزامی است").max(200, "عنوان نباید بیش از ۲۰۰ کاراکتر باشد").optional(),
  description: z.string().trim().max(500, "توضیحات نباید بیش از ۵۰۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  storageProvider: z.string().trim().min(1, "منبع ذخیره‌سازی نامعتبر است").optional(),
  desktopFileId: z.string().trim().optional().nullable().or(z.literal("")),
  mobileFileId: z.string().trim().optional().nullable().or(z.literal("")),
  // اندازه طبیعی تصویر بنر (پیکسل) — فقط وقتی در body ارسال شود اعمال می‌شود.
  desktopWidth: bannerDimensionFieldSchema,
  desktopHeight: bannerDimensionFieldSchema,
  mobileWidth: bannerDimensionFieldSchema,
  mobileHeight: bannerDimensionFieldSchema,
  link: z.string().trim().max(500, "لینک نباید بیش از ۵۰۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  // نمایش متن/دکمه روی تصویر بنر — پیش‌فرض false (بنر گرافیکی تمیز).
  showOverlay: z.boolean({ message: "نمایش متن و دکمه روی بنر باید مقدار بولی باشد" }).optional(),
  ctaText: z.string().trim().max(120, "متن دکمه نباید بیش از ۱۲۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  // نوار زیر تصویر بنر (بدون پوشاندن تصویر): متن اختیاری + متن دکمه اختیاری.
  caption: z.string().trim().max(300, "متن بنر نباید بیش از ۳۰۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  buttonText: z.string().trim().max(120, "متن دکمه زیر بنر نباید بیش از ۱۲۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  // بازه زمانی نمایش: اختیاری/قابل‌خالی و بدون خطای ISO — نمایش فقط با isActive
  startsAt: bannerScheduleFieldSchema,
  endsAt: bannerScheduleFieldSchema,
  sortOrder: z.number().int().min(0, "ترتیب نمایش نمی‌تواند منفی باشد").optional(),
  isActive: z.boolean({ message: "وضعیت فعال باید مقدار بولی باشد" }).optional(),
});

const sortOrderBodySchema = z.object({
  updates: z.array(z.object({
    id: z.string().cuid("شناسه بنر نامعتبر است"),
    sortOrder: z.number().int().min(0, "ترتیب نمایش نمی‌تواند منفی باشد"),
  })).min(1, "حداقل یک مورد برای به‌روزرسانی الزامی است"),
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
      revalidatePath("/");
      return NextResponse.json({ ok: true });
    }

    // Handle active toggle
    if (action === "toggle-active") {
      const { isActive } = z.object({ isActive: z.boolean() }).parse(body);
      const banner = await toggleBannerActive(id, isActive, auth.session.id, ip);
      revalidatePath("/");
      return NextResponse.json(banner);
    }

    // Regular update
    // نرمال‌سازی مقادیر خالی به null؛ startsAt/endsAt دیگر در فرم ارسال نمی‌شوند
    const normalizedBody = {
      description: body.description === "" ? null : body.description,
      link: body.link === "" ? null : body.link,
      desktopFileId: body.desktopFileId === "" ? null : body.desktopFileId,
      mobileFileId: body.mobileFileId === "" ? null : body.mobileFileId,
      startsAt: body.startsAt === "" ? null : body.startsAt,
      endsAt: body.endsAt === "" ? null : body.endsAt,
    };

    // فقط فیلدهای موجود در body اعمال می‌شوند
    const mergedBody = { ...body, ...normalizedBody };

    const parsed = updateBodySchemaBase.safeParse(mergedBody);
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
    revalidatePath("/");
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
    revalidatePath("/");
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