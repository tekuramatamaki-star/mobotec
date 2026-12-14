import { getEnv } from "@/lib/env";

import type { StorageProvider } from "./types";

/**
 * Telegram storage provider (AGENTS.md rule 2).
 *
 * Uses the Bot API directly through native `fetch` - no bot framework needed:
 *  - Upload:  `sendDocument` (keeps the original quality - no Telegram re-compression)
 *             and returns the permanent `file_id`.
 *  - Delivery: never happens here; the media proxy Route Handler
 *              (`src/app/api/media/[fileId]/route.ts`) resolves `getFile` and
 *              streams bytes to the browser.
 *
 * SECURITY: TELEGRAM_BOT_TOKEN and `api.telegram.org/file/bot...` URLs must
 * never appear in errors, logs or responses. Every message built from external
 * input passes through `redactSecrets()` as a final safety net.
 */
const TELEGRAM_API_BASE = "https://api.telegram.org";

interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  error_code?: number;
  description?: string;
}

interface TelegramMessage {
  /** `sendDocument` result id — kept for best-effort `deleteMessage` cleanup. */
  message_id?: number;
  document?: { file_id?: string };
  /**
   * Telegram classifies `.webp` uploads as stickers: `sendDocument` still
   * succeeds and stores the bytes byte-exact (verified: a 1600×380 WebP comes
   * back 1600×380, same size), but the media lands under `result.sticker`
   * instead of `result.document`. Without this field every WebP upload would
   * fail with "no document.file_id" (this is what broke the banner cropper).
   */
  sticker?: { file_id?: string };
}

/** Replaces the bot token anywhere it might appear inside an error message. */
function redactSecrets(message: string, token: string): string {
  if (!token) return message;
  return message.split(token).join("[redacted]");
}

/**
 * Builds a secret-free error from an unknown thrown value.
 * The original message is kept for debuggability but scrubbed first.
 */
function toSafeError(context: string, error: unknown, token: string): Error {
  const detail = error instanceof Error ? error.message : String(error);
  return new Error(redactSecrets(`${context}: ${detail}`, token));
}

export const telegramStorage: StorageProvider = {
  async uploadFile(file, filename, mimeType) {
    const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHANNEL_ID: chatId } = getEnv();

    const form = new FormData();
    form.append("chat_id", chatId);
    // Blob (not raw Buffer) so undici encodes proper multipart binary data.
    // `new Uint8Array(file)` copies into an ArrayBuffer-backed view, which is
    // what BlobPart requires under strict TS (Buffer is ArrayBufferLike).
    form.append(
      "document",
      new Blob([new Uint8Array(file)], { type: mimeType }),
      filename,
    );

    let response: Response;
    try {
      response = await fetch(`${TELEGRAM_API_BASE}/bot${token}/sendDocument`, {
        method: "POST",
        body: form,
      });
    } catch (error) {
      throw toSafeError(
        "Telegram storage: network error while uploading",
        error,
        token,
      );
    }

    let payload: TelegramApiResponse<TelegramMessage>;
    try {
      payload = (await response.json()) as TelegramApiResponse<TelegramMessage>;
    } catch {
      // Never include the request URL - it contains the bot token.
      throw new Error(
        `Telegram storage: sendDocument returned a non-JSON response (HTTP ${response.status}).`,
      );
    }

    if (!payload.ok) {
      const code = payload.error_code ? ` [code ${payload.error_code}]` : "";
      const description = payload.description ?? "unknown Telegram error";
      throw new Error(
        redactSecrets(
          `Telegram storage: sendDocument failed${code}: ${description}`,
          token,
        ),
      );
    }

    // `.webp` files come back as `sticker`, everything else as `document`
    // (see TelegramMessage). Either way this is the permanent reference.
    const fileId =
      payload.result?.document?.file_id ?? payload.result?.sticker?.file_id;
    if (!fileId) {
      throw new Error(
        "Telegram storage: sendDocument succeeded but Telegram returned no media file_id (neither document nor sticker).",
      );
    }

    // Channel post id — stored by the caller so the message (and with it the
    // file) can later be removed best-effort. Not a secret, but not a URL
    // either; it is meaningless without the bot token.
    const rawMessageId = payload.result?.message_id;
    const messageId =
      typeof rawMessageId === "number" && Number.isSafeInteger(rawMessageId)
        ? BigInt(rawMessageId)
        : null;

    // Only the permanent reference leaves this module - never a URL.
    return { provider: "telegram", fileId, messageId };
  },

  /**
   * Best-effort removal: Telegram cannot delete a file by `file_id`, only the
   * message that carries it — hence the required `messageId`. Telegram also
   * refuses `deleteMessage` for posts older than 48h; that error is thrown
   * (secret-free) so the caller can log it and carry on with the DB delete.
   */
  async deleteFile(_fileId, context) {
    const messageId = context?.messageId;
    if (messageId == null) return; // nothing to delete against

    const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHANNEL_ID: chatId } = getEnv();

    let payload: TelegramApiResponse<{ message_id?: number }>;
    try {
      const response = await fetch(`${TELEGRAM_API_BASE}/bot${token}/deleteMessage`, {
        method: "POST",
        body: new URLSearchParams({
          chat_id: chatId,
          message_id: String(messageId),
        }),
      });
      payload = (await response.json()) as TelegramApiResponse<{ message_id?: number }>;
    } catch (error) {
      throw toSafeError(
        "Telegram storage: network error while deleting message",
        error,
        token,
      );
    }

    if (!payload.ok) {
      const code = payload.error_code ? ` [code ${payload.error_code}]` : "";
      const description = payload.description ?? "unknown Telegram error";
      throw new Error(
        redactSecrets(
          `Telegram storage: deleteMessage failed${code}: ${description}`,
          token,
        ),
      );
    }
  },
};

/**
 * Sends a backup JSON document directly to Telegram via `sendDocument`.
 * Targets `TELEGRAM_BACKUP_CHAT_ID` if set, otherwise falls back to
 * `TELEGRAM_CHANNEL_ID`. No DB writes occur here; this is purely a network
 * upload of an already-generated in-memory JSON payload.
 *
 * Returns `{ ok, messageId, fileId, error? }`.
 */
export async function sendBackupDocumentToTelegram(
  filename: string,
  jsonContent: string,
  caption: string,
): Promise<{
  ok: boolean;
  messageId?: number;
  fileId?: string;
  error?: string;
}> {
  const { TELEGRAM_BOT_TOKEN: token } = getEnv();
  const chatId =
    process.env.TELEGRAM_BACKUP_CHAT_ID ??
    process.env.TELEGRAM_CHANNEL_ID;

  if (!chatId) {
    return {
      ok: false,
      error: "No Telegram chat id configured (set TELEGRAM_BACKUP_CHAT_ID or TELEGRAM_CHANNEL_ID).",
    };
  }

  const form = new FormData();
  form.append("chat_id", chatId);
  form.append("document", new Blob([jsonContent], { type: "application/json" }), filename);
  form.append("caption", caption);

  let response: Response;
  try {
    response = await fetch(`${TELEGRAM_API_BASE}/bot${token}/sendDocument`, {
      method: "POST",
      body: form,
    });
  } catch (error) {
    return {
      ok: false,
      error: toSafeError("Telegram backup: network error while sending document", error, token).message,
    };
  }

  let payload: TelegramApiResponse<TelegramMessage>;
  try {
    payload = (await response.json()) as TelegramApiResponse<TelegramMessage>;
  } catch {
    return {
      ok: false,
      error: `Telegram backup: sendDocument returned a non-JSON response (HTTP ${response.status}).`,
    };
  }

  if (!payload.ok) {
    const code = payload.error_code ? ` [code ${payload.error_code}]` : "";
    const description = payload.description ?? "unknown Telegram error";
    return {
      ok: false,
      error: redactSecrets(
        `Telegram backup: sendDocument failed${code}: ${description}`,
        token,
      ),
    };
  }

  const fileId =
    payload.result?.document?.file_id ?? payload.result?.sticker?.file_id;
  const rawMessageId = payload.result?.message_id;
  const messageId =
    typeof rawMessageId === "number" && Number.isSafeInteger(rawMessageId)
      ? rawMessageId
      : undefined;

  return { ok: true, messageId, fileId };
}
