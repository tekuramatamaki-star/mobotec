/**
 * Format `beforeData`/`afterData` as a readable Persian diff for display.
 * Pure utility — no Prisma import, safe for client components.
 * Raw field names / JSON quoting must not reach the admin UI.
 */
const FIELD_LABELS: Record<string, string> = {
  name: "نام",
  title: "عنوان",
  slug: "آدرس",
  price: "قیمت",
  compareAtPrice: "قیمت قبل از تخفیف",
  stock: "موجودی",
  status: "وضعیت",
  isActive: "فعال",
  isAvailable: "قابل فروش",
  categoryId: "دسته‌بندی",
  brandId: "برند",
  shortDescription: "توضیحات کوتاه",
  fullDescription: "توضیحات کامل",
  description: "توضیحات",
  filename: "نام فایل",
  sizeBytes: "حجم",
  checksum: "کد صحت‌سنجی",
  recordCount: "تعداد رکورد",
  username: "نام کاربری",
  email: "ایمیل",
  role: "نقش",
  sortOrder: "ترتیب نمایش",
  imageFileId: "تصویر",
  logoFileId: "لوگو",
  faviconFileId: "فاویکن",
  shopName: "نام فروشگاه",
  domain: "دامنه",
  contactEmail: "ایمیل تماس",
  contactPhone: "تلفن تماس",
  contactAddress: "آدرس",
  seoTitle: "عنوان سئو",
  seoDescription: "توضیحات سئو",
};

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "بله" : "خیر";
  if (typeof value === "string" || typeof value === "number") return String(value);
  return JSON.stringify(value);
}

export function formatJsonDiff(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): string {
  const lines: string[] = [];
  const allKeys = new Set([
    ...(before ? Object.keys(before) : []),
    ...(after ? Object.keys(after) : []),
  ]);

  for (const key of allKeys) {
    const b = before?.[key];
    const a = after?.[key];
    if (JSON.stringify(b) === JSON.stringify(a)) continue;
    const label = FIELD_LABELS[key] ?? key;
    lines.push(`${label}: از «${formatValue(b)}» به «${formatValue(a)}»`);
  }

  if (lines.length === 0) return "بدون تغییر";

  return lines.join("\n");
}
