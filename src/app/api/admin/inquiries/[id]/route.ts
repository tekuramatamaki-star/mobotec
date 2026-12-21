/**
 * PATCH /api/admin/inquiries/[id] — update an inquiry's status.
 *
 * Body: `{ status: "NEW" | "IN_REVIEW" | "WAITING_REPLY" | "REPLIED" | "CLOSED" }`
 * The read/resolved workflow in the admin list goes through this endpoint.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import {
  parseUpdateInquiryStatus,
  updateInquiryStatus,
} from "@/services/db/inquiries";

export const dynamic = "force-dynamic";

interface PatchContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(
  request: NextRequest,
  { params }: PatchContext,
): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    if (!id || id.trim().length === 0) {
      return NextResponse.json(
        { error: "شناسه درخواست الزامی است" },
        { status: 400 },
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = parseUpdateInquiryStatus(body);
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();

    const item = await updateInquiryStatus(id, parsed.status, {
      adminId: auth.session.id,
      ip,
    });

    return NextResponse.json({ ok: true, item });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      const status = serviceError.code === "NOT_FOUND" ? 404 : 400;
      return NextResponse.json({ error: serviceError.message }, { status });
    }
    console.error("[PATCH /api/admin/inquiries]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}
