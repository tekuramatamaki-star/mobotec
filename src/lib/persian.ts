/**
 * Persian-first localization utilities (AGENTS.md §7).
 *
 * Zero runtime dependencies: everything is built on native `String` ops and
 * `Intl` (available in Node >= 16 and every modern browser). All formatters
 * are created once at module load and reused.
 *
 * Conventions enforced here:
 *  - Dates are rendered Jalali (Shamsi) in `Asia/Tehran` with a 24-hour clock.
 *  - Money is Toman (`Int` in the DB) rendered with Persian digits.
 *  - Inputs may contain Persian (`۰-۹`), Arabic-Indic (`٠-٩`) or ASCII (`0-9`)
 *    digits — everything is normalized before validation/formatting.
 */

/** Persian (Extended Arabic-Indic) digits `۰۱۲۳۴۵۶۷۸۹`. */
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** Persian thousands separator `٬` (U+066C). */
const PERSIAN_THOUSANDS_SEPARATOR = "٬";

/** Neutral placeholder for missing values (prices, unparseable dates). */
const EMPTY_PLACEHOLDER = "—";

/**
 * Converts every ASCII (`0-9`) and Arabic-Indic (`٠-٩`) digit to its Persian
 * equivalent. Non-digit characters are passed through untouched.
 *
 * @example toPersianDigits(1405) // "۱۴۰۵"
 * @example toPersianDigits("order 42") // "order ۴۲" (latin text unchanged)
 */
export function toPersianDigits(input: string | number): string {
  return String(input).replace(/[0-9\u0660-\u0669]/g, (char) => {
    const code = char.charCodeAt(0);
    // ASCII '0'..'9' -> 0..9 ; U+0660..U+0669 -> 0..9
    const digit = code <= 0x39 ? code - 0x30 : code - 0x0660;
    return PERSIAN_DIGITS[digit];
  });
}

/**
 * Converts Persian (`۰-۹`) and Arabic-Indic (`٠-٩`) digits back to ASCII
 * `0-9`. Latin digits and all other characters are left unchanged — this is
 * the safe direction for database lookups, phone numbers and math.
 *
 * @example toEnglishDigits("۰۹۱۲") // "0912"
 */
export function toEnglishDigits(input: string): string {
  return input.replace(/[\u06F0-\u06F9\u0660-\u0669]/g, (char) => {
    const code = char.charCodeAt(0);
    const digit = code >= 0x06f0 ? code - 0x06f0 : code - 0x0660;
    return String(digit);
  });
}

/**
 * Normalizes Persian text for comparison/search (AGENTS.md §7):
 *  - Arabic Yeh `ي` (U+064A) and Alef Maksura `ى` (U+0649) -> Persian Yeh `ی` (U+06CC)
 *  - Arabic Kaf `ك` (U+0643) -> Persian Kaf `ک` (U+06A9)
 *  - Half-spaces (ZWNJ U+200C / ZWJ U+200D) -> regular space, so
 *    "می‌شود" and "می شود" compare equal
 *  - Runs of whitespace collapsed to a single ASCII space, then trimmed
 *
 * NOTE: intended for search/comparison — use the raw string for display so
 * typographic ZWNJs inside words are preserved.
 *
 * @example normalizePersianText("  كتاب  قشنگ‌ ") // "کتاب قشنگ"
 */
export function normalizePersianText(input: string): string {
  return input
    .replace(/[\u064A\u0649]/g, "\u06CC") // Arabic Yeh / Alef Maksura -> Persian Yeh
    .replace(/\u0643/g, "\u06A9") // Arabic Kaf -> Persian Kaf
    .replace(/[\u200C\u200D]/g, " ") // ZWNJ / ZWJ -> space
    .replace(/\s+/g, " ") // collapse whitespace runs
    .trim();
}

/**
 * Formats a Toman amount for display: Persian digits, `٬` grouped
 * thousands, `تومان` suffix.
 *
 * @returns `"۱٬۲۵۰٬۰۰۰ تومان"`, or `"—"` for `null`/`undefined`/NaN.
 */
/** Shared integer formatter — created once (module load), reused per call. */
const TOMAN_NUMBER_FORMAT = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

export function formatToman(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return EMPTY_PLACEHOLDER;
  }
  // "en-US" grouping is deterministic across ICU versions; digits and the
  // separator are then converted to Persian ourselves.
  const grouped = TOMAN_NUMBER_FORMAT.format(Math.round(amount));
  const persian = toPersianDigits(grouped).replace(/,/g, PERSIAN_THOUSANDS_SEPARATOR);
  return `${persian} تومان`;
}

/** Shared `Asia/Tehran` / Jalali options — created once, reused per call. */
const JALALI_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  calendar: "persian",
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
};

const JALALI_DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  ...JALALI_DATE_OPTIONS,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23", // strict 24-hour clock, 00-23
};

function formatPart(
  parts: Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
): string {
  return parts.find((part) => part.type === type)?.value ?? "";
}

/**
 * Formats a date as Jalali (Shamsi) in the `Asia/Tehran` timezone with
 * Persian digits and a 24-hour clock.
 *
 * The string is assembled from `formatToParts()` so the layout is stable
 * across ICU versions: `۱۴۰۵/۰۹/۰۵` or `۱۴۰۵/۰۹/۰۵ ۱۵:۳۰`.
 *
 * @param date        `Date` or anything `new Date(...)` accepts (ISO string).
 * @param includeTime append the 24-hour `HH:mm` Tehran time.
 * @returns the formatted date, or `"—"` when the input cannot be parsed.
 */
export function formatJalaliDate(date: Date | string, includeTime = false): string {
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) {
    return EMPTY_PLACEHOLDER;
  }

  const formatter = new Intl.DateTimeFormat(
    "fa-IR-u-ca-persian",
    includeTime ? JALALI_DATE_TIME_OPTIONS : JALALI_DATE_OPTIONS,
  );
  const parts = formatter.formatToParts(parsed);

  const datePart = [
    formatPart(parts, "year"),
    formatPart(parts, "month"),
    formatPart(parts, "day"),
  ].join("/");

  if (!includeTime) {
    return toPersianDigits(datePart);
  }

  const timePart = [formatPart(parts, "hour"), formatPart(parts, "minute")].join(":");
  return toPersianDigits(`${datePart} ${timePart}`);
}

/** Final canonical shape: `09xxxxxxxxx` (11 digits). */
const IRANIAN_MOBILE_PATTERN = /^09\d{9}$/;

/**
 * Validates an Iranian mobile number (AGENTS.md §7).
 *
 * Normalizes Persian/Arabic-Indic digits and strips spaces, dashes, dots,
 * parentheses and a leading `+`. Accepts the common international forms
 * (`+98…`, `0098…`, `98…`, `9…`) and converts them to the canonical
 * `09xxxxxxxxx` before the strict check.
 *
 * @example isValidIranianMobile("۰۹۱۲ ۱۲۳ ۴۵۶۷") // true
 * @example isValidIranianMobile("+98 912 123 4567") // true
 * @example isValidIranianMobile("12345") // false
 */
export function isValidIranianMobile(phone: string): boolean {
  let normalized = toEnglishDigits(phone).replace(/[\s\-().+]/g, "");

  if (normalized.startsWith("0098")) {
    normalized = `0${normalized.slice(4)}`;
  } else if (normalized.startsWith("98") && normalized.length === 12) {
    normalized = `0${normalized.slice(2)}`;
  } else if (normalized.startsWith("9") && normalized.length === 10) {
    normalized = `0${normalized}`;
  }

  return IRANIAN_MOBILE_PATTERN.test(normalized);
}
