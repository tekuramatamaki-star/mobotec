/**
 * Contact channel message rendering and link building utilities.
 *
 * Supports dynamic templates with variable interpolation for product inquiries.
 * All variable values are URL-encoded where needed.
 */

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
      const phone = phoneNumber?.replace(/\D/g, "") ?? "";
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