/**
 * POST /api/analytics/event — record a privacy-friendly analytics event.
 *
 * Public endpoint (no auth required). Validated with zod. No PII stored.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { recordAnalyticsEvent } from "@/services/db/analytics";
import { consumeRateLimit } from "@/lib/rate-limit";

const eventSchema = z.object({
  type: z.enum(["PAGE_VIEW", "PRODUCT_VIEW", "CONTACT_CLICK"] as const),
  productId: z.string().trim().min(1).max(64).optional().or(z.literal("")),
  channelId: z.string().trim().min(1).max(64).optional().or(z.literal("")),
  path: z.string().trim().min(1).max(500),
  deviceType: z.string().trim().max(32).optional().or(z.literal("")),
  os: z.string().trim().max(32).optional().or(z.literal("")),
  referrer: z.string().trim().max(500).optional().or(z.literal("")),
});

// Generous per-IP brake against event spam filling the database;
// a real visitor generates a handful of events per minute.
const RATE_LIMIT_MAX = 120;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown";
  if (consumeRateLimit(`analytics:${ip}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS)) {
    return NextResponse.json({ error: "تعداد درخواست‌ها زیاد است" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = eventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "رویداد نامعتبر است" },
      { status: 400 },
    );
  }

  try {
    const event = await recordAnalyticsEvent(parsed.data);
    return NextResponse.json({ ok: true, event }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      return NextResponse.json({ error: serviceError.message }, { status: 400 });
    }
    console.error("[POST /api/analytics/event]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}