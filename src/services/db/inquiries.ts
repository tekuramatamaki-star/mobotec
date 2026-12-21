/**
 * Inquiries DB service — customers' contact / purchase-consultation requests
 * submitted through `POST /api/inquiries` (contact form, product inquiry CTA).
 *
 * - List/search/filter inquiries by status with Persian-normalized search
 *   (customer name/phone, message, product name)
 * - Update an inquiry's status (read/resolved workflow)
 * - Every mutation logs to ActivityLog (AGENTS.md §7)
 *
 * All DB access stays inside `src/services/db/` (AGENTS.md §1) and every
 * returned DTO is JSON-serializable (dates as ISO strings).
 */
import { z } from "zod";

import { getPrisma } from "@/lib/prisma";

import { logActivity } from "./activity";
import { searchVariants } from "./search";
import { ServiceError } from "./types";

import type { Prisma } from "@/generated/prisma/client";

// ---------------------------------------------------------------------------
// Status / type vocabularies (Persian-first UI)
// ---------------------------------------------------------------------------

export const INQUIRY_STATUSES = [
  "NEW",
  "IN_REVIEW",
  "WAITING_REPLY",
  "REPLIED",
  "CLOSED",
] as const;

export type InquiryStatusValue = (typeof INQUIRY_STATUSES)[number];

export const INQUIRY_STATUS_LABELS: Record<InquiryStatusValue, string> = {
  NEW: "جدید",
  IN_REVIEW: "در حال بررسی",
  WAITING_REPLY: "در انتظار پاسخ",
  REPLIED: "پاسخ داده شده",
  CLOSED: "بسته شده",
};

/** Persian labels for `InquiryType` (unknown values pass through). */
export const INQUIRY_TYPE_LABELS: Record<string, string> = {
  PRODUCT_QUESTION: "سؤال درباره محصول",
  PRICE_INQUIRY: "استعلام قیمت",
  ORDER_SUPPORT: "پیگیری سفارش",
  TECHNICAL_SUPPORT: "پشتیبانی فنی",
  COMPLAINT: "شکایت",
  PARTNERSHIP: "همکاری",
  OTHER: "سایر",
};

export function inquiryStatusLabel(status: string): string {
  return (
    INQUIRY_STATUS_LABELS[status as InquiryStatusValue] ?? status
  );
}

export function inquiryTypeLabel(type: string): string {
  return INQUIRY_TYPE_LABELS[type] ?? type;
}

/** Badge tone for a status (mirrors `Badge` tones in `components/admin/ui`). */
export function inquiryStatusTone(
  status: string,
): "yellow" | "blue" | "purple" | "green" | "gray" {
  switch (status) {
    case "NEW":
      return "yellow";
    case "IN_REVIEW":
      return "blue";
    case "WAITING_REPLY":
      return "purple";
    case "REPLIED":
      return "green";
    default:
      return "gray";
  }
}

// ---------------------------------------------------------------------------
// DTO
// ---------------------------------------------------------------------------

export interface InquiryListItemDto {
  id: string;
  customerName: string;
  customerPhone: string;
  productName: string | null;
  productSlug: string | null;
  type: string;
  status: string;
  description: string;
  notes: string | null;
  followUpAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface InquiryRow {
  id: string;
  type: string;
  status: string;
  description: string;
  notes: string | null;
  followUpAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  customer: { name: string; phone: string } | null;
  product: { name: string; slug: string } | null;
}

function toInquiryDto(row: InquiryRow): InquiryListItemDto {
  return {
    id: row.id,
    customerName: row.customer?.name ?? "—",
    customerPhone: row.customer?.phone ?? "—",
    productName: row.product?.name ?? null,
    productSlug: row.product?.slug ?? null,
    type: row.type,
    status: row.status,
    description: row.description,
    notes: row.notes,
    followUpAt: row.followUpAt ? row.followUpAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const INQUIRY_SELECT = {
  id: true,
  type: true,
  status: true,
  description: true,
  notes: true,
  followUpAt: true,
  createdAt: true,
  updatedAt: true,
  customer: { select: { name: true, phone: true } },
  product: { select: { name: true, slug: true } },
} satisfies Prisma.InquirySelect;

// ---------------------------------------------------------------------------
// Input schemas
// ---------------------------------------------------------------------------

export interface ListInquiriesOptions {
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

const listInquiriesSchema = z.object({
  search: z.string().trim().max(200, "عبارت جستجو طولانی است").optional(),
  status: z
    .enum([...INQUIRY_STATUSES, "all"] as const)
    .default("all"),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(50),
});

export type ParsedListInquiriesInput = z.infer<typeof listInquiriesSchema>;

export function parseListInquiries(
  input: unknown,
): ParsedListInquiriesInput {
  const result = listInquiriesSchema.safeParse(input ?? {});
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(
      first?.message ?? "پارامترهای نامعتبر است",
      "VALIDATION",
    );
  }
  return result.data;
}

const updateStatusSchema = z.object({
  status: z.enum(INQUIRY_STATUSES, { message: "وضعیت درخواست نامعتبر است" }),
});

export type ParsedUpdateInquiryStatusInput = z.infer<
  typeof updateStatusSchema
>;

export function parseUpdateInquiryStatus(
  input: unknown,
): ParsedUpdateInquiryStatusInput {
  const result = updateStatusSchema.safeParse(input ?? {});
  if (!result.success) {
    const first = result.error.issues[0];
    throw new ServiceError(
      first?.message ?? "وضعیت درخواست نامعتبر است",
      "VALIDATION",
    );
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export interface InquiriesListResult {
  items: InquiryListItemDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  /** Per-status totals for the filter tabs (every status always present). */
  statusCounts: Record<InquiryStatusValue, number>;
}

function emptyStatusCounts(): Record<InquiryStatusValue, number> {
  return {
    NEW: 0,
    IN_REVIEW: 0,
    WAITING_REPLY: 0,
    REPLIED: 0,
    CLOSED: 0,
  };
}

export async function listInquiries(
  options: ListInquiriesOptions = {},
): Promise<InquiriesListResult> {
  const { search, status, page = 1, pageSize = 50 } = options;

  const where: Prisma.InquiryWhereInput = {};

  if (status && status !== "all") {
    where.status = status as InquiryStatusValue;
  }

  if (search && search.trim().length > 0) {
    // Persian-normalized variants (raw / ي-ی ک-ک ZWNJ folded / ASCII digits)
    // so «موبایل» and «موبايل», or Persian and English digits, both match.
    const variants = searchVariants(search);
    if (variants.length > 0) {
      where.OR = variants.flatMap((variant) => [
        { customer: { name: { contains: variant } } },
        { customer: { phone: { contains: variant } } },
        { description: { contains: variant } },
        { notes: { contains: variant } },
        { product: { name: { contains: variant } } },
      ]);
    }
  }

  const [rows, total, grouped] = await Promise.all([
    getPrisma().inquiry.findMany({
      where,
      select: INQUIRY_SELECT,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    getPrisma().inquiry.count({ where }),
    getPrisma().inquiry.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  const statusCounts = emptyStatusCounts();
  for (const entry of grouped) {
    const key = entry.status as InquiryStatusValue;
    if (key in statusCounts) {
      statusCounts[key] = entry._count._all;
    }
  }

  return {
    items: rows.map(toInquiryDto),
    total,
    page,
    pageSize,
    totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
    statusCounts,
  };
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

/**
 * Updates an inquiry's status (the read/resolved workflow) and writes an
 * ActivityLog entry with the before/after status.
 */
export async function updateInquiryStatus(
  id: string,
  status: InquiryStatusValue,
  ctx: { adminId: string; ip?: string },
): Promise<InquiryListItemDto> {
  const prisma = getPrisma();

  const existing = await prisma.inquiry.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!existing) {
    throw new ServiceError("درخواست مورد نظر یافت نشد", "NOT_FOUND");
  }

  const updated = await prisma.inquiry.update({
    where: { id },
    data: { status },
    select: INQUIRY_SELECT,
  });

  const dto = toInquiryDto(updated);

  if (existing.status !== status) {
    await logActivity({
      adminId: ctx.adminId,
      action: "UPDATE",
      module: "inquiries",
      entityId: id,
      before: { status: existing.status },
      after: { status },
      ip: ctx.ip,
    });
  }

  return dto;
}
