/**
 * GET /api/admin/seo/has-changes — whether there are unpublished SEO changes
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { getPrisma } from "@/lib/prisma";
import { hasGlobalSeoUnpublishedChanges } from "@/services/db/seo";

export async function GET(): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const row = await getPrisma().siteSetting.findUnique({
      where: { key: "seo.global" },
      select: { draftValue: true, publishedValue: true },
    });
    if (!row) {
      return NextResponse.json({ hasChanges: false });
    }
    const hasChanges = hasGlobalSeoUnpublishedChanges(
      row.publishedValue,
      row.draftValue,
    );
    return NextResponse.json({ hasChanges });
  } catch (error) {
    console.error("[GET /api/admin/seo/has-changes]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}