import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";
import { getEnv } from "@/lib/env";

/**
 * Next.js + Prisma singleton (Prisma ORM 7).
 *
 * - The client is cached on `globalThis` so it survives Next.js dev hot-reload
 *   and is never instantiated twice per server process.
 * - Initialization is lazy: `createPrismaClient()` only runs on first use, so
 *   importing this module never crashes `next build` when env vars are absent
 *   (AGENTS.md rule 4).
 * - Prisma 7 requires a driver adapter (or `accelerateUrl`). We use `@prisma/adapter-pg`
 *   with the POOLED `DATABASE_URL`; migrations run over the DIRECT connection
 *   configured in `prisma7.config.ts`.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaPg({
    connectionString: getEnv().DATABASE_URL,
  });
  return new PrismaClient({ adapter });
}

/**
 * Returns the process-wide PrismaClient instance, creating it on first call.
 *
 * @throws {z.ZodError} when required environment variables are invalid.
 */
export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
}
