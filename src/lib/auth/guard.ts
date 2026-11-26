/**
 * Server-side authorization guard for the Mobotech admin panel.
 *
 * `requireAdmin(requiredRoleOrPermission?)` protects Server Components,
 * Server Actions, and Route Handlers. It redirects unauthenticated users to
 * `/admin/login` and rejects insufficient roles/permissions.
 *
 * Server-only by convention.
 */
import { redirect } from 'next/navigation'

import { getSession } from '@/lib/auth/session'
import type { SessionAdmin } from '@/lib/auth/session'

/// Role hierarchy: higher index = more privileged.
const ROLE_RANK: Record<string, number> = {
  VIEWER: 0,
  SEO_MANAGER: 1,
  CONTENT_MANAGER: 2,
  INVENTORY_MANAGER: 3,
  PRODUCT_MANAGER: 4,
  ADMIN: 5,
  SUPER_ADMIN: 6,
}

function meetsRole(userRole: string, required: string): boolean {
  return (ROLE_RANK[userRole] ?? -1) >= (ROLE_RANK[required] ?? -1)
}

function hasPermission(
  permissions: unknown,
  required: string,
): boolean {
  if (!permissions || typeof permissions !== 'object') return false
  const obj = permissions as Record<string, unknown>
  return Boolean(obj[required])
}

/**
 * Ensures the current request is authenticated (and optionally authorized).
 *
 * - No role/permission required: any active admin session passes.
 * - A single role string: user's role must be >= required in hierarchy.
 *   e.g. `requireAdmin('SUPER_ADMIN')`.
 *   Role strings can also match permission keys stored in `AdminUser.permissions`
 *   (e.g. `requireAdmin('products:delete')`).
 * - An array: user must satisfy at least one entry.
 *
 * Returns the resolved `SessionAdmin` on success; redirects to `/admin/login`
 * otherwise (or throws a 403-style redirect when authenticated but unauthorized).
 *
 * @example const admin = await requireAdmin()
 * @example const admin = await requireAdmin('SUPER_ADMIN')
 * @example const admin = await requireAdmin(['products:delete', 'SUPER_ADMIN'])
 */
export async function requireAdmin(
  requiredRoleOrPermission?: string | string[],
): Promise<SessionAdmin> {
  const session = await getSession()
  if (!session) {
    redirect('/admin/login')
  }

  if (requiredRoleOrPermission) {
    const required = Array.isArray(requiredRoleOrPermission)
      ? requiredRoleOrPermission
      : [requiredRoleOrPermission]

    const satisfied = required.some((req) => {
      if (meetsRole(session.role, req)) return true
      return hasPermission(session.permissions, req)
    })

    if (!satisfied) {
      redirect('/admin/login')
    }
  }

  return session
}
