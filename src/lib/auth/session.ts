/**
 * Database-backed session management for the Mobotech admin panel.
 *
 * - Session token stored in an HttpOnly, SameSite=Lax cookie named
 *   `mobotec_admin_session`.
 * - The token (SHA-256 hashed) is validated against the `AdminSession` table.
 * - All functions are server-only by convention.
 */
import { cookies } from 'next/headers'
import { createHash, randomBytes } from 'node:crypto'

import { getPrisma } from '@/lib/prisma'

export const SESSION_COOKIE_NAME = 'mobotec_admin_session'

/// 7 days
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

export interface SessionAdmin {
  id: string
  email: string
  username: string
  role: string
  permissions: unknown
  isActive: boolean
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Creates an `AdminSession` record and returns the plaintext session token. */
export async function createSession(
  adminId: string,
  ip?: string,
  userAgent?: string,
): Promise<string> {
  const token = randomBytes(32).toString('hex')
  const tokenHash = hashToken(token)
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS)

  await getPrisma().adminSession.create({
    data: {
      token: tokenHash,
      adminId,
      expiresAt,
      ip,
      userAgent,
    },
  })

  return token
}

/**
 * Validates a raw session token against the `AdminSession` table and returns
 * the authenticated admin (or `null`).
 *
 * Token-based so it works in every server context — Server Components,
 * Route Handlers, and `proxy.ts` (where `next/headers`' `cookies()` is not
 * available; the proxy must read `request.cookies` itself).
 */
export async function getSessionFromToken(
  token: string | undefined,
): Promise<SessionAdmin | null> {
  if (!token) return null

  const tokenHash = hashToken(token)
  const session = await getPrisma().adminSession.findUnique({
    where: { token: tokenHash },
    include: { admin: true },
  })

  if (
    !session ||
    session.expiresAt < new Date() ||
    !session.admin ||
    !session.admin.isActive
  ) {
    return null
  }

  return {
    id: session.admin.id,
    email: session.admin.email,
    username: session.admin.username,
    role: session.admin.role,
    permissions: session.admin.permissions,
    isActive: session.admin.isActive,
  }
}

/**
 * Reads the session cookie (Server Components / Route Handlers only),
 * validates it, and returns the authenticated admin (or `null`).
 *
 * In `proxy.ts`, use `getSessionFromToken(request.cookies.get(...)?.value)`
 * instead — `next/headers` is unavailable there.
 */
export async function getSession(): Promise<SessionAdmin | null> {
  const cookieStore = await cookies()
  return getSessionFromToken(cookieStore.get(SESSION_COOKIE_NAME)?.value)
}

/** Sets the session cookie on the current response (call in Route Handlers). */
export function setSessionCookie(
  token: string,
  expiresAt: Date,
): string {
  const value = `${SESSION_COOKIE_NAME}=${token}; Path=/; SameSite=Lax; HttpOnly; Max-Age=${Math.floor(
    (expiresAt.getTime() - Date.now()) / 1000,
  )}; ${process.env.NODE_ENV === 'production' ? 'Secure' : ''}`
  return value
}

/** Returns a `Set-Cookie` header value that clears the session cookie. */
export function clearSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; SameSite=Lax; HttpOnly; Max-Age=0; ${process.env.NODE_ENV === 'production' ? 'Secure' : ''}`
}

/** Deletes the server-side session record and clears the cookie. */
export async function destroySession(token?: string): Promise<void> {
  if (token) {
    await getPrisma().adminSession
      .delete({ where: { token: hashToken(token) } })
      .catch(() => {
        // session may already be gone
      })
  }
}

/** Reads the raw session token from the cookie (used by login/logout routes). */
export async function readSessionToken(): Promise<string | undefined> {
  const cookieStore = await cookies()
  return cookieStore.get(SESSION_COOKIE_NAME)?.value
}
