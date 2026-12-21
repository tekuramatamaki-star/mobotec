/**
 * SEO title helpers.
 *
 * The site brand suffix is `| موبوتک`. Titles stored in the DB (SEO title of
 * articles/pages, product names entered with the suffix, …) may already end
 * with it, so appending blindly produces the duplicate
 * `عنوان | موبوتک | موبوتک` seen in QA.
 *
 * `brandTitle()` is the single place that normalizes a base title and appends
 * the brand exactly once.
 */

const BRAND = "موبوتک";

/** Trailing brand suffixes stripped before re-appending (`|` optional). */
const TRAILING_BRAND = new RegExp(`\\s*(?:\\|\\s*)?${BRAND}\\s*$`, "u");

export function brandTitle(base: string): string {
  const trimmed = (base ?? "").trim();
  const withoutBrand = trimmed.replace(TRAILING_BRAND, "").trim();
  // Base was only the brand itself (or empty) → no suffix duplication.
  if (withoutBrand.length === 0) return BRAND;
  return `${withoutBrand} | ${BRAND}`;
}
