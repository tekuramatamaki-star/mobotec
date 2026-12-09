import { z } from "zod";

/**
 * Runtime environment schema (AGENTS.md rule 4).
 *
 * Validation is intentionally LAZY: importing this module never throws, so
 * `next build`, `tsc --noEmit` and `eslint` keep working in environments where
 * runtime-only variables (e.g. TELEGRAM_*) are not set. The first call to
 * `getEnv()` performs the actual zod validation and fails fast with a precise
 * error listing every missing/invalid variable.
 */
const envSchema = z.object({
  /** Pooled connection (Supabase/pgbouncer) - used by PrismaClient at runtime. */
  DATABASE_URL: z.url(),
  /** Direct connection - used by Prisma Migrate / CLI (see prisma7.config.ts). */
  DIRECT_URL: z.url(),
  /**
   * Telegram bot token - server-side only, never exposed to the browser.
   *
   * Normalized on read: a stray newline/space (common when the value is
   * pasted into .env) or accidental surrounding quotes would otherwise be
   * interpolated verbatim into `api.telegram.org/bot<TOKEN>/...` and make
   * every getFile/download fail with 404.
   */
  TELEGRAM_BOT_TOKEN: z
    .string()
    .transform((value) => value.trim().replace(/^["'](.*)["']$/, "$1").trim())
    .refine((value) => value.length > 0, "TELEGRAM_BOT_TOKEN must not be empty"),
  /** Telegram channel/chat id where media files are uploaded. */
  TELEGRAM_CHANNEL_ID: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | undefined;

/**
 * Returns the validated environment variables, parsing them on first access.
 *
 * @throws {z.ZodError} when any required variable is missing or malformed.
 */
export function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = envSchema.parse(process.env);
  }
  return cachedEnv;
}
