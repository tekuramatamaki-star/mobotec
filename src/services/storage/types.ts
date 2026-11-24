/**
 * Storage Adapter abstraction (AGENTS.md rule 2).
 *
 * The rest of the application depends ONLY on this contract - never on a
 * concrete provider - so the backing storage (Telegram today, S3/R2/... later)
 * can be swapped without touching call sites.
 *
 * Security: implementations must return only `{ provider, fileId }`.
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
   * @returns The provider name and the provider's permanent file id.
   * @throws {Error} On provider/network failure - message is guaranteed to be
   *                 secret-free (no tokens, no provider file URLs).
   */
  uploadFile(
    file: Buffer,
    filename: string,
    mimeType: string,
  ): Promise<{ provider: string; fileId: string }>;

  /**
   * Optional best-effort deletion of a previously uploaded file.
   * Providers that cannot delete by file id simply omit this method.
   */
  deleteFile?(fileId: string): Promise<void>;
}
