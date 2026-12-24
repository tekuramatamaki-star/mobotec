/**
 * Backup & Restore DB service.
 *
 * - createBackupSnapshot(): exports core shop data into a versioned JSON
 *   payload with SHA-256 checksum, records a BackupRecord (MANUAL, SUCCESS),
 *   returns downloadable JSON (Content-Disposition: attachment).
 * - restoreBackupSnapshot(): validates backup JSON structure & SHA-256
 *   checksum first, auto-creates a pre-restore safety BackupRecord snapshot,
 *   restores selected/full data inside a safe transaction with ActivityLog.
 * - listBackups() / deleteBackup(): history management.
 * - updateBackupSchedule(): save auto-backup schedule in SiteSetting.
 *
 * Every mutation logs to ActivityLog (module: "backups").
 */
import { createHash } from "crypto";

import { getPrisma } from "@/lib/prisma";

import { logActivity } from "./activity";

import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface BackupRecordDto {
  id: string;
  filename: string;
  sizeBytes: number;
  type: "MANUAL" | "AUTO";
  status: "SUCCESS" | "FAILED";
  storageLocation: string;
  checksum?: string | null;
  createdAt: string;
}

export interface BackupPayload {
  version: string;
  exportedAt: string;
  checksum: string;
  data: {
    categories: unknown[];
    brands: unknown[];
    products: unknown[];
    productImages: unknown[];
    inventoryMovements: unknown[];
    deviceImeis: unknown[];
    contactChannels: unknown[];
    customers: unknown[];
    inquiries: unknown[];
    mediaAssets: unknown[];
    pages: unknown[];
    articles: unknown[];
    faqs: unknown[];
    banners: unknown[];
    siteSettings: unknown[];
    redirectRules: unknown[];
  };
}

// ---------------------------------------------------------------------------
// Backup snapshot creation
// ---------------------------------------------------------------------------

export async function createBackupSnapshot(
  ctx: { adminId: string; ip?: string },
): Promise<{
  ok: boolean;
  filename: string;
  sizeBytes: number;
  checksum: string;
  payload: string; // JSON string for download
}> {
  const prisma = getPrisma();
  const version = "1.0.0";
  const exportedAt = new Date().toISOString();

  // Export all core shop data
  const [
    categories,
    brands,
    products,
    productImages,
    inventoryMovements,
    deviceImeis,
    contactChannels,
    customers,
    inquiries,
    mediaAssets,
    pages,
    articles,
    faqs,
    banners,
    siteSettings,
    redirectRules,
  ] = await Promise.all([
    prisma.category.findMany(),
    prisma.brand.findMany(),
    prisma.product.findMany(),
    prisma.productImage.findMany(),
    prisma.inventoryMovement.findMany(),
    prisma.deviceImei.findMany(),
    prisma.contactChannel.findMany(),
    prisma.customer.findMany(),
    prisma.inquiry.findMany(),
    prisma.mediaAsset.findMany(),
    prisma.page.findMany(),
    prisma.article.findMany(),
    prisma.faq.findMany(),
    prisma.banner.findMany(),
    prisma.siteSetting.findMany(),
    prisma.redirectRule.findMany(),
  ]);

  const payload: BackupPayload = {
    version,
    exportedAt,
    checksum: "", // will be filled after hashing
    data: {
      categories,
      brands,
      products,
      productImages,
      inventoryMovements,
      deviceImeis,
      contactChannels,
      customers,
      inquiries,
      mediaAssets,
      pages,
      articles,
      faqs,
      banners,
      siteSettings,
      redirectRules,
    },
  };

  const payloadJson = JSON.stringify(payload, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2);
  const checksum = createHash("sha256").update(payloadJson).digest("hex");

  // Update checksum in payload
  payload.checksum = checksum;
  const finalPayloadJson = JSON.stringify(payload, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2);
  const sizeBytes = Buffer.byteLength(finalPayloadJson, "utf8");

  const filename = `mobotec_backup_${new Date().toISOString().replace(/[:.]/g, "-")}.json`;

  // Record BackupRecord
  const record = await prisma.backupRecord.create({
    data: {
      filename,
      sizeBytes,
      type: "MANUAL",
      status: "SUCCESS",
      storageLocation: "local",
      checksum,
    },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "CREATE",
    module: "backups",
    entityId: record.id,
    after: {
      filename,
      sizeBytes,
      checksum,
      recordCount: Object.values(payload.data).reduce(
        (sum, arr) => sum + arr.length,
        0,
      ),
    },
    ip: ctx.ip,
  });

  return {
    ok: true,
    filename,
    sizeBytes,
    checksum,
    payload: finalPayloadJson,
  };
}

// ---------------------------------------------------------------------------
// Read-only backup snapshot generation (zero DB writes)
// ---------------------------------------------------------------------------

export interface BackupSnapshotStats {
  categories: number;
  brands: number;
  products: number;
  productImages: number;
  inventoryMovements: number;
  deviceImeis: number;
  contactChannels: number;
  customers: number;
  inquiries: number;
  mediaAssets: number;
  pages: number;
  articles: number;
  faqs: number;
  banners: number;
  siteSettings: number;
  redirectRules: number;
  totalRecords: number;
}

/**
 * Generates a full read-only backup snapshot JSON in memory with ZERO database
 * writes. Reads all store data and returns `{ filename, jsonContent, stats }`.
 * Safe to call from cron jobs, GitHub Actions, or any context where DB writes
 * must be avoided entirely.
 */
export async function generateBackupSnapshotJson(): Promise<{
  filename: string;
  jsonContent: string;
  stats: BackupSnapshotStats;
}> {
  const prisma = getPrisma();
  const version = "1.0.0";
  const exportedAt = new Date().toISOString();

  // Export all core shop data (read-only)
  const [
    categories,
    brands,
    products,
    productImages,
    inventoryMovements,
    deviceImeis,
    contactChannels,
    customers,
    inquiries,
    mediaAssets,
    pages,
    articles,
    faqs,
    banners,
    siteSettings,
    redirectRules,
  ] = await Promise.all([
    prisma.category.findMany(),
    prisma.brand.findMany(),
    prisma.product.findMany(),
    prisma.productImage.findMany(),
    prisma.inventoryMovement.findMany(),
    prisma.deviceImei.findMany(),
    prisma.contactChannel.findMany(),
    prisma.customer.findMany(),
    prisma.inquiry.findMany(),
    prisma.mediaAsset.findMany(),
    prisma.page.findMany(),
    prisma.article.findMany(),
    prisma.faq.findMany(),
    prisma.banner.findMany(),
    prisma.siteSetting.findMany(),
    prisma.redirectRule.findMany(),
  ]);

  const payload: BackupPayload = {
    version,
    exportedAt,
    checksum: "", // will be filled after hashing
    data: {
      categories,
      brands,
      products,
      productImages,
      inventoryMovements,
      deviceImeis,
      contactChannels,
      customers,
      inquiries,
      mediaAssets,
      pages,
      articles,
      faqs,
      banners,
      siteSettings,
      redirectRules,
    },
  };

  // BigInt-safe serialization: Prisma may return BigInt-typed fields (e.g.
  // large integers) which JSON.stringify cannot serialize by default.
  const bigintReplacer = (_: unknown, value: unknown): unknown =>
    typeof value === "bigint" ? value.toString() : value;

  const payloadJson = JSON.stringify(payload, bigintReplacer, 2);
  if (!payloadJson || payloadJson.length === 0) {
    throw new Error("Backup snapshot: generated JSON payload is empty");
  }
  const checksum = createHash("sha256").update(payloadJson).digest("hex");

  // Update checksum in payload
  payload.checksum = checksum;
  const finalPayloadJson = JSON.stringify(payload, bigintReplacer, 2);
  if (!finalPayloadJson || finalPayloadJson.length === 0) {
    throw new Error("Backup snapshot: final JSON payload is empty");
  }

  const filename = `mobotec_backup_${new Date().toISOString().replace(/[:.]/g, "-")}.json`;

  const stats: BackupSnapshotStats = {
    categories: categories.length,
    brands: brands.length,
    products: products.length,
    productImages: productImages.length,
    inventoryMovements: inventoryMovements.length,
    deviceImeis: deviceImeis.length,
    contactChannels: contactChannels.length,
    customers: customers.length,
    inquiries: inquiries.length,
    mediaAssets: mediaAssets.length,
    pages: pages.length,
    articles: articles.length,
    faqs: faqs.length,
    banners: banners.length,
    siteSettings: siteSettings.length,
    redirectRules: redirectRules.length,
    totalRecords:
      categories.length +
      brands.length +
      products.length +
      productImages.length +
      inventoryMovements.length +
      deviceImeis.length +
      contactChannels.length +
      customers.length +
      inquiries.length +
      mediaAssets.length +
      pages.length +
      articles.length +
      faqs.length +
      banners.length +
      siteSettings.length +
      redirectRules.length,
  };

  return {
    filename,
    jsonContent: finalPayloadJson,
    stats,
  };
}

// ---------------------------------------------------------------------------
// Backup validation
// ---------------------------------------------------------------------------

interface ValidatedBackup {
  valid: boolean;
  payload?: BackupPayload;
  error?: string;
}

export function validateBackupPayload(raw: string): ValidatedBackup {
  try {
    const parsed = JSON.parse(raw) as BackupPayload;

    if (!parsed.version || !parsed.exportedAt || !parsed.checksum) {
      return { valid: false, error: "ساختار بکاپ ناقص است" };
    }

    if (
      !parsed.data ||
      typeof parsed.data !== "object" ||
      Array.isArray(parsed.data)
    ) {
      return { valid: false, error: "قسمت داده‌های بکاپ نامعتبر است" };
    }

    // Verify checksum
    const payloadWithoutChecksum = { ...parsed, checksum: "" };
    const expectedChecksum = createHash(
      "sha256",
    ).update(JSON.stringify(payloadWithoutChecksum, null, 2)).digest("hex");

    if (expectedChecksum !== parsed.checksum) {
      return {
        valid: false,
        error: "چک‌Sum بکاپ مطابقت ندارد (فایل تغییر کرده یا خراب است)",
      };
    }

    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, error: "فایل بکاپ معتبر JSON نیست" };
  }
}

// ---------------------------------------------------------------------------
// Safe restore
// ---------------------------------------------------------------------------

export async function restoreBackupSnapshot(
  rawPayload: string,
  ctx: { adminId: string; ip?: string },
): Promise<{
  ok: boolean;
  restoredCounts: Record<string, number>;
}> {
  const validation = validateBackupPayload(rawPayload);
  if (!validation.valid || !validation.payload) {
    throw new Error(validation.error || "بکاپ نامعتبر است");
  }

  const payload = validation.payload;
  const prisma = getPrisma();

  // Create pre-restore safety snapshot
  const safetySnapshot = await createBackupSnapshot(ctx);

  const restoredCounts: Record<string, number> = {};

  // Restore inside a transaction
  await prisma.$transaction(async (tx) => {
    // Clear existing data (respecting FK order: children first)
    await tx.inventoryMovement.deleteMany();
    await tx.deviceImei.deleteMany();
    await tx.productImage.deleteMany();
    await tx.productHistory.deleteMany();
    await tx.product.deleteMany();
    await tx.category.deleteMany();
    await tx.brand.deleteMany();
    await tx.inquiry.deleteMany();
    await tx.customer.deleteMany();
    await tx.contactChannel.deleteMany();
    await tx.mediaAsset.deleteMany();
    await tx.article.deleteMany();
    await tx.page.deleteMany();
    await tx.faq.deleteMany();
    await tx.banner.deleteMany();
    await tx.redirectRule.deleteMany();
    await tx.siteSetting.deleteMany();

    // Restore in dependency order (parents first)
    const restoreCounts: Record<string, number> = {};

    for (const cat of payload.data.categories ?? []) {
      await tx.category.create({ data: cat as Prisma.CategoryCreateInput });
      restoreCounts.categories = (restoreCounts.categories ?? 0) + 1;
    }
    for (const brand of payload.data.brands ?? []) {
      await tx.brand.create({ data: brand as Prisma.BrandCreateInput });
      restoreCounts.brands = (restoreCounts.brands ?? 0) + 1;
    }
    for (const product of payload.data.products ?? []) {
      await tx.product.create({ data: product as Prisma.ProductCreateInput });
      restoreCounts.products = (restoreCounts.products ?? 0) + 1;
    }
    for (const img of payload.data.productImages ?? []) {
      await tx.productImage.create({ data: img as Prisma.ProductImageCreateInput });
      restoreCounts.productImages = (restoreCounts.productImages ?? 0) + 1;
    }
    for (const mov of payload.data.inventoryMovements ?? []) {
      await tx.inventoryMovement.create({ data: mov as Prisma.InventoryMovementCreateInput });
      restoreCounts.inventoryMovements = (restoreCounts.inventoryMovements ?? 0) + 1;
    }
    for (const im of payload.data.deviceImeis ?? []) {
      await tx.deviceImei.create({ data: im as Prisma.DeviceImeiCreateInput });
      restoreCounts.deviceImeis = (restoreCounts.deviceImeis ?? 0) + 1;
    }
    for (const ch of payload.data.contactChannels ?? []) {
      await tx.contactChannel.create({ data: ch as Prisma.ContactChannelCreateInput });
      restoreCounts.contactChannels = (restoreCounts.contactChannels ?? 0) + 1;
    }
    for (const cust of payload.data.customers ?? []) {
      await tx.customer.create({ data: cust as Prisma.CustomerCreateInput });
      restoreCounts.customers = (restoreCounts.customers ?? 0) + 1;
    }
    for (const inq of payload.data.inquiries ?? []) {
      await tx.inquiry.create({ data: inq as Prisma.InquiryCreateInput });
      restoreCounts.inquiries = (restoreCounts.inquiries ?? 0) + 1;
    }
    for (const media of payload.data.mediaAssets ?? []) {
      await tx.mediaAsset.create({ data: media as Prisma.MediaAssetCreateInput });
      restoreCounts.mediaAssets = (restoreCounts.mediaAssets ?? 0) + 1;
    }
    for (const pg of payload.data.pages ?? []) {
      await tx.page.create({ data: pg as Prisma.PageCreateInput });
      restoreCounts.pages = (restoreCounts.pages ?? 0) + 1;
    }
    for (const art of payload.data.articles ?? []) {
      await tx.article.create({ data: art as Prisma.ArticleCreateInput });
      restoreCounts.articles = (restoreCounts.articles ?? 0) + 1;
    }
    for (const faq of payload.data.faqs ?? []) {
      await tx.faq.create({ data: faq as Prisma.FaqCreateInput });
      restoreCounts.faqs = (restoreCounts.faqs ?? 0) + 1;
    }
    for (const ban of payload.data.banners ?? []) {
      await tx.banner.create({ data: ban as Prisma.BannerCreateInput });
      restoreCounts.banners = (restoreCounts.banners ?? 0) + 1;
    }
    for (const ss of payload.data.siteSettings ?? []) {
      await tx.siteSetting.create({ data: ss as Prisma.SiteSettingCreateInput });
      restoreCounts.siteSettings = (restoreCounts.siteSettings ?? 0) + 1;
    }
    for (const rr of payload.data.redirectRules ?? []) {
      await tx.redirectRule.create({ data: rr as Prisma.RedirectRuleCreateInput });
      restoreCounts.redirectRules = (restoreCounts.redirectRules ?? 0) + 1;
    }
    for (const faq of payload.data.faqs ?? []) {
      await tx.faq.create({ data: faq as Prisma.FaqCreateInput });
      restoreCounts.faqs = (restoreCounts.faqs ?? 0) + 1;
    }
    for (const ban of payload.data.banners ?? []) {
      await tx.banner.create({ data: ban as Prisma.BannerCreateInput });
      restoreCounts.banners = (restoreCounts.banners ?? 0) + 1;
    }
    for (const ss of payload.data.siteSettings ?? []) {
      await tx.siteSetting.create({ data: ss as Prisma.SiteSettingCreateInput });
      restoreCounts.siteSettings = (restoreCounts.siteSettings ?? 0) + 1;
    }
    for (const rr of payload.data.redirectRules ?? []) {
      await tx.redirectRule.create({ data: rr as Prisma.RedirectRuleCreateInput });
      restoreCounts.redirectRules = (restoreCounts.redirectRules ?? 0) + 1;
    }

    Object.assign(restoredCounts, restoreCounts);
  });

  // Record restore in ActivityLog
  await logActivity({
    adminId: ctx.adminId,
    action: "RESTORE",
    module: "backups",
    after: {
      restoredCounts,
      safetySnapshotId: safetySnapshot.filename,
      checksum: payload.checksum,
    },
    ip: ctx.ip,
  });

  return { ok: true, restoredCounts };
}

// ---------------------------------------------------------------------------
// Backup history
// ---------------------------------------------------------------------------

export async function listBackups(
  page = 1,
  pageSize = 20,
): Promise<{
  items: BackupRecordDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const prisma = getPrisma();
  const [rows, total] = await Promise.all([
    prisma.backupRecord.findMany({
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.backupRecord.count(),
  ]);

  return {
    items: rows.map((r) => ({
      id: r.id,
      filename: r.filename,
      sizeBytes: r.sizeBytes,
      type: r.type as "MANUAL" | "AUTO",
      status: r.status as "SUCCESS" | "FAILED",
      storageLocation: r.storageLocation,
      checksum: r.checksum ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
    totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
  };
}

export async function deleteBackup(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<{ ok: boolean }> {
  const prisma = getPrisma();
  const existing = await prisma.backupRecord.findUnique({ where: { id } });
  if (!existing) {
    throw new Error("بکاپ مورد نظر یافت نشد");
  }

  await prisma.backupRecord.delete({ where: { id } });

  await logActivity({
    adminId: ctx.adminId,
    action: "DELETE",
    module: "backups",
    entityId: id,
    before: { filename: existing.filename, checksum: existing.checksum },
    after: { deleted: true },
    ip: ctx.ip,
  });

  return { ok: true };
}
