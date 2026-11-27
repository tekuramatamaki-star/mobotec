/**
 * GET /api/admin/settings — general + technical settings
 * PUT /api/admin/settings — update general settings
 * PATCH /api/admin/settings — update technical settings
 * POST /api/admin/settings — cache clear ({ action: "clear-cache" })
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  clearCache,
  getGeneralSettings,
  getSystemHealth,
  getTechnicalSettings,
  updateGeneralSettings,
  updateTechnicalSettings,
} from "@/services/db/settings";

const healthSchema = z.object({});

const cacheSchema = z.object({
  action: z.literal("clear-cache"),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const section = searchParams.get("section") ?? "all";

    if (section === "health") {
      const health = await getSystemHealth();
      return NextResponse.json(health);
    }

    const [general, technical] = await Promise.all([
      getGeneralSettings(),
      getTechnicalSettings(),
    ]);

    return NextResponse.json({
      general,
      technical,
    });
  } catch (error) {
    console.error("[GET /api/admin/settings]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const settings = await updateGeneralSettings(body, {
      adminId: auth.session.id,
      ip,
    });
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[PUT /api/admin/settings]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const settings = await updateTechnicalSettings(body, {
      adminId: auth.session.id,
      ip,
    });
    return NextResponse.json({ ok: true, settings });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[PATCH /api/admin/settings]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const parsed = cacheSchema.safeParse(body);
    if (!parsed.success || parsed.data.action !== "clear-cache") {
      return NextResponse.json({ error: "عملیات نامعتبر است" }, { status: 400 });
    }

    await clearCache({ adminId: auth.session.id, ip });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[POST /api/admin/settings]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}
