/**
 * Appearance Management DB service.
 *
 * Handles SiteSetting (draft/publish workflow) and Banner CRUD with ActivityLog.
 */
import { z } from "zod";
import { getPrisma } from "@/lib/prisma";
import { logActivity } from "./activity";
import { searchVariants } from "./search";
import {
  ServiceError,
  paginate,
} from "./types";
import type { Paginated } from "./types";
import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// SiteSetting keys (appearance sections)
// ---------------------------------------------------------------------------

export const APPEARANCE_SECTIONS = [
  "appearance.general",
  "appearance.homepage",
  "appearance.header",
  "appearance.footer",
] as const;

export type AppearanceSectionKey = (typeof APPEARANCE_SECTIONS)[number];

// For z.enum compatibility - explicit tuple
export const APPEARANCE_SECTIONS_ENUM: [string, string, string, string] = [
  "appearance.general",
  "appearance.homepage",
  "appearance.header",
  "appearance.footer",
];

// ---------------------------------------------------------------------------
// Default values for each section (Mobotech Black & Yellow theme)
// ---------------------------------------------------------------------------

const DEFAULT_GENERAL = {
  siteName: "موبوتک",
  siteTagline: "فروشگاه تخصصی موبایل و گجت",
  logoFileId: null,
  logoStorageProvider: "telegram",
  mobileLogoFileId: null,
  mobileLogoStorageProvider: "telegram",
  faviconFileId: null,
  faviconStorageProvider: "telegram",
  primaryColor: "#FACC15", // yellow-400
  secondaryColor: "#0A0A0A", // neutral-950
  backgroundColor: "#0A0A0A", // neutral-950
  fontSize: "base",
  defaultTheme: "dark",
};

const DEFAULT_HOMEPAGE = {
  isEnabled: true,
  heroTitle: "به موبوتک خوش آمدید",
  heroDescription: "نخستین مرجع تخصصی خرید موبایل، تبلت و لوازم جانبی با ضمانت اصالت و بهترین قیمت",
  heroCtaText: "مشاهده محصولات",
  heroCtaLink: "/products",
  heroDesktopFileId: null,
  heroDesktopStorageProvider: "telegram",
  heroMobileFileId: null,
  heroMobileStorageProvider: "telegram",
  sectionOrder: [
    "hero",
    "mainBanner",
    "specialCategories",
    "selectedBrands",
    "newProducts",
    "featuredProducts",
    "recommendedProducts",
    "adBanners",
    "contactSection",
  ],
  sectionVisibility: {
    hero: true,
    mainBanner: true,
    specialCategories: true,
    selectedBrands: true,
    newProducts: true,
    featuredProducts: true,
    recommendedProducts: true,
    adBanners: true,
    contactSection: true,
  },
  productsPerSection: 8,
};

const DEFAULT_HEADER = {
  isSticky: true,
  showSearch: true,
  showContactButton: true,
  contactButtonText: "تماس با ما",
  contactButtonChannelId: null,
  menuLinks: [],
  backgroundColor: "#141414", // neutral-900
  textColor: "#FAFAFA", // neutral-50
};

const DEFAULT_FOOTER = {
  description: "موبوتک، مرجع تخصصی خرید موبایل و گجت در ایران. محصولات اصلی، ضمانت اصالت، ارسال سریع.",
  contactPhone: "۰۹۰۰۰۰۰۰۰۰۰",
  contactEmail: "info@mobotec.ir",
  contactAddress: "تهران، خیابان ولیعصر، کوچه ۱۲، پلاک ۴۵",
  socialLinks: {
    whatsapp: "",
    instagram: "",
    telegram: "",
    eitaa: "",
    bale: "",
    rubika: "",
  },
  copyrightText: "© ۱۴۰۵ موبوتک. تمام حقوق محفوظ است.",
  backgroundColor: "#0A0A0A", // neutral-950
  textColor: "#A3A3A3", // neutral-400
};

export const APPEARANCE_DEFAULTS: Record<AppearanceSectionKey, unknown> = {
  "appearance.general": DEFAULT_GENERAL,
  "appearance.homepage": DEFAULT_HOMEPAGE,
  "appearance.header": DEFAULT_HEADER,
  "appearance.footer": DEFAULT_FOOTER,
};

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------

export interface SiteSettingDto {
  key: string;
  draftValue: unknown;
  publishedValue: unknown;
  hasDraft: boolean;
  updatedAt: string;
}

export interface AppearanceStatusDto {
  sections: Record<AppearanceSectionKey, SiteSettingDto>;
  hasUnpublishedChanges: boolean;
}

export interface BannerDto {
  id: string;
  title: string;
  description: string | null;
  storageProvider: string;
  desktopFileId: string | null;
  mobileFileId: string | null;
  /// Intrinsic pixel size of each artwork (null when unknown) — the
  /// storefront reserves this exact height before load (CLS 0) and renders
  /// the artwork without cropping.
  desktopWidth: number | null;
  desktopHeight: number | null;
  mobileWidth: number | null;
  mobileHeight: number | null;
  link: string | null;
  /// Text/CTA overlay on the graphic — `false` keeps image-only banners clean.
  showOverlay: boolean;
  /// CTA button label; the button renders only when set.
  ctaText: string | null;
  /// Optional caption rendered in the bar BELOW the banner image.
  caption: string | null;
  /// Optional label of the gold CTA button in that below-image bar.
  buttonText: string | null;
  startsAt: string | null;
  endsAt: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Zod schemas
// ---------------------------------------------------------------------------

export const listBannersQuerySchema = z.object({
  search: z.string().trim().optional(),
  isActive: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListBannersInput = z.infer<typeof listBannersQuerySchema>;

/**
 * فیلدهای قدیمی بازه زمانی نمایش بنر (startsAt / endsAt).
 *
 * دیگر در پنل ادمین قابل ویرایش نیستند و نمایش بنر فقط با `isActive` کنترل
 * می‌شود. مقادیر `null` / `undefined` / `""` بدون هیچ خطای
 * «Invalid ISO datetime» به `null` نرمال می‌شوند؛ فقط رشته‌هایی که عمداً
 * ارسال شده‌اند و قالب ISO ندارند با پیام فارسی رد می‌شوند.
 */
export const bannerScheduleFieldSchema = z.preprocess(
  (value) => (value === "" ? null : value),
  z.string().datetime({ message: "قالب تاریخ و ساعت نامعتبر است" }).nullable().optional()
);

/**
 * اندازه طبیعی تصویر بنر (پیکسل). اختیاری/قابل‌خالی: در POST نبودِ مقدار
 * یعنی null و در PATCH یعنی «دست نخورد» — بنابراین ویرایش‌های بدون تصویر
 * جدید، اندازه‌های قبلی را حفظ می‌کنند.
 */
export const bannerDimensionFieldSchema = z
  .number({ message: "اندازه تصویر بنر نامعتبر است" })
  .int("اندازه تصویر بنر نامعتبر است")
  .min(1, "اندازه تصویر بنر نامعتبر است")
  .max(20000, "اندازه تصویر بنر نامعتبر است")
  .optional()
  .nullable();

const createBannerSchemaBase = z.object({
  title: z.string().trim().min(1, "عنوان بنر الزامی است").max(200, "عنوان نباید بیش از ۲۰۰ کاراکتر باشد"),
  description: z.string().trim().max(500, "توضیحات نباید بیش از ۵۰۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  storageProvider: z.string().trim().min(1, "منبع ذخیره‌سازی نامعتبر است").default("telegram"),
  desktopFileId: z.string().trim().optional().nullable().or(z.literal("")),
  mobileFileId: z.string().trim().optional().nullable().or(z.literal("")),
  // اندازه طبیعی تصویر بنر (پیکسل) — برای رزرو ارتفاع دقیق و بدون برش.
  desktopWidth: bannerDimensionFieldSchema,
  desktopHeight: bannerDimensionFieldSchema,
  mobileWidth: bannerDimensionFieldSchema,
  mobileHeight: bannerDimensionFieldSchema,
  link: z.string().trim().max(500, "لینک نباید بیش از ۵۰۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  // نمایش متن/دکمه روی تصویر بنر: پیش‌فرض false تا بنرهای گرافیکی (متن
  // داخل تصویر) هیچ‌وقت زیر اسکریم و دکمه پنهان نشوند.
  showOverlay: z.boolean({ message: "نمایش متن و دکمه روی بنر باید مقدار بولی باشد" }).default(false),
  ctaText: z.string().trim().max(120, "متن دکمه نباید بیش از ۱۲۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  // نوار زیر تصویر بنر (بدون پوشاندن تصویر): متن اختیاری + متن دکمه اختیاری.
  caption: z.string().trim().max(300, "متن بنر نباید بیش از ۳۰۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  buttonText: z.string().trim().max(120, "متن دکمه زیر بنر نباید بیش از ۱۲۰ کاراکتر باشد").optional().nullable().or(z.literal("")),
  startsAt: bannerScheduleFieldSchema,
  endsAt: bannerScheduleFieldSchema,
  sortOrder: z.number().int().min(0, "ترتیب نمایش نمی‌تواند منفی باشد").optional().default(0),
  isActive: z.boolean({ message: "وضعیت فعال باید مقدار بولی باشد" }).optional().default(true),
});

export const createBannerSchema = createBannerSchemaBase;

export type CreateBannerInput = z.infer<typeof createBannerSchema>;

export const updateBannerSchema = createBannerSchemaBase.partial();

export type UpdateBannerInput = z.infer<typeof updateBannerSchema>;

export const updateSortOrderSchema = z.object({
  updates: z.array(z.object({
    id: z.string().cuid("شناسه بنر نامعتبر است"),
    sortOrder: z.number().int().min(0, "ترتیب نمایش نمی‌تواند منفی باشد"),
  })).min(1, "حداقل یک مورد برای به‌روزرسانی الزامی است"),
});

// ---------------------------------------------------------------------------
// SiteSetting helpers
// ---------------------------------------------------------------------------

function getDefaultValue(key: AppearanceSectionKey): unknown {
  return APPEARANCE_DEFAULTS[key] ?? {};
}

async function ensureSiteSettingsExist(): Promise<void> {
  const prisma = getPrisma();
  const sectionKeys = [...APPEARANCE_SECTIONS];
  const existing = await prisma.siteSetting.findMany({
    where: { key: { in: sectionKeys } },
    select: { key: true },
  });
  const existingKeys = new Set(existing.map((s) => s.key));
  const missing = sectionKeys.filter((k) => !existingKeys.has(k));
  if (missing.length > 0) {
    await prisma.siteSetting.createMany({
      data: missing.map((key) => ({
        key,
        draftValue: getDefaultValue(key) as Prisma.InputJsonValue,
        publishedValue: getDefaultValue(key) as Prisma.InputJsonValue,
      })),
      skipDuplicates: true,
    });
  }
}

// ---------------------------------------------------------------------------
// Get appearance status (draft + published)
// ---------------------------------------------------------------------------

export async function getAppearanceStatus(): Promise<AppearanceStatusDto> {
  const prisma = getPrisma();
  await ensureSiteSettingsExist();

  const sectionKeys = [...APPEARANCE_SECTIONS];
  const settings = await prisma.siteSetting.findMany({
    where: { key: { in: sectionKeys } },
    select: { key: true, draftValue: true, publishedValue: true, updatedAt: true },
  });

  const sections: Record<string, SiteSettingDto> = {};
  let hasUnpublishedChanges = false;

  for (const key of APPEARANCE_SECTIONS) {
    const setting = settings.find((s) => s.key === key);
    const draftValue = setting?.draftValue ?? getDefaultValue(key as AppearanceSectionKey);
    const publishedValue = setting?.publishedValue ?? getDefaultValue(key as AppearanceSectionKey);
    const hasDraft = JSON.stringify(draftValue) !== JSON.stringify(publishedValue);
    if (hasDraft) hasUnpublishedChanges = true;

    sections[key] = {
      key,
      draftValue,
      publishedValue,
      hasDraft,
      updatedAt: setting?.updatedAt.toISOString() ?? new Date().toISOString(),
    };
  }

  return { sections: sections as AppearanceStatusDto["sections"], hasUnpublishedChanges };
}

// ---------------------------------------------------------------------------
// Get draft value for a specific section
// ---------------------------------------------------------------------------

export async function getAppearanceDraft(section: AppearanceSectionKey): Promise<unknown> {
  const prisma = getPrisma();
  await ensureSiteSettingsExist();

  const setting = await prisma.siteSetting.findUnique({
    where: { key: section },
    select: { draftValue: true },
  });

  return setting?.draftValue ?? getDefaultValue(section);
}

// ---------------------------------------------------------------------------
// Get published value for a specific section
// ---------------------------------------------------------------------------

export async function getAppearancePublished(section: AppearanceSectionKey): Promise<unknown> {
  const prisma = getPrisma();
  await ensureSiteSettingsExist();

  const setting = await prisma.siteSetting.findUnique({
    where: { key: section },
    select: { publishedValue: true },
  });

  return setting?.publishedValue ?? getDefaultValue(section);
}

// ---------------------------------------------------------------------------
// Save draft for a section
// ---------------------------------------------------------------------------

export async function saveAppearanceDraft(
  section: AppearanceSectionKey,
  data: Record<string, unknown>,
  adminId: string,
  ip?: string
): Promise<SiteSettingDto> {
  const prisma = getPrisma();
  await ensureSiteSettingsExist();

  const existing = await prisma.siteSetting.findUnique({
    where: { key: section },
    select: { draftValue: true, publishedValue: true },
  });

  const beforeData = {
    draftValue: existing?.draftValue as Prisma.JsonValue,
    publishedValue: existing?.publishedValue as Prisma.JsonValue,
  };

  const setting = await prisma.siteSetting.upsert({
    where: { key: section },
    create: {
      key: section,
      draftValue: data as Prisma.InputJsonValue,
      publishedValue: getDefaultValue(section) as Prisma.InputJsonValue,
    },
    update: {
      draftValue: data as Prisma.InputJsonValue,
    },
  });

  await logActivity({
    adminId,
    action: "UPDATE",
    module: "appearance",
    entityId: setting.id,
    before: beforeData,
    after: { draftValue: setting.draftValue, publishedValue: setting.publishedValue },
    ip,
  });

  return {
    key: setting.key,
    draftValue: setting.draftValue,
    publishedValue: setting.publishedValue,
    hasDraft: JSON.stringify(setting.draftValue) !== JSON.stringify(setting.publishedValue),
    updatedAt: setting.updatedAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Publish draft (copy draftValue -> publishedValue)
// ---------------------------------------------------------------------------

export async function publishAppearance(
  adminId: string,
  ip?: string
): Promise<AppearanceStatusDto> {
  const prisma = getPrisma();
  await ensureSiteSettingsExist();

  const sectionKeys = [...APPEARANCE_SECTIONS];
  const settings = await prisma.siteSetting.findMany({
    where: { key: { in: sectionKeys } },
    select: { id: true, key: true, draftValue: true, publishedValue: true },
  });

  await prisma.$transaction(
    settings.map((s) =>
      prisma.siteSetting.update({
        where: { id: s.id },
        data: {
          publishedValue: s.draftValue as Prisma.InputJsonValue,
        },
      })
    )
  );

  // Log the publish action
  await logActivity({
    adminId,
    action: "PUBLISH",
    module: "appearance",
    entityId: "all",
    before: { sections: settings.map((s) => ({ key: s.key, publishedValue: s.publishedValue })) },
    after: { sections: settings.map((s) => ({ key: s.key, publishedValue: s.draftValue })) },
    ip,
  });

  // Return updated status
  return getAppearanceStatus();
}

// ---------------------------------------------------------------------------
// Discard draft (reset draftValue <- publishedValue)
// ---------------------------------------------------------------------------

export async function discardAppearanceDraft(
  adminId: string,
  ip?: string
): Promise<AppearanceStatusDto> {
  const prisma = getPrisma();
  await ensureSiteSettingsExist();

  const sectionKeys = [...APPEARANCE_SECTIONS];
  const settings = await prisma.siteSetting.findMany({
    where: { key: { in: sectionKeys } },
    select: { id: true, key: true, draftValue: true, publishedValue: true },
  });

  await prisma.$transaction(
    settings.map((s) =>
      prisma.siteSetting.update({
        where: { id: s.id },
        data: {
          draftValue: s.publishedValue as Prisma.InputJsonValue,
        },
      })
    )
  );

  // Log the discard action
  await logActivity({
    adminId,
    action: "DISCARD",
    module: "appearance",
    entityId: "all",
    before: { sections: settings.map((s) => ({ key: s.key, draftValue: s.draftValue })) },
    after: { sections: settings.map((s) => ({ key: s.key, draftValue: s.publishedValue })) },
    ip,
  });

  // Return updated status
  return getAppearanceStatus();
}

// ---------------------------------------------------------------------------
// Banner CRUD
// ---------------------------------------------------------------------------

export async function listBanners(
  input: ListBannersInput
): Promise<Paginated<BannerDto>> {
  const prisma = getPrisma();
  const { search, isActive, page, pageSize } = input;

  const where: Prisma.BannerWhereInput = {};

  if (isActive !== undefined) where.isActive = isActive;

  if (search) {
    const variants = searchVariants(search);
    where.OR = variants.flatMap((v) => [
      { title: { contains: v, mode: "insensitive" } },
      { description: { contains: v, mode: "insensitive" } },
    ]);
  }

  const [items, total] = await Promise.all([
    prisma.banner.findMany({
      where,
      // ترتیب یکسان با صفحه اصلی: sortOrder asc، در ترتیب برابر جدیدترین اول.
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.banner.count({ where }),
  ]);

  return paginate(
    items.map((b) => ({
      id: b.id,
      title: b.title,
      description: b.description,
      storageProvider: b.storageProvider,
      desktopFileId: b.desktopFileId,
      mobileFileId: b.mobileFileId,
      desktopWidth: b.desktopWidth,
      desktopHeight: b.desktopHeight,
      mobileWidth: b.mobileWidth,
      mobileHeight: b.mobileHeight,
      link: b.link,
      showOverlay: b.showOverlay,
      ctaText: b.ctaText,
      caption: b.caption,
      buttonText: b.buttonText,
      startsAt: b.startsAt?.toISOString() ?? null,
      endsAt: b.endsAt?.toISOString() ?? null,
      sortOrder: b.sortOrder,
      isActive: b.isActive,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString(),
    })),
    total,
    page,
    pageSize
  );
}

export async function getBannerById(id: string): Promise<BannerDto | null> {
  const prisma = getPrisma();
  const banner = await prisma.banner.findUnique({
    where: { id },
  });
  if (!banner) return null;
  return {
    id: banner.id,
    title: banner.title,
    description: banner.description,
    storageProvider: banner.storageProvider,
    desktopFileId: banner.desktopFileId,
    mobileFileId: banner.mobileFileId,
    desktopWidth: banner.desktopWidth,
    desktopHeight: banner.desktopHeight,
    mobileWidth: banner.mobileWidth,
    mobileHeight: banner.mobileHeight,
    link: banner.link,
    showOverlay: banner.showOverlay,
    ctaText: banner.ctaText,
    caption: banner.caption,
    buttonText: banner.buttonText,
    startsAt: banner.startsAt?.toISOString() ?? null,
    endsAt: banner.endsAt?.toISOString() ?? null,
    sortOrder: banner.sortOrder,
    isActive: banner.isActive,
    createdAt: banner.createdAt.toISOString(),
    updatedAt: banner.updatedAt.toISOString(),
  };
}

export async function createBanner(
  input: CreateBannerInput,
  adminId: string,
  ip?: string
): Promise<BannerDto> {
  const prisma = getPrisma();

  const banner = await prisma.banner.create({
    data: {
      title: input.title,
      description: input.description || null,
      storageProvider: input.storageProvider,
      desktopFileId: input.desktopFileId || null,
      mobileFileId: input.mobileFileId || null,
      desktopWidth: input.desktopWidth ?? null,
      desktopHeight: input.desktopHeight ?? null,
      mobileWidth: input.mobileWidth ?? null,
      mobileHeight: input.mobileHeight ?? null,
      link: input.link || null,
      showOverlay: input.showOverlay ?? false,
      ctaText: input.ctaText || null,
      caption: input.caption || null,
      buttonText: input.buttonText || null,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    },
  });

  await logActivity({
    adminId,
    action: "CREATE",
    module: "appearance",
    entityId: banner.id,
    after: { title: banner.title, isActive: banner.isActive, sortOrder: banner.sortOrder },
    ip,
  });

  return {
    id: banner.id,
    title: banner.title,
    description: banner.description,
    storageProvider: banner.storageProvider,
    desktopFileId: banner.desktopFileId,
    mobileFileId: banner.mobileFileId,
    desktopWidth: banner.desktopWidth,
    desktopHeight: banner.desktopHeight,
    mobileWidth: banner.mobileWidth,
    mobileHeight: banner.mobileHeight,
    link: banner.link,
    showOverlay: banner.showOverlay,
    ctaText: banner.ctaText,
    caption: banner.caption,
    buttonText: banner.buttonText,
    startsAt: null,
    endsAt: null,
    sortOrder: banner.sortOrder,
    isActive: banner.isActive,
    createdAt: banner.createdAt.toISOString(),
    updatedAt: banner.updatedAt.toISOString(),
  };
}

export async function updateBanner(
  id: string,
  input: UpdateBannerInput,
  adminId: string,
  ip?: string
): Promise<BannerDto> {
  const prisma = getPrisma();

  const existing = await prisma.banner.findUnique({
    where: { id },
    select: { id: true, title: true, isActive: true, sortOrder: true },
  });
  if (!existing) {
    throw new ServiceError("بنر یافت نشد", "BANNER_NOT_FOUND");
  }

  const beforeData = {
    title: existing.title,
    isActive: existing.isActive,
    sortOrder: existing.sortOrder,
  };

  const banner = await prisma.banner.update({
    where: { id },
    data: {
      title: input.title,
      description: input.description === undefined ? undefined : (input.description || null),
      storageProvider: input.storageProvider,
      desktopFileId: input.desktopFileId === undefined ? undefined : (input.desktopFileId || null),
      mobileFileId: input.mobileFileId === undefined ? undefined : (input.mobileFileId || null),
      // فقط وقتی در body ارسال شده باشد تغییر می‌کند (ویرایش بدون تصویر جدید
      // اندازه‌های قبلی را حفظ می‌کند).
      desktopWidth: input.desktopWidth === undefined ? undefined : (input.desktopWidth ?? null),
      desktopHeight: input.desktopHeight === undefined ? undefined : (input.desktopHeight ?? null),
      mobileWidth: input.mobileWidth === undefined ? undefined : (input.mobileWidth ?? null),
      mobileHeight: input.mobileHeight === undefined ? undefined : (input.mobileHeight ?? null),
      link: input.link === undefined ? undefined : (input.link || null),
      showOverlay: input.showOverlay === undefined ? undefined : input.showOverlay,
      ctaText: input.ctaText === undefined ? undefined : (input.ctaText || null),
      caption: input.caption === undefined ? undefined : (input.caption || null),
      buttonText: input.buttonText === undefined ? undefined : (input.buttonText || null),
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    },
  });

  await logActivity({
    adminId,
    action: "UPDATE",
    module: "appearance",
    entityId: id,
    before: beforeData,
    after: { title: banner.title, isActive: banner.isActive, sortOrder: banner.sortOrder },
    ip,
  });

  return {
    id: banner.id,
    title: banner.title,
    description: banner.description,
    storageProvider: banner.storageProvider,
    desktopFileId: banner.desktopFileId,
    mobileFileId: banner.mobileFileId,
    desktopWidth: banner.desktopWidth,
    desktopHeight: banner.desktopHeight,
    mobileWidth: banner.mobileWidth,
    mobileHeight: banner.mobileHeight,
    link: banner.link,
    showOverlay: banner.showOverlay,
    ctaText: banner.ctaText,
    caption: banner.caption,
    buttonText: banner.buttonText,
    startsAt: null,
    endsAt: null,
    sortOrder: banner.sortOrder,
    isActive: banner.isActive,
    createdAt: banner.createdAt.toISOString(),
    updatedAt: banner.updatedAt.toISOString(),
  };
}

export async function toggleBannerActive(
  id: string,
  isActive: boolean,
  adminId: string,
  ip?: string
): Promise<BannerDto> {
  const prisma = getPrisma();

  const existing = await prisma.banner.findUnique({
    where: { id },
    select: { id: true, isActive: true, title: true },
  });
  if (!existing) {
    throw new ServiceError("بنر یافت نشد", "BANNER_NOT_FOUND");
  }

  const banner = await prisma.banner.update({
    where: { id },
    data: { isActive },
  });

  await logActivity({
    adminId,
    action: "UPDATE",
    module: "appearance",
    entityId: id,
    before: { isActive: existing.isActive, title: existing.title },
    after: { isActive: banner.isActive, title: banner.title },
    ip,
  });

  return {
    id: banner.id,
    title: banner.title,
    description: banner.description,
    storageProvider: banner.storageProvider,
    desktopFileId: banner.desktopFileId,
    mobileFileId: banner.mobileFileId,
    desktopWidth: banner.desktopWidth,
    desktopHeight: banner.desktopHeight,
    mobileWidth: banner.mobileWidth,
    mobileHeight: banner.mobileHeight,
    link: banner.link,
    showOverlay: banner.showOverlay,
    ctaText: banner.ctaText,
    caption: banner.caption,
    buttonText: banner.buttonText,
    startsAt: banner.startsAt?.toISOString() ?? null,
    endsAt: banner.endsAt?.toISOString() ?? null,
    sortOrder: banner.sortOrder,
    isActive: banner.isActive,
    createdAt: banner.createdAt.toISOString(),
    updatedAt: banner.updatedAt.toISOString(),
  };
}

export async function updateBannersSortOrder(
  input: z.infer<typeof updateSortOrderSchema>,
  adminId: string,
  ip?: string
): Promise<void> {
  const prisma = getPrisma();

  await prisma.$transaction(
    input.updates.map((update) =>
      prisma.banner.update({
        where: { id: update.id },
        data: { sortOrder: update.sortOrder },
      })
    )
  );

  await logActivity({
    adminId,
    action: "BULK",
    module: "appearance",
    entityId: "sort-order",
    after: { updates: input.updates },
    ip,
  });
}

export async function deleteBanner(
  id: string,
  adminId: string,
  ip?: string
): Promise<void> {
  const prisma = getPrisma();

  const existing = await prisma.banner.findUnique({
    where: { id },
    select: { id: true, title: true },
  });
  if (!existing) {
    throw new ServiceError("بنر یافت نشد", "BANNER_NOT_FOUND");
  }

  await prisma.banner.delete({ where: { id } });

  await logActivity({
    adminId,
    action: "DELETE",
    module: "appearance",
    entityId: id,
    before: { title: existing.title },
    ip,
  });
}