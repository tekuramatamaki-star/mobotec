/**
 * Shared types + zod input schemas for the catalog DB services
 * (media, categories, brands, products).
 *
 * Rules:
 *  - Every service validates its input with one of these schemas (AGENTS.md §4).
 *  - DTOs returned by services are JSON-serializable: dates are ISO strings so
 *    the same object can cross RSC -> client boundaries and be returned from
 *    Route Handlers without extra mapping.
 */
import { z } from "zod";

import { toEnglishDigits } from "@/lib/persian";

export type ActivityModule =
  | "media"
  | "categories"
  | "brands"
  | "products"
  | "contacts"
  | "inquiries"
  | "appearance"
  | "content"
  | "seo"
  | "analytics"
  | "users"
  | "logs"
  | "notifications"
  | "trash"
  | "settings"
  | "backups";

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function paginate<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number,
): Paginated<T> {
  return {
    items,
    total,
    page,
    pageSize,
    totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
  };
}

/** NaN-safe page number (query strings arrive as strings/NaN). */
export function toPage(value: unknown, fallback = 1): number {
  const parsed =
    typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : fallback;
}

/** NaN-safe, clamped page size. */
export function toPageSize(value: unknown, fallback: number, max: number): number {
  const parsed =
    typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(max, Math.floor(parsed));
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/**
 * Expected, user-facing business error. Services throw this with a Persian
 * message; Server Actions catch it and surface `message` to the UI, while
 * unexpected errors keep bubbling up as real failures (no silent swallowing).
 */
export class ServiceError extends Error {
  readonly code: string;

  constructor(message: string, code = "SERVICE_ERROR") {
    super(message);
    this.name = "ServiceError";
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Digits helpers (accept Persian/English digits in every numeric input)
// ---------------------------------------------------------------------------

/** Parses a numeric input that may contain Persian/English digits. */
function parseDigits(value: unknown): unknown {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const parsed = Number(toEnglishDigits(value.trim()));
    return Number.isNaN(parsed) ? null : parsed;
  }
  return value;
}

/** Non-negative integer, Persian digits accepted, `null` allowed. */
export const nullableIntSchema = z.preprocess(
  parseDigits,
  z.number().int().min(0).nullable(),
);

/** Non-negative integer, Persian digits accepted. */
export const intSchema = z.preprocess(parseDigits, z.number().int().min(0));

// ---------------------------------------------------------------------------
// Dynamic spec template (per category) + product spec values
// ---------------------------------------------------------------------------

export const SPEC_FIELD_TYPES = ["string", "number", "boolean", "select"] as const;

export const specFieldSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1, "کلید فیلد الزامی است")
    .max(64, "کلید فیلد نباید بیش از ۶۴ کاراکتر باشد")
    .regex(
      /^[a-zA-Z0-9_-]+$/,
      "کلید فیلد فقط باید شامل حروف انگلیسی، اعداد، خط تیره و زیرخط باشد",
    ),
  label: z
    .string()
    .trim()
    .min(1, "عنوان فیلد الزامی است")
    .max(120, "عنوان فیلد نباید بیش از ۱۲۰ کاراکتر باشد"),
  unit: z
    .string()
    .trim()
    .max(32, "واحد نباید بیش از ۳۲ کاراکتر باشد")
    .optional()
    .or(z.literal("")),
  type: z.enum(SPEC_FIELD_TYPES).optional(),
});

export type SpecField = z.infer<typeof specFieldSchema>;

/** The `specTemplate Json` column on Category: an ordered list of fields. */
export const specTemplateSchema = z.array(specFieldSchema).max(60);
export type SpecTemplate = SpecField[];

/** A filled-in spec value on a Product (mirrors a category spec field). */
export const specValueSchema = z.object({
  key: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(120),
  value: z.string().trim().max(500),
  unit: z.string().trim().max(32).optional().or(z.literal("")),
});
export type SpecValue = z.infer<typeof specValueSchema>;

// ---------------------------------------------------------------------------
// SEO (per-entity `seo Json` column)
// ---------------------------------------------------------------------------

export const seoSchema = z.object({
  title: z.string().trim().max(200, "عنوان سئو نباید بیش از ۲۰۰ کاراکتر باشد").optional().or(z.literal("")),
  description: z
    .string()
    .trim()
    .max(320, "توضیحات سئو نباید بیش از ۳۲۰ کاراکتر باشد")
    .optional()
    .or(z.literal("")),
});
export type SeoFields = z.infer<typeof seoSchema>;

/** Normalizes an arbitrary stored `seo Json` value into a typed object. */
export function parseSeo(value: unknown): SeoFields {
  const parsed = seoSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : {};
}

// ---------------------------------------------------------------------------
// Slug
// ---------------------------------------------------------------------------

/** Slugs are lowercase latin words separated by single dashes. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const slugSchema = z
  .string()
  .trim()
  .max(200)
  .regex(
    SLUG_PATTERN,
    "اسلاگ فقط باید شامل حروف کوچک انگلیسی، اعداد و خط تیره باشد",
  );

// ---------------------------------------------------------------------------
// Action results (Server Actions <-> client forms)
// ---------------------------------------------------------------------------

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };
