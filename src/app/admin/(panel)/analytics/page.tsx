/* eslint-disable react-hooks/set-state-in-effect */
"use client";

/**
 * Analytics & Reports Page — `/admin/analytics`
 *
 * 100% Persian-First RTL UI:
 * - Date range filter (7d / 30d / 90d)
 * - KPI cards in Persian digits
 * - RTL bar charts (pure SVG/CSS, no heavy deps)
 * - Top products & contact channel clicks tables
 * - CSV export with UTF-8 BOM (Persian-safe for Excel)
 */
import { useCallback, useEffect, useState } from "react";
import { Activity, ShoppingCart, Phone, Monitor, Cpu, Download, RefreshCw } from "lucide-react";
import { Badge } from "@/components/admin/ui";
import { toPersianDigits } from "@/lib/persian";

type Range = "7d" | "30d" | "90d";

const RANGES: { value: Range; label: string }[] = [
  { value: "7d", label: "۷ روز اخیر" },
  { value: "30d", label: "۳۰ روز اخیر" },
  { value: "90d", label: "۹۰ روز اخیر" },
];

interface AnalyticsResponse {
  range: Range;
  kpi: {
    totalViews: number;
    pageViews: number;
    productViews: number;
    contactClicks: number;
    conversionRate: number;
  };
  trend: Array<{ date: string; views: number; contacts: number }>;
  topProducts: Array<{ id: string; name: string; slug: string; views: number }>;
  outOfStock: Array<{ id: string; name: string; slug: string; views: number }>;
  channelClicks: Array<{ id: string; name: string; type: string; clicks: number }>;
  deviceOs: {
    devices: Record<string, number>;
    oss: Record<string, number>;
  };
  recent: Array<{
    id: string;
    type: string;
    path: string;
    productName: string | null;
    channelName: string | null;
    createdAt: string;
  }>;
}

// ---------------------------------------------------------------------------
// Pure SVG bar chart (RTL-friendly, no dependencies)
// ---------------------------------------------------------------------------

interface BarChartProps {
  data: Array<{ label: string; value: number }>;
  height?: number;
  color?: string;
}

function BarChart({ data, height = 120, color = "#facc15" }: BarChartProps) {
  const max = Math.max(1, ...data.map((d) => d.value));
  // Thin out bars/labels on long ranges so axis text stays readable.
  const barWidth = data.length > 30 ? 8 : data.length > 14 ? 14 : 24;
  const gap = data.length > 30 ? 4 : data.length > 14 ? 6 : 10;
  const labelStep = Math.max(1, Math.ceil(data.length / 7));
  const width = data.length * (barWidth + gap) + 40;

  return (
    <div className="w-full">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
      >
        {data.map((d, i) => {
          const barHeight = Math.max(4, (d.value / max) * (height - 30));
          const x = 20 + i * (barWidth + gap);
          const y = height - barHeight - 20;
          return (
            <g key={i}>
              <title>{`${d.label}: ${toPersianDigits(d.value)} بازدید`}</title>
              <rect
                x={x}
                y={y}
                width={barWidth}
                height={barHeight}
                fill={color}
                rx={2}
              />
              {(i % labelStep === 0 || i === data.length - 1) && (
                <text
                  x={x + barWidth / 2}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#9ca3af"
                  direction="rtl"
                >
                  {toPersianDigits(String(d.value))}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="flex justify-between mt-2 text-[10px] text-neutral-500">
        {data
          .filter((_, i) => i % labelStep === 0 || i === data.length - 1)
          .map((d) => (
            <span key={d.label} className="text-right whitespace-nowrap">
              {d.label}
            </span>
          ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// AdminAnalytics Page
// ---------------------------------------------------------------------------

export default function AnalyticsPage() {
  const [range, setRange] = useState<Range>("30d");
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ========================================================================
  // LOADER
  // ========================================================================

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/analytics?range=${range}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بارگذاری گزارش‌ها ناموفق بود");
      setData(payload as AnalyticsResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  // ========================================================================
  // CSV EXPORT (UTF-8 BOM for Persian in Excel)
  // ========================================================================

  const exportCsv = useCallback(() => {
    if (!data) return;

    const rows: string[][] = [];

    // KPI section
    rows.push(["شاخص", "مقدار"]);
    rows.push(["کل بازدیدها", data.kpi.totalViews.toString()]);
    rows.push(["بازدید صفحه", data.kpi.pageViews.toString()]);
    rows.push(["بازدید محصول", data.kpi.productViews.toString()]);
    rows.push(["کلیک تماس", data.kpi.contactClicks.toString()]);
    rows.push(["نرخ تبدیل", `${toPersianDigits(data.kpi.conversionRate)}٪`]);
    rows.push([]);

    // Trend section
    rows.push(["تاریخ", "بازدید", "کلیک تماس"]);
    for (const t of data.trend) {
      rows.push([t.date, t.views.toString(), t.contacts.toString()]);
    }
    rows.push([]);

    // Top products
    rows.push(["محصول", "بازدید"]);
    for (const p of data.topProducts) {
      rows.push([p.name, p.views.toString()]);
    }
    rows.push([]);

    // Contact channels
    rows.push(["کانال تماس", "نوع", "تعداد کلیک"]);
    for (const c of data.channelClicks) {
      rows.push([c.name, c.type, c.clicks.toString()]);
    }

    // Build CSV with UTF-8 BOM
    const csvContent =
      "\uFEFF" +
      rows
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
        .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `گزارش_سئو_و_آنالیتیکس_${range}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [data, range]);

  if (!data) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold text-neutral-50">گزارش‌ها و آنالیتیکس</h1>
        <div className="flex gap-3 mb-4">
          {RANGES.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setRange(r.value)}
              className={`px-4 py-2 rounded-lg border border-neutral-700 text-sm transition-colors ${
                range === r.value
                  ? "border-yellow-400 text-yellow-400 bg-yellow-400/10"
                  : "text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-center py-20">
          <div className="flex flex-col items-center gap-3 text-neutral-500">
            <Activity size={32} className="animate-pulse" />
            <p>در حال بارگذاری گزارش‌ها...</p>
          </div>
        </div>
      </div>
    );
  }

  // Format Jalali short date label from ISO
  const formatShortDate = (iso: string) => {
    try {
      const d = new Date(iso);
      const parts = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
        calendar: "persian",
        timeZone: "Asia/Tehran",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(d);
      const month = parts.find((p) => p.type === "month")?.value ?? "";
      const day = parts.find((p) => p.type === "day")?.value ?? "";
      return `${toPersianDigits(day)}/${toPersianDigits(month)}`;
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-50">
            گزارش‌ها و آنالیتیکس
          </h1>
          <p className="text-sm text-neutral-400 mt-1">
            آمار بازدید، کلیک تماس و رفتار کاربران در بازه زمانی انتخاب شده.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="flex items-center gap-2 px-4 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
          >
            <Download size={18} />
            خروجی CSV
          </button>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 disabled:opacity-40"
          >
            <RefreshCw size={16} />
            بازخوانی
          </button>
        </div>
      </div>

      {/* Date range filter */}
      <div className="flex gap-3">
        {RANGES.map((r) => (
          <button
            key={r.value}
            type="button"
            onClick={() => setRange(r.value)}
            className={`px-4 py-2 rounded-lg border border-neutral-700 text-sm transition-colors ${
              range === r.value
                ? "border-yellow-400 text-yellow-400 bg-yellow-400/10"
                : "text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800"
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="p-2 bg-blue-900/30 rounded-lg text-blue-400">
              <Monitor size={20} />
            </div>
            <span className="text-xs text-neutral-500">کل بازدیدها</span>
          </div>
          <div className="text-3xl font-bold text-neutral-100">
            {toPersianDigits(data.kpi.totalViews)}
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="p-2 bg-purple-900/30 rounded-lg text-purple-400">
              <Activity size={20} />
            </div>
            <span className="text-xs text-neutral-500">بازدید صفحه</span>
          </div>
          <div className="text-3xl font-bold text-neutral-100">
            {toPersianDigits(data.kpi.pageViews)}
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="p-2 bg-indigo-900/30 rounded-lg text-indigo-400">
              <ShoppingCart size={20} />
            </div>
            <span className="text-xs text-neutral-500">بازدید محصول</span>
          </div>
          <div className="text-3xl font-bold text-neutral-100">
            {toPersianDigits(data.kpi.productViews)}
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="p-2 bg-green-900/30 rounded-lg text-green-400">
              <Phone size={20} />
            </div>
            <span className="text-xs text-neutral-500">کلیک تماس</span>
          </div>
          <div className="text-3xl font-bold text-neutral-100">
            {toPersianDigits(data.kpi.contactClicks)}
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="p-2 bg-yellow-900/30 rounded-lg text-yellow-400">
              <Cpu size={20} />
            </div>
            <span className="text-xs text-neutral-500">نرخ تبدیل</span>
          </div>
          <div className="text-3xl font-bold text-neutral-100">
            {toPersianDigits(data.kpi.conversionRate)}٪
          </div>
        </div>
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-neutral-300 mb-4">
            روند روزانه بازدید و کلیک
          </h3>
          <BarChart
            data={data.trend.map((t) => ({
              label: formatShortDate(t.date),
              value: t.views,
            }))}
            color="#3b82f6"
          />
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-neutral-300 mb-4">
            توزیع دستگاه و سیستم عامل
          </h3>
          <div className="space-y-3">
            {Object.entries(data.deviceOs.devices).map(([dev, count]) => (
              <div key={dev} className="flex items-center justify-between">
                <span className="text-sm text-neutral-300">{{ desktop: "کامپیوتر", mobile: "موبایل", tablet: "تبلت" }[dev] ?? dev}</span>
                <span className="text-sm text-neutral-100">
                  {toPersianDigits(String(count))}
                </span>
              </div>
            ))}
            {Object.keys(data.deviceOs.oss).length > 0 && (
              <>
                <div className="border-t border-neutral-800 pt-3 text-xs text-neutral-500">سیستم‌عامل</div>
                {Object.entries(data.deviceOs.oss).map(([os, count]) => (
                  <div key={os} className="flex items-center justify-between">
                    <span className="text-sm text-neutral-300">{{ windows: "ویندوز", android: "اندروید", ios: "آی‌اواس", macos: "مک", linux: "لینوکس", unknown: "نامشخص" }[os.toLowerCase()] ?? os}</span>
                    <span className="text-sm text-neutral-100">
                      {toPersianDigits(String(count))}
                    </span>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Tables row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top products */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-neutral-300">
              پربازدیدترین محصولات
            </h3>
            <Badge className="bg-neutral-800 text-neutral-400 text-xs px-2 py-1">
              {`${toPersianDigits(data.topProducts.length)} مورد`}
            </Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="admin-scroll-table w-full text-sm">
              <thead className="bg-neutral-900/50">
                <tr>
                  <th className="text-right p-2">محصول</th>
                  <th className="text-right p-2">بازدید</th>
                </tr>
              </thead>
              <tbody>
                {data.topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="py-6 text-center text-neutral-500">
                      داده‌ای موجود نیست
                    </td>
                  </tr>
                ) : (
                  data.topProducts.map((p) => (
                    <tr key={p.id} className="border-b border-neutral-800/30">
                      <td className="py-2 p-2 text-neutral-300">
                        {p.name}
                      </td>
                      <td className="py-2 p-2 text-neutral-100">
                        {toPersianDigits(String(p.views))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Contact channel clicks */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-neutral-300">
              کلیک‌های کانال تماس
            </h3>
            <Badge className="bg-neutral-800 text-neutral-400 text-xs px-2 py-1">
              {`${toPersianDigits(data.channelClicks.length)} مورد`}
            </Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="admin-scroll-table w-full text-sm">
              <thead className="bg-neutral-900/50">
                <tr>
                  <th className="text-right p-2">کانال</th>
                  <th className="text-right p-2">نوع</th>
                  <th className="text-right p-2">کلیک</th>
                </tr>
              </thead>
              <tbody>
                {data.channelClicks.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-neutral-500">
                      داده‌ای موجود نیست
                    </td>
                  </tr>
                ) : (
                  data.channelClicks.map((c) => (
                    <tr key={c.id} className="border-b border-neutral-800/30">
                      <td className="py-2 p-2 text-neutral-300">
                        {c.name}
                      </td>
                      <td className="py-2 p-2 text-neutral-500 text-xs">
                        {c.type}
                      </td>
                      <td className="py-2 p-2 text-neutral-100">
                        {toPersianDigits(String(c.clicks))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Out of stock */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-neutral-300">
            محصولات ناموجود (هشدار موجودی)
          </h3>
          <Badge className="bg-red-900/20 text-red-400 border border-red-700 text-xs px-2 py-1">
            {`${toPersianDigits(data.outOfStock.length)} مورد`}
          </Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="admin-scroll-table w-full text-sm">
            <thead className="bg-neutral-900/50">
              <tr>
                <th className="text-right p-2">محصول</th>
                <th className="text-right p-2">موجودی</th>
              </tr>
            </thead>
            <tbody>
              {data.outOfStock.length === 0 ? (
                <tr>
                  <td colSpan={2} className="py-6 text-center text-neutral-500">
                    همه محصولات موجودی دارند
                  </td>
                </tr>
              ) : (
                data.outOfStock.map((p) => (
                  <tr key={p.id} className="border-b border-neutral-800/30">
                    <td className="py-2 p-2 text-neutral-300">{p.name}</td>
                    <td className="py-2 p-2 text-red-400 font-semibold">
                      ۰
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}