/**
 * GET /api/admin/users — paginated admin list (excludes passwordHash)
 * POST /api/admin/users — create a new admin
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  createAdmin,
  listAdmins,
} from "@/services/db/users";

const listSchema = z.object({
  search: z.string().trim().max(200).optional(),
  role: z.string().trim().max(32).optional(),
  isActive: z.enum(["true", "false", "all"] as const).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const parsed = listSchema.safeParse({
      search: searchParams.get("search") ?? undefined,
      role: searchParams.get("role") ?? undefined,
      isActive: searchParams.get("isActive") ?? "all",
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "پارامترهای نامعتبر است" },
        { status: 400 },
      );
    }

    const result = await listAdmins({
      search: parsed.data.search,
      role: parsed.data.role,
      isActive:
        parsed.data.isActive === "all"
          ? undefined
          : parsed.data.isActive === "true",
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[GET /api/admin/users]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const admin = await createAdmin(body, {
      adminId: auth.session.id,
      ip,
    });
    return NextResponse.json({ ok: true, item: admin }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[POST /api/admin/users]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}
