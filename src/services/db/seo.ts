/**
 * SEO Management DB service (SiteSetting global SEO + RedirectRule + SEO audit).
 *
 * Rules:
 *  - All DB access through Prisma (src/services/db/).
 *  - All mutations log to ActivityLog with module: "seo" (AGENTS.md §7).
 *  - Global SEO settings stored under SiteSetting key `seo.global` as draft/published JSON.
 *  - RedirectRule is a standalone table (fromPath, toPath, statusCode 301/302, isActive).
 */
import { z } from "zod";

import { getPrisma } from "@/lib/prisma";

import { logActivity } from "./activity";
import { ServiceError, seoSchema, type SeoFields } from "./types";

import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// SiteSetting key for global SEO settings
// ---------------------------------------------------------------------------

export const GLOBAL_SEO_SETTING_KEY = "seo.global";

const DEFAULT_CANONICAL_BASE_URL = "https://mobotec.ir";

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------

export interface GlobalSeoDto {
  siteTitleTemplate: string;
  defaultMetaDescription: string;
  ogImageFileId: string | null;
  ogImageStorageProvider: string;
  canonicalBaseUrl: string;
  robotsDirectives: string | null;
  indexEnabled: boolean;
}

export interface RedirectRuleDto {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SeoAuditItem {
  entityType: "product" | "category" | "brand" | "page" | "article";
  entityId: string;
  title: string;
  slug?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  status: string | null;
  editUrl: string;
}

// ---------------------------------------------------------------------------
// Internal row types
// ---------------------------------------------------------------------------

interface RedirectRuleRow {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface SiteSettingRow {
  id: string;
  key: string;
  draftValue: unknown;
  publishedValue: unknown;
  createdAt: Date;
  updatedAt: Date;
}

// ---------------------------------------------------------------------------
// DTO converters
// ---------------------------------------------------------------------------

function toRedirectRuleDto(row: RedirectRuleRow): RedirectRuleDto {
  return {
    id: row.id,
    fromPath: row.fromPath,
    toPath: row.toPath,
    statusCode: row.statusCode === 302 ? 302 : 301,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toGlobalSeoDto(published: unknown): GlobalSeoDto {
  const data = published as
    | { siteTitleTemplate?: string; defaultMetaDescription?: string; ogImageFileId?: string | null; ogImageStorageProvider?: string; canonicalBaseUrl?: string; robotsDirectives?: string | null; indexEnabled?: boolean }
    | undefined;

  return {
    siteTitleTemplate: data?.siteTitleTemplate ?? "{title} | موزوبتک",
    defaultMetaDescription: data?.defaultMetaDescription ?? "",
    ogImageFileId: data?.ogImageFileId ?? null,
    ogImageStorageProvider: data?.ogImageStorageProvider ?? "telegram",
    canonicalBaseUrl: data?.canonicalBaseUrl ?? DEFAULT_CANONICAL_BASE_URL,
    robotsDirectives: data?.robotsDirectives ?? null,
    indexEnabled: data?.indexEnabled ?? true,
  };
}

// ---------------------------------------------------------------------------
// Input schemas
// ---------------------------------------------------------------------------

const globalSeoInputSchema = z.object({
  siteTitleTemplate: z
    .string()
    .trim()
    .min(1, "قالب عنوان سایت الزامی است")
    .max(200)
    .optional(),
  defaultMetaDescription: z
    .string()
    .trim()
    .max(320, "توضیحات متا پیش‌فرض نباید بیش از ۳۲۰ کاراکتر باشد")
    .optional(),
  ogImageFileId: z.string().trim().min(1).max(256).nullable().optional(),
  ogImageStorageProvider: z.string().trim().max(32).optional(),
  canonicalBaseUrl: z.string().trim().min(1).max(500).optional(),
  robotsDirectives: z.string().trim().max(1000).nullable().optional(),
  indexEnabled: z.boolean().optional(),
});

export type ParsedGlobalSeoInput = z.infer<typeof globalSeoInputSchema>;

function parseGlobalSeoInput(input: unknown): ParsedGlobalSeoInput {
  const result = globalSeoInputSchema.safeParse(input ?? {});
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(
      first?.message ?? "تنظیمات سئو نامعتبر است",
      "VALIDATION",
    );
  }
  return result.data;
}

const redirectRuleInputSchema = z.object({
  fromPath: z
    .string()
    .trim()
    .min(1, "مسیر مبدا الزامی است")
    .max(500)
    .regex(/^\/[^\s]*$/, "مسیر مبدا باید با '/' شروع شود"),
  toPath: z.string().trim().min(1, "مسیر مقصد الزامی است").max(500),
  statusCode: z.number().int().refine(
    (v) => v === 301 || v === 302,
    "کد وضعیت باید ۳۰۱ یا ۳۰۲ باشد",
  ),
  isActive: z.boolean().default(true),
});

export type ParsedRedirectRuleInput = z.infer<typeof redirectRuleInputSchema>;

function parseRedirectRuleInput(input: unknown): ParsedRedirectRuleInput {
  const result = redirectRuleInputSchema.safeParse(input ?? {});
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(
      first?.message ?? "تنظیمات ریدایرکت نامعتبر است",
      "VALIDATION",
    );
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function getGlobalSeoSetting(
  tx: { siteSetting: { findUnique: (args: { where: { key: string } }) => Promise<SiteSettingRow | null> } },
): Promise<SiteSettingRow | null> {
  return tx.siteSetting.findUnique({ where: { key: GLOBAL_SEO_SETTING_KEY } });
}

// ---------------------------------------------------------------------------
// Global SEO settings (SiteSetting draft/publish)
// ---------------------------------------------------------------------------

export async function getGlobalSeo(): Promise<GlobalSeoDto> {
  const row = await getPrisma().siteSetting.findUnique({
    where: { key: GLOBAL_SEO_SETTING_KEY },
  });
  return row ? toGlobalSeoDto(row.publishedValue) : toGlobalSeoDto({});
}

export async function saveGlobalSeoDraft(
  input: unknown,
  ctx: { adminId: string; ip?: string },
): Promise<GlobalSeoDto> {
  const data = parseGlobalSeoInput(input);

  const existing = await getGlobalSeoSetting(getPrisma());

  const merged = {
    ...toGlobalSeoDto(existing?.publishedValue ?? {}),
    ...data,
  };

  const updated = await getPrisma().siteSetting.upsert({
    where: { key: GLOBAL_SEO_SETTING_KEY },
    update: {
      draftValue: merged as Prisma.InputJsonValue,
      updatedAt: new Date(),
    },
    create: {
      key: GLOBAL_SEO_SETTING_KEY,
      draftValue: merged as Prisma.InputJsonValue,
      publishedValue: {} as Prisma.InputJsonValue,
    },
  });

  const dto = toGlobalSeoDto(merged);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "seo",
    entityId: updated.id,
    before: existing ? (toGlobalSeoDto(existing.publishedValue) as unknown as Record<string, unknown>) : undefined,
    after: dto as unknown as Record<string, unknown>,
    ip: ctx.ip,
  });
  return dto;
}

export async function publishGlobalSeo(
  ctx: { adminId: string; ip?: string },
): Promise<GlobalSeoDto> {
  const prisma = getPrisma();
  const row = await getGlobalSeoSetting(prisma);
  if (!row) {
    throw new ServiceError("تنظیمات سئو جاسازی نشده است", "NOT_FOUND");
  }

  const updated = await prisma.siteSetting.update({
    where: { key: GLOBAL_SEO_SETTING_KEY },
    data: {
      publishedValue: row.draftValue as Prisma.InputJsonValue,
      draftValue: {} as Prisma.InputJsonValue,
    },
  });

  const dto = toGlobalSeoDto(updated.publishedValue);
  await logActivity({
    adminId: ctx.adminId,
    action: "PUBLISH",
    module: "seo",
    entityId: row.id,
    before: toGlobalSeoDto(row.publishedValue) as unknown as Record<string, unknown>,
    after: dto as unknown as Record<string, unknown>,
    ip: ctx.ip,
  });
  return dto;
}

export async function discardGlobalSeoDraft(
  ctx: { adminId: string; ip?: string },
): Promise<GlobalSeoDto> {
  const prisma = getPrisma();
  const row = await getGlobalSeoSetting(prisma);
  if (!row) {
    throw new ServiceError("تنظیمات سئو جاسازی نشده است", "NOT_FOUND");
  }

  const updated = await prisma.siteSetting.update({
    where: { key: GLOBAL_SEO_SETTING_KEY },
    data: {
      draftValue: {} as Prisma.InputJsonValue,
    },
  });

  const dto = toGlobalSeoDto(updated.publishedValue);
  await logActivity({
    adminId: ctx.adminId,
    action: "DISCARD",
    module: "seo",
    entityId: row.id,
    before: toGlobalSeoDto(row.draftValue) as unknown as Record<string, unknown>,
    after: dto as unknown as Record<string, unknown>,
    ip: ctx.ip,
  });
  return dto;
}

export function hasGlobalSeoUnpublishedChanges(published: unknown, draft: unknown): boolean {
  const pub = toGlobalSeoDto(published);
  const drf = toGlobalSeoDto(draft ?? {});
  return (
    pub.siteTitleTemplate !== drf.siteTitleTemplate ||
    pub.defaultMetaDescription !== drf.defaultMetaDescription ||
    pub.ogImageFileId !== drf.ogImageFileId ||
    pub.ogImageStorageProvider !== drf.ogImageStorageProvider ||
    pub.canonicalBaseUrl !== drf.canonicalBaseUrl ||
    pub.robotsDirectives !== drf.robotsDirectives ||
    pub.indexEnabled !== drf.indexEnabled
  );
}

// ---------------------------------------------------------------------------
// RedirectRule CRUD
// ---------------------------------------------------------------------------

const REDIRECT_SELECT = {
  id: true,
  fromPath: true,
  toPath: true,
  statusCode: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.RedirectRuleSelect;

export interface RedirectRulesQueryOptions {
  search?: string;
  isActive?: boolean | "all";
  page?: number;
  pageSize?: number;
}

export async function listRedirectRules(
  options: RedirectRulesQueryOptions = {},
): Promise<{
  items: RedirectRuleDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const { search, isActive, page = 1, pageSize = 20 } = options;

  const where: Prisma.RedirectRuleWhereInput = {
    ...(isActive && isActive !== "all" ? { isActive } : {}),
    ...(search && search.trim()
      ? {
          OR: [
            { fromPath: { contains: search.trim(), mode: "insensitive" } },
            { toPath: { contains: search.trim(), mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    getPrisma().redirectRule.findMany({
      where,
      select: REDIRECT_SELECT,
      orderBy: { fromPath: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    getPrisma().redirectRule.count({ where }),
  ]);

  return {
    items: rows.map(toRedirectRuleDto),
    total,
    page,
    pageSize,
    totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
  };
}

export async function getRedirectRule(id: string): Promise<RedirectRuleDto | null> {
  const row = await getPrisma().redirectRule.findUnique({
    where: { id },
    select: REDIRECT_SELECT,
  });
  return row ? toRedirectRuleDto(row) : null;
}

export async function getRedirectRuleByFromPath(fromPath: string): Promise<RedirectRuleDto | null> {
  const row = await getPrisma().redirectRule.findUnique({
    where: { fromPath },
    select: REDIRECT_SELECT,
  });
  return row ? toRedirectRuleDto(row) : null;
}

export async function createRedirectRule(
  input: unknown,
  ctx: { adminId: string; ip?: string },
): Promise<RedirectRuleDto> {
  const data = parseRedirectRuleInput(input);

  const existing = await getRedirectRuleByFromPath(data.fromPath);
  if (existing) {
    throw new ServiceError(
      `ریدایرکت برای مسیر «${data.fromPath}» قبلاً موجود است`,
      "DUPLICATE",
    );
  }

  const created = await getPrisma().redirectRule.create({
    data: {
      fromPath: data.fromPath,
      toPath: data.toPath,
      statusCode: data.statusCode,
      isActive: data.isActive,
    },
    select: REDIRECT_SELECT,
  });

  const dto = toRedirectRuleDto(created);
  await logActivity({
    adminId: ctx.adminId,
    action: "CREATE",
    module: "seo",
    entityId: dto.id,
    after: {
      fromPath: dto.fromPath,
      toPath: dto.toPath,
      statusCode: dto.statusCode,
      isActive: dto.isActive,
    },
    ip: ctx.ip,
  });
  return dto;
}

export async function updateRedirectRule(
  id: string,
  input: unknown,
  ctx: { adminId: string; ip?: string },
): Promise<RedirectRuleDto> {
  const prisma = getPrisma();
  const existing = await getRedirectRule(id);
  if (!existing) {
    throw new ServiceError("ریدایرکت مورد نظر یافت نشد", "NOT_FOUND");
  }

  const data = parseRedirectRuleInput(input);

  if (data.fromPath !== existing.fromPath) {
    const clash = await getRedirectRuleByFromPath(data.fromPath);
    if (clash) {
      throw new ServiceError(
        `مسیر مبدا «${data.fromPath}» قبلاً استفاده شده است`,
        "DUPLICATE",
      );
    }
  }

  const updated = await prisma.redirectRule.update({
    where: { id },
    data: {
      fromPath: data.fromPath,
      toPath: data.toPath,
      statusCode: data.statusCode,
      isActive: data.isActive,
    },
    select: REDIRECT_SELECT,
  });

  const dto = toRedirectRuleDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "seo",
    entityId: id,
    before: {
      fromPath: existing.fromPath,
      toPath: existing.toPath,
      statusCode: existing.statusCode,
      isActive: existing.isActive,
    },
    after: {
      fromPath: dto.fromPath,
      toPath: dto.toPath,
      statusCode: dto.statusCode,
      isActive: dto.isActive,
    },
    ip: ctx.ip,
  });
  return dto;
}

export async function toggleRedirectRule(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<RedirectRuleDto> {
  const prisma = getPrisma();
  const existing = await getRedirectRule(id);
  if (!existing) {
    throw new ServiceError("ریدایرکت مورد نظر یافت نشد", "NOT_FOUND");
  }

  const updated = await prisma.redirectRule.update({
    where: { id },
    data: { isActive: !existing.isActive },
    select: REDIRECT_SELECT,
  });

  const dto = toRedirectRuleDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "seo",
    entityId: id,
    before: { isActive: existing.isActive },
    after: { isActive: dto.isActive },
    ip: ctx.ip,
  });
  return dto;
}

export async function deleteRedirectRule(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<{ ok: boolean }> {
  const prisma = getPrisma();
  const existing = await getRedirectRule(id);
  if (!existing) {
    return { ok: false };
  }

  await prisma.redirectRule.delete({ where: { id } });

  await logActivity({
    adminId: ctx.adminId,
    action: "DELETE",
    module: "seo",
    entityId: id,
    before: {
      fromPath: existing.fromPath,
      toPath: existing.toPath,
      statusCode: existing.statusCode,
      isActive: existing.isActive,
    },
    ip: ctx.ip,
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------
// SEO Audit
// ---------------------------------------------------------------------------

function isSeoMissing(seo: unknown): boolean {
  const parsed = seoSchema.safeParse(seo ?? {});
  if (!parsed.success) return true;
  const data = parsed.data;
  return !data.title?.trim() || !data.description?.trim();
}

export async function getSeoAudit(): Promise<{
  products: SeoAuditItem[];
  categories: SeoAuditItem[];
  brands: SeoAuditItem[];
  pages: SeoAuditItem[];
  articles: SeoAuditItem[];
}> {
  const [products, categories, brands, pages, articles] =
    await Promise.all([
      getPrisma().product.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          slug: true,
          seo: true,
          status: true,
        },
      }),
      getPrisma().category.findMany({
        where: { deletedAt: null },
        select: { id: true, name: true, slug: true, seo: true, isActive: true },
      }),
      getPrisma().brand.findMany({
        where: { deletedAt: null },
        select: { id: true, name: true, slug: true, seo: true, isActive: true },
      }),
      getPrisma().page.findMany({
        where: { deletedAt: null },
        select: { id: true, title: true, slug: true, seo: true, status: true },
      }),
      getPrisma().article.findMany({
        where: { deletedAt: null },
        select: { id: true, title: true, slug: true, seo: true, status: true },
      }),
    ]);

  const toAuditItem = (
    rows: Array<{
      id: string;
      name?: string | null;
      title?: string | null;
      slug?: string | null;
      seo: unknown;
      status?: string | boolean | null;
      isActive?: boolean | null;
    }>,
    entityType: SeoAuditItem["entityType"],
  ): SeoAuditItem[] =>
    rows
      .filter((r) => isSeoMissing(r.seo))
      .map((r) => ({
        entityType,
        entityId: r.id,
        title: r.title ?? r.name ?? "بدون عنوان",
        slug: r.slug ?? null,
        seoTitle: typeof r.seo === "object" && r.seo !== null && "title" in r.seo
          ? (r.seo as { title?: string | null }).title ?? null
          : null,
        seoDescription: typeof r.seo === "object" && r.seo !== null && "description" in r.seo
          ? (r.seo as { description?: string | null }).description ?? null
          : null,
        status: typeof r.status === "string" ? r.status : r.isActive ? "فعال" : "غیرفعال",
        editUrl:
          entityType === "product"
            ? `/admin/products/${r.id}/edit`
            : entityType === "category"
              ? `/admin/categories/${r.id}`
              : entityType === "brand"
                ? `/admin/brands/${r.id}`
                : entityType === "page"
                  ? `/admin/content?tab=pages`
                  : `/admin/content?tab=articles`,
      }));

  return {
    products: toAuditItem(products, "product"),
    categories: toAuditItem(categories, "category"),
    brands: toAuditItem(brands, "brand"),
    pages: toAuditItem(pages, "page"),
    articles: toAuditItem(articles, "article"),
  };
}

export async function getSeoAuditSummary(): Promise<{
  totalMissing: number;
  byType: Record<SeoAuditItem["entityType"], number>;
}> {
  const audit = await getSeoAudit();
  const byType: Record<SeoAuditItem["entityType"], number> = {
    product: audit.products.length,
    category: audit.categories.length,
    brand: audit.brands.length,
    page: audit.pages.length,
    article: audit.articles.length,
  };
  return {
    totalMissing:
      audit.products.length +
      audit.categories.length +
      audit.brands.length +
      audit.pages.length +
      audit.articles.length,
    byType,
  };
}