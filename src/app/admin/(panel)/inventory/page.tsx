"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Trash2,
  Search,
  RefreshCw,
  FileText,
  Barcode,
  Package,
  ArrowUpRight,
  Minus,
} from "lucide-react";
import { toPersianDigits, formatJalaliDate } from "@/lib/persian";
import { InventoryMovementDto, DeviceImeiDto } from "@/services/db/inventory";
import {
  ConfirmDialog,
  Modal,
  Badge,
  EmptyState,
  Pagination,
} from "@/components/admin/ui";

type Tab = "stock" | "movements" | "imei";

interface StockMovementFormData {
  productId: string;
  type: "INITIAL" | "IN" | "OUT" | "ADJUSTMENT";
  quantityChange: number;
  reason: string;
}

interface ImeiFormData {
  productId: string;
  imei: string;
  serialNumber: string;
  model: string;
  color: string;
  storage: string;
  entryDate: string;
  notes: string;
}

const TYPE_LABELS: Record<StockMovementFormData["type"], string> = {
  INITIAL: "موجودی اولیه",
  IN: "ورود به انبار",
  OUT: "خروج از انبار",
  ADJUSTMENT: "تنظیم دستی",
};

const TYPE_TONES: Record<StockMovementFormData["type"], "green" | "yellow" | "red" | "blue"> = {
  INITIAL: "blue",
  IN: "green",
  OUT: "red",
  ADJUSTMENT: "yellow",
};

const STATUS_LABELS: Record<DeviceImeiDto["status"], string> = {
  IN_STOCK: "موجود",
  RESERVED: "رزرو شده",
  SOLD: "فروخته شده",
  DEFECTIVE: "معیوب",
};

const STATUS_TONES: Record<DeviceImeiDto["status"], "green" | "yellow" | "blue" | "red"> = {
  IN_STOCK: "green",
  RESERVED: "yellow",
  SOLD: "blue",
  DEFECTIVE: "red",
};

const defaultMovementForm: StockMovementFormData = {
  productId: "",
  type: "IN",
  quantityChange: 1,
  reason: "",
};

const defaultImeiForm: ImeiFormData = {
  productId: "",
  imei: "",
  serialNumber: "",
  model: "",
  color: "",
  storage: "",
  entryDate: new Date().toISOString().split("T")[0],
  notes: "",
};

export default function InventoryPage() {
  const [activeTab, setActiveTab] = useState<Tab>("stock");

  // Stock summary
  const [summaryLoaded, setSummaryLoaded] = useState(false);
  const [stockSummary, setStockSummary] = useState({
    totalProducts: 0,
    totalStock: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  });

  // Movements
  const [movements, setMovements] = useState<InventoryMovementDto[]>([]);
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [movementsPage, setMovementsPage] = useState(1);
  const [movementsTotalPages, setMovementsTotalPages] = useState(1);
  const [movementsTotal, setMovementsTotal] = useState(0);
  const [movementsTypeFilter, setMovementsTypeFilter] = useState<
    "INITIAL" | "IN" | "OUT" | "ADJUSTMENT" | ""
  >("");

  // IMEIs
  const [imeis, setImeis] = useState<DeviceImeiDto[]>([]);
  const [imeisLoading, setImeisLoading] = useState(false);
  const [imeisPage, setImeisPage] = useState(1);
  const [imeisTotalPages, setImeisTotalPages] = useState(1);
  const [imeisTotal, setImeisTotal] = useState(0);
  const [imeisSearch, setImeisSearch] = useState("");
  const [imeisStatusFilter, setImeisStatusFilter] = useState<
    "IN_STOCK" | "RESERVED" | "SOLD" | "DEFECTIVE" | ""
  >("");

  // Modals
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [movementForm, setMovementForm] = useState<StockMovementFormData>(defaultMovementForm);
  const [movementFormErrors, setMovementFormErrors] = useState<Record<string, string>>({});
  const [movementSubmitting, setMovementSubmitting] = useState(false);

  const [imeiModalOpen, setImeiModalOpen] = useState(false);
  const [imeiForm, setImeiForm] = useState<ImeiFormData>(defaultImeiForm);
  const [imeiFormErrors, setImeiFormErrors] = useState<Record<string, string>>({});
  const [imeiSubmitting, setImeiSubmitting] = useState(false);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmType, setDeleteConfirmType] = useState<"movement" | "imei" | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Products for select dropdowns
  const [products, setProducts] = useState<{ id: string; name: string; sku: string }[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);

  const loadStockSummary = useCallback(async () => {
    await Promise.resolve();
    try {
      const res = await fetch("/api/admin/inventory");
      if (res.ok) {
        const data = await res.json();
        setStockSummary(data); setSummaryLoaded(true);
      }
    } catch (err) {
      console.error("Failed to load stock summary:", err);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    await Promise.resolve();
    setProductsLoading(true);
    try {
      const res = await fetch("/api/admin/products?pageSize=500");
      if (res.ok) {
        const data = await res.json();
        setProducts(data.items ?? []);
      }
    } catch (err) {
      console.error("Failed to load products:", err);
    } finally {
      setProductsLoading(false);
    }
  }, []);

  const loadMovements = useCallback(async () => {
    await Promise.resolve();
    setMovementsLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(movementsPage),
        pageSize: "20",
      });
      if (movementsTypeFilter) params.set("type", movementsTypeFilter);

      const res = await fetch(`/api/admin/inventory?${params}`);
      if (res.ok) {
        const data = await res.json();
        setMovements(data.items ?? []);
        setMovementsTotalPages(data.totalPages ?? 1);
        setMovementsTotal(data.total ?? 0);
      }
    } catch (err) {
      console.error("Failed to load movements:", err);
    } finally {
      setMovementsLoading(false);
    }
  }, [movementsPage, movementsTypeFilter]);

  const loadImeis = useCallback(async () => {
    await Promise.resolve();
    setImeisLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(imeisPage),
        pageSize: "20",
      });
      if (imeisSearch) params.set("search", imeisSearch);
      if (imeisStatusFilter) params.set("status", imeisStatusFilter);

      const res = await fetch(`/api/admin/imei?${params}`);
      if (res.ok) {
        const data = await res.json();
        setImeis(data.items ?? []);
        setImeisTotalPages(data.totalPages ?? 1);
        setImeisTotal(data.total ?? 0);
      }
    } catch (err) {
      console.error("Failed to load IMEIs:", err);
    } finally {
      setImeisLoading(false);
    }
  }, [imeisPage, imeisSearch, imeisStatusFilter]);

  // Initial load
  useEffect(() => {
    (async () => {
      await Promise.resolve();
      loadStockSummary();
      loadProducts();
      if (activeTab === "movements") loadMovements();
      if (activeTab === "imei") loadImeis();
    })();
  }, [activeTab, loadStockSummary, loadProducts, loadMovements, loadImeis]);

  // Movement form handlers
  function handleMovementSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMovementFormErrors({});

    if (!movementForm.productId) {
      setMovementFormErrors({ productId: "انتخاب محصول الزامی است" });
      return;
    }
    if (movementForm.quantityChange === 0) {
      setMovementFormErrors({ quantityChange: "مقدار باید غیرصفر باشد" });
      return;
    }
    if (movementForm.type === "OUT" && movementForm.quantityChange > 0) {
      setMovementFormErrors({ quantityChange: "خروج از انبار باید منفی باشد" });
      return;
    }
    if (["IN", "INITIAL"].includes(movementForm.type) && movementForm.quantityChange < 0) {
      setMovementFormErrors({ quantityChange: "ورود به انبار باید مثبت باشد" });
      return;
    }

    setMovementSubmitting(true);
    fetch("/api/admin/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(movementForm),
    })
      .then((res) => {
        if (!res.ok) return res.json().then((e) => Promise.reject(e));
        return res.json();
      })
      .then(() => {
        setMovementModalOpen(false);
        setMovementForm(defaultMovementForm);
        loadStockSummary();
        loadMovements();
      })
      .catch((err) => {
        alert(err?.error ?? "خطا در ثبت حرکت");
      })
      .finally(() => setMovementSubmitting(false));
  }

  function openMovementModal() {
    setMovementForm(defaultMovementForm);
    setMovementModalOpen(true);
  }

  // IMEI form handlers
  function validateImei(imei: string): boolean {
    const english = imei.replace(/[۰-۹]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0x06f0 + 0x30));
    return /^\d{15}$/.test(english);
  }

  function handleImeiSubmit(e: React.FormEvent) {
    e.preventDefault();
    setImeiFormErrors({});

    if (!imeiForm.imei) {
      setImeiFormErrors({ imei: "IMEI الزامی است" });
      return;
    }
    if (!validateImei(imeiForm.imei)) {
      setImeiFormErrors({ imei: "IMEI باید دقیقاً ۱۵ رقم باشد" });
      return;
    }

    setImeiSubmitting(true);
    fetch("/api/admin/imei", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(imeiForm),
    })
      .then((res) => {
        if (!res.ok) return res.json().then((e) => Promise.reject(e));
        return res.json();
      })
      .then(() => {
        setImeiModalOpen(false);
        setImeiForm(defaultImeiForm);
        loadImeis();
      })
      .catch((err) => {
        alert(err?.error ?? "خطا در ثبت IMEI");
      })
      .finally(() => setImeiSubmitting(false));
  }

  function openImeiModal() {
    setImeiForm(defaultImeiForm);
    setImeiModalOpen(true);
  }

  // Delete handlers
  function confirmDelete(type: "movement" | "imei", id: string) {
    setDeleteConfirmType(type);
    setDeleteConfirmId(id);
    setDeleteConfirmOpen(true);
  }

  async function executeDelete() {
    if (!deleteConfirmType || !deleteConfirmId) return;

    const url =
      deleteConfirmType === "movement"
        ? `/api/admin/inventory/${deleteConfirmId}` // Note: we don't have DELETE for movements yet
        : `/api/admin/imei/${deleteConfirmId}`;

    try {
      const res = await fetch(url, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "حذف ناموفق");
      }
      setDeleteConfirmOpen(false);
      setDeleteConfirmType(null);
      setDeleteConfirmId(null);
      if (deleteConfirmType === "imei") loadImeis();
    } catch (err) {
      alert(err instanceof Error ? err.message : "خطا در حذف");
    }
  }

  // Render functions for tabs
  function renderStockTab() {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-neutral-50">نمای کلی موجودی</h2>
          <p className="mt-1 text-neutral-400">آمار کلی محصولات و سطح موجودی</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-neutral-400 text-sm">تعداد کل محصولات</p>
                <p className="mt-1 text-3xl font-bold text-neutral-50">
                  {summaryLoaded ? toPersianDigits(stockSummary.totalProducts) : "…"}
                </p>
              </div>
              <div className="p-3 bg-blue-900/30 rounded-xl text-blue-400">
                <Package size={24} />
              </div>
            </div>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-neutral-400 text-sm">موجودی کل انبار</p>
                <p className="mt-1 text-3xl font-bold text-neutral-50">
                  {summaryLoaded ? toPersianDigits(stockSummary.totalStock) : "…"}
                </p>
              </div>
              <div className="p-3 bg-green-900/30 rounded-xl text-green-400">
                <ArrowUpRight size={24} />
              </div>
            </div>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-neutral-400 text-sm">کم‌موجودی (نیاز به سفارش)</p>
                <p className="mt-1 text-3xl font-bold text-yellow-400">
                  {toPersianDigits(stockSummary.lowStockCount)}
                </p>
              </div>
              <div className="p-3 bg-yellow-400/10 rounded-xl text-yellow-400">
                <FileText size={24} />
              </div>
            </div>
          </div>

          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-neutral-400 text-sm">ناموجود (صفر)</p>
                <p className="mt-1 text-3xl font-bold text-red-400">
                  {toPersianDigits(stockSummary.outOfStockCount)}
                </p>
              </div>
              <div className="p-3 bg-red-900/30 rounded-xl text-red-400">
                <Minus size={24} />
              </div>
            </div>
          </div>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-neutral-50">حرکت‌های موجودی اخیر</h3>
            <button
              onClick={openMovementModal}
              className="px-4 py-2 bg-yellow-400 text-neutral-950 font-semibold rounded-lg hover:bg-yellow-500 transition-colors flex items-center gap-2"
            >
              <Plus size={18} />
              ثبت حرکت
            </button>
          </div>

          {movementsLoading ? (
            <div className="text-center py-8 text-neutral-400">در حال بارگذاری...</div>
          ) : movements.length === 0 ? (
            <EmptyState title="حرکتی ثبت نشده است" hint="اولین حرکت انبار را ثبت کنید" />
          ) : (
            <div className="overflow-x-auto">
              <table className="admin-scroll-table w-full text-sm">
                <thead>
                  <tr className="text-right text-neutral-400 border-b border-neutral-800">
                    <th className="pb-3 px-4 font-medium">نوع</th>
                    <th className="pb-3 px-4 font-medium">محصول</th>
                    <th className="pb-3 px-4 font-medium">تغییر</th>
                    <th className="pb-3 px-4 font-medium">موجودی قبلی</th>
                    <th className="pb-3 px-4 font-medium">موجودی جدید</th>
                    <th className="pb-3 px-4 font-medium">دلیل</th>
                    <th className="pb-3 px-4 font-medium">کاربر</th>
                    <th className="pb-3 px-4 font-medium">تاریخ</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((m) => (
                    <tr
                      key={m.id}
                      className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <Badge tone={TYPE_TONES[m.type as keyof typeof TYPE_TONES]}>
                          {TYPE_LABELS[m.type as keyof typeof TYPE_LABELS] ?? m.type}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-neutral-300">{m.productId}</td>
                      <td className="py-3 px-4 font-mono">
                        <span
                          className={
                            m.quantityChange > 0
                              ? "text-green-400"
                              : m.quantityChange < 0
                              ? "text-red-400"
                              : "text-neutral-400"
                          }
                        >
                          {m.quantityChange > 0 ? "+" : ""}
                          {toPersianDigits(m.quantityChange)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-neutral-400 font-mono">
                        {toPersianDigits(m.previousStock)}
                      </td>
                      <td className="py-3 px-4 text-neutral-300 font-mono">
                        {toPersianDigits(m.newStock)}
                      </td>
                      <td className="py-3 px-4 text-neutral-500 max-w-xs truncate">
                        {m.reason ?? "-"}
                      </td>
                      <td className="py-3 px-4 text-neutral-400">
                        {m.adminUsername} ({m.adminRole})
                      </td>
                      <td className="py-3 px-4 text-neutral-500 font-mono">
                        {formatJalaliDate(m.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <Pagination
            page={movementsPage}
            totalPages={movementsTotalPages}
            total={movementsTotal}
            onChange={setMovementsPage}
          />
        </div>
      </div>
    );
  }

  function renderMovementsTab() {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-neutral-50">تاریخچه حرکات انبار</h2>
            <p className="mt-1 text-neutral-400">جستجو، فیلتر و مدیریت کامل تاریخچه</p>
          </div>
          <button
            onClick={openMovementModal}
            className="px-4 py-2 bg-yellow-400 text-neutral-950 font-semibold rounded-lg hover:bg-yellow-500 transition-colors flex items-center gap-2"
          >
            <Plus size={18} />
            ثبت حرکت جدید
          </button>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" size={18} />
              <select
                value={movementsTypeFilter}
                onChange={(e) => {
                  setMovementsTypeFilter(e.target.value as "INITIAL" | "IN" | "OUT" | "ADJUSTMENT" | "");
                  setMovementsPage(1);
                  loadMovements();
                }}
                className="w-full pr-10 pl-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
              >
                <option value="">همه انواع</option>
                <option value="INITIAL">موجودی اولیه</option>
                <option value="IN">ورود به انبار</option>
                <option value="OUT">خروج از انبار</option>
                <option value="ADJUSTMENT">تنظیم دستی</option>
              </select>
            </div>
            <button
              onClick={loadMovements}
              disabled={movementsLoading}
              className="px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-300 hover:border-yellow-400 flex items-center gap-2"
            >
              <RefreshCw size={18} className={movementsLoading ? "animate-spin" : ""} />
              به‌روزرسانی
            </button>
          </div>
        </div>

        {movementsLoading ? (
          <div className="text-center py-8 text-neutral-400">در حال بارگذاری...</div>
        ) : movements.length === 0 ? (
          <EmptyState title="حرکتی یافت نشد" hint="فیلترها را تغییر دهید یا حرکت جدید ثبت کنید" />
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-scroll-table w-full text-sm">
              <thead>
                <tr className="text-right text-neutral-400 border-b border-neutral-800">
                  <th className="pb-3 px-4 font-medium">نوع</th>
                  <th className="pb-3 px-4 font-medium">محصول</th>
                  <th className="pb-3 px-4 font-medium">تغییر</th>
                  <th className="pb-3 px-4 font-medium">موجودی قبلی</th>
                  <th className="pb-3 px-4 font-medium">موجودی جدید</th>
                  <th className="pb-3 px-4 font-medium">دلیل</th>
                  <th className="pb-3 px-4 font-medium">کاربر</th>
                  <th className="pb-3 px-4 font-medium">تاریخ</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr
                    key={m.id}
                    className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <Badge tone={TYPE_TONES[m.type as keyof typeof TYPE_TONES]}>
                        {TYPE_LABELS[m.type as keyof typeof TYPE_LABELS] ?? m.type}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-neutral-300">{m.productId}</td>
                    <td className="py-3 px-4 font-mono">
                      <span
                        className={
                          m.quantityChange > 0
                            ? "text-green-400"
                            : m.quantityChange < 0
                            ? "text-red-400"
                            : "text-neutral-400"
                        }
                      >
                        {m.quantityChange > 0 ? "+" : ""}
                        {toPersianDigits(m.quantityChange)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-neutral-400 font-mono">
                      {toPersianDigits(m.previousStock)}
                    </td>
                    <td className="py-3 px-4 text-neutral-300 font-mono">
                      {toPersianDigits(m.newStock)}
                    </td>
                    <td className="py-3 px-4 text-neutral-500 max-w-xs truncate">
                      {m.reason ?? "-"}
                    </td>
                    <td className="py-3 px-4 text-neutral-400">
                      {m.adminUsername} ({m.adminRole})
                    </td>
                    <td className="py-3 px-4 text-neutral-500 font-mono">
                      {formatJalaliDate(m.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={movementsPage}
          totalPages={movementsTotalPages}
          total={movementsTotal}
          onChange={(page) => {
            setMovementsPage(page);
            loadMovements();
          }}
        />
      </div>
    );
  }

  function renderImeiTab() {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-neutral-50">مدیریت IMEI</h2>
            <p className="mt-1 text-neutral-400">ثبت، جستجو و پیگیری شماره‌های منحصر به فرد دستگاه‌ها</p>
          </div>
          <button
            onClick={openImeiModal}
            className="px-4 py-2 bg-yellow-400 text-neutral-950 font-semibold rounded-lg hover:bg-yellow-500 transition-colors flex items-center gap-2"
          >
            <Plus size={18} />
            ثبت IMEI جدید
          </button>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative flex-1 min-w-[250px]">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" size={18} />
              <input
                type="text"
                placeholder="جستجو IMEI، سریال، مدل..."
                value={imeisSearch}
                onChange={(e) => {
                  setImeisSearch(e.target.value);
                  setImeisPage(1);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") loadImeis();
                }}
                className="w-full pr-10 pl-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 placeholder-neutral-500 focus:border-yellow-400 focus:outline-none"
                dir="ltr"
              />
            </div>
            <select
              value={imeisStatusFilter}
              onChange={(e) => {
                setImeisStatusFilter(e.target.value as "IN_STOCK" | "RESERVED" | "SOLD" | "DEFECTIVE" | "");
                setImeisPage(1);
                loadImeis();
              }}
              className="pr-10 pl-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none min-w-[160px]"
            >
              <option value="">همه وضعیت‌ها</option>
              <option value="IN_STOCK">موجود</option>
              <option value="RESERVED">رزرو شده</option>
              <option value="SOLD">فروخته شده</option>
              <option value="DEFECTIVE">معیوب</option>
            </select>
            <button
              onClick={loadImeis}
              disabled={imeisLoading}
              className="px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-300 hover:border-yellow-400 flex items-center gap-2"
            >
              <RefreshCw size={18} className={imeisLoading ? "animate-spin" : ""} />
              به‌روزرسانی
            </button>
          </div>
        </div>

        {imeisLoading ? (
          <div className="text-center py-8 text-neutral-400">در حال بارگذاری...</div>
        ) : imeis.length === 0 ? (
          <EmptyState title="IMEI یافت نشد" hint="جستجو را تغییر دهید یا IMEI جدید ثبت کنید" />
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-scroll-table w-full text-sm">
              <thead>
                <tr className="text-right text-neutral-400 border-b border-neutral-800">
                  <th className="pb-3 px-4 font-medium">IMEI</th>
                  <th className="pb-3 px-4 font-medium">محصول</th>
                  <th className="pb-3 px-4 font-medium">سریال</th>
                  <th className="pb-3 px-4 font-medium">مدل</th>
                  <th className="pb-3 px-4 font-medium">رنگ</th>
                  <th className="pb-3 px-4 font-medium">وضعیت</th>
                  <th className="pb-3 px-4 font-medium">تاریخ ورود</th>
                  <th className="pb-3 px-4 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {imeis.map((i) => (
                  <tr
                    key={i.id}
                    className="border-b border-neutral-800/50 hover:bg-neutral-800/30 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-neutral-300 dir-ltr">{i.imei}</td>
                    <td className="py-3 px-4 text-neutral-300">{i.productId ?? "-"}</td>
                    <td className="py-3 px-4 text-neutral-500">{i.serialNumber ?? "-"}</td>
                    <td className="py-3 px-4 text-neutral-500">{i.model ?? "-"}</td>
                    <td className="py-3 px-4 text-neutral-500">{i.color ?? "-"}</td>
                    <td className="py-3 px-4">
                      <Badge tone={STATUS_TONES[i.status as keyof typeof STATUS_TONES]}>
                        {STATUS_LABELS[i.status as keyof typeof STATUS_LABELS] ?? i.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-neutral-500 font-mono">
                      {formatJalaliDate(i.entryDate)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => confirmDelete("imei", i.id)}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-red-900/20 transition-colors"
                          aria-label="حذف"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={imeisPage}
          totalPages={imeisTotalPages}
          total={imeisTotal}
          onChange={(page) => {
            setImeisPage(page);
            loadImeis();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-neutral-50">مدیریت موجودی و IMEI</h1>
        <p className="mt-1 text-neutral-400">کنترل انبار، تاریخچه حرکات و ردیابی دستگاه‌ها</p>
      </div>

      {/* Tabs */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-1">
        <div className="flex gap-1" role="tablist">
          {(
            [
              { id: "stock", label: "نمای کلی انبار", icon: Package },
              { id: "movements", label: "تاریخچه حرکات", icon: FileText },
              { id: "imei", label: "مدیریت IMEI", icon: Barcode },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === "movements") loadMovements();
                if (tab.id === "imei") loadImeis();
              }}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? "bg-yellow-400 text-neutral-950"
                  : "text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800"
              }`}
            >
              <tab.icon size={16} />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "stock" && renderStockTab()}
      {activeTab === "movements" && renderMovementsTab()}
      {activeTab === "imei" && renderImeiTab()}

      {/* Movement Modal */}
      <Modal
        open={movementModalOpen}
        onClose={() => {
          setMovementModalOpen(false);
          setMovementForm(defaultMovementForm);
          setMovementFormErrors({});
        }}
        title="ثبت حرکت انبار"
        description="ورود، خروج یا تنظیم موجودی محصول"
        size="lg"
      >
        <form onSubmit={handleMovementSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-neutral-300 mb-1">محصول *</label>
            {productsLoading ? (
              <select
                disabled
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100"
              >
                <option>در حال بارگذاری محصولات...</option>
              </select>
            ) : (
              <select
                value={movementForm.productId}
                onChange={(e) => setMovementForm({ ...movementForm, productId: e.target.value })}
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
                required
              >
                <option value="">محصول را انتخاب کنید</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
            )}
            {movementFormErrors.productId && (
              <p className="mt-1 text-sm text-red-400">{movementFormErrors.productId}</p>
            )}
          </div>

          <div>
            <label className="block text-sm text-neutral-300 mb-1">نوع حرکت *</label>
            <select
              value={movementForm.type}
              onChange={(e) =>
                setMovementForm({
                  ...movementForm,
                  type: e.target.value as "INITIAL" | "IN" | "OUT" | "ADJUSTMENT",
                })
              }
              className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
              required
            >
              <option value="IN">ورود به انبار</option>
              <option value="OUT">خروج از انبار</option>
              <option value="ADJUSTMENT">تنظیم دستی</option>
              <option value="INITIAL">موجودی اولیه</option>
            </select>
          </div>

          <div>
            <label className="block text-sm text-neutral-300 mb-1">تغییر مقدار *</label>
            <input
              type="number"
              value={movementForm.quantityChange}
              onChange={(e) =>
                setMovementForm({ ...movementForm, quantityChange: Number(e.target.value) })
              }
              className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none dir-ltr"
              required
              placeholder="مثبت برای ورود، منفی برای خروج"
            />
            {movementFormErrors.quantityChange && (
              <p className="mt-1 text-sm text-red-400">{movementFormErrors.quantityChange}</p>
            )}
            <p className="mt-1 text-xs text-neutral-500">
              ورود/موجودی اولیه: عدد مثبت | خروج: عدد منفی | تنظیم: مثبت یا منفی
            </p>
          </div>

          <div>
            <label className="block text-sm text-neutral-300 mb-1">دلیل / توضیحات</label>
            <textarea
              value={movementForm.reason}
              onChange={(e) => setMovementForm({ ...movementForm, reason: e.target.value })}
              rows={3}
              className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
              placeholder="مثال: سفارش خرید #1234، مرجوعی مشتری، جبران اختلاف انبار"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-neutral-800">
            <button
              type="button"
              onClick={() => setMovementModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 transition-colors"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={movementSubmitting || productsLoading}
              className="px-4 py-2 bg-yellow-400 text-neutral-950 font-semibold rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50"
            >
              {movementSubmitting ? "در حال ثبت..." : "ثبت حرکت"}
            </button>
          </div>
        </form>
      </Modal>

      {/* IMEI Modal */}
      <Modal
        open={imeiModalOpen}
        onClose={() => {
          setImeiModalOpen(false);
          setImeiForm(defaultImeiForm);
          setImeiFormErrors({});
        }}
        title="ثبت IMEI جدید"
        description="شماره منحصر به فرد ۱۵ رقمی دستگاه (ارقام فارسی/انگلیسی پذیرفته می‌شود)"
        size="lg"
      >
        <form onSubmit={handleImeiSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-neutral-300 mb-1">محصول (اختیاری)</label>
            <select
              value={imeiForm.productId}
              onChange={(e) => setImeiForm({ ...imeiForm, productId: e.target.value })}
              className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
            >
              <option value="">بدون محصول (فقط ثبت IMEI)</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm text-neutral-300 mb-1">IMEI *</label>
            <input
              type="text"
              value={imeiForm.imei}
              onChange={(e) => setImeiForm({ ...imeiForm, imei: e.target.value })}
              className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none dir-ltr"
              placeholder="مثال: 351234567890123 یا ۳۵۱۲۳۴۵۶۷۸۹۰۱۲۳"
              maxLength={15}
              required
            />
            {imeiFormErrors.imei && (
              <p className="mt-1 text-sm text-red-400">{imeiFormErrors.imei}</p>
            )}
            <p className="mt-1 text-xs text-neutral-500">باید دقیقاً ۱۵ رقم باشد. ارقام فارسی به انگلیسی تبدیل می‌شوند.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-neutral-300 mb-1">شماره سریال</label>
              <input
                type="text"
                value={imeiForm.serialNumber}
                onChange={(e) => setImeiForm({ ...imeiForm, serialNumber: e.target.value })}
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
                placeholder="اختیاری"
              />
            </div>
            <div>
              <label className="block text-sm text-neutral-300 mb-1">مدل</label>
              <input
                type="text"
                value={imeiForm.model}
                onChange={(e) => setImeiForm({ ...imeiForm, model: e.target.value })}
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
                placeholder="اختیاری"
              />
            </div>
            <div>
              <label className="block text-sm text-neutral-300 mb-1">رنگ</label>
              <input
                type="text"
                value={imeiForm.color}
                onChange={(e) => setImeiForm({ ...imeiForm, color: e.target.value })}
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
                placeholder="اختیاری"
              />
            </div>
            <div>
              <label className="block text-sm text-neutral-300 mb-1">حافظه</label>
              <input
                type="text"
                value={imeiForm.storage}
                onChange={(e) => setImeiForm({ ...imeiForm, storage: e.target.value })}
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
                placeholder="مثال: 128GB"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-neutral-300 mb-1">تاریخ ورود</label>
              <input
                type="date"
                value={imeiForm.entryDate}
                onChange={(e) => setImeiForm({ ...imeiForm, entryDate: e.target.value })}
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none dir-ltr"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm text-neutral-300 mb-1">یادداشت‌ها</label>
            <textarea
              value={imeiForm.notes}
              onChange={(e) => setImeiForm({ ...imeiForm, notes: e.target.value })}
              rows={3}
              className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
              placeholder="توضیحات اضافی..."
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-neutral-800">
            <button
              type="button"
              onClick={() => setImeiModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 transition-colors"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={imeiSubmitting}
              className="px-4 py-2 bg-yellow-400 text-neutral-950 font-semibold rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50"
            >
              {imeiSubmitting ? "در حال ثبت..." : "ثبت IMEI"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        onClose={() => {
          setDeleteConfirmOpen(false);
          setDeleteConfirmType(null);
          setDeleteConfirmId(null);
        }}
        title="تایید حذف"
        message={
          deleteConfirmType === "imei"
            ? "آیا از حذف این IMEI مطمئن هستید؟ این عملیات غیرقابل بازگشت است."
            : "آیا از حذف این حرکت مطمئن هستید؟"
        }
        confirmLabel="حذف"
        danger
        onConfirm={executeDelete}
      />
    </div>
  );
}