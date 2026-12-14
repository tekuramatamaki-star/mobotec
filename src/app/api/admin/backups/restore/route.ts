/**
 * POST /api/admin/backups/restore — restore backup snapshot
 *
 * Accepts either:
 *   - `multipart/form-data` with a `file` field (`.json` backup file)
 *   - A raw JSON body containing the parsed backup payload
 *
 * Protected by `requireAdminApi(["SUPER_ADMIN"])`.
 * Validates the uploaded JSON structure strictly before touching the database.
 * Executes the restore inside a safe Prisma transaction.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { restoreBackupSnapshot } from "@/services/db/backups";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const contentType = request.headers.get("content-type") ?? "";

    let rawPayload: string;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "فایل بکاپ ارسال نشد" },
          { status: 400 },
        );
      }
      if (!file.name.toLowerCase().endsWith(".json")) {
        return NextResponse.json(
          { error: "فایل بکاپ باید نوع JSON باشد (.json)" },
          { status: 400 },
        );
      }
      rawPayload = await file.text();
    } else {
      rawPayload = await request.text();
    }

    const result = await restoreBackupSnapshot(rawPayload, {
      adminId: auth.session.id,
      ip,
    });

    return NextResponse.json({ ok: true, restoredCounts: result.restoredCounts });
  } catch (error) {
    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[POST /api/admin/backups/restore]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}
