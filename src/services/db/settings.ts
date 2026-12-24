/**
 * System Settings DB service (AGENTS.md §4, §5).
 *
 * Manages `SiteSetting` keys (`system.general`, `system.technical`) for:
 *  -عمومی: shop name, domain, timezone, currency, contact info
 *  -فنی: maintenance mode, cache clear, system health check
 *
 * All mutations log to ActivityLog (module: "settings").
 * Never exposes secret env values (TELEGRAM_BOT_TOKEN, DATABASE_URL) — only
 * presence booleans for health checks.
 */
import { getPrisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { logActivity } from "./activity";
import { parsePhoneNumbers } from "@/lib/contact-template";

import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface GeneralSettings {
  shopName: string;
  domain: string;
  timezone: string;
  currency: string;
  contactPhone?: string | null;
  contactEmail?: string | null;
  contactAddress?: string | null;
}

export interface TechnicalSettings {
  maintenanceMode: boolean;
}

export interface HealthCheckResult {
  dbConnected: boolean;
  storageConfigured: boolean;
  telegramConfigured: boolean;
  records: {
    products: number;
    categories: number;
    brands: number;
    users: number;
    orders: number;
  };
}

// ---------------------------------------------------------------------------
// SiteSetting key constants
// ---------------------------------------------------------------------------

const SETTINGS_GENERAL_KEY = "system.general";
const SETTINGS_TECHNICAL_KEY = "system.technical";
const SETTINGS_BACKUP_SCHEDULE_KEY = "system.backupSchedule";

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

const DEFAULT_GENERAL: GeneralSettings = {
  shopName: "موبوتک",
  domain: "mobotec.ir",
  timezone: "Asia/Tehran",
  currency: "تومان",
  contactPhone: null,
  contactEmail: null,
  contactAddress: null,
};

const DEFAULT_TECHNICAL: TechnicalSettings = {
  maintenanceMode: false,
};

// ---------------------------------------------------------------------------
// Input schemas
// ---------------------------------------------------------------------------

/**
 * Contact phone field — accepts the legacy single string, a newline-joined
 * multi-number string (canonical storage format) or a raw string[] from the
 * admin multi-phone editor. Arrays are joined with `\n` here so the stored
 * value always stays a plain string (no schema migration needed).
 * Raised from 32 → 500 chars to fit several numbers.
 */
const contactPhoneSchema = z.preprocess(
  (value) =>
    Array.isArray(value)
      ? value
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean)
          .join("\n")
      : value,
  z.string().trim().max(500).nullable().optional(),
);

const generalSettingsSchema = z.object({
  shopName: z.string().trim().min(1, "نام فروشگاه الزامی است").max(200).optional(),
  domain: z.string().trim().min(1, "دامنه الزامی است").max(200).optional(),
  timezone: z.string().trim().min(1, "منطقه زمانی الزامی است").max(100).optional(),
  currency: z.string().trim().min(1, "واحد پول الزامی است").max(32).optional(),
  contactPhone: contactPhoneSchema,
  contactEmail: z.string().trim().email().max(200).nullable().optional(),
  contactAddress: z.string().trim().max(500).nullable().optional(),
});

const technicalSettingsSchema = z.object({
  maintenanceMode: z.boolean().optional(),
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toGeneralSettings(value: unknown): GeneralSettings {
  const parsed = generalSettingsSchema.safeParse(value ?? {});
  return { ...DEFAULT_GENERAL, ...(parsed.success ? parsed.data : {}) };
}

function toTechnicalSettings(value: unknown): TechnicalSettings {
  const parsed = technicalSettingsSchema.safeParse(value ?? {});
  return { ...DEFAULT_TECHNICAL, ...(parsed.success ? parsed.data : {}) };
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export async function getGeneralSettings(): Promise<GeneralSettings> {
  const row = await getPrisma().siteSetting.findUnique({
    where: { key: SETTINGS_GENERAL_KEY },
    select: { publishedValue: true },
  });
  return row ? toGeneralSettings(row.publishedValue) : DEFAULT_GENERAL;
}

export async function getTechnicalSettings(): Promise<TechnicalSettings> {
  const row = await getPrisma().siteSetting.findUnique({
    where: { key: SETTINGS_TECHNICAL_KEY },
    select: { publishedValue: true },
  });
  return row ? toTechnicalSettings(row.publishedValue) : DEFAULT_TECHNICAL;
}

export async function getBackupSchedule(): Promise<{
  frequency: "daily" | "weekly" | "monthly" | "off";
  retentionCount: number;
}> {
  const row = await getPrisma().siteSetting.findUnique({
    where: { key: SETTINGS_BACKUP_SCHEDULE_KEY },
    select: { publishedValue: true },
  });
  if (!row) return { frequency: "off", retentionCount: 30 };
  const parsed = z
    .object({
      frequency: z.enum(["daily", "weekly", "monthly", "off"]).optional(),
      retentionCount: z.number().int().min(1).max(365).optional(),
    })
    .safeParse(row.publishedValue ?? {});
  return {
    frequency: (parsed.success ? parsed.data?.frequency : undefined) ?? "off",
    retentionCount: (parsed.success ? parsed.data?.retentionCount : undefined) ?? 30,
  };
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export async function updateGeneralSettings(
  input: unknown,
  ctx: { adminId: string; ip?: string },
): Promise<GeneralSettings> {
  const data = generalSettingsSchema.safeParse(input ?? {});
  if (!data.success) {
    const first = data.error.issues[0];
    throw new Error(first?.message ?? "تنظیمات نامعتبر است");
  }

  // Normalize the phone value to the canonical newline-separated format:
  // legacy hyphen/comma-separated values are split into clean numbers.
  const sanitized = {
    ...data.data,
    contactPhone:
      data.data.contactPhone != null
        ? parsePhoneNumbers(data.data.contactPhone).join("\n")
        : data.data.contactPhone,
  };

  const existing = await getPrisma().siteSetting.findUnique({
    where: { key: SETTINGS_GENERAL_KEY },
    select: { publishedValue: true },
  });

  const merged = { ...toGeneralSettings(existing?.publishedValue), ...sanitized };
  const before = existing ? toGeneralSettings(existing.publishedValue) : null;

  const updated = await getPrisma().siteSetting.upsert({
    where: { key: SETTINGS_GENERAL_KEY },
    update: { publishedValue: merged as Prisma.InputJsonValue },
    create: {
      key: SETTINGS_GENERAL_KEY,
      draftValue: {} as Prisma.InputJsonValue,
      publishedValue: merged as Prisma.InputJsonValue,
    },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "settings",
    entityId: updated.id,
    before: before ? { general: before } : undefined,
    after: { general: merged },
    ip: ctx.ip,
  });

  return merged;
}

export async function updateTechnicalSettings(
  input: unknown,
  ctx: { adminId: string; ip?: string },
): Promise<TechnicalSettings> {
  const data = technicalSettingsSchema.safeParse(input ?? {});
  if (!data.success) {
    const first = data.error.issues[0];
    throw new Error(first?.message ?? "تنظیمات فنی نامعتبر است");
  }

  const existing = await getPrisma().siteSetting.findUnique({
    where: { key: SETTINGS_TECHNICAL_KEY },
    select: { publishedValue: true },
  });

  const merged = { ...toTechnicalSettings(existing?.publishedValue), ...data.data };
  const before = existing ? toTechnicalSettings(existing.publishedValue) : null;

  const updated = await getPrisma().siteSetting.upsert({
    where: { key: SETTINGS_TECHNICAL_KEY },
    update: { publishedValue: merged as Prisma.InputJsonValue },
    create: {
      key: SETTINGS_TECHNICAL_KEY,
      draftValue: {} as Prisma.InputJsonValue,
      publishedValue: merged as Prisma.InputJsonValue,
    },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "settings",
    entityId: updated.id,
    before: before ? { technical: before } : undefined,
    after: { technical: merged },
    ip: ctx.ip,
  });

  return merged;
}

export async function updateBackupSchedule(
  input: { frequency: "daily" | "weekly" | "monthly" | "off"; retentionCount: number },
  ctx: { adminId: string; ip?: string },
): Promise<{ frequency: string; retentionCount: number }> {
  const schema = z.object({
    frequency: z.enum(["daily", "weekly", "monthly", "off"]),
    retentionCount: z.number().int().min(1).max(365),
  });
  const parsed = schema.safeParse(input ?? {});
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new Error(first?.message ?? "تنظیمات بکاپ نامعتبر است");
  }

  const existing = await getPrisma().siteSetting.findUnique({
    where: { key: SETTINGS_BACKUP_SCHEDULE_KEY },
    select: { publishedValue: true },
  });

  const updated = await getPrisma().siteSetting.upsert({
    where: { key: SETTINGS_BACKUP_SCHEDULE_KEY },
    update: { publishedValue: parsed.data as Prisma.InputJsonValue },
    create: {
      key: SETTINGS_BACKUP_SCHEDULE_KEY,
      draftValue: {} as Prisma.InputJsonValue,
      publishedValue: parsed.data as Prisma.InputJsonValue,
    },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "settings",
    entityId: updated.id,
    before: existing ? { backupSchedule: existing.publishedValue } : undefined,
    after: { backupSchedule: parsed.data },
    ip: ctx.ip,
  });

  return parsed.data;
}

// ---------------------------------------------------------------------------
// Cache clear
// ---------------------------------------------------------------------------

export async function clearCache(
  ctx: { adminId: string; ip?: string },
): Promise<{ ok: boolean }> {
  revalidatePath("/", "layout");
  revalidatePath("/admin", "layout");

  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "settings",
    after: { cacheCleared: true },
    ip: ctx.ip,
  });

  return { ok: true };
}

// ---------------------------------------------------------------------------
// Health check
// ---------------------------------------------------------------------------

export async function getSystemHealth(): Promise<HealthCheckResult> {
  let dbConnected = false;
  let records = { products: 0, categories: 0, brands: 0, users: 0, orders: 0 };

  try {
    const [products, categories, brands, users] = await Promise.all([
      getPrisma().product.count({ where: { deletedAt: null } }),
      getPrisma().category.count({ where: { deletedAt: null } }),
      getPrisma().brand.count({ where: { deletedAt: null } }),
      getPrisma().adminUser.count(),
    ]);
    dbConnected = true;
    records = { products, categories, brands, users, orders: 0 };
  } catch {
    // DB unreachable — keep defaults
  }

  const storageConfigured = Boolean(process.env.DATABASE_URL);
  const telegramConfigured = Boolean(
    process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHANNEL_ID,
  );

  return {
    dbConnected,
    storageConfigured,
    telegramConfigured,
    records,
  };
}
