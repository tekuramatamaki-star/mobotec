/**
 * POST/GET /api/cron/backup — Read-only automatic daily backup.
 *
 * Generates a full backup JSON snapshot in memory (ZERO database writes) and
 * sends it directly to Telegram via `sendDocument`. Protected strictly by
 * `process.env.CRON_SECRET` via `Authorization: Bearer <CRON_SECRET>`.
 *
 * Intended to be called by GitHub Actions on a daily schedule.
 */
import { NextResponse } from "next/server";

import { generateBackupSnapshotJson } from "@/services/db/backups";
import { sendBackupDocumentToTelegram } from "@/services/storage/telegram";
import { formatJalaliDate, toPersianDigits } from "@/lib/persian";

const SECRET = process.env.CRON_SECRET;

function unauthorized(): Response {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

function buildCaption(stats: {
  products: number;
  articles: number;
  categories: number;
  totalRecords: number;
  sizeBytes: number;
}): string {
  const now = new Date();
  const jalali = formatJalaliDate(now);
  const sizeKB = (stats.sizeBytes / 1024).toFixed(1);
  return [
    "🗄️ بکاپ خودکار روزانه موبوتک",
    "",
    `تاریخ: ${jalali}`,
    `محصولات: ${toPersianDigits(stats.products)}`,
    `مقالات: ${toPersianDigits(stats.articles)}`,
    `دسته‌بندی‌ها: ${toPersianDigits(stats.categories)}`,
    `كل رکوردها: ${toPersianDigits(stats.totalRecords)}`,
    `اندازه فایل: ${sizeKB} کیلوبایت`,
    "",
    "این بکاپ بدون اشغال فضای دیتابیس تولید و ارسال شد.",
  ].join("\n");
}

export async function POST(request: Request): Promise<Response> {
  if (!SECRET) {
    return unauthorized();
  }

  const authHeader = request.headers.get("authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (bearer !== SECRET) {
    return unauthorized();
  }

  try {
    // 1. Generate the full backup JSON in memory (ZERO database writes)
    const { filename, jsonContent, stats } = await generateBackupSnapshotJson();

    // 2. Send the .json file directly to Telegram with a Persian caption
    const caption = buildCaption({
      products: stats.products,
      articles: stats.articles,
      categories: stats.categories,
      totalRecords: stats.totalRecords,
      sizeBytes: Buffer.byteLength(jsonContent, "utf8"),
    });

    const sent = await sendBackupDocumentToTelegram(filename, jsonContent, caption);

    if (!sent.ok) {
      return NextResponse.json(
        { ok: false, filename, error: sent.error, stats },
        { status: 502 },
      );
    }

    // 3. Return success
    return NextResponse.json({
      ok: true,
      filename,
      sentToTelegram: true,
      messageId: sent.messageId,
      fileId: sent.fileId,
      stats,
      createdAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "خطا در ایجاد یا ارسال بکاپ" },
      { status: 500 },
    );
  }
}

export async function GET(request: Request): Promise<Response> {
  // Reuse POST logic for simplicity (GET is also supported for browser testing)
  return POST(request as unknown as Request);
}