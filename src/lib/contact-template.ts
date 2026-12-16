/**
 * Contact channel message rendering and link building utilities.
 *
 * Supports dynamic templates with variable interpolation for product inquiries.
 * All variable values are URL-encoded where needed.
 */
import { toEnglishDigits } from "@/lib/persian";

export interface ContactMessageVars {
  product_name?: string;
  sku?: string;
  price?: string;
  product_url?: string;
  shop_name?: string;
}

export interface ContactChannelLinkInput {
  type: string;
  link?: string | null;
  phoneNumber?: string | null;
  identifier?: string | null;
}

/**
 * Parses a stored contact phone value into a clean list of individual
 * phone numbers (AGENTS.md §7).
 *
 * Accepts a stored string (current schema) or an array, and splits legacy
 * multi-number values written before the multi-phone editor existed:
 *  - newline separated (`"0912…\n0910…"`)
 *  - comma / Persian-comma / semicolon / slash / pipe separated
 *  - dash separated (`"09104032554 - 09120898638"`, en/em dashes)
 *  - spaces inside one formatted number (`"0910 403 2554"`) are collapsed
 *
 * Every returned number contains ASCII digits only (Persian `۰-۹` and
 * Arabic-Indic `٠-٩` digits are converted) with an optional leading `+`,
 * and never contains hyphens, dashes, spaces or other punctuation.
 * Duplicates are removed while preserving order; empty / punctuation-only
 * chunks are dropped. Single-number values round-trip unchanged, so no
 * destructive schema migration is required.
 *
 * @example parsePhoneNumbers("09104032554 - 09120898638")
 * // ["09104032554", "09120898638"]
 * @example parsePhoneNumbers("۰۹۱۲ ۱۲۳ ۴۵۶۷") // ["09121234567"]
 * @example parsePhoneNumbers(null) // []
 */
export function parsePhoneNumbers(
  value: string | string[] | null | undefined,
): string[] {
  if (value === null || value === undefined) return [];
  const sources: string[] = Array.isArray(value) ? value : [value];

  const numbers: string[] = [];
  const seen = new Set<string>();

  const push = (raw: string): void => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const hasPlus = trimmed.startsWith("+");
    const digits = trimmed.replace(/\D/g, "");
    if (!digits) return;
    const phone = hasPlus ? `+${digits}` : digits;
    if (seen.has(phone)) return;
    seen.add(phone);
    numbers.push(phone);
  };

  for (const source of sources) {
    if (typeof source !== "string") continue;
    const normalized = toEnglishDigits(source);
    // Strong separators first: newlines, commas (Latin & Persian),
    // semicolons (Latin & Arabic), slashes and pipes.
    for (const chunk of normalized.split(/[\n\r,،;؛/|]+/)) {
      // Then whitespace and dash characters, so both a spaced dash
      // ("0910 - 0912") and a formatted single number ("0910 403 2554")
      // are handled. Segments without digits are dropped.
      const segments = chunk
        .split(/[\s\-–—−]+/)
        .filter((segment) => /\d/.test(segment));
      let current = "";
      for (const segment of segments) {
        // A segment starting with `0`/`+` after an already plausible
        // number (>= 4 digits) begins a NEW number — this is what keeps
        // "09104032554 - 09120898638" from merging into one giant number
        // while "0910 403 2554" stays a single formatted number.
        const currentDigits = current.replace(/\D/g, "");
        const startsNewNumber =
          currentDigits.length >= 4 && /^[0+]/.test(segment);
        if (startsNewNumber) {
          push(current);
          current = segment;
        } else {
          current = current ? `${current} ${segment}` : segment;
        }
      }
      push(current);
    }
  }

  return numbers;
}

/**
 * Renders a contact message template by replacing variable placeholders.
 *
 * Variables:
 * - {product_name} — Product name
 * - {sku} — Product SKU
 * - {price} — Formatted price
 * - {product_url} — Full product URL
 * - {shop_name} — Shop name
 *
 * Unknown variables are left as-is.
 */
export function renderContactMessage(
  template: string,
  vars: ContactMessageVars
): string {
  return template.replace(/\{(\w+)\}/g, (_match, key) => {
    const value = vars[key as keyof ContactMessageVars];
    return value ?? `{${key}}`;
  });
}

/**
 * Builds a contact link for a given channel type with optional pre-filled message.
 *
 * Supported platforms:
 * - WHATSAPP: wa.me/{phone}?text={encoded_message}
 * - TELEGRAM: t.me/{username}?text={encoded_message} or t.me/{username}
 * - INSTAGRAM: instagram.com/{username} (no message support)
 * - EITAA: eitaa.com/{username} (no message support)
 * - BALE: ble.ir/{username} (no message support)
 * - RUBIKA: rubika.ir/{username} (no message support)
 * - PHONE: tel:{phone}
 * - OTHER: Custom URL (link field)
 */
export function buildContactLink(
  channel: ContactChannelLinkInput,
  message?: string
): string {
  const { type, link, phoneNumber, identifier } = channel;
  const encodedMessage = message ? encodeURIComponent(message) : "";

  switch (type) {
    case "WHATSAPP": {
      const phone = phoneNumber?.replace(/\D/g, "") ?? "";
      if (!phone) return `https://wa.me/`;
      const base = `https://wa.me/${phone}`;
      return encodedMessage ? `${base}?text=${encodedMessage}` : base;
    }
    case "TELEGRAM": {
      const username = identifier?.replace(/^@/, "") ?? "";
      if (!username) return "https://t.me/";
      const base = `https://t.me/${username}`;
      return encodedMessage ? `${base}?text=${encodedMessage}` : base;
    }
    case "INSTAGRAM": {
      const username = identifier?.replace(/^@/, "") ?? "";
      return username ? `https://instagram.com/${username}` : "https://instagram.com/";
    }
    case "EITAA": {
      const username = identifier?.replace(/^@/, "") ?? "";
      return username ? `https://eitaa.com/${username}` : "https://eitaa.com/";
    }
    case "BALE": {
      const username = identifier?.replace(/^@/, "") ?? "";
      return username ? `https://ble.ir/${username}` : "https://ble.ir/";
    }
    case "RUBIKA": {
      const username = identifier?.replace(/^@/, "") ?? "";
      return username ? `https://rubika.ir/${username}` : "https://rubika.ir/";
    }
    case "PHONE": {
      // First parsed number — clean ASCII digits with no hyphens, so a
      // multi-number channel value never produces a broken `tel:` href.
      const phone = parsePhoneNumbers(phoneNumber)[0] ?? "";
      return phone ? `tel:${phone}` : "tel:";
    }
    case "OTHER":
    default: {
      return link ?? "#";
    }
  }
}

/**
 * Default message template for product inquiries.
 */
export const DEFAULT_PRODUCT_INQUIRY_TEMPLATE =
  "سلام، می‌خواستم در مورد محصول «{product_name}» (کد: {sku}) استعلام بگیرم. قیمت: {price}. لینک: {product_url}";

// ---------------------------------------------------------------------------
// Social channels (admin-configured) — normalization & pre-filled deep links
// ---------------------------------------------------------------------------

/** Canonical order of the social platforms shown on the product page. */
export const SOCIAL_PLATFORMS = [
  "WHATSAPP",
  "TELEGRAM",
  "INSTAGRAM",
  "EITAA",
  "BALE",
  "RUBIKA",
] as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export const SOCIAL_LABELS: Record<SocialPlatform, string> = {
  WHATSAPP: "واتس‌اپ",
  TELEGRAM: "تلگرام",
  INSTAGRAM: "اینستاگرام",
  EITAA: "ایتا",
  BALE: "بله",
  RUBIKA: "روبیکا",
};

/** A social channel the admin actually configured (never an empty platform). */
export interface SocialChannel {
  platform: SocialPlatform;
  /** Raw admin value: phone number, `@handle` or a full profile URL. */
  value: string;
  label: string;
  /** Set when the channel comes from a `ContactChannel` row (for analytics). */
  channelId?: string;
}

interface SocialChannelSource {
  id?: string;
  type: string;
  link?: string | null;
  phoneNumber?: string | null;
  identifier?: string | null;
}

/** Only WhatsApp & Telegram can carry a pre-filled `?text=` message. */
export function socialSupportsMessage(platform: string): boolean {
  return platform === "WHATSAPP" || platform === "TELEGRAM";
}

/** Extracts wa.me-ready digits from a raw admin value (phone or URL). */
function extractWhatsAppDigits(value: string): string {
  const text = value.trim();
  let candidate = text;
  const phoneParam = /[?&]phone=([^&#]+)/i.exec(text);
  const waMe = /wa\.me\/+([^/?#]+)/i.exec(text);
  if (phoneParam) candidate = phoneParam[1];
  else if (waMe) candidate = waMe[1];
  else if (/^tel:/i.test(text)) candidate = text.slice(4);

  let digits = candidate.replace(/\D/g, "");
  // Iranian local format 09xxxxxxxxx → international 989xxxxxxxxx for wa.me.
  if (digits.length === 11 && digits.startsWith("09")) {
    digits = `98${digits.slice(1)}`;
  }
  return digits;
}

/** Extracts a `t.me` username from `@user`, `user`, `t.me/user`, full URLs. */
function extractTelegramUsername(value: string): string {
  const text = value.trim();
  const tMe = /(?:^|\/\/)(?:www\.)?t\.me\/+([^/?#\s]+)/i.exec(text);
  const candidate = tMe ? tMe[1] : text;
  return candidate.replace(/^@+/, "").replace(/[^A-Za-z0-9_]/g, "");
}

/** Full profile URL from a raw handle or an already-complete URL. */
function normalizeProfileUrl(base: string, value: string): string {
  const text = value.trim();
  if (/^https?:\/\//i.test(text)) return text;
  const handle = text.replace(/^@+/, "").replace(/\/+$/, "");
  return handle ? `${base}${handle}` : base;
}

/**
 * Builds the deep link for a configured social channel, with the inquiry
 * message pre-filled where the platform supports it:
 *   - WHATSAPP → `https://wa.me/<digits>?text=<message>`
 *   - TELEGRAM → `https://t.me/<username>?text=<message>`
 *   - INSTAGRAM / EITAA / BALE / RUBIKA → profile URL (message is copied
 *     to the clipboard by the caller instead).
 */
export function buildSocialLink(
  platform: SocialPlatform | string,
  value: string,
  message?: string,
): string {
  const text = value.trim();
  const encoded = message ? encodeURIComponent(message) : "";

  switch (platform) {
    case "WHATSAPP": {
      const digits = extractWhatsAppDigits(text);
      if (!digits) return /^https?:\/\//i.test(text) ? text : "https://wa.me/";
      const base = `https://wa.me/${digits}`;
      return encoded ? `${base}?text=${encoded}` : base;
    }
    case "TELEGRAM": {
      const username = extractTelegramUsername(text);
      if (!username) return /^https?:\/\//i.test(text) ? text : "https://t.me/";
      const base = `https://t.me/${username}`;
      return encoded ? `${base}?text=${encoded}` : base;
    }
    case "INSTAGRAM":
      return normalizeProfileUrl("https://instagram.com/", text);
    case "EITAA":
      return normalizeProfileUrl("https://eitaa.com/", text);
    case "BALE":
      return normalizeProfileUrl("https://ble.ir/", text);
    case "RUBIKA":
      return normalizeProfileUrl("https://rubika.ir/", text);
    default:
      return text || "#";
  }
}

/**
 * Collects ONLY the social channels the admin actually configured (non-empty):
 *  1. Appearance → Footer `socialLinks` (whatsapp/instagram/telegram/eitaa/
 *     bale/rubika), then
 *  2. active social-type ContactChannels (e.g. enabled for `product_page`)
 *     for platforms not covered yet.
 * Unconfigured platforms are never included; duplicates collapse per platform.
 */
export function collectSocialChannels(
  socialLinks: Record<string, string | null | undefined> | null | undefined,
  extraChannels: SocialChannelSource[] = [],
): SocialChannel[] {
  const channels: SocialChannel[] = [];
  const covered = new Set<string>();

  for (const platform of SOCIAL_PLATFORMS) {
    const raw = socialLinks?.[platform.toLowerCase()];
    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value) continue;
    channels.push({ platform, value, label: SOCIAL_LABELS[platform] });
    covered.add(platform);
  }

  for (const channel of extraChannels) {
    const platform = channel.type as SocialPlatform;
    if (!(SOCIAL_PLATFORMS as readonly string[]).includes(platform) || covered.has(platform)) {
      continue;
    }
    const value =
      platform === "WHATSAPP"
        ? channel.phoneNumber || channel.link || channel.identifier || ""
        : channel.identifier || channel.link || channel.phoneNumber || "";
    if (!value.trim()) continue;
    channels.push({
      platform,
      value: value.trim(),
      label: SOCIAL_LABELS[platform],
      channelId: channel.id,
    });
    covered.add(platform);
  }

  return channels;
}

export interface InquiryMessageInput {
  /** Product `contactSettings.defaultMessage` — may contain {placeholders}. */
  template?: string | null;
  productName: string;
  sku?: string | null;
  priceText: string;
  productUrl: string;
  shopName?: string;
}

/**
 * Resolves the ready-to-send inquiry message: the product's saved default
 * message (with `{product_name}`/`{sku}`/`{price}`/`{product_url}`/
 * `{shop_name}` placeholders resolved via `renderContactMessage`) when set,
 * otherwise a clean Persian default that includes the product name.
 */
export function buildInquiryMessage(input: InquiryMessageInput): string {
  const template = input.template?.trim();
  if (template) {
    return renderContactMessage(template, {
      product_name: input.productName,
      sku: input.sku ?? "",
      price: input.priceText,
      product_url: input.productUrl,
      shop_name: input.shopName ?? "موبوتک",
    });
  }
  return `سلام، وقت بخیر. برای استعلام قیمت و موجودی محصول «${input.productName}» پیام می‌دهم.`;
}