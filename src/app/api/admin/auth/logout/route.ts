/**
 * POST /api/admin/auth/logout
 *
 * Destroys the server-side `AdminSession` and clears the
 * `mobotec_admin_session` cookie.
 */
import { NextResponse } from 'next/server'

import { destroySession, readSessionToken, clearSessionCookie } from '@/lib/auth/session'

export async function POST() {
  const token = await readSessionToken()
  await destroySession(token)

  return NextResponse.json(
    { ok: true },
    {
      status: 200,
      headers: {
        'Set-Cookie': clearSessionCookie(),
      },
    },
  )
}
