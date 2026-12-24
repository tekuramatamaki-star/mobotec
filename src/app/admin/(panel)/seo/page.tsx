/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect */
"use client";

/**
 * SEO Management Page — `/admin/seo`
 *
 * 100% Persian-First RTL tabbed UI:
 * 1. تنظیمات عمومی سئو — global SEO settings (site title, meta desc, OG image, canonical URL, robots, index/noindex)
 * 2. مدیریت ریدایرکت ۳۰۱ — RedirectRule CRUD + toggle
 * 3. بررسی صفحات ناقص (ممیزی سئو) — SEO audit: entities missing SEO title/description
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Search, Trash2, Edit3, AlertTriangle, Save, RefreshCw } from "lucide-react";

import { toPersianDigits, formatJalaliDate } from "@/lib/persian";
import { mediaUrl } from "@/lib/media";
import { MediaPickerModal } from "@/components/admin/MediaPickerModal";
import { EmptyState, Modal, Pagination, Badge, Toggle } from "@/components/admin/ui";

type SeoTab = "settings" | "redirects" | "audit";

const TABS: { key: SeoTab; label: string }[] = [
  { key: "settings", label: "تنظیمات عمومی سئو" },
  { key: "redirects", label: "مدیریت ریدایرکت ۳۰۱" },
  { key: "audit", label: "بررسی صفحات ناقص (ممیزی سئو)" },
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface GlobalSeoDto {
  siteTitleTemplate: string;
  defaultMetaDescription: string;
  ogImageFileId: string | null;
  ogImageStorageProvider: string;
  canonicalBaseUrl: string;
  robotsDirectives: string | null;
  indexEnabled: boolean;
}

interface RedirectRuleDto {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface RedirectListResponse {
  items: RedirectRuleDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface SeoAuditDetail {
  entityType: "product" | "category" | "brand" | "page" | "article";
  entityId: string;
  title: string;
  slug?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  status: string | null;
  editUrl: string;
}

interface SeoAuditSummary {
  totalMissing: number;
  byType: Record<string, number>;
}

const PAGE_SIZE = 24;

// ---------------------------------------------------------------------------
// AdminSeo Page
// ---------------------------------------------------------------------------

export default function SeoPage() {
  const [activeTab, setActiveTab] = useState<SeoTab>("settings");

  // ---- Settings state ----
  const [settingsData, setSettingsData] = useState<GlobalSeoDto | null>(null);
  const [, setSettingsLoading] = useState(false);
  const [, setSettingsError] = useState<string | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  // ---- Redirects state ----
  const [redirectsData, setRedirectsData] = useState<RedirectListResponse | null>(null);
  const [redirectsSearch, setRedirectsSearch] = useState("");
  const [redirectsPage, setRedirectsPage] = useState(1);
  const [redirectsLoading, setRedirectsLoading] = useState(false);
  const [, setRedirectsError] = useState<string | null>(null);

  // ---- Audit state ----
  const [auditSummary, setAuditSummary] = useState<SeoAuditSummary | null>(null);
  const [auditDetail, setAuditDetail] = useState<SeoAuditDetail[] | null>(null);
  const [auditType, setAuditType] = useState<string | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [, setAuditError] = useState<string | null>(null);

  // ---- Modals ----
  const [modalOpen, setModalOpen] = useState(false);
  const [modalType, setModalType] = useState<"settings" | "redirect">("settings");
  const [editingRedirect, setEditingRedirect] = useState<RedirectRuleDto | null>(null);
  const [formData, setFormData] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // ---- Media picker ----
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  // ---- Delete dialog ----
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // ========================================================================
  // LOADERS
  // ========================================================================

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    setSettingsError(null);
    try {
      const [seoRes, changesRes] = await Promise.all([
        fetch("/api/admin/seo"),
        fetch("/api/admin/seo/has-changes"),
      ]);
      const seo = await seoRes.json().catch(() => ({}));
      const changes = await changesRes.json().catch(() => ({}));
      if (!seoRes.ok) throw new Error(seo.error ?? "بارگذاری تنظیمات سئو ناموفق بود");
      setSettingsData(seo as GlobalSeoDto);
      setHasChanges(!!changes.hasChanges);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  const loadRedirects = useCallback(async () => {
    setRedirectsLoading(true);
    setRedirectsError(null);
    try {
      const params = new URLSearchParams({
        page: String(redirectsPage),
        pageSize: String(PAGE_SIZE),
      });
      if (redirectsSearch) params.set("search", redirectsSearch);
      params.set("isActive", "all");

      const res = await fetch(`/api/admin/seo/redirects?${params.toString()}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بارگذاری ریدایرکت‌ها ناموفق بود");
      setRedirectsData(payload as RedirectListResponse);
    } catch (err) {
      setRedirectsError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setRedirectsLoading(false);
    }
  }, [redirectsPage, redirectsSearch]);

  const loadAudit = useCallback(async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const summaryRes = await fetch("/api/admin/seo/audit");
      const summary = await summaryRes.json().catch(() => ({}));
      if (!summaryRes.ok) throw new Error(summary.error ?? "بارگذاری خلاصه ممیزی سئو ناموفق بود");
      setAuditSummary(summary as SeoAuditSummary);

      const detailUrl = auditType
        ? `/api/admin/seo/audit?detail=1&type=${auditType}`
        : "/api/admin/seo/audit?detail=1";
      const detailRes = await fetch(detailUrl);
      const detail = await detailRes.json().catch(() => ([]));
      if (!detailRes.ok) throw new Error(detail.error ?? "بارگذاری جزئیات ممیزی ناموفق بود");
      // Without a type the API returns a map keyed by entity type.
      setAuditDetail(
        Array.isArray(detail)
          ? (detail as SeoAuditDetail[])
          : (Object.values(detail as Record<string, SeoAuditDetail[]>).flat() as SeoAuditDetail[]),
      );
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setAuditLoading(false);
    }
  }, [auditType]);

  useEffect(() => {
    if (activeTab === "settings") loadSettings();
    else if (activeTab === "redirects") loadRedirects();
    else if (activeTab === "audit") loadAudit();
  }, [activeTab, loadSettings, loadRedirects, loadAudit]);

  // Debounced redirect search
  const redirectSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (redirectSearchTimer.current) clearTimeout(redirectSearchTimer.current);
    redirectSearchTimer.current = setTimeout(() => {
      setRedirectsPage(1);
      loadRedirects();
    }, 300);
    return () => {
      if (redirectSearchTimer.current) clearTimeout(redirectSearchTimer.current);
    };
  }, [redirectsSearch, loadRedirects]);

  // ========================================================================
  // MEDIA PICKER (OG image)
  // ========================================================================

  const handleMediaSelect = useCallback(
    (assets: { fileId: string; storageProvider: string }[]) => {
      if (assets.length === 0) {
        setMediaPickerOpen(false);
        return;
      }
      setFormData((prev: any) => ({
        ...prev,
        ogImageFileId: assets[0].fileId,
        ogImageStorageProvider: assets[0].storageProvider,
      }));
      setMediaPickerOpen(false);
    },
    [],
  );

  // ========================================================================
  // MODAL OPEN/CLOSE
  // ========================================================================

  const openSettingsModal = useCallback(() => {
    if (!settingsData) return;
    setFormData({
      siteTitleTemplate: settingsData.siteTitleTemplate,
      defaultMetaDescription: settingsData.defaultMetaDescription,
      ogImageFileId: settingsData.ogImageFileId,
      ogImageStorageProvider: settingsData.ogImageStorageProvider,
      canonicalBaseUrl: settingsData.canonicalBaseUrl,
      robotsDirectives: settingsData.robotsDirectives ?? "",
      indexEnabled: settingsData.indexEnabled,
    });
    setModalType("settings");
    setSaveError(null);
    setModalOpen(true);
  }, [settingsData]);

  const openRedirectModal = useCallback((rule?: RedirectRuleDto) => {
    setFormData({
      fromPath: rule?.fromPath ?? "",
      toPath: rule?.toPath ?? "",
      statusCode: rule?.statusCode ?? 301,
      isActive: rule?.isActive ?? true,
    });
    setEditingRedirect(rule ?? null);
    setSaveError(null);
    setModalType("redirect");
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setFormData(null);
    setEditingRedirect(null);
    setSaveError(null);
  }, []);

  // ========================================================================
  // SAVE
  // ========================================================================

  const saveItem = useCallback(async () => {
    if (!formData) return;
    setSaving(true);
    setSaveError(null);

    try {
      if (modalType === "settings") {
        const res = await fetch("/api/admin/seo", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            siteTitleTemplate: formData.siteTitleTemplate,
            defaultMetaDescription: formData.defaultMetaDescription,
            ogImageFileId: formData.ogImageFileId,
            ogImageStorageProvider: formData.ogImageStorageProvider,
            canonicalBaseUrl: formData.canonicalBaseUrl,
            robotsDirectives: formData.robotsDirectives,
            indexEnabled: formData.indexEnabled,
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payload.error ?? "ذخیره تنظیمات سئو ناموفق بود");
        setSettingsData(payload as GlobalSeoDto);
        setHasChanges(true);
      } else {
        const res = editingRedirect
          ? await fetch(`/api/admin/seo/redirects/${editingRedirect.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                fromPath: formData.fromPath,
                toPath: formData.toPath,
                statusCode: formData.statusCode,
                isActive: formData.isActive,
              }),
            })
          : await fetch("/api/admin/seo/redirects", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                fromPath: formData.fromPath,
                toPath: formData.toPath,
                statusCode: formData.statusCode,
                isActive: formData.isActive,
              }),
            });

        const payload = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payload.error ?? "ذخیره ریدایرکت ناموفق بود");
        setRedirectsData((d) => {
          if (!d) return d;
          return {
            ...d,
            items: d.items.map((i) =>
              i.id === payload.item?.id ? payload.item : i
            ),
          };
        });
      }

      closeModal();
      if (activeTab === "redirects") loadRedirects();
      if (activeTab === "settings") loadSettings();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "خطا در ذخیره‌سازی");
    } finally {
      setSaving(false);
    }
  }, [activeTab, modalType, editingRedirect, formData, closeModal, loadRedirects, loadSettings]);

  // ========================================================================
  // PUBLISH / DISCARD / TOGGLE / DELETE
  // ========================================================================

  const publishSeo = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish" }),
      });
      if (!res.ok) throw new Error("انتشار تنظیمات سئو ناموفق بود");
      const payload = await res.json().catch(() => ({}));
      setSettingsData(payload.seo as GlobalSeoDto);
      setHasChanges(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "خطا در انتشار");
    }
  }, []);

  const discardSeo = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "discard" }),
      });
      if (!res.ok) throw new Error("لغو تنظیمات سئو ناموفق بود");
      const payload = await res.json().catch(() => ({}));
      setSettingsData(payload.seo as GlobalSeoDto);
      setHasChanges(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "خطا در لغو تغییرات");
    }
  }, []);

  const toggleRedirect = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/admin/seo/redirects/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle" }),
      });
      if (!res.ok) throw new Error("تغییر وضعیت ناموفق بود");
      const payload = await res.json().catch(() => ({}));
      setRedirectsData((d) => {
        if (!d) return d;
        return {
          ...d,
          items: d.items.map((i) => (i.id === id ? payload.item : i)),
        };
      });
    } catch (err) {
      setRedirectsError(err instanceof Error ? err.message : "خطا در تغییر وضعیت");
    }
  }, []);

  const handleDeleteRedirect = useCallback(async () => {
    if (!deletingId) return;
    setDeletingId(null);
    setDeleteModalOpen(false);
    try {
      const res = await fetch(`/api/admin/seo/redirects/${deletingId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("حذف ریدایرکت ناموفق بود");
      setRedirectsData((d) => {
        if (!d) return d;
        return {
          ...d,
          items: d.items.filter((i) => i.id !== deletingId),
          total: d.total - 1,
        };
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "خطا در حذف");
    }
  }, [deletingId]);

  // ========================================================================
  // RENDER HELPERS
  // ========================================================================

  const statusBadge = (status: string) => {
    switch (status) {
      case "PUBLISHED":
        return <Badge className="bg-green-900/20 text-green-400 border border-green-700">منتشر شده</Badge>;
      case "DRAFT":
        return <Badge className="bg-neutral-800 text-neutral-400 border border-neutral-700">پیش‌نویس</Badge>;
      case "ARCHIVED":
        return <Badge className="bg-red-900/20 text-red-400 border border-red-700">آرشیو شده</Badge>;
      default:
        return <Badge className="bg-neutral-800 text-neutral-400">{status}</Badge>;
    }
  };

  const activeBadge = (isActive: boolean) => (
    <Badge className={`px-2 py-1 text-xs ${isActive ? "bg-green-900/20 text-green-400 border border-green-700" : "bg-red-900/20 text-red-400 border border-red-700"}`}>
      {isActive ? "فعال" : "غیرفعال"}
    </Badge>
  );

  const formatJalali = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return formatJalaliDate(new Date(iso));
    } catch {
      return "—";
    }
  };

  // ========================================================================
  // RENDER
  // ========================================================================

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-neutral-50">مدیریت سئو</h1>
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

      {/* ========== Tab: Global SEO Settings ========== */}
      {activeTab === "settings" && (
        <section>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
                <h2 className="text-lg font-semibold text-neutral-100 mb-4">تنظیمات جهانی سئو</h2>

                <div className="space-y-5">
                  <div>
                    <label className="block text-sm text-neutral-400 mb-1">
                      قالب عنوان سایت
                    </label>
                    <input
                      type="text"
                      value={settingsData?.siteTitleTemplate ?? "{title} | موبوتک"}
                      readOnly
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100"
                      placeholder="{title} | موبوتک"
                    />
                    <p className="text-xs text-neutral-500 mt-1">
                      قالب عنوان سایت داینامیک با عنوان صفحه جایگزین می‌شود.
                    </p>
                  </div>

                  <div>
                    <label className="block text-sm text-neutral-400 mb-1">
                      توضیحات متا پیش‌فرض
                    </label>
                    <textarea
                      value={settingsData?.defaultMetaDescription ?? ""}
                      readOnly
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 min-h-[80px]"
                      placeholder="توضیحات متا پیش‌فرض سایت..."
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-neutral-400 mb-1">
                      آدرس پایه کانونیک (Canonical Base URL)
                    </label>
                    <input
                      type="text"
                      value={settingsData?.canonicalBaseUrl ?? "https://mobotec.ir"}
                      dir="ltr"
                      readOnly
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100"
                      placeholder="https://mobotec.ir"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <Toggle
                      checked={settingsData?.indexEnabled ?? true}
                      onChange={() => {}}
                      disabled
                      ariaLabel="اندکس شدن در موتورهای جستجو"
                    />
                    <span className="text-sm text-neutral-300">
                      فعال بودن ایندکس‌سازی (index)
                    </span>
                  </div>

                  <div>
                    <label className="block text-sm text-neutral-400 mb-1">
                      دستورالعمل‌های robots.txt (اختیاری)
                    </label>
                    <textarea
                      value={(settingsData?.robotsDirectives ?? "").replace(/\\n/g, "\n")}
                      dir="ltr"
                      readOnly
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-left font-mono text-sm text-neutral-100 min-h-[80px]"
                      placeholder={"User-agent: *\nAllow: /"}
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-neutral-400 mb-1">
                      تصویر OG (Open Graph)
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setMediaPickerOpen(true);
                        }}
                        className="flex-1 p-4 bg-neutral-950 border border-neutral-700 rounded-lg flex items-center justify-center gap-3 hover:border-yellow-400 transition-colors"
                      >
                        {settingsData?.ogImageFileId ? (
                          <>
                            <img
                              src={mediaUrl(settingsData.ogImageFileId)}
                              alt="تصویر OG"
                              className="h-12 w-auto object-contain mr-2"
                            />
                            <span className="text-sm text-neutral-300 truncate">
                              تغییر تصویر OG
                            </span>
                          </>
                        ) : (
                          <span className="text-sm text-neutral-400">
                            انتخاب تصویر OG
                          </span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {hasChanges && (
                  <div className="mt-6 p-4 rounded-lg bg-yellow-900/20 border border-yellow-700">
                    <div className="flex items-start gap-3">
                      <AlertTriangle size={20} className="text-yellow-400 mt-0.5" />
                      <div>
                        <p className="text-sm text-yellow-300 font-medium">
                          تغییرات ذخیره‌نشده وجود دارد
                        </p>
                        <p className="text-xs text-yellow-400 mt-1">
                          برای اعمال تغییرات، روی دکمه «انتشار» کلیک کنید.
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={publishSeo}
                        disabled={saving}
                        className="flex-1 sm:flex-none sm:px-8 px-4 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg disabled:opacity-40"
                      >
                        {saving ? "در حال انتشار..." : "انتشار تغییرات"}
                      </button>
                      <button
                        type="button"
                        onClick={discardSeo}
                        disabled={saving}
                        className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-lg disabled:opacity-40"
                      >
                        لغو تغییرات
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-6">
              <button
                type="button"
                onClick={openSettingsModal}
                className="w-full px-4 py-3 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
              >
                <Save size={18} className="mr-2" />
                ویرایش تنظیمات سئو
              </button>

              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
                <h3 className="text-sm font-semibold text-neutral-300 mb-3">مقدار پیش‌فرض</h3>
                <ul className="space-y-2 text-sm text-neutral-400">
                  <li>
                    <span className="text-neutral-600">عنوان:</span>
                    <span className="text-neutral-300">{settingsData?.siteTitleTemplate ?? "{title} | موبوتک"}</span>
                  </li>
                  <li>
                    <span className="text-neutral-600">متا توضیحات:</span>
                    <span className="text-neutral-300">
                      {settingsData?.defaultMetaDescription ?? "—"}
                    </span>
                  </li>
                  <li>
                    <span className="text-neutral-600">آدرس کانونیک:</span>
                    <span className="text-neutral-300">
                      {settingsData?.canonicalBaseUrl ?? "https://mobotec.ir"}
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ========== Tab: Redirect Rules ========== */}
      {activeTab === "redirects" && (
        <section>
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="relative flex-1 max-w-md">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="search"
                value={redirectsSearch}
                onChange={(e) => setRedirectsSearch(e.target.value)}
                placeholder="جستجو در مسیر مبدا یا مقصد..."
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              />
            </div>
            <button
              type="button"
              onClick={() => openRedirectModal()}
              className="px-4 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
            >
              <Plus size={18} />
              افزودن ریدایرکت
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="admin-scroll-table w-full text-sm">
              <thead className="bg-neutral-900">
                <tr>
                  <th className="text-right p-3">مسیر مبدا</th>
                  <th className="text-right p-3">مسیر مقصد</th>
                  <th className="text-right p-3">کد وضعیت</th>
                  <th className="text-right p-3">فعال</th>
                  <th className="text-right p-3">تاریخ ایجاد</th>
                  <th className="text-right p-3">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {redirectsLoading || redirectsData === null ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-neutral-500">
                      در حال بارگذاری...
                    </td>
                  </tr>
                ) : redirectsData.items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-neutral-500">
                      <EmptyState title="ریدایرکتی یافت نشد" hint="ابتدا یک ریدایرکت بسازید" />
                    </td>
                  </tr>
                ) : (
                  redirectsData.items.map((rule) => (
                    <tr
                      key={rule.id}
                      className="border-b border-neutral-800/50 hover:bg-neutral-800/30"
                    >
                      <td className="py-3 px-4 text-neutral-300 truncate max-w-xs">
                        {rule.fromPath}
                      </td>
                      <td className="py-3 px-4 text-neutral-300 truncate max-w-xs">
                        {rule.toPath}
                      </td>
                      <td className="py-3 px-4">
                        <Badge className="bg-neutral-800 text-neutral-400 border border-neutral-700">
                          {rule.statusCode}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">{activeBadge(rule.isActive)}</td>
                      <td className="py-3 px-4 text-neutral-400 text-sm">
                        {formatJalali(rule.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => toggleRedirect(rule.id)}
                          className={`text-sm px-2 py-1 rounded ${
                            rule.isActive
                              ? "text-green-400 hover:bg-green-900/20"
                              : "text-red-400 hover:bg-red-900/20"
                          }`}
                          aria-label={rule.isActive ? "غیرفعال‌سازی" : "فعال‌سازی"}
                        >
                          {rule.isActive ? "غیرفعال" : "فعال"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openRedirectModal(rule)}
                          className="text-neutral-400 hover:text-yellow-400 ml-3"
                          aria-label={`ویرایش ریدایرکت ${rule.fromPath}`}
                        >
                          <Edit3 size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeletingId(rule.id);
                            setDeleteModalOpen(true);
                          }}
                          className="text-neutral-500 hover:text-red-400"
                          aria-label="حذف"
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

          {redirectsData && (
            <Pagination
              page={redirectsData.page}
              totalPages={redirectsData.totalPages}
              onChange={setRedirectsPage}
              total={redirectsData.total}
            />
          )}
        </section>
      )}

      {/* ========== Tab: SEO Audit ========== */}
      {activeTab === "audit" && (
        <section>
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-semibold text-neutral-100">
                بررسی صفحات ناقص (ممیزی سئو)
              </h2>
              <p className="text-sm text-neutral-400">
                لیستی از محصولات، دسته‌بندی‌ها، برندها، صفحات و مقالاتی که
                عنوان یا توضیحات سئو ندارند.
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadAudit()}
              className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 text-sm"
            >
              <RefreshCw size={16} className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 mr-2" />
              بازخوانی
            </button>
          </div>

          {/* Summary KPI cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-6">
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
              <div className="text-xs text-neutral-500 uppercase tracking-wider mb-1">
                کل صفحات ناقص
              </div>
              <div className="text-2xl font-bold text-yellow-400">
                {auditSummary ? toPersianDigits(auditSummary.totalMissing) : "…"}
              </div>
            </div>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
              <div className="text-xs text-neutral-500 uppercase tracking-wider mb-1">
                محصولات
              </div>
              <div className="text-xl font-bold text-neutral-100">
                {auditSummary ? toPersianDigits(auditSummary.byType?.product ?? 0) : "…"}
              </div>
            </div>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
              <div className="text-xs text-neutral-500 uppercase tracking-wider mb-1">
                دسته‌بندی‌ها
              </div>
              <div className="text-xl font-bold text-neutral-100">
                {auditSummary ? toPersianDigits(auditSummary.byType?.category ?? 0) : "…"}
              </div>
            </div>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
              <div className="text-xs text-neutral-500 uppercase tracking-wider mb-1">
                برندها
              </div>
              <div className="text-xl font-bold text-neutral-100">
                {auditSummary ? toPersianDigits(auditSummary.byType?.brand ?? 0) : "…"}
              </div>
            </div>
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
              <div className="text-xs text-neutral-500 uppercase tracking-wider mb-1">
                صفحات و مقالات
              </div>
              <div className="text-xl font-bold text-neutral-100">
                {auditSummary
                  ? toPersianDigits(
                      (auditSummary.byType?.page ?? 0) + (auditSummary.byType?.article ?? 0),
                    )
                  : "…"}
              </div>
            </div>
          </div>

          <div className="flex gap-3 mb-4">
            <select
              value={auditType ?? ""}
              onChange={(e) => {
                // loadAudit identity changes with auditType; the effect reloads.
                // Calling it here would use the stale previous filter.
                setAuditType(e.target.value || null);
                setAuditDetail(null);
              }}
              className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
            >
              <option value="">همه انواع</option>
              <option value="product">محصولات</option>
              <option value="category">دسته‌بندی‌ها</option>
              <option value="brand">برندها</option>
              <option value="page">صفحات ثابت</option>
              <option value="article">مقالات</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="admin-scroll-table w-full text-sm">
              <thead className="bg-neutral-900">
                <tr>
                  <th className="text-right p-3">نوع موجودی</th>
                  <th className="text-right p-3">عنوان</th>
                  <th className="text-right p-3">اسلاگ</th>
                  <th className="text-right p-3">عنوان سئو</th>
                  <th className="text-right p-3">توضیحات سئو</th>
                  <th className="text-right p-3">وضعیت</th>
                  <th className="text-right p-3">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {auditLoading || auditSummary === null ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-neutral-500">
                      در حال بارگذاری...
                    </td>
                  </tr>
                ) : auditDetail === null ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-neutral-500">
                      برای دیدن جزئیات، یک نوع را از فیلتر بالا انتخاب کنید.
                    </td>
                  </tr>
                ) : auditDetail.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-neutral-500">
                      <EmptyState
                        title="صفحه ناقصی یافت نشد"
                        hint="همه موارد مربوط به این دسته دارای سئو کامل هستند."
                      />
                    </td>
                  </tr>
                ) : (
                  auditDetail.map((item) => (
                    <tr
                      key={item.entityId}
                      className="border-b border-neutral-800/50 hover:bg-neutral-800/30"
                    >
                      <td className="py-3 px-4 text-neutral-400 text-xs">
                        {item.entityType === "product"
                          ? "محصول"
                          : item.entityType === "category"
                            ? "دسته‌بندی"
                            : item.entityType === "brand"
                              ? "برند"
                              : item.entityType === "page"
                                ? "صفحه ثابت"
                                : "مقاله"}
                      </td>
                      <td className="py-3 px-4 text-neutral-300">{item.title}</td>
                      <td className="py-3 px-4 text-neutral-500 text-sm truncate max-w-xs">
                        {item.slug ?? "—"}
                      </td>
                      <td className="py-3 px-4 text-neutral-400">
                        {item.seoTitle ?? "—"}
                      </td>
                      <td className="py-3 px-4 text-neutral-400">
                        {item.seoDescription ?? "—"}
                      </td>
                      <td className="py-3 px-4">{statusBadge(item.status ?? "—")}</td>
                      <td className="py-3 px-4 text-right">
                        <a
                          href={item.editUrl}
                          className="text-neutral-400 hover:text-yellow-400 underline underline-offset-2"
                          aria-label={`ویرایش ${item.title}`}
                        >
                          <Edit3 size={16} />
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ========== Settings Modal ========== */}
      {modalOpen && formData && (
        <Modal
          open={modalOpen}
          onClose={closeModal}
          title={
            modalType === "settings"
              ? "ویرایش تنظیمات جهانی سئو"
              : editingRedirect
                ? "ویرایش ریدایرکت"
                : "افزودن ریدایرکت جدید"
          }
          size="xl"
          footer={
          <>
            <button
              type="button"
              onClick={closeModal}
              disabled={saving}
              className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 disabled:opacity-40"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={saveItem}
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? "در حال ذخیره..." : "ذخیره"}
            </button>
          </>
        }
      >
        {saveError && (
          <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
            {saveError}
          </div>
        )}

        {modalType === "settings" && (
          <div className="space-y-5">
            <div>
              <label className="block text-sm text-neutral-400 mb-1">قالب عنوان سایت</label>
              <input
                type="text"
                value={formData?.siteTitleTemplate ?? ""}
                onChange={(e) =>
                  setFormData((p: any) => ({ ...p, siteTitleTemplate: e.target.value }))
                }
                placeholder="{title} | موبوتک"
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">
                توضیحات متا پیش‌فرض
              </label>
              <textarea
                value={formData?.defaultMetaDescription ?? ""}
                onChange={(e) =>
                  setFormData((p: any) => ({ ...p, defaultMetaDescription: e.target.value }))
                }
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 min-h-[100px]"
              />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">
                آدرس پایه کانونیک
              </label>
              <input
                type="text"
                dir="ltr"
                value={formData?.canonicalBaseUrl ?? ""}
                onChange={(e) =>
                  setFormData((p: any) => ({ ...p, canonicalBaseUrl: e.target.value }))
                }
                placeholder="https://mobotec.ir"
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">
                دستورالعمل‌های robots.txt
              </label>
              <textarea
                value={(formData?.robotsDirectives ?? "").replace(/\\n/g, "\n")}
                dir="ltr"
                onChange={(e) =>
                  setFormData((p: any) => ({ ...p, robotsDirectives: e.target.value }))
                }
                placeholder={"User-agent: *\nAllow: /"}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-left font-mono text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 min-h-[100px]"
              />
            </div>
            <div className="flex items-center gap-3">
              <label className="text-sm text-neutral-300">فعال بودن اندیس‌سازی:</label>
              <Toggle
                checked={formData?.indexEnabled ?? true}
                onChange={(checked: boolean) =>
                  setFormData((p: any) => ({ ...p, indexEnabled: checked }))
                }
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setMediaPickerOpen(true);
                }}
                className="flex-1 p-4 bg-neutral-950 border border-neutral-700 rounded-lg flex items-center justify-center gap-3 hover:border-yellow-400 transition-colors"
              >
                {formData?.ogImageFileId ? (
                  <>
                    <img
                      src={mediaUrl(formData.ogImageFileId ?? "")}
                      alt="تصویر OG"
                      className="h-12 w-auto object-contain mr-2"
                    />
                    <span className="text-sm text-neutral-300 truncate">
                      تغییر تصویر OG
                    </span>
                  </>
                ) : (
                  <span className="text-sm text-neutral-400">انتخاب تصویر OG</span>
                )}
              </button>
            </div>
          </div>
        )}

        {modalType === "redirect" && (
          <div className="space-y-5">
            <div>
              <label className="block text-sm text-neutral-400 mb-1">مسیر مبدا</label>
              <input
                type="text"
                value={formData?.fromPath ?? ""}
                onChange={(e) =>
                  setFormData((p: any) => ({ ...p, fromPath: e.target.value }))
                }
                placeholder="/old-page"
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">مسیر مقصد</label>
              <input
                type="text"
                value={formData?.toPath ?? ""}
                onChange={(e) =>
                  setFormData((p: any) => ({ ...p, toPath: e.target.value }))
                }
                placeholder="/new-page"
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="block text-sm text-neutral-400 mb-1">کد وضعیت</label>
              <select
                value={formData?.statusCode ?? 301}
                onChange={(e) =>
                  setFormData((p: any) => ({ ...p, statusCode: Number(e.target.value) }))
                }
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              >
                <option value={301}>301 — دائمی</option>
                <option value={302}>302 — موقت</option>
              </select>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={formData?.isActive ?? false}
                onChange={(e) =>
                  setFormData((p: any) => ({ ...p, isActive: e.target.checked }))
                }
                className="w-4 h-4 rounded bg-neutral-900 border-neutral-600 text-yellow-400 focus:ring-yellow-500"
              />
              <label className="text-sm text-neutral-300">فعال</label>
            </div>
          </div>
        )}
      </Modal>
      )}

      {/* ========== Media Picker ========== */}
      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        onSelect={handleMediaSelect}
        title="انتخاب تصویر OG"
        multiple={false}
      />

      {/* ========== Delete Dialog ========== */}
      <div
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center"
        style={{ display: deleteModalOpen ? "block" : "none" }}
      >
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 max-w-md w-full">
          <h3 className="text-lg font-semibold text-neutral-100 mb-2">تایید حذف</h3>
          <p className="text-neutral-400 mb-6">
            آیا مطمئن هستید که می‌خواهید این ریدایرکت را حذف کنید؟ این عملیات قابل بازگشت نیست.
          </p>
          <div className="flex gap-3 justify-end">
            <button
              type="button"
              onClick={() => setDeleteModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={handleDeleteRedirect}
              className="px-4 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-neutral-950 font-semibold"
            >
              حذف
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}