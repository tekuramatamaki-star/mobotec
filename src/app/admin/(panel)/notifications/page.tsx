/* eslint-disable react-hooks/set-state-in-effect */
"use client";

/**
 * Notifications Page — `/admin/notifications`
 *
 * 100% Persian-First RTL UI:
 * - Severity badges (INFO / WARNING / CRITICAL)
 * - Jalali dates
 * - Unread filter
 * - Mark single as read, mark all as read, delete read notifications
 * - "علامت‌گذاری همه به‌عنوان خوانده‌شده" button
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Search, RefreshCw, Check, Trash2 } from "lucide-react";
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  Pagination,
} from "@/components/admin/ui";
import { formatJalaliDate, toPersianDigits } from "@/lib/persian";

interface NotificationDto {
  id: string;
  title: string;
  message: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  isRead: boolean;
  targetRoles: string[];
  createdAt: string;
}

interface ListResponse {
  items: NotificationDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  unreadCount: number;
}

const PAGE_SIZE = 50;

// ---------------------------------------------------------------------------
// AdminNotifications Page
// ---------------------------------------------------------------------------

export default function NotificationsPage() {
  const [data, setData] = useState<ListResponse | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [readFilter, setReadFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Confirm dialog
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"mark-all-read" | "delete-read" | null>(null);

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
      if (severityFilter !== "all") params.set("severity", severityFilter);
      if (readFilter !== "all") params.set("isRead", readFilter);

      const res = await fetch(`/api/admin/notifications?${params.toString()}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بارگذاری اعلان‌ها ناموفق بود");
      setData(payload as ListResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setLoading(false);
    }
  }, [page, search, severityFilter, readFilter]);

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
  // ACTIONS
  // ========================================================================

  const markAsRead = useCallback(async (id: string) => {
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId: id }),
      });
      if (!res.ok) throw new Error("نشانی اعلان به عنوان خوانده‌شده نشد");
      const payload = await res.json().catch(() => ({}));
      setData((d) => {
        if (!d) return d;
        return {
          ...d,
          items: d.items.map((i) =>
            i.id === id ? payload.item : i
          ),
          unreadCount: Math.max(0, d.unreadCount - 1),
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در علامت‌گذاری");
    }
  }, []);

  const markAllAsRead = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark-all-read" }),
      });
      if (!res.ok) throw new Error("نشانی همه به عنوان خوانده‌شده نشد");
      setData((d) => {
        if (!d) return d;
        return {
          ...d,
          items: d.items.map((i) => ({ ...i, isRead: true })),
          unreadCount: 0,
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در علامت‌گذاری همه");
    }
  }, []);

  const deleteRead = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete-read" }),
      });
      if (!res.ok) throw new Error("حذف اعان_read ناموفق بود");
      const payload = await res.json().catch(() => ({}));
      setData((d) => {
        if (!d) return d;
        return {
          ...d,
          items: d.items.filter((i) => !i.isRead),
          total: d.total - payload.count,
          unreadCount: d.unreadCount,
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در حذف");
    }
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

  const severityBadge = (severity: string) => {
    switch (severity) {
      case "CRITICAL":
        return <Badge tone="red">بحرانی</Badge>;
      case "WARNING":
        return <Badge tone="yellow">هشدار</Badge>;
      case "INFO":
        return <Badge tone="blue">اطلاع</Badge>;
      default:
        return <Badge tone="gray">{severity}</Badge>;
    }
  };

  // ========================================================================
  // RENDER
  // ========================================================================

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">اعلان‌ها</h1>
          <p className="mt-1 text-neutral-400">
            فهرست اعلان‌های پنل مدیریت بر اساس اولویت و وضعیت خوانده‌شدن
          </p>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={markAllAsRead}
            disabled={loading || (data?.unreadCount ?? 0) === 0}
            className="flex items-center gap-2 px-4 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg disabled:opacity-40 transition-colors"
          >
            <Check size={16} />
            علامت‌گذاری همه به‌عنوان خوانده‌شده
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmAction("delete-read");
              setConfirmOpen(true);
            }}
            disabled={loading || (data?.total ?? 0) === 0}
            className="flex items-center gap-2 px-4 py-2 bg-red-500 hover:bg-red-600 text-neutral-950 font-semibold rounded-lg disabled:opacity-40 transition-colors"
          >
            <Trash2 size={16} />
            حذف خوانده‌شده‌ها
          </button>
        </div>
      </div>

      {/* Stats + filters */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <span className={`text-sm font-medium ${
          (data?.unreadCount ?? 0) > 0 ? "text-yellow-400" : "text-neutral-400"
        }`}>
          {toPersianDigits(data?.unreadCount ?? 0)} خوانده‌نشده
        </span>
        <div className="h-4 w-px bg-neutral-800 mx-2" />
        <select
          aria-label="شدت"
          value={severityFilter}
          onChange={(e) => { setSeverityFilter(e.target.value); setPage(1); }}
          className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
        >
          <option value="all">همه شدت‌ها</option>
          <option value="CRITICAL">بحرانی</option>
          <option value="WARNING">هشدار</option>
          <option value="INFO">اطلاع</option>
        </select>
        <select
          aria-label="وضعیت خوانده‌شدن"
          value={readFilter}
          onChange={(e) => { setReadFilter(e.target.value); setPage(1); }}
          className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
        >
          <option value="all">همه وضعیت‌ها</option>
          <option value="true">خوانده‌شده</option>
          <option value="false">خوانده‌نشده</option>
        </select>
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            type="search"
            aria-label="جستجو در عنوان یا متن..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="جستجو در عنوان یا متن..."
            className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
          />
        </div>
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
              <th className="text-right p-3">عنوان</th>
              <th className="text-right p-3">متن</th>
              <th className="text-right p-3">شدت</th>
              <th className="text-right p-3">وضعیت</th>
              <th className="text-right p-3">زمان</th>
              <th className="text-right p-3">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {loading || data === null ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-neutral-500">
                  در حال بارگذاری...
                </td>
              </tr>
            ) : data.items.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-neutral-500">
                  <EmptyState title="اعلان‌هایی یافت نشد" hint="هنوز اعلانی ثبت نشده است" />
                </td>
              </tr>
            ) : (
              data.items.map((n) => (
                <tr
                  key={n.id}
                  className={`border-b border-neutral-800/50 hover:bg-neutral-800/30 ${!n.isRead ? "bg-yellow-400/5" : ""}`}
                >
                  <td className="py-3 px-4 text-neutral-300 truncate max-w-xs">
                    {n.title}
                  </td>
                  <td className="py-3 px-4 text-neutral-400 truncate max-w-xs">
                    {n.message}
                  </td>
                  <td className="py-3 px-4">{severityBadge(n.severity)}</td>
                  <td className="py-3 px-4">
                    <Badge tone={n.isRead ? "green" : "gray"}>
                      {n.isRead ? "خوانده‌شده" : "خوانده‌نشده"}
                    </Badge>
                  </td>
                  <td className="py-3 px-4 text-neutral-400 text-xs">
                    {formatJalali(n.createdAt)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => markAsRead(n.id)}
                        className="text-neutral-400 hover:text-green-400"
                        title="علامت‌گذاری به‌عنوان خوانده‌شده"
                      >
                        <Check size={14} />
                      </button>
                    )}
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
        onConfirm={
          confirmAction === "delete-read" ? deleteRead : markAllAsRead
        }
        title={
          confirmAction === "delete-read"
            ? "تایید حذف اعلان‌های خوانده‌شده"
            : "تایید علامت‌گذاری همه"
        }
        message={
          confirmAction === "delete-read"
            ? "آیا مطمئن هستید که می‌خواهید تمام اعلان‌های خوانده‌شده را حذف کنید؟ این عملیات قابل بازگشت نیست."
            : "آیا مطمئن هستید که می‌خواهید تمام اعلان‌ها را به عنوان خوانده‌شده علامت‌گذاری کنید؟"
        }
        confirmLabel={
          confirmAction === "delete-read" ? "حذف همه" : "علامت‌گذاری همه"
        }
        cancelLabel="انصراف"
      />
    </div>
  );
}
