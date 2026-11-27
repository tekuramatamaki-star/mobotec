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
import { requireAdmin } from "@/lib/auth/guard";

import {
  LayoutDashboard,
  Plus,
  Package,
  FolderPlus,
  Inbox,
  ShoppingCart,
  Activity,
  TrendingUp,
  AlertTriangle,
  Save,
} from "lucide-react";

const ICON_MAP: Record<string, React.ElementType> = {
  Plus,
  Package,
  FolderPlus,
  Inbox,
  ShoppingCart,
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
    { label: "منتشرشده", value: toPersianDigits(kpi.publishedProducts), icon: <TrendingUp size={20} className="text-green-400" /> },
    { label: "پیش‌نویس", value: toPersianDigits(kpi.draftProducts), icon: <Save size={20} className="text-neutral-400" /> },
    { label: "ناموجود", value: toPersianDigits(kpi.outOfStock), icon: <AlertTriangle size={20} className="text-red-400" /> },
    { label: "کم‌موجود", value: toPersianDigits(kpi.lowStock), icon: <AlertTriangle size={20} className="text-yellow-400" /> },
    { label: "دسته‌بندی‌ها", value: toPersianDigits(kpi.totalCategories), icon: <FolderPlus size={20} className="text-blue-400" /> },
    { label: "برندها", value: toPersianDigits(kpi.totalBrands), icon: <Save size={20} className="text-indigo-400" /> },
    { label: "بازدیدها", value: toPersianDigits(kpi.totalViews), icon: <Activity size={20} className="text-purple-400" /> },
    { label: "درخواست‌های جدید", value: toPersianDigits(kpi.newInquiries), icon: <Inbox size={20} className="text-blue-400" /> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-neutral-50">داشبورد مدیریت</h1>
        <p className="mt-1 text-neutral-400">
          خوش آمدید، {admin.username} ({persianRoleLabel(admin.role)})
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {statCards.map((card, idx) => (
          <div key={card.label} className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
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
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-neutral-50">عملیات سریع</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {quickActions.map((action) => {
            const Icon = ICON_MAP[action.icon] || Plus;
            return (
              <a
                key={action.label}
                href={action.href}
                className="flex flex-col items-center gap-2 p-3 rounded-lg border border-neutral-700 bg-neutral-950/50 hover:border-yellow-400 hover:bg-neutral-900 transition-colors text-neutral-300"
              >
                <Icon size={18} className={`text-yellow-400 ${action.color.split(' ')[0]}`} />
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
            <table className="w-full text-sm">
              <thead className="bg-neutral-900/50">
                <tr>
                  <th className="text-right p-2">محصول</th>
                  <th className="text-right p-2">بازدید</th>
                  <th className="text-right p-2">موجودی</th>
                </tr>
              </thead>
              <tbody>
                {topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-neutral-500">
                      داده‌ای موجود نیست
                    </td>
                  </tr>
                ) : (
                  topProducts.map((p) => (
                    <tr key={p.id} className="border-b border-neutral-800/30">
                      <td className="py-2 p-2 text-neutral-300 truncate max-w-xs">{p.name}</td>
                      <td className="py-2 p-2 text-neutral-100">{toPersianDigits(String(p.viewCount))}</td>
                      <td className="py-2 p-2 text-neutral-500">{p.stock}</td>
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
            <table className="w-full text-sm">
              <thead className="bg-neutral-900/50">
                <tr>
                  <th className="text-right p-2">محصول</th>
                  <th className="text-right p-2">وضعیت</th>
                  <th className="text-right p-2">تاریخ</th>
                </tr>
              </thead>
              <tbody>
                {recentProducts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-neutral-500">
                      داده‌ای موجود نیست
                    </td>
                  </tr>
                ) : (
                  recentProducts.map((p) => (
                    <tr key={p.id} className="border-b border-neutral-800/30">
                      <td className="py-2 p-2 text-neutral-300 truncate max-w-xs">{p.name}</td>
                      <td className="py-2 p-2 text-neutral-500 text-xs">{p.status}</td>
                      <td className="py-2 p-2 text-neutral-400 text-xs">{formatJalaliDate(p.createdAt, false)}</td>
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
            <table className="w-full text-sm">
              <thead className="bg-neutral-900/50">
                <tr>
                  <th className="text-right p-2">مشتری</th>
                  <th className="text-right p-2">وضعیت</th>
                  <th className="text-right p-2">تاریخ</th>
                </tr>
              </thead>
              <tbody>
                {recentInquiries.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-neutral-500">
                      داده‌ای موجود نیست
                    </td>
                  </tr>
                ) : (
                  recentInquiries.map((i) => (
                    <tr key={i.id} className="border-b border-neutral-800/30">
                      <td className="py-2 p-2 text-neutral-300 truncate max-w-xs">{i.customerName}</td>
                      <td className="py-2 p-2 text-neutral-500 text-xs">{i.status}</td>
                      <td className="py-2 p-2 text-neutral-400 text-xs">{formatJalaliDate(i.createdAt, false)}</td>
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
              <div className="py-6 text-center text-neutral-500">
                فعالیت‌ای ثبت نشده است.
              </div>
            ) : (
              recentActivities.map((a) => (
                <div key={a.id} className="flex items-start gap-2 px-2 py-2 rounded-lg bg-neutral-950/50 hover:bg-neutral-900 transition-colors">
                  <span className="text-xs text-neutral-500 w-16">{a.action}</span>
                  <div className="flex-1">
                    <p className="text-sm text-neutral-300 truncate">{a.module}</p>
                    <p className="text-xs text-neutral-500">
                      {a.adminName} • {formatJalaliDate(a.createdAt, false)}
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
            <p className="text-sm text-neutral-400 mb-1">{backupStatus?.filename ?? "هیچ بکابی ثبت نشده است"}</p>
            <p className="text-xs text-neutral-500">
              {backupStatus ? `${backupStatus.status} • ${formatJalaliDate(backupStatus.createdAt, false)}` : "—"}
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
              <div className="py-6 text-center text-neutral-500">
                هیچ هشدار کمبود موجودی نیست.
              </div>
            ) : (
              lowStockAlerts.map((a) => (
                <div key={a.id} className="px-2 py-2 rounded-lg bg-red-900/20 border border-red-800/50">
                  <p className="text-sm text-neutral-300 truncate">{a.name}</p>
                  <p className="text-xs text-neutral-500">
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