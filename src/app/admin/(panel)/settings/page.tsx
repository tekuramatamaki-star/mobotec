/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect */
"use client";

/**
 * System Settings Page — `/admin/settings`
 *
 * 100% Persian-First RTL UI with 3 tabs:
 *  1. تنظیمات عمومی — shop name, domain, timezone, currency, contact info
 *  2. تنظیمات فنی و سلامت سیستم — maintenance mode, cache clear, health check
 *  3. وضعیت اتصالات — read-only masked status badges (no secrets exposed)
 */
import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Shield, Database, Wifi } from "lucide-react";

import {
  Badge,
  ConfirmDialog,
  Modal,
  Toggle,
} from "@/components/admin/ui";
import PhoneListEditor from "@/components/admin/PhoneListEditor";
import { parsePhoneNumbers } from "@/lib/contact-template";

interface GeneralSettings {
  shopName: string;
  domain: string;
  timezone: string;
  currency: string;
  contactPhone?: string | null;
  contactEmail?: string | null;
  contactAddress?: string | null;
}

interface TechnicalSettings {
  maintenanceMode: boolean;
}

interface HealthCheckResult {
  dbConnected: boolean;
  storageConfigured: boolean;
  telegramConfigured: boolean;
  records: {
    products: number;
    categories: number;
    brands: number;
    users: number;
    orders: number;
  };
}

type SettingsTab = "general" | "technical" | "connections";

const TABS: { key: SettingsTab; label: string }[] = [
  { key: "general", label: "تنظیمات عمومی" },
  { key: "technical", label: "تنظیمات فنی و سلامت سیستم" },
  { key: "connections", label: "وضعیت اتصالات" },
];

// ---------------------------------------------------------------------------
// Settings Page
// ---------------------------------------------------------------------------

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("general");

  // General state
  const [general, setGeneral] = useState<GeneralSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [generalForm, setGeneralForm] = useState<any>(null);
  const [generalModalOpen, setGeneralModalOpen] = useState(false);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Technical state
  const [technical, setTechnical] = useState<TechnicalSettings | null>(null);

  // Health state
  const [health, setHealth] = useState<HealthCheckResult | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  // Cache clear
  const [cacheClearing, setCacheClearing] = useState(false);

  // Confirm dialog for destructive actions
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [, setConfirmAction] = useState<"clear-cache" | null>(null);

  // ========================================================================
  // LOADERS
  // ========================================================================

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const res = await fetch("/api/admin/settings");
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بارگذاری تنظیمات ناموفق بود");
      setGeneral(payload.general as GeneralSettings);
      setTechnical(payload.technical as TechnicalSettings);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  const loadHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const res = await fetch("/api/admin/settings/health");
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بررسی سلامت ناموفق بود");
      setHealth(payload as HealthCheckResult);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
    if (activeTab === "connections") loadHealth();
  }, [activeTab, loadSettings, loadHealth]);

  // ========================================================================
  // GENERAL SETTINGS
  // ========================================================================

  const openGeneralModal = useCallback(() => {
    if (!general) return;
    setGeneralForm({
      shopName: general.shopName,
      domain: general.domain,
      timezone: general.timezone,
      currency: general.currency,
      phones: parsePhoneNumbers(general.contactPhone),
      contactEmail: general.contactEmail ?? "",
      contactAddress: general.contactAddress ?? "",
    });
    setSaveError(null);
    setGeneralModalOpen(true);
  }, [general]);

  const closeGeneralModal = useCallback(() => {
    setGeneralModalOpen(false);
    setGeneralForm(null);
    setSaveError(null);
  }, []);

  const saveGeneral = useCallback(async () => {
    if (!generalForm) return;
    setSavingGeneral(true);
    setSaveError(null);
    try {
      // Multi-phone list → canonical newline-separated string (the API also
      // accepts a raw string[]; see contactPhoneSchema in services/db/settings).
      const { phones, ...rest } = generalForm as {
        phones?: string[];
        contactPhone?: string;
      } & Record<string, unknown>;
      const rows: string[] = Array.isArray(phones)
        ? phones
        : parsePhoneNumbers(generalForm.contactPhone);
      const body = {
        ...rest,
        contactPhone: rows.map((p) => p.trim()).filter(Boolean).join("\n"),
      };
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "ذخیره تنظیمات ناموفق بود");
      setGeneral(payload.settings as GeneralSettings);
      closeGeneralModal();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "خطا در ذخیره‌سازی");
    } finally {
      setSavingGeneral(false);
    }
  }, [generalForm, closeGeneralModal]);

  // ========================================================================
  // TECHNICAL SETTINGS
  // ========================================================================

  const toggleMaintenance = useCallback(async () => {
    if (!technical) return;
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maintenanceMode: !technical.maintenanceMode }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "تغییر حالت تعمیر ناموفق بود");
      setTechnical(payload.settings as TechnicalSettings);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "خطا در تغییر تنظیمات");
    }
  }, [technical]);

  // ========================================================================
  // CACHE CLEAR
  // ========================================================================

  const doClearCache = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear-cache" }),
      });
      if (!res.ok) throw new Error("پاکسازی کش ناموفق بود");
      setCacheClearing(false);
      setConfirmOpen(false);
      setSaveError(null);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "خطا در پاکسازی کش");
    } finally {
      setCacheClearing(false);
    }
  }, []);

  // ========================================================================
  // RENDER HELPERS
  // ========================================================================

  const statusBadge = (connected: boolean) => (
    <Badge
      tone={connected ? "green" : "red"}
      className="px-2 py-1 text-xs"
    >
      {connected ? "متصل" : "غیرمتصل"}
    </Badge>
  );

  const savedPhones = parsePhoneNumbers(general?.contactPhone);
  const generalValue = (value: string | null | undefined) =>
    settingsLoading && !general ? "…" : (value ?? "—");

  // ========================================================================
  // RENDER
  // ========================================================================

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">تنظیمات سیستم</h1>
          <p className="mt-1 text-neutral-400">
            مدیریت تنظیمات فروشگاه، حالت تعمیر، کش و سلامت سیستم
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-neutral-800">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === tab.key
                ? "border-yellow-400 text-yellow-400 bg-yellow-400/10"
                : "border-transparent text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ========== Tab: General Settings ========== */}
      {activeTab === "general" && (
        <section>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-neutral-100 mb-4">
              تنظیمات عمومی فروشگاه
            </h2>
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-neutral-400 mb-1">
                    نام فروشگاه
                  </label>
                  <p className="text-neutral-300 bg-neutral-950 p-3 rounded-lg">
                    {generalValue(general?.shopName)}
                  </p>
                </div>
                <div>
                  <label className="block text-sm text-neutral-400 mb-1">
                    دامنه
                  </label>
                  <p className="text-neutral-300 bg-neutral-950 p-3 rounded-lg">
                    {generalValue(general?.domain)}
                  </p>
                </div>
                <div>
                  <label className="block text-sm text-neutral-400 mb-1">
                    منطقه زمانی
                  </label>
                  <p className="text-neutral-300 bg-neutral-950 p-3 rounded-lg">
                    {generalValue(general?.timezone)}
                  </p>
                </div>
                <div>
                  <label className="block text-sm text-neutral-400 mb-1">
                    واحد پول
                  </label>
                  <p className="text-neutral-300 bg-neutral-950 p-3 rounded-lg">
                    {generalValue(general?.currency)}
                  </p>
                </div>
                <div>
                  <label className="block text-sm text-neutral-400 mb-1">
                    تلفن تماس
                  </label>
                  <div className="text-neutral-300 bg-neutral-950 p-3 rounded-lg">
                    {savedPhones.length > 0 ? (
                      <div className="flex flex-col gap-1.5">
                        {savedPhones.map((phone) => (
                          <span
                            key={phone}
                            dir="ltr"
                            className="inline-block w-fit text-right"
                          >
                            {phone}
                          </span>
                        ))}
                      </div>
                    ) : settingsLoading && !general ? (
                      "…"
                    ) : (
                      "—"
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-sm text-neutral-400 mb-1">
                    ایمیل تماس
                  </label>
                  <p className="text-neutral-300 bg-neutral-950 p-3 rounded-lg dir-ltr">
                    {generalValue(general?.contactEmail)}
                  </p>
                </div>
                <div>
                  <label className="block text-sm text-neutral-400 mb-1">
                    آدرس
                  </label>
                  <p className="text-neutral-300 bg-neutral-950 p-3 rounded-lg">
                    {generalValue(general?.contactAddress)}
                  </p>
                </div>
              </div>
              <div className="mt-6 flex gap-2">
                <button
                  type="button"
                  onClick={openGeneralModal}
                  disabled={savingGeneral || settingsLoading || !general}
                  className="flex-1 sm:flex-none sm:px-8 px-4 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg disabled:opacity-40 transition-colors"
                >
                  {savingGeneral ? "در حال ذخیره..." : "ویرایش تنظیمات"}
                </button>
                <button
                  type="button"
                  onClick={() => loadSettings()}
                  className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800"
                >
                  <RefreshCw size={16} />
                  بازخوانی
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ========== Tab: Technical Settings ========== */}
      {activeTab === "technical" && (
        <section>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-neutral-100 mb-4">
              تنظیمات فنی و وضعیت سیستم
            </h2>
            <div className="space-y-6">
              <div className="flex items-center justify-between p-4 rounded-lg bg-neutral-950 border border-neutral-800">
                <div>
                  <p className="text-neutral-400 text-sm">حالت تعمیر و نگهداری</p>
                  <p className="text-neutral-300 text-sm font-medium">
                    {settingsLoading && !technical ? "…" : technical?.maintenanceMode ? "فعال" : "غیرفعال"}
                  </p>
                </div>
                <Toggle
                  checked={technical?.maintenanceMode ?? false}
                  onChange={toggleMaintenance}
                  disabled={settingsLoading || !technical}
                  ariaLabel="حالت تعمیر و نگهداری"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmAction("clear-cache");
                    setConfirmOpen(true);
                  }}
                  disabled={cacheClearing}
                  className="flex-1 sm:flex-none sm:px-8 px-4 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg disabled:opacity-40 transition-colors"
                >
                  {cacheClearing ? "در حال پاکسازی..." : "پاک‌سازی کش"}
                </button>
                <button
                  type="button"
                  onClick={loadSettings}
                  className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800"
                >
                  <RefreshCw size={16} />
                  بازخوانی
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ========== Tab: Connections ========== */}
      {activeTab === "connections" && (
        <section>
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-neutral-100 mb-4">
              وضعیت اتصالات و خدمات
            </h2>
            <p className="text-neutral-400 text-sm mb-6">
              وضعیت فقط‌خواندنی — مقادیر حساس (توکن‌ها، رمزهای دیتابیس) نمایش داده نمی‌شود.
            </p>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 rounded-lg bg-neutral-950 border border-neutral-800">
                <div className="flex items-center gap-3">
                  <Database size={20} className="text-neutral-400" />
                  <div>
                    <p className="text-neutral-300 font-medium">دیتابیس (PostgreSQL)</p>
                    <p className="text-xs text-neutral-500">
                      وصل بودن به سرور دیتابیس
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  {healthLoading || !health ? (
                    <span className="text-neutral-500 text-sm">بررسی...</span>
                  ) : (
                    statusBadge(health?.dbConnected ?? false)
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between p-4 rounded-lg bg-neutral-950 border border-neutral-800">
                <div className="flex items-center gap-3">
                  <Wifi size={20} className="text-neutral-400" />
                  <div>
                    <p className="text-neutral-300 font-medium">حفظ فایل (Storage)</p>
                    <p className="text-xs text-neutral-500">
                      تنظیم بودن مسیر ذخیره‌سازی فایل
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  {healthLoading || !health ? <span className="text-neutral-500 text-sm">بررسی...</span> : statusBadge(health.storageConfigured)}
                </div>
              </div>
              <div className="flex items-center justify-between p-4 rounded-lg bg-neutral-950 border border-neutral-800">
                <div className="flex items-center gap-3">
                  <Shield size={20} className="text-neutral-400" />
                  <div>
                    <p className="text-neutral-300 font-medium">تلگرام (Bot API)</p>
                    <p className="text-xs text-neutral-500">
                      تنظیم بودن توکن و کد کانال (ماسک‌شده)
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  {healthLoading || !health ? <span className="text-neutral-500 text-sm">بررسی...</span> : statusBadge(health.telegramConfigured)}
                </div>
              </div>
            </div>

            <div className="mt-6 p-4 rounded-lg bg-neutral-900 border border-neutral-800">
              <h3 className="text-sm font-semibold text-neutral-300 mb-3">
                تعداد رکوردها
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-3 rounded bg-neutral-950 border border-neutral-800">
                  <p className="text-xs text-neutral-500">محصولات</p>
                  <p className="text-neutral-100 font-mono text-sm">
                    {health ? (health.records.products?.toLocaleString("fa-IR") ?? "—") : "…"}
                  </p>
                </div>
                <div className="p-3 rounded bg-neutral-950 border border-neutral-800">
                  <p className="text-xs text-neutral-500">دسته‌بندی‌ها</p>
                  <p className="text-neutral-100 font-mono text-sm">
                    {health ? (health.records.categories?.toLocaleString("fa-IR") ?? "—") : "…"}
                  </p>
                </div>
                <div className="p-3 rounded bg-neutral-950 border border-neutral-800">
                  <p className="text-xs text-neutral-500">برندها</p>
                  <p className="text-neutral-100 font-mono text-sm">
                    {health ? (health.records.brands?.toLocaleString("fa-IR") ?? "—") : "…"}
                  </p>
                </div>
                <div className="p-3 rounded bg-neutral-950 border border-neutral-800">
                  <p className="text-xs text-neutral-500">کاربران مدیر</p>
                  <p className="text-neutral-100 font-mono text-sm">
                    {health ? (health.records.users?.toLocaleString("fa-IR") ?? "—") : "…"}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={loadHealth}
                disabled={healthLoading}
                className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 disabled:opacity-40"
              >
                {healthLoading ? (
                  <span className="flex items-center gap-2">
                    <div className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 w-4 h-4 border-2 border-neutral-400 border-t-transparent rounded-full animate-spin"></div>
                    بررسی...
                  </span>
                ) : (
                  <>
                    <RefreshCw size={16} />
                    بازخوانی وضعیت
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ========== General Settings Modal ========== */}
      {generalModalOpen && generalForm && (
        <Modal
          open={generalModalOpen}
          onClose={closeGeneralModal}
          title="ویرایش تنظیمات عمومی"
          size="lg"
          footer={
          <>
            <button
              type="button"
              onClick={closeGeneralModal}
              disabled={savingGeneral}
              className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 disabled:opacity-40"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={saveGeneral}
              disabled={savingGeneral}
              className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {savingGeneral ? "در حال ذخیره..." : "ذخیره"}
            </button>
          </>
        }
      >
        {saveError && (
          <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
            {saveError}
          </div>
        )}
        <div className="space-y-4">
          <div>
            <label className="block text-sm text-neutral-400 mb-1">
              نام فروشگاه
            </label>
            <input
              type="text"
              value={generalForm?.shopName ?? ""}
              onChange={(e) =>
                setGeneralForm((p: any) => ({ ...p, shopName: e.target.value }))
              }
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <div>
            <label className="block text-sm text-neutral-400 mb-1">دامنه</label>
            <input
              type="text"
              dir="ltr"
              value={generalForm?.domain ?? ""}
              onChange={(e) =>
                setGeneralForm((p: any) => ({ ...p, domain: e.target.value }))
              }
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <div>
            <label className="block text-sm text-neutral-400 mb-1">
              منطقه زمانی
            </label>
            <input
              type="text"
              dir="ltr"
              value={generalForm?.timezone ?? ""}
              onChange={(e) =>
                setGeneralForm((p: any) => ({ ...p, timezone: e.target.value }))
              }
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <div>
            <label className="block text-sm text-neutral-400 mb-1">واحد پول</label>
            <input
              type="text"
              dir="ltr"
              value={generalForm?.currency ?? ""}
              onChange={(e) =>
                setGeneralForm((p: any) => ({ ...p, currency: e.target.value }))
              }
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <div>
            <label className="block text-sm text-neutral-400 mb-1">
              شماره‌های تماس
            </label>
            <PhoneListEditor
              phones={generalForm?.phones ?? []}
              onChange={(phones) =>
                setGeneralForm((p: any) => ({ ...p, phones }))
              }
            />
          </div>
          <div>
            <label className="block text-sm text-neutral-400 mb-1">ایمیل تماس</label>
            <input
              type="email"
              value={generalForm?.contactEmail ?? ""}
              onChange={(e) =>
                setGeneralForm((p: any) => ({ ...p, contactEmail: e.target.value }))
              }
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 dir-ltr"
            />
          </div>
          <div>
            <label className="block text-sm text-neutral-400 mb-1">آدرس</label>
            <input
              type="text"
              value={generalForm?.contactAddress ?? ""}
              onChange={(e) =>
                setGeneralForm((p: any) => ({ ...p, contactAddress: e.target.value }))
              }
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            />
          </div>
        </div>
      </Modal>
      )}

      {/* ========== Confirm Dialog ========== */}
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={doClearCache}
        title="تایید پاک‌سازی کش"
        message={
          "آیا مطمئن هستید که می‌خواهید کش سیستم را پاک کنید؟ این عملیات مسیرها را بازسازی می‌کند."
        }
        confirmLabel="پاک‌سازی"
        cancelLabel="انصراف"
        pending={cacheClearing}
        danger
      />
    </div>
  );
}
