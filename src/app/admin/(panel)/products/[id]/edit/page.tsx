"use client";

/**
 * Product Edit page — `/admin/products/[id]/edit`
 *
 * Same tabbed interface as create, but:
 * - Pre-fills with existing product data
 * - Shows ProductHistory table (read-only) in SEO/History tab
 * - Duplicate button in header
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Image as ImageIcon, Trash2, ChevronUp, ChevronDown, Save, X, Copy } from "lucide-react";

import { toPersianDigits, toEnglishDigits, formatJalaliDate } from "@/lib/persian";
import { mediaUrl } from "@/lib/media";
import { MediaPickerModal } from "@/components/admin/MediaPickerModal";
import { Modal, Toggle, EmptyState } from "@/components/admin/ui";

import type { ProductDetailDto, ProductStatusValue } from "@/services/db/products";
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
    id: string;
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
  status: "DRAFT",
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

/**
 * Canonical snapshot for dirty tracking. Mirrors the save payload's
 * normalizations (trimming, empty-string -> null, dropping empty spec
 * rows) and ignores client-only state (image temp ids), so programmatic
 * updates — e.g. category spec-template rows injected after load, whose
 * keys gain a `__template_` prefix and move to the front — never mark
 * the form dirty on their own.
 */
function canonicalSnapshot(data: FormData): string {
  return JSON.stringify({
    name: data.name.trim(),
    slug: data.slug.trim(),
    sku: data.sku.trim(),
    categoryId: data.categoryId,
    brandId: data.brandId || null,
    shortDescription: data.shortDescription.trim() || null,
    fullDescription: data.fullDescription.trim() || null,
    tags: data.tags,
    status: data.status,
    price: data.price,
    compareAtPrice: data.compareAtPrice,
    showPrice: data.showPrice,
    pricingStatus: data.pricingStatus,
    stock: data.stock,
    lowStockThreshold: data.lowStockThreshold,
    isAvailable: data.isAvailable,
    images: data.images.map((img) => ({
      fileId: img.fileId,
      storageProvider: img.storageProvider,
      altText: img.altText,
      isPrimary: img.isPrimary,
      sortOrder: img.sortOrder,
    })),
    specs: data.specs
      .filter((spec) => spec.key && spec.label && spec.value)
      .map((spec) => ({
        key: spec.key.replace(/^__template_/, ""),
        label: spec.label,
        value: spec.value,
        unit: spec.unit ?? "",
      }))
      .sort((a, b) => a.key.localeCompare(b.key)),
    isFeatured: data.isFeatured,
    isNew: data.isNew,
    showOnHome: data.showOnHome,
    isRecommended: data.isRecommended,
    customBadge: data.customBadge.trim() || null,
    sortOrder: data.sortOrder,
    contactSettings: data.contactSettings,
    seo: { title: data.seo.title, description: data.seo.description },
  });
}

const TABS = [
  { id: "basic", label: "اطلاعات پایه", icon: null },
  { id: "pricing", label: "قیمت و موجودی", icon: null },
  { id: "gallery", label: "گالری تصاویر", icon: ImageIcon },
  { id: "specs", label: "مشخصات فنی", icon: null },
  { id: "display", label: "تنظیمات نمایش", icon: null },
  { id: "seo", label: "سئو و تاریخچه", icon: null },
] as const;

type TabId = typeof TABS[number]["id"];

interface ProductIdParams {
  params: Promise<{ id: string }>;
}

export default function EditProductPage({ params }: ProductIdParams) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabId>("basic");
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [baseline, setBaseline] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const [categories, setCategories] = useState<CategoryFlat[]>([]);
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [categorySpecTemplate, setCategorySpecTemplate] = useState<SpecField[]>([]);
  const [productHistory, setProductHistory] = useState<ProductDetailDto["history"]>([]);

  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [mediaPickerMode, setMediaPickerMode] = useState<"gallery" | "spec">("gallery");
  const [specImageIndex] = useState<number | null>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [duplicating, setDuplicating] = useState(false);

  const productIdRef = useRef<string>("");

  const loadProduct = useCallback(async () => {
    const id = (await params).id;
    productIdRef.current = id;
    try {
      const response = await fetch(`/api/admin/products/${id}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "بارگذاری محصول ناموفق بود");
      const product: ProductDetailDto = data.item;

      // Transform images to include id
      const images = product.images.map((img) => ({
        id: img.id,
        fileId: img.fileId,
        storageProvider: img.storageProvider,
        altText: img.altText ?? "",
        isPrimary: img.isPrimary,
        sortOrder: img.sortOrder,
      }));

      const nextFormData: FormData = {
        name: product.name,
        slug: product.slug,
        sku: product.sku,
        categoryId: product.categoryId,
        brandId: product.brandId ?? "",
        shortDescription: product.shortDescription ?? "",
        fullDescription: product.fullDescription ?? "",
        tags: product.tags,
        status: product.status,
        price: product.price,
        compareAtPrice: product.compareAtPrice,
        showPrice: product.showPrice,
        pricingStatus: product.pricingStatus,
        stock: product.stock,
        lowStockThreshold: product.lowStockThreshold,
        isAvailable: product.isAvailable,
        images,
        specs: product.specs,
        isFeatured: product.isFeatured,
        isNew: product.isNew,
        showOnHome: product.showOnHome,
        isRecommended: product.isRecommended,
        customBadge: product.customBadge ?? "",
        sortOrder: product.sortOrder,
        contactSettings: product.contactSettings,
        seo: {
          title: product.seo?.title ?? "",
          description: product.seo?.description ?? "",
        },
      };
      setFormData(nextFormData);
      setBaseline(canonicalSnapshot(nextFormData));
      setProductHistory(product.history);
      return true;
    } catch (err) {
      alert(err instanceof Error ? err.message : "بارگذاری محصول ناموفق بود");
      router.push("/admin/products");
      return false;
    }
  }, [params, router]);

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
      const [productOk] = await Promise.all([loadProduct(), loadFilters()]);
      // Reveal the form only once real data (and the category/brand
      // options it references) is in place — never a blank editable form.
      if (productOk) setLoaded(true);
    })();
  }, [loadProduct]);

  // Load category spec template when category changes
  useEffect(() => {
    if (!formData.categoryId) {
      ;(async () => {
        setCategorySpecTemplate([]);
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
        id: `temp_${Date.now()}_${index}`,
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
    const trimmed = tag.trim();
    if (!trimmed) return;
    setFormData((prev) => {
      if (prev.tags.includes(trimmed)) return prev;
      return { ...prev, tags: [...prev.tags, trimmed].slice(0, 30) };
    });
  }

  function removeTag(tag: string) {
    setFormData((prev) => ({ ...prev, tags: prev.tags.filter((t) => t !== tag) }));
  }

  function handleTagKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag((e.target as HTMLInputElement).value);
      (e.target as HTMLInputElement).value = "";
    }
  }

  function addSpec() {
    setFormData((prev) => ({
      ...prev,
      specs: [
        ...prev.specs,
        // The technical `key` input was removed from the UI: generate a
        // unique, stable key per row (never collides with `__template_`).
        {
          key: `spec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          label: "",
          value: "",
          unit: "",
        },
      ],
    }));
  }

  function removeSpec(index: number) {
    setFormData((prev) => ({
      ...prev,
      specs: prev.specs.filter((_, i) => i !== index),
    }));
  }

  const isDirty = loaded && baseline !== null && canonicalSnapshot(formData) !== baseline;

  async function saveProduct() {
    if (!loaded || !isDirty || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      if (!formData.name.trim()) throw new Error("نام محصول الزامی است");
      if (!formData.sku.trim()) throw new Error("کد کالا (SKU) الزامی است");
      if (!formData.categoryId) throw new Error("دسته‌بندی الزامی است");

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
        images: formData.images.map((img) => ({
          fileId: img.fileId,
          storageProvider: img.storageProvider,
          altText: img.altText,
          isPrimary: img.isPrimary,
          sortOrder: img.sortOrder,
        })),
        isFeatured: formData.isFeatured,
        isNew: formData.isNew,
        showOnHome: formData.showOnHome,
        isRecommended: formData.isRecommended,
        customBadge: formData.customBadge.trim() || null,
        sortOrder: formData.sortOrder,
        contactSettings: formData.contactSettings,
        seo: formData.seo.title || formData.seo.description ? formData.seo : undefined,
      };

      const response = await fetch(`/api/admin/products/${productIdRef.current}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "بروزرسانی محصول ناموفق بود");

      setBaseline(canonicalSnapshot(formData));
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "بروزرسانی محصول ناموفق بود");
    } finally {
      setSaving(false);
    }
  }

  async function duplicateProduct() {
    setDuplicating(true);
    try {
      const response = await fetch(`/api/admin/products/${productIdRef.current}/duplicate`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "کپی محصول ناموفق بود");
      router.push(`/admin/products/${data.item.id}/edit`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "کپی محصول ناموفق بود");
    } finally {
      setDuplicating(false);
    }
  }

  function openDeleteModal() {
    setDeleteModalOpen(true);
  }

  async function confirmDelete() {
    setDeleting(true);
    try {
      const response = await fetch(`/api/admin/products/${productIdRef.current}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "حذف محصول ناموفق بود");
      router.push("/admin/products");
    } catch (err) {
      alert(err instanceof Error ? err.message : "حذف محصول ناموفق بود");
    } finally {
      setDeleting(false);
    }
  }

  function statusLabel(status: ProductStatusValue): string {
    switch (status) {
      case "DRAFT": return "پیش‌نویس";
      case "PUBLISHED": return "منتشر شده";
      case "ARCHIVED": return "بایگانی";
      default: return status;
    }
  }

  if (!loaded) {
    return (
      <div className="space-y-6" aria-busy="true" role="status">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">ویرایش محصول</h1>
          <p className="mt-1 text-neutral-400">در حال بارگذاری محصول…</p>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 space-y-4 animate-pulse" aria-hidden="true">
          <div className="h-10 rounded-lg bg-neutral-800" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="h-10 rounded-lg bg-neutral-800" />
            <div className="h-10 rounded-lg bg-neutral-800" />
            <div className="h-10 rounded-lg bg-neutral-800" />
            <div className="h-10 rounded-lg bg-neutral-800" />
          </div>
          <div className="h-32 rounded-lg bg-neutral-800" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">ویرایش محصول</h1>
          <p className="mt-1 text-neutral-400">SKU: {formData.sku} | {statusLabel(formData.status)}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={duplicateProduct}
            disabled={!loaded || duplicating || saving}
            className="px-4 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-300 hover:bg-neutral-700 text-sm flex items-center gap-2 disabled:opacity-50"
          >
            <Copy size={18} /> کپی
          </button>
          <button
            type="button"
            onClick={openDeleteModal}
            disabled={!loaded || saving}
            className="px-4 py-2 rounded-lg bg-red-900/30 border border-red-900/50 text-red-300 hover:bg-red-900/50 text-sm flex items-center gap-2 disabled:opacity-50"
          >
            <Trash2 size={18} /> حذف
          </button>
          <button
            type="button"
            onClick={saveProduct}
            disabled={!loaded || saving || !isDirty}
            title={!isDirty ? "تغییری برای ذخیره وجود ندارد" : undefined}
            className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm flex items-center gap-2 disabled:opacity-50"
          >
            <Save size={18} /> {saving ? "در حال ذخیره..." : "ذخیره تغییرات"}
          </button>
        </div>
      </div>

      {saveSuccess && (
        <div className="p-3 rounded-lg bg-green-900/20 border border-green-800 text-green-400 text-sm">
          تغییرات با موفقیت ذخیره شد.
        </div>
      )}

      {saveError && (
        <div className="p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
          {saveError}
        </div>
      )}

      {/* Tab Navigation */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden">
        <div className="border-b border-neutral-800 overflow-x-auto snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <nav className="flex min-w-max" aria-label="برگه‌های فرم محصول">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`snap-start px-3 sm:px-4 py-3 text-xs sm:text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap ${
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
                    maxLength={200}
                  />
                </div>
                <div>
                  <label htmlFor="product-slug" className="block text-sm font-medium text-neutral-300 mb-1">اسلاگ</label>
                  <input
                    id="product-slug"
                    type="text"
                    dir="ltr"
                    value={formData.slug}
                    onChange={(e) => updateField("slug", e.target.value)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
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
                    <option value="PUBLISHED">منتشر شده</option>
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
                  maxLength={500}
                />
              </div>

              <div>
                <label htmlFor="product-full-description" className="block text-sm font-medium text-neutral-300 mb-1">توضیح کامل</label>
                <p className="text-xs text-neutral-500 mb-1.5">قالب‌بندی مارک‌داون پشتیبانی می‌شود؛ مثلاً ## تیتر و **متن پررنگ**</p>
                <textarea
                  id="product-full-description"
                  value={formData.fullDescription}
                  onChange={(e) => updateField("fullDescription", e.target.value)}
                  rows={6}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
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
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
                <input
                  id="product-tags"
                  type="text"
                  onKeyDown={handleTagKeyDown}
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
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.price ?? ""}
                    onChange={(e) => updateField("price", e.target.value ? parseInt(toEnglishDigits(e.target.value), 10) : null)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                  />
                </div>
                <div>
                  <label htmlFor="product-compare-at-price" className="block text-sm font-medium text-neutral-300 mb-1">قیمت مقایسه (تومان)</label>
                  <input
                    id="product-compare-at-price"
                    type="number"
                    min="0"
                    step="1000"
                    value={formData.compareAtPrice ?? ""}
                    onChange={(e) => updateField("compareAtPrice", e.target.value ? parseInt(toEnglishDigits(e.target.value), 10) : null)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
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
                    type="number"
                    min="0"
                    value={formData.stock}
                    onChange={(e) => updateField("stock", parseInt(e.target.value, 10) || 0)}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 focus:outline-none focus:border-yellow-400"
                  />
                </div>
                <div>
                  <label htmlFor="product-low-stock-threshold" className="block text-sm font-medium text-neutral-300 mb-1">آستانه موجودی کم</label>
                  <input
                    id="product-low-stock-threshold"
                    type="number"
                    min="0"
                    value={formData.lowStockThreshold}
                    onChange={(e) => updateField("lowStockThreshold", parseInt(e.target.value, 10) || 5)}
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
                      key={image.id}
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
                          placeholder="متن جایگزین تصویر"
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
                  hint="برای افزودن ویژگی و مقدار دلخواه، دکمه «افزودن فیلد» را بزنید"
                />
              ) : (
                <div className="space-y-3">
                  {formData.specs
                    .filter((s) => !s.key.startsWith("__template_"))
                    .map((spec, index) => (
                      <div key={index} className="bg-neutral-900 border border-neutral-800 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
                        <input
                          aria-label={`ویژگی مشخصه ${index + 1}`}
                          type="text"
                          placeholder="ویژگی (مثال: وزن)"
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
                    maxLength={60}
                  />
                </div>
                <div>
                  <label htmlFor="product-sort-order" className="block text-sm font-medium text-neutral-300 mb-1">ترتیب نمایش</label>
                  <input
                    id="product-sort-order"
                    type="number"
                    min="0"
                    value={formData.sortOrder}
                    onChange={(e) => updateField("sortOrder", parseInt(e.target.value, 10) || 0)}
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
                    maxLength={2000}
                  />
                </div>
              </div>
            </div>
          )}

          {/* ---- SEO & HISTORY ---- */}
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
                  maxLength={320}
                />
              </div>

              <div className="border-t border-neutral-800 pt-6">
                <h3 className="text-lg font-bold text-neutral-50 mb-4">تاریخچه تغییرات محصول</h3>
                {productHistory.length === 0 ? (
                  <EmptyState
                    title="تغییری ثبت نشده است"
                    hint="تاریخچه تغییرات قیمت، موجودی و توضیحات در اینجا نمایش داده می‌شود"
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="admin-scroll-table w-full text-right">
                      <thead>
                        <tr className="border-b border-neutral-800">
                          <th className="py-2 px-3 text-sm font-medium text-neutral-400">تاریخ</th>
                          <th className="py-2 px-3 text-sm font-medium text-neutral-400">فیلد</th>
                          <th className="py-2 px-3 text-sm font-medium text-neutral-400">مقدار قبلی</th>
                          <th className="py-2 px-3 text-sm font-medium text-neutral-400">مقدار جدید</th>
                          <th className="py-2 px-3 text-sm font-medium text-neutral-400">توسط</th>
                        </tr>
                      </thead>
                      <tbody>
                        {productHistory.map((entry) => (
                          <tr key={entry.id} className="border-b border-neutral-800">
                            <td className="py-2 px-3 text-sm text-neutral-400 font-mono">
                              {formatJalaliDate(entry.createdAt, true)}
                            </td>
                            <td className="py-2 px-3 text-sm text-neutral-300 font-medium">{{ name: "نام", price: "قیمت", stock: "موجودی", fullDescription: "توضیحات کامل", shortDescription: "توضیحات کوتاه", status: "وضعیت", slug: "آدرس" }[entry.field] ?? entry.field}</td>
                            <td className="py-2 px-3 text-sm text-neutral-500 max-w-[200px] truncate">
                              {entry.oldValue !== null && entry.oldValue !== undefined ? String(entry.oldValue) : "—"}
                            </td>
                            <td className="py-2 px-3 text-sm text-neutral-300 max-w-[200px] truncate">
                              {entry.newValue !== null && entry.newValue !== undefined ? String(entry.newValue) : "—"}
                            </td>
                            <td className="py-2 px-3 text-sm text-neutral-400">
                              <span className="font-medium">{entry.adminUsername}</span>
                              <span className="text-xs text-neutral-500 ml-1">({entry.adminRole})</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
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
        imageStudio={mediaPickerMode === "gallery"}
        title={mediaPickerMode === "gallery" ? "انتخاب تصاویر گالری" : "انتخاب تصویر برای مشخصه"}
      />

      {/* Delete Confirmation Modal */}
      <Modal
        open={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="حذف محصول"
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteModalOpen(false)}
              disabled={deleting}
              className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 text-sm disabled:opacity-50"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={confirmDelete}
              disabled={deleting}
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold text-sm disabled:opacity-50"
            >
              {deleting ? "در حال حذف..." : "تایید حذف"}
            </button>
          </>
        }
      >
        <p className="text-sm text-neutral-300">آیا از حذف این محصول اطمینان دارید؟ این عمل قابل بازگشت است (سطل زباله).</p>
      </Modal>
    </div>
  );
}