/**
 * Next.js 16 `proxy` (replaces `middleware`).
 *
 * Protects every `/admin/*` route server-side, except `/admin/login`.
 * Unauthenticated requests are redirected to `/admin/login`; already-authenticated
 * requests to `/admin/login` are redirected to `/admin`.
 *
 * This is the primary route-level protection. `requireAdmin()` in
 * `src/lib/auth/guard.ts` provides defense-in-depth inside pages/actions.
 */
import { NextRequest, NextResponse } from 'next/server'

import { getSession } from '@/lib/auth/session'

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Only protect the admin area.
  if (!pathname.startsWith('/admin')) {
    return NextResponse.next()
  }

  // Login page is always public.
  if (pathname === '/admin/login' || pathname === '/admin/login/') {
    const session = await getSession()
    if (session) {
      return NextResponse.redirect(new URL('/admin', req.nextUrl))
    }
    return NextResponse.next()
  }

  // All other /admin/* routes require a valid session.
  const session = await getSession()
  if (!session) {
    return NextResponse.redirect(new URL('/admin/login', req.nextUrl))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/admin/:path*'],
}
