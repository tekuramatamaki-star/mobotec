/**
 * Contact Channels shared types and constants.
 *
 * Separated from the DB service to avoid pulling Prisma/client into client components.
 */

export interface ContactChannelDto {
  id: string;
  name: string;
  type: string;
  icon: string | null;
  color: string | null;
  link: string | null;
  phoneNumber: string | null;
  identifier: string | null;
  messageTemplate: string | null;
  displayLocations: string[];
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export const CONTACT_CHANNEL_TYPES = [
  { value: "WHATSAPP", label: "WhatsApp", icon: "MessageCircle", defaultColor: "#25D366" },
  { value: "INSTAGRAM", label: "Instagram", icon: "Heart", defaultColor: "#E4405F" },
  { value: "TELEGRAM", label: "Telegram", icon: "Send", defaultColor: "#0088CC" },
  { value: "EITAA", label: "Eitaa", icon: "MessageSquare", defaultColor: "#00A8E8" },
  { value: "BALE", label: "Bale", icon: "MessageSquare", defaultColor: "#00B0F0" },
  { value: "RUBIKA", label: "Rubika", icon: "MessageSquare", defaultColor: "#00A8E8" },
  { value: "PHONE", label: "Phone", icon: "Phone", defaultColor: "#34C759" },
  { value: "OTHER", label: "Other", icon: "Globe", defaultColor: "#8E8E93" },
] as const;

export type ContactChannelTypeValue = typeof CONTACT_CHANNEL_TYPES[number]["value"];

export const DISPLAY_LOCATIONS = [
  { value: "header", label: "هدر" },
  { value: "footer", label: "فوتر" },
  { value: "contact", label: "صفحه تماس" },
  { value: "product", label: "صفحه محصول" },
  { value: "floating", label: "دکمه شناور" },
] as const;

export type DisplayLocationValue = typeof DISPLAY_LOCATIONS[number]["value"];

export const CONTACT_TEMPLATE_VARIABLES = [
  { key: "product_name", label: "نام محصول" },
  { key: "sku", label: "کد کالا (SKU)" },
  { key: "price", label: "قیمت" },
  { key: "product_url", label: "لینک محصول" },
  { key: "shop_name", label: "نام فروشگاه" },
] as const;

export type ContactTemplateVariable = typeof CONTACT_TEMPLATE_VARIABLES[number]["key"];