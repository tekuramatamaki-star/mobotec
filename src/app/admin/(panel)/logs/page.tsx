/* eslint-disable react-hooks/set-state-in-effect */
"use client";

/**
 * Activity Logs Page — `/admin/logs`
 *
 * 100% Persian-First RTL UI:
 * - Filter bar (admin, module, action, date range, search)
 * - Persian table with Jalali timestamp, admin name, module, action badge, IP
 * - Detail modal with formatted beforeData vs afterData JSON diff
 * - CSV export with UTF-8 BOM (`\uFEFF`) for Persian-safe Excel
 * - Append-only: no delete/edit
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Search, RefreshCw, Download } from "lucide-react";
import {
  Badge,
  EmptyState,
  Modal,
  Pagination,
} from "@/components/admin/ui";
import { formatJalaliDate } from "@/lib/persian";
import { formatJsonDiff } from "@/lib/format-json-diff";
import { activityActionLabel, activityEntityLabel } from "@/lib/activity-labels";

interface ActivityLogDto {
  id: string;
  adminId: string;
  adminName: string | null;
  adminUsername: string | null;
  action: string;
  module: string;
  entityId: string | null;
  beforeData: Record<string, unknown> | null;
  afterData: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
}

interface ListResponse {
  items: ActivityLogDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const PAGE_SIZE = 50;

// ---------------------------------------------------------------------------
// AdminLogs Page
// ---------------------------------------------------------------------------

export default function LogsPage() {
  const [data, setData] = useState<ListResponse | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [moduleFilter] = useState("");
  const [actionFilter] = useState("");
  const [adminFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Detail modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLog, setDetailLog] = useState<ActivityLogDto | null>(null);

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
      if (search) params.set("search", search);
      if (moduleFilter) params.set("module", moduleFilter);
      if (actionFilter) params.set("action", actionFilter);
      if (adminFilter) params.set("admin", adminFilter);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);

      const res = await fetch(`/api/admin/logs?${params.toString()}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بارگذاری لاگ‌ها ناموفق بود");
      setData(payload as ListResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setLoading(false);
    }
  }, [page, search, moduleFilter, actionFilter, adminFilter, dateFrom, dateTo]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [searchInput]);

  // ========================================================================
  // CSV EXPORT
  // ========================================================================

  const exportCsv = useCallback(() => {
    if (!data) return;

    const rows: string[][] = [];
    rows.push([
      "زمان",
      "مدیر",
      "عملیات",
      "بخش",
      "شناسه بخش",
      "آدرس IP",
      "قبل",
      "بعد",
    ]);

    for (const item of data.items) {
      rows.push([
        formatJalaliDate(new Date(item.createdAt)) ?? "",
        item.adminUsername ?? item.adminName ?? "—",
        activityActionLabel(item.action),
        activityEntityLabel(item.module),
        item.entityId ?? "",
        item.ip ?? "",
        item.beforeData ? JSON.stringify(item.beforeData) : "",
        item.afterData ? JSON.stringify(item.afterData) : "",
      ]);
    }

    const csvContent =
      "\uFEFF" +
      rows
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
        .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `لاگ_فعالیت‌ها.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [data]);

  // ========================================================================
  // RENDER HELPERS
  // ========================================================================

  const formatJalali = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return formatJalaliDate(new Date(iso), true);
    } catch {
      return "—";
    }
  };

  const actionBadge = (action: string) => {
    const tone: "green" | "yellow" | "red" | "blue" | "gray" =
      action === "CREATE"
        ? "green"
        : action === "UPDATE"
          ? "yellow"
          : action === "DELETE"
            ? "red"
            : action === "PUBLISH" || action === "DISCARD"
              ? "blue"
              : "gray";
    return <Badge tone={tone}>{activityActionLabel(action)}</Badge>;
  };

  // ========================================================================
  // RENDER
  // ========================================================================

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">تاریخچه فعالیت‌ها</h1>
          <p className="mt-1 text-neutral-400">
            لاگ تمام تغییرات انجام‌شده توسط مدیران (فقط ثبت می‌شود و غیرقابل حذف است)
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="flex items-center gap-2 px-4 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
        >
          <Download size={18} />
          خروجی CSV
        </button>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            type="search"
            aria-label="جستجو در کار، بخش، مدیر، آی‌پی..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="جستجو در کار، بخش، مدیر، آی‌پی..."
            className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-neutral-400 whitespace-nowrap">
          از تاریخ
        <input
          type="date"
          aria-label="از تاریخ"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
        />
        {dateFrom && <span className="text-xs text-neutral-500">= {formatJalaliDate(new Date(`${dateFrom}T00:00:00`))} شمسی</span>}
        </label>
        <label className="flex items-center gap-2 text-sm text-neutral-400 whitespace-nowrap">
          تا تاریخ
        <input
          type="date"
          aria-label="تا تاریخ"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
        />
        {dateTo && <span className="text-xs text-neutral-500">= {formatJalaliDate(new Date(`${dateTo}T00:00:00`))} شمسی</span>}
        </label>
        <button
          type="button"
          onClick={() => setPage(1)}
          disabled={loading}
          className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 disabled:opacity-40"
        >
          <RefreshCw size={16} />
          بازخوانی
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="admin-scroll-table w-full text-sm">
          <thead className="bg-neutral-900">
            <tr>
              <th className="text-right p-3">زمان</th>
              <th className="text-right p-3">مدیر</th>
              <th className="text-right p-3">عملیات</th>
              <th className="text-right p-3">بخش</th>
              <th className="text-right p-3">شناسه بخش</th>
              <th className="text-right p-3">آدرس IP</th>
              <th className="text-right p-3">جزئیات</th>
            </tr>
          </thead>
          <tbody>
            {loading || data === null ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-neutral-500">
                  در حال بارگذاری...
                </td>
              </tr>
            ) : data.items.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-neutral-500">
                  <EmptyState title="لاگی یافت نشد" hint="فیلترها را بررسی کنید" />
                </td>
              </tr>
            ) : (
              data.items.map((item) => (
                <tr
                  key={item.id}
                  className="border-b border-neutral-800/50 hover:bg-neutral-800/30 cursor-pointer"
                  onClick={() => {
                    setDetailLog(item);
                    setDetailOpen(true);
                  }}
                >
                  <td className="py-3 px-4 text-neutral-400 text-xs">
                    {formatJalali(item.createdAt)}
                  </td>
                  <td className="py-3 px-4 text-neutral-300 truncate max-w-xs">
                    {item.adminUsername ?? item.adminName ?? "—"}
                  </td>
                  <td className="py-3 px-4">{actionBadge(item.action)}</td>
                  <td className="py-3 px-4 text-neutral-400 text-xs truncate max-w-xs">
                    {activityEntityLabel(item.module)}
                  </td>
                  <td dir="ltr" title={item.entityId ?? undefined} className="py-3 px-4 text-left text-neutral-500 text-xs truncate max-w-xs">
                    {item.entityId ? `…${item.entityId.slice(-8)}` : "—"}
                  </td>
                  <td dir="ltr" className="py-3 px-4 text-left text-neutral-500 text-xs truncate max-w-xs">
                    {item.ip ?? "—"}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button type="button" className="text-xs text-neutral-400 hover:text-yellow-400 whitespace-nowrap">مشاهده</button>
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

      {/* ========== Detail Modal ========== */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title="جزئیات لاگ فعالیت"
        size="xl"
        footer={
          <button
            type="button"
            onClick={() => setDetailOpen(false)}
            className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold"
          >
            بستن
          </button>
        }
      >
        {!detailLog && (
          <div className="py-6 text-center text-neutral-500">
            در حال بارگذاری جزئیات...
          </div>
        )}
        {detailLog && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-neutral-500 uppercase mb-1">
                  مدیر
                </label>
                <p className="text-sm text-neutral-300">
                  {detailLog.adminUsername ?? detailLog.adminName ?? "—"}
                </p>
              </div>
              <div>
                <label className="block text-xs text-neutral-500 uppercase mb-1">
                  کار
                </label>
                <p className="text-sm text-neutral-300">{activityActionLabel(detailLog.action)}</p>
              </div>
              <div>
                <label className="block text-xs text-neutral-500 uppercase mb-1">
                  بخش
                </label>
                <p className="text-sm text-neutral-300">{activityEntityLabel(detailLog.module)}</p>
              </div>
              <div>
                <label className="block text-xs text-neutral-500 uppercase mb-1">
                  شناسه بخش
                </label>
                <p className="text-sm text-neutral-300">
                  {detailLog.entityId ?? "—"}
                </p>
              </div>
              <div>
                <label className="block text-xs text-neutral-500 uppercase mb-1">
                  زمان
                </label>
                <p className="text-sm text-neutral-300">
                  {formatJalali(detailLog.createdAt)}
                </p>
              </div>
              <div>
                <label className="block text-xs text-neutral-500 uppercase mb-1">
                  آی‌پی
                </label>
                <p className="text-sm text-neutral-300">{detailLog.ip ?? "—"}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-neutral-950 border border-neutral-800 rounded-lg p-4">
                <h3 className="text-sm font-semibold text-neutral-300 mb-3">
                  قبل
                </h3>
                <pre className="text-xs text-neutral-400 overflow-x-auto font-mono">
                  {detailLog.beforeData
                    ? JSON.stringify(detailLog.beforeData, null, 2)
                    : "—"}
                </pre>
              </div>
              <div className="bg-neutral-950 border border-neutral-800 rounded-lg p-4">
                <h3 className="text-sm font-semibold text-neutral-300 mb-3">
                  بعد
                </h3>
                <pre className="text-xs text-neutral-400 overflow-x-auto font-mono">
                  {detailLog.afterData
                    ? JSON.stringify(detailLog.afterData, null, 2)
                    : "—"}
                </pre>
              </div>
            </div>

            <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-neutral-300 mb-3">
                تفاوت
              </h3>
              <pre className="text-xs text-yellow-300 overflow-x-auto font-mono">
                {formatJsonDiff(detailLog.beforeData, detailLog.afterData)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
