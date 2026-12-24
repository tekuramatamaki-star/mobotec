/* eslint-disable react-hooks/set-state-in-effect */
"use client";

/**
 * Inquiries Page — `/admin/inquiries`
 *
 * Persian-First RTL management of the contact / purchase inquiries submitted
 * through the storefront (`POST /api/inquiries`):
 *   - Search (debounced) over customer name/phone, message and product name
 *   - Status filter tabs with live per-status counts
 *   - Read / resolved workflow: quick «خوانده شد» / «بستن درخواست» toggle plus
 *     a full status select per row
 *   - Expandable row for the full message
 *   - Jalali dates, Persian digits, empty state, pagination
 */
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  RefreshCw,
  Check,
  CheckCheck,
  RotateCcw,
  ChevronDown,
} from "lucide-react";

import { Badge, EmptyState, Pagination } from "@/components/admin/ui";
import { formatJalaliDate, toPersianDigits } from "@/lib/persian";

// ---------------------------------------------------------------------------
// Types (mirror src/services/db/inquiries.ts DTOs)
// ---------------------------------------------------------------------------

type StatusValue =
  | "NEW"
  | "IN_REVIEW"
  | "WAITING_REPLY"
  | "REPLIED"
  | "CLOSED";

interface InquiryDto {
  id: string;
  customerName: string;
  customerPhone: string;
  productName: string | null;
  productSlug: string | null;
  type: string;
  status: StatusValue | string;
  description: string;
  notes: string | null;
  followUpAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ListResponse {
  items: InquiryDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statusCounts: Record<StatusValue, number>;
}

const PAGE_SIZE = 50;

const STATUS_LABELS: Record<StatusValue, string> = {
  NEW: "جدید",
  IN_REVIEW: "در حال بررسی",
  WAITING_REPLY: "در انتظار پاسخ",
  REPLIED: "پاسخ داده شده",
  CLOSED: "بسته شده",
};

const STATUS_ORDER: StatusValue[] = [
  "NEW",
  "IN_REVIEW",
  "WAITING_REPLY",
  "REPLIED",
  "CLOSED",
];

const TYPE_LABELS: Record<string, string> = {
  PRODUCT_QUESTION: "سؤال درباره محصول",
  PRICE_INQUIRY: "استعلام قیمت",
  ORDER_SUPPORT: "پیگیری سفارش",
  TECHNICAL_SUPPORT: "پشتیبانی فنی",
  COMPLAINT: "شکایت",
  PARTNERSHIP: "همکاری",
  OTHER: "سایر",
};

function statusTone(status: string) {
  switch (status) {
    case "NEW":
      return "yellow" as const;
    case "IN_REVIEW":
      return "blue" as const;
    case "WAITING_REPLY":
      return "purple" as const;
    case "REPLIED":
      return "green" as const;
    default:
      return "gray" as const;
  }
}

// ---------------------------------------------------------------------------
// Inquiries page
// ---------------------------------------------------------------------------

export default function InquiriesPage() {
  const [data, setData] = useState<ListResponse | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | StatusValue>("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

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
      if (statusFilter !== "all") params.set("status", statusFilter);

      const res = await fetch(`/api/admin/inquiries?${params.toString()}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بارگذاری درخواست‌ها ناموفق بود");
      setData(payload as ListResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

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

  const changeStatus = useCallback(
    async (id: string, status: StatusValue) => {
      setSavingId(id);
      setError(null);
      try {
        const res = await fetch(`/api/admin/inquiries/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payload.error ?? "تغییر وضعیت ناموفق بود");
        const item = payload.item as InquiryDto;
        setData((d) => {
          if (!d) return d;
          const items = d.items.map((i) => (i.id === id ? item : i));
          const statusCounts = { ...d.statusCounts };
          for (const key of STATUS_ORDER) statusCounts[key] = 0;
          for (const i of items) {
            const key = i.status as StatusValue;
            if (key in statusCounts) statusCounts[key] += 1;
          }
          return { ...d, items, statusCounts };
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : "خطا در تغییر وضعیت");
        // Re-sync with the server after a failed optimistic update.
        await load();
      } finally {
        setSavingId(null);
      }
    },
    [load],
  );

  /**
   * Read / resolved quick toggle:
   *   NEW            → «خوانده شد»        (IN_REVIEW)
   *   CLOSED         → «بازگشایی»         (IN_REVIEW)
   *   anything else  → «بستن درخواست»     (CLOSED)
   */
  const quickToggle = useCallback(
    (item: InquiryDto) => {
      if (item.status === "NEW") return changeStatus(item.id, "IN_REVIEW");
      if (item.status === "CLOSED") return changeStatus(item.id, "IN_REVIEW");
      return changeStatus(item.id, "CLOSED");
    },
    [changeStatus],
  );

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

  const tabCount = (key: "all" | StatusValue) => {
    if (!data) return null;
    if (key === "all") return data.total;
    return data.statusCounts?.[key] ?? 0;
  };

  const quickButton = (item: InquiryDto) => {
    if (item.status === "NEW") {
      return {
        label: "خوانده شد",
        title: "علامت‌گذاری به‌عنوان خوانده‌شده",
        icon: <Check size={14} />,
      };
    }
    if (item.status === "CLOSED") {
      return {
        label: "بازگشایی",
        title: "بازگشایی درخواست بسته‌شده",
        icon: <RotateCcw size={14} />,
      };
    }
    return {
      label: "بستن درخواست",
      title: "بستن و علامت‌گذاری به‌عنوان حل‌شده",
      icon: <CheckCheck size={14} />,
    };
  };

  // ========================================================================
  // RENDER
  // ========================================================================

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">
            مشتریان و درخواست‌ها
          </h1>
          <p className="mt-1 text-neutral-400">
            فهرست درخواست‌های ثبت‌شده مشتریان از فرم تماس و صفحه محصولات
          </p>
        </div>
        <button
          type="button"
          onClick={() => load()}
          disabled={loading}
          className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 disabled:opacity-40"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          بازخوانی
        </button>
      </div>

      {/* Status filter tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(["all", ...STATUS_ORDER] as const).map((key) => {
          const active = statusFilter === key;
          const count = tabCount(key);
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setStatusFilter(key);
                setPage(1);
              }}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${
                active
                  ? "bg-yellow-400 border-yellow-400 text-neutral-950"
                  : "bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:border-neutral-700"
              }`}
            >
              {key === "all" ? "همه" : STATUS_LABELS[key]}
              {count !== null && (
                <span
                  className={`text-xs px-1.5 py-0.5 rounded ${
                    active
                      ? "bg-neutral-950/15"
                      : "bg-neutral-800 text-neutral-500"
                  }`}
                >
                  {toPersianDigits(count)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search
          size={16}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500"
        />
        <input
          type="search"
          aria-label="جستجو در درخواست‌ها"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="جستجو در نام، شماره تماس یا متن درخواست..."
          className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
        />
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-neutral-800">
        <table className="admin-scroll-table w-full text-sm">
          <thead className="bg-neutral-900">
            <tr>
              <th className="text-right p-3">مشتری</th>
              <th className="text-right p-3">پیام</th>
              <th className="text-right p-3">محصول</th>
              <th className="text-right p-3">نوع</th>
              <th className="text-right p-3">وضعیت</th>
              <th className="text-right p-3">تاریخ ثبت</th>
              <th className="text-right p-3">عملیات</th>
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
                <td colSpan={7} className="py-6 text-center">
                  <EmptyState
                    title="درخواستی ثبت نشده است"
                    hint="هنوز مشتریان درخواستی از فرم تماس یا صفحه محصولات ارسال نکرده‌اند"
                  />
                </td>
              </tr>
            ) : (
              data.items.map((item) => {
                const expanded = expandedId === item.id;
                const quick = quickButton(item);
                const busy = savingId === item.id;
                return (
                  <Fragment key={item.id}>
                    <tr
                      className={`border-b border-neutral-800/50 hover:bg-neutral-800/30 ${
                        item.status === "NEW" ? "bg-yellow-400/5" : ""
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="text-neutral-200 font-medium">
                          {item.customerName}
                        </div>
                        <div
                          className="text-xs text-neutral-500"
                          dir="ltr"
                          style={{ textAlign: "right" }}
                        >
                          {item.customerPhone}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-neutral-400 max-w-xs">
                        <span className="line-clamp-2" title={item.description}>
                          {item.description}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-neutral-400">
                        {item.productName ?? "—"}
                      </td>
                      <td className="py-3 px-4 text-neutral-400 text-xs">
                        {TYPE_LABELS[item.type] ?? item.type}
                      </td>
                      <td className="py-3 px-4">
                        <Badge tone={statusTone(item.status)}>
                          {STATUS_LABELS[item.status as StatusValue] ??
                            item.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-neutral-400 text-xs whitespace-nowrap">
                        {formatJalali(item.createdAt)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`وضعیت درخواست ${item.customerName}`}
                            value={item.status}
                            disabled={busy}
                            onChange={(e) =>
                              changeStatus(
                                item.id,
                                e.target.value as StatusValue,
                              )
                            }
                            className="bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-1.5 text-xs text-neutral-200 focus:outline-none focus:border-yellow-400 disabled:opacity-50"
                          >
                            {STATUS_ORDER.map((key) => (
                              <option key={key} value={key}>
                                {STATUS_LABELS[key]}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => quickToggle(item)}
                            disabled={busy}
                            title={quick.title}
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-neutral-700 text-xs text-neutral-300 hover:border-yellow-400 hover:text-yellow-400 disabled:opacity-40 transition-colors"
                          >
                            {quick.icon}
                            <span className="hidden sm:inline">
                              {quick.label}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedId(expanded ? null : item.id)
                            }
                            aria-expanded={expanded}
                            aria-label="نمایش پیام کامل"
                            title="نمایش پیام کامل"
                            className="p-1.5 rounded-lg border border-neutral-700 text-neutral-400 hover:text-neutral-200 hover:border-neutral-500 transition-colors"
                          >
                            <ChevronDown
                              size={14}
                              className={`transition-transform ${
                                expanded ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="border-b border-neutral-800/50 bg-neutral-950/60">
                        <td colSpan={7} className="px-4 py-4">
                          <div className="space-y-2 text-sm">
                            <div>
                              <span className="text-neutral-500">
                                متن درخواست:{" "}
                              </span>
                              <span className="text-neutral-200 whitespace-pre-line">
                                {item.description}
                              </span>
                            </div>
                            {item.notes && (
                              <div>
                                <span className="text-neutral-500">
                                  یادداشت مدیر:{" "}
                                </span>
                                <span className="text-neutral-300 whitespace-pre-line">
                                  {item.notes}
                                </span>
                              </div>
                            )}
                            <div className="text-xs text-neutral-500">
                              ثبت‌شده در {formatJalali(item.createdAt)} •
                              آخرین تغییر {formatJalali(item.updatedAt)}
                              {item.followUpAt &&
                                ` • پیگیری ${formatJalali(item.followUpAt)}`}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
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
    </div>
  );
}
