/**
 * Admin Dashboard — /admin/(panel)/page.tsx (URL: /admin)
 *
 * Server-fetched overview with live counts from Prisma:
 * Products, Categories, Brands, Inquiries — rendered with Persian digits.
 */
import { getPrisma } from '@/lib/prisma'
import { formatJalaliDate, toPersianDigits } from '@/lib/persian'
import { requireAdmin } from '@/lib/auth/guard'

export default async function DashboardPage() {
  const admin = await requireAdmin()

  const [products, categories, brands, inquiries] = await Promise.all([
    getPrisma().product.count(),
    getPrisma().category.count(),
    getPrisma().brand.count(),
    getPrisma().inquiry.count(),
  ])

  const recentInquiries = await getPrisma().inquiry.findMany({
    take: 5,
    orderBy: { createdAt: 'desc' },
    include: { customer: true },
  })

  const statCards = [
    { label: 'محصولات', value: toPersianDigits(products), icon: '📦' },
    { label: 'دسته‌بندی‌ها', value: toPersianDigits(categories), icon: '🗂️' },
    { label: 'برندها', value: toPersianDigits(brands), icon: '🏷️' },
    { label: 'درخواست‌ها', value: toPersianDigits(inquiries), icon: '📨' },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-neutral-50">داشبورد</h1>
        <p className="mt-1 text-neutral-400">
          خوش آمدید، {admin.username} ({admin.role})
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-neutral-900 border border-neutral-800 rounded-xl p-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-neutral-400">{card.label}</p>
                <p className="text-2xl font-bold text-neutral-50 mt-1">
                  {card.value}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-yellow-400/10 flex items-center justify-center text-yellow-400">
                {card.icon}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Recent inquiries */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-neutral-50">آخرین درخواست‌ها</h2>
        </div>

        {recentInquiries.length === 0 ? (
          <div className="text-center py-8 text-neutral-500">
            درخواستی ثبت نشده است.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-800">
                  <th className="pb-2 text-neutral-400 font-medium">مشتری</th>
                  <th className="pb-2 text-neutral-400 font-medium">نوع</th>
                  <th className="pb-2 text-neutral-400 font-medium">وضعیت</th>
                  <th className="pb-2 text-neutral-400 font-medium">تاریخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800">
                {recentInquiries.map((inq) => (
                  <tr key={inq.id}>
                    <td className="py-3 text-neutral-300">
                      {inq.customer?.name ?? '—'}
                    </td>
                    <td className="py-3 text-neutral-400">{inq.type}</td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded text-xs font-medium bg-neutral-800 text-neutral-400">
                        {inq.status}
                      </span>
                    </td>
                    <td className="py-3 text-neutral-400 font-mono text-xs">
                      {formatJalaliDate(inq.createdAt, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
