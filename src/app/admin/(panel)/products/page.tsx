"use client";

/**
 * Products List page — `/admin/products`
 *
 * Features:
 * - Search bar (Persian normalized)
 * - Filters: category, brand, status, stock status, availability
 * - Bulk selection bar (publish, draft, trash)
 * - Table with thumbnail, SKU, price in Toman, stock badge, status badge
 * - Quick duplicate & edit/delete actions
 * - Pagination
 * - Trash view toggle
 */
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Search, Plus, Edit, Trash2, Copy, RefreshCw } from "lucide-react";

import { formatToman, toPersianDigits } from "@/lib/persian";
import { mediaUrl } from "@/lib/media";
import { ConfirmDialog, Toggle, Badge, EmptyState, Pagination } from "@/components/admin/ui";
import type { BadgeTone } from "@/components/admin/ui";

import type { ProductListItem, ProductStatusValue } from "@/services/db/products";
import type { CategoryFlat } from "@/services/db/categories";

interface ListResponse {
  items: ProductListItem[];
  total: number;
  page: number;
  totalPages: number;
}

const PAGE_SIZE = 20;

type ProductSort = "newest" | "oldest" | "priceAsc" | "priceDesc" | "nameAsc" | "stockAsc";

const STATUS_BADGES: Record<ProductStatusValue, BadgeTone> = {
  DRAFT: "gray",
  PUBLISHED: "green",
  ARCHIVED: "purple",
};

function ProductsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [searchInput, setSearchInput] = useState(searchParams.get("search") ?? "");
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [brandId, setBrandId] = useState("");
  // Default to "" (همه وضعیت‌ها): the admin list must show EVERY non-deleted
  // product — DRAFT included — so a newly created product always appears.
  const [status, setStatus] = useState<ProductStatusValue | "">("");
  const [isAvailable, setIsAvailable] = useState<boolean | "">("");
  const [stock, setStock] = useState<"in" | "out" | "low" | "">("");
  const [sort, setSort] = useState<ProductSort>("newest");
  const [page, setPage] = useState(1);
  const [onlyDeleted, setOnlyDeleted] = useState(false);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [categories, setCategories] = useState<CategoryFlat[]>([]);
  const [brands, setBrands] = useState<Array<{ id: string; name: string; slug: string; productCount: number }>>([]);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<"publish" | "draft" | "archive" | "trash" | "restore">("publish");
  const [bulkLoading, setBulkLoading] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [duplicateModalOpen, setDuplicateModalOpen] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (search) params.set("search", search);
      if (categoryId) params.set("categoryId", categoryId);
      if (brandId) params.set("brandId", brandId);
      if (status) params.set("status", status);
      if (isAvailable !== "") params.set("isAvailable", String(isAvailable));
      if (stock) params.set("stock", stock);
      params.set("sort", sort);
      if (onlyDeleted) params.set("onlyDeleted", "true");

      const response = await fetch(`/api/admin/products?${params.toString()}`, {
        cache: "no-store",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "بارگذاری محصولات ناموفق بود");
      setData(payload as ListResponse);
      // Clear selection on page change/filter change
      setSelectedIds(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setLoading(false);
    }
  }, [page, search, categoryId, brandId, status, isAvailable, stock, sort, onlyDeleted]);

  const loadFilters = useCallback(async () => {
    try {
      const [cats, brandsRes] = await Promise.all([
        fetch("/api/admin/categories?flat=true&includeInactive=false", { cache: "no-store" }).then(r => r.json()),
        fetch("/api/admin/brands?flat=true", { cache: "no-store" }).then(r => r.json()),
      ]);
      if (cats.items) setCategories(cats.items);
      if (brandsRes.items) setBrands(brandsRes.items);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    ;(async () => {
      await loadProducts();
    })();
  }, [loadProducts]);

  useEffect(() => {
    ;(async () => {
      await loadFilters();
    })();
  }, [loadFilters]);

  // Debounced search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const patchProduct = async (id: string, body: Record<string, unknown>) => {
    await fetch(`/api/admin/products/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    loadProducts();
  };
  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (!data) return;
    if (selectedIds.size === data.items.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(data.items.map((item) => item.id)));
    }
  }

  async function bulkActionHandler() {
    if (selectedIds.size === 0) return;
    setBulkLoading(true);
    try {
      const response = await fetch("/api/admin/products/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds), action: bulkAction }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "عملیات انبوه ناموفق بود");
      setSelectedIds(new Set());
      await loadProducts();
    } catch (err) {
      alert(err instanceof Error ? err.message : "عملیات انبوه ناموفق بود");
    } finally {
      setBulkLoading(false);
    }
  }

  function openDeleteModal(id: string) {
    setDeletingId(id);
    setDeleteModalOpen(true);
  }

  async function confirmDelete() {
    if (!deletingId) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/admin/products/${deletingId}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "حذف محصول ناموفق بود");
      setDeleteModalOpen(false);
      setDeletingId(null);
      await loadProducts();
    } catch (err) {
      alert(err instanceof Error ? err.message : "حذف محصول ناموفق بود");
    } finally {
      setDeleting(false);
    }
  }

  function openDuplicateModal(id: string) {
    setDuplicatingId(id);
    setDuplicateModalOpen(true);
  }

  async function confirmDuplicate() {
    if (!duplicatingId) return;
    setDuplicating(true);
    try {
      const response = await fetch(`/api/admin/products/${duplicatingId}/duplicate`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "کپی محصول ناموفق بود");
      setDuplicateModalOpen(false);
      setDuplicatingId(null);
      await loadProducts();
    } catch (err) {
      alert(err instanceof Error ? err.message : "کپی محصول ناموفق بود");
    } finally {
      setDuplicating(false);
    }
  }

  const items = data?.items ?? [];

  // Status label in Persian
  function statusLabel(status: ProductStatusValue): string {
    switch (status) {
      case "DRAFT": return "پیش‌نویس";
      case "PUBLISHED": return "منتشر شده";
      case "ARCHIVED": return "بایگانی";
      default: return status;
    }
  }

  function stockBadge(stock: number, lowThreshold: number): { label: string; tone: BadgeTone } {
    if (stock === 0) return { label: "ناموجود", tone: "red" };
    if (stock <= lowThreshold) return { label: `کم (${toPersianDigits(stock)})`, tone: "yellow" };
    return { label: `موجود (${toPersianDigits(stock)})`, tone: "green" };
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">مدیریت محصولات</h1>
          <p className="mt-1 text-neutral-400">مدیریت سریع قیمت، موجودی و وضعیت نمایش محصولات</p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/admin/products/new")}
          className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm flex items-center gap-2"
        >
          <Plus size={18} /> افزودن محصول
        </button>
      </div>

      {/* Quick status tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { label: "همه", active: !status && !onlyDeleted && stock !== "out", onClick: () => { setStatus(""); setOnlyDeleted(false); setStock(""); setPage(1); } },
          { label: "منتشرشده", active: status === "PUBLISHED" && !onlyDeleted, onClick: () => { setStatus("PUBLISHED"); setStock(""); setOnlyDeleted(false); setPage(1); } },
          { label: "پیش‌نویس", active: status === "DRAFT" && !onlyDeleted, onClick: () => { setStatus("DRAFT"); setStock(""); setOnlyDeleted(false); setPage(1); } },
          { label: "ناموجود", active: stock === "out" && !onlyDeleted, onClick: () => { setStock("out"); setStatus(""); setOnlyDeleted(false); setPage(1); } },
          { label: "سطل زباله", active: onlyDeleted, onClick: () => { setOnlyDeleted(true); setPage(1); } },
        ].map((tab) => (
          <button key={tab.label} type="button" onClick={tab.onClick} className={`shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${tab.active ? "border-yellow-400 bg-yellow-400 text-neutral-950" : "border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-yellow-400/60"}`}>{tab.label}</button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-4 w-full max-w-full overflow-hidden">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[250px] max-w-full">
            <Search
              size={16}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500"
            />
            <input
              aria-label="جستجوی نام محصول، برند یا کد کالا"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="جستجوی نام محصول، برند یا کد کالا..."
              className="w-full max-w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <select
            aria-label="دسته‌بندی"
            value={categoryId}
            onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}
            className="flex-1 min-w-[180px] max-w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
          >
            <option value="">همه دسته‌بندی‌ها</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name} ({toPersianDigits(c.productCount)})</option>)}
          </select>
          <select
            aria-label="برند"
            value={brandId}
            onChange={(e) => { setBrandId(e.target.value); setPage(1); }}
            className="flex-1 min-w-[180px] max-w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
          >
            <option value="">همه برندها</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name} ({toPersianDigits(b.productCount)})</option>)}
          </select>
          <select
            aria-label="وضعیت"
            value={status}
            onChange={(e) => { setStatus(e.target.value as ProductStatusValue | ""); setPage(1); }}
            className="flex-1 min-w-[140px] max-w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
          >
            <option value="">همه وضعیت‌ها</option>
            <option value="DRAFT">پیش‌نویس</option>
            <option value="PUBLISHED">منتشر شده</option>
            <option value="ARCHIVED">بایگانی</option>
          </select>
          <select
            aria-label="موجودی"
            value={stock}
            onChange={(e) => { setStock(e.target.value as "in" | "out" | "low" | ""); setPage(1); }}
            className="flex-1 min-w-[140px] max-w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
          >
            <option value="">موجودی</option>
            <option value="in">موجود</option>
            <option value="out">ناموجود</option>
            <option value="low">کم</option>
          </select>
          <select
            aria-label="نمایش قیمت"
            value={String(isAvailable)}
            onChange={(e) => { setIsAvailable(e.target.value === "true" ? true : e.target.value === "false" ? false : ""); setPage(1); }}
            className="flex-1 min-w-[140px] max-w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
          >
            <option value="">نمایش قیمت</option>
            <option value="true">قابل مشاهده</option>
            <option value="false">مخفی</option>
          </select>
          <select
            aria-label="مرتب‌سازی"
            value={sort}
            onChange={(e) => setSort(e.target.value as ProductSort)}
            className="flex-1 min-w-[140px] max-w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
          >
            <option value="newest">جدیدترین</option>
            <option value="oldest">قدیمی‌ترین</option>
            <option value="priceAsc">قیمت ↑</option>
            <option value="priceDesc">قیمت ↓</option>
            <option value="nameAsc">نام ↑</option>
            <option value="stockAsc">موجودی ↑</option>
          </select>
          <Toggle
            checked={onlyDeleted}
            onChange={setOnlyDeleted}
            label="سطل زباله"
            ariaLabel="نمایش محصولات حذف‌شده"
          />
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.size > 0 && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-4 border-t border-neutral-800">
            <span className="text-sm text-neutral-300">
              {toPersianDigits(selectedIds.size)} انتخاب‌شده
            </span>
            <div className="flex items-center gap-2">
              <select
                aria-label="عملیات انبوه"
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value as typeof bulkAction)}
                className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
              >
                <option value="publish">انتشار</option>
                <option value="draft">پیش‌نویس</option>
                <option value="archive">بایگانی</option>
                <option value="trash">انتقال به سطل زباله</option>
                {onlyDeleted && <option value="restore">بازیابی</option>}
              </select>
              <button
                type="button"
                onClick={bulkActionHandler}
                disabled={bulkLoading}
                className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm disabled:opacity-50"
              >
                {bulkLoading ? "در حال پردازش..." : "اجرا"}
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="px-3 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 text-sm"
              >
                لغو انتخاب
              </button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Table */}
      {loading && !data ? (
        <div className="py-10 text-center text-neutral-500 text-sm">در حال بارگذاری...</div>
      ) : items.length === 0 && !loading ? (
        <EmptyState
          title={onlyDeleted ? "محصولی در سطل زباله نیست" : "محصولی یافت نشد"}
          hint={onlyDeleted ? "محصولات حذف‌شده اینجا نمایش داده می‌شوند" : "فیلترها را تغییر دهید یا محصول جدیدی اضافه کنید"}
        />
      ) : (<>
        <p className="text-xs text-neutral-500 mb-2 md:hidden">برای دیدن بقیه ستون‌ها جدول را به کنار بکشید.</p>
        <div className="overflow-x-auto">
          <table className="admin-scroll-table admin-products-table min-w-0 md:min-w-[820px] w-full text-right">
            <thead>
              <tr className="border-b border-neutral-800">
                <th className="hidden md:table-cell py-3 px-4 text-sm font-medium text-neutral-400 w-10 text-center">
                  <input
                    aria-label="انتخاب همه"
                    type="checkbox"
                    checked={selectedIds.size === items.length && items.length > 0}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded border-neutral-700 text-yellow-400 focus:ring-yellow-400"
                  />
                </th>
                <th className="py-3 px-2 md:px-4 text-sm font-medium text-neutral-400">تصویر</th>
                <th className="py-3 px-2 md:px-4 text-sm font-medium text-neutral-400 md:min-w-[160px]">محصول</th>
                <th className="hidden md:table-cell py-3 px-4 text-sm font-medium text-neutral-400 text-center whitespace-nowrap">دسته‌بندی / برند</th>
                <th className="py-3 px-2 md:px-4 text-sm font-medium text-neutral-400 text-center whitespace-nowrap">قیمت</th>
                <th className="hidden md:table-cell py-3 px-4 text-sm font-medium text-neutral-400 text-center whitespace-nowrap">موجودی</th>
                <th className="hidden md:table-cell py-3 px-4 text-sm font-medium text-neutral-400 text-center whitespace-nowrap">وضعیت</th>
                <th className="py-3 px-2 md:px-4 text-sm font-medium text-neutral-400 text-center md:w-[120px] md:min-w-[120px] whitespace-nowrap">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const stockInfo = stockBadge(item.stock, item.lowStockThreshold);
                const primaryImage = item.primaryImage;
                const isSelected = selectedIds.has(item.id);
                return (
                  <tr
                    key={item.id}
                    className={`border-b border-neutral-800 ${isSelected ? "bg-yellow-400/5" : ""} ${item.deletedAt ? "opacity-50" : ""}`}
                  >
                    <td className="hidden md:table-cell py-3 px-4 text-center">
                      <input
                        aria-label={`انتخاب ${item.name}`}
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(item.id)}
                        className="w-4 h-4 rounded border-neutral-700 text-yellow-400 focus:ring-yellow-400"
                      />
                    </td>
                    <td className="py-3 px-2 md:px-4">
                      {primaryImage ? (
                        <img
                          src={mediaUrl(primaryImage.fileId)}
                          alt={primaryImage.altText ?? item.name}
                          className="w-12 h-12 sm:w-16 sm:h-16 object-cover object-top rounded-lg bg-neutral-950"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-lg bg-neutral-950 flex items-center justify-center text-neutral-600">
                          <span className="text-xs">بدون تصویر</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2 md:px-4 md:min-w-[150px]">
                      <p className="font-medium text-neutral-50 break-words md:max-w-[240px]" title={item.name}>
                        {item.name}
                      </p>
                      <p className="hidden md:block text-xs text-neutral-400 font-mono">{item.sku}</p>
                      {/* Mobile-only status badge (stock/status columns hidden) */}
                      <span className="mt-1 inline-flex md:hidden">
                        <Badge tone={!item.isAvailable || item.stock === 0 ? "red" : STATUS_BADGES[item.status]} className="text-[10px]">
                          {!item.isAvailable || item.stock === 0 ? "ناموجود" : statusLabel(item.status)}
                        </Badge>
                      </span>
                    </td>
                    <td className="hidden md:table-cell py-3 px-4 text-center text-sm">
                      <p className="text-neutral-300">{item.categoryName ?? "—"}</p>
                      <p className="text-neutral-400">{item.brandName ?? "—"}</p>
                    </td>
                    <td className="py-3 px-2 md:px-4 text-center text-xs sm:text-sm whitespace-nowrap">
                      <input aria-label="قیمت تومان" inputMode="numeric" defaultValue={item.price ?? ""} key={item.price ?? "none"}
                        onBlur={(e) => { const v = e.target.value.replace(/[^0-9]/g, ""); const n = v ? Number(v) : null; if (n !== item.price) patchProduct(item.id, { price: n }); }}
                        className="w-28 rounded-lg border border-neutral-800 bg-neutral-950 px-2 py-1.5 text-center text-neutral-50 focus:border-yellow-400 focus:outline-none" />
                      <p className="mt-1 text-[11px] text-neutral-500">{item.price !== null ? formatToman(item.price) : "بدون قیمت"}</p>
                      {item.pricingStatus !== "REGULAR" && (
                        <Badge tone="yellow" className="mt-1 inline-block text-xs">
                          {item.pricingStatus}
                        </Badge>
                      )}
                    </td>
                    <td className="py-3 px-2 md:px-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button type="button" aria-label="کم کردن موجودی" onClick={() => patchProduct(item.id, { stock: Math.max(0, item.stock - 1) })} className="h-7 w-7 rounded-lg bg-zinc-800 text-neutral-200 hover:bg-zinc-700">−</button>
                        <span className="min-w-8 font-medium text-neutral-50">{item.stock.toLocaleString("fa-IR")}</span>
                        <button type="button" aria-label="زیاد کردن موجودی" onClick={() => patchProduct(item.id, { stock: item.stock + 1 })} className="h-7 w-7 rounded-lg bg-zinc-800 text-neutral-200 hover:bg-zinc-700">+</button>
                      </div>
                      <Badge tone={stockInfo.tone} className="mt-1 text-xs">{stockInfo.label}</Badge>
                    </td>
                    <td className="hidden md:table-cell py-3 px-4 text-center">
                      <button type="button" onClick={() => patchProduct(item.id, { status: item.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED" })} title="برای تغییر وضعیت کلیک کنید">
                        <Badge tone={STATUS_BADGES[item.status]}>{statusLabel(item.status)}</Badge>
                      </button>
                      {!item.isAvailable && (
                        <Badge tone="red" className="mt-1 inline-block text-xs">قیمت مخفی</Badge>
                      )}
                      {item.isFeatured && (
                        <Badge tone="yellow" className="mt-1 inline-block text-xs">ویژه</Badge>
                      )}
                    </td>
                    <td className="py-3 px-2 md:px-4 text-center md:w-[120px] md:min-w-[120px]">
                      <div className="flex items-center justify-center gap-1">
                        {!item.deletedAt && (
                          <>
                            <button
                              type="button"
                              onClick={() => router.push(`/admin/products/${item.id}/edit`)}
                              className="flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-neutral-200 transition-colors hover:bg-yellow-400 hover:text-neutral-950"
                              title="ویرایش"
                            >
                              <Edit size={14} /> ویرایش
                            </button>
                            <button
                              type="button"
                              onClick={() => openDuplicateModal(item.id)}
                              className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800 transition-colors"
                              title="کپی"
                            >
                              <Copy size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openDeleteModal(item.id)}
                              className="mr-2 border-r border-neutral-800 p-1.5 pr-2.5 rounded-lg text-red-400/80 hover:text-red-300 hover:bg-red-900/20 transition-colors"
                              title="حذف"
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        )}
                        {item.deletedAt && (
                          <button
                            type="button"
                            onClick={() => {
                              fetch(`/api/admin/products/${item.id}/restore`, { method: "POST" }).then(() => loadProducts());
                            }}
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-green-400 hover:bg-green-900/20 transition-colors"
                            title="بازیابی"
                          >
                            <RefreshCw size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div></>
      )}

      <Pagination
        page={data?.page ?? 1}
        totalPages={data?.totalPages ?? 1}
        onChange={setPage}
        total={data?.total}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setDeletingId(null);
        }}
        title="حذف محصول"
        message={<p>آیا از حذف این محصول اطمینان دارید؟ این عمل قابل بازگشت است (سطل زباله).</p>}
        confirmLabel="حذف"
        cancelLabel="انصراف"
        danger={true}
        pending={deleting}
        onConfirm={confirmDelete}
      />

      {/* Duplicate Confirmation Modal */}
      <ConfirmDialog
        open={duplicateModalOpen}
        onClose={() => {
          setDuplicateModalOpen(false);
          setDuplicatingId(null);
        }}
        title="کپی محصول"
        message={<p>یک کپی از این محصول با کد SKU جدید و در حالت پیش‌نویس ایجاد می‌شود. ادامه؟</p>}
        confirmLabel="ایجاد کپی"
        cancelLabel="انصراف"
        danger={false}
        pending={duplicating}
        onConfirm={confirmDuplicate}
      />
    </div>
  );
}
export default function ProductsPage() { return (<Suspense><ProductsPageInner /></Suspense>); }
