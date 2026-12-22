/**
 * Public Storefront Data Service (AGENTS.md §1, §2, §7).
 *
 * All DB queries live here — UI components and Client Components never call
 * Prisma directly. Reads published SiteSetting sections, ContactChannels,
 * Categories, Brands, Products and Articles for the storefront.
 *
 * Dates returned as ISO strings; prices stored as Int in Toman; images stored
 * as `storageProvider` + `fileId` only (never full URLs).
 */
import { getPrisma } from "@/lib/prisma";

import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// SiteSetting key constants
// ---------------------------------------------------------------------------

const SETTING_GENERAL = "system.general";
const SETTING_TECHNICAL = "system.technical";
const SETTING_APPEARANCE_GENERAL = "appearance.general";
const SETTING_APPEARANCE_HEADER = "appearance.header";
const SETTING_APPEARANCE_FOOTER = "appearance.footer";
const SETTING_APPEARANCE_HOMEPAGE = "appearance.homepage";

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------

export interface SiteSettingShell {
  shopName: string;
  domain: string;
  timezone: string;
  currency: string;
  maintenanceMode: boolean;
  siteName: string;
  siteTagline: string;
  logoFileId: string | null;
  logoStorageProvider: string;
  /** Intrinsic pixel size of the header/footer logo (null when unknown). */
  logoWidth: number | null;
  logoHeight: number | null;
  faviconFileId: string | null;
  faviconStorageProvider: string;
  headerSticky: boolean;
  headerShowSearch: boolean;
  headerShowContactButton: boolean;
  headerContactButtonText: string;
  headerBackgroundColor: string;
  headerTextColor: string;
  footerDescription: string;
  footerContactPhone: string | null;
  footerContactEmail: string | null;
  footerContactAddress: string | null;
  footerCopyrightText: string;
  footerBackgroundColor: string;
  footerTextColor: string;
  footerSocialLinks: Record<string, string>;
  homepageConfig: Record<string, unknown>;
}

export interface ContactChannelDto {
  id: string;
  name: string;
  type: string;
  icon: string | null;
  color: string | null;
  link: string | null;
  phoneNumber: string | null;
  identifier: string | null;
  messageTemplate: string | null;
  displayLocations: string[];
  sortOrder: number;
  isActive: boolean;
}

export interface NavCategoryDto {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  imageFileId: string | null;
  storageProvider: string;
  children: NavCategoryDto[];
}

export interface BrandDto {
  id: string;
  name: string;
  slug: string;
  logoFileId: string | null;
  storageProvider: string;
}

export interface ProductCardDto {
  id: string;
  name: string;
  slug: string;
  brandName: string | null;
  price: number | null;
  compareAtPrice: number | null;
  showPrice: boolean;
  isAvailable: boolean;
  imageFileId: string | null;
  imageStorageProvider: string;
  discountPercent: number | null;
}

export interface ArticleSummaryDto {
  id: string;
  title: string;
  slug: string;
  coverFileId: string | null;
  coverStorageProvider: string;
  publishedAt: string | null;
  status: string;
}

export interface HomepageData {
  config: Record<string, unknown>;
  banners: BannerDto[];
  categories: NavCategoryDto[];
  brands: BrandDto[];
  newestProducts: ProductCardDto[];
  featuredProducts: ProductCardDto[];
  recommendedProducts: ProductCardDto[];
  latestArticles: ArticleSummaryDto[];
}

export interface BannerDto {
  id: string;
  title: string;
  description: string | null;
  desktopFileId: string | null;
  desktopStorageProvider: string;
  mobileFileId: string | null;
  mobileStorageProvider: string;
  link: string | null;
  sortOrder: number;
  isActive: boolean;
  /// Text/CTA overlay flag — `false` renders the graphic untouched.
  showOverlay: boolean;
  /// CTA button label; rendered only when explicitly set.
  ctaText: string | null;
  /// Optional caption rendered in the bar BELOW the banner image.
  caption: string | null;
  /// Optional label of the gold CTA button in that below-image bar.
  buttonText: string | null;
  /**
   * Intrinsic pixel sizes of the two artworks (from `MediaAsset`, when the
   * row exists). The hero slider uses them to reserve the exact rendered
   * height before the image loads → zero CLS, zero cropping.
   */
  desktopWidth: number | null;
  desktopHeight: number | null;
  mobileWidth: number | null;
  mobileHeight: number | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function toBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function toJsonObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function mediaFileId(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/**
 * Intrinsic pixel size of a media file (`MediaAsset.width/height`) keyed by
 * `fileId`. Files without a Media Library row simply produce no entry — the
 * caller then falls back to its own canonical aspect ratio, so the layout
 * stays shift-free either way.
 */
async function lookupMediaSizes(
  prisma: ReturnType<typeof getPrisma>,
  fileIds: Array<string | null>,
): Promise<Map<string, { width: number; height: number }>> {
  const ids = [
    ...new Set(fileIds.filter((id): id is string => typeof id === "string" && id.length > 0)),
  ];
  const sizes = new Map<string, { width: number; height: number }>();
  if (ids.length === 0) return sizes;

  const rows = await prisma.mediaAsset.findMany({
    where: { fileId: { in: ids } },
    select: { fileId: true, width: true, height: true },
  });

  for (const row of rows) {
    if (row.width && row.height && row.width > 0 && row.height > 0) {
      sizes.set(row.fileId, { width: row.width, height: row.height });
    }
  }
  return sizes;
}

// ---------------------------------------------------------------------------
// SiteSetting shell (merged across multiple keys)
// ---------------------------------------------------------------------------

export async function getStorefrontShellData(): Promise<SiteSettingShell> {
  const prisma = getPrisma();

  const [systemGeneral, systemTechnical, appearanceGeneral, appearanceHeader, appearanceFooter, appearanceHomepage] =
    await Promise.all([
      prisma.siteSetting.findUnique({
        where: { key: SETTING_GENERAL },
        select: { publishedValue: true },
      }),
      prisma.siteSetting.findUnique({
        where: { key: SETTING_TECHNICAL },
        select: { publishedValue: true },
      }),
      prisma.siteSetting.findUnique({
        where: { key: SETTING_APPEARANCE_GENERAL },
        select: { publishedValue: true },
      }),
      prisma.siteSetting.findUnique({
        where: { key: SETTING_APPEARANCE_HEADER },
        select: { publishedValue: true },
      }),
      prisma.siteSetting.findUnique({
        where: { key: SETTING_APPEARANCE_FOOTER },
        select: { publishedValue: true },
      }),
      prisma.siteSetting.findUnique({
        where: { key: SETTING_APPEARANCE_HOMEPAGE },
        select: { publishedValue: true },
      }),
    ]);

  const sysGen = toJsonObject(systemGeneral?.publishedValue);
  const sysTech = toJsonObject(systemTechnical?.publishedValue);
  const appGen = toJsonObject(appearanceGeneral?.publishedValue);
  const appHeader = toJsonObject(appearanceHeader?.publishedValue);
  const appFooter = toJsonObject(appearanceFooter?.publishedValue);
  const appHome = toJsonObject(appearanceHomepage?.publishedValue);

  // Intrinsic logo size (only queried when a dynamic logo is configured) —
  // lets the header/footer render the logo with explicit width/height so it
  // never shifts the layout while loading.
  const logoFileId = mediaFileId(appGen.logoFileId);
  const logoMeta = logoFileId
    ? await prisma.mediaAsset.findUnique({
        where: { fileId: logoFileId },
        select: { width: true, height: true },
      })
    : null;

  return {
    shopName: toString(sysGen.shopName, "موبوتک"),
    domain: toString(sysGen.domain, "mobotec.ir"),
    timezone: toString(sysGen.timezone, "Asia/Tehran"),
    currency: toString(sysGen.currency, "تومان"),
    maintenanceMode: toBoolean(sysTech.maintenanceMode, false),
    siteName: toString(appGen.siteName, "موبوتک"),
    siteTagline: toString(appGen.siteTagline, ""),
    logoFileId,
    logoStorageProvider: toString(appGen.logoStorageProvider, "telegram"),
    logoWidth: logoMeta?.width ?? null,
    logoHeight: logoMeta?.height ?? null,
    faviconFileId: mediaFileId(appGen.faviconFileId),
    faviconStorageProvider: toString(appGen.faviconStorageProvider, "telegram"),
    headerSticky: toBoolean(appHeader.isSticky, true),
    headerShowSearch: toBoolean(appHeader.showSearch, true),
    headerShowContactButton: toBoolean(appHeader.showContactButton, true),
    headerContactButtonText: toString(appHeader.contactButtonText, "تماس با ما"),
    headerBackgroundColor: toString(appHeader.backgroundColor, "#141414"),
    headerTextColor: toString(appHeader.textColor, "#FAFAFA"),
    footerDescription: toString(appFooter.description, ""),
    footerContactPhone: toString(appFooter.contactPhone, ""),
    footerContactEmail: toString(appFooter.contactEmail, ""),
    footerContactAddress: toString(appFooter.contactAddress, ""),
    footerCopyrightText: toString(appFooter.copyrightText, "© ۱۴۰۵ موبوتک. تمام حقوق محفوظ است."),
    footerBackgroundColor: toString(appFooter.backgroundColor, "#0A0A0A"),
    footerTextColor: toString(appFooter.textColor, "#A3A3A3"),
    footerSocialLinks: toJsonObject(appFooter.socialLinks) as Record<string, string>,
    homepageConfig: appHome,
  };
}

// ---------------------------------------------------------------------------
// Admin-configured social links (Appearance → Footer) for the product page
// ---------------------------------------------------------------------------

export interface PublicSocialSettings {
  /** Non-empty social links only, e.g. `{ whatsapp: "0912…", telegram: "@mobotec" }`. */
  socialLinks: Record<string, string>;
  domain: string;
  shopName: string;
}

/**
 * Reads the admin-configured social links (Appearance → Footer `socialLinks`)
 * plus the site origin needed to build absolute product URLs for pre-filled
 * inquiry messages. Empty strings are dropped so callers can render only the
 * platforms the admin actually filled in.
 */
export async function getPublicSocialSettings(): Promise<PublicSocialSettings> {
  const prisma = getPrisma();

  const [systemGeneral, appearanceFooter] = await Promise.all([
    prisma.siteSetting.findUnique({
      where: { key: SETTING_GENERAL },
      select: { publishedValue: true },
    }),
    prisma.siteSetting.findUnique({
      where: { key: SETTING_APPEARANCE_FOOTER },
      select: { publishedValue: true },
    }),
  ]);

  const sysGen = toJsonObject(systemGeneral?.publishedValue);
  const appFooter = toJsonObject(appearanceFooter?.publishedValue);

  const raw = toJsonObject(appFooter.socialLinks);
  const socialLinks: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string" && value.trim().length > 0) {
      socialLinks[key] = value.trim();
    }
  }

  return {
    socialLinks,
    domain: toString(sysGen.domain, "mobotec.ir"),
    shopName: toString(sysGen.shopName, "موبوتک"),
  };
}

// ---------------------------------------------------------------------------
// Contact channels grouped by display location
// ---------------------------------------------------------------------------

export async function getContactChannelsByLocation(): Promise<{
  header: ContactChannelDto[];
  footer: ContactChannelDto[];
  floating: ContactChannelDto[];
}> {
  const prisma = getPrisma();

  const rows = await prisma.contactChannel.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
  });

  const byLocation: { header: ContactChannelDto[]; footer: ContactChannelDto[]; floating: ContactChannelDto[] } = {
    header: [],
    footer: [],
    floating: [],
  };

  for (const row of rows) {
    const dto: ContactChannelDto = {
      id: row.id,
      name: row.name,
      type: row.type,
      icon: row.icon,
      color: row.color,
      link: row.link,
      phoneNumber: row.phoneNumber,
      identifier: row.identifier,
      messageTemplate: row.messageTemplate,
      displayLocations: row.displayLocations,
      sortOrder: row.sortOrder,
      isActive: row.isActive,
    };

    for (const loc of row.displayLocations) {
      if (loc in byLocation) {
        byLocation[loc as keyof typeof byLocation].push(dto);
      }
    }
  }

  return byLocation;
}

// ---------------------------------------------------------------------------
// Category tree for navigation
// ---------------------------------------------------------------------------

export async function getNavCategories(): Promise<NavCategoryDto[]> {
  const prisma = getPrisma();

  const rows = await prisma.category.findMany({
    where: { deletedAt: null, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      slug: true,
      icon: true,
      imageFileId: true,
      storageProvider: true,
      parentId: true,
    },
  });

  const byId = new Map<string, NavCategoryDto>();
  const roots: NavCategoryDto[] = [];

  for (const row of rows) {
    const dto: NavCategoryDto = {
      id: row.id,
      name: row.name,
      slug: row.slug,
      icon: row.icon,
      imageFileId: row.imageFileId,
      storageProvider: row.storageProvider,
      children: [],
    };
    byId.set(row.id, dto);
  }

  for (const dto of byId.values()) {
    const row = rows.find((r) => r.id === dto.id)!;
    if (row.parentId && byId.has(row.parentId)) {
      byId.get(row.parentId)!.children.push(dto);
    } else {
      roots.push(dto);
    }
  }

  return roots;
}

// ---------------------------------------------------------------------------
// Brands
// ---------------------------------------------------------------------------

export async function getActiveBrands(limit = 20): Promise<BrandDto[]> {
  const prisma = getPrisma();

  const rows = await prisma.brand.findMany({
    where: { deletedAt: null, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    take: limit,
    select: { id: true, name: true, slug: true, logoFileId: true, storageProvider: true },
  });

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    logoFileId: mediaFileId(r.logoFileId),
    storageProvider: r.storageProvider,
  }));
}

// ---------------------------------------------------------------------------
// Products (card DTO)
// ---------------------------------------------------------------------------

export async function getNewestProducts(limit = 8): Promise<ProductCardDto[]> {
  return getProductsCardDto({
    where: { deletedAt: null, status: "PUBLISHED", isAvailable: true },
    orderBy: [{ createdAt: "desc" }],
    limit,
  });
}

export async function getFeaturedProducts(limit = 8): Promise<ProductCardDto[]> {
  return getProductsCardDto({
    where: { deletedAt: null, status: "PUBLISHED", isAvailable: true, isFeatured: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    limit,
  });
}

export async function getRecommendedProducts(limit = 8): Promise<ProductCardDto[]> {
  return getProductsCardDto({
    where: { deletedAt: null, status: "PUBLISHED", isAvailable: true, isRecommended: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    limit,
  });
}

async function getProductsCardDto({
  where,
  orderBy,
  limit,
}: {
  where: Prisma.ProductWhereInput;
  orderBy: Prisma.ProductOrderByWithRelationInput | Prisma.ProductOrderByWithRelationInput[];
  limit: number;
}): Promise<ProductCardDto[]> {
  const prisma = getPrisma();

  const rows = await prisma.product.findMany({
    where,
    orderBy,
    take: limit,
    select: {
      id: true,
      name: true,
      slug: true,
      price: true,
      compareAtPrice: true,
      showPrice: true,
      isAvailable: true,
      images: {
        where: { isPrimary: true },
        take: 1,
        orderBy: { sortOrder: "asc" },
        select: { fileId: true, storageProvider: true },
      },
      brand: { select: { name: true } },
    },
  });

  return rows.map((r) => {
    const price = r.price;
    const compareAtPrice = r.compareAtPrice;
    const discountPercent =
      price && compareAtPrice && compareAtPrice > price
        ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100)
        : null;

    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      brandName: r.brand && r.brand.name.trim() !== "بدون برند" ? r.brand.name : null,
      price,
      compareAtPrice,
      showPrice: r.showPrice,
      isAvailable: r.isAvailable,
      imageFileId: mediaFileId(r.images[0]?.fileId),
      imageStorageProvider: r.images[0]?.storageProvider ?? "telegram",
      discountPercent,
    };
  });
}

// ---------------------------------------------------------------------------
// Articles
// ---------------------------------------------------------------------------

export async function getLatestArticles(limit = 3): Promise<ArticleSummaryDto[]> {
  const prisma = getPrisma();

  const rows = await prisma.article.findMany({
    where: { deletedAt: null, status: "PUBLISHED" },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: limit,
    select: { id: true, title: true, slug: true, coverFileId: true, storageProvider: true, publishedAt: true, status: true },
  });

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    coverFileId: mediaFileId(r.coverFileId),
    coverStorageProvider: r.storageProvider,
    publishedAt: r.publishedAt?.toISOString() ?? null,
    status: r.status,
  }));
}

// ---------------------------------------------------------------------------
// Combined homepage data
// ---------------------------------------------------------------------------

export async function getHomepageData(): Promise<HomepageData> {
  const [config, banners, categories, brands, newestProducts, featuredProducts, recommendedProducts, latestArticles] =
    await Promise.all([
      Promise.resolve({}),
      getActiveBanners(),
      getNavCategories(),
      getActiveBrands(),
      getNewestProducts(8),
      getFeaturedProducts(8),
      getRecommendedProducts(8),
      getLatestArticles(3),
    ]);

  return {
    config,
    banners,
    categories,
    brands,
    newestProducts,
    featuredProducts,
    recommendedProducts,
    latestArticles,
  };
}

// ---------------------------------------------------------------------------
// Banners (active + date-valid)
// ---------------------------------------------------------------------------

async function getActiveBanners(): Promise<BannerDto[]> {
  const prisma = getPrisma();
  const now = new Date();

  const rows = await prisma.banner.findMany({
    where: {
      isActive: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
      ],
    },
    // بنرهای فعال با sortOrder پایین‌تر (مثلاً ۰) اول نمایش داده می‌شوند؛
    // در ترتیب برابر، جدیدترین اول (sortOrder asc, createdAt desc).
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      title: true,
      description: true,
      desktopFileId: true,
      storageProvider: true,
      mobileFileId: true,
      // Intrinsic artwork size — stored on the Banner row itself (banner
      // crops skip the Media Library, so there is no MediaAsset row).
      desktopWidth: true,
      desktopHeight: true,
      mobileWidth: true,
      mobileHeight: true,
      link: true,
      sortOrder: true,
      isActive: true,
      showOverlay: true,
      ctaText: true,
      caption: true,
      buttonText: true,
    },
  });

  // Intrinsic sizes of both artworks: the Banner row is authoritative (the
  // crop modal records the exact exported size on upload); the MediaAsset
  // lookup only covers fileIds that happen to be library assets. Null → the
  // slider falls back to the canonical slot ratio and renders with
  // `object-contain`, so an unknown size can letterbox but NEVER crop.
  const sizes = await lookupMediaSizes(
    prisma,
    rows.flatMap((r) => [r.desktopFileId, r.mobileFileId]),
  );

  return rows.map((r) => {
    const desktopSize = r.desktopFileId ? sizes.get(r.desktopFileId) : undefined;
    const mobileSize = r.mobileFileId ? sizes.get(r.mobileFileId) : undefined;

    return {
      id: r.id,
      title: r.title,
      description: r.description,
      desktopFileId: mediaFileId(r.desktopFileId),
      desktopStorageProvider: r.storageProvider,
      mobileFileId: mediaFileId(r.mobileFileId),
      mobileStorageProvider: r.storageProvider,
      link: r.link,
      sortOrder: r.sortOrder,
      isActive: r.isActive,
      showOverlay: r.showOverlay,
      ctaText: r.ctaText,
      caption: r.caption,
      buttonText: r.buttonText,
      desktopWidth: r.desktopWidth ?? desktopSize?.width ?? null,
      desktopHeight: r.desktopHeight ?? desktopSize?.height ?? null,
      mobileWidth: r.mobileWidth ?? mobileSize?.width ?? null,
      mobileHeight: r.mobileHeight ?? mobileSize?.height ?? null,
    };
  });
}
