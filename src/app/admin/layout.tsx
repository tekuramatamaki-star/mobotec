/**
 * Protected Admin Panel Shell — /admin/layout.tsx
 *
 * - Gets the server session; the route-level guard (src/app/proxy.ts) already
 *   redirects unauthenticated requests to /admin/login.
 * - Passes the session to the client `AdminShell` (sidebar, top bar, logout).
 * - Renders the route's page as `children`.
 *
 * All /admin/* pages except /admin/login are protected by `proxy.ts`.
 *
 * This route is rendered dynamically on every request because it reads the
 * session cookie and user-specific data.
 */
import { getSession } from '@/lib/auth/session'

import { AdminShell } from './shell'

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
