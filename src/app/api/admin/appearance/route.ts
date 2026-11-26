/**
 * GET /api/admin/appearance — get appearance status (draft + published)
 * PUT /api/admin/appearance — save draft for a specific section
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/guard";
import {
  getAppearanceStatus,
  saveAppearanceDraft,
  APPEARANCE_SECTIONS_ENUM,
  type AppearanceSectionKey,
} from "@/services/db/appearance";
import { z } from "zod";

const saveDraftBodySchema = z.object({
  section: z.enum(APPEARANCE_SECTIONS_ENUM),
  data: z.record(z.string(), z.unknown()),
});

export async function GET(): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const status = await getAppearanceStatus();
    return NextResponse.json(status);
  } catch (error) {
    console.error("[GET /api/admin/appearance]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = saveDraftBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "داده‌های ورودی نامعتبر است", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const result = await saveAppearanceDraft(
      parsed.data.section as AppearanceSectionKey,
      parsed.data.data,
      auth.session.id,
      ip
    );
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[PUT /api/admin/appearance]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}