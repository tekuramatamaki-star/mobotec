'use client'

import { useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  LayoutDashboard,
  Package,
  Layers,
  Building2,
  PackageCheck,
  Phone,
  Mail,
  Palette,
  FileText,
  Image,
  Search,
  BarChart3,
  Save,
  Shield,
  Activity,
  Bell,
  Settings,
  Trash2,
  Menu,
  X,
  LogOut,
} from 'lucide-react'

import { formatJalaliDate } from '@/lib/persian'
import { persianRoleLabel, roleBadgeColor } from '@/lib/auth/roles'

interface AdminSessionShape {
  id: string
  username: string
  email: string
  role: string
}

/**
 * Admin shell: collapsible RTL sidebar + top bar.
 * Drawer state is client-side; everything else renders server-provided props.
 */
export function AdminShell({
  session,
  children,
}: {
  session: AdminSessionShape | null
  children: React.ReactNode
}) {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [query, setQuery] = useState('')
  const router = useRouter()
  const pathname = usePathname()

  // Auto-close the mobile drawer whenever the route changes (link clicks,
  // back/forward navigation, programmatic redirects). React's recommended
  // "adjust state during render" pattern is used instead of an effect so no
  // cascading render happens (react-hooks/set-state-in-effect).
  const [lastPathname, setLastPathname] = useState(pathname)
  if (lastPathname !== pathname) {
    setLastPathname(pathname)
    setDrawerOpen(false)
  }

  const navItems = [
    { label: 'داشبورد', href: '/admin', icon: LayoutDashboard },
    { label: 'محصولات', href: '/admin/products', icon: Package },
    { label: 'دسته‌بندی‌ها', href: '/admin/categories', icon: Layers },
    { label: 'برندها', href: '/admin/brands', icon: Building2 },
    { label: 'انبار و موجودی', href: '/admin/inventory', icon: PackageCheck },
    { label: 'راه‌های ارتباطی', href: '/admin/contacts', icon: Phone },
    { label: 'مشتریان و درخواست‌ها', href: '/admin/inquiries', icon: Mail },
    { label: 'ظاهر سایت', href: '/admin/appearance', icon: Palette },
    { label: 'مدیریت محتوا', href: '/admin/content', icon: FileText },
    { label: 'کتابخانه رسانه', href: '/admin/media', icon: Image },
    { label: 'مدیریت سئو', href: '/admin/seo', icon: Search },
    { label: 'آمار و گزارش‌ها', href: '/admin/analytics', icon: BarChart3 },
    { label: 'بکاپ و بازیابی', href: '/admin/backups', icon: Save },
    { label: 'کاربران و امنیت', href: '/admin/users', icon: Shield },
    { label: 'تاریخچه فعالیت‌ها', href: '/admin/logs', icon: Activity },
    { label: 'اعلان‌ها', href: '/admin/notifications', icon: Bell },
    { label: 'تنظیمات سیستم', href: '/admin/settings', icon: Settings },
    { label: 'سطل زباله', href: '/admin/trash', icon: Trash2 },
  ]

  /**
   * Persian breadcrumb label for the CURRENT `/admin/*` route.
   * Longest-prefix match against the sidebar items so `/admin/products/new`
   * resolves to «محصولات», plus a few detail/edit routes that are not in the
   * sidebar themselves.
   */
  const breadcrumbLabel = (path: string): string => {
    if (path === '/admin') return 'صفحه اصلی'
    // Explicit detail/edit routes first (more specific than their list route)
    const detailPrefixes: Array<{ prefix: string; label: string }> = [
      { prefix: '/admin/products/new', label: 'محصول جدید' },
      { prefix: '/admin/products/', label: 'ویرایش محصول' },
      { prefix: '/admin/categories/new', label: 'دسته‌بندی جدید' },
      { prefix: '/admin/brands/new', label: 'برند جدید' },
    ]
    for (const { prefix, label } of detailPrefixes) {
      if (path.startsWith(prefix)) return label
    }
    // Longest matching sidebar prefix (so /admin/products/[id] → محصولات)
    let best: { href: string; label: string } | null = null
    for (const item of navItems) {
      if (item.href === '/admin') continue
      if (path === item.href || path.startsWith(`${item.href}/`)) {
        if (!best || item.href.length > best.href.length) {
          best = { href: item.href, label: item.label }
        }
      }
    }
    if (best) return best.label
    return 'صفحه اصلی'
  }

  const currentLabel = breadcrumbLabel(pathname)
  const isDashboard = pathname === '/admin'

  async function handleLogout() {
    try {
      await fetch('/api/admin/auth/logout', { method: 'POST' })
    } catch {
      // ignore network errors — clear cookie anyway
    }
    router.push('/admin/login')
  }

  return (
    <div className="flex h-full w-full bg-neutral-950 text-neutral-50">
      {/*
        Sidebar (right edge in RTL).
        - Mobile: fixed drawer anchored to `right-0`; closed state translates
          +100% so it slides OFF-SCREEN to the right (negative would push it
          left, over the content).
        - Desktop (md+): `md:static` puts it back in the flex row so it occupies
          real space and the main column never sits underneath it.
      */}
      <aside
        className={`fixed inset-y-0 right-0 z-50 flex h-dvh w-80 max-w-[88vw] bg-neutral-900 border-l border-neutral-800 flex flex-col transition-transform duration-300 ${
          drawerOpen ? 'translate-x-0' : 'translate-x-full'
        } lg:static lg:z-auto lg:translate-x-0 lg:w-72 lg:shrink-0`}
        aria-label="منوی اصلی"
      >
        <div className="flex shrink-0 items-center justify-between p-4 border-b border-neutral-800">
          <div className="flex items-center gap-2">
            <img
              src="/brand/logo-icon.jpg"
              alt="موبوتک"
              className="size-9 rounded-xl"
              style={{ mixBlendMode: 'lighten' as const }}
            />
            <span className="font-bold text-yellow-400 text-lg">موبوتک</span>
          </div>
          <button
            onClick={() => setDrawerOpen(false)}
            className="p-1 text-neutral-400 hover:text-neutral-200 md:hidden"
            aria-label="بستن منو"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 pb-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon
            // Active state: exact match, or a child route (`/admin/products/…`).
            // `/admin` only matches itself so «محصولات» stays highlighted on
            // `/admin/products` instead of also matching the dashboard.
            const isActive =
              item.href === '/admin'
                ? pathname === '/admin'
                : pathname === item.href || pathname.startsWith(`${item.href}/`)
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setDrawerOpen(false)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-yellow-400/10 text-yellow-400 border-r-2 border-yellow-400'
                    : 'text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100'
                }`}
              >
                <Icon size={18} />
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="shrink-0 space-y-3 border-t border-neutral-800 bg-neutral-900 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-semibold px-2 py-1 rounded border ${roleBadgeColor(session?.role)}`}
            >
              {persianRoleLabel(session?.role)}
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-red-900/30 border border-red-900/50 text-red-300 hover:bg-red-900/50 hover:text-red-200 transition-colors text-sm font-medium"
          >
            <LogOut size={16} /> خروج
          </button>
        </div>
      </aside>

      {/* Mobile drawer overlay */}
      {drawerOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-label="صفحه‌جست"
        />
      )}

      {/* Main content area — sits beside the sidebar on desktop, full-width on mobile */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar — `flex-wrap` so the search field, Jalali clock and profile
            badge wrap to a second line instead of clipping off-screen at
            1024px–1280px with large system fonts / 125–150% zoom. */}
        <header className="min-w-0 flex flex-wrap items-center justify-between gap-3 p-4 border-b border-neutral-800 bg-neutral-950/80 backdrop-blur z-20 flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setDrawerOpen((o) => !o)}
              className="p-2 text-neutral-400 hover:text-neutral-100 md:hidden"
              aria-label="باز کردن منو"
            >
              <Menu size={20} />
            </button>
            <div className="hidden md:flex items-center gap-1 text-xs text-neutral-500 font-mono">
              {session ? session.username : '—'}
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Global search */}
            <div className="hidden lg:flex items-center">
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && query.trim()) router.push(`/admin/products?search=${encodeURIComponent(query.trim())}`) }}
                  placeholder="جستجو در پنل..."
                  className="pl-9 pr-3 py-1.5 bg-neutral-950 border border-neutral-700 rounded-full text-sm text-neutral-200 placeholder-neutral-500 focus:outline-none focus:border-yellow-400 w-full min-w-0 sm:w-64"
                  dir="rtl"
                />
              </div>
            </div>

            {/* Jalali date */}
            <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-neutral-900 border border-neutral-800 rounded-lg text-xs text-neutral-400 font-mono">
              {formatJalaliDate(new Date(), true)}
            </div>

            {/* Profile badge */}
            <div className="flex items-center gap-2 pl-4 border-l border-neutral-800">
              <div className="hidden md:flex flex-col items-end text-right">
                <span className="text-sm font-medium text-neutral-200">
                  {session?.username}
                </span>
                <span className="text-xs text-neutral-500">{persianRoleLabel(session?.role)}</span>
              </div>
              <div className="w-8 h-8 rounded-full bg-yellow-400 flex items-center justify-center text-neutral-950 font-semibold text-xs">
                {session?.username?.charAt(0) ?? '—'}
              </div>
            </div>
          </div>
        </header>

        {/* Breadcrumb — reflects the current /admin/* route dynamically */}
        <nav className="px-4 py-2 border-b border-neutral-800 bg-neutral-950/50 flex-shrink-0" aria-label="مسیر جاری">
          <div className="max-w-7xl mx-auto flex items-center gap-2 text-xs text-neutral-500">
            <Link href="/admin" className="hover:text-neutral-200">
              داشبورد
            </Link>
            {!isDashboard && (
              <>
                <span>/</span>
                <span className="text-neutral-300">{currentLabel}</span>
              </>
            )}
          </div>
        </nav>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8">
          {children}
        </main>
      </div>
    </div>
  )
}
