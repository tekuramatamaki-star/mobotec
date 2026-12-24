/**
 * GET /api/admin/seo/audit — SEO audit summary or detail
 * Query: ?detail=1&type=product|category|brand|page|article
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { getSeoAudit, getSeoAuditSummary } from "@/services/db/seo";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const detail = searchParams.get("detail") === "1";
    const type = searchParams.get("type") as
      | "product"
      | "category"
      | "brand"
      | "page"
      | "article"
      | null;

    if (!detail) {
      const summary = await getSeoAuditSummary();
      return NextResponse.json(summary);
    }

    const audit = await getSeoAudit();
    const detailMap: Record<string, unknown> = {
      products: audit.products,
      categories: audit.categories,
      brands: audit.brands,
      pages: audit.pages,
      articles: audit.articles,
    };
    const key = type ? `${type}s` : null;
    return NextResponse.json(key ? (detailMap[key] ?? []) : detailMap);
  } catch (error) {
    console.error("[GET /api/admin/seo/audit]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}