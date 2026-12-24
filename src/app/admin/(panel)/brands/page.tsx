"use client";

/**
 * Brands Management page — `/admin/brands`
 *
 * Features:
 * - Table/grid view with logo preview
 * - Name, slug, product count, sort order, active toggle
 * - Create/Edit form with logo (via MediaPickerModal), description, SEO, active toggle
 * - Soft delete with confirmation
 */
import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Search, Image as ImageIcon } from "lucide-react";

import { toPersianDigits, formatJalaliDate } from "@/lib/persian";
import { mediaUrl } from "@/lib/media";
import { MediaPickerModal } from "@/components/admin/MediaPickerModal";
import { ConfirmDialog, Modal, Toggle, Badge, EmptyState, Pagination } from "@/components/admin/ui";

import type { BrandDto } from "@/services/db/brands";

interface ListResponse {
  items: BrandDto[];
  total: number;
  page: number;
  totalPages: number;
}

const PAGE_SIZE = 24;

export default function BrandsPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<BrandDto | null>(null);
  const [formData, setFormData] = useState<{
    name: string;
    slug: string;
    logo: { fileId: string; storageProvider?: string } | null;
    description: string;
    seo: { title: string; description: string };
    sortOrder: number;
    isActive: boolean;
  }>({
    name: "",
    slug: "",
    logo: null,
    description: "",
    seo: { title: "", description: "" },
    sortOrder: 0,
    isActive: true,
  });

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteCount, setDeleteCount] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadBrands = useCallback(async () => {
    // Yield to the event loop before mutating state to avoid
    // react-hooks/set-state-in-effect false positive when called from useEffect.
    await Promise.resolve();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (search) params.set("search", search);
      if (includeDeleted) params.set("includeDeleted", "true");

      const response = await fetch(`/api/admin/brands?${params.toString()}`);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "بارگذاری برندها ناموفق بود");
      setData(payload as ListResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setLoading(false);
    }
  }, [page, search, includeDeleted]);

  useEffect(() => {
    (async () => {
      await Promise.resolve();
      loadBrands();
    })();
  }, [loadBrands]);

  // Debounced search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  function resetForm() {
    setFormData({
      name: "",
      slug: "",
      logo: null,
      description: "",
      seo: { title: "", description: "" },
      sortOrder: 0,
      isActive: true,
    });
  }

  function openCreateModal() {
    resetForm();
    setEditingBrand(null);
    setSaveError(null);
    setModalOpen(true);
  }

  function openEditModal(brand: BrandDto) {
    setEditingBrand(brand);
    setFormData({
      name: brand.name,
      slug: brand.slug,
      logo: brand.logoFileId ? { fileId: brand.logoFileId, storageProvider: brand.storageProvider } : null,
      description: brand.description ?? "",
      seo: {
        title: brand.seo?.title ?? "",
        description: brand.seo?.description ?? "",
      },
      sortOrder: brand.sortOrder,
      isActive: brand.isActive,
    });
    setSaveError(null);
    setModalOpen(true);
  }

  function handleMediaSelect(assets: { fileId: string; storageProvider: string }[]) {
    if (assets.length === 0) return;
    const asset = assets[0];
    setFormData((prev) => ({ ...prev, logo: { fileId: asset.fileId, storageProvider: asset.storageProvider } }));
    setMediaPickerOpen(false);
  }

  async function saveBrand() {
    setSaving(true);
    setSaveError(null);
    try {
      const payload = {
        name: formData.name,
        slug: formData.slug || undefined,
        logo: formData.logo,
        description: formData.description || undefined,
        seo: formData.seo.title || formData.seo.description ? formData.seo : undefined,
        sortOrder: formData.sortOrder,
        isActive: formData.isActive,
      };

      const url = editingBrand ? `/api/admin/brands/${editingBrand.id}` : "/api/admin/brands";
      const method = editingBrand ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "ذخیره برند ناموفق بود");

      setModalOpen(false);
      setEditingBrand(null);
      await loadBrands();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "ذخیره برند ناموفق بود");
    } finally {
      setSaving(false);
    }
  }

  function openDeleteModal(brand: BrandDto) {
    setDeletingId(brand.id);
    setDeleteCount(null);
    setDeleteModalOpen(true);
  }

  async function confirmDelete() {
    if (!deletingId) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/admin/brands/${deletingId}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 409 && data.count) {
          setDeleteCount(data.count);
          return;
        }
        throw new Error(data.error ?? "حذف برند ناموفق بود");
      }
      setDeleteModalOpen(false);
      setDeletingId(null);
      await loadBrands();
    } catch (err) {
      if (deleteCount === null) alert(err instanceof Error ? err.message : "حذف برند ناموفق بود");
    } finally {
      setDeleting(false);
    }
  }

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">مدیریت برندها</h1>
          <p className="mt-1 text-neutral-400">برندهای محصولات و لوگوها</p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm flex items-center gap-2"
        >
          <Plus size={18} /> افزودن برند
        </button>
      </div>

      {/* Search & Filters */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-2 flex-1">
          <div className="relative flex-1 min-w-[250px]">
            <Search
              size={16}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="جستجو در نام، اسلاگ..."
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <Toggle
            checked={includeDeleted}
            onChange={setIncludeDeleted}
            label="نمایش سطل زباله"
            ariaLabel="نمایش برندهای حذف‌شده"
          />
        </div>
        <span className="text-xs text-neutral-500 whitespace-nowrap">
          {`${data ? toPersianDigits(data.total) : "—"} مورد`}
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Grid View */}
      {loading && !data ? (
        <div className="py-10 text-center text-neutral-500 text-sm">در حال بارگذاری...</div>
      ) : items.length === 0 && !loading ? (
        <EmptyState
          title="برندی یافت نشد"
          hint="اولین برند را با دکمه بالا ایجاد کنید"
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map((brand) => (
            <div key={brand.id} className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex flex-col">
              <div className="relative w-full aspect-square rounded-lg bg-neutral-950 overflow-hidden mb-3 flex items-center justify-center">
                {brand.logoFileId ? (
                  <img
                    src={mediaUrl(brand.logoFileId)}
                    alt={brand.name}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-neutral-600 text-center px-4">
                    <ImageIcon size={32} className="mx-auto mb-2" />
                    <p className="text-xs">بدون لوگو</p>
                  </div>
                )}
              </div>
              <div className="flex-1 flex flex-col">
                <h3 className="font-medium text-neutral-50 truncate">{brand.name}</h3>
                <p className="text-xs text-neutral-400 font-mono mt-0.5">{brand.slug}</p>
                <div className="mt-2 flex items-center justify-between text-xs">
                  <Badge tone={brand.isActive ? "green" : "gray"}>
                    {brand.isActive ? "فعال" : "غیرفعال"}
                  </Badge>
                  <span className="text-neutral-500">
                    {toPersianDigits(brand.productCount)} محصول
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-neutral-400">
                  <span>ترتیب: {toPersianDigits(brand.sortOrder)}</span>
                  <span>{formatJalaliDate(brand.createdAt)}</span>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEditModal(brand)}
                  className="flex-1 px-3 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-300 hover:bg-neutral-700 text-sm"
                >
                  ویرایش
                </button>
                <button
                  type="button"
                  onClick={() => openDeleteModal(brand)}
                  className="p-2 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-red-900/20 transition-colors"
                  title="حذف"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Pagination
        page={data?.page ?? 1}
        totalPages={data?.totalPages ?? 1}
        onChange={setPage}
        total={data?.total}
      />

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingBrand(null);
        }}
        title={editingBrand ? "ویرایش برند" : "ایجاد برند جدید"}
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingBrand(null);
              }}
              disabled={saving}
              className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 text-sm disabled:opacity-50"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={saveBrand}
              disabled={saving || !formData.name.trim()}
              className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? "در حال ذخیره..." : editingBrand ? "بروزرسانی" : "ایجاد"}
            </button>
          </>
        }
      >
        {saveError && (
          <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
            {saveError}
          </div>
        )}

        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-1">نام برند <span className="text-red-400">*</span></label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
              placeholder="مثال: سامسونگ"
              maxLength={120}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-1">اسلاگ</label>
            <input
              type="text"
              dir="ltr"
              value={formData.slug}
              onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
              placeholder="خالی بگذارید تا از نام ساخته شود"
              maxLength={200}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-1">لوگو</label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMediaPickerOpen(true)}
                className="px-4 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-300 hover:bg-neutral-700 text-sm"
              >
                {formData.logo ? "تغییر لوگو" : "انتخاب لوگو"}
              </button>
              {formData.logo && (
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, logo: null })}
                  className="p-2 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-red-900/20 transition-colors"
                  title="حذف لوگو"
                >
                  <ImageIcon size={16} strokeWidth={2.5} />
                </button>
              )}
            </div>
            {formData.logo && (
              <div className="mt-2 relative w-24 h-24 rounded-lg overflow-hidden bg-neutral-950">
                <img
                  src={mediaUrl(formData.logo.fileId)}
                  alt=""
                  className="w-full h-full object-contain"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-1">توضیحات</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={3}
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
              placeholder="توضیحات برند (اختیاری)"
              maxLength={4000}
            />
          </div>

          <div className="border-t border-neutral-800 pt-6">
            <h3 className="text-lg font-bold text-neutral-50 mb-4">تنظیمات سئو</h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-1">عنوان سئو</label>
                <input
                  type="text"
                  value={formData.seo.title}
                  onChange={(e) =>
                    setFormData({ ...formData, seo: { ...formData.seo, title: e.target.value } })
                  }
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                  maxLength={200}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-1">توضیحات سئو</label>
                <input
                  type="text"
                  value={formData.seo.description}
                  onChange={(e) =>
                    setFormData({ ...formData, seo: { ...formData.seo, description: e.target.value } })
                  }
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                  maxLength={320}
                />
              </div>
            </div>
          </div>

          <div className="border-t border-neutral-800 pt-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-neutral-300 mb-1">ترتیب نمایش</label>
              <input
                type="number"
                min="0"
                value={formData.sortOrder}
                onChange={(e) => setFormData({ ...formData, sortOrder: parseInt(e.target.value, 10) || 0 })}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <Toggle
                checked={formData.isActive}
                onChange={(checked) => setFormData({ ...formData, isActive: checked })}
                label="برند فعال است"
              />
            </div>
          </div>
        </div>
      </Modal>

      {/* Media Picker Modal */}
      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        onSelect={handleMediaSelect}
        multiple={false}
        title="انتخاب لوگو برند"
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setDeletingId(null);
          setDeleteCount(null);
        }}
        title="حذف برند"
        message={
          <>
            {deleteCount !== null ? (
              <>
                <p className="mb-2">این برند <strong>{toPersianDigits(deleteCount)}</strong> محصول فعال دارد و نمی‌تواند حذف شود.</p>
                <p className="text-sm text-neutral-400">ابتدا محصولات را به برند دیگر منتقل کنید یا آن‌ها را حذف کنید.</p>
              </>
            ) : (
              <p>آیا از حذف این برند اطمینان دارید؟ این عمل قابل بازگشت است (سطل زباله).</p>
            )}
          </>
        }
        confirmLabel="حذف"
        cancelLabel="انصراف"
        danger={true}
        pending={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}