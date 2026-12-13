"use client";

/**
 * Product Create page — `/admin/products/new`
 *
 * Tabbed Persian interface:
 * - اطلاعات پایه: Name, slug, SKU, category, brand, descriptions, tags, status
 * - قیمت و موجودی: Price, compareAtPrice, showPrice, pricingStatus, stock, lowStockThreshold, isAvailable
 * - گالری تصاویر: Multi-image selection via MediaPickerModal, primary, alt, reorder/remove
 * - مشخصات فنی پویا: Loads from category specTemplate + custom key/value
 * - تنظیمات نمایش و ارتباطی: isFeatured, isNew, showOnHome, isRecommended, customBadge, sortOrder, contactSettings
 * - سئو: SEO title/description
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Image as ImageIcon, Trash2, ChevronUp, ChevronDown, Save, X } from "lucide-react";

import { toPersianDigits, toEnglishDigits } from "@/lib/persian";
import { mediaUrl } from "@/lib/media";
import { MediaPickerModal } from "@/components/admin/MediaPickerModal";
import { Toggle, EmptyState } from "@/components/admin/ui";

import type { CategoryFlat } from "@/services/db/categories";
import type { BrandDto } from "@/services/db/brands";
import type { SpecValue, SpecField } from "@/services/db/types";

interface FormData {
  // Basic
  name: string;
  slug: string;
  sku: string;
  categoryId: string;
  brandId: string;
  shortDescription: string;
  fullDescription: string;
  tags: string[];
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  // Pricing
  price: number | null;
  compareAtPrice: number | null;
  showPrice: boolean;
  pricingStatus: "REGULAR" | "SALE" | "CALL_FOR_PRICE" | "HIDDEN";
  stock: number;
  lowStockThreshold: number;
  isAvailable: boolean;
  // Gallery
  images: Array<{
    fileId: string;
    storageProvider: string;
    altText: string;
    isPrimary: boolean;
    sortOrder: number;
  }>;
  // Specs
  specs: SpecValue[];
  // Display
  isFeatured: boolean;
  isNew: boolean;
  showOnHome: boolean;
  isRecommended: boolean;
  customBadge: string;
  sortOrder: number;
  contactSettings: { customInquiry: boolean; defaultMessage: string };
  // SEO
  seo: { title: string; description: string };
}

const initialFormData: FormData = {
  name: "",
  slug: "",
  sku: "",
  categoryId: "",
  brandId: "",
  shortDescription: "",
  fullDescription: "",
  tags: [],
  // Default to PUBLISHED — a newly added product must be visible in the
  // storefront and admin list unless the admin explicitly picks پیش‌نویس.
  status: "PUBLISHED",
  price: null,
  compareAtPrice: null,
  showPrice: true,
  pricingStatus: "REGULAR",
  stock: 0,
  lowStockThreshold: 5,
  isAvailable: true,
  images: [],
  specs: [],
  isFeatured: false,
  isNew: false,
  showOnHome: false,
  isRecommended: false,
  customBadge: "",
  sortOrder: 0,
  contactSettings: { customInquiry: false, defaultMessage: "" },
  seo: { title: "", description: "" },
};

const TABS = [
  { id: "basic", label: "اطلاعات پایه", icon: null },
  { id: "pricing", label: "قیمت و موجودی", icon: null },
  { id: "gallery", label: "گالری تصاویر", icon: ImageIcon },
  { id: "specs", label: "مشخصات فنی", icon: null },
  { id: "display", label: "تنظیمات نمایش", icon: null },
  { id: "seo", label: "سئو", icon: null },
] as const;

type TabId = typeof TABS[number]["id"];

/**
 * Parses a numeric form value that may contain Persian/Arabic digits or
 * thousand separators (`,`, `،`, `٬`) into a real integer — never `NaN`.
 * Returns `null` for an empty/unparseable value so Prisma receives
 * `null`/`0` instead of `NaN`.
 */
function parseNumericInput(value: string): number | null {
  const digits = toEnglishDigits(value).replace(/[\s,\u066C\u060C\u00A0]/g, "");
  if (!digits) return null;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

/** Shape of the error body returned by `POST /api/admin/products`. */
interface ProductCreateErrorResponse {
  ok?: boolean;
  item?: { id: string };
  error?: string;
  fieldErrors?: Record<string, string | string[]>;
  details?: Array<{ field?: string; message?: string }>;
  code?: string;
}

export default function NewProductPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabId>("basic");
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const [categories, setCategories] = useState<CategoryFlat[]>([]);
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [categorySpecTemplate, setCategorySpecTemplate] = useState<SpecField[]>([]);

  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [mediaPickerMode, setMediaPickerMode] = useState<"gallery" | "spec">("gallery");
  const [specImageIndex] = useState<number | null>(null);

  async function loadFilters() {
    try {
      const [cats, brandsRes] = await Promise.all([
        fetch("/api/admin/categories?flat=true&includeInactive=false").then(r => r.json()),
        fetch("/api/admin/brands?flat=true").then(r => r.json()),
      ]);
      if (cats.items) setCategories(cats.items);
      if (brandsRes.items) setBrands(brandsRes.items);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    ;(async () => {
      await loadFilters();
    })();
  }, []);

  // Load category spec template when category changes
  useEffect(() => {
    if (!formData.categoryId) {
      ;(async () => {
        setCategorySpecTemplate([]);
        // Clear specs that are from template (keep custom ones)
        setFormData((prev) => ({
          ...prev,
          specs: prev.specs.filter((s) => !s.key.startsWith("__template_")),
        }));
      })();
      return;
    }
    const cat = categories.find((c) => c.id === formData.categoryId);
    ;(async () => {
      if (cat?.specTemplate.length) {
        setCategorySpecTemplate(cat.specTemplate);
        // Merge template specs with existing values
        setFormData((prev) => {
          const customSpecs = prev.specs.filter((s) => !s.key.startsWith("__template_"));
          const templateSpecs = cat.specTemplate.map((field) => {
            const existing = prev.specs.find((s) => s.key === field.key);
            return {
              key: `__template_${field.key}`,
              label: field.label,
              value: existing?.value ?? "",
              unit: field.unit,
            };
          });
          return { ...prev, specs: [...templateSpecs, ...customSpecs] };
        });
      } else {
        setCategorySpecTemplate([]);
      }
    })();
  }, [formData.categoryId, categories]);

  function updateField<K extends keyof FormData>(key: K, value: FormData[K]) {
    setFormData((prev) => ({ ...prev, [key]: value }));
  }

  function updateNestedField(parentKey: "contactSettings" | "seo", field: string, value: unknown) {
    setFormData((prev) => ({
      ...prev,
      [parentKey]: {
        ...(prev[parentKey] as Record<string, unknown>),
        [field]: value,
      } as unknown as FormData[typeof parentKey],
    }));
  }

  function handleMediaSelect(assets: { fileId: string; storageProvider: string }[]) {
    if (assets.length === 0) return;
    if (mediaPickerMode === "gallery") {
      const newImages = assets.map((asset, index) => ({
        fileId: asset.fileId,
        storageProvider: asset.storageProvider,
        altText: "",
        isPrimary: formData.images.length === 0 && index === 0,
        sortOrder: formData.images.length + index,
      }));
      setFormData((prev) => ({ ...prev, images: [...prev.images, ...newImages] }));
    } else if (specImageIndex !== null) {
      const spec = formData.specs[specImageIndex];
      if (spec) {
        setFormData((prev) => ({
          ...prev,
          specs: prev.specs.map((s, i) =>
            i === specImageIndex ? { ...s, value: assets[0].fileId } : s
          ),
        }));
      }
    }
    setMediaPickerOpen(false);
  }

  function removeImage(index: number) {
    setFormData((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index).map((img, i) => ({ ...img, sortOrder: i })),
    }));
  }

  function setPrimaryImage(index: number) {
    setFormData((prev) => ({
      ...prev,
      images: prev.images.map((img, i) => ({ ...img, isPrimary: i === index })),
    }));
  }

  function moveImage(index: number, direction: "up" | "down") {
    setFormData((prev) => {
      const newImages = [...prev.images];
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= newImages.length) return prev;
      [newImages[index], newImages[targetIndex]] = [newImages[targetIndex], newImages[index]];
      return { ...prev, images: newImages.map((img, i) => ({ ...img, sortOrder: i })) };
    });
  }

  function addTag(tag: string) {
    // Tags are limited to 40 chars each (API/DB validation) — slice instead of
    // letting an over-long tag fail the whole create with a 400.
    const trimmed = tag.trim().slice(0, 40);
    if (!trimmed) return;
    setFormData((prev) => {
      if (prev.tags.includes(trimmed)) return prev;
      return { ...prev, tags: [...prev.tags, trimmed].slice(0, 30) };
    });
  }

  function removeTag(tag: string) {
    setFormData((prev) => ({ ...prev, tags: prev.tags.filter((t) => t !== tag) }));
  }

  function handleTagKeyDown(e: React.KeyboardEvent<HTMLInputElement>, inputValue: string) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(inputValue);
      (e.target as HTMLInputElement).value = "";
    }
  }

  function addSpec() {
    setFormData((prev) => ({
      ...prev,
      specs: [...prev.specs, { key: "", label: "", value: "", unit: "" }],
    }));
  }

  function removeSpec(index: number) {
    setFormData((prev) => ({
      ...prev,
      specs: prev.specs.filter((_, i) => i !== index),
    }));
  }

  async function saveProduct() {
    setSaving(true);
    setSaveError(null);
    try {
      // Validate required fields
      if (!formData.name.trim()) throw new Error("نام محصول الزامی است");
      if (!formData.sku.trim()) throw new Error("کد کالا (SKU) الزامی است");
      if (!formData.categoryId) throw new Error("دسته‌بندی الزامی است");

      // Prepare payload
      const payload = {
        name: formData.name.trim(),
        slug: formData.slug.trim() || undefined,
        sku: formData.sku.trim(),
        categoryId: formData.categoryId,
        brandId: formData.brandId || null,
        shortDescription: formData.shortDescription.trim() || null,
        fullDescription: formData.fullDescription.trim() || null,
        tags: formData.tags,
        status: formData.status,
        price: formData.price,
        compareAtPrice: formData.compareAtPrice,
        showPrice: formData.showPrice,
        pricingStatus: formData.pricingStatus,
        stock: formData.stock,
        lowStockThreshold: formData.lowStockThreshold,
        isAvailable: formData.isAvailable,
        specs: formData.specs.filter((s) => s.key && s.label && s.value),
        images: formData.images,
        isFeatured: formData.isFeatured,
        isNew: formData.isNew,
        showOnHome: formData.showOnHome,
        isRecommended: formData.isRecommended,
        customBadge: formData.customBadge.trim() || null,
        sortOrder: formData.sortOrder,
        contactSettings: formData.contactSettings,
        seo: formData.seo.title || formData.seo.description ? formData.seo : undefined,
      };

      const response = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response
        .json()
        .catch(() => null)) as ProductCreateErrorResponse | null;

      if (!response.ok) {
        // Surface the EXACT error the API returned (field validation,
        // duplicate SKU/slug, invalid category/brand, ...) instead of a blind
        // generic message.
        const lines: string[] = [];
        if (data?.error) lines.push(data.error);
        if (data?.fieldErrors) {
          for (const messages of Object.values(data.fieldErrors)) {
            for (const message of Array.isArray(messages) ? messages : [messages]) {
              if (message && !lines.includes(message)) lines.push(message);
            }
          }
        }
        if (data?.details) {
          for (const detail of data.details) {
            const message = detail?.message;
            if (message && !lines.includes(message)) lines.push(message);
          }
        }
        if (lines.length === 0) {
          lines.push(`ایجاد محصول ناموفق بود (کد ${response.status})`);
        }
        throw new Error(lines.join("\n"));
      }

      if (!data?.item?.id) {
        throw new Error("پاسخ نامعتبری از سرور دریافت شد؛ محصول ممکن است ایجاد شده باشد");
      }
      const productId = data.item.id;

      setSaveSuccess(true);
      // Force a fresh router/server render so the admin list (and storefront)
      // show the newly created product as soon as we navigate back.
      router.refresh();
      setTimeout(() => {
        router.push(`/admin/products/${productId}/edit`);
      }, 1500);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "ایجاد محصول ناموفق بود");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">افزودن محصول جدید</h1>
          <p className="mt-1 text-neutral-400">پر کردن فیلدهای ستاره‌دار الزامی است</p>
        </div>
        <button
          type="button"
          onClick={saveProduct}
          disabled={saving}
          className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm flex items-center gap-2 disabled:opacity-50"
        >
          <Save size={18} /> {saving ? "در حال ذخیره..." : "ذخیره محصول"}
        </button>
      </div>

      {saveSuccess && (
        <div className="p-3 rounded-lg bg-green-900/20 border border-green-800 text-green-400 text-sm">
          محصول با موفقیت ایجاد شد. در حال هدایت به صفحه ویرایش...
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm whitespace-pre-line"
        >
          {saveError}
        </div>
      )}

      {/* Tab Navigation */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
        <div className="border-b border-neutral-800 overflow-x-auto">
          <nav className="flex" aria-label="برگه‌های فرم محصول">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? "border-yellow-400 text-yellow-400"
                    : "border-transparent text-neutral-400 hover:text-neutral-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Tab Panels */}
        <div className="p-6">
          {/* ---- BASIC INFO ---- */}
          {activeTab === "basic" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="product-name" className="block text-sm font-medium text-neutral-300 mb-1">
                    نام محصول <span className="text-red-400">*</span>
                  </label>
                  <input
                    id="product-name"
                    type="text"
                    value={formData.name}
                    onChange={(e) => updateField("name", e.target.value)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                    placeholder="مثال: گوشی سامسونگ گلکسی S24"
                    maxLength={200}
                  />
                </div>
                <div>
                  <label htmlFor="product-slug" className="block text-sm font-medium text-neutral-300 mb-1">اسلاگ</label>
                  <input
                    id="product-slug"
                    type="text"
                    value={formData.slug}
                    onChange={(e) => updateField("slug", e.target.value)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                    placeholder="خالی بگذارید تا از نام ساخته شود"
                    maxLength={200}
                  />
                </div>
                <div>
                  <label htmlFor="product-sku" className="block text-sm font-medium text-neutral-300 mb-1">
                    کد کالا (SKU) <span className="text-red-400">*</span>
                  </label>
                  <input
                    id="product-sku"
                    type="text"
                    value={formData.sku}
                    onChange={(e) => updateField("sku", e.target.value.toUpperCase())}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                    placeholder="مثال: SAMSUNG-S24-128"
                    maxLength={64}
                  />
                </div>
                <div>
                  <label htmlFor="product-category" className="block text-sm font-medium text-neutral-300 mb-1">
                    دسته‌بندی <span className="text-red-400">*</span>
                  </label>
                  <select
                    id="product-category"
                    value={formData.categoryId}
                    onChange={(e) => updateField("categoryId", e.target.value)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 focus:outline-none focus:border-yellow-400"
                  >
                    <option value="">انتخاب دسته‌بندی</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({toPersianDigits(c.productCount)} محصول)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="product-brand" className="block text-sm font-medium text-neutral-300 mb-1">برند</label>
                  <select
                    id="product-brand"
                    value={formData.brandId}
                    onChange={(e) => updateField("brandId", e.target.value)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 focus:outline-none focus:border-yellow-400"
                  >
                    <option value="">بدون برند</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({toPersianDigits(b.productCount)} محصول)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="lg:col-span-2">
                  <label htmlFor="product-status" className="block text-sm font-medium text-neutral-300 mb-1">وضعیت</label>
                  <select
                    id="product-status"
                    value={formData.status}
                    onChange={(e) => updateField("status", e.target.value as FormData["status"])}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 focus:outline-none focus:border-yellow-400"
                  >
                    <option value="DRAFT">پیش‌نویس</option>
                    <option value="PUBLISHED">منتشرشده</option>
                    <option value="ARCHIVED">بایگانی</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="product-short-description" className="block text-sm font-medium text-neutral-300 mb-1">توضیح کوتاه</label>
                <textarea
                  id="product-short-description"
                  value={formData.shortDescription}
                  onChange={(e) => updateField("shortDescription", e.target.value)}
                  rows={3}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                  placeholder="توضیح کوتاه برای کارت‌های محصول (حداکثر ۵۰۰ کاراکتر)"
                  maxLength={500}
                />
              </div>

              <div>
                <label htmlFor="product-full-description" className="block text-sm font-medium text-neutral-300 mb-1">توضیح کامل</label>
                <textarea
                  id="product-full-description"
                  value={formData.fullDescription}
                  onChange={(e) => updateField("fullDescription", e.target.value)}
                  rows={6}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                  placeholder="توضیحات کامل محصول (حداکثر ۲۰۰۰۰ کاراکتر)"
                  maxLength={20000}
                />
              </div>

              <div>
                <label htmlFor="product-tags" className="block text-sm font-medium text-neutral-300 mb-1">برچسب‌ها</label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {formData.tags.map((tag) => (
                    <span key={tag} className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-neutral-800 text-neutral-300 text-sm border border-neutral-700">
                      {tag}
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        className="p-0.5 text-neutral-400 hover:text-red-400"
                        aria-label={`حذف برچسب ${tag}`}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
                <input
                  id="product-tags"
                  type="text"
                  onKeyDown={(e) => handleTagKeyDown(e, (e.target as HTMLInputElement).value)}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                  placeholder="برچسب تایپ کنید و Enter بزنید (حداکثر ۳۰ برچسب)"
                />
              </div>
            </div>
          )}

          {/* ---- PRICING & INVENTORY ---- */}
          {activeTab === "pricing" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="product-price" className="block text-sm font-medium text-neutral-300 mb-1">قیمت (تومان)</label>
                  <input
                    id="product-price"
                    type="text"
                    inputMode="numeric"
                    value={formData.price ?? ""}
                    onChange={(e) => updateField("price", parseNumericInput(e.target.value))}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                    placeholder="مثال: ۲۵٬۰۰۰٬۰۰۰"
                  />
                </div>
                <div>
                  <label htmlFor="product-compare-at-price" className="block text-sm font-medium text-neutral-300 mb-1">قیمت مقایسه (تومان)</label>
                  <input
                    id="product-compare-at-price"
                    type="text"
                    inputMode="numeric"
                    value={formData.compareAtPrice ?? ""}
                    onChange={(e) => updateField("compareAtPrice", parseNumericInput(e.target.value))}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                    placeholder="قیمت قبل از تخفیف"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-300 mb-1">نمایش قیمت</label>
                  <Toggle
                    checked={formData.showPrice}
                    onChange={(checked) => updateField("showPrice", checked)}
                    label="قیمت در فرانت‌اند نمایش داده شود"
                  />
                </div>
                <div>
                  <label htmlFor="product-pricing-status" className="block text-sm font-medium text-neutral-300 mb-1">وضعیت قیمت‌گذاری</label>
                  <select
                    id="product-pricing-status"
                    value={formData.pricingStatus}
                    onChange={(e) => updateField("pricingStatus", e.target.value as FormData["pricingStatus"])}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 focus:outline-none focus:border-yellow-400"
                  >
                    <option value="REGULAR">معمولی</option>
                    <option value="SALE">فروش ویژه</option>
                    <option value="CALL_FOR_PRICE">استعلام قیمت</option>
                    <option value="HIDDEN">مخفی</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="product-stock" className="block text-sm font-medium text-neutral-300 mb-1">موجودی انبار</label>
                  <input
                    id="product-stock"
                    type="text"
                    inputMode="numeric"
                    value={formData.stock}
                    onChange={(e) => updateField("stock", parseNumericInput(e.target.value) ?? 0)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 focus:outline-none focus:border-yellow-400"
                  />
                </div>
                <div>
                  <label htmlFor="product-low-stock-threshold" className="block text-sm font-medium text-neutral-300 mb-1">آستانه موجودی کم</label>
                  <input
                    id="product-low-stock-threshold"
                    type="text"
                    inputMode="numeric"
                    value={formData.lowStockThreshold}
                    onChange={(e) => updateField("lowStockThreshold", parseNumericInput(e.target.value) ?? 5)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 focus:outline-none focus:border-yellow-400"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-sm font-medium text-neutral-300 mb-1">قابل خرید</label>
                  <Toggle
                    checked={formData.isAvailable}
                    onChange={(checked) => updateField("isAvailable", checked)}
                    label="محصول در فروشگاه قابل خرید است"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ---- GALLERY ---- */}
          {activeTab === "gallery" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-neutral-50">گالری تصاویر محصول</h3>
                <button
                  type="button"
                  onClick={() => { setMediaPickerMode("gallery"); setMediaPickerOpen(true); }}
                  className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm flex items-center gap-2"
                >
                  <Plus size={18} /> افزودن تصویر
                </button>
              </div>

              {formData.images.length === 0 ? (
                <EmptyState
                  title="تصویری اضافه نشده است"
                  hint="دکمه «افزودن تصویر» را بزنید تا از کتابخانه رسانه انتخاب کنید"
                />
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {formData.images.map((image, index) => (
                    <div
                      key={`${image.fileId}-${index}`}
                      className={`relative group bg-neutral-900 border border-neutral-800 rounded-lg overflow-hidden ${image.isPrimary ? "border-yellow-400" : ""}`}
                    >
                      <div className="relative aspect-square bg-neutral-950">
                        <img
                          src={mediaUrl(image.fileId)}
                          alt={image.altText || formData.name}
                          className="w-full h-full object-contain"
                          loading="lazy"
                        />
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 p-2">
                          {!image.isPrimary && (
                            <button
                              type="button"
                              onClick={() => setPrimaryImage(index)}
                              className="px-2 py-1 rounded bg-yellow-400 text-neutral-950 text-xs font-medium"
                            >
                              اصلی
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removeImage(index)}
                            className="px-2 py-1 rounded bg-red-600 text-white text-xs"
                          >
                            حذف
                          </button>
                        </div>
                        {image.isPrimary && (
                          <span className="absolute top-1 left-1 w-5 h-5 rounded-full bg-yellow-400 flex items-center justify-center text-neutral-950">
                            <span className="text-xs font-bold">★</span>
                          </span>
                        )}
                      </div>
                      <div className="p-2">
                        <input
                          aria-label={`متن جایگزین تصویر ${index + 1}`}
                          type="text"
                          value={image.altText}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              images: prev.images.map((img, i) =>
                                i === index ? { ...img, altText: e.target.value } : img
                              ),
                            }))
                          }
                          className="w-full bg-neutral-950 border border-neutral-700 rounded px-2 py-1 text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                          placeholder="متن جایگزین (alt)"
                        />
                        <div className="flex items-center justify-between mt-1 text-[11px] text-neutral-500">
                          <span>ترتیب: {toPersianDigits(index + 1)}</span>
                          <div className="flex gap-1">
                            {index > 0 && (
                              <button
                                type="button"
                                onClick={() => moveImage(index, "up")}
                                className="p-0.5 text-neutral-400 hover:text-neutral-200"
                                title="بالا"
                              >
                                <ChevronUp size={12} />
                              </button>
                            )}
                            {index < formData.images.length - 1 && (
                              <button
                                type="button"
                                onClick={() => moveImage(index, "down")}
                                className="p-0.5 text-neutral-400 hover:text-neutral-200"
                                title="پایین"
                              >
                                <ChevronDown size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ---- SPECS ---- */}
          {activeTab === "specs" && (
            <div className="space-y-6">
              {categorySpecTemplate.length > 0 && (
                <div className="bg-neutral-950/50 border border-neutral-800 rounded-lg p-4 mb-4">
                  <h4 className="font-medium text-neutral-300 mb-3">فیلدهای پیش‌فرض از دسته‌بندی «{categories.find(c => c.id === formData.categoryId)?.name}»:</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {categorySpecTemplate.map((field) => (
                      <div key={field.key} className="bg-neutral-900 border border-neutral-800 rounded-lg p-3">
                        <label htmlFor={`spec-template-${field.key}`} className="block text-xs text-neutral-400 mb-1">{field.label} {field.unit ? `(${field.unit})` : ""}</label>
                        <input
                          id={`spec-template-${field.key}`}
                          type="text"
                          value={formData.specs.find(s => s.key === `__template_${field.key}`)?.value || ""}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              specs: prev.specs.map((s) =>
                                s.key === `__template_${field.key}` ? { ...s, value: e.target.value } : s
                              ),
                            }))
                          }
                          className="w-full bg-neutral-950 border border-neutral-700 rounded px-2 py-1.5 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                          placeholder={field.type === "number" ? "عدد" : field.type === "boolean" ? "بله/خیر" : "متن"}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-neutral-50">مشخصات سفارشی</h3>
                <button
                  type="button"
                  onClick={addSpec}
                  className="px-3 py-1.5 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-300 hover:bg-neutral-700 text-sm flex items-center gap-1"
                >
                  <Plus size={16} /> افزودن فیلد
                </button>
              </div>

              {formData.specs.filter((s) => !s.key.startsWith("__template_")).length === 0 ? (
                <EmptyState
                  title="مشخصه سفارشی اضافه نشده است"
                  hint="برای افزودن کلید/مقدار دلخواه، دکمه «افزودن فیلد» را بزنید"
                />
              ) : (
                <div className="space-y-3">
                  {formData.specs
                    .filter((s) => !s.key.startsWith("__template_"))
                    .map((spec, index) => (
                      <div key={index} className="bg-neutral-900 border border-neutral-800 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                        <input
                          aria-label={`کلید مشخصه ${index + 1}`}
                          type="text"
                          placeholder="کلید (مثال: weight)"
                          value={spec.key}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              specs: prev.specs.map((s, i) =>
                                i === index ? { ...s, key: e.target.value } : s
                              ),
                            }))
                          }
                          className="bg-neutral-950 border border-neutral-700 rounded px-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                          maxLength={64}
                        />
                        <input
                          aria-label={`برچسب مشخصه ${index + 1}`}
                          type="text"
                          placeholder="برچسب (مثال: وزن)"
                          value={spec.label}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              specs: prev.specs.map((s, i) =>
                                i === index ? { ...s, label: e.target.value } : s
                              ),
                            }))
                          }
                          className="bg-neutral-950 border border-neutral-700 rounded px-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                          maxLength={120}
                        />
                        <input
                          aria-label={`مقدار مشخصه ${index + 1}`}
                          type="text"
                          placeholder="مقدار"
                          value={spec.value}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              specs: prev.specs.map((s, i) =>
                                i === index ? { ...s, value: e.target.value } : s
                              ),
                            }))
                          }
                          className="bg-neutral-950 border border-neutral-700 rounded px-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                          maxLength={500}
                        />
                        <input
                          aria-label={`واحد مشخصه ${index + 1}`}
                          type="text"
                          placeholder="واحد (اختیاری)"
                          value={spec.unit}
                          onChange={(e) =>
                            setFormData((prev) => ({
                              ...prev,
                              specs: prev.specs.map((s, i) =>
                                i === index ? { ...s, unit: e.target.value } : s
                              ),
                            }))
                          }
                          className="bg-neutral-950 border border-neutral-700 rounded px-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                          maxLength={32}
                        />
                        <button
                          type="button"
                          onClick={() => removeSpec(index)}
                          className="p-2 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-red-900/20 transition-colors"
                          title="حذف"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* ---- DISPLAY SETTINGS ---- */}
          {activeTab === "display" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <Toggle
                  checked={formData.isFeatured}
                  onChange={(checked) => updateField("isFeatured", checked)}
                  label="محصول ویژه (Featured)"
                />
                <Toggle
                  checked={formData.isNew}
                  onChange={(checked) => updateField("isNew", checked)}
                  label="محصول جدید (New)"
                />
                <Toggle
                  checked={formData.showOnHome}
                  onChange={(checked) => updateField("showOnHome", checked)}
                  label="نمایش در صفحه اصلی"
                />
                <Toggle
                  checked={formData.isRecommended}
                  onChange={(checked) => updateField("isRecommended", checked)}
                  label="پیشنهاد شده"
                />
                <div>
                  <label htmlFor="product-custom-badge" className="block text-sm font-medium text-neutral-300 mb-1">برچسب سفارشی</label>
                  <input
                    id="product-custom-badge"
                    type="text"
                    value={formData.customBadge}
                    onChange={(e) => updateField("customBadge", e.target.value)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                    placeholder="مثال: پرفروش‌ترین"
                    maxLength={60}
                  />
                </div>
                <div>
                  <label htmlFor="product-sort-order" className="block text-sm font-medium text-neutral-300 mb-1">ترتیب نمایش</label>
                  <input
                    id="product-sort-order"
                    type="text"
                    inputMode="numeric"
                    value={formData.sortOrder}
                    onChange={(e) => updateField("sortOrder", parseNumericInput(e.target.value) ?? 0)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 focus:outline-none focus:border-yellow-400"
                  />
                </div>
              </div>

              <div className="border-t border-neutral-800 pt-6">
                <h3 className="text-lg font-bold text-neutral-50 mb-4">تنظیمات تماس و استعلام</h3>
                <Toggle
                  checked={formData.contactSettings.customInquiry}
                  onChange={(checked) => updateNestedField("contactSettings", "customInquiry", checked)}
                  label="فعال کردن استعلام سفارشی برای این محصول"
                />
                <div className="mt-4">
                  <label htmlFor="product-default-message" className="block text-sm font-medium text-neutral-300 mb-1">پیام پیش‌فرض استعلام</label>
                  <textarea
                    id="product-default-message"
                    value={formData.contactSettings.defaultMessage}
                    onChange={(e) => updateNestedField("contactSettings", "defaultMessage", e.target.value)}
                    rows={3}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                    placeholder="متن پیش‌فرض در فرم استعلام (اختیاری)"
                    maxLength={2000}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ---- SEO ---- */}
          {activeTab === "seo" && (
            <div className="space-y-6">
              <div>
                <label htmlFor="product-seo-title" className="block text-sm font-medium text-neutral-300 mb-1">عنوان سئو (SEO Title)</label>
                <input
                  id="product-seo-title"
                  type="text"
                  value={formData.seo.title}
                  onChange={(e) => updateNestedField("seo", "title", e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                  placeholder="عنوان صفحه در نتایج جستجو (حداکثر ۲۰۰ کاراکتر)"
                  maxLength={200}
                />
              </div>
              <div>
                <label htmlFor="product-seo-description" className="block text-sm font-medium text-neutral-300 mb-1">توضیحات سئو (SEO Description)</label>
                <input
                  id="product-seo-description"
                  type="text"
                  value={formData.seo.description}
                  onChange={(e) => updateNestedField("seo", "description", e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                  placeholder="توضیحات متا در نتایج جستجو (حداکثر ۳۲۰ کاراکتر)"
                  maxLength={320}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Media Picker Modal */}
      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        onSelect={handleMediaSelect}
        multiple={mediaPickerMode === "gallery"}
        title={mediaPickerMode === "gallery" ? "انتخاب تصاویر گالری" : "انتخاب تصویر برای مشخصه"}
      />
    </div>
  );
}