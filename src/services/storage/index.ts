import { telegramStorage } from "./telegram";
import type { StorageProvider } from "./types";

export type { StorageProvider } from "./types";

/**
 * Registry of available storage backends. Add new providers here; call sites
 * keep importing from `@/services/storage` without knowing the implementation.
 */
const providers = {
  telegram: telegramStorage,
};

export type StorageProviderName = keyof typeof providers;

/**
 * Default storage service (AGENTS.md default provider: `"telegram"`).
 *
 * @example
 * const { provider, fileId } = await storage.uploadFile(buffer, "a.jpg", "image/jpeg");
 */
export const storage: StorageProvider = telegramStorage;

/**
 * Factory for selecting a storage provider by name.
 * Unknown names fail fast instead of returning `undefined`.
 */
export function getStorageProvider(
  name: StorageProviderName = "telegram",
): StorageProvider {
  const provider = providers[name];
  if (!provider) {
    throw new Error(`Unknown storage provider: ${String(name)}`);
  }
  return provider;
}

/** Outcome of {@link safeDeleteStoredFile}. */
export type FileCleanupStatus = "deleted" | "skipped" | "failed";

/**
 * Best-effort remote cleanup for a file whose DB record is being removed
 * (media library delete). NEVER throws: Telegram only allows `deleteMessage`
 * for 48h and may reject for other reasons, so a remote failure must never
 * prevent the PostgreSQL delete from succeeding — it is only logged.
 *
 * @param fileId    Permanent provider id (safe to log — never a URL/token).
 * @param messageId Provider container id stored at upload time; when absent
 *                  there is nothing to delete against, so the call is skipped.
 */
export async function safeDeleteStoredFile(
  fileId: string,
  options: { messageId?: bigint | null } = {},
): Promise<FileCleanupStatus> {
  if (options.messageId == null) return "skipped";
  if (typeof storage.deleteFile !== "function") return "skipped";
  try {
    await storage.deleteFile(fileId, { messageId: options.messageId });
    return "deleted";
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown error";
    console.warn(`[storage] best-effort cleanup skipped for ${fileId}: ${detail}`);
    return "failed";
  }
}
