/**
 * POST /api/admin/products/[id]/duplicate
 *
 * Duplicates a product as a new DRAFT with fresh SKU/slug.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

import { requireAdminApi } from "@/lib/auth/guard";
import { duplicateProduct } from "@/services/db/products";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(_request: NextRequest, context: RouteContext) {
  const auth = await requireAdminApi(["PRODUCT_MANAGER", "products:manage"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const product = await duplicateProduct(id, {
      adminId: auth.session.id,
      ip: _request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    // The copy is a DRAFT (not publicly visible) — still invalidate the lists
    // so the admin-created record can never leave a stale cached page behind.
    revalidatePath("/");
    revalidatePath("/products");
    revalidatePath(`/products/${product.slug}`);
    revalidatePath("/admin/products");
    revalidatePath("/category/[slug]", "page");
    return NextResponse.json({ ok: true, item: product }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "کپی محصول ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}