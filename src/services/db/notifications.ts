/**
 * Notifications DB service.
 *
 * - List notifications filtered by severity (`INFO`, `WARNING`, `CRITICAL`)
 *   and read status
 * - Mark single notification as read
 * - Mark all notifications as read
 * - Delete read notifications
 * - Every mutation logs to ActivityLog (AGENTS.md §7)
 */
import { z } from "zod";

import { getPrisma } from "@/lib/prisma";

import { logActivity } from "./activity";
import { ServiceError, intSchema } from "./types";

import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// DTO
// ---------------------------------------------------------------------------

export interface NotificationDto {
  id: string;
  title: string;
  message: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  isRead: boolean;
  targetRoles: string[];
  createdAt: string;
}

interface NotificationRow {
  id: string;
  title: string;
  message: string;
  severity: string;
  isRead: boolean;
  targetRoles: string[];
  createdAt: Date;
}

function toNotificationDto(row: NotificationRow): NotificationDto {
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    severity: row.severity as NotificationDto["severity"],
    isRead: row.isRead,
    targetRoles: row.targetRoles,
    createdAt: row.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Input schemas
// ---------------------------------------------------------------------------

export interface ListNotificationsOptions {
  severity?: "INFO" | "WARNING" | "CRITICAL" | "all";
  isRead?: boolean | "all";
  page?: number;
  pageSize?: number;
}

const listNotificationsSchema = z.object({
  severity: z
    .enum(["INFO", "WARNING", "CRITICAL", "all"] as const)
    .default("all"),
  isRead: z.enum(["true", "false", "all"] as const).default("all"),
  page: intSchema.optional(),
  pageSize: intSchema.optional(),
});

export type ParsedListNotificationsInput = z.infer<
  typeof listNotificationsSchema
>;

export function parseListNotifications(input: unknown): ParsedListNotificationsInput {
  const result = listNotificationsSchema.safeParse(input ?? {});
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(
      first?.message ?? "پارامترهای نامعتبر است",
      "VALIDATION",
    );
  }
  return result.data;
}

export interface MarkReadInput {
  notificationId: string;
}

const markReadSchema = z.object({
  notificationId: z.string().trim().min(1, "شناسه اعلان الزامی است"),
});

export type ParsedMarkReadInput = z.infer<typeof markReadSchema>;

export function parseMarkRead(input: unknown): ParsedMarkReadInput {
  const result = markReadSchema.safeParse(input ?? {});
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(
      first?.message ?? "شناسه اعلان نامعتبر است",
      "VALIDATION",
    );
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const NOTIFICATION_SELECT = {
  id: true,
  title: true,
  message: true,
  severity: true,
  isRead: true,
  targetRoles: true,
  createdAt: true,
} satisfies Prisma.NotificationSelect;

export async function listNotifications(
  options: ListNotificationsOptions = {},
): Promise<{
  items: NotificationDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  unreadCount: number;
}> {
  const {
    severity,
    isRead,
    page = 1,
    pageSize = 50,
  } = options;

  const where: Prisma.NotificationWhereInput = {
    ...(severity && severity !== "all" ? { severity } : {}),
    ...(isRead && isRead !== "all" ? { isRead } : {}),
  };

  const [rows, total, unreadCount] = await Promise.all([
    getPrisma().notification.findMany({
      where,
      select: NOTIFICATION_SELECT,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    getPrisma().notification.count({ where }),
    getPrisma().notification.count({ where: { isRead: false } }),
  ]);

  return {
    items: rows.map(toNotificationDto),
    total,
    page,
    pageSize,
    totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
    unreadCount,
  };
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export async function markNotificationAsRead(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<NotificationDto> {
  const prisma = getPrisma();
  const existing = await getPrisma().notification.findUnique({
    where: { id },
    select: NOTIFICATION_SELECT,
  });
  if (!existing) {
    throw new ServiceError("اعلان مورد نظر یافت نشد", "NOT_FOUND");
  }

  const updated = await prisma.notification.update({
    where: { id },
    data: { isRead: true },
    select: NOTIFICATION_SELECT,
  });

  const dto = toNotificationDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "notifications",
    entityId: id,
    after: { isRead: true },
    ip: ctx.ip,
  });
  return dto;
}

export async function markAllNotificationsAsRead(
  ctx: { adminId: string; ip?: string },
): Promise<{ ok: boolean; count: number }> {
  const prisma = getPrisma();
  const result = await prisma.notification.updateMany({
    where: { isRead: false },
    data: { isRead: true },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "notifications",
    after: { markedReadCount: result.count },
    ip: ctx.ip,
  });
  return { ok: true, count: result.count };
}

export async function deleteReadNotifications(
  ctx: { adminId: string; ip?: string },
): Promise<{ ok: boolean; count: number }> {
  const prisma = getPrisma();
  const result = await prisma.notification.deleteMany({
    where: { isRead: true },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "DELETE",
    module: "notifications",
    after: { deletedCount: result.count },
    ip: ctx.ip,
  });
  return { ok: true, count: result.count };
}

/**
 * Create a broadcast notification (used internally by other services).
 * Not exposed via public API — admin-only via seed or direct service call.
 */
export async function createNotification(
  input: {
    title: string;
    message: string;
    severity?: "INFO" | "WARNING" | "CRITICAL";
    targetRoles?: string[];
  },
  ctx: { adminId: string; ip?: string },
): Promise<NotificationDto> {
  const created = await getPrisma().notification.create({
    data: {
      title: input.title,
      message: input.message,
      severity: input.severity ?? "INFO",
      targetRoles: input.targetRoles ?? [],
    },
    select: NOTIFICATION_SELECT,
  });

  const dto = toNotificationDto(created);
  await logActivity({
    adminId: ctx.adminId,
    action: "CREATE",
    module: "notifications",
    entityId: dto.id,
    after: { title: dto.title, severity: dto.severity },
    ip: ctx.ip,
  });
  return dto;
}
