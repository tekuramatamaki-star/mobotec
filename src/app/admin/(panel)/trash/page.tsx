/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect */
"use client";

/**
 * Trash & Recovery Page — `/admin/trash`
 *
 * 100% Persian-First RTL UI:
 * - Filter tabs by entity type (همه، محصولات، دسته‌بندی‌ها، برندها، صفحات، مقالات)
 * - Jalali deletion date, Restore button, Permanent Delete button
 * - Strict Persian warning confirmation modal for permanent delete
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Search, RefreshCw, Trash2, AlertTriangle, RotateCcw } from "lucide-react";

import { formatJalaliDate } from "@/lib/persian";
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  Modal,
  Pagination,
} from "@/components/admin/ui";

type TrashEntityType = "product" | "category" | "brand" | "page" | "article" | null;

const ENTITY_TABS: { key: TrashEntityType; label: string }[] = [
  { key: null, label: "همه" },
  { key: "product", label: "محصولات" },
  { key: "category", label: "دسته‌بندی‌ها" },
  { key: "brand", label: "برندها" },
  { key: "page", label: "صفحات" },
  { key: "article", label: "مقالات" },
];

interface TrashItemDto {
  id: string;
  entityType: "product" | "category" | "brand" | "page" | "article";
  title: string;
  slug?: string | null;
  deletedAt: string | null;
  dependentsCount: number;
}

interface TrashListResponse {
  items: TrashItemDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const PAGE_SIZE = 20;

// ---------------------------------------------------------------------------
// Trash Page
// ---------------------------------------------------------------------------

export default function TrashPage() {
  const [data, setData] = useState<TrashListResponse | null>(null);
  const [entityType, setEntityType] = useState<TrashEntityType>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Confirm dialog
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{
    id: string;
    entityType: string;
    title: string;
    dependentsCount: number;
    action: "restore" | "permanent-delete";
  } | null>(null);

  // Action loading
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ========================================================================
  // LOADER
  // ========================================================================

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      if (entityType) params.set("type", entityType);

      const res = await fetch(`/api/admin/trash?${params.toString()}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بارگذاری سطل زباله ناموفق بود");
      setData(payload as TrashListResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setLoading(false);
    }
  }, [page, entityType]);

  useEffect(() => {
    load();
  }, [load]);

  // ========================================================================
  // ACTIONS
  // ========================================================================

  const runAction = useCallback(async () => {
    if (!confirmTarget) return;
    const { id, entityType: et, action } = confirmTarget;
    setActionLoading(id);
    setConfirmOpen(false);

    try {
      const res = await fetch("/api/admin/trash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, entityType: et, id }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? `عملیات ${action} ناموفق بود`);

      setData((d) => {
        if (!d) return d;
        return {
          ...d,
          items: d.items.filter((i) => i.id !== id),
          total: d.total - 1,
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در انجام عملیات");
    } finally {
      setActionLoading(null);
      setConfirmTarget(null);
    }
  }, [confirmTarget]);

  const handleRestore = useCallback((item: TrashItemDto) => {
    setConfirmTarget({
      id: item.id,
      entityType: item.entityType,
      title: item.title,
      dependentsCount: item.dependentsCount,
      action: "restore",
    });
    setConfirmOpen(true);
  }, []);

  const handlePermanentDelete = useCallback((item: TrashItemDto) => {
    setConfirmTarget({
      id: item.id,
      entityType: item.entityType,
      title: item.title,
      dependentsCount: item.dependentsCount,
      action: "permanent-delete",
    });
    setConfirmOpen(true);
  }, []);

  // ========================================================================
  // RENDER HELPERS
  // ========================================================================

  const formatJalali = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return formatJalaliDate(new Date(iso));
    } catch {
      return "—";
    }
  };

  const entityTypeLabel = (type: string) => {
    switch (type) {
      case "product": return "محصول";
      case "category": return "دسته‌بندی";
      case "brand": return "برند";
      case "page": return "صفحه ثابت";
      case "article": return "مقاله";
      default: return type;
    }
  };

  const statusBadge = (dependentsCount: number) => {
    if (dependentsCount > 0) {
      return <Badge tone="red">عدد وابستگی: {dependentsCount}</Badge>;
    }
    return <Badge tone="green">پاکیزagan</Badge>;
  };

  // ========================================================================
  // RENDER
  // ========================================================================

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">سطل زباله و بازیابی</h1>
          <p className="mt-1 text-neutral-400">
            بازیابی یا حذف دائمی موارد حذف‌شده (مربوط به حذف موقت)
          </p>
        </div>
      </div>

      {/* Entity type tabs */}
      <div className="flex gap-1 border-b border-neutral-800 mb-4">
        {ENTITY_TABS.map((tab) => (
          <button
            key={String(tab.key)}
            type="button"
            onClick={() => {
              setEntityType(tab.key);
              setPage(1);
            }}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              entityType === tab.key
                ? "border-yellow-400 text-yellow-400 bg-yellow-400/10"
                : "border-transparent text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-neutral-900">
            <tr>
              <th className="text-right p-3">عنوان</th>
              <th className="text-right p-3">نوع موجودی</th>
              <th className="text-right p-3">تاریخ حذف</th>
              <th className="text-right p-3">وابستگی‌ها</th>
              <th className="text-right p-3">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {loading || data === null ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-neutral-500">
                  در حال بارگذاری...
                </td>
              </tr>
            ) : data.items.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-neutral-500">
                  <EmptyState
                    title="موردی در سطل زباله یافت نشد"
                    hint="تمام موارد پاکیزagan هستند یا سطل خالی است."
                  />
                </td>
              </tr>
            ) : (
              data.items.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-neutral-800/50 hover:bg-neutral-800/30"
                >
                  <td className="py-3 px-4 text-neutral-300 truncate max-w-xs">
                    {item.title}
                  </td>
                  <td className="py-3 px-4 text-neutral-400 text-xs">
                    {entityTypeLabel(item.entityType)}
                  </td>
                  <td className="py-3 px-4 text-neutral-400 text-xs">
                    {formatJalali(item.deletedAt)}
                  </td>
                  <td className="py-3 px-4">
                    {item.dependentsCount > 0 ? (
                      <Badge tone="red">{item.dependentsCount}</Badge>
                    ) : (
                      <Badge tone="green">0</Badge>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleRestore(item)}
                      className="text-neutral-400 hover:text-green-400 mr-3"
                      title="بازیابی"
                    >
                      <RotateCcw size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePermanentDelete(item)}
                      className="text-neutral-500 hover:text-red-400"
                      title="حذف دائمی"
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <Pagination
          page={data.page}
          totalPages={data.totalPages}
          onChange={setPage}
          total={data.total}
        />
      )}

      {/* ========== Confirm Dialog ========== */}
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={runAction}
        title={
          confirmTarget
            ? confirmTarget.action === "restore"
              ? `تایید بازیابی: ${confirmTarget.title}`
              : `تایید حذف دائمی: ${confirmTarget.title}`
            : "تایید عملیات"
        }
        message={
          !confirmTarget
            ? ""
            : confirmTarget.action === "restore"
              ? `آیا مطمئن هستید که می‌خواهید «${confirmTarget.title}» را بازیابی کنید؟`
              : confirmTarget.dependentsCount > 0
                ? `هشدار: این مورد ${confirmTarget.dependentsCount} وابستگی blocking دارد. حذف دائم ممکن است خطا دهد.`
                : `آیا مطمئن هستید که می‌خواهید «${confirmTarget.title}» را به‌طور دائمی حذف کنید؟ این عملیات غیرقابل بازگشت است.`
        }
        confirmLabel={
          confirmTarget
            ? confirmTarget.action === "restore"
              ? "بازیابی"
              : "حذف دائمی"
            : "تایید"
        }
        cancelLabel="انصراف"
        pending={actionLoading === confirmTarget?.id}
      />
    </div>
  );
}
