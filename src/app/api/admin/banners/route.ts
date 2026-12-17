/**
 * GET /api/admin/banners — list banners with filters
 * POST /api/admin/banners — create new banner
 */
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdminApi } from "@/lib/auth/guard";
import {
  listBanners,
  createBanner,
  bannerScheduleFieldSchema,
  bannerDimensionFieldSchema,
} from "@/services/db/appearance";
import { z } from "zod";

const listQuerySchema = z.object({
  search: z.string().trim().optional(),
  isActive: z.coerce.boolean({ message: "وضعیت فعال نامعتبر است" }).optional(),
  page: z.coerce.number({ message: "شماره صفحه نامعتبر است" })
    .int("شماره صفحه نامعتبر است")
    .min(1, "شماره صفحه نامعتبر است")
    .default(1),
  pageSize: z.coerce.number({ message: "اندازه صفحه نامعتبر است" })
    .int("اندازه صفحه نامعتبر است")
    .min(1, "اندازه صفحه نامعتبر است")
    .max(100, "اندازه صفحه نمی‌تواند بیش از ۱۰۰ باشد")
    .default(20),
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
  description: z.string().trim().max(500, "توضیحات نباید بیش از ۵۰۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  storageProvider: z.string().trim().min(1, "منبع ذخیره‌سازی نامعتبر است").default("telegram"),
  desktopFileId: z.string().trim().optional().nullable().or(z.literal("")),
  mobileFileId: z.string().trim().optional().nullable().or(z.literal("")),
  // اندازه طبیعی تصویر بنر (پیکسل) — صفحه اصلی ارتفاع دقیق را قبل از بارگذاری
  // رزرو می‌کند (CLS صفر) و تصویر را بدون هیچ برشی نمایش می‌دهد.
  desktopWidth: bannerDimensionFieldSchema,
  desktopHeight: bannerDimensionFieldSchema,
  mobileWidth: bannerDimensionFieldSchema,
  mobileHeight: bannerDimensionFieldSchema,
  link: z.string().trim().max(500, "لینک نباید بیش از ۵۰۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  // نمایش متن/دکمه روی تصویر بنر — پیش‌فرض false (بنر گرافیکی تمیز).
  showOverlay: z.boolean({ message: "نمایش متن و دکمه روی بنر باید مقدار بولی باشد" }).optional().default(false),
  ctaText: z.string().trim().max(120, "متن دکمه نباید بیش از ۱۲۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  // نوار زیر تصویر بنر (بدون پوشاندن تصویر): متن اختیاری + متن دکمه اختیاری.
  caption: z.string().trim().max(300, "متن بنر نباید بیش از ۳۰۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  buttonText: z.string().trim().max(120, "متن دکمه زیر بنر نباید بیش از ۱۲۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  // بازه زمانی نمایش: اختیاری/قابل‌خالی و بدون خطای ISO — نمایش فقط با isActive
  startsAt: bannerScheduleFieldSchema,
  endsAt: bannerScheduleFieldSchema,
  sortOrder: z.number().int().min(0, "ترتیب نمایش نمی‌تواند منفی باشد").optional().default(0),
  isActive: z.boolean({ message: "وضعیت فعال باید مقدار بولی باشد" }).optional().default(true),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();

    // نرمال‌سازی مقادیر خالی به null (شامل بازه زمانی که دیگر ارسال نمی‌شود).
    // نام‌های جایگزین desktopImageId / mobileImageId هم پذیرفته می‌شوند تا
    // شناسه تصویر هیچ‌وقت بی‌صدا حذف نشود (F-01).
    const resolveImageId = (primary: unknown, alias: unknown): unknown => {
      if (primary !== undefined && primary !== null && primary !== "") return primary;
      if (alias !== undefined && alias !== null && alias !== "") return alias;
      return primary ?? alias ?? undefined;
    };
    const normalizedBody = {
      ...body,
      description: body.description === "" ? null : body.description,
      link: body.link === "" ? null : body.link,
      desktopFileId: resolveImageId(body.desktopFileId, body.desktopImageId),
      mobileFileId: resolveImageId(body.mobileFileId, body.mobileImageId),
      startsAt: body.startsAt === "" ? null : body.startsAt,
      endsAt: body.endsAt === "" ? null : body.endsAt,
    };

    const parsed = createBodySchemaBase.safeParse(normalizedBody);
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
    // `/` استاتیک پریرندر می‌شود — بدون این، بنر جدید تا build بعدی دیده نمی‌شود.
    revalidatePath("/");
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