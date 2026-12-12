/**
 * POST /api/admin/products/bulk
 *
 * Bulk actions on products: publish, draft, archive, trash, restore.
 * Expects: { ids: string[], action: "publish" | "draft" | "archive" | "trash" | "restore" }
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdminApi } from "@/lib/auth/guard";
import { bulkProductAction } from "@/services/db/products";

const bulkActionSchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1).max(500),
  action: z.enum(["publish", "draft", "archive", "trash", "restore"]),
});

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(["PRODUCT_MANAGER", "products:manage"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = bulkActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  try {
    const count = await bulkProductAction(parsed.data.ids, parsed.data.action, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    // Bulk actions can span many slugs — invalidate the shared surfaces
    // (static homepage + product list) instead of guessing each detail URL.
    revalidatePath("/");
    revalidatePath("/products");
    revalidatePath("/admin/products");
    revalidatePath("/category/[slug]", "page");
    return NextResponse.json({ ok: true, count });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "عملیات انبوه ناموفق بود";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}