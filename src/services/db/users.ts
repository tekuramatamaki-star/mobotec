/**
 * Users & Security DB service (AdminUser + AdminSession).
 *
 * - List admins (excluding passwordHash), create/update role/permissions/isActive
 * - Reset password (hashes via src/lib/auth/password.ts)
 * - Unlock locked accounts (failedLoginAttempts = 0, lockedUntil = null)
 * - Revoke all sessions (deleteMany on AdminSession — "خروج از تمام دستگاه‌ها")
 * - Prevent deleting/deactivating the last active SUPER_ADMIN or self-demotion
 * - Every mutation logs to ActivityLog (AGENTS.md §7)
 */
import { z } from "zod";

import { hashPassword, serializePasswordHash } from "@/lib/auth/password";

import { getPrisma } from "@/lib/prisma";

import { logActivity } from "./activity";
import { ServiceError, intSchema } from "./types";

import type { AdminRole, Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// DTO (JSON-serializable — never exposes passwordHash)
// ---------------------------------------------------------------------------

export interface AdminUserDto {
  id: string;
  username: string;
  email: string;
  role: string;
  permissions: Record<string, unknown>;
  isActive: boolean;
  twoFactorEnabled: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  sessionCount: number;
  createdAt: string;
  updatedAt: string;
}

interface AdminUserRow {
  id: string;
  username: string;
  email: string;
  role: string;
  permissions: unknown;
  isActive: boolean;
  twoFactorEnabled: boolean;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  _count?: { sessions: number };
}

function toAdminUserDto(row: AdminUserRow): AdminUserDto {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    permissions: (row.permissions as Record<string, unknown> ?? {}),
    isActive: row.isActive,
    twoFactorEnabled: row.twoFactorEnabled,
    failedLoginAttempts: row.failedLoginAttempts,
    lockedUntil: row.lockedUntil ? row.lockedUntil.toISOString() : null,
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    sessionCount: row._count?.sessions ?? 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Input schemas
// ---------------------------------------------------------------------------

export interface CreateAdminInput {
  username: string;
  email: string;
  password: string;
  role: string;
  permissions?: Record<string, unknown>;
  isActive?: boolean;
}

const createAdminSchema = z.object({
  username: z.string().trim().min(1, "نام کاربری الزامی است").max(64),
  email: z.string().trim().email("آدرس ایمیل نامعتبر است").max(200),
  password: z.string().min(8, "رمز عبور باید حداقل ۸ کاراکتر باشد").max(128),
  role: z.string().trim().min(1, "نقش الزامی است").max(32),
  permissions: z.record(z.string(), z.boolean()).optional(),
  isActive: z.boolean().optional(),
});

export type ParsedCreateAdminInput = z.infer<typeof createAdminSchema>;

function parseCreateAdmin(input: unknown): ParsedCreateAdminInput {
  const result = createAdminSchema.safeParse(input ?? {});
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(
      first?.message ?? "اطلاعات واردشده نامعتبر است",
      "VALIDATION",
    );
  }
  return result.data;
}

export interface UpdateAdminInput {
  username?: string;
  email?: string;
  role?: string;
  permissions?: Record<string, unknown>;
  isActive?: boolean;
}

const updateAdminSchema = z.object({
  username: z.string().trim().min(1).max(64).optional(),
  email: z.string().trim().email().max(200).optional(),
  role: z.string().trim().min(1).max(32).optional(),
  permissions: z.record(z.string(), z.boolean()).optional(),
  isActive: z.boolean().optional(),
});

export type ParsedUpdateAdminInput = z.infer<typeof updateAdminSchema>;

function parseUpdateAdmin(input: unknown): ParsedUpdateAdminInput {
  const result = updateAdminSchema.safeParse(input ?? {});
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(
      first?.message ?? "اطلاعات واردشده نامعتبر است",
      "VALIDATION",
    );
  }
  return result.data;
}

export interface ResetPasswordInput {
  password: string;
}

const resetPasswordSchema = z.object({
  password: z
    .string()
    .min(8, "رمز عبور باید حداقل ۸ کاراکتر باشد")
    .max(128),
});

export type ParsedResetPasswordInput = z.infer<typeof resetPasswordSchema>;

function parseResetPassword(input: unknown): ParsedResetPasswordInput {
  const result = resetPasswordSchema.safeParse(input ?? {});
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(
      first?.message ?? "رمز عبور نامعتبر است",
      "VALIDATION",
    );
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const ADMIN_SELECT = {
  id: true,
  username: true,
  email: true,
  role: true,
  permissions: true,
  isActive: true,
  twoFactorEnabled: true,
  failedLoginAttempts: true,
  lockedUntil: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { sessions: true } },
} satisfies Prisma.AdminUserSelect;

export interface ListAdminsOptions {
  search?: string;
  role?: string | null;
  isActive?: boolean | "all";
  page?: number;
  pageSize?: number;
}

export async function listAdmins(
  options: ListAdminsOptions = {},
): Promise<{
  items: AdminUserDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const {
    search,
    role,
    isActive,
    page = 1,
    pageSize = 20,
  } = options;

  const where: Prisma.AdminUserWhereInput = {
    ...(role ? { role: role as AdminRole } : {}),
    ...(isActive && isActive !== "all" ? { isActive } : {}),
  };

  if (search && search.trim()) {
    where.OR = [
      { username: { contains: search.trim(), mode: "insensitive" } },
      { email: { contains: search.trim(), mode: "insensitive" } },
    ];
  }

  const [rows, total] = await Promise.all([
    getPrisma().adminUser.findMany({
      where,
      select: ADMIN_SELECT,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    getPrisma().adminUser.count({ where }),
  ]);

  return {
    items: rows.map(toAdminUserDto),
    total,
    page,
    pageSize,
    totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
  };
}

export async function getAdmin(id: string): Promise<AdminUserDto | null> {
  const row = await getPrisma().adminUser.findUnique({
    where: { id },
    select: ADMIN_SELECT,
  });
  return row ? toAdminUserDto(row) : null;
}

export async function countActiveSuperAdmins(): Promise<number> {
  return getPrisma().adminUser.count({
    where: { role: "SUPER_ADMIN", isActive: true },
  });
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export async function createAdmin(
  input: unknown,
  ctx: { adminId: string; ip?: string },
): Promise<AdminUserDto> {
  const data = parseCreateAdmin(input);

  const usernameExists = await getPrisma().adminUser.findUnique({
    where: { username: data.username },
    select: { id: true },
  });
  if (usernameExists) {
    throw new ServiceError(
      `نام کاربری «${data.username}» قبلاً استفاده شده است`,
      "DUPLICATE",
    );
  }

  const emailExists = await getPrisma().adminUser.findUnique({
    where: { email: data.email },
    select: { id: true },
  });
  if (emailExists) {
    throw new ServiceError(
      `آدرس ایمیل «${data.email}» قبلاً استفاده شده است`,
      "DUPLICATE",
    );
  }

  const hashed = await hashPassword(data.password);

  const created = await getPrisma().adminUser.create({
    data: {
      username: data.username,
      email: data.email,
      passwordHash: serializePasswordHash(hashed),
      role: data.role as AdminRole,
      permissions: (data.permissions ?? {}) as Prisma.InputJsonValue,
      isActive: data.isActive ?? true,
    },
    select: ADMIN_SELECT,
  });

  const dto = toAdminUserDto(created);
  await logActivity({
    adminId: ctx.adminId,
    action: "CREATE",
    module: "users",
    entityId: dto.id,
    after: {
      username: dto.username,
      email: dto.email,
      role: dto.role,
      isActive: dto.isActive,
    },
    ip: ctx.ip,
  });
  return dto;
}

export async function updateAdmin(
  id: string,
  input: unknown,
  ctx: { adminId: string; ip?: string },
  currentAdminId: string,
): Promise<AdminUserDto> {
  const prisma = getPrisma();
  const existing = await getAdmin(id);
  if (!existing) {
    throw new ServiceError("کاربر مورد نظر یافت نشد", "NOT_FOUND");
  }

  const data = parseUpdateAdmin(input);

  // Prevent self-demotion / deactivation of last SUPER_ADMIN
  if (id === currentAdminId && data.role !== undefined && data.role !== existing.role) {
    const superAdminCount = await countActiveSuperAdmins();
    if (
      existing.role === "SUPER_ADMIN" &&
      superAdminCount <= 1 &&
      data.role !== "SUPER_ADMIN"
    ) {
      throw new ServiceError(
        "نمایشِ مدیر کل آخر نمی‌تواند downgrade شود (حداقل یک مدیر کل فعال باید وجود داشته باشد)",
        "LAST_SUPER_ADMIN",
      );
    }
  }

  if (data.isActive === false && existing.role === "SUPER_ADMIN") {
    const superAdminCount = await countActiveSuperAdmins();
    if (superAdminCount <= 1) {
      throw new ServiceError(
        "نمایشِ مدیر کل آخر نمی‌تواند غیرفعال شود",
        "LAST_SUPER_ADMIN",
      );
    }
  }

  if (data.username !== undefined && data.username !== existing.username) {
    const clash = await getPrisma().adminUser.findUnique({
      where: { username: data.username },
      select: { id: true },
    });
    if (clash) {
      throw new ServiceError(
        `نام کاربری «${data.username}» قبلاً استفاده شده است`,
        "DUPLICATE",
      );
    }
  }

  if (data.email !== undefined && data.email !== existing.email) {
    const clash = await getPrisma().adminUser.findUnique({
      where: { email: data.email },
      select: { id: true },
    });
    if (clash) {
      throw new ServiceError(
        `آدرس ایمیل «${data.email}» قبلاً استفاده شده است`,
        "DUPLICATE",
      );
    }
  }

  const updated = await prisma.adminUser.update({
    where: { id },
    data: {
      ...(data.username !== undefined ? { username: data.username } : {}),
      ...(data.email !== undefined ? { email: data.email } : {}),
      ...(data.role !== undefined ? { role: data.role as AdminRole } : {}),
      ...(data.permissions !== undefined
        ? { permissions: data.permissions as Prisma.InputJsonValue }
        : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
    },
    select: ADMIN_SELECT,
  });

  const dto = toAdminUserDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "users",
    entityId: id,
    before: {
      username: existing.username,
      email: existing.email,
      role: existing.role,
      isActive: existing.isActive,
    },
    after: {
      username: dto.username,
      email: dto.email,
      role: dto.role,
      isActive: dto.isActive,
    },
    ip: ctx.ip,
  });
  return dto;
}

export async function resetPassword(
  id: string,
  input: unknown,
  ctx: { adminId: string; ip?: string },
): Promise<{ ok: boolean }> {
  const prisma = getPrisma();
  const existing = await getAdmin(id);
  if (!existing) {
    throw new ServiceError("کاربر مورد نظر یافت نشد", "NOT_FOUND");
  }

  const data = parseResetPassword(input);
  const hashed = await hashPassword(data.password);

  await prisma.adminUser.update({
    where: { id },
    data: {
      passwordHash: serializePasswordHash(hashed),
      failedLoginAttempts: 0,
      lockedUntil: null,
    },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "users",
    entityId: id,
    after: { passwordReset: true },
    ip: ctx.ip,
  });
  return { ok: true };
}

export async function unlockAdmin(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<AdminUserDto> {
  const prisma = getPrisma();
  const existing = await getAdmin(id);
  if (!existing) {
    throw new ServiceError("کاربر مورد نظر یافت نشد", "NOT_FOUND");
  }

  if (existing.failedLoginAttempts === 0 && !existing.lockedUntil) {
    return existing;
  }

  const updated = await prisma.adminUser.update({
    where: { id },
    data: { failedLoginAttempts: 0, lockedUntil: null },
    select: ADMIN_SELECT,
  });

  const dto = toAdminUserDto(updated);
  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "users",
    entityId: id,
    before: {
      failedLoginAttempts: existing.failedLoginAttempts,
      lockedUntil: existing.lockedUntil,
    },
    after: { failedLoginAttempts: 0, lockedUntil: null },
    ip: ctx.ip,
  });
  return dto;
}

export async function revokeAllSessions(
  id: string,
  ctx: { adminId: string; ip?: string },
): Promise<{ ok: boolean; revoked: number }> {
  const prisma = getPrisma();
  const existing = await getAdmin(id);
  if (!existing) {
    throw new ServiceError("کاربر مورد نظر یافت نشد", "NOT_FOUND");
  }

  const result = await prisma.adminSession.deleteMany({
    where: { adminId: id },
  });

  await logActivity({
    adminId: ctx.adminId,
    action: "UPDATE",
    module: "users",
    entityId: id,
    after: { sessionsRevoked: result.count },
    ip: ctx.ip,
  });
  return { ok: true, revoked: result.count };
}

/**
 * Deactivate (soft) an admin by setting isActive = false.
 * Hard delete is not supported for audit integrity.
 */
export async function deactivateAdmin(
  id: string,
  ctx: { adminId: string; ip?: string },
  currentAdminId: string,
): Promise<AdminUserDto> {
  return updateAdmin(
    id,
    { isActive: false },
    ctx,
    currentAdminId,
  );
}
