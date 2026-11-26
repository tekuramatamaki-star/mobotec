/**
 * Slug helpers shared by categories, brands and products.
 *
 * The `slug` columns are globally `@unique` — including soft-deleted rows —
 * so uniqueness must be checked against ALL rows (deleted ones included),
 * otherwise a create against a trashed slug would fail with a raw P2002.
 */
import { SLUG_PATTERN } from "./types";

/**
 * Builds a URL-safe slug from arbitrary text.
 * Latin text: lowercase, non-alphanumeric -> `-`, collapsed and trimmed.
 * Persian-only text yields `""` — callers fall back to a generated slug.
 *
 * @example slugify("iPhone 15 Pro") // "iphone-15-pro"
 * @example slugify("  گوشی  ") // ""
 */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Whether a candidate slug is acceptable as a user-provided slug. */
export function isValidSlug(value: string): boolean {
  return SLUG_PATTERN.test(value);
}

/**
 * Derives a guaranteed-unique slug from a preferred base.
 *
 * @param base       Preferred slug (already slugified, may be `""`).
 * @param fallback   Prefix used when `base` is empty (e.g. `"category"`).
 * @param isTaken    Uniqueness probe — MUST include soft-deleted rows.
 * @returns The first free candidate: `base`, `base-2`, `base-3`, ...
 */
export async function ensureUniqueSlug(
  base: string,
  fallback: string,
  isTaken: (slug: string) => Promise<boolean>,
): Promise<string> {
  const root = base || `${fallback}-${Date.now().toString(36)}`;
  if (!(await isTaken(root))) return root;

  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${root}-${suffix}`;
    if (!(await isTaken(candidate))) return candidate;
  }

  // Practically unreachable; surface a Persian message instead of looping forever.
  throw new Error("ایجاد اسلاگ یکتا ناموفق بود. لطفاً اسلاگ را دستی وارد کنید.");
}
