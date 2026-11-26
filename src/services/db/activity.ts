/**
 * ActivityLog writer (AGENTS.md §7: important mutations are audited).
 *
 * Every catalog mutation (media/categories/brands/products) calls
 * `logActivity` inside the same flow so the audit trail always matches the
 * data change. Audit rows are immutable by design (FK `onDelete: Restrict`).
 */
import { getPrisma } from "@/lib/prisma";

import type { ActivityModule } from "./types";
import type { Prisma } from "@/generated/prisma/client";

export type ActivityAction =
  | "CREATE"
  | "UPDATE"
  | "DELETE"
  | "RESTORE"
  | "BULK"
  | "DUPLICATE"
  | "UPLOAD"
  | "PUBLISH"
  | "DISCARD";

export interface LogActivityInput {
  adminId: string;
  action: ActivityAction;
  module: ActivityModule;
  entityId?: string;
  /** Sanitized before/after snapshots (never include secrets). */
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ip?: string;
}

export async function logActivity(input: LogActivityInput): Promise<void> {
  await getPrisma().activityLog.create({
    data: {
      adminId: input.adminId,
      action: input.action,
      module: input.module,
      entityId: input.entityId,
      beforeData: (input.before ??
        undefined) as Prisma.InputJsonValue | undefined,
      afterData: (input.after ??
        undefined) as Prisma.InputJsonValue | undefined,
      ip: input.ip,
    },
  });
}
