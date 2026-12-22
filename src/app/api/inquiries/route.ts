/**
 * Public POST /api/inquiries — submit a product inquiry / purchase consultation.
 *
 * Public endpoint (no admin auth). Validated with zod. Upserts a Customer by
 * normalized Iranian mobile phone, creates an Inquiry with status NEW.
 *
 * Body:
 *   { customerName, customerPhone, message, productId?, inquiryType? }
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getPrisma } from "@/lib/prisma";
import { isValidIranianMobile, toEnglishDigits } from "@/lib/persian";

// ---------------------------------------------------------------------------
// Input schema
// ---------------------------------------------------------------------------

const inquirySchema = z.object({
  customerName: z
    .string()
    .trim()
    .min(1, "نام و نام خانوادگی الزامی است")
    .max(200),
  customerPhone: z
    .string()
    .trim()
    .min(1, "شماره تماس الزامی است")
    .refine((v) => isValidIranianMobile(v), "شماره تماس نامعتبر است"),
  message: z
    .string()
    .trim()
    .min(1, "متن پیام الزامی است")
    .max(2000, "پیام نباید بیش از ۲۰۰۰ کاراکتر باشد"),
  productId: z.string().trim().min(1).max(64).optional().or(z.literal("")),
  inquiryType: z
    .enum(["PRODUCT_QUESTION", "PRICE_INQUIRY", "ORDER_SUPPORT", "TECHNICAL_SUPPORT", "COMPLAINT", "PARTNERSHIP", "OTHER"])
    .default("PRODUCT_QUESTION"),
  // Honeypot: hidden field real users never fill.
  website: z.string().max(200).optional().or(z.literal("")),
  company: z.string().max(200).optional().or(z.literal("")),
});

// Simple in-memory per-IP rate limit (best-effort, per instance).
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const rateLimitHits = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (rateLimitHits.get(ip) ?? []).filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS,
  );
  if (hits.length >= RATE_LIMIT_MAX) {
    rateLimitHits.set(ip, hits);
    return true;
  }
  hits.push(now);
  rateLimitHits.set(ip, hits);
  return false;
}

export type PublicInquiryInput = z.infer<typeof inquirySchema>;

// ---------------------------------------------------------------------------
// POST
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  if (isRateLimited(ip)) {
    return NextResponse.json(
      { error: "تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید" },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "درخواست نامعتبر است" },
      { status: 400 },
    );
  }

  const parsed = inquirySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  const { customerName, customerPhone, message, productId, inquiryType } =
    parsed.data;

  if (parsed.data.website || parsed.data.company) {
    // Honeypot tripped: fake success, save nothing.
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  const prisma = getPrisma();

  try {
    // Normalize phone to canonical 09xxxxxxxxx
    let normalizedPhone = toEnglishDigits(customerPhone).replace(/[\s\-().+]/g, "");
    if (normalizedPhone.startsWith("0098")) {
      normalizedPhone = `0${normalizedPhone.slice(4)}`;
    } else if (normalizedPhone.startsWith("98") && normalizedPhone.length === 12) {
      normalizedPhone = `0${normalizedPhone.slice(2)}`;
    } else if (normalizedPhone.startsWith("9") && normalizedPhone.length === 10) {
      normalizedPhone = `0${normalizedPhone}`;
    }

    // Upsert Customer by normalized phone
    const customer = await prisma.customer.upsert({
      where: { phone: normalizedPhone },
      update: { name: customerName },
      create: {
        name: customerName,
        phone: normalizedPhone,
      },
    });

    // Create Inquiry
    const inquiry = await prisma.inquiry.create({
      data: {
        customerId: customer.id,
        productId: productId || null,
        type: inquiryType,
        description: message,
        status: "NEW",
      },
      include: {
        customer: { select: { name: true, phone: true } },
        product: { select: { id: true, name: true, slug: true } },
      },
    });

    return NextResponse.json(
      {
        ok: true,
        inquiry: {
          id: inquiry.id,
          type: inquiry.type,
          status: inquiry.status,
          customerName: inquiry.customer.name,
          customerPhone: inquiry.customer.phone,
          productName: inquiry.product?.name ?? null,
          createdAt: inquiry.createdAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[POST /api/inquiries]", error);
    return NextResponse.json(
      { error: "خطا در ثبت درخواست استعلام" },
      { status: 500 },
    );
  }
}
