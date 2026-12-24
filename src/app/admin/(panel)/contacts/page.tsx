"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Trash2,
  Edit,
  Search,
  RefreshCw,
  MessageCircle,
  Heart,
  Send,
  MessageSquare,
  Phone,
  Globe,
  Copy,
} from "lucide-react";
import { toPersianDigits } from "@/lib/persian";
import {
  ContactChannelDto,
  CONTACT_CHANNEL_TYPES,
  DISPLAY_LOCATIONS,
  CONTACT_TEMPLATE_VARIABLES,
} from "@/services/db/contacts-types";
import {
  renderContactMessage,
  buildContactLink,
} from "@/lib/contact-template";
import {
  ConfirmDialog,
  Modal,
  Toggle,
  Badge,
  EmptyState,
  Pagination,
} from "@/components/admin/ui";

type ChannelFormData = {
  name: string;
  type: string;
  icon: string;
  color: string;
  link: string;
  phoneNumber: string;
  identifier: string;
  messageTemplate: string;
  displayLocations: string[];
  sortOrder: number;
  isActive: boolean;
};

const defaultFormData: ChannelFormData = {
  name: "",
  type: "WHATSAPP",
  icon: "",
  color: "",
  link: "",
  phoneNumber: "",
  identifier: "",
  messageTemplate: "",
  displayLocations: [],
  sortOrder: 0,
  isActive: true,
};

const TYPE_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  WHATSAPP: MessageCircle,
  INSTAGRAM: Heart,
  TELEGRAM: Send,
  EITAA: MessageSquare,
  BALE: MessageSquare,
  RUBIKA: MessageSquare,
  PHONE: Phone,
  OTHER: Globe,
};

const LOCATION_LABELS: Record<string, string> = {
  header: "هدر",
  footer: "فوتر",
  contact: "صفحه تماس",
  product: "صفحه محصول",
  floating: "دکمه شناور",
};

export default function ContactsPage() {
  const [channels, setChannels] = useState<ContactChannelDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [isActiveFilter, setIsActiveFilter] = useState<"true" | "false" | "">("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<ContactChannelDto | null>(null);
  const [formData, setFormData] = useState<ChannelFormData>(defaultFormData);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [previewMessage, setPreviewMessage] = useState("");

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Load channels on mount and when filters/page change
  const loadChannels = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "20",
      });
      if (search) params.set("search", search);
      if (typeFilter) params.set("type", typeFilter);
      if (isActiveFilter) params.set("isActive", isActiveFilter);

      const res = await fetch(`/api/admin/contacts?${params}`);
      setLoading(true);
      if (res.ok) {
        const data = await res.json();
        setChannels(data.items ?? []);
        setTotalPages(data.totalPages ?? 1);
        setTotal(data.total ?? 0);
      }
    } catch (err) {
      console.error("Failed to load channels:", err);
    } finally {
      setLoading(false);
    }
  }, [page, search, typeFilter, isActiveFilter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadChannels();
  }, [loadChannels]);

  function getTypeConfig(type: string) {
    return CONTACT_CHANNEL_TYPES.find((t) => t.value === type) ?? CONTACT_CHANNEL_TYPES[0];
  }

  function updatePreview() {
    const vars = {
      product_name: "گوشی موبایل سامسونگ گلکسی S24",
      sku: "SAM-GAL-S24-256",
      price: "۲۵,۰۰۰,۰۰۰ تومان",
      product_url: "https://mobotec.ir/products/sam-gal-s24-256",
      shop_name: "موبوتک",
    };
    const rendered = renderContactMessage(formData.messageTemplate, vars);
    setPreviewMessage(rendered);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormErrors({});

    if (!formData.name.trim()) {
      setFormErrors({ name: "نام کانال الزامی است" });
      return;
    }

    if (formData.type === "PHONE" && !formData.phoneNumber.trim()) {
      setFormErrors({ phoneNumber: "شماره تلفن الزامی است" });
      return;
    }
    if (["WHATSAPP", "TELEGRAM", "INSTAGRAM", "EITAA", "BALE", "RUBIKA"].includes(formData.type)) {
      if (!formData.identifier.trim() && !formData.link.trim()) {
        setFormErrors({ identifier: "شناسه یا لینک الزامی است" });
        return;
      }
    }
    if (formData.link && !formData.link.startsWith("http")) {
      setFormErrors({ link: "لینک باید با http یا https شروع شود" });
      return;
    }

    setSubmitting(true);
    const url = editingChannel ? `/api/admin/contacts/${editingChannel.id}` : "/api/admin/contacts";
    const method = editingChannel ? "PATCH" : "POST";

    fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formData),
    })
      .then((res) => {
        if (!res.ok) return res.json().then((e) => Promise.reject(e));
        return res.json();
      })
      .then(() => {
        setModalOpen(false);
        setFormData(defaultFormData);
        setEditingChannel(null);
        loadChannels();
      })
      .catch((err) => {
        alert(err?.error ?? "خطا در ذخیره");
      })
      .finally(() => setSubmitting(false));
  }

  function openCreateModal() {
    setEditingChannel(null);
    const firstType = CONTACT_CHANNEL_TYPES[0];
    setFormData({
      ...defaultFormData,
      type: firstType.value,
      color: firstType.defaultColor,
      messageTemplate: "سلام، می‌خواستم در مورد محصول «{product_name}» (کد: {sku}) استعلام بگیرم. قیمت: {price}. لینک: {product_url}",
    });
    updatePreview();
    setModalOpen(true);
  }

  function openEditModal(channel: ContactChannelDto) {
    setEditingChannel(channel);
    setFormData({
      name: channel.name,
      type: channel.type,
      icon: channel.icon ?? "",
      color: channel.color ?? getTypeConfig(channel.type).defaultColor,
      link: channel.link ?? "",
      phoneNumber: channel.phoneNumber ?? "",
      identifier: channel.identifier ?? "",
      messageTemplate: channel.messageTemplate ?? "",
      displayLocations: channel.displayLocations,
      sortOrder: channel.sortOrder,
      isActive: channel.isActive,
    });
    updatePreview();
    setModalOpen(true);
  }

  function confirmDelete(id: string) {
    setDeleteConfirmId(id);
    setDeleteConfirmOpen(true);
  }

  async function executeDelete() {
    if (!deleteConfirmId) return;

    try {
      const res = await fetch(`/api/admin/contacts/${deleteConfirmId}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "حذف ناموفق");
      }
      setDeleteConfirmOpen(false);
      setDeleteConfirmId(null);
      loadChannels();
    } catch (err) {
      alert(err instanceof Error ? err.message : "خطا در حذف");
    }
  }

  async function toggleActive(channel: ContactChannelDto) {
    try {
      const res = await fetch(`/api/admin/contacts/${channel.id}?action=toggle-active`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !channel.isActive }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error ?? "تغییر وضعیت ناموفق");
      }
      loadChannels();
    } catch (err) {
      alert(err instanceof Error ? err.message : "خطا در تغییر وضعیت");
    }
  }

  async function copyLink(channel: ContactChannelDto) {
    const link = buildContactLink(channel, channel.messageTemplate ?? undefined);
    await navigator.clipboard.writeText(link);
    alert("لینک کپی شد");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-neutral-50">مدیریت کانال‌های تماس</h1>
        <p className="mt-1 text-neutral-400">کانال‌های ارتباطی، قالب پیام و مکان نمایش</p>
      </div>

      {/* Toolbar */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" size={18} />
              <input
                type="text"
                aria-label="جستجو نام، شناسه، لینک..."
                placeholder="جستجو نام، شناسه، لینک..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                onKeyDown={(e) => e.key === "Enter" && loadChannels()}
                className="w-64 pr-10 pl-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 placeholder-neutral-500 focus:border-yellow-400 focus:outline-none"
              />
            </div>

            <select
              aria-label="پلتفرم"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="pr-10 pl-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
            >
              <option value="">همه پلتفرم‌ها</option>
              {CONTACT_CHANNEL_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>

            <select
              aria-label="وضعیت"
              value={isActiveFilter}
              onChange={(e) => {
                setIsActiveFilter(e.target.value as "true" | "false" | "");
                setPage(1);
              }}
              className="pr-10 pl-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
            >
              <option value="">همه وضعیت‌ها</option>
              <option value="true">فعال</option>
              <option value="false">غیرفعال</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadChannels}
              disabled={loading}
              className="px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-300 hover:border-yellow-400 flex items-center gap-2"
            >
              <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
              به‌روزرسانی
            </button>
            <button
              onClick={openCreateModal}
              className="px-4 py-2 bg-yellow-400 text-neutral-950 font-semibold rounded-lg hover:bg-yellow-500 transition-colors flex items-center gap-2"
            >
              <Plus size={18} />
              کانال جدید
            </button>
          </div>
        </div>
      </div>

      {/* Channels Grid */}
      {loading ? (
        <div className="text-center py-8 text-neutral-400">در حال بارگذاری...</div>
      ) : channels.length === 0 ? (
        <EmptyState
          title="کانال تماسی یافت نشد"
          hint="کانالی اینجا ثبت نشده است. شماره و ایمیل سایت از تنظیمات و ظاهر سایت خوانده می‌شود و خالی‌بودن این فهرست آن‌ها را حذف نمی‌کند؛ برای دکمه‌های واتساپ، اینستاگرام و مانند آن، کانال جدید اضافه کنید یا جستجو را تغییر دهید."
          action={<button onClick={openCreateModal} className="px-4 py-2 bg-yellow-400 text-neutral-950 font-semibold rounded-lg hover:bg-yellow-500">افزودن کانال</button>}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {channels.map((channel) => {
            const typeConfig = getTypeConfig(channel.type);
            const Icon = TYPE_ICONS[channel.type] || Globe;

            return (
              <div
                key={channel.id}
                className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 hover:border-yellow-400/50 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex items-center justify-center w-10 h-10 rounded-lg"
                      style={{ backgroundColor: channel.color ?? typeConfig.defaultColor + "20" }}
                    >
                      <span style={{ color: channel.color ?? typeConfig.defaultColor }}>
                        <Icon size={20} />
                      </span>
                    </div>
                    <div>
                      <h3 className="font-semibold text-neutral-50">{channel.name}</h3>
                      <p className="text-xs text-neutral-400">{typeConfig.label}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Toggle
                      checked={channel.isActive}
                      onChange={() => toggleActive(channel)}
                      ariaLabel={channel.isActive ? "غیرفعال کردن" : "فعال کردن"}
                    />
                  </div>
                </div>

                {/* Display locations badges */}
                {channel.displayLocations.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {channel.displayLocations.map((loc) => (
                      <Badge key={loc} tone="gray" className="text-xs">
                        {LOCATION_LABELS[loc] ?? loc}
                      </Badge>
                    ))}
                  </div>
                )}

                {/* Message template preview */}
                {channel.messageTemplate && (
                  <div className="mt-3 p-3 bg-neutral-800/50 rounded-lg">
                    <p className="text-xs text-neutral-500 mb-1">قالب پیام:</p>
                    <p className="text-sm text-neutral-300 line-clamp-2">{channel.messageTemplate}</p>
                  </div>
                )}

                {/* Actions */}
                <div className="mt-4 flex items-center justify-between pt-3 border-t border-neutral-800">
                  <div className="flex items-center gap-2">
                    <Badge tone="gray" className="text-xs">
                      ترتیب: {toPersianDigits(channel.sortOrder)}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => copyLink(channel)}
                      className="p-2 rounded-lg text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition-colors"
                      aria-label="کپی لینک"
                    >
                      <Copy size={16} />
                    </button>
                    <button
                      onClick={() => openEditModal(channel)}
                      className="p-2 rounded-lg text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800 transition-colors"
                      aria-label="ویرایش"
                    >
                      <Edit size={16} />
                    </button>
                    <button
                      onClick={() => confirmDelete(channel.id)}
                      className="p-2 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-red-900/20 transition-colors"
                      aria-label="حذف"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      <Pagination
        page={page}
        totalPages={totalPages}
        total={total}
        onChange={setPage}
      />

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setFormData(defaultFormData);
          setEditingChannel(null);
          setFormErrors({});
        }}
        title={editingChannel ? "ویرایش کانال تماس" : "افزودن کانال تماس جدید"}
        description="تنظیمات پلتفرم، قالب پیام و مکان نمایش"
        size="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
          {/* Basic Info */}
          <div className="border-b border-neutral-800 pb-4">
            <h4 className="font-medium text-neutral-50 mb-3">اطلاعات پایه</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="contact-name" className="block text-sm text-neutral-300 mb-1">نام کانال *</label>
                <input
                  id="contact-name"
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
                  placeholder="مثال: پشتیبانی واتس‌اپ"
                />
                {formErrors.name && <p className="mt-1 text-sm text-red-400">{formErrors.name}</p>}
              </div>

              <div>
                <label htmlFor="contact-type" className="block text-sm text-neutral-300 mb-1">پلتفرم *</label>
                <select
                  id="contact-type"
                  value={formData.type}
                  onChange={(e) => {
                    const newType = e.target.value;
                    const typeConfig = getTypeConfig(newType);
                    setFormData({
                      ...formData,
                      type: newType,
                      icon: formData.icon || "",
                      color: formData.color || typeConfig.defaultColor,
                    });
                  }}
                  className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
                >
                  {CONTACT_CHANNEL_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="contact-icon" className="block text-sm text-neutral-300 mb-1">آیکون (اختیاری)</label>
                <input
                  id="contact-icon"
                  type="text"
                  value={formData.icon}
                  onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
                  className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
                  placeholder="نام آیکون Lucide (مثال: MessageCircle)"
                />
              </div>

              <div>
                <label htmlFor="contact-color" className="block text-sm text-neutral-300 mb-1">رنگ (Hex)</label>
                <div className="flex items-center gap-2">
                  <input
                    id="contact-color"
                    type="color"
                    value={formData.color || "#25D366"}
                    onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                    className="w-10 h-10 rounded-lg border border-neutral-700 cursor-pointer"
                  />
                  <input
                    type="text"
                    aria-label="رنگ (Hex)"
                    value={formData.color}
                    onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                    className="flex-1 px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none dir-ltr"
                    dir="ltr"
                    placeholder="#25D366"
                    maxLength={7}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Contact Details by Type */}
          <div className="border-b border-neutral-800 pb-4">
            <h4 className="font-medium text-neutral-50 mb-3">اطلاعات تماس</h4>
            <div className="space-y-4">
              {formData.type === "PHONE" && (
                <div>
                  <label htmlFor="contact-phone-number" className="block text-sm text-neutral-300 mb-1">شماره تلفن *</label>
                  <input
                    id="contact-phone-number"
                    type="tel"
                    value={formData.phoneNumber}
                    onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                    className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none dir-ltr"
                    placeholder="09123456789"
                    dir="ltr"
                  />
                  {formErrors.phoneNumber && <p className="mt-1 text-sm text-red-400">{formErrors.phoneNumber}</p>}
                </div>
              )}

              {["WHATSAPP", "TELEGRAM", "INSTAGRAM", "EITAA", "BALE", "RUBIKA"].includes(formData.type) && (
                <>
                  <div>
                    <label htmlFor="contact-identifier" className="block text-sm text-neutral-300 mb-1">شناسه (Username/Number) *</label>
                    <input
                      id="contact-identifier"
                      type="text"
                      value={formData.identifier}
                      onChange={(e) => setFormData({ ...formData, identifier: e.target.value })}
                      className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none"
                      placeholder={formData.type === "WHATSAPP" ? "989123456789" : formData.type === "TELEGRAM" ? "@username یا username" : "@username"}
                      dir="ltr"
                    />
                    {formErrors.identifier && <p className="mt-1 text-sm text-red-400">{formErrors.identifier}</p>}
                  </div>
                  <div>
                    <label htmlFor="contact-link" className="block text-sm text-neutral-300 mb-1">لینک مستقیم (اختیاری)</label>
                    <input
                      id="contact-link"
                      type="url"
                      value={formData.link}
                      onChange={(e) => setFormData({ ...formData, link: e.target.value })}
                      className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none dir-ltr"
                      dir="ltr"
                      placeholder="https://wa.me/989123456789"
                    />
                    {formErrors.link && <p className="mt-1 text-sm text-red-400">{formErrors.link}</p>}
                  </div>
                </>
              )}

              {formData.type === "OTHER" && (
                <div>
                  <label htmlFor="contact-custom-link" className="block text-sm text-neutral-300 mb-1">لینک سفارشی *</label>
                  <input
                    id="contact-custom-link"
                    type="url"
                    value={formData.link}
                    onChange={(e) => setFormData({ ...formData, link: e.target.value })}
                    className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none dir-ltr"
                    dir="ltr"
                    placeholder="https://example.com/contact"
                  />
                  {formErrors.link && <p className="mt-1 text-sm text-red-400">{formErrors.link}</p>}
                </div>
              )}
            </div>
          </div>

          {/* Display Locations */}
          <div className="border-b border-neutral-800 pb-4">
            <h4 className="font-medium text-neutral-50 mb-3">مکان‌های نمایش</h4>
            <div className="flex flex-wrap gap-2">
              {DISPLAY_LOCATIONS.map((loc) => (
                <label
                  key={loc.value}
                  htmlFor={`display-location-${loc.value}`}
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-neutral-800 border border-neutral-700 rounded-lg cursor-pointer hover:border-yellow-400 transition-colors"
                >
                  <input
                    id={`display-location-${loc.value}`}
                    type="checkbox"
                    checked={formData.displayLocations.includes(loc.value)}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        displayLocations: e.target.checked
                          ? [...formData.displayLocations, loc.value]
                          : formData.displayLocations.filter((l) => l !== loc.value),
                      })
                    }
                    className="w-4 h-4 text-yellow-400 border-neutral-600 rounded focus:ring-yellow-400"
                  />
                  <span className="text-sm text-neutral-300">{loc.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Message Template */}
          <div className="border-b border-neutral-800 pb-4">
            <h4 className="font-medium text-neutral-50 mb-3">قالب پیام دینامیک</h4>

            {/* Variable chips */}
            <div className="flex flex-wrap gap-2 mb-3">
              <span className="text-xs text-neutral-500 self-center">متغیرها:</span>
              {CONTACT_TEMPLATE_VARIABLES.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => {
                    const variable = `{${v.key}}`;
                    setFormData({
                      ...formData,
                      messageTemplate: formData.messageTemplate + variable,
                    });
                    updatePreview();
                  }}
                  className="px-2 py-1 bg-neutral-800 border border-neutral-700 rounded text-xs text-neutral-300 hover:border-yellow-400 hover:bg-neutral-700 transition-colors"
                >
                  {"{" + v.key + "}"}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="contact-message-template" className="block text-sm text-neutral-300 mb-1">قالب پیام</label>
              <textarea
                id="contact-message-template"
                value={formData.messageTemplate}
                onChange={(e) => {
                  setFormData({ ...formData, messageTemplate: e.target.value });
                  updatePreview();
                }}
                rows={4}
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none font-mono text-sm"
                placeholder="سلام، می‌خواستم در مورد محصول «{product_name}» (کد: {sku}) استعلام بگیرم. قیمت: {price}. لینک: {product_url}"
              />
            </div>

            {/* Live Preview */}
            <div className="mt-4">
              <label className="block text-sm text-neutral-300 mb-1">نمایش زنده (با داده‌های نمونه)</label>
              <div className="p-3 bg-neutral-800/50 rounded-lg border border-neutral-700 min-h-[60px]">
                <p className="text-sm text-neutral-300 whitespace-pre-wrap">{previewMessage || "قالب پیام را وارد کنید..."}</p>
              </div>
            </div>
          </div>

          {/* Sort Order & Active */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="contact-sort-order" className="block text-sm text-neutral-300 mb-1">ترتیب نمایش</label>
              <input
                id="contact-sort-order"
                type="number"
                min="0"
                value={formData.sortOrder}
                onChange={(e) => setFormData({ ...formData, sortOrder: Number(e.target.value) || 0 })}
                className="w-full px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-neutral-100 focus:border-yellow-400 focus:outline-none dir-ltr"
              />
            </div>
            <div className="flex items-center">
              <Toggle
                checked={formData.isActive}
                onChange={(checked) => setFormData({ ...formData, isActive: checked })}
                label="فعال"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-3 pt-4 border-t border-neutral-800">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setFormData(defaultFormData);
                setEditingChannel(null);
                setFormErrors({});
              }}
              className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 transition-colors"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-yellow-400 text-neutral-950 font-semibold rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50"
            >
              {submitting ? "در حال ذخیره..." : editingChannel ? "به‌روزرسانی" : "ایجاد کانال"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        onClose={() => {
          setDeleteConfirmOpen(false);
          setDeleteConfirmId(null);
        }}
        title="تایید حذف"
        message="آیا از حذف این کانال تماس مطمئن هستید؟ این عملیات غیرقابل بازگشت است."
        confirmLabel="حذف"
        danger
        onConfirm={executeDelete}
      />
    </div>
  );
}