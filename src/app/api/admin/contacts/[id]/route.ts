/**
 * PATCH /api/admin/contacts/[id] — update contact channel (including active toggle, sortOrder)
 * DELETE /api/admin/contacts/[id] — delete contact channel
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/guard";
import {
  updateContactChannel,
  deleteContactChannel,
  toggleContactChannelActive,
  updateContactChannelsSortOrder,
} from "@/services/db/contacts";
import { z } from "zod";

const updateBodySchema = z.object({
  name: z.string().trim().min(1, "نام کانال الزامی است").max(100).optional(),
  type: z.enum(["WHATSAPP", "INSTAGRAM", "TELEGRAM", "EITAA", "BALE", "RUBIKA", "PHONE", "OTHER"]).optional(),
  icon: z.string().trim().max(50).optional().nullable(),
  color: z.string().trim().max(7).optional().nullable(),
  link: z.string().trim().url("لینک نامعتبر است").max(500).optional().nullable().or(z.literal("")),
  phoneNumber: z.string().trim().max(20).optional().nullable(),
  identifier: z.string().trim().max(100).optional().nullable(),
  messageTemplate: z.string().trim().max(2000).optional().nullable(),
  displayLocations: z.array(z.string().trim().min(1).max(50)).max(10).optional(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

const sortOrderBodySchema = z.object({
  updates: z.array(z.object({
    id: z.string().cuid(),
    sortOrder: z.number().int().min(0),
  })).min(1),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const action = searchParams.get("action");

  try {
    const body = await request.json();
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();

    // Handle bulk sort order update
    if (action === "sort-order") {
      const parsed = sortOrderBodySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "داده‌های ورودی نامعتبر است", details: parsed.error.flatten() },
          { status: 400 }
        );
      }
      await updateContactChannelsSortOrder(parsed.data, auth.session.id, ip);
      return NextResponse.json({ ok: true });
    }

    // Handle active toggle
    if (action === "toggle-active") {
      const { isActive } = z.object({ isActive: z.boolean() }).parse(body);
      const channel = await toggleContactChannelActive(id, isActive, auth.session.id, ip);
      return NextResponse.json(channel);
    }

    // Regular update
    const parsed = updateBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "داده‌های ورودی نامعتبر است", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const channel = await updateContactChannel(id, parsed.data, auth.session.id, ip);
    return NextResponse.json(channel);
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      const status = serviceError.code === "CONTACT_CHANNEL_NOT_FOUND" ? 404 : 400;
      return NextResponse.json({ error: serviceError.message }, { status });
    }
    console.error("[PATCH /api/admin/contacts/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    await deleteContactChannel(id, auth.session.id, ip);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.name === "ServiceError") {
      const serviceError = error as Error & { code: string };
      const status = serviceError.code === "CONTACT_CHANNEL_NOT_FOUND" ? 404 : 400;
      return NextResponse.json({ error: serviceError.message }, { status });
    }
    console.error("[DELETE /api/admin/contacts/[id]]", error);
    return NextResponse.json({ error: "خطای سرور" }, { status: 500 });
  }
}