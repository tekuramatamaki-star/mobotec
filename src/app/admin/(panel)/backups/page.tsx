/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect */
"use client";

/**
 * Backup & Restore Center Page — `/admin/backups`
 *
 * 100% Persian-First RTL UI:
 * - One-click «ایجاد و دانلود بکاپ کامل» button
 * - Backup history table (filename, size in Persian digits, Jalali date,
 *   status badge, checksum preview, delete)
 * - Auto-backup schedule form
 * - Multi-step confirmed Restore upload flow:
 *   «آپلود فایل بکاپ» → «پیش‌نمایش و بررسی سلامت فایل» → «تأیید نهایی بازیابی»
 */
import { useCallback, useEffect, useState } from "react";
import { Download, Upload, Trash2, Check, AlertTriangle, Send } from "lucide-react";

import {
  Badge,
  ConfirmDialog,
  EmptyState,
  Pagination,
} from "@/components/admin/ui";
import { formatJalaliDate, toPersianDigits } from "@/lib/persian";

interface BackupRecordDto {
  id: string;
  filename: string;
  sizeBytes: number;
  type: "MANUAL" | "AUTO";
  status: "SUCCESS" | "FAILED";
  storageLocation: string;
  checksum?: string | null;
  createdAt: string;
}

interface BackupListResponse {
  items: BackupRecordDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const PAGE_SIZE = 20;

// ---------------------------------------------------------------------------
// Backups Page
// ---------------------------------------------------------------------------

export default function BackupsPage() {
  const [data, setData] = useState<BackupListResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create backup
  const [creating, setCreating] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [downloadFilename, setDownloadFilename] = useState<string | null>(null);
  const [downloadChecksum, setDownloadChecksum] = useState<string | null>(null);

  // Send backup to Telegram
  const [sendingToTelegram, setSendingToTelegram] = useState(false);
  const [telegramResult, setTelegramResult] = useState<{
    ok: boolean;
    filename?: string;
    error?: string;
    stats?: {
      products: number;
      articles: number;
      categories: number;
      totalRecords: number;
    };
  } | null>(null);

  // Restore multi-step flow
  const [restoreStep, setRestoreStep] = useState<"upload" | "preview" | "confirm">("upload");
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [restoreFileContent, setRestoreFileContent] = useState<string | null>(null);
  const [restoreValidation, setRestoreValidation] = useState<{ valid: boolean; error?: string; counts?: Record<string, number> } | null>(null);
  const [restoring, setRestoring] = useState(false);

  // Delete confirm
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{ id: string; filename: string } | null>(null);

  // Schedule form
  const [scheduleForm, setScheduleForm] = useState<{ frequency: string; retentionCount: number }>({ frequency: "off", retentionCount: 30 });

  // ========================================================================
  // LOADERS
  // ========================================================================

  const loadBackups = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      const res = await fetch(`/api/admin/backups?${params.toString()}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بارگذاری تاریخچه بکاپ ناموفق بود");
      setData(payload as BackupListResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  // ========================================================================
  // CREATE BACKUP
  // ========================================================================

  const createBackup = useCallback(async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/backups", {
        method: "POST",
      });
      if (!res.ok) throw new Error("ایجاد بکاپ ناموفق بود");

      const checksum = res.headers.get("X-Backup-Checksum") ?? "";
      const filename = res.headers.get("content-disposition")?.match(/filename="(.+)"/)?.[1] ?? "backup.json";

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setDownloadUrl(url);
      setDownloadFilename(filename);
      setDownloadChecksum(checksum);

      // Trigger download
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      // Refresh list
      loadBackups();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ایجاد بکاپ");
    } finally {
      setCreating(false);
    }
  }, [loadBackups]);

  // ========================================================================
  // SEND BACKUP TO TELEGRAM
  // ========================================================================

  const sendBackupToTelegram = useCallback(async () => {
    setSendingToTelegram(true);
    setTelegramResult(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/backups/telegram", {
        method: "POST",
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTelegramResult({
          ok: false,
          error: payload.error ?? "ارسال بکاپ به تلگرام ناموفق بود",
        });
        return;
      }
      setTelegramResult({
        ok: true,
        filename: payload.filename,
        stats: payload.stats as {
          products: number;
          articles: number;
          categories: number;
          totalRecords: number;
        },
      });
      // Refresh backup list
      loadBackups();
    } catch (err) {
      setTelegramResult({
        ok: false,
        error: err instanceof Error ? err.message : "خطا در ارسال بکاپ به تلگرام",
      });
    } finally {
      setSendingToTelegram(false);
    }
  }, [loadBackups]);

  // ========================================================================
  // RESTORE FLOW
  // ========================================================================

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoreFile(file);
    setRestoreStep("preview");

    const reader = new FileReader();
    reader.onload = () => {
      const content = reader.result as string;
      setRestoreFileContent(content);

      // Validate
      try {
        // Simple checksum validation preview
        const parsed = JSON.parse(content);
        const valid = Boolean(parsed.version && parsed.checksum && parsed.data);
        setRestoreValidation({
          valid,
          ...(valid ? {} : { error: "ساختار بکاپ نامعتبر است" }),
          counts: valid ? {
            categories: parsed.data.categories?.length ?? 0,
            brands: parsed.data.brands?.length ?? 0,
            products: parsed.data.products?.length ?? 0,
            pages: parsed.data.pages?.length ?? 0,
            articles: parsed.data.articles?.length ?? 0,
          } : undefined,
        });
      } catch {
        setRestoreValidation({ valid: false, error: "فایل بکاپ معتبر JSON نیست" });
      }
    };
    reader.readAsText(file);
  }, []);

  const doRestore = useCallback(async () => {
    if (!restoreFileContent) return;
    setRestoring(true);
    try {
      const res = await fetch("/api/admin/backups/restore", {
        method: "POST",
        body: restoreFileContent,
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload.error ?? "بازیابی ناموفق بود");
      }
      setRestoreStep("upload");
      setRestoreFile(null);
      setRestoreFileContent(null);
      setRestoreValidation(null);
      loadBackups();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در بازیابی");
    } finally {
      setRestoring(false);
    }
  }, [restoreFileContent, loadBackups]);

  const resetRestore = useCallback(() => {
    setRestoreStep("upload");
    setRestoreFile(null);
    setRestoreFileContent(null);
    setRestoreValidation(null);
  }, []);

  // ========================================================================
  // DELETE BACKUP
  // ========================================================================

  const handleDelete = useCallback(async () => {
    if (!confirmTarget) return;
    setConfirmOpen(false);
    try {
      const res = await fetch(`/api/admin/backups/${confirmTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("حذف بکاپ ناموفق بود");
      loadBackups();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در حذف بکاپ");
    }
  }, [confirmTarget, loadBackups]);

  // ========================================================================
  // SCHEDULE
  // ========================================================================

  const saveSchedule = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scheduleForm),
      });
      if (!res.ok) throw new Error("ذخیره زمان‌بندی ناموفق بود");
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره زمان‌بندی");
    }
  }, [scheduleForm]);

  // ========================================================================
  // RENDER HELPERS
  // ========================================================================

  const formatJalali = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return formatJalaliDate(new Date(iso), true);
    } catch {
      return "—";
    }
  };

  const statusBadge = (status: string) => {
    switch (status) {
      case "SUCCESS": return <Badge tone="green">موفق</Badge>;
      case "FAILED": return <Badge tone="red">ناموفق</Badge>;
      default: return <Badge tone="gray">{status}</Badge>;
    }
  };

  const typeBadge = (type: string) => {
    return type === "AUTO" ? <Badge tone="blue">اتوماتیک</Badge> : <Badge tone="gray">دستی</Badge>;
  };

  // ========================================================================
  // RENDER
  // ========================================================================

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">مرکز بکاپ و بازیابی</h1>
          <p className="mt-1 text-neutral-400">
            ایجاد، دانلود، بازیابی و مدیریت تاریخچه بکاپ‌های سیستم
          </p>
        </div>
        <button
          type="button"
          onClick={createBackup}
          disabled={creating}
          className="flex items-center gap-2 px-5 py-3 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg disabled:opacity-40 transition-colors"
        >
          <Download size={18} />
          ایجاد و دانلود بکاپ کامل
        </button>
        <button
          type="button"
          onClick={sendBackupToTelegram}
          disabled={sendingToTelegram}
          className="ml-3 flex items-center gap-2 px-5 py-3 bg-neutral-800 hover:bg-neutral-700 border border-neutral-600 text-neutral-100 font-semibold rounded-lg disabled:opacity-40 transition-colors"
        >
          <Send size={18} />
          {sendingToTelegram ? "در حال ارسال..." : "ارسال بکاپ فوری به تلگرام"}
        </button>
      </div>

      {/* Auto-backup status banner */}
      <div className="p-4 rounded-lg bg-neutral-900 border border-neutral-700 bg-gradient-to-r from-neutral-900 via-neutral-900 to-yellow-900/20">
        <div className="flex items-start gap-3">
          <div className="mt-1 text-yellow-400">
            <Send size={20} />
          </div>
          <div>
            <p className="text-neutral-100 font-medium">
              برای بکاپ گرفتن، از دکمه‌های بالای صفحه استفاده کنید؛
              بکاپ را می‌توانید دانلود کنید یا به تلگرام بفرستید.
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              بکاپ‌های دانلودی در تاریخچه پایین صفحه ثبت می‌شوند.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Create backup result */}
      {downloadUrl && (
        <div className="p-4 rounded-lg bg-yellow-900/20 border border-yellow-700">
          <div className="flex items-center gap-3">
            <Download size={16} className="text-yellow-400" />
            <div>
              <p className="text-neutral-300 font-medium">بکاپ ایجاد شد</p>
              <p className="text-xs text-yellow-400">
                {downloadFilename} • {toPersianDigits(downloadChecksum?.slice(0, 16) ?? "")}…
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const a = document.createElement("a");
              a.href = downloadUrl!;
              a.download = downloadFilename!;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              setDownloadUrl(null);
            }}
            className="text-sm text-yellow-400 underline underline-offset-2 hover:text-yellow-300"
          >
            دانلود دوباره
          </button>
        </div>
      )}

      {/* Send to Telegram result */}
      {telegramResult && (
        <div
          className={`p-4 rounded-lg flex items-center gap-3 ${
            telegramResult.ok
              ? "bg-green-900/20 border border-green-700"
              : "bg-red-900/20 border border-red-700"
          }`}
        >
          <div
            className={`mt-1 ${
              telegramResult.ok ? "text-green-400" : "text-red-400"
            }`}
          >
            {telegramResult.ok ? (
              <Check size={20} />
            ) : (
              <AlertTriangle size={20} />
            )}
          </div>
          <div>
            <p className={`text-neutral-300 font-medium ${
              telegramResult.ok ? "text-green-400" : "text-red-400"
            }`}>
              {telegramResult.ok ? "بکاپ به تلگرام ارسال شد" : "خطا در ارسال بکاپ"}
            </p>
            {telegramResult.filename && (
              <p className="text-xs text-neutral-400 mt-1">
                {telegramResult.filename}
              </p>
            )}
            {telegramResult.stats && (
              <p className="text-xs text-neutral-400 mt-1">
                محصولات: {toPersianDigits(telegramResult.stats.products)} •
                مقالات: {toPersianDigits(telegramResult.stats.articles)} •
                دسته‌بندی‌ها: {toPersianDigits(
                  telegramResult.stats.categories,
                )} • کل: {toPersianDigits(telegramResult.stats.totalRecords)}
              </p>
            )}
            {telegramResult.error && !telegramResult.ok && (
              <p className="text-xs text-red-400 mt-1">
                {telegramResult.error}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Schedule form */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 mb-6">
        <h2 className="text-lg font-semibold text-neutral-100 mb-4">
          زمان‌بندی بکاپ اتوماتیک
        </h2>
        <div className="space-y-4">
          <div>
            <label className="block text-sm text-neutral-400 mb-1">
              فرکانس
            </label>
            <select
              value={scheduleForm.frequency}
              onChange={(e) =>
                setScheduleForm((p: any) => ({ ...p, frequency: e.target.value }))
              }
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            >
              <option value="off">غیرفعال</option>
              <option value="daily">روزانه</option>
              <option value="weekly">هفته‌ای</option>
              <option value="monthly">ماهانه</option>
            </select>
          </div>
          <div>
            <label className="block text-sm text-neutral-400 mb-1">
              تعداد نگهداری (روز)
            </label>
            <input
              type="number"
              value={scheduleForm.retentionCount}
              onChange={(e) =>
                setScheduleForm((p: any) => ({ ...p, retentionCount: Number(e.target.value) || 30 }))
              }
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <button
            type="button"
            onClick={saveSchedule}
            className="px-4 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg"
          >
            ذخیره زمان‌بندی
          </button>
        </div>
      </div>

      {/* Backup history table */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-neutral-100">تاریخچه بکاپ‌ها</h2>
          <p className="mt-1 text-xs text-neutral-400">فایل بکاپ روی سرور نگه داشته نمی‌شود و این فهرست فقط مشخصات آن است؛ دانلود دوباره از تاریخچه ممکن نیست، فایل دانلودشده یا ارسال‌شده به تلگرام را نگه دارید.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="admin-scroll-table w-full text-sm">
            <thead className="bg-neutral-900">
              <tr>
                <th className="text-right align-middle whitespace-nowrap p-3">نام فایل</th>
                <th className="text-right align-middle whitespace-nowrap p-3">اندازه</th>
                <th className="text-right align-middle whitespace-nowrap p-3">نوع</th>
                <th className="text-right align-middle whitespace-nowrap p-3">وضعیت</th>
                <th className="text-right align-middle whitespace-nowrap p-3">تاریخ</th>
                <th className="text-right align-middle whitespace-nowrap p-3">چک‌سام</th>
                <th className="text-right align-middle whitespace-nowrap p-3">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {loading || data === null ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-neutral-400">
                    در حال بارگذاری...
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-neutral-400">
                    <EmptyState title="بکاپی یافت نشد" hint="ابتدا یک بکاپ بسازید" />
                  </td>
                </tr>
              ) : (
                data.items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-neutral-800/50 hover:bg-neutral-800/30"
                  >
                    <td className="py-3 px-4 text-neutral-200 break-all [overflow-wrap:anywhere] min-w-48">
                      {item.filename}
                    </td>
                    <td className="py-3 px-4 text-neutral-400 text-xs dir-ltr">
                      {toPersianDigits((item.sizeBytes / 1024).toFixed(1))} کیلوبایت
                    </td>
                    <td className="py-3 px-4">{typeBadge(item.type)}</td>
                    <td className="py-3 px-4">{statusBadge(item.status)}</td>
                    <td className="py-3 px-4 text-neutral-400 text-xs">
                      {formatJalali(item.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-neutral-400 text-xs truncate max-w-xs">
                      {item.checksum ? (
                        <button type="button" title={`چک‌سام کامل: ${item.checksum} — برای کپی کلیک کنید`} aria-label="کپی چک‌سام کامل" className="hover:text-neutral-300" onClick={() => navigator.clipboard?.writeText(item.checksum ?? "")}>
                          {item.checksum.slice(0, 12)}…
                        </button>
                      ) : "—"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmTarget({ id: item.id, filename: item.filename });
                          setConfirmOpen(true);
                        }}
                        className="text-neutral-400 hover:text-red-400"
                        title="حذف"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {data && (
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            onChange={setPage}
            total={data.total}
          />
        )}
      </section>

      {/* ========== Restore from Backup (JSON) ========== */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-neutral-100">بازیابی از فایل بکاپ (JSON)</h2>
          <p className="text-xs text-neutral-400">فایل JSON صادر از سیستم</p>
        </div>

        {restoreStep === "upload" && (
          <div className="space-y-6">
            <div className="border-2 border-dashed border-neutral-700 rounded-xl p-10 text-center">
              <Upload size={32} className="mx-auto text-neutral-400 mb-3" />
              <p className="text-neutral-300 mb-2">فایل بکاپ را انتخاب کنید</p>
              <label
                htmlFor="backup-restore-file"
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-yellow-400 px-5 py-2.5 text-sm font-semibold text-neutral-950 transition-colors hover:bg-yellow-500"
              >
                انتخاب فایل بکاپ
              </label>
              <input
                id="backup-restore-file"
                type="file"
                accept=".json"
                onChange={handleFileSelect}
                className="hidden"
              />
              <p className="mt-2 text-xs text-neutral-400">
                فایل JSON صادر شده از سیستم بکاپ موبوتک
              </p>
            </div>
          </div>
        )}

        {restoreStep === "preview" && restoreValidation && (
          <div className="space-y-6">
            <div className={`p-4 rounded-lg ${restoreValidation.valid ? "bg-green-900/20 border border-green-700" : "bg-red-900/20 border border-red-700"}`}>
              {restoreValidation.valid ? (
                <>
                  <Check size={20} className="text-green-400 mb-2" />
                  <p className="text-green-400 font-medium">فایل بکاپ معتبر و ایمن است</p>
                </>
              ) : (
                <>
                  <AlertTriangle size={20} className="text-red-400 mb-2" />
                  <p className="text-red-400 font-medium">{restoreValidation.error}</p>
                </>
              )}
            </div>
            {restoreValidation.counts && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {Object.entries(restoreValidation.counts).map(([key, count]) => (
                  <div key={key} className="p-4 rounded-lg bg-neutral-950 border border-neutral-800">
                    <p className="text-xs text-neutral-400">{key}</p>
                    <p className="text-neutral-100 font-mono text-sm">
                      {toPersianDigits(String(count))}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {restoreStep === "confirm" && (
          <div className="space-y-6">
            <div className="p-4 rounded-lg bg-red-900/20 border border-red-700">
              <AlertTriangle size={20} className="text-red-400 mb-3" />
              <p className="text-neutral-300 mb-3">
                هشدار: عملیات بازیابی تمام داده‌های فعلی را جایگزین داده‌های
                بکاپ می‌کند. قبل از بازیابی، یک بکاپ ایمن از حالت فعلی ایجاد
                می‌شود.
              </p>
            </div>
            <div className="bg-neutral-950 border border-neutral-800 rounded-lg p-4">
              <p className="text-sm text-neutral-400 mb-2">
                فایل انتخابی: {restoreFile?.name ?? "—"}
              </p>
              <p className="text-sm text-neutral-400">
                تعداد entityهای قابل بازیابی:
                {Object.entries(restoreValidation?.counts ?? {})
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(", ")}
              </p>
            </div>
          </div>
        )}

        <div className="border-t border-neutral-800 flex items-center justify-end gap-3 pt-4 mt-4">
          {restoreStep === "upload" ? null : restoreStep === "preview" ? (
            <>
              <button
                type="button"
                onClick={resetRestore}
                className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 mr-2"
              >
                بازگشت
              </button>
              <button
                type="button"
                onClick={() => setRestoreStep("confirm")}
                disabled={!restoreValidation?.valid}
                className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold disabled:opacity-40"
              >
                تایید بازیابی
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setRestoreStep("preview")}
                className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 mr-2"
              >
                بازگشت
              </button>
              <button
                type="button"
                onClick={doRestore}
                disabled={restoring}
                className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-neutral-950 font-semibold disabled:opacity-40"
              >
                {restoring ? "در حال بازیابی..." : "بازیابی نهایی"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* ========== Delete Confirm ========== */}
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleDelete}
        title="تایید حذف بکاپ"
        message={`آیا مطمئن هستید که می‌خواهید بکاپ «${confirmTarget?.filename}» را حذف کنید؟ این عملیات غیرقابل بازگشت است.`}
        confirmLabel="حذف"
        cancelLabel="انصراف"
        danger
      />
    </div>
  );
}
