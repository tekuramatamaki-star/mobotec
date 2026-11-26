/**
 * Seed script for the Mobotech admin panel.
 *
 * Creates an initial `SUPER_ADMIN` user if none exists, using
 * `ADMIN_INITIAL_PASSWORD` from env (fallback `Mobotec@1405`).
 *
 * Run with: `npx tsx prisma/seed.ts` (wired as `npm run db:seed`).
 * Requires `DATABASE_URL`/`DIRECT_URL` to be valid.
 */
import "dotenv/config"

import { getPrisma } from "@/lib/prisma"
import { hashPassword, serializePasswordHash } from "@/lib/auth/password"

const ADMIN_USERNAME = process.env.ADMIN_INITIAL_USERNAME ?? 'admin'
const ADMIN_EMAIL = process.env.ADMIN_INITIAL_EMAIL ?? 'admin@mobotec.local'
const ADMIN_PASSWORD = process.env.ADMIN_INITIAL_PASSWORD ?? 'Mobotec@1405'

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

  const { salt, hash } = await hashPassword(ADMIN_PASSWORD)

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
  console.log(`[seed] Initial password: ${ADMIN_PASSWORD}`)
  console.log('[seed] ⚠️  Change this password after first login.')
}

main().catch((error) => {
  console.error('[seed] Failed:', error)
  process.exit(1)
})
