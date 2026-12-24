/**
 * GET /api/admin/users/[id] — single admin
 * PATCH /api/admin/users/[id] — update role/permissions/isActive
 * POST /api/admin/users/[id] — actions: reset-password, unlock, revoke-sessions, deactivate
 * DELETE /api/admin/users/[id] — not supported (deactivate instead)
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  deactivateAdmin,
  getAdmin,
  unlockAdmin,
  resetPassword,
  revokeAllSessions,
  updateAdmin,
} from "@/services/db/users";

const actionSchema = z.object({
  action: z.enum([
    "reset-password",
    "unlock",
    "revoke-sessions",
    "deactivate",
  ] as const),
});

const resetPasswordBodySchema = z.object({
  password: z.string().min(12, "رمز عبور باید حداقل ۱۲ کاراکتر باشد").max(128),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  _request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const admin = await getAdmin(id);
    if (!admin) {
      return NextResponse.json(
        { error: "کاربر مورد نظر یافت نشد" },
        { status: 404 },
      );
    }
    return NextResponse.json({ item: admin });
  } catch (error) {
    console.error("[GET /api/admin/users/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const admin = await updateAdmin(id, body, {
      adminId: auth.session.id,
      ip,
    }, auth.session.id);
    return NextResponse.json({ ok: true, item: admin });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[PATCH /api/admin/users/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  context: RouteContext,
): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();

    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "عملیات نامعتبر است" }, { status: 400 });
    }

    switch (parsed.data.action) {
      case "reset-password": {
        const rp = resetPasswordBodySchema.safeParse(body);
        if (!rp.success) {
          return NextResponse.json(
            { error: rp.error.issues[0]?.message ?? "رمز عبور نامعتبر است" },
            { status: 400 },
          );
        }
        await resetPassword(id, rp.data, {
          adminId: auth.session.id,
          ip,
        });
        return NextResponse.json({ ok: true });
      }
      case "unlock": {
        const admin = await unlockAdmin(id, {
          adminId: auth.session.id,
          ip,
        });
        return NextResponse.json({ ok: true, item: admin });
      }
      case "revoke-sessions": {
        const result = await revokeAllSessions(id, {
          adminId: auth.session.id,
          ip,
        });
        return NextResponse.json({ ok: true, revoked: result.revoked });
      }
      case "deactivate": {
        const admin = await deactivateAdmin(id, {
          adminId: auth.session.id,
          ip,
        }, auth.session.id);
        return NextResponse.json({ ok: true, item: admin });
      }
    }
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[POST /api/admin/users/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function DELETE(): Promise<NextResponse> {
  return NextResponse.json(
    { error: "حذف کاربر پشتیبانی نمی‌شود. از غیرفعال‌سازی استفاده کنید." },
    { status: 405 },
  );
}
