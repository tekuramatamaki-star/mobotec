/**
 * GET /api/admin/notifications — paginated notifications with severity/read filters
 * POST /api/admin/notifications — mark single as read ({ notificationId }) or mark all as read ({ action: "mark-all-read" }) or delete read ({ action: "delete-read" })
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  listNotifications,
  markAllNotificationsAsRead,
  deleteReadNotifications,
  markNotificationAsRead,
} from "@/services/db/notifications";

const listSchema = z.object({
  severity: z.enum(["INFO", "WARNING", "CRITICAL", "all"] as const).default("all"),
  isRead: z.enum(["true", "false", "all"] as const).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

const actionSchema = z.object({
  action: z.enum(["mark-all-read", "delete-read"] as const),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const parsed = listSchema.safeParse({
      severity: searchParams.get("severity") ?? "all",
      isRead: searchParams.get("isRead") ?? "all",
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "پارامترهای نامعتبر است" },
        { status: 400 },
      );
    }

    const result = await listNotifications({
      severity: parsed.data.severity === "all" ? undefined : parsed.data.severity,
      isRead:
        parsed.data.isRead === "all"
          ? undefined
          : parsed.data.isRead === "true",
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[GET /api/admin/notifications]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();

    // Check if it's an action request
    const actionParsed = actionSchema.safeParse(body);
    if (actionParsed.success) {
      switch (actionParsed.data.action) {
        case "mark-all-read": {
          const result = await markAllNotificationsAsRead({
            adminId: auth.session.id,
            ip,
          });
          return NextResponse.json({
            ok: true,
            count: result.count,
          });
        }
        case "delete-read": {
          const result = await deleteReadNotifications({
            adminId: auth.session.id,
            ip,
          });
          return NextResponse.json({
            ok: true,
            count: result.count,
          });
        }
      }
    }

    // Otherwise, mark single as read
    const markParsed = z
      .object({ notificationId: z.string().trim().min(1) })
      .safeParse(body);
    if (!markParsed.success) {
      return NextResponse.json(
        { error: "شناسه اعلان الزامی است" },
        { status: 400 },
      );
    }

    const notification = await markNotificationAsRead(
      markParsed.data.notificationId,
      { adminId: auth.session.id, ip },
    );
    return NextResponse.json({ ok: true, item: notification });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[POST /api/admin/notifications]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}
