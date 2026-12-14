/**
 * POST /api/admin/backups/telegram — One-click send backup to Telegram.
 *
 * Admin-authenticated endpoint that generates a read-only backup JSON snapshot
 * (ZERO database writes) and sends it directly to Telegram. Used by the
 * «ارسال بکاپ فوری به تلگرام» button on /admin/backups.
 */
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { generateBackupSnapshotJson } from "@/services/db/backups";
import { sendBackupDocumentToTelegram } from "@/services/storage/telegram";
import { formatJalaliDate, toPersianDigits } from "@/lib/persian";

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
    "🗄️ بکاپ فوری از پنل مدیریت موبوتک",
    "",
    `تاریخ: ${jalali}`,
    `محصولات: ${toPersianDigits(stats.products)}`,
    `مقالات: ${toPersianDigits(stats.articles)}`,
    `دسته‌بندی‌ها: ${toPersianDigits(stats.categories)}`,
    `كل رکوردها: ${toPersianDigits(stats.totalRecords)}`,
    `اندازه فایل: ${sizeKB} کیلوبایت`,
    "",
    "این بکاپ از طریق دکمه «ارسال بکاپ فوری به تلگرام» ارسال شد.",
  ].join("\n");
}

export async function POST(): Promise<NextResponse> {
  const auth = await requireAdminApi(["SUPER_ADMIN", "ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    // Generate the full backup JSON in memory (ZERO database writes)
    const { filename, jsonContent, stats } = await generateBackupSnapshotJson();

    // Send the .json file directly to Telegram with a Persian caption
    const caption = buildCaption({
      products: stats.products,
      articles: stats.articles,
      categories: stats.categories,
      totalRecords: stats.totalRecords,
      sizeBytes: Buffer.byteLength(jsonContent, "utf8"),
    });

    // sendBackupDocumentToTelegram throws on any failure — caught below.
    const { messageId, fileId } = await sendBackupDocumentToTelegram(
      filename,
      jsonContent,
      caption,
    );

    return NextResponse.json({
      ok: true,
      filename,
      sentToTelegram: true,
      messageId,
      fileId,
      stats,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[POST /api/admin/backups/telegram]", err);
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}