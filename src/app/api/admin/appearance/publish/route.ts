/**
 * POST /api/admin/appearance/publish — publish draft or discard draft
 */
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdminApi } from "@/lib/auth/guard";
import {
  publishAppearance,
  discardAppearanceDraft,
} from "@/services/db/appearance";
import { z } from "zod";

const publishBodySchema = z.object({
  action: z.enum(["publish", "discard"]),
});

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = publishBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "داده‌های ورودی نامعتبر است", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();

    let result;
    if (parsed.data.action === "publish") {
      result = await publishAppearance(auth.session.id, ip);
    } else {
      result = await discardAppearanceDraft(auth.session.id, ip);
    }

    // Revalidate storefront layout and all public pages so published changes appear immediately
    revalidatePath("/", "layout");
    revalidatePath("/products", "layout");
    revalidatePath("/blog", "layout");
    revalidatePath("/contact", "layout");
    revalidatePath("/faq", "layout");
    revalidatePath("/category", "layout");
    revalidatePath("/brand", "layout");
    revalidatePath("/pages", "layout");

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[POST /api/admin/appearance/publish]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}