"use client";

/**
 * Media Library page — `/admin/media`
 *
 * Features:
 * - Drag-and-drop multi-file uploader (images max 15 MB, MP4/WebM video max 50 MB)
 * - Grid view using `/api/media/[fileId]` proxy with lazy loading
 * - Search (filename, altText) with Persian normalization
 * - Category filter dropdown
 * - File size/dimensions in Persian digits
 * - Copy URL button
 * - Safe delete with confirmation modal (usage check via 409 response)
 * - Multi-select checkboxes + bulk delete (reference-safe, same 409 rules)
 * - Persian toast feedback (replaces browser `alert()`)
 * - Pagination
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  UploadCloud,
  Copy,
  Trash2,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";

import { formatBytes, formatDimensions, mediaUrl } from "@/lib/media";
import { toPersianDigits } from "@/lib/persian";
import { ConfirmDialog, EmptyState, Pagination, Badge } from "@/components/admin/ui";

interface MediaAsset {
  id: string;
  fileId: string;
  storageProvider: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  altText: string | null;
  category: string | null;
  createdAt: string;
}

interface ListResponse {
  items: MediaAsset[];
  total: number;
  page: number;
  totalPages: number;
  categories: string[];
}

const PAGE_SIZE = 24;
/** Human-friendly label for a media asset: hides UUID/hash filenames. */
function displayFilename(asset: MediaAsset): string {
  const name = asset.filename.trim();
  const base = name.replace(/\.[^.]+$/, "");
  const isGibberish =
    /^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(base) ||
    /^[0-9a-f]{16,}$/i.test(base) ||
    base.length <= 1;
  if (isGibberish) {
    const alt = asset.altText?.trim();
    return alt && alt !== name && alt.length > 1 ? alt : "تصویر بدون نام";
  }
  return base.replace(/[-_]+/g, " ");
}


interface UsageReport {
  total: number;
  references: { module: string; count: number }[];
}

type ToastState = { kind: "success" | "error"; message: string } | null;

export default function MediaPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteUsage, setDeleteUsage] = useState<UsageReport | null>(null);
  const [forceDelete, setForceDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Multi-select + bulk delete
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkUsage, setBulkUsage] = useState<UsageReport | null>(null);
  const [bulkForce, setBulkForce] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Local Persian toast (no toast system exists in the repo yet)
  const [toast, setToast] = useState<ToastState>(null);

  function showToast(kind: "success" | "error", message: string) {
    setToast({ kind, message });
  }

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Debounced search (300 ms) — also resets paging + selection together
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
      setSelected(new Set());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (search) params.set("search", search);
      if (category) params.set("category", category);

      const response = await fetch(`/api/admin/media?${params.toString()}`);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error ?? "بارگذاری فهرست رسانه‌ها ناموفق بود");
      }
      setData(payload as ListResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ناشناخته");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [page, search, category]);

  useEffect(() => {
    ;(async () => {
      await load();
    })();
  }, [load]);

  async function uploadFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploading(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      for (const file of files) formData.append("files", file);
      if (category) formData.append("category", category);

      const response = await fetch("/api/admin/media/upload", {
        method: "POST",
        body: formData,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error ?? "بارگذاری فایل ناموفق بود");
      }

      setUploadError(payload.warning ?? null);
      await load();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "بارگذاری فایل ناموفق بود");
    } finally {
      setUploading(false);
    }
  }

  function openDeleteModal(asset: MediaAsset) {
    setDeletingId(asset.id);
    setForceDelete(false);
    setDeleteUsage(null);
    setDeleteModalOpen(true);
  }

  async function confirmDelete() {
    if (!deletingId) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/admin/media/${deletingId}?force=${forceDelete}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 409 && payload.usage) {
          setDeleteUsage(payload.usage);
          showToast("error", payload.error ?? "این تصویر در حال استفاده است و قابل حذف نیست");
          return; // Keep modal open to show usage
        }
        throw new Error(payload.error ?? "حذف رسانه ناموفق بود");
      }
      setDeleteModalOpen(false);
      setDeletingId(null);
      setDeleteUsage(null);
      setForceDelete(false);
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(deletingId);
        return next;
      });
      showToast(
        "success",
        payload.telegramCleanup?.failed > 0
          ? "رسانه حذف شد؛ حذف کپی تلگرام انجام نشد"
          : "رسانه حذف شد",
      );
      await load();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "حذف رسانه ناموفق بود");
    } finally {
      setDeleting(false);
    }
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    const pageIds = items.map((asset) => asset.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
    setSelected(allSelected ? new Set() : new Set(pageIds));
  }

  function handlePageChange(nextPage: number) {
    setPage(nextPage);
    setSelected(new Set());
  }

  async function confirmBulkDelete() {
    if (selected.size === 0) return;
    setBulkDeleting(true);
    try {
      const response = await fetch("/api/admin/media", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [...selected], force: bulkForce }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 409 && payload.usage) {
          setBulkUsage(payload.usage);
          showToast("error", payload.error ?? "برخی تصاویر در حال استفاده است و قابل حذف نیست");
          return; // Keep modal open to show usage + force option
        }
        throw new Error(payload.error ?? "حذف رسانه‌ها ناموفق بود");
      }
      setBulkModalOpen(false);
      setBulkUsage(null);
      setBulkForce(false);
      setSelected(new Set());
      const deletedCount = Number(payload.deleted ?? 0);
      const notFound = Number(payload.notFound ?? 0);
      showToast(
        "success",
        `${toPersianDigits(deletedCount)} رسانه حذف شد` +
          (notFound > 0 ? ` (${toPersianDigits(notFound)} مورد یافت نشد)` : ""),
      );
      await load();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "حذف رسانه‌ها ناموفق بود");
    } finally {
      setBulkDeleting(false);
    }
  }

  async function copyUrl(fileId: string) {
    const url = `${window.location.origin}${mediaUrl(fileId)}`;
    await navigator.clipboard.writeText(url);
    showToast("success", "لینک کپی شد");
  }

  const items = data?.items ?? [];
  const pageIds = items.map((asset) => asset.id);
  const allSelected = pageIds.length > 0 && pageIds.every((id) => selected.has(id));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-neutral-50">کتابخانه رسانه</h1>
        <p className="mt-1 text-neutral-400">مدیریت تصاویر و فایل‌های آپلودشده</p>
      </div>

      {/* Upload Zone */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          void uploadFiles(event.dataTransfer.files);
        }}
        className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
          dragOver
            ? "border-yellow-400 bg-yellow-400/5"
            : "border-neutral-700 bg-neutral-950"
        }`}
      >
        <UploadCloud size={36} className="mx-auto text-yellow-400 mb-3" />
        <p className="text-sm text-neutral-300">
          فایل‌ها را اینجا رها کنید یا کلیک کنید
        </p>
        <p className="mt-1 text-xs text-neutral-500">
          تصویر حداکثر {toPersianDigits(15)} و ویدیو MP4/WebM حداکثر {toPersianDigits(50)} مگابایت، {toPersianDigits(10)} فایل
        </p>

        <input
          ref={fileInputRef}
          type="file"
          aria-label="انتخاب فایل‌ها"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,video/mp4,video/webm,.mp4,.webm"
          multiple
          className="hidden"
          onChange={(event) => {
            if (event.target.files) void uploadFiles(event.target.files);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="mt-4 px-5 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm disabled:opacity-50"
        >
          {uploading ? "در حال بارگذاری..." : "انتخاب فایل‌ها"}
        </button>

        {uploadError && (
          <div className="mt-3 p-3 rounded-lg bg-yellow-900/20 border border-yellow-700/50 text-yellow-300 text-sm">
            {uploadError}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              size={16}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500"
            />
            <input
              type="search"
              aria-label="جستجو در نام فایل، متن جایگزین..."
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="جستجو در نام فایل، متن جایگزین..."
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <select
            aria-label="دسته‌بندی"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
              setSelected(new Set());
            }}
            className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400 min-w-[180px]"
          >
            <option value="">همه دسته‌ها</option>
            {(data?.categories ?? []).map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <span className="text-xs text-neutral-500 whitespace-nowrap">
          {`${data ? toPersianDigits(data.total) : "—"} مورد`}
        </span>
      </div>

      {/* Multi-select bar */}
      {items.length > 0 && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 cursor-pointer text-sm text-neutral-300 select-none">
            <input
              type="checkbox"
              aria-label="انتخاب همه موارد این صفحه"
              checked={allSelected}
              onChange={toggleSelectAll}
              className="w-4 h-4 rounded border-neutral-600 bg-neutral-950 text-yellow-400 focus:ring-yellow-400"
            />
            انتخاب همه
          </label>
          {selected.size > 0 && (
            <div className="flex items-center gap-3">
              <span className="text-xs text-neutral-400">
                {`${toPersianDigits(selected.size)} مورد انتخاب‌شده`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setBulkUsage(null);
                  setBulkForce(false);
                  setBulkModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-neutral-50 font-semibold text-sm transition-colors"
              >
                <Trash2 size={15} />
                حذف موارد انتخاب‌شده
              </button>
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="px-3 py-2 rounded-lg border border-neutral-700 hover:border-neutral-500 text-neutral-300 text-sm transition-colors"
              >
                لغو انتخاب
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Grid */}
      {loading && !data ? (
        <div className="py-10 text-center text-neutral-500 text-sm">در حال بارگذاری...</div>
      ) : items.length === 0 && !loading ? (
        <EmptyState
          title="رسانه‌ای یافت نشد"
          hint="اولین تصویر را از منطقة بالا آپلود کنید"
        />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {items.map((asset, index) => {
            const dimensions = formatDimensions(asset.width, asset.height);
            const isSelected = selected.has(asset.id);
            return (
              <div
                key={asset.id}
                className={`group relative bg-neutral-900 border rounded-lg overflow-hidden transition-shadow ${
                  isSelected
                    ? "border-yellow-400 ring-1 ring-yellow-400/60"
                    : "border-neutral-800"
                }`}
              >
                <div className="relative bg-neutral-950">
                  <input
                    type="checkbox"
                    aria-label={`انتخاب ${displayFilename(asset)}، مورد ${toPersianDigits(index + 1)} این صفحه`}
                    checked={isSelected}
                    onChange={() => toggleSelect(asset.id)}
                    className="absolute top-2 right-2 z-10 w-4 h-4 rounded border-neutral-600 bg-neutral-950/90 text-yellow-400 focus:ring-yellow-400 cursor-pointer"
                  />
                  {asset.mimeType.startsWith("video/") ? (
                    <video src={mediaUrl(asset.fileId)} controls preload="metadata" className="w-full h-32 object-contain" />
                  ) : (
                    <img
                      src={mediaUrl(asset.fileId)}
                      alt={asset.altText ?? asset.filename}
                      loading="lazy"
                      className="w-full h-32 object-contain"
                    />
                  )}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                    <button
                      type="button"
                      onClick={() => copyUrl(asset.fileId)}
                      className="p-2 rounded-lg bg-neutral-900/80 hover:bg-neutral-800 text-neutral-100 transition-colors"
                      title="کپی لینک"
                      aria-label={`کپی لینک ${displayFilename(asset)}، مورد ${toPersianDigits(index + 1)} این صفحه`}
                    >
                      <Copy size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDeleteModal(asset)}
                      className="p-2 rounded-lg bg-red-900/80 hover:bg-red-800 text-red-300 transition-colors"
                      title="حذف"
                      aria-label={`حذف ${displayFilename(asset)}، مورد ${toPersianDigits(index + 1)} این صفحه`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
                <div className="p-2">
                  <p dir="auto" className="truncate text-xs text-neutral-300" title={asset.filename}>
                    {displayFilename(asset)}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    {formatBytes(asset.sizeBytes)}
                    {dimensions ? ` · ${dimensions}` : ""}
                  </p>
                  {asset.category && (
                    <Badge tone="gray" className="mt-1 inline-block">
                      {asset.category}
                    </Badge>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Pagination
        page={data?.page ?? 1}
        totalPages={data?.totalPages ?? 1}
        onChange={handlePageChange}
        total={data?.total}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setDeletingId(null);
          setDeleteUsage(null);
          setForceDelete(false);
        }}
        title="حذف رسانه"
        message={
          <>
            {deleteUsage ? (
              <>
                <AlertTriangle className="text-yellow-400 mb-2" size={24} />
                <p className="mb-2">
                  این رسانه در <strong>{toPersianDigits(deleteUsage.total)}</strong> مکان استفاده شده است:
                </p>
                <ul className="list-disc list-inside text-sm text-neutral-400 space-y-1 mb-4">
                  {deleteUsage.references.map((ref) => (
                    <li key={ref.module}>
                      {ref.module}: {toPersianDigits(ref.count)}
                    </li>
                  ))}
                </ul>
                <label htmlFor="media-force-delete" className="flex items-center gap-2 cursor-pointer">
                  <input
                    id="media-force-delete"
                    type="checkbox"
                    checked={forceDelete}
                    onChange={(e) => setForceDelete(e.target.checked)}
                    className="w-4 h-4 rounded border-neutral-700 text-yellow-400 focus:ring-yellow-400"
                  />
                  <span className="text-sm text-neutral-300">تایید حذف با علم به مراجع (force)</span>
                </label>
              </>
            ) : (
              <p>آیا از حذف این رسانه اطمینان دارید؟</p>
            )}
          </>
        }
        confirmLabel="حذف"
        cancelLabel="انصراف"
        danger={true}
        pending={deleting}
        onConfirm={confirmDelete}
      />

      {/* Bulk Delete Confirmation Modal */}
      <ConfirmDialog
        open={bulkModalOpen}
        onClose={() => {
          setBulkModalOpen(false);
          setBulkUsage(null);
          setBulkForce(false);
        }}
        title="حذف گروهی رسانه‌ها"
        message={
          <>
            {bulkUsage ? (
              <>
                <AlertTriangle className="text-yellow-400 mb-2" size={24} />
                <p className="mb-2">
                  <strong>{toPersianDigits(bulkUsage.total)}</strong> مورد از تصاویر انتخاب‌شده همچنان در موارد زیر استفاده شده است:
                </p>
                <ul className="list-disc list-inside text-sm text-neutral-400 space-y-1 mb-4">
                  {bulkUsage.references.map((ref) => (
                    <li key={ref.module}>
                      {ref.module}: {toPersianDigits(ref.count)}
                    </li>
                  ))}
                </ul>
                <label htmlFor="media-bulk-force-delete" className="flex items-center gap-2 cursor-pointer">
                  <input
                    id="media-bulk-force-delete"
                    type="checkbox"
                    checked={bulkForce}
                    onChange={(e) => setBulkForce(e.target.checked)}
                    className="w-4 h-4 rounded border-neutral-700 text-yellow-400 focus:ring-yellow-400"
                  />
                  <span className="text-sm text-neutral-300">تایید حذف با علم به مراجع (force)</span>
                </label>
              </>
            ) : (
              <p>
                آیا از حذف <strong>{toPersianDigits(selected.size)}</strong> رسانه انتخاب‌شده اطمینان دارید؟ این عملیات قابل بازگشت نیست.
              </p>
            )}
          </>
        }
        confirmLabel="حذف"
        cancelLabel="انصراف"
        danger={true}
        pending={bulkDeleting}
        onConfirm={confirmBulkDelete}
      />

      {/* Persian toast feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-[150] flex items-center gap-2 px-4 py-3 rounded-lg border shadow-xl text-sm max-w-[90vw] ${
            toast.kind === "success"
              ? "bg-neutral-900 border-yellow-400/60 text-neutral-100"
              : "bg-neutral-900 border-red-700 text-red-300"
          }`}
        >
          {toast.kind === "success" ? (
            <CheckCircle2 size={16} className="text-yellow-400 shrink-0" />
          ) : (
            <AlertTriangle size={16} className="text-red-400 shrink-0" />
          )}
          <span className="truncate">{toast.message}</span>
        </div>
      )}
    </div>
  );
}