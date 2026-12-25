/**
 * Admin Dashboard — /admin/(panel)/page.tsx (URL: /admin)
 *
 * Live server-fetched data from Prisma via src/services/db/dashboard.ts:
 * KPI cards, quick actions, live panels (top products, recent products,
 * recent inquiries, recent activities, backup status, low stock alerts).
 * 100% Persian-First RTL UI (Vazirmatn, black/yellow theme, Persian digits,
 * Jalali dates).
 */
import { getDashboardKpi, getDashboardQuickActions } from "@/services/db/dashboard";
import { getDashboardTopProducts } from "@/services/db/dashboard";
import { getDashboardRecentProducts } from "@/services/db/dashboard";
import { getDashboardRecentInquiries } from "@/services/db/dashboard";
import { getDashboardRecentActivities } from "@/services/db/dashboard";
import { getDashboardBackupStatus } from "@/services/db/dashboard";
import { getDashboardLowStockAlerts } from "@/services/db/dashboard";
import { persianRoleLabel } from "@/lib/auth/roles";
import { formatJalaliDate, toPersianDigits } from "@/lib/persian";
import { activityActionLabel, activityEntityLabel, statusFaLabel } from "@/lib/activity-labels";
import { requireAdmin } from "@/lib/auth/guard";

import {
  LayoutDashboard,
  TrendingUp,
  AlertTriangle,
  Save,
  Activity,
  FolderPlus,
  Inbox,
} from "lucide-react";

// Custom Quick Action SVG Icons (clean outline, fill="none")
function AddProductIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M12 8v8" />
      <path d="M8 12h8" />
    </svg>
  );
}

function StockInIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
      <path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14" />
      <path d="m7.5 4.27 9 5.15" />
      <polyline points="3.29 7 12 12 20.71 7" />
      <line x1="12" y1="22" x2="12" y2="12" />
      <path d="M16 18h6" />
      <path d="M19 15v6" />
    </svg>
  );
}

function AddCategoryIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
      <path d="M12 10v6" />
      <path d="M9 13h6" />
    </svg>
  );
}

function ReviewRequestsIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
      <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
      <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
    </svg>
  );
}

const QUICK_ACTION_ICONS: Record<string, React.ElementType> = {
  Plus: AddProductIcon,
  Package: StockInIcon,
  FolderPlus: AddCategoryIcon,
  Inbox: ReviewRequestsIcon,
};

const QUICK_ACTION_BADGES: Record<string, string> = {
  Plus: "flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400 ring-1 ring-amber-500/20 transition-transform group-hover:scale-105",
  Package: "flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/10 text-sky-400 ring-1 ring-sky-500/20 transition-transform group-hover:scale-105",
  FolderPlus: "flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-400 ring-1 ring-violet-500/20 transition-transform group-hover:scale-105",
  Inbox: "flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 ring-1 ring-emerald-500/20 transition-transform group-hover:scale-105",
};

export default async function DashboardPage() {
  const admin = await requireAdmin();

  const [kpi, quickActions, topProducts, recentProducts, recentInquiries, recentActivities, backupStatus, lowStockAlerts] =
    await Promise.all([
      getDashboardKpi(),
      Promise.resolve(getDashboardQuickActions()),
      getDashboardTopProducts(5),
      getDashboardRecentProducts(5),
      getDashboardRecentInquiries(5),
      getDashboardRecentActivities(8),
      getDashboardBackupStatus(),
      getDashboardLowStockAlerts(5),
    ]);

  const statCards = [
    { label: "کل محصولات", value: toPersianDigits(kpi.totalProducts), icon: <LayoutDashboard size={20} className="text-yellow-400" /> },
    { label: "منتشر شده", value: toPersianDigits(kpi.publishedProducts), icon: <TrendingUp size={20} className="text-green-400" /> },
    { label: "پیش‌نویس", value: toPersianDigits(kpi.draftProducts), icon: <Save size={20} className="text-neutral-400" /> },
    { label: "ناموجود", value: toPersianDigits(kpi.outOfStock), icon: <AlertTriangle size={20} className="text-red-400" /> },
    { label: "کم‌موجود", value: toPersianDigits(kpi.lowStock), icon: <AlertTriangle size={20} className="text-yellow-400" /> },
    { label: "دسته‌بندی‌ها", value: toPersianDigits(kpi.totalCategories), icon: <FolderPlus size={20} className="text-blue-400" /> },
    { label: "برندها", value: toPersianDigits(kpi.totalBrands), icon: <Save size={20} className="text-indigo-400" /> },
    { label: "بازدید محصولات", value: toPersianDigits(kpi.totalViews), icon: <Activity size={20} className="text-purple-400" /> },
    { label: "درخواست‌های جدید", value: toPersianDigits(kpi.newInquiries), icon: <Inbox size={20} className="text-blue-400" /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-neutral-50">داشبورد مدیریت</h1>
        <p className="mt-1 text-neutral-400">
          خوش آمدید، <bdi className="font-medium text-neutral-300">{admin.username}</bdi> ({persianRoleLabel(admin.role)})
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        {statCards.map((card, index) => (
          <div key={card.label} className={`bg-neutral-900 border border-neutral-800 rounded-xl p-4 sm:p-5 ${index === statCards.length - 1 ? "col-span-2 md:col-span-1 lg:col-span-2" : ""}`}>
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm text-neutral-400">{card.label}</p>
              <div className="w-8 h-8 rounded-lg bg-yellow-400/10 flex items-center justify-center text-yellow-400">
                {card.icon}
              </div>
            </div>
            <p className="text-2xl font-bold text-neutral-50">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Quick actions */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-neutral-50">عملیات سریع</h2>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {quickActions.map((action) => {
            const Icon = QUICK_ACTION_ICONS[action.icon] || AddProductIcon;
            const badgeClass = QUICK_ACTION_BADGES[action.icon] || QUICK_ACTION_BADGES.Plus;
            return (
              <a
                key={action.label}
                href={action.href}
                className="group flex min-h-24 flex-col items-center justify-center gap-2 p-3 rounded-lg border border-neutral-700 bg-neutral-950/50 hover:border-yellow-400 hover:bg-neutral-900 transition-colors text-neutral-300"
              >
                <div className={badgeClass}>
                  <Icon />
                </div>
                <span className="text-sm text-center">{action.label}</span>
              </a>
            );
          })}
        </div>
      </div>

      {/* Live panels row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top viewed products */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-neutral-300">پربازدیدترین محصولات</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-sm">
              <thead className="bg-neutral-900/50">
                <tr>
                  <th className="align-middle whitespace-nowrap w-[58%] text-right p-2">محصول</th>
                  <th className="align-middle whitespace-nowrap text-right p-2">بازدید</th>
                  <th className="align-middle whitespace-nowrap text-right p-2">موجودی</th>
                </tr>
              </thead>
              <tbody>
                {topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-neutral-400">
                      داده‌ای موجود نیست
                    </td>
                  </tr>
                ) : (
                  topProducts.map((p) => (
                    <tr key={p.id} className="border-b border-neutral-800/30">
                      <td className="max-w-0 py-2 p-2 text-neutral-200 leading-6 break-words">{p.name}</td>
                      <td className="whitespace-nowrap py-2 p-2 text-neutral-100">{toPersianDigits(String(p.viewCount))}</td>
                      <td className="whitespace-nowrap py-2 p-2 text-neutral-400">{toPersianDigits(String(p.stock))}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent products */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-neutral-300">آخرین محصولات ثبت‌شده</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-sm">
              <thead className="bg-neutral-900/50">
                <tr>
                  <th className="align-middle whitespace-nowrap w-[58%] text-right p-2">محصول</th>
                  <th className="align-middle whitespace-nowrap text-right p-2">وضعیت</th>
                  <th className="align-middle whitespace-nowrap text-right p-2">تاریخ</th>
                </tr>
              </thead>
              <tbody>
                {recentProducts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-neutral-400">
                      داده‌ای موجود نیست
                    </td>
                  </tr>
                ) : (
                  recentProducts.map((p) => (
                    <tr key={p.id} className="border-b border-neutral-800/30">
                      <td className="max-w-0 py-2 p-2 text-neutral-200 leading-6 break-words">{p.name}</td>
                      <td className="whitespace-nowrap py-2 p-2 text-xs text-neutral-400">{statusFaLabel(p.status)}</td>
                      <td className="whitespace-nowrap py-2 p-2 text-xs text-neutral-400">{formatJalaliDate(p.createdAt, false)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent inquiries */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-neutral-300">آخرین درخواست‌های مشتریان</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-sm">
              <thead className="bg-neutral-900/50">
                <tr>
                  <th className="align-middle whitespace-nowrap w-[58%] text-right p-2">مشتری</th>
                  <th className="align-middle whitespace-nowrap text-right p-2">وضعیت</th>
                  <th className="align-middle whitespace-nowrap text-right p-2">تاریخ</th>
                </tr>
              </thead>
              <tbody>
                {recentInquiries.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-neutral-400">
                      داده‌ای موجود نیست
                    </td>
                  </tr>
                ) : (
                  recentInquiries.map((i) => (
                    <tr key={i.id} className="border-b border-neutral-800/30">
                      <td className="max-w-0 py-2 p-2 text-neutral-200 leading-6 break-words">{i.customerName}</td>
                      <td className="whitespace-nowrap py-2 p-2 text-xs text-neutral-400">{statusFaLabel(i.status)}</td>
                      <td className="whitespace-nowrap py-2 p-2 text-xs text-neutral-400">{formatJalaliDate(i.createdAt, false)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent activities + backup + low stock row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent activities */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-neutral-300">آخرین فعالیت مدیران</h3>
          </div>
          <div className="space-y-3">
            {recentActivities.length === 0 ? (
              <div className="py-6 text-center text-neutral-400">
                فعالیتی ثبت نشده است.
              </div>
            ) : (
              recentActivities.map((a) => (
                <div key={a.id} className="flex items-start gap-2 px-2 py-2 rounded-lg bg-neutral-950/50 hover:bg-neutral-900 transition-colors">
                  <span className="text-xs text-neutral-400 w-16">{activityActionLabel(a.action)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-neutral-200 leading-6 break-words">{activityEntityLabel(a.module)}</p>
                    <p className="text-xs text-neutral-400">
                      <span>{a.adminName === "admin" ? "مدیر" : a.adminName}</span><span aria-hidden="true" className="mx-1.5">•</span><span>{formatJalaliDate(a.createdAt, false)}</span>
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Backup status */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-neutral-300">وضعیت آخرین بکاپ</h3>
          </div>
          <div className="p-4 rounded-lg bg-neutral-950/50 border border-neutral-800">
            <p dir="ltr" title={backupStatus?.filename} className="mb-1 break-all text-left text-xs leading-5 text-neutral-400">{backupStatus?.filename ?? "هیچ بکاپی ثبت نشده است"}</p>
            <p className="text-xs text-neutral-400">
              {backupStatus ? `${statusFaLabel(backupStatus.status)} • ${formatJalaliDate(backupStatus.createdAt, false)}` : "—"}
            </p>
          </div>
        </div>

        {/* Low stock alerts */}
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 lg:col-span-1">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-neutral-300">هشدارهای کمبود موجودی</h3>
          </div>
          <div className="space-y-3">
            {lowStockAlerts.length === 0 ? (
              <div className="py-6 text-center text-neutral-400">
                هیچ هشدار کمبود موجودی نیست.
              </div>
            ) : (
              lowStockAlerts.map((a) => (
                <div key={a.id} className="px-2 py-2 rounded-lg bg-red-900/20 border border-red-800/50">
                  <p className="text-sm text-neutral-200 leading-6 break-words">{a.name}</p>
                  <p className="text-xs text-neutral-400">
                    موجودی: {toPersianDigits(String(a.stock))} / حدآستانه: {toPersianDigits(String(a.threshold))}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}