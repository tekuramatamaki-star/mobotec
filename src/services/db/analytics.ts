/**
 * Analytics & Reports DB service (AnalyticsEvent queries + event recording).
 *
 * Rules:
 *  - All DB access through Prisma (src/services/db/).
 *  - Privacy-friendly: no PII stored — only path, deviceType, os, referrer,
 *    productId, channelId (all nullable except path).
 *  - Public event recording does NOT write to ActivityLog (it requires an
 *    AdminUser FK and public events carry no authenticated admin).
 */
import { z } from "zod";

import { getPrisma } from "@/lib/prisma";

import { ServiceError } from "./types";

// ---------------------------------------------------------------------------
// Event recording input schema (public POST /api/analytics/event)
// ---------------------------------------------------------------------------

export const analyticsEventSchema = z.object({
  type: z.enum(["PAGE_VIEW", "PRODUCT_VIEW", "CONTACT_CLICK"] as const),
  productId: z.string().trim().min(1).max(64).optional().or(z.literal("")),
  channelId: z.string().trim().min(1).max(64).optional().or(z.literal("")),
  path: z.string().trim().min(1).max(500),
  deviceType: z.string().trim().max(32).optional().or(z.literal("")),
  os: z.string().trim().max(32).optional().or(z.literal("")),
  referrer: z.string().trim().max(500).optional().or(z.literal("")),
});

export type ParsedAnalyticsEvent = z.infer<typeof analyticsEventSchema>;

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------

export interface AnalyticsEventDto {
  id: string;
  type: "PAGE_VIEW" | "PRODUCT_VIEW" | "CONTACT_CLICK";
  productId: string | null;
  channelId: string | null;
  path: string;
  deviceType: string | null;
  os: string | null;
  referrer: string | null;
  createdAt: string;
}

export interface AnalyticsKpi {
  totalViews: number;
  pageViews: number;
  productViews: number;
  contactClicks: number;
  conversionRate: number; // contactClicks / productViews * 100
}

export interface DailyTrendPoint {
  date: string; // Jalali YYYY/MM/DD
  views: number;
  contacts: number;
}

export interface TopProduct {
  id: string;
  name: string;
  slug: string;
  views: number;
}

export interface ContactChannelStat {
  id: string;
  name: string;
  type: string;
  clicks: number;
}

export interface DeviceOsBreakdown {
  devices: Record<string, number>;
  oss: Record<string, number>;
}

// ---------------------------------------------------------------------------
// Public: record an analytics event
// ---------------------------------------------------------------------------

export async function recordAnalyticsEvent(
  input: unknown,
): Promise<AnalyticsEventDto> {
  const parsed = analyticsEventSchema.safeParse(input ?? {});
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ServiceError(
      first?.message ?? "رویداد Analytic نامعتبر است",
      "VALIDATION",
    );
  }

  const prisma = getPrisma();
  const created = await prisma.analyticsEvent.create({
    data: {
      type: parsed.data.type,
      productId: parsed.data.productId || null,
      channelId: parsed.data.channelId || null,
      path: parsed.data.path,
      deviceType: parsed.data.deviceType || null,
      os: parsed.data.os || null,
      referrer: parsed.data.referrer || null,
    },
  });

  // Keep the denormalized counter in step so dashboard/sort-by-views keep
  // working even if raw events are purged later. Best-effort: a missing
  // product must never fail the event itself.
  if (parsed.data.type === "PRODUCT_VIEW" && parsed.data.productId) {
    await prisma.product
      .updateMany({
        where: { id: parsed.data.productId },
        data: { viewCount: { increment: 1 } },
      })
      .catch(() => undefined);
  }

  // Public analytics events are NOT audited via ActivityLog: ActivityLog has a
  // required FK to AdminUser, and public events carry no authenticated admin.
  return {
    id: created.id,
    type: created.type as AnalyticsEventDto["type"],
    productId: created.productId,
    channelId: created.channelId,
    path: created.path,
    deviceType: created.deviceType,
    os: created.os,
    referrer: created.referrer,
    createdAt: created.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Admin: analytics queries
// ---------------------------------------------------------------------------

export interface AnalyticsQueryOptions {
  range: "7d" | "30d" | "90d";
}

function dateRangeStart(range: string): Date {
  const now = new Date();
  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

export async function getAnalyticsKpi(
  options: AnalyticsQueryOptions,
): Promise<AnalyticsKpi> {
  const start = dateRangeStart(options.range);
  const [pageViews, productViews, contactClicks] = await Promise.all([
    getPrisma().analyticsEvent.count({
      where: {
        type: "PAGE_VIEW",
        createdAt: { gte: start },
      },
    }),
    getPrisma().analyticsEvent.count({
      where: {
        type: "PRODUCT_VIEW",
        createdAt: { gte: start },
      },
    }),
    getPrisma().analyticsEvent.count({
      where: {
        type: "CONTACT_CLICK",
        createdAt: { gte: start },
      },
    }),
  ]);

  const totalViews = pageViews + productViews + contactClicks;
  const conversionRate =
    productViews > 0 ? (contactClicks / productViews) * 100 : 0;

  return {
    totalViews,
    pageViews,
    productViews,
    contactClicks,
    conversionRate: Math.round(conversionRate * 10) / 10,
  };
}

export async function getAnalyticsDailyTrend(
  options: AnalyticsQueryOptions,
): Promise<DailyTrendPoint[]> {
  const start = dateRangeStart(options.range);
  const days = options.range === "7d" ? 7 : options.range === "30d" ? 30 : 90;

  const events = await getPrisma().analyticsEvent.findMany({
    where: {
      createdAt: { gte: start },
    },
    select: { type: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  // Group by local date (Asia/Tehran). We compute date strings in UTC then
  // present as Jalali in the UI; here we bucket by UTC date for simplicity.
  const buckets = new Map<string, { views: number; contacts: number }>();

  for (let i = 0; i < days; i++) {
    const d = new Date();
    d.setDate(d.getDate() - (days - 1 - i));
    d.setUTCHours(0, 0, 0, 0);
    buckets.set(d.toISOString().slice(0, 10), { views: 0, contacts: 0 });
  }

  for (const ev of events) {
    const key = ev.createdAt.toISOString().slice(0, 10);
    const bucket = buckets.get(key);
    if (bucket) {
      if (ev.type === "CONTACT_CLICK") bucket.contacts += 1;
      else bucket.views += 1;
    }
  }

  return Array.from(buckets.entries()).map(([date, counts]) => ({
    date,
    views: counts.views,
    contacts: counts.contacts,
  }));
}

export async function getAnalyticsTopProducts(
  options: AnalyticsQueryOptions,
  limit = 10,
): Promise<TopProduct[]> {
  const start = dateRangeStart(options.range);

  const productViews = await getPrisma().analyticsEvent.groupBy({
    by: ["productId"],
    where: {
      type: "PRODUCT_VIEW",
      productId: { not: null },
      createdAt: { gte: start },
    },
    _count: { productId: true },
    orderBy: { _count: { productId: "desc" } },
    take: limit,
  });

  const productIds = productViews
    .map((pv) => pv.productId)
    .filter(Boolean) as string[];

  if (productIds.length === 0) return [];

  const products = await getPrisma().product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, name: true, slug: true },
  });

  const viewCountMap = new Map(
    productViews.map((pv) => [pv.productId!, pv._count.productId]),
  );

  // Aggregate by product (slug) so the same product can never appear in
  // duplicate rows; groupBy above already sums views per productId.
  const bySlug = new Map<string, TopProduct>();
  for (const p of products) {
    const views = viewCountMap.get(p.id) ?? 0;
    const existing = bySlug.get(p.slug);
    if (existing) {
      existing.views += views;
    } else {
      bySlug.set(p.slug, { id: p.id, name: p.name, slug: p.slug, views });
    }
  }
  return Array.from(bySlug.values()).sort((a, b) => b.views - a.views);
}

export async function getAnalyticsOutOfStockProducts(
  limit = 10,
): Promise<TopProduct[]> {
  const products = await getPrisma().product.findMany({
    where: {
      deletedAt: null,
      isAvailable: false,
    },
    select: { id: true, name: true, slug: true },
    orderBy: { stock: "asc" },
    take: limit,
  });

  return products.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    views: 0,
  }));
}

export async function getAnalyticsContactChannelClicks(
  options: AnalyticsQueryOptions,
  limit = 10,
): Promise<ContactChannelStat[]> {
  const start = dateRangeStart(options.range);

  const clicks = await getPrisma().analyticsEvent.groupBy({
    by: ["channelId"],
    where: {
      type: "CONTACT_CLICK",
      channelId: { not: null },
      createdAt: { gte: start },
    },
    _count: { channelId: true },
    orderBy: { _count: { channelId: "desc" } },
    take: limit,
  });

  const channelIds = clicks
    .map((c) => c.channelId)
    .filter(Boolean) as string[];

  if (channelIds.length === 0) return [];

  const channels = await getPrisma().contactChannel.findMany({
    where: { id: { in: channelIds } },
    select: { id: true, name: true, type: true },
  });

  const clickCountMap = new Map(
    clicks.map((c) => [c.channelId!, c._count.channelId]),
  );

  return channels
    .map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      clicks: clickCountMap.get(c.id) ?? 0,
    }))
    .sort((a, b) => b.clicks - a.clicks);
}

export async function getAnalyticsDeviceOsBreakdown(
  options: AnalyticsQueryOptions,
): Promise<DeviceOsBreakdown> {
  const start = dateRangeStart(options.range);

  const events = await getPrisma().analyticsEvent.findMany({
    where: { createdAt: { gte: start } },
    select: { deviceType: true, os: true },
  });

  const devices: Record<string, number> = {};
  const oss: Record<string, number> = {};

  for (const ev of events) {
    const dev = ev.deviceType || "نامشخص";
    const os = ev.os || "نامشخص";
    devices[dev] = (devices[dev] ?? 0) + 1;
    oss[os] = (oss[os] ?? 0) + 1;
  }

  return { devices, oss };
}

export interface RecentAnalyticsEvent {
  id: string;
  type: string;
  path: string;
  productName: string | null;
  channelName: string | null;
  createdAt: string;
}

export async function getRecentAnalyticsEvents(
  limit = 20,
): Promise<RecentAnalyticsEvent[]> {
  const events = await getPrisma().analyticsEvent.findMany({
    take: limit,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      type: true,
      path: true,
      productId: true,
      channelId: true,
      createdAt: true,
      product: { select: { name: true } },
      channel: { select: { name: true } },
    },
  });

  return events.map((e) => ({
    id: e.id,
    type: e.type,
    path: e.path,
    productName: e.product?.name ?? null,
    channelName: e.channel?.name ?? null,
    createdAt: e.createdAt.toISOString(),
  }));
}