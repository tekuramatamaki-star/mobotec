/**
 * Activity Logs DB service.
 *
 * Read-only, paginated query over ActivityLog with filters:
 * admin, module, action, date range, and search.
 *
 * Append-only by design: there is no delete/edit API (AGENTS.md §7).
 * Every row is immutable (FK `onDelete: Restrict`).
 */
import { z } from "zod";

import { getPrisma } from "@/lib/prisma";

import { intSchema } from "./types";

import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// DTO
// ---------------------------------------------------------------------------

export interface ActivityLogDto {
  id: string;
  adminId: string;
  adminName: string | null;
  adminUsername: string | null;
  action: string;
  module: string;
  entityId: string | null;
  beforeData: Record<string, unknown> | null;
  afterData: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
}

interface ActivityLogRow {
  id: string;
  adminId: string;
  admin: { username: string } | null;
  action: string;
  module: string;
  entityId: string | null;
  beforeData: unknown;
  afterData: unknown;
  ip: string | null;
  createdAt: Date;
}

function toActivityLogDto(row: ActivityLogRow): ActivityLogDto {
  return {
    id: row.id,
    adminId: row.adminId,
    adminName: row.admin?.username ?? null,
    adminUsername: row.admin?.username ?? null,
    action: row.action,
    module: row.module,
    entityId: row.entityId,
    beforeData: (row.beforeData as Record<string, unknown> | null) ?? null,
    afterData: (row.afterData as Record<string, unknown> | null) ?? null,
    ip: row.ip,
    createdAt: row.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Input schema
// ---------------------------------------------------------------------------

export interface ListLogsOptions {
  admin?: string | null;
  module?: string | null;
  action?: string | null;
  search?: string | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  page?: number;
  pageSize?: number;
}

const listLogsSchema = z.object({
  admin: z.string().trim().max(64).optional(),
  module: z.string().trim().max(64).optional(),
  action: z.string().trim().max(64).optional(),
  search: z.string().trim().max(200).optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  page: intSchema.optional(),
  pageSize: intSchema.optional(),
});

export type ParsedListLogsInput = z.infer<typeof listLogsSchema>;

export function parseListLogs(input: unknown): ParsedListLogsInput {
  const result = listLogsSchema.safeParse(input ?? {});
  if (!result.success) {
    const first = result.error.issues[0];
    throw new Error(
      first?.message ?? "پارامترهای نامعتبر است",
    );
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const LOG_SELECT = {
  id: true,
  adminId: true,
  admin: { select: { username: true } },
  action: true,
  module: true,
  entityId: true,
  beforeData: true,
  afterData: true,
  ip: true,
  createdAt: true,
} satisfies Prisma.ActivityLogSelect;

export async function listLogs(
  options: ListLogsOptions = {},
): Promise<{
  items: ActivityLogDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const {
    admin,
    module,
    action,
    search,
    dateFrom,
    dateTo,
    page = 1,
    pageSize = 50,
  } = options;

  const where: Prisma.ActivityLogWhereInput = {
    ...(admin ? { adminId: admin } : {}),
    ...(module ? { module } : {}),
    ...(action ? { action } : {}),
    ...(dateFrom || dateTo
      ? {
          createdAt: {
            ...(dateFrom ? { gte: new Date(dateFrom) } : {}),
            ...(dateTo ? { lte: new Date(dateTo) } : {}),
          },
        }
      : {}),
  };

  if (search && search.trim()) {
    where.OR = [
      { action: { contains: search.trim(), mode: "insensitive" } },
      { module: { contains: search.trim(), mode: "insensitive" } },
      { admin: { username: { contains: search.trim(), mode: "insensitive" } } },
      { ip: { contains: search.trim(), mode: "insensitive" } },
    ];
  }

  const [rows, total] = await Promise.all([
    getPrisma().activityLog.findMany({
      where,
      select: LOG_SELECT,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    getPrisma().activityLog.count({ where }),
  ]);

  return {
    items: rows.map(toActivityLogDto),
    total,
    page,
    pageSize,
    totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
  };
}

/** Distinct modules used in the audit log (for filter dropdown). */
export async function getLogModules(): Promise<string[]> {
  const rows = await getPrisma().activityLog.findMany({
    select: { module: true },
    distinct: ["module"],
    orderBy: { module: "asc" },
  });
  return rows.map((r) => r.module).filter(Boolean) as string[];
}

/** Distinct actions used in the audit log (for filter dropdown). */
export async function getLogActions(): Promise<string[]> {
  const rows = await getPrisma().activityLog.findMany({
    select: { action: true },
    distinct: ["action"],
    orderBy: { action: "asc" },
  });
  return rows.map((r) => r.action).filter(Boolean) as string[];
}

/** Distinct admin usernames used in the audit log (for filter dropdown). */
export async function getLogAdmins(): Promise<{ id: string; username: string }[]> {
  const rows = await getPrisma().activityLog.findMany({
    select: { adminId: true, admin: { select: { username: true } } },
    distinct: ["adminId"],
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return rows
    .map((r) => ({ id: r.adminId, username: r.admin?.username ?? "" }))
    .filter((r) => r.username);
}

/**
 * Formats `beforeData`/`afterData` as a pretty JSON diff string for display.
 */
export function formatJsonDiff(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): string {
  const lines: string[] = [];
  const allKeys = new Set([
    ...(before ? Object.keys(before) : []),
    ...(after ? Object.keys(after) : []),
  ]);

  for (const key of allKeys) {
    const b = before?.[key];
    const a = after?.[key];
    const bStr = JSON.stringify(b);
    const aStr = JSON.stringify(a);
    if (bStr === aStr) continue;
    lines.push(
      `  "${key}": ${bStr} → ${aStr}`,
    );
  }

  if (lines.length === 0) return "بدون تغییر";

  return `{\n${lines.join(",\n")}\n}`;
}
