/**
 * Seed script for the Mobotech admin panel.
 *
 * Creates an initial `SUPER_ADMIN` user if none exists, using the required
 * `ADMIN_INITIAL_PASSWORD` env var (no hardcoded fallback — must be ≥ 12 chars).
 *
 * Run with: `npx tsx prisma/seed.ts` (wired as `npm run db:seed`).
 * Requires `DATABASE_URL`/`DIRECT_URL` to be valid.
 */
import "dotenv/config"

import { getPrisma } from "@/lib/prisma"
import { hashPassword, serializePasswordHash } from "@/lib/auth/password"

// Guard: refuse to run in production unless ALLOW_PROD_SEED is explicitly true
if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SEED !== 'true') {
  throw new Error(
    'Seed execution is disabled in production. Set ALLOW_PROD_SEED=true to enable.',
  )
}

/**
 * No hardcoded fallback: the initial admin password must come from the
 * `ADMIN_INITIAL_PASSWORD` env var and be strong enough (≥ 12 chars).
 * The value itself is never logged.
 */
function requireAdminPassword(): string {
  const password = process.env.ADMIN_INITIAL_PASSWORD
  if (!password) {
    throw new Error(
      'ADMIN_INITIAL_PASSWORD environment variable is required. ' +
        'Set it to a strong password (minimum 12 characters) and re-run the seed.',
    )
  }
  if (password.length < 12) {
    throw new Error(
      'ADMIN_INITIAL_PASSWORD must be at least 12 characters long ' +
        `(current length: ${password.length}). Provide a stronger password.`,
    )
  }
  return password
}

const adminPassword = requireAdminPassword()

const ADMIN_USERNAME = process.env.ADMIN_INITIAL_USERNAME ?? 'admin'
const ADMIN_EMAIL = process.env.ADMIN_INITIAL_EMAIL ?? 'admin@mobotec.local'

async function main() {
  const prisma = getPrisma()

  const existing = await prisma.adminUser.findFirst({
    where: { role: 'SUPER_ADMIN' },
  })

  if (existing) {
    console.log(
      `[seed] SUPER_ADMIN already exists (id: ${existing.id}, username: ${existing.username}). Skipping.`,
    )
    return
  }

  const { salt, hash } = await hashPassword(adminPassword)

  const user = await prisma.adminUser.create({
    data: {
      email: ADMIN_EMAIL,
      username: ADMIN_USERNAME,
      // Must be `salt.hash` — the login route parses the stored value with
      // `split('.')` to recover both halves for constant-time verification.
      passwordHash: serializePasswordHash({ salt, hash }),
      role: 'SUPER_ADMIN',
      permissions: {},
      isActive: true,
      twoFactorEnabled: false,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
    },
  })

  console.log(
    `[seed] Created SUPER_ADMIN (id: ${user.id}, username: ${user.username}, email: ${user.email})`,
  )
}

main().catch((error) => {
  console.error('[seed] Failed:', error)
  process.exit(1)
})
