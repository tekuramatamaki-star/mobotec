/**
 * Protected Admin Panel Shell — /admin/(panel)/layout.tsx
 *
 * Route group `(panel)` keeps the shell (sidebar + top bar) away from
 * `/admin/login`, which stays a clean full-screen page outside this group.
 * URLs are unaffected: group folders never appear in the route.
 *
 * - Gets the server session; the route-level guard (src/app/proxy.ts) already
 *   redirects unauthenticated requests to /admin/login.
 * - Passes the session to the client `AdminShell` (sidebar, top bar, logout).
 * - Renders the route's page as `children`.
 *
 * This route is rendered dynamically on every request because it reads the
 * session cookie and user-specific data.
 */
import type { Metadata } from 'next'

import { getSession } from '@/lib/auth/session'

import { AdminShell } from '../shell'

/**
 * The admin panel must never be indexed by search engines.
 */
export const metadata: Metadata = {
  title: "داشبورد | پنل مدیریت موبوتک",
  robots: { index: false, follow: false },
}

interface AdminSessionShape {
  id: string
  username: string
  email: string
  role: string
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = (await getSession()) ?? null

  return (
    <AdminShell
      session={session as AdminSessionShape | null}
    >
      {children}
    </AdminShell>
  )
}
