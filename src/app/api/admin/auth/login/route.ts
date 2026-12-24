/**
 * POST /api/admin/auth/login
 *
 * Authenticates an admin user (by email or username), enforces lockout /
 * rate-limiting via `failedLoginAttempts` / `lockedUntil`, and on success
 * creates an `AdminSession` + sets the HttpOnly `mobotec_admin_session` cookie.
 *
 * Body (JSON): { emailOrUsername: string, password: string }
 */
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'

import { getPrisma } from '@/lib/prisma'
import { verifyPassword } from '@/lib/auth/password'
import { createSession, setSessionCookie } from '@/lib/auth/session'
import { rateLimitExceeded, recordRateLimitHit } from '@/lib/rate-limit'

const loginSchema = z.object({
  emailOrUsername: z
    .string()
    .min(1, 'نام کاربری یا ایمیل الزامی است')
    .trim(),
  password: z.string().min(1, 'رمز عبور الزامی است'),
})

/// Lockout threshold: lock after N failed attempts.
const MAX_FAILED_ATTEMPTS = 5
/// Lockout duration: 15 minutes.
const LOCKOUT_FOR_MS = 15 * 60 * 1000
/// Per-IP brake: failed logins from one address, across all accounts.
/// Generous on purpose (shared NAT/office IPs) — the per-account
/// lockout above stays the strict limit.
const MAX_IP_FAILED_ATTEMPTS = 20
const IP_WINDOW_MS = 15 * 60 * 1000

export async function POST(req: NextRequest) {
  let ip: string | undefined
  try {
    ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip')?.trim() ||
      undefined
  } catch {
    // ignore
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json(
      { error: 'درخواست نامعتبر است' },
      { status: 400 },
    )
  }

  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten().fieldErrors },
      { status: 400 },
    )
  }

  const { emailOrUsername, password } = parsed.data

  const ipKey = ip ? `login:${ip}` : null
  if (ipKey && rateLimitExceeded(ipKey, MAX_IP_FAILED_ATTEMPTS, IP_WINDOW_MS)) {
    return NextResponse.json(
      { error: 'تعداد تلاش‌های ورود از این آدرس زیاد است؛ کمی بعد دوباره تلاش کنید' },
      { status: 429 },
    )
  }

  const admin = await getPrisma().adminUser.findFirst({
    where: {
      OR: [
        { email: emailOrUsername },
        { username: emailOrUsername },
      ],
    },
  })

  // Constant-time delay even when user not found, to prevent user enumeration.
  const notFoundHash = await verifyPassword(password, {
    salt: '0'.repeat(32),
    hash: '0'.repeat(128),
  })
  void notFoundHash

  if (!admin) {
    if (ipKey) recordRateLimitHit(ipKey, IP_WINDOW_MS)
    return NextResponse.json(
      { error: 'نام کاربری یا رمز عبور اشتباه است' },
      { status: 401 },
    )
  }

  // Lockout check.
  if (admin.lockedUntil && admin.lockedUntil > new Date()) {
    return NextResponse.json(
      {
        error: 'حساب کاربری به دلیل تلاش ناموفق متعدد مسدود شده است',
        lockedUntil: admin.lockedUntil.toISOString(),
      },
      { status: 403 },
    )
  }

  const passwordValid = await verifyPassword(password, {
    salt: admin.passwordHash.split('.')[0] ?? '',
    hash: admin.passwordHash.split('.')[1] ?? admin.passwordHash,
  })

  if (!passwordValid) {
    if (ipKey) recordRateLimitHit(ipKey, IP_WINDOW_MS)
    // Increment failure counter and possibly lock.
    const newAttempts = (admin.failedLoginAttempts ?? 0) + 1
    const updateData: Record<string, unknown> = {
      failedLoginAttempts: newAttempts,
    }
    if (newAttempts >= MAX_FAILED_ATTEMPTS) {
      updateData.lockedUntil = new Date(Date.now() + LOCKOUT_FOR_MS)
    }
    await getPrisma().adminUser.update({
      where: { id: admin.id },
      data: updateData,
    })

    return NextResponse.json(
      {
        error: 'نام کاربری یا رمز عبور اشتباه است',
        remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - newAttempts),
      },
      { status: 401 },
    )
  }

  // Deactivated accounts never get a session (same generic error).
  if (!admin.isActive) {
    if (ipKey) recordRateLimitHit(ipKey, IP_WINDOW_MS)
    return NextResponse.json(
      { error: 'نام کاربری یا رمز عبور اشتباه است' },
      { status: 401 },
    )
  }

  // Success: reset failure counter / lock, update last login.
  await getPrisma().adminUser.update({
    where: { id: admin.id },
    data: {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
    },
  })

  const token = await createSession(admin.id, ip, req.headers.get('user-agent') ?? undefined)
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

  return NextResponse.json(
    {
      ok: true,
      user: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        role: admin.role,
      },
    },
    {
      status: 200,
      headers: {
        'Set-Cookie': setSessionCookie(token, expiresAt),
      },
    },
  )
}
