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
