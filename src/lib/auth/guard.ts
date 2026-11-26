/**
 * Server-side authorization guard for the Mobotech admin panel.
 *
 * `requireAdmin(requiredRoleOrPermission?)` protects Server Components,
 * Server Actions, and Route Handlers. It redirects unauthenticated users to
 * `/admin/login` and rejects insufficient roles/permissions.
 *
 * Server-only by convention.
 */
import { NextResponse } from 'next/server'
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
 * Evaluates whether a session satisfies a role/permission requirement.
 * Shared by the page guard (`requireAdmin`) and the API guard
 * (`requireAdminApi`) so both use identical RBAC semantics.
 */
function isAuthorized(
  session: SessionAdmin,
  requiredRoleOrPermission?: string | string[],
): boolean {
  if (!requiredRoleOrPermission) return true

  const required = Array.isArray(requiredRoleOrPermission)
    ? requiredRoleOrPermission
    : [requiredRoleOrPermission]

  return required.some((req) => {
    if (meetsRole(session.role, req)) return true
    return hasPermission(session.permissions, req)
  })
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

  if (!isAuthorized(session, requiredRoleOrPermission)) {
    redirect('/admin/login')
  }

  return session
}

/** Result of an API authorization check: either the session or a response. */
export type ApiAuthResult =
  | { ok: true; session: SessionAdmin }
  | { ok: false; response: NextResponse }

/**
 * API-route variant of {@link requireAdmin}: returns `401`/`403` JSON instead
 * of redirecting to the HTML login page (redirects confuse `fetch` callers).
 *
 * @example
 * const auth = await requireAdminApi(['CONTENT_MANAGER', 'media:manage'])
 * if (!auth.ok) return auth.response
 * // auth.session is typed and non-null from here on
 */
export async function requireAdminApi(
  requiredRoleOrPermission?: string | string[],
): Promise<ApiAuthResult> {
  const session = await getSession()
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'احراز هویت لازم است' },
        { status: 401 },
      ),
    }
  }

  if (!isAuthorized(session, requiredRoleOrPermission)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'شما مجوز لازم برای این عملیات را ندارید' },
        { status: 403 },
      ),
    }
  }

  return { ok: true, session }
}
