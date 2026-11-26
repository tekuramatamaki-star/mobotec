/**
 * Normalized Persian search helpers (AGENTS.md §7).
 *
 * Three layers, used where each fits best:
 *  - `searchVariants()` — list of query spellings (raw / normalized /
 *    latin digits) for Prisma `contains` filters (media, brands).
 *  - `matchesNormalized()` — JS-side normalized `includes`, for small
 *    collections fetched entirely (category tree).
 *  - `normalizePersianText()` (from `@/lib/persian`) is the single source of
 *    truth for normalization: ی/ی, ک/ک, ZWNJ -> space, whitespace collapsed.
 *
 * Products use `src/services/db/search.ts` (`searchProductIds`) because the
 * list is paginated and must normalize the STORED value too (SQL `translate`).
 */
import { normalizePersianText, toEnglishDigits } from "@/lib/persian";

/**
 * Query spellings worth trying with `contains` (raw first, then normalized,
 * then ASCII digits). Deduplicated, empty strings dropped.
 */
export function searchVariants(term: string): string[] {
  const raw = term.trim();
  if (!raw) return [];

  const variants = [raw, normalizePersianText(raw), toEnglishDigits(normalizePersianText(raw))];
  return [...new Set(variants.filter((v) => v.length > 0))];
}

/** JS-side normalized substring match (both sides normalized). */
export function matchesNormalized(haystack: string, term: string): boolean {
  const needle = normalizePersianText(term);
  if (!needle) return true;
  return normalizePersianText(haystack).includes(needle);
}
