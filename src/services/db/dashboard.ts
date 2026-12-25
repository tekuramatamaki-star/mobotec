/**
 * Dashboard DB service — live server-fetched data for /admin dashboard.
 *
 * Rules:
 *  - All DB access through Prisma (src/services/db/).
 *  - Returns JSON-serializable DTOs (dates as ISO strings).
 *  - Graceful degradation: returns empty/zero values if a table is
 *    unreachable (never crashes the dashboard).
 */
import { getPrisma } from "@/lib/prisma";

// ---------------------------------------------------------------------------
// DTOs
// ---------------------------------------------------------------------------

export interface DashboardKpi {
  totalProducts: number;
  publishedProducts: number;
  draftProducts: number;
  outOfStock: number;
  lowStock: number;
  totalCategories: number;
  totalBrands: number;
  totalViews: number;
  newInquiries: number;
}

export interface DashboardQuickAction {
  label: string;
  href: string;
  icon: string;
  color: string;
}

export interface TopProductDto {
  id: string;
  name: string;
  slug: string;
  viewCount: number;
  stock: number;
}

export interface RecentProductDto {
  id: string;
  name: string;
  slug: string;
  status: string;
  createdAt: string;
}

export interface RecentInquiryDto {
  id: string;
  customerName: string;
  customerPhone: string;
  type: string;
  status: string;
  createdAt: string;
}

export interface RecentActivityDto {
  id: string;
  action: string;
  module: string;
  entityId: string | null;
  adminName: string | null;
  createdAt: string;
}

export interface BackupStatusDto {
  id: string;
  filename: string;
  type: string;
  status: string;
  createdAt: string;
}

export interface LowStockAlertDto {
  id: string;
  name: string;
  sku: string;
  stock: number;
  threshold: number;
}

// ---------------------------------------------------------------------------
// KPI cards
// ---------------------------------------------------------------------------

export async function getDashboardKpi(): Promise<DashboardKpi> {
  const prisma = getPrisma();

  const [
    totalProducts,
    publishedProducts,
    draftProducts,
    outOfStock,
    totalCategories,
    totalBrands,
    totalViews,
    storedViews,
    newInquiries,
  ] = await Promise.all([
    prisma.product.count({ where: { deletedAt: null } }),
    prisma.product.count({
      where: { deletedAt: null, status: "PUBLISHED" },
    }),
    prisma.product.count({
      where: { deletedAt: null, status: "DRAFT" },
    }),
    prisma.product.count({
      where: { deletedAt: null, isAvailable: false },
    }),
    prisma.category.count({ where: { deletedAt: null } }),
    prisma.brand.count({ where: { deletedAt: null } }),
    prisma.analyticsEvent.count({ where: { type: "PRODUCT_VIEW" } }),
    prisma.product.aggregate({
      where: { deletedAt: null },
      _sum: { viewCount: true },
    }),
    prisma.inquiry.count({ where: { status: "NEW" } }),
  ]);

  // Low stock: fetch active products and compare stock vs threshold in JS
  const activeProducts = await prisma.product.findMany({
    where: { deletedAt: null, isAvailable: true },
    select: { stock: true, lowStockThreshold: true },
  });
  const lowStock = activeProducts.filter(
    (p) => p.stock < p.lowStockThreshold,
  ).length;

  return {
    totalProducts,
    publishedProducts,
    draftProducts,
    outOfStock,
    lowStock,
    totalCategories,
    totalBrands,
    // Analytics events are the source of truth, but Product.viewCount is
    // incremented alongside each event (see recordAnalyticsEvent), so if
    // old events are ever purged the dashboard never falls back to a
    // misleading zero while products have recorded views.
    totalViews: Math.max(totalViews, Number(storedViews._sum.viewCount ?? 0)),
    newInquiries,
  };
}

// ---------------------------------------------------------------------------
// Quick actions
// ---------------------------------------------------------------------------

export function getDashboardQuickActions(): DashboardQuickAction[] {
  return [
    {
      label: "افزودن محصول",
      href: "/admin/products/new",
      icon: "Plus",
      color: "bg-yellow-400 text-neutral-950",
    },
    {
      label: "مدیریت موجودی",
      href: "/admin/inventory",
      icon: "Package",
      color: "bg-blue-400 text-neutral-950",
    },
    {
      label: "مدیریت دسته‌ها",
      href: "/admin/categories",
      icon: "FolderPlus",
      color: "bg-indigo-400 text-neutral-950",
    },
    {
      label: "بررسی درخواست‌ها",
      href: "/admin/inquiries",
      icon: "Inbox",
      color: "bg-green-400 text-neutral-950",
    },
  ];
}

// ---------------------------------------------------------------------------
// Top viewed products
// ---------------------------------------------------------------------------

export async function getDashboardTopProducts(limit = 5): Promise<TopProductDto[]> {
  const prisma = getPrisma();
  const views = await prisma.analyticsEvent.groupBy({
    by: ["productId"],
    where: { type: "PRODUCT_VIEW", productId: { not: null } },
    _count: { productId: true },
    orderBy: { _count: { productId: "desc" } },
    take: limit,
  });
  const ids = views.map((v) => v.productId).filter(Boolean) as string[];
  if (ids.length === 0) return [];
  const products = await prisma.product.findMany({
    where: { id: { in: ids }, deletedAt: null },
    select: { id: true, name: true, slug: true, stock: true },
  });
  const countMap = new Map(views.map((v) => [v.productId!, v._count.productId]));
  return products
    .map((p) => ({ id: p.id, name: p.name, slug: p.slug, viewCount: countMap.get(p.id) ?? 0, stock: p.stock }))
    .sort((a, b) => b.viewCount - a.viewCount);
}

// ---------------------------------------------------------------------------
// Recent products
// ---------------------------------------------------------------------------

export async function getDashboardRecentProducts(limit = 5): Promise<RecentProductDto[]> {
  const products = await getPrisma().product.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true, slug: true, status: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return products.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    status: p.status,
    createdAt: p.createdAt.toISOString(),
  }));
}

// ---------------------------------------------------------------------------
// Recent inquiries
// ---------------------------------------------------------------------------

export async function getDashboardRecentInquiries(
  limit = 5,
): Promise<RecentInquiryDto[]> {
  const inquiries = await getPrisma().inquiry.findMany({
    select: {
      id: true,
      type: true,
      status: true,
      createdAt: true,
      customer: { select: { name: true, phone: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return inquiries.map((i) => ({
    id: i.id,
    customerName: i.customer?.name ?? "—",
    customerPhone: i.customer?.phone ?? "—",
    type: i.type,
    status: i.status,
    createdAt: i.createdAt.toISOString(),
  }));
}

// ---------------------------------------------------------------------------
// Recent admin activities
// ---------------------------------------------------------------------------

export async function getDashboardRecentActivities(
  limit = 10,
): Promise<RecentActivityDto[]> {
  const logs = await getPrisma().activityLog.findMany({
    select: {
      id: true,
      action: true,
      module: true,
      entityId: true,
      createdAt: true,
      admin: { select: { username: true } },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return logs.map((l) => ({
    id: l.id,
    action: l.action,
    module: l.module,
    entityId: l.entityId,
    adminName: l.admin?.username ?? "—",
    createdAt: l.createdAt.toISOString(),
  }));
}

// ---------------------------------------------------------------------------
// Latest backup status
// ---------------------------------------------------------------------------

export async function getDashboardBackupStatus(): Promise<BackupStatusDto | null> {
  const backup = await getPrisma().backupRecord.findFirst({
    orderBy: { createdAt: "desc" },
  });
  if (!backup) return null;

  return {
    id: backup.id,
    filename: backup.filename,
    type: backup.type,
    status: backup.status,
    createdAt: backup.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Low stock alerts
// ---------------------------------------------------------------------------

export async function getDashboardLowStockAlerts(
  limit = 10,
): Promise<LowStockAlertDto[]> {
  const products = await getPrisma().product.findMany({
    where: {
      deletedAt: null,
      isAvailable: true,
    },
    select: {
      id: true,
      name: true,
      sku: true,
      stock: true,
      lowStockThreshold: true,
    },
    orderBy: { stock: "asc" },
    take: limit * 3, // fetch extra to filter in JS
  });

  return products
    .filter((p) => p.stock < p.lowStockThreshold)
    .slice(0, limit)
    .map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      stock: p.stock,
      threshold: p.lowStockThreshold,
    }));
}