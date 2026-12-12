/**
 * POST /api/admin/products/[id]/restore
 *
 * Restores a soft-deleted product.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { requireAdminApi } from "@/lib/auth/guard";
import { restoreProduct } from "@/services/db/products";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["PRODUCT_MANAGER", "products:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const product = await restoreProduct(id, {
      adminId: auth.session.id,
      ip: _request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    revalidatePath("/");
    revalidatePath("/products");
    revalidatePath(`/products/${product.slug}`);
    revalidatePath("/admin/products");
    revalidatePath("/category/[slug]", "page");
    return NextResponse.json({ ok: true, item: product });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "بازیابی محصول ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}