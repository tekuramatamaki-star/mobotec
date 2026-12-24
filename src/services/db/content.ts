/**
 * Content Management DB service (Pages, Articles, FAQ).
 *
 * - Pages: static pages with slug, content blocks, SEO, soft delete
 * - Articles: blog posts with cover image, category, tags, author, publish workflow
 * - FAQ: questions/answers grouped by category with sortOrder
 *
 * All mutations log to ActivityLog (AGENTS.md §7).
 */
import { z } from "zod";

import { getPrisma } from "@/lib/prisma";
import { safeMediaUrl } from "@/lib/media";

import { logActivity } from "./activity";
import { ensureUniqueSlug, slugify } from "./slug";
import { searchVariants } from "./search";
import {
  ServiceError,
  intSchema,
  parseSeo,
  seoSchema,
  type SeoFields,
} from "./types";

import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// Content Blocks (structured JSON for ContentBlockEditor)
// ---------------------------------------------------------------------------

export const CONTENT_BLOCK_TYPES = [
  "heading",
  "paragraph",
  "image",
  "list",
  "button",
  "table",
  "video",
  "quote",
] as const;

export type ContentBlockType = (typeof CONTENT_BLOCK_TYPES)[number];

export interface ContentBlock {
  id: string;
  type: ContentBlockType;
  data: Record<string, unknown>;
}

export const contentBlockSchema = z.object({
  id: z.string(),
  type: z.enum(CONTENT_BLOCK_TYPES),
  data: z.record(z.string(), z.unknown()),
});

export const contentBlocksSchema = z.array(contentBlockSchema);

export function parseContentBlocks(value: unknown): ContentBlock[] {
  const parsed = contentBlocksSchema.safeParse(value ?? []);
  return parsed.success ? parsed.data : [];
}

// ---------------------------------------------------------------------------
// DTOs (JSON-serializable — dates are ISO strings)
// ---------------------------------------------------------------------------

export interface PageDto {
  id: string;
  title: string;
  slug: string;
  content: ContentBlock[];
  seo: SeoFields;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ArticleDto {
  id: string;
  title: string;
  slug: string;
  content: ContentBlock[];
  coverFileId: string | null;
  storageProvider: string;
  /** Optional HTML5 video (direct media URL) — null when the article has none. */
  videoUrl: string | null;
  videoPoster: string | null;
  videoCaption: string | null;
  authorId: string;
  authorName: string;
  category: string | null;
  tags: string[];
  seo: SeoFields;
  publishedAt: string | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FaqDto {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Internal row types
// ---------------------------------------------------------------------------

interface PageRow {
  id: string;
  title: string;
  slug: string;
  content: unknown;
  seo: unknown;
  status: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface ArticleRow {
  id: string;
  title: string;
  slug: string;
  content: unknown;
  coverFileId: string | null;
  storageProvider: string;
  videoUrl: string | null;
  videoPoster: string | null;
  videoCaption: string | null;
  authorId: string;
  category: string | null;
  tags: string[];
  seo: unknown;
  publishedAt: Date | null;
  status: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface FaqRow {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// ---------------------------------------------------------------------------
// DTO converters
// ---------------------------------------------------------------------------

function toPageDto(row: PageRow): PageDto {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    content: parseContentBlocks(row.content),
    seo: parseSeo(row.seo),
    status: row.status as PageDto["status"],
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toArticleDto(row: ArticleRow): ArticleDto {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    content: parseContentBlocks(row.content),
    coverFileId: row.coverFileId,
    storageProvider: row.storageProvider,
    videoUrl: row.videoUrl,
    videoPoster: row.videoPoster,
    videoCaption: row.videoCaption,
    authorId: row.authorId,
    authorName: "موبوتک",
    category: row.category,
    tags: row.tags,
    seo: parseSeo(row.seo),
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    status: row.status as ArticleDto["status"],
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toFaqDto(row: FaqRow): FaqDto {
  return {
    id: row.id,
    question: row.question,
    answer: row.answer,
    category: row.category,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Input schemas
// ---------------------------------------------------------------------------

export interface PageInput {
  title: string;
  slug?: string;
  content?: ContentBlock[];
  seo?: SeoFields;
  status?: "DRAFT" | "PUBLISHED" | "ARCHIVED";
}

const pageInputSchema = z.object({
  title: z.string().trim().min(1, "عنوان صفحه الزامی است").max(200),
  slug: z.string().trim().max(200).optional(),
  content: contentBlocksSchema.optional(),
  seo: seoSchema.optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"] as const).optional(),
});

export type ParsedPageInput = z.infer<typeof pageInputSchema>;

function parsePageInput(input: PageInput): ParsedPageInput {
  const result = pageInputSchema.safeParse(input);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(first?.message ?? "اطلاعات واردشده نامعتبر است", "VALIDATION");
  }
  return result.data;
}

export interface ArticleInput {
  title: string;
  slug?: string;
  content?: ContentBlock[];
  coverFileId?: string | null;
  storageProvider?: string;
  /** Optional HTML5 video fields (direct media URL + poster + caption). */
  videoUrl?: string | null;
  videoPoster?: string | null;
  videoCaption?: string | null;
  category?: string | null;
  tags?: string[];
  seo?: SeoFields;
  publishedAt?: string | null;
  status?: "DRAFT" | "PUBLISHED" | "ARCHIVED";
}

/**
 * Zod field factory for a safe media URL (`http(s)://` or same-origin
 * relative like `/api/media/...`). Empty string and null both mean "no value";
 * anything else must pass `safeMediaUrl()` (blocks `javascript:` etc.).
 *
 * Shared by the admin API routes (POST/PATCH articles) and the DB service so
 * the exact same rule is enforced at every entry point.
 */
export const safeMediaUrlField = (label: string) =>
  z
    .string()
    .trim()
    .max(2048)
    .refine((value) => value.length === 0 || safeMediaUrl(value) !== null, {
      message: `${label} نامعتبر است (فقط http://، https:// یا مسیر نسبی مثل /api/media/... مجاز است)`,
    })
    .nullable()
    .optional();

const articleInputSchema = z.object({
  title: z.string().trim().min(1, "عنوان مقاله الزامی است").max(200),
  slug: z.string().trim().max(200).optional(),
  content: contentBlocksSchema.optional(),
  coverFileId: z.string().trim().min(1).max(256).nullable().optional(),
  storageProvider: z.string().trim().max(32).optional(),
  videoUrl: safeMediaUrlField("لینک مستقیم ویدیو HTML5"),
  videoPoster: safeMediaUrlField("لینک تصویر پوستر ویدیو"),
  videoCaption: z.string().trim().max(500).nullable().optional(),
  category: z.string().trim().max(120).nullable().optional(),
  tags: z.array(z.string().trim().max(60)).max(20).optional(),
  seo: seoSchema.optional(),
  publishedAt: z.string().datetime().nullable().optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"] as const).optional(),
});

export type ParsedArticleInput = z.infer<typeof articleInputSchema>;

function parseArticleInput(input: ArticleInput): ParsedArticleInput {
  const result = articleInputSchema.safeParse(input);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(first?.message ?? "اطلاعات واردشده نامعتبر است", "VALIDATION");
  }
  return result.data;
}

export interface FaqInput {
  question: string;
  answer: string;
  category?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}

const faqInputSchema = z.object({
  question: z.string().trim().min(1, "سؤال الزامی است").max(500),
  answer: z.string().trim().min(1, "پاسخ الزامی است").max(5000),
  category: z.string().trim().max(120).nullable().optional(),
  sortOrder: intSchema.optional(),
  isActive: z.boolean().optional(),
});

export type ParsedFaqInput = z.infer<typeof faqInputSchema>;

function parseFaqInput(input: FaqInput): ParsedFaqInput {
  const result = faqInputSchema.safeParse(input);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(first?.message ?? "اطلاعات واردشده نامعتبر است", "VALIDATION");
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Slug uniqueness (includes soft-deleted rows)
// ---------------------------------------------------------------------------

async function assertPageSlugFree(slug: string, excludeId?: string): Promise<void> {
  const clash = await getPrisma().page.findFirst({
    where: { slug, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true, deletedAt: true },
  });
  if (clash) {
    throw new ServiceError(
      `اسلاگ «${slug}» قبلاً استفاده شده است${clash.deletedAt ? " (حتی در سطل زباله)" : ""}`,
      "SLUG_TAKEN",
    );
  }
}

async function assertArticleSlugFree(slug: string, excludeId?: string): Promise<void> {
  const clash = await getPrisma().article.findFirst({
    where: { slug, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { id: true, deletedAt: true },
  });
  if (clash) {
    throw new ServiceError(
      `اسلاگ «${slug}» قبلاً استفاده شده است${clash.deletedAt ? " (حتی در سطل زباله)" : ""}`,
      "SLUG_TAKEN",
    );
  }
}

// ---------------------------------------------------------------------------
// Snapshots for ActivityLog
// ---------------------------------------------------------------------------

function pageSnapshot(row: PageDto): Record<string, unknown> {
  return {
    title: row.title,
    slug: row.slug,
    status: row.status,
    content: row.content,
  };
}

function articleSnapshot(row: ArticleDto): Record<string, unknown> {
  return {
    title: row.title,
    slug: row.slug,
    status: row.status,
    category: row.category,
    tags: row.tags,
    coverFileId: row.coverFileId,
    publishedAt: row.publishedAt,
  };
}

function faqSnapshot(row: FaqDto): Record<string, unknown> {
  return {
    question: row.question,
    answer: row.answer,
    category: row.category,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
  };
}

// ---------------------------------------------------------------------------
// Standard Mobotech pages to seed/ensure
// ---------------------------------------------------------------------------

export const STANDARD_PAGES: Omit<PageInput, "status">[] = [
  {
    title: "درباره ما",
    slug: "about-us",
    content: [
      { id: "1", type: "heading", data: { level: 2, text: "درباره ما" } },
      { id: "2", type: "paragraph", data: { text: "متن پیش‌فرض درباره ما. این متن را در مدیریت محتوا ویرایش کنید." } },
    ],
    seo: { title: "درباره ما | ماپتک", description: "معرفی شرکت ماپتک، تاریخچه، ماموریت و ارزش‌ها." },
  },
  {
    title: "تماس با ما",
    slug: "contact-us",
    content: [
      { id: "1", type: "heading", data: { level: 2, text: "تماس با ما" } },
      { id: "2", type: "paragraph", data: { text: "اطلاعات تماس و فرم ارتباطی در اینجا قرار می‌گیرد." } },
    ],
    seo: { title: "تماس با ما | ماپتک", description: "راه‌های ارتباطی با پشتیبانی و فروش ماپتک." },
  },
  {
    title: "قوانین و مقررات",
    slug: "terms",
    content: [
      { id: "1", type: "heading", data: { level: 2, text: "قوانین و مقررات استفاده" } },
      { id: "2", type: "paragraph", data: { text: "متن پیش‌فرض قوانین و مقررات. این متن را در مدیریت محتوا ویرایش کنید." } },
    ],
    seo: { title: "قوانین و مقررات | ماپتک", description: "شرایط و قوانین استفاده از خدمات ماپتک." },
  },
  {
    title: "شرایط ضمانت",
    slug: "warranty",
    content: [
      { id: "1", type: "heading", data: { level: 2, text: "شرایط ضمانت" } },
      { id: "2", type: "paragraph", data: { text: "متن پیش‌فرض شرایط ضمانت. این متن را در مدیریت محتوا ویرایش کنید." } },
    ],
    seo: { title: "شرایط ضمانت | ماپتک", description: "شرایط و مدت‌زمان ضمانت محصولات ماپتک." },
  },
  {
    title: "حریم خصوصی",
    slug: "privacy",
    content: [
      { id: "1", type: "heading", data: { level: 2, text: "سیاست حریم خصوصی" } },
      { id: "2", type: "paragraph", data: { text: "متن پیش‌فرض سیاست حریم خصوصی. این متن را در مدیریت محتوا ویرایش کنید." } },
    ],
    seo: { title: "حریم خصوصی | ماپتک", description: "نحوه جمع‌آوری، استفاده و حفاظت از اطلاعات کاربران." },
  },
  {
    title: "راهنمای خرید",
    slug: "buying-guide",
    content: [
      { id: "1", type: "heading", data: { level: 2, text: "راهنمای خرید" } },
      { id: "2", type: "paragraph", data: { text: "راهنمای قدم‌به‌قدم خرید از ماپتک، روش‌های پرداخت و تحویل." } },
    ],
    seo: { title: "راهنمای خرید | ماپتک", description: "راهنمای کامل خرید آنلاین از فروشگاه ماپتک." },
  },
];

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const PAGE_SELECT = {
  id: true,
  title: true,
  slug: true,
  content: true,
  seo: true,
  status: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PageSelect;

const ARTICLE_SELECT = {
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
  category: true,
  tags: true,
  seo: true,
  publishedAt: true,
  status: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ArticleSelect;

const FAQ_SELECT = {
  id: true,
  question: true,
  answer: true,
  category: true,
  sortOrder: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.FaqSelect;

/**
 * Paginated pages list with search (normalized Persian) and status filter.
 */
export interface PagesQueryOptions {
  search?: string;
  status?: "DRAFT" | "PUBLISHED" | "ARCHIVED" | "all";
  includeDeleted?: boolean;
  page?: number;
  pageSize?: number;
}

export async function listPages(
  options: PagesQueryOptions = {},
): Promise<{
  items: PageDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const {
    search,
    status,
    includeDeleted = false,
    page = 1,
    pageSize = 20,
  } = options;

  const where: Prisma.PageWhereInput = {
    ...(includeDeleted ? {} : { deletedAt: null }),
    ...(status && status !== "all" ? { status } : {}),
  };

  // Apply search using normalized variants (OR across title, slug)
  if (search && search.trim()) {
    const variants = searchVariants(search);
    if (variants.length > 0) {
      where.OR = variants.flatMap((v) => [
        { title: { contains: v, mode: "insensitive" } },
        { slug: { contains: v, mode: "insensitive" } },
      ]);
    }
  }

  const [rows, total] = await Promise.all([
    getPrisma().page.findMany({
      where,
      select: PAGE_SELECT,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    getPrisma().page.count({ where }),
  ]);

  return {
    items: rows.map(toPageDto),
    total,
    page,
    pageSize,
    totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
  };
}

/**
 * Get single page by ID (includes soft-deleted for edit/restore).
 */
export async function getPage(id: string): Promise<PageDto | null> {
  const row = await getPrisma().page.findUnique({
    where: { id },
    select: PAGE_SELECT,
  });
  return row ? toPageDto(row) : null;
}

/**
 * Get single page by slug (public-facing, non-deleted only).
 */
export async function getPageBySlug(slug: string): Promise<PageDto | null> {
  const row = await getPrisma().page.findUnique({
    where: { slug, deletedAt: null },
    select: PAGE_SELECT,
  });
  return row ? toPageDto(row) : null;
}

/**
 * Paginated articles list with search, category filter, status filter.
 */
export interface ArticlesQueryOptions {
  search?: string;
  category?: string | null;
  status?: "DRAFT" | "PUBLISHED" | "ARCHIVED" | "all";
  includeDeleted?: boolean;
  page?: number;
  pageSize?: number;
}

export async function listArticles(
  options: ArticlesQueryOptions = {},
): Promise<{
  items: ArticleDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const {
    search,
    category,
    status,
    includeDeleted = false,
    page = 1,
    pageSize = 20,
  } = options;

  const where: Prisma.ArticleWhereInput = {
    ...(includeDeleted ? {} : { deletedAt: null }),
    ...(status && status !== "all" ? { status } : {}),
    ...(category ? { category } : {}),
  };

  if (search && search.trim()) {
    const variants = searchVariants(search);
    if (variants.length > 0) {
      where.OR = variants.flatMap((v) => [
        { title: { contains: v, mode: "insensitive" } },
        { slug: { contains: v, mode: "insensitive" } },
      ]);
    }
  }

  const [rows, total] = await Promise.all([
    getPrisma().article.findMany({
      where,
      select: ARTICLE_SELECT,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    getPrisma().article.count({ where }),
  ]);

  return {
    items: rows.map(toArticleDto),
    total,
    page,
    pageSize,
    totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
  };
}

/**
 * Get single article by ID (includes soft-deleted for edit/restore).
 */
export async function getArticle(id: string): Promise<ArticleDto | null> {
  const row = await getPrisma().article.findUnique({
    where: { id },
    select: ARTICLE_SELECT,
  });
  return row ? toArticleDto(row) : null;
}

/**
 * Get single article by slug (public-facing, non-deleted only).
 */
export async function getArticleBySlug(slug: string): Promise<ArticleDto | null> {
  const row = await getPrisma().article.findUnique({
    where: { slug, deletedAt: null },
    select: ARTICLE_SELECT,
  });
  return row ? toArticleDto(row) : null;
}

/**
 * Get distinct article categories for filter dropdown.
 */
export async function getArticleCategories(): Promise<string[]> {
  const rows = await getPrisma().article.findMany({
    where: { deletedAt: null, category: { not: null } },
    select: { category: true },
    distinct: ["category"],
  });
  return rows.map((r) => r.category!).filter(Boolean).sort();
}

/**
 * Paginated FAQs list with category filter.
 */
export interface FaqsQueryOptions {
  category?: string | null;
  includeInactive?: boolean;
  page?: number;
  pageSize?: number;
}

export async function listFaqs(
  options: FaqsQueryOptions = {},
): Promise<{
  items: FaqDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const { category, includeInactive = false, page = 1, pageSize = 50 } = options;

  const where: Prisma.FaqWhereInput = {
    ...(includeInactive ? {} : { isActive: true }),
    ...(category ? { category } : {}),
  };

  const [rows, total] = await Promise.all([
    getPrisma().faq.findMany({
      where,
      select: FAQ_SELECT,
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    getPrisma().faq.count({ where }),
  ]);

  return {
    items: rows.map(toFaqDto),
    total,
    page,
    pageSize,
    totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
  };
}

/**
 * Get distinct FAQ categories for filter dropdown.
 */
export async function getFaqCategories(): Promise<string[]> {
  const rows = await getPrisma().faq.findMany({
    select: { category: true },
    distinct: ["category"],
  });
  return rows.map((r) => r.category).filter(Boolean).sort() as string[];
}

/**
 * Get single FAQ by ID.
 */
export async function getFaq(id: string): Promise<FaqDto | null> {
  const row = await getPrisma().faq.findUnique({
    where: { id },
    select: FAQ_SELECT,
  });
  return row ? toFaqDto(row) : null;
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

/**
 * Create a new page with slug uniqueness and ActivityLog.
 */
export async function createPage(
  input: PageInput,
  ctx: { adminId: string; ip?: string },
): Promise<PageDto> {
  const data = parsePageInput(input);

  const slug =
    data.slug && data.slug.trim().length > 0
      ? data.slug.trim()
      : await ensureUniqueSlug(slugify(data.title), "page", async (candidate) =>
          Boolean(
            await getPrisma().page.findFirst({
              where: { slug: candidate },
              select: { id: true },
            }),
          ),
        );

  if (data.slug && data.slug.trim().length > 0) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new ServiceError(
        "اسلاگ فقط باید شامل حروف کوچک انگلیسی، اعداد و خط تیره باشد",
        "SLUG_INVALID",
      );
    }
    await assertPageSlugFree(slug);
  }

  const created = await getPrisma().page.create({
    data: {
      title: data.title,
      slug,
      content: (data.content ?? []) as unknown as Prisma.InputJsonValue,
      seo: (data.seo ?? {}) as Prisma.InputJsonValue,
      status: data.status ?? "DRAFT",
    },
    select: PAGE_SELECT,
  });

  const dto = toPageDto(created);
  await logActivity({
    adminId: ctx.adminId,
    action: "CREATE",
    module: "content",
    entityId: dto.id,
    after: pageSnapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

/**
 * Update page with slug validation and ActivityLog.
 */
export async function updatePage(
  id: string,
  input: PageInput,
  ctx: { adminId: string; ip?: string },
): Promise<PageDto> {
  const prisma = getPrisma();
  const existing = await getPage(id);
  if (!existing) {
    throw new ServiceError("صفحه مورد نظر یافت نشد", "NOT_FOUND");
  }
  if (existing.deletedAt) {
    throw new ServiceError("صفحه حذف شده است و قابل ویرایش نیست", "DELETED");
  }

  const data = parsePageInput(input);

  let slug = existing.slug;
  if (data.slug !== undefined && data.slug.trim().length > 0) {
    slug = data.slug.trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new ServiceError(
        "اسلاگ فقط باید شامل حروف کوچک انگلیسی، اعداد و خط تیره باشد",
        "SLUG_INVALID",
      );
    }
    await assertPageSlugFree(slug, id);
  }

  const updated = await prisma.page.update({
    where: { id },
    data: {
      title: data.title,
      slug,
      content: (data.content ?? existing.content) as unknown as Prisma.InputJsonValue,
      seo: (data.seo ?? existing.seo) as Prisma.InputJsonValue,
      status: data.status ?? existing.status,
    },
    select: PAGE_SELECT,
  });

  const dto = toPageDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "content",
    entityId: id,
    before: pageSnapshot(existing),
    after: pageSnapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

/**
 * Soft delete page (sets deletedAt).
 */
export async function softDeletePage(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<{ ok: boolean }> {
  const prisma = getPrisma();
  const existing = await getPage(id);
  if (!existing) {
    return { ok: false };
  }
  // Idempotent: an already soft-deleted row still reports success, so a
  // double-click or a stale admin list can never surface as a 404 failure.
  if (existing.deletedAt) {
    return { ok: true };
  }

  await prisma.page.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "DELETE",
    module: "content",
    entityId: id,
    before: pageSnapshot(existing),
    ip: ctx.ip,
  });
  return { ok: true };
}

/**
 * Restore soft-deleted page.
 */
export async function restorePage(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<PageDto> {
  const prisma = getPrisma();
  const existing = await getPage(id);
  if (!existing) throw new ServiceError("صفحه مورد نظر یافت نشد", "NOT_FOUND");
  if (!existing.deletedAt) return existing;

  // Slug uniqueness is enforced at DB level across all rows (including deleted)
  const updated = await prisma.page.update({
    where: { id },
    data: { deletedAt: null },
    select: PAGE_SELECT,
  });

  const dto = toPageDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "RESTORE",
    module: "content",
    entityId: id,
    after: pageSnapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

/**
 * Create a new article with slug uniqueness and ActivityLog.
 */
export async function createArticle(
  input: ArticleInput,
  ctx: { adminId: string; ip?: string },
): Promise<ArticleDto> {
  const data = parseArticleInput(input);

  const slug =
    data.slug && data.slug.trim().length > 0
      ? data.slug.trim()
      : await ensureUniqueSlug(slugify(data.title), "article", async (candidate) =>
          Boolean(
            await getPrisma().article.findFirst({
              where: { slug: candidate },
              select: { id: true },
            }),
          ),
        );

  if (data.slug && data.slug.trim().length > 0) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new ServiceError(
        "اسلاگ فقط باید شامل حروف کوچک انگلیسی، اعداد و خط تیره باشد",
        "SLUG_INVALID",
      );
    }
    await assertArticleSlugFree(slug);
  }

  const publishedAt = data.publishedAt ? new Date(data.publishedAt) : null;
  const status = data.status ?? "DRAFT";

  // If publishing now and no publishedAt set, set it to now
  const finalPublishedAt =
    status === "PUBLISHED" && !publishedAt ? new Date() : publishedAt;

  const created = await getPrisma().article.create({
    data: {
      title: data.title,
      slug,
      content: (data.content ?? []) as unknown as Prisma.InputJsonValue,
      coverFileId: data.coverFileId ?? null,
      storageProvider: data.coverFileId ? (data.storageProvider ?? "telegram") : "telegram",
      videoUrl: data.videoUrl || null,
      videoPoster: data.videoPoster || null,
      videoCaption: data.videoCaption || null,
      authorId: ctx.adminId,
      category: data.category || null,
      tags: data.tags ?? [],
      seo: (data.seo ?? {}) as Prisma.InputJsonValue,
      publishedAt: finalPublishedAt,
      status,
    },
    select: ARTICLE_SELECT,
  });

  const dto = toArticleDto(created);
  await logActivity({
    adminId: ctx.adminId,
    action: "CREATE",
    module: "content",
    entityId: dto.id,
    after: articleSnapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

/**
 * Update article with slug validation and ActivityLog.
 */
export async function updateArticle(
  id: string,
  input: ArticleInput,
  ctx: { adminId: string; ip?: string },
): Promise<ArticleDto> {
  const prisma = getPrisma();
  const existing = await getArticle(id);
  if (!existing) {
    throw new ServiceError("مقاله مورد نظر یافت نشد", "NOT_FOUND");
  }
  if (existing.deletedAt) {
    throw new ServiceError("مقاله حذف شده است و قابل ویرایش نیست", "DELETED");
  }

  const data = parseArticleInput(input);

  let slug = existing.slug;
  if (data.slug !== undefined && data.slug.trim().length > 0) {
    slug = data.slug.trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new ServiceError(
        "اسلاگ فقط باید شامل حروف کوچک انگلیسی، اعداد و خط تیره باشد",
        "SLUG_INVALID",
      );
    }
    await assertArticleSlugFree(slug, id);
  }

  const publishedAt = data.publishedAt ? new Date(data.publishedAt) : null;
  const status = data.status ?? existing.status;

  // If publishing now and wasn't published before, set publishedAt
  const wasPublished = existing.status === "PUBLISHED";
  const finalPublishedAt =
    status === "PUBLISHED" && !wasPublished && !publishedAt ? new Date() : publishedAt ?? existing.publishedAt;

  const updated = await prisma.article.update({
    where: { id },
    data: {
      title: data.title,
      slug,
      content: (data.content ?? existing.content) as unknown as Prisma.InputJsonValue,
      coverFileId: data.coverFileId ?? existing.coverFileId,
      storageProvider: data.coverFileId
        ? data.storageProvider ?? "telegram"
        : existing.storageProvider,
      // `undefined` → keep the stored value; `null`/`""` → clear the video.
      videoUrl: data.videoUrl === undefined ? existing.videoUrl : data.videoUrl || null,
      videoPoster:
        data.videoPoster === undefined ? existing.videoPoster : data.videoPoster || null,
      videoCaption:
        data.videoCaption === undefined ? existing.videoCaption : data.videoCaption || null,
      category: data.category ?? existing.category,
      tags: data.tags ?? existing.tags,
      seo: (data.seo ?? existing.seo) as Prisma.InputJsonValue,
      publishedAt: finalPublishedAt,
      status,
    },
    select: ARTICLE_SELECT,
  });

  const dto = toArticleDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "content",
    entityId: id,
    before: articleSnapshot(existing),
    after: articleSnapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

/**
 * Soft delete article (sets deletedAt).
 */
export async function softDeleteArticle(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<{ ok: boolean }> {
  const prisma = getPrisma();
  const existing = await getArticle(id);
  if (!existing) {
    return { ok: false };
  }
  // Idempotent: already soft-deleted ⇒ success (never a spurious 404).
  if (existing.deletedAt) {
    return { ok: true };
  }

  await prisma.article.update({
    where: { id },
    data: { deletedAt: new Date() },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "DELETE",
    module: "content",
    entityId: id,
    before: articleSnapshot(existing),
    ip: ctx.ip,
  });
  return { ok: true };
}

/**
 * Restore soft-deleted article.
 */
export async function restoreArticle(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<ArticleDto> {
  const prisma = getPrisma();
  const existing = await getArticle(id);
  if (!existing) throw new ServiceError("مقاله مورد نظر یافت نشد", "NOT_FOUND");
  if (!existing.deletedAt) return existing;

  const updated = await prisma.article.update({
    where: { id },
    data: { deletedAt: null },
    select: ARTICLE_SELECT,
  });

  const dto = toArticleDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "RESTORE",
    module: "content",
    entityId: id,
    after: articleSnapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

/**
 * Create a new FAQ with ActivityLog.
 */
export async function createFaq(
  input: FaqInput,
  ctx: { adminId: string; ip?: string },
): Promise<FaqDto> {
  const data = parseFaqInput(input);

  const created = await getPrisma().faq.create({
    data: {
      question: data.question,
      answer: data.answer,
      category: data.category || null,
      sortOrder: data.sortOrder ?? 0,
      isActive: data.isActive ?? true,
    },
    select: FAQ_SELECT,
  });

  const dto = toFaqDto(created);
  await logActivity({
    adminId: ctx.adminId,
    action: "CREATE",
    module: "content",
    entityId: dto.id,
    after: faqSnapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

/**
 * Update FAQ with ActivityLog.
 */
export async function updateFaq(
  id: string,
  input: FaqInput,
  ctx: { adminId: string; ip?: string },
): Promise<FaqDto> {
  const prisma = getPrisma();
  const existing = await getFaq(id);
  if (!existing) {
    throw new ServiceError("سؤال متداول مورد نظر یافت نشد", "NOT_FOUND");
  }

  const data = parseFaqInput(input);

  const updated = await prisma.faq.update({
    where: { id },
    data: {
      question: data.question,
      answer: data.answer,
      category: data.category ?? existing.category,
      sortOrder: data.sortOrder ?? existing.sortOrder,
      isActive: data.isActive ?? existing.isActive,
    },
    select: FAQ_SELECT,
  });

  const dto = toFaqDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "content",
    entityId: id,
    before: faqSnapshot(existing),
    after: faqSnapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

/**
 * Toggle FAQ isActive status.
 */
export async function toggleFaq(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<FaqDto> {
  const prisma = getPrisma();
  const existing = await getFaq(id);
  if (!existing) {
    throw new ServiceError("سؤال متداول مورد نظر یافت نشد", "NOT_FOUND");
  }

  const updated = await prisma.faq.update({
    where: { id },
    data: { isActive: !existing.isActive },
    select: FAQ_SELECT,
  });

  const dto = toFaqDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "content",
    entityId: id,
    before: faqSnapshot(existing),
    after: faqSnapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

/**
 * Update FAQ sortOrder (for drag-drop reorder).
 */
export async function updateFaqSortOrder(
  id: string,
  sortOrder: number,
  ctx: { adminId: string; ip?: string },
): Promise<FaqDto> {
  const prisma = getPrisma();
  const existing = await getFaq(id);
  if (!existing) {
    throw new ServiceError("سؤال متداول مورد نظر یافت نشد", "NOT_FOUND");
  }

  const updated = await prisma.faq.update({
    where: { id },
    data: { sortOrder },
    select: FAQ_SELECT,
  });

  const dto = toFaqDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "content",
    entityId: id,
    before: faqSnapshot(existing),
    after: faqSnapshot(dto),
    ip: ctx.ip,
  });
  return dto;
}

/**
 * Delete FAQ (hard delete since no soft delete on Faq model).
 */
export async function deleteFaq(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<{ ok: boolean }> {
  const prisma = getPrisma();
  const existing = await getFaq(id);
  if (!existing) {
    return { ok: false };
  }

  await prisma.faq.delete({ where: { id } });

  await logActivity({
    adminId: ctx.adminId,
    action: "DELETE",
    module: "content",
    entityId: id,
    before: faqSnapshot(existing),
    ip: ctx.ip,
  });
  return { ok: true };
}

/**
 * Ensure standard Mobotech pages exist (idempotent).
 * Creates missing standard pages as DRAFT.
 */
export async function ensureStandardPages(
  ctx: { adminId: string; ip?: string },
): Promise<PageDto[]> {
  const created: PageDto[] = [];

  for (const pageData of STANDARD_PAGES) {
    const existing = await getPrisma().page.findFirst({
      where: { slug: pageData.slug },
      select: { id: true },
    });

    if (!existing) {
      const dto = await createPage({ ...pageData, status: "DRAFT" }, ctx);
      created.push(dto);
    }
  }

  return created;
}