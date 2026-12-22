/**
 * Public Content Data Service — AGENTS.md §1, §2, §7.
 *
 * All DB queries live here — UI components and Client Components never call
 * Prisma directly. Reads published Pages, Articles, FAQs and ContactChannels
 * for the public storefront.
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
const SETTING_APPEARANCE_FOOTER = "appearance.footer";

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------

export interface PageDto {
  id: string;
  title: string;
  slug: string;
  content: unknown; // ContentBlock[] JSON — rendered by ContentBlockRenderer
  seo: Record<string, unknown>;
  status: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ArticleDto {
  id: string;
  title: string;
  slug: string;
  /** ContentBlock[] JSON — normalize with `parseContentBlocks()` before rendering. */
  content: unknown;
  coverFileId: string | null;
  coverStorageProvider: string;
  /** Optional HTML5 video (direct media URL) — null when absent. */
  videoUrl: string | null;
  videoPoster: string | null;
  videoCaption: string | null;
  authorId: string;
  authorName: string;
  category: string | null;
  tags: string[];
  seo: Record<string, unknown>;
  publishedAt: string | null;
  status: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ArticleSummaryDto {
  id: string;
  title: string;
  slug: string;
  coverFileId: string | null;
  coverStorageProvider: string;
  authorName: string;
  category: string | null;
  tags: string[];
  publishedAt: string | null;
  status: string;
}

export interface FaqDto {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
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

export interface ContactPageData {
  shell: {
    shopName: string;
    domain: string;
    timezone: string;
    currency: string;
    /** Store contact details — rendered only when actually set in Admin. */
    contactPhone: string | null;
    contactEmail: string | null;
    contactAddress: string | null;
    footerDescription: string;
    footerContactPhone: string | null;
    footerContactEmail: string | null;
    footerContactAddress: string | null;
    footerCopyrightText: string;
    footerSocialLinks: Record<string, string>;
  };
  footerChannels: ContactChannelDto[];
  contactChannels: ContactChannelDto[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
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

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

export async function getPublicPageBySlug(
  slug: string,
): Promise<PageDto | null> {
  const prisma = getPrisma();

  const row = await prisma.page.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      slug: true,
      content: true,
      seo: true,
      status: true,
      deletedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!row || row.deletedAt || row.status !== "PUBLISHED") return null;

  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    content: row.content,
    seo: toJsonObject(row.seo),
    status: row.status,
    deletedAt: null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Articles
// ---------------------------------------------------------------------------

export interface ArticlesQueryOptions {
  category?: string | null;
  search?: string | null;
  page?: number | string;
  pageSize?: number | string;
}

export interface ArticlesListResult {
  items: ArticleSummaryDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export async function getPublicArticles(
  options: ArticlesQueryOptions = {},
): Promise<ArticlesListResult> {
  const prisma = getPrisma();

  const {
    category,
    search,
    page = 1,
    pageSize = 20,
  } = options;

  const pageNum = Math.max(1, Math.floor(Number(page) || 1));
  const pageSizeNum = Math.max(1, Math.min(100, Math.floor(Number(pageSize) || 20)));

  const where: Prisma.ArticleWhereInput = {
    deletedAt: null,
    status: "PUBLISHED",
  };

  if (category) {
    where.category = category;
  }

  if (search && search.trim()) {
    const searchTerm = search.trim();
    where.OR = [
      { title: { contains: searchTerm, mode: "insensitive" } },
      { slug: { contains: searchTerm, mode: "insensitive" } },
      { tags: { has: searchTerm } },
    ];
  }

  const [rows, total] = await Promise.all([
    prisma.article.findMany({
      where,
      select: {
        id: true,
        title: true,
        slug: true,
        coverFileId: true,
        storageProvider: true,
        authorId: true,
        author: { select: { username: true } },
        category: true,
        tags: true,
        publishedAt: true,
        status: true,
        createdAt: true,
      },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      skip: (pageNum - 1) * pageSizeNum,
      take: pageSizeNum,
    }),
    prisma.article.count({ where }),
  ]);

  const items: ArticleSummaryDto[] = rows.map((r) => ({
    id: r.id,
    title: r.title,
    slug: r.slug,
    coverFileId: mediaFileId(r.coverFileId),
    coverStorageProvider: r.storageProvider,
    authorName: r.author?.username === "admin" ? "موبوتک" : (r.author?.username ?? "—"),
    category: r.category ?? null,
    tags: r.tags,
    publishedAt: r.publishedAt?.toISOString() ?? null,
    status: r.status,
  }));

  return {
    items,
    total,
    page: pageNum,
    pageSize: pageSizeNum,
    totalPages:
      pageSizeNum > 0 ? Math.max(1, Math.ceil(total / pageSizeNum)) : 1,
  };
}

export async function getPublicArticleBySlug(
  slug: string,
): Promise<ArticleDto | null> {
  const prisma = getPrisma();

  const row = await prisma.article.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      slug: true,
      content: true,
      coverFileId: true,
      storageProvider: true,
      videoUrl: true,
      videoPoster: true,
      videoCaption: true,
      authorId: true,
      author: { select: { username: true } },
      category: true,
      tags: true,
      seo: true,
      publishedAt: true,
      status: true,
      deletedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!row || row.deletedAt || row.status !== "PUBLISHED") return null;

  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    content: row.content,
    coverFileId: mediaFileId(row.coverFileId),
    coverStorageProvider: row.storageProvider,
    videoUrl: row.videoUrl,
    videoPoster: row.videoPoster,
    videoCaption: row.videoCaption,
    authorId: row.authorId,
    authorName: row.author?.username === "admin" ? "موبوتک" : (row.author?.username ?? "—"),
    category: row.category ?? null,
    tags: row.tags,
    seo: toJsonObject(row.seo),
    publishedAt: row.publishedAt?.toISOString() ?? null,
    status: row.status,
    deletedAt: null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Distinct categories of published articles (for the blog filter dropdown). */
export async function getPublicArticleCategories(): Promise<string[]> {
  const prisma = getPrisma();

  const rows = await prisma.article.findMany({
    where: { deletedAt: null, status: "PUBLISHED", category: { not: null } },
    select: { category: true },
    distinct: ["category"],
    orderBy: { category: "asc" },
  });

  return rows
    .map((r) => r.category)
    .filter((c): c is string => typeof c === "string" && c.trim().length > 0);
}

// ---------------------------------------------------------------------------
// FAQs
// ---------------------------------------------------------------------------

export async function getPublicFaqs(): Promise<FaqDto[]> {
  const prisma = getPrisma();

  const rows = await prisma.faq.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      question: true,
      answer: true,
      category: true,
      sortOrder: true,
      isActive: true,
      createdAt: true,
    },
  });

  return rows.map((r) => ({
    id: r.id,
    question: r.question,
    answer: r.answer,
    category: r.category ?? null,
    sortOrder: r.sortOrder,
    isActive: r.isActive,
    createdAt: r.createdAt.toISOString(),
  }));
}

// ---------------------------------------------------------------------------
// Contact Page Data
// ---------------------------------------------------------------------------

export async function getContactPageData(): Promise<ContactPageData> {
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

  const nonEmpty = (value: unknown): string | null => {
    const text = toString(value, "").trim();
    return text.length > 0 ? text : null;
  };

  const shell = {
    shopName: toString(sysGen.shopName, "موبوتک"),
    domain: toString(sysGen.domain, "mobotec.ir"),
    timezone: toString(sysGen.timezone, "Asia/Tehran"),
    currency: toString(sysGen.currency, "تومان"),
    // Admin system settings win; footer appearance is the fallback.
    contactPhone:
      nonEmpty(sysGen.contactPhone) ?? nonEmpty(appFooter.contactPhone),
    contactEmail:
      nonEmpty(sysGen.contactEmail) ?? nonEmpty(appFooter.contactEmail),
    contactAddress:
      nonEmpty(sysGen.contactAddress) ?? nonEmpty(appFooter.contactAddress),
    footerDescription: toString(appFooter.description, ""),
    footerContactPhone: toString(appFooter.contactPhone, ""),
    footerContactEmail: toString(appFooter.contactEmail, ""),
    footerContactAddress: toString(appFooter.contactAddress, ""),
    footerCopyrightText: toString(appFooter.copyrightText, "© ۱۴۰۵ موبوتک. تمام حقوق محفوظ است."),
    footerSocialLinks: toJsonObject(appFooter.socialLinks) as Record<string, string>,
  };

  const allChannels = await prisma.contactChannel.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      type: true,
      icon: true,
      color: true,
      link: true,
      phoneNumber: true,
      identifier: true,
      messageTemplate: true,
      displayLocations: true,
      sortOrder: true,
      isActive: true,
    },
  });

  const mapChannel = (row: typeof allChannels[number]): ContactChannelDto => ({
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
  });

  const contactChannels = allChannels.filter((c) =>
    c.displayLocations.includes("contact"),
  ).map(mapChannel);

  const footerChannels = allChannels.filter((c) =>
    c.displayLocations.includes("footer"),
  ).map(mapChannel);

  return { shell, footerChannels, contactChannels };
}
