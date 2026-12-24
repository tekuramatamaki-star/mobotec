/**
 * GET /api/admin/backups — paginated backup history
 * POST /api/admin/backups — create backup snapshot (returns JSON payload for download)
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import { createBackupSnapshot, listBackups } from "@/services/db/backups";

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const parsed = listSchema.safeParse({
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "پارامترهای نامعتبر است" },
        { status: 400 },
      );
    }

    const result = await listBackups(parsed.data.page, parsed.data.pageSize);
    return NextResponse.json(result);
  } catch (error) {
    console.error("[GET /api/admin/backups]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const result = await createBackupSnapshot({
      adminId: auth.session.id,
      ip,
    });

    // Return downloadable JSON
    return new NextResponse(result.payload, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "X-Backup-Checksum": result.checksum,
        "X-Backup-Size": String(result.sizeBytes),
      },
    });
  } catch (error) {
    console.error("[POST /api/admin/backups]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

/**
 * POST /api/admin/backups/restore — restore backup snapshot
 * Body: JSON string of the backup payload
 */
export async function RESTORE(): Promise<NextResponse> {
  return NextResponse.json({ error: "متد پشتیبانی نمی‌شود" }, { status: 405 });
}
