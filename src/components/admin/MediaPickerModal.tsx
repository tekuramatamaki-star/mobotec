"use client";

/**
 * Reusable Media Picker — pick from the Media Library or upload a new image
 * on the spot. Used by Categories, Brands and Products forms.
 *
 * Talks only to the admin media APIs:
 *   GET    /api/admin/media            (list + search + category filter)
 *   POST   /api/admin/media/upload     (multipart, <= 15 MB, image types)
 *
 * With `imageStudio` (product gallery only) newly picked files first go
 * through `ProductImageStudioModal` — client-side AI background removal +
 * pure-white 1:1 frame — before hitting the same upload endpoint.
 *
 * `onSelect` always receives an array (length 1 in single-select mode) with a
 * JSON-serializable subset of `MediaAssetDto` — safe to keep in form state.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Search, UploadCloud } from "lucide-react";

import { formatBytes, formatDimensions, mediaUrl } from "@/lib/media";
import { toPersianDigits } from "@/lib/persian";
import { ProductImageStudioModal } from "./ProductImageStudioModal";
import { EmptyState, Modal, Pagination } from "./ui";

export interface MediaPickerAsset {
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
}

interface MediaPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (assets: MediaPickerAsset[]) => void;
  /** Multi-select grid with a confirm button; single-select picks one tile. */
  multiple?: boolean;
  title?: string;
  /** fileIds already chosen — pre-selected and skipped on confirm. */
  selectedFileIds?: string[];
  /**
   * Run newly picked files through the client-side «استودیو تصویر محصول»
   * (AI background removal + pure-white 1:1 frame) BEFORE they are uploaded.
   * Only the product gallery passes this — banners/categories/brands/blog
   * images upload untouched.
   */
  imageStudio?: boolean;
}

interface ListResponse {
  items: MediaPickerAsset[];
  total: number;
  page: number;
  totalPages: number;
  categories: string[];
}

const PAGE_SIZE = 12;

export function MediaPickerModal({
  open,
  onClose,
  onSelect,
  multiple = false,
  title = "انتخاب تصویر",
  selectedFileIds = [],
  imageStudio = false,
}: MediaPickerModalProps) {
  const [tab, setTab] = useState<"library" | "upload">("library");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(selectedFileIds),
  );

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /** Files waiting for the Product Image Studio (batch queue). */
  const [studioFiles, setStudioFiles] = useState<File[]>([]);

  // Debounced search (300 ms).
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput, open]);

  const load = useCallback(async () => {
    if (!open) return;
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
  }, [open, page, search, category]);

  useEffect(() => {
    ;(async () => {
      await load();
    })();
  }, [load]);

  // Reset local state whenever the modal re-opens.
  useEffect(() => {
    if (open) {
      ;(async () => {
        setTab("library");
        setSearchInput("");
        setSearch("");
        setCategory("");
        setPage(1);
        setError(null);
        setUploadError(null);
        setSelected(new Set(selectedFileIds));
        setStudioFiles([]);
      })();
    }
    // `selectedFileIds` is intentionally read only on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function toggleSelect(asset: MediaPickerAsset) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(asset.fileId)) {
        next.delete(asset.fileId);
      } else if (multiple) {
        next.add(asset.fileId);
      } else {
        // Single-select: choosing a tile replaces the previous choice.
        next.clear();
        next.add(asset.fileId);
      }
      return next;
    });
  }

  function confirmSelection() {
    if (!data) return;
    const picked = data.items.filter((item) => selected.has(item.fileId));
    if (picked.length === 0) return;
    onSelect(picked);
    onClose();
  }

  /** Uploads the given files; resolves to a Persian error message or `null`. */
  async function uploadFiles(fileList: FileList | File[]): Promise<string | null> {
    const files = Array.from(fileList);
    if (files.length === 0) return null;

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

      const uploaded = (payload.items ?? []) as MediaPickerAsset[];
      // Auto-select what was just uploaded and show it in the library.
      setSelected((current) => {
        const next = new Set(current);
        for (const asset of uploaded) next.add(asset.fileId);
        return next;
      });
      setTab("library");
      setPage(1);
      await load();
      if (payload.warning) setUploadError(String(payload.warning));
      return null;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "بارگذاری فایل ناموفق بود";
      setUploadError(message);
      return message;
    } finally {
      setUploading(false);
    }
  }

  /**
   * Entry point for newly picked files: with `imageStudio` enabled the batch
   * is queued for the Product Image Studio instead of uploading directly.
   */
  function handleNewFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    if (imageStudio && files.every((f) => f.type.startsWith("image/"))) {
      setStudioFiles(files);
      return;
    }
    void uploadFiles(files);
  }

  /**
   * Shared studio advance: uploads `file`, then either keeps the rest of the
   * batch in the studio (`autoProcessRemaining`) or uploads it untouched.
   * Returns a Persian error message (modal stays open) or `null`.
   */
  async function studioAdvance(file: File, autoProcessRemaining: boolean): Promise<string | null> {
    const error = await uploadFiles([file]);
    if (error) return error;
    const rest = studioFiles.slice(1);
    if (autoProcessRemaining && rest.length > 0) {
      setStudioFiles(rest);
    } else {
      setStudioFiles([]);
      if (rest.length > 0) void uploadFiles(rest);
    }
    return null;
  }

  const items = data?.items ?? [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={
        multiple
          ? "از کتابخانه رسانه انتخاب کنید یا تصویر جدید بارگذاری کنید"
          : "یک تصویر را انتخاب کنید یا تصویر جدید بارگذاری کنید"
      }
      size="xl"
      portal
      elevated
      footer={
        <>
          <span className="mr-auto text-xs text-neutral-500">
            {toPersianDigits(selected.size)} انتخاب‌شده
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 text-sm"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={confirmSelection}
            disabled={selected.size === 0 || !data}
            className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {multiple ? `افزودن ${toPersianDigits(selected.size)} تصویر` : "انتخاب تصویر"}
          </button>
        </>
      }
    >
      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-neutral-800 mb-4">
        {(
          [
            ["library", "کتابخانه رسانه"],
            ["upload", "بارگذاری جدید"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === key
                ? "border-yellow-400 text-yellow-400"
                : "border-transparent text-neutral-400 hover:text-neutral-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {uploadError ? (
        <div className="mb-3 p-3 rounded-lg bg-yellow-900/20 border border-yellow-700/50 text-yellow-300 text-sm">
          {uploadError}
        </div>
      ) : null}

      {tab === "library" ? (
        <>
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-2 mb-4">
            <div className="relative flex-1">
              <Search
                size={16}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="جستجو در نام فایل..."
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
              />
            </div>
            <select
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setPage(1);
              }}
              className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
            >
              <option value="">همه دسته‌ها</option>
              {(data?.categories ?? []).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>

          {error ? (
            <div className="p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm mb-3">
              {error}
            </div>
          ) : null}

          {loading && !data ? (
            <div className="py-10 text-center text-neutral-500 text-sm">
              در حال بارگذاری...
            </div>
          ) : items.length === 0 && !loading ? (
            <EmptyState
              title="رسانه‌ای یافت نشد"
              hint="اولین تصویر را از تب «بارگذاری جدید» اضافه کنید"
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {items.map((asset) => {
                const isSelected = selected.has(asset.fileId);
                const dimensions = formatDimensions(asset.width, asset.height);
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => toggleSelect(asset)}
                    aria-pressed={isSelected}
                    className={`group relative text-right rounded-lg overflow-hidden border-2 transition-colors ${
                      isSelected
                        ? "border-yellow-400"
                        : "border-neutral-800 hover:border-neutral-600"
                    }`}
                  >
                    <div className="relative bg-neutral-950">
                      
                      {asset.mimeType.startsWith("video/") ? (
                        <video src={mediaUrl(asset.fileId)} preload="metadata" muted className="w-full h-28 object-contain" />
                      ) : (
                        <img
                          src={mediaUrl(asset.fileId)}
                          alt={asset.altText ?? asset.filename}
                          loading="lazy"
                          className="w-full h-28 object-contain"
                        />
                      )}
                      {isSelected ? (
                        <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-yellow-400 flex items-center justify-center text-neutral-950">
                          <Check size={13} strokeWidth={3} />
                        </span>
                      ) : null}
                    </div>
                    <div className="px-2 py-1.5 bg-neutral-900">
                      <p className="truncate text-xs text-neutral-300" title={asset.filename}>
                        {asset.filename}
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        {formatBytes(asset.sizeBytes)}
                        {dimensions ? ` · ${dimensions}` : ""}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <Pagination
            page={data?.page ?? 1}
            totalPages={data?.totalPages ?? 1}
            onChange={setPage}
            total={data?.total}
          />
        </>
      ) : (
        /* ---------------- Upload tab ---------------- */
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            handleNewFiles(event.dataTransfer.files);
          }}
          className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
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
            تصویر حداکثر {toPersianDigits(15)} و ویدیو MP4/WebM حداکثر {toPersianDigits(50)} مگابایت
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,video/mp4,video/webm,.mp4,.webm"
            multiple
            className="hidden"
            onChange={(event) => {
              if (event.target.files) handleNewFiles(event.target.files);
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
        </div>
      )}

      {/* Product Image Studio — client-side AI white-frame pass for
          product gallery uploads (only when `imageStudio` is enabled). */}
      <ProductImageStudioModal
        open={imageStudio && studioFiles.length > 0}
        file={studioFiles[0] ?? null}
        queueTotal={studioFiles.length}
        onConfirm={studioAdvance}
        onUseOriginal={studioAdvance}
        onClose={() => setStudioFiles([])}
      />
    </Modal>
  );
}
