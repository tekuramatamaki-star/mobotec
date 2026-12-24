/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect */
"use client";

/**
 * Users & Security Page — `/admin/users`
 *
 * 100% Persian-First RTL UI:
 * - Admin table (username, email, Persian role badge, status, Jalali lastLoginAt, session count)
 * - Create/Edit modal with per-module permission checkboxes
 * - Reset Password modal
 * - Unlock button + "خروج از همه دستگاه‌ها" action
 * - Protects last SUPER_ADMIN and self-demotion/deactivation
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Plus, Search, Edit3, Lock, LogOut, RefreshCw } from "lucide-react";

import {
  persianRoleLabel,
  roleBadgeColor,
} from "@/lib/auth/roles";
import { formatJalaliDate, toPersianDigits } from "@/lib/persian";
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  Modal,
  Pagination,
} from "@/components/admin/ui";

interface AdminUserDto {
  id: string;
  username: string;
  email: string;
  role: string;
  permissions: Record<string, unknown>;
  isActive: boolean;
  twoFactorEnabled: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  sessionCount: number;
  createdAt: string;
  updatedAt: string;
}

interface ListResponse {
  items: AdminUserDto[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

const PERMISSIONS = [
  { key: "products:manage", label: "مدیریت محصولات" },
  { key: "categories:manage", label: "مدیریت دسته‌بندی‌ها" },
  { key: "brands:manage", label: "مدیریت برندها" },
  { key: "inventory:manage", label: "مدیریت انبار" },
  { key: "content:manage", label: "مدیریت محتوا" },
  { key: "seo:manage", label: "مدیریت سئو" },
  { key: "contacts:manage", label: "مدیریت مخاطبان" },
  { key: "users:manage", label: "مدیریت کاربران" },
  { key: "analytics:view", label: "مشاهده آمار" },
];

const PAGE_SIZE = 20;

// ---------------------------------------------------------------------------
// AdminUsers Page
// ---------------------------------------------------------------------------

export default function UsersPage() {
  const [data, setData] = useState<ListResponse | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modals
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Reset password modal
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetSaving, setResetSaving] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Actions
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{
    id: string;
    action: "deactivate" | "unlock" | "revoke";
    label: string;
  } | null>(null);

  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ========================================================================
  // LOADER
  // ========================================================================

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });
      if (search) params.set("search", search);
      if (roleFilter) params.set("role", roleFilter);
      if (activeFilter !== "all") params.set("isActive", activeFilter);

      const res = await fetch(`/api/admin/users?${params.toString()}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بارگذاری کاربران ناموفق بود");
      setData(payload as ListResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setLoading(false);
    }
  }, [page, search, roleFilter, activeFilter]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
  }, [searchInput]);

  // ========================================================================
  // MODAL OPEN/CLOSE
  // ========================================================================

  const openCreateModal = useCallback(() => {
    setFormData({
      username: "",
      email: "",
      password: "",
      role: "VIEWER",
      permissions: {},
      isActive: true,
    });
    setEditingId(null);
    setSaveError(null);
    setModalMode("create");
    setModalOpen(true);
  }, []);

  const openEditModal = useCallback((item: AdminUserDto) => {
    setFormData({
      username: item.username,
      email: item.email,
      password: "",
      role: item.role,
      permissions: item.permissions,
      isActive: item.isActive,
    });
    setEditingId(item.id);
    setSaveError(null);
    setModalMode("edit");
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setFormData(null);
    setEditingId(null);
    setSaveError(null);
  }, []);

  // ========================================================================
  // SAVE
  // ========================================================================

  const saveAdmin = useCallback(async () => {
    if (!formData) return;
    setSaving(true);
    setSaveError(null);

    try {
      const payload: any = {
        username: formData.username,
        email: formData.email,
        role: formData.role,
        permissions: formData.permissions,
        isActive: formData.isActive,
      };
      if (modalMode === "create") {
        payload.password = formData.password;
      }

      const res = editingId
        ? await fetch(`/api/admin/users/${editingId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/admin/users", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

      const payloadJson = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payloadJson.error ?? "ذخیره کاربر ناموفق بود");

      setData((d) => {
        if (!d) return d;
        return {
          ...d,
          items: d.items.map((i) =>
            i.id === payloadJson.item?.id ? payloadJson.item : i
          ),
        };
      });

      closeModal();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "خطا در ذخیره‌سازی");
    } finally {
      setSaving(false);
    }
  }, [editingId, modalMode, formData, closeModal]);

  // ========================================================================
  // ACTIONS
  // ========================================================================

  const runAction = useCallback(async () => {
    if (!confirmTarget) return;
    const { id, action, label } = confirmTarget;
    setActionLoading(id);
    setConfirmOpen(false);

    try {
      let res: Response;
      if (action === "unlock") {
        res = await fetch(`/api/admin/users/${id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "unlock" }),
        });
      } else if (action === "revoke") {
        res = await fetch(`/api/admin/users/${id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "revoke-sessions" }),
        });
      } else {
        res = await fetch(`/api/admin/users/${id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "deactivate" }),
        });
      }

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? `عملیات ${label} ناموفق بود`);

      setData((d) => {
        if (!d) return d;
        return {
          ...d,
          items: d.items.map((i) =>
            i.id === id ? (payload.item ?? i) : i
          ),
        };
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "خطا در انجام عملیات");
    } finally {
      setActionLoading(null);
      setConfirmTarget(null);
    }
  }, [confirmTarget]);

  const handleDeactivate = useCallback((id: string) => {
    setConfirmTarget({ id, action: "deactivate", label: "غیرفعال‌سازی" });
    setConfirmOpen(true);
  }, []);

  const handleUnlock = useCallback((id: string) => {
    setConfirmTarget({ id, action: "unlock", label: "باز کردن قفل" });
    setConfirmOpen(true);
  }, []);

  const handleRevoke = useCallback((id: string) => {
    setConfirmTarget({ id, action: "revoke", label: "خروج از همه دستگاه‌ها" });
    setConfirmOpen(true);
  }, []);

  const openResetPassword = useCallback((id: string) => {
    setResetTargetId(id);
    setResetPassword("");
    setResetError(null);
    setResetModalOpen(true);
  }, []);

  const doResetPassword = useCallback(async () => {
    if (!resetTargetId) return;
    setResetSaving(true);
    setResetError(null);
    try {
      const res = await fetch(`/api/admin/users/${resetTargetId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset-password", password: resetPassword }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بازنشانی رمز عبور ناموفق بود");
      setResetModalOpen(false);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : "خطا در بازنشانی رمز عبور");
    } finally {
      setResetSaving(false);
    }
  }, [resetTargetId, resetPassword]);

  // ========================================================================
  // RENDER HELPERS
  // ========================================================================

  const formatJalali = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return formatJalaliDate(new Date(iso));
    } catch {
      return "—";
    }
  };

  const statusCell = (u: AdminUserDto) => {
    if (!u.isActive) {
      return <Badge tone="red">غیرفعال</Badge>;
    }
    if (u.lockedUntil) {
      return <Badge tone="red">قفل‌شده</Badge>;
    }
    return <Badge tone="green">فعال</Badge>;
  };

  // ========================================================================
  // RENDER
  // ========================================================================

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">کاربران و امنیت</h1>
          <p className="mt-1 text-neutral-400">
            مدیریت کاربران مدیران، نقش‌ها، مجوزها و وضعیت حساب
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="flex items-center gap-2 px-4 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
        >
          <Plus size={18} />
          افزودن مدیر
        </button>
      </div>

      {/* Search + filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative w-full sm:w-auto sm:flex-1 sm:max-w-md">
          <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="جستجو در نام کاربری یا ایمیل..."
            className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => { setRoleFilter(e.target.value); setPage(1); }}
          className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
        >
          <option value="">همه نقش‌ها</option>
          <option value="SUPER_ADMIN">مدیر کل</option>
          <option value="ADMIN">مدیر</option>
          <option value="PRODUCT_MANAGER">مدیر محصولات</option>
          <option value="INVENTORY_MANAGER">مدیر انبار</option>
          <option value="CONTENT_MANAGER">مدیر محتوا</option>
          <option value="SEO_MANAGER">مدیر سئو</option>
          <option value="VIEWER">ناظر</option>
        </select>
        <select
          value={activeFilter}
          onChange={(e) => { setActiveFilter(e.target.value); setPage(1); }}
          className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
        >
          <option value="all">همه وضعیت‌ها</option>
          <option value="true">فعال</option>
          <option value="false">غیرفعال</option>
        </select>
        <button
          type="button"
          onClick={() => setPage(1)}
          disabled={loading}
          className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 disabled:opacity-40"
        >
          <RefreshCw size={16} />
          بازخوانی
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Table */}
      {loading || !data ? (
        <div className="rounded-lg border border-neutral-800 bg-neutral-900 p-10 text-center">
          <p className="text-neutral-500 text-sm">در حال بارگذاری...</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="admin-scroll-table w-full text-sm">
          <thead className="bg-neutral-900">
            <tr>
              <th className="text-right p-3">نام کاربری</th>
              <th className="text-right p-3">ایمیل</th>
              <th className="text-right p-3">نقش</th>
              <th className="text-right p-3">مجوزها</th>
              <th className="text-right p-3">وضعیت</th>
              <th className="text-right p-3">آخرین ورود</th>
              <th className="text-right p-3">نشست‌های فعال</th>
              <th className="text-right p-3">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {(data?.items.length ?? 0) === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-neutral-500">
                  <EmptyState title="کاربری یافت نشد" hint={search || roleFilter || activeFilter !== "all" ? "عبارت جستجو یا فیلترها را تغییر دهید" : "ابتدا یک مدیر جدید بسازید"} />
                </td>
              </tr>
            ) : (
              data.items.map((u) => (
                <tr
                  key={u.id}
                  className="border-b border-neutral-800/50 hover:bg-neutral-800/30"
                >
                  <td className="py-3 px-4 text-neutral-300 truncate max-w-xs">
                    {u.username}
                  </td>
                  <td className="py-3 px-4 text-neutral-400 truncate max-w-xs">
                    {u.email}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-medium ${roleBadgeColor(u.role)}`}
                    >
                      {persianRoleLabel(u.role)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-neutral-400 text-xs">
                    {u.role === "SUPER_ADMIN"
                      ? "همه مجوزها"
                      : Object.keys(u.permissions).length > 0
                        ? `${toPersianDigits(Object.keys(u.permissions).length)} مجوز تکمیلی`
                        : "مجوز تکمیلی ندارد"}
                  </td>
                  <td className="py-3 px-4">{statusCell(u)}</td>
                  <td className="py-3 px-4 text-neutral-400 text-xs">
                    {formatJalali(u.lastLoginAt)}
                  </td>
                  <td className="py-3 px-4 text-neutral-100 text-xs">
                    {toPersianDigits(u.sessionCount)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className="text-neutral-400 hover:text-yellow-400 mr-2"
                      aria-label="ویرایش"
                    >
                      <Edit3 size={16} />
                    </button>
                    {u.isActive ? (
                      <>
                        {u.lockedUntil && (<button
                          type="button"
                          onClick={() => handleUnlock(u.id)}
                          className="text-neutral-500 hover:text-green-400 mr-2"
                          title="باز کردن قفل"
                        >
                          <Lock size={16} />
                        </button>)}
                        <button
                          type="button"
                          onClick={() => handleRevoke(u.id)}
                          className="text-neutral-500 hover:text-red-400 mr-2"
                          title="خروج از همه دستگاه‌ها"
                        >
                          <LogOut size={16} />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDeactivate(u.id)}
                        className="text-neutral-500 hover:text-red-400"
                        title="بازگردانی"
                      >
                        <Edit3 size={16} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openResetPassword(u.id)}
                      className="text-neutral-500 hover:text-blue-400"
                      title="بازنشانی رمز عبور"
                    >
                      <Lock size={16} className="text-blue-400" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          </table>
          </div>
          <Pagination
            page={data.page}
            totalPages={data.totalPages}
            onChange={setPage}
            total={data.total}
          />
        </>
      )}

      {/* ========== Create/Edit Modal ========== */}
      {modalOpen && formData && (
        <Modal
          open={modalOpen}
          onClose={closeModal}
        title={
          modalMode === "create" ? "افزودن مدیر جدید" : "ویرایش مدیر"
        }
        size="lg"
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
              onClick={saveAdmin}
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm text-neutral-400 mb-1">نام کاربری</label>
            <input
              type="text"
              value={formData.username}
              onChange={(e) =>
                setFormData((p: any) => ({ ...p, username: e.target.value }))
              }
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <div>
            <label className="block text-sm text-neutral-400 mb-1">ایمیل</label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) =>
                setFormData((p: any) => ({ ...p, email: e.target.value }))
              }
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            />
          </div>
          {modalMode === "create" && (
            <div className="md:col-span-2">
              <label className="block text-sm text-neutral-400 mb-1">رمز عبور</label>
              <input
                type="password"
                value={formData.password}
                onChange={(e) =>
                  setFormData((p: any) => ({ ...p, password: e.target.value }))
                }
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              />
            </div>
          )}
          <div className="md:col-span-2">
            <label className="block text-sm text-neutral-400 mb-1">نقش</label>
            <select
              value={formData.role}
              onChange={(e) =>
                setFormData((p: any) => ({ ...p, role: e.target.value }))
              }
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            >
              <option value="SUPER_ADMIN">مدیر کل</option>
              <option value="ADMIN">مدیر</option>
              <option value="PRODUCT_MANAGER">مدیر محصولات</option>
              <option value="INVENTORY_MANAGER">مدیر انبار</option>
              <option value="CONTENT_MANAGER">مدیر محتوا</option>
              <option value="SEO_MANAGER">مدیر سئو</option>
              <option value="VIEWER">ناظر</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm text-neutral-400 mb-1">مجوزهای تکمیلی</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PERMISSIONS.map((perm) => {
                const checked = Boolean(formData.permissions?.[perm.key]);
                return (
                  <label key={perm.key} className="flex items-center gap-2 p-2 rounded-lg bg-neutral-950 border border-neutral-700 hover:border-yellow-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setFormData((p: any) => ({
                          ...p,
                          permissions: {
                            ...p.permissions,
                            [perm.key]: e.target.checked,
                          },
                        }))
                      }
                      className="rounded bg-neutral-900 border-neutral-600 text-yellow-400 focus:ring-yellow-500"
                    />
                    <span className="text-sm text-neutral-300">{perm.label}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="md:col-span-2">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={formData.isActive}
                onChange={(e) =>
                  setFormData((p: any) => ({ ...p, isActive: e.target.checked }))
                }
                className="rounded bg-neutral-900 border-neutral-600 text-yellow-400 focus:ring-yellow-500"
              />
              <label className="text-sm text-neutral-300">فعال</label>
            </div>
          </div>
        </div>
      </Modal>
      )}

      {/* ========== Reset Password Modal ========== */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="بازنشانی رمز عبور"
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setResetModalOpen(false)}
              disabled={resetSaving}
              className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 disabled:opacity-40"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={doResetPassword}
              disabled={resetSaving}
              className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {resetSaving ? "در حال ذخیره..." : "ذخیره"}
            </button>
          </>
        }
      >
        {resetError && (
          <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
            {resetError}
          </div>
        )}
        <div className="space-y-3">
          <div>
            <label className="block text-sm text-neutral-400 mb-1">رمز عبور جدید</label>
            <input
              type="password"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <p className="text-xs text-neutral-500">
            حداقل ۱۲ کاراکتر. رمز عبور جدید برای این مدیر ثبت می‌شود.
          </p>
        </div>
      </Modal>

      {/* ========== Confirm Dialog ========== */}
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={runAction}
        title={confirmTarget ? `تایید ${confirmTarget.label}` : "تایید عملیات"}
        message={
          confirmTarget?.action === "deactivate"
            ? "آیا مطمئن هستید که می‌خواهید این کاربر را غیرفعال کنید؟"
            : confirmTarget?.action === "unlock"
              ? "آیا مطمئن هستید که می‌خواهید قفل این کاربر را باز کنید؟"
              : "آیا مطمئن هستید که می‌خواهید تمام جلسات این کاربر را لغو کنید؟"
        }
        confirmLabel={confirmTarget?.label ?? "تایید"}
        cancelLabel="انصراف"
        pending={actionLoading === confirmTarget?.id}
      />
    </div>
  );
}
