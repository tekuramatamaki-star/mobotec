/**
 * Persian labels for ActivityLog actions (admin activity feed & logs).
 * Raw enum values (CREATE/UPDATE/DELETE/…) must never reach the UI.
 */
const ACTION_LABELS: Record<string, string> = {
  CREATE: "ایجاد",
  UPDATE: "ویرایش",
  DELETE: "حذف",
  PUBLISH: "انتشار",
  DISCARD: "لغو تغییرات",
  RESTORE: "بازیابی",
  LOGIN: "ورود",
  LOGOUT: "خروج",
  UPLOAD: "بارگذاری",
  EXPORT: "خروجی گرفتن",
  IMPORT: "وارد کردن",
  BACKUP: "بکاپ‌گیری",
  APPROVE: "تأیید",
  REJECT: "رد کردن",
};

const ENTITY_LABELS: Record<string, string> = {
  products: "محصولات",
  product: "محصول",
  media: "رسانه‌ها",
  admin: "مدیران",
  categories: "دسته‌بندی‌ها",
  category: "دسته‌بندی",
  brands: "برندها",
  brand: "برند",
  content: "محتوا",
  articles: "مقالات",
  pages: "برگه‌ها",
  inquiries: "درخواست‌ها",
  notifications: "اعلان‌ها",
  users: "کاربران",
  settings: "تنظیمات",
  appearance: "ظاهر سایت",
  backups: "بکاپ‌ها",
  inventory: "انبار",
  contacts: "کانال‌های تماس",
  seo: "سئو",
  auth: "ورود و خروج",
  trash: "سطل زباله",
};

export function activityEntityLabel(entity: string): string {
  return ENTITY_LABELS[entity.toLowerCase()] ?? entity;
}

const STATUS_LABELS: Record<string, string> = {
  PUBLISHED: "منتشر شده",
  DRAFT: "پیش‌نویس",
  ARCHIVED: "بایگانی‌شده",
  NEW: "جدید",
  READ: "خوانده‌شده",
  REPLIED: "پاسخ‌داده‌شده",
  CLOSED: "بسته‌شده",
  SUCCESS: "موفق",
  FAILED: "ناموفق",
  PENDING: "در انتظار",
};

export function statusFaLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

export function activityActionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}
