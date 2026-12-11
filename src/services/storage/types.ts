/**
 * Storage Adapter abstraction (AGENTS.md rule 2).
 *
 * The rest of the application depends ONLY on this contract - never on a
 * concrete provider - so the backing storage (Telegram today, S3/R2/... later)
 * can be swapped without touching call sites.
 *
 * Security: implementations must return only `{ provider, fileId }` plus the
 * provider's own opaque message reference (never a URL, never a secret).
 * Full URLs (and any provider secrets such as TELEGRAM_BOT_TOKEN) must never
 * leave the server - delivery goes through the media proxy Route Handler.
 */
export interface StorageProvider {
  /**
   * Uploads a binary file and returns its permanent reference.
   *
   * @param file       Raw file bytes (server-side Buffer only).
   * @param filename   Original filename, forwarded to the provider.
   * @param mimeType   MIME type of the file, forwarded to the provider.
   * @returns The provider name, the provider's permanent file id, and — when
   *          the provider stores files inside a deletable container (Telegram
   *          message) — that container's opaque id for later cleanup.
   * @throws {Error} On provider/network failure - message is guaranteed to be
   *                 secret-free (no tokens, no provider file URLs).
   */
  uploadFile(
    file: Buffer,
    filename: string,
    mimeType: string,
  ): Promise<{ provider: string; fileId: string; messageId?: bigint | null }>;

  /**
   * Optional best-effort deletion of a previously uploaded file.
   * Providers that cannot delete by file id simply omit this method.
   *
   * Telegram has no "delete by file_id" API — it can only remove the message
   * that carries the file — so callers must pass the stored `messageId`.
   * With no `messageId` the call is a no-op.
   *
   * @throws {Error} Secret-free message; callers are expected to catch, log
   *                 and ignore it (deleting the DB record must always win).
   */
  deleteFile?(
    fileId: string,
    context?: { messageId?: bigint | null },
  ): Promise<void>;
}
