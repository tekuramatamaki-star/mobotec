"use client";

/**
 * Categories Management page — `/admin/categories`
 *
 * Features:
 * - Tree/table view with parent-child hierarchy
 * - Product count, active toggle, sort order
 * - Create/Edit modal with:
 *   - Persian name, slug, parent selector
 *   - Icon/image via MediaPickerModal
 *   - Description
 *   - Dynamic Spec Template Builder (add/remove/reorder)
 *   - SEO fields
 *   - Active toggle
 * - Soft delete with confirmation
 */
import React from "react";
import { useCallback, useEffect, useState } from "react";
import { Plus, Edit, Trash2, Search, ChevronDown, ChevronUp, X } from "lucide-react";

import { toPersianDigits } from "@/lib/persian";
import { MediaPickerModal } from "@/components/admin/MediaPickerModal";
import { ConfirmDialog, Modal, Toggle, Badge, EmptyState } from "@/components/admin/ui";

import type { CategoryNode, CategoryFlat, SpecField, CategoryImageRef } from "@/services/db/categories";

interface SpecFieldInput extends SpecField {
  tempId: string;
}

export default function CategoriesPage() {
  const [tree, setTree] = useState<CategoryNode[]>([]);
  const [flatCategories, setFlatCategories] = useState<CategoryFlat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryNode | null>(null);
  const [formData, setFormData] = useState<{
    name: string;
    slug: string;
    parentId: string | null;
    icon: string;
    image: CategoryImageRef | null;
    description: string;
    specTemplate: SpecFieldInput[];
    seo: { title: string; description: string };
    sortOrder: number;
    isActive: boolean;
  }>({
    name: "",
    slug: "",
    parentId: null,
    icon: "",
    image: null,
    description: "",
    specTemplate: [],
    seo: { title: "", description: "" },
    sortOrder: 0,
    isActive: true,
  });

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [mediaPickerImageType, setMediaPickerImageType] = useState<"icon" | "image">("image");

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteInfo, setDeleteInfo] = useState<{ children?: number; products?: number } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);

  function generateTempId() {
    return `temp_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/categories?tree=true&includeInactive=${includeInactive}&search=${encodeURIComponent(search)}`);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "بارگذاری دسته‌بندی‌ها ناموفق بود");
      setTree(payload.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطای ناشناخته");
    } finally {
      setLoading(false);
    }
  }, [includeInactive, search]);

  const loadFlatCategories = useCallback(async () => {
    try {
      const response = await fetch(`/api/admin/categories?flat=true&includeInactive=true`);
      const payload = await response.json().catch(() => ({}));
      if (response.ok) setFlatCategories(payload.items ?? []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    ;(async () => {
      await loadCategories();
      await loadFlatCategories();
    })();
  }, [loadCategories, loadFlatCategories]);

  // Debounced search
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  function resetForm() {
    setFormData({
      name: "",
      slug: "",
      parentId: null,
      icon: "",
      image: null,
      description: "",
      specTemplate: [],
      seo: { title: "", description: "" },
      sortOrder: 0,
      isActive: true,
    });
  }

  function openCreateModal() {
    resetForm();
    setEditingCategory(null);
    setSaveError(null);
    setModalOpen(true);
  }

  function openEditModal(category: CategoryNode) {
    setEditingCategory(category);
    setFormData({
      name: category.name,
      slug: category.slug,
      parentId: category.parentId,
      icon: category.icon ?? "",
      image: category.imageFileId ? { fileId: category.imageFileId, storageProvider: category.storageProvider } : null,
      description: category.description ?? "",
      specTemplate: category.specTemplate.map((s, i) => ({ ...s, tempId: `existing_${i}` })),
      seo: {
        title: category.seo?.title ?? "",
        description: category.seo?.description ?? "",
      },
      sortOrder: category.sortOrder,
      isActive: category.isActive,
    });
    setSaveError(null);
    setModalOpen(true);
  }

  function addSpecField() {
    setFormData((prev) => ({
      ...prev,
      specTemplate: [...prev.specTemplate, { key: "", label: "", unit: "", type: "string", tempId: generateTempId() }],
    }));
  }

  function removeSpecField(tempId: string) {
    setFormData((prev) => ({
      ...prev,
      specTemplate: prev.specTemplate.filter((s) => s.tempId !== tempId),
    }));
  }

  function moveSpecField(index: number, direction: "up" | "down") {
    setFormData((prev) => {
      const newTemplate = [...prev.specTemplate];
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= newTemplate.length) return prev;
      [newTemplate[index], newTemplate[targetIndex]] = [newTemplate[targetIndex], newTemplate[index]];
      return { ...prev, specTemplate: newTemplate };
    });
  }

  function handleMediaSelect(assets: { fileId: string; storageProvider: string }[]) {
    if (assets.length === 0) return;
    const asset = assets[0];
    if (mediaPickerImageType === "icon") {
      // For icon, we just use the fileId as icon identifier
      setFormData((prev) => ({ ...prev, icon: asset.fileId }));
    } else {
      setFormData((prev) => ({ ...prev, image: { fileId: asset.fileId, storageProvider: asset.storageProvider } }));
    }
    setMediaPickerOpen(false);
  }

  async function saveCategory() {
    setSaving(true);
    setSaveError(null);
    try {
      const payload = {
        name: formData.name,
        slug: formData.slug || undefined,
        parentId: formData.parentId,
        icon: formData.icon || undefined,
        image: formData.image,
        description: formData.description || undefined,
        specTemplate: formData.specTemplate.map(({ key, label, unit, type }) => ({ key, label, unit, type })),
        seo: formData.seo.title || formData.seo.description ? formData.seo : undefined,
        sortOrder: formData.sortOrder,
        isActive: formData.isActive,
      };

      const url = editingCategory
        ? `/api/admin/categories/${editingCategory.id}`
        : "/api/admin/categories";
      const method = editingCategory ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "ذخیره دسته‌بندی ناموفق بود");

      setModalOpen(false);
      setEditingCategory(null);
      await loadCategories();
      await loadFlatCategories();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "ذخیره دسته‌بندی ناموفق بود");
    } finally {
      setSaving(false);
    }
  }

  function openDeleteModal(category: CategoryNode) {
    setDeletingId(category.id);
    setDeleteInfo(null);
    setDeleteModalOpen(true);
  }

  async function confirmDelete() {
    if (!deletingId) return;
    setDeleting(true);
    try {
      const response = await fetch(`/api/admin/categories/${deletingId}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 409) {
          setDeleteInfo({ children: data.count, products: data.code === "HAS_PRODUCTS" ? data.count : undefined });
          return;
        }
        throw new Error(data.error ?? "حذف دسته‌بندی ناموفق بود");
      }
      setDeleteModalOpen(false);
      setDeletingId(null);
      await loadCategories();
      await loadFlatCategories();
    } catch (err) {
      if (!deleteInfo) alert(err instanceof Error ? err.message : "حذف دسته‌بندی ناموفق بود");
    } finally {
      setDeleting(false);
    }
  }

  // Render tree recursively
  function renderTree(nodes: CategoryNode[], depth = 0): React.ReactNode {
    return (
      <tbody>
        {nodes.map((node) => (
          <React.Fragment key={node.id}>
            <tr className={`border-b border-neutral-800 ${depth > 0 ? "bg-neutral-900/50" : ""}`}>
              <td className="py-3 px-4">
                <div className="flex items-center gap-2">
                  {depth > 0 && <span className="text-neutral-600">{String.fromCharCode(0x251c, 0x2500, 0x2500)}</span>}
                  <span className="font-medium text-neutral-50">{node.name}</span>
                  {node.icon && <span className="text-lg">{node.icon}</span>}
                </div>
              </td>
              <td className="py-3 px-4 text-sm text-neutral-400 font-mono">{node.slug}</td>
              <td className="py-3 px-4 text-center">
                <Badge tone={node.isActive ? "green" : "gray"}>
                  {node.isActive ? "فعال" : "غیرفعال"}
                </Badge>
              </td>
              <td className="py-3 px-4 text-center text-sm text-neutral-400">
                {toPersianDigits(node.productCount)}
              </td>
              <td className="py-3 px-4 text-center text-sm text-neutral-400">
                {toPersianDigits(node.sortOrder)}
              </td>
              <td className="py-3 px-4 text-center">
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(node)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800 transition-colors"
                    title="ویرایش"
                  >
                    <Edit size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => openDeleteModal(node)}
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-red-900/20 transition-colors"
                    title="حذف"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </td>
            </tr>
            {node.children.length > 0 && renderTree(node.children, depth + 1)}
          </React.Fragment>
        ))}
      </tbody>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-50">مدیریت دسته‌بندی‌ها</h1>
          <p className="mt-1 text-neutral-400">سازماندهی سلسله‌مراتبی با قالب مشخصات پویا</p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm flex items-center gap-2"
        >
          <Plus size={18} /> افزودن دسته‌بندی
        </button>
      </div>

      {/* Search & Filters */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="flex flex-col sm:flex-row gap-2 flex-1">
          <div className="relative flex-1 min-w-[250px]">
            <Search
              size={16}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="جستجو در نام، اسلاگ..."
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <Toggle
            checked={includeInactive}
            onChange={setIncludeInactive}
            label="نمایش غیرفعال‌ها"
            ariaLabel="نمایش دسته‌بندی‌های غیرفعال"
          />
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* Tree Table */}
      {loading ? (
        <div className="py-10 text-center text-neutral-500 text-sm">در حال بارگذاری...</div>
      ) : tree.length === 0 ? (
        <EmptyState
          title="دسته‌بندی‌ای یافت نشد"
          hint="اولین دسته‌بندی را با دکمه بالا ایجاد کنید"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="admin-scroll-table w-full text-right">
            <thead>
              <tr className="border-b border-neutral-800">
                <th className="py-3 px-4 text-sm font-medium text-neutral-400">نام</th>
                <th className="py-3 px-4 text-sm font-medium text-neutral-400 text-center">اسلاگ</th>
                <th className="py-3 px-4 text-sm font-medium text-neutral-400 text-center">وضعیت</th>
                <th className="py-3 px-4 text-sm font-medium text-neutral-400 text-center">تعداد محصولات</th>
                <th className="py-3 px-4 text-sm font-medium text-neutral-400 text-center">ترتیب</th>
                <th className="py-3 px-4 text-sm font-medium text-neutral-400 text-center">عملیات</th>
              </tr>
            </thead>
            {renderTree(tree)}
          </table>
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingCategory(null);
        }}
        title={editingCategory ? "ویرایش دسته‌بندی" : "ایجاد دسته‌بندی جدید"}
        size="xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingCategory(null);
              }}
              disabled={saving}
              className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 text-sm disabled:opacity-50"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={saveCategory}
              disabled={saving || !formData.name.trim()}
              className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {saving ? "در حال ذخیره..." : editingCategory ? "بروزرسانی" : "ایجاد"}
            </button>
          </>
        }
      >
        {saveError && (
          <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
            {saveError}
          </div>
        )}

        <div className="space-y-6">
          {/* Basic Info */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-neutral-300 mb-1">نام دسته‌بندی <span className="text-red-400">*</span></label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                placeholder="مثال: گوشی موبایل"
                maxLength={120}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-300 mb-1">اسلاگ</label>
              <input
                type="text"
                dir="ltr"
                value={formData.slug}
                onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                placeholder="خالی بگذارید تا از نام ساخته شود (فقط حروف کوچک انگلیسی، اعداد و خط تیره)"
                maxLength={200}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-300 mb-1">دسته‌بندی والد</label>
              <select
                value={formData.parentId ?? ""}
                onChange={(e) => setFormData({ ...formData, parentId: e.target.value || null })}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 focus:outline-none focus:border-yellow-400"
              >
                <option value="">— بدون والد (ریشه) —</option>
                {flatCategories
                  .filter((c) => c.id !== (editingCategory?.id ?? ""))
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {"  ".repeat(0)} {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-300 mb-1">آیکون (اختیاری)</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={formData.icon}
                  onChange={(e) => setFormData({ ...formData, icon: e.target.value })}
                  className="flex-1 bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                  placeholder="emoji یا کلاس آیکون"
                  maxLength={16}
                />
                {formData.icon && <span className="text-2xl">{formData.icon}</span>}
              </div>
            </div>
          </div>

          {/* Image Picker */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-neutral-300 mb-1">تصویر دسته‌بندی</label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setMediaPickerImageType("image");
                    setMediaPickerOpen(true);
                  }}
                  className="px-4 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-300 hover:bg-neutral-700 text-sm"
                >
                  {formData.image ? "تغییر تصویر" : "انتخاب تصویر"}
                </button>
                {formData.image && (
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, image: null })}
                    className="p-2 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-red-900/20 transition-colors"
                    title="حذف تصویر"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              {formData.image && (
                <div className="mt-2 relative w-24 h-24 rounded-lg overflow-hidden bg-neutral-950">
                  <img
                    src={`/api/media/${formData.image.fileId}`}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-300 mb-1">ترتیب نمایش</label>
              <input
                type="number"
                min="0"
                value={formData.sortOrder}
                onChange={(e) => setFormData({ ...formData, sortOrder: parseInt(e.target.value, 10) || 0 })}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 focus:outline-none focus:border-yellow-400"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-neutral-300 mb-1">توضیحات</label>
            <textarea
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              rows={3}
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
              placeholder="توضیحات دسته‌بندی (اختیاری)"
              maxLength={2000}
            />
          </div>

          {/* Spec Template Builder */}
          <div className="border-t border-neutral-800 pt-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-neutral-50">قالب مشخصات پویا</h3>
              <button
                type="button"
                onClick={addSpecField}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-300 hover:bg-neutral-700 text-sm flex items-center gap-1"
              >
                <Plus size={16} /> افزودن فیلد
              </button>
            </div>
            {formData.specTemplate.length === 0 ? (
              <div className="text-center py-8 text-neutral-500">
                فیلد مشخصات اضافه نشده است. برای شروع «افزودن فیلد» را بزنید.
              </div>
            ) : (
              <div className="space-y-3">
                {formData.specTemplate.map((field, index) => (
                  <div
                    key={field.tempId}
                    className="bg-neutral-950 border border-neutral-800 rounded-lg p-4 flex items-center gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => moveSpecField(index, "up")}
                      disabled={index === 0}
                      className="p-1 text-neutral-500 hover:text-neutral-200 disabled:opacity-30 disabled:cursor-not-allowed"
                      title="انتقال به بالا"
                    >
                      <ChevronUp size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSpecField(index, "down")}
                      disabled={index === formData.specTemplate.length - 1}
                      className="p-1 text-neutral-500 hover:text-neutral-200 disabled:opacity-30 disabled:cursor-not-allowed"
                      title="انتقال به پایین"
                    >
                      <ChevronDown size={16} />
                    </button>
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input
                        type="text"
                        placeholder="کلید (مثال: ram)"
                        value={field.key}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            specTemplate: formData.specTemplate.map((f, i) =>
                              i === index ? { ...f, key: e.target.value } : f
                            ),
                          })
                        }
                        className="bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                        maxLength={64}
                      />
                      <input
                        type="text"
                        placeholder="برچسب (مثال: رم)"
                        value={field.label}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            specTemplate: formData.specTemplate.map((f, i) =>
                              i === index ? { ...f, label: e.target.value } : f
                            ),
                          })
                        }
                        className="bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                        maxLength={120}
                      />
                      <input
                        type="text"
                        placeholder="واحد (مثال: گیگابایت)"
                        value={field.unit}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            specTemplate: formData.specTemplate.map((f, i) =>
                              i === index ? { ...f, unit: e.target.value } : f
                            ),
                          })
                        }
                        className="bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                        maxLength={32}
                      />
                      <select
                        value={field.type}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            specTemplate: formData.specTemplate.map((f, i) =>
                              i === index ? { ...f, type: e.target.value as SpecFieldInput["type"] } : f
                            ),
                          })
                        }
                        className="bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                      >
                        <option value="string">متن</option>
                        <option value="number">عدد</option>
                        <option value="boolean">بله/خیر</option>
                        <option value="select">انتخاب</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeSpecField(field.tempId)}
                      className="p-1.5 text-neutral-400 hover:text-red-400 hover:bg-red-900/20 rounded-lg transition-colors"
                      title="حذف فیلد"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SEO */}
          <div className="border-t border-neutral-800 pt-6">
            <h3 className="text-lg font-bold text-neutral-50 mb-4">تنظیمات سئو</h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-1">عنوان سئو</label>
                <input
                  type="text"
                  value={formData.seo.title}
                  onChange={(e) =>
                    setFormData({ ...formData, seo: { ...formData.seo, title: e.target.value } })
                  }
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                  maxLength={200}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-1">توضیحات سئو</label>
                <input
                  type="text"
                  value={formData.seo.description}
                  onChange={(e) =>
                    setFormData({ ...formData, seo: { ...formData.seo, description: e.target.value } })
                  }
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-4 py-2.5 text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                  maxLength={320}
                />
              </div>
            </div>
          </div>

          {/* Active Toggle */}
          <div className="border-t border-neutral-800 pt-6">
            <Toggle
              checked={formData.isActive}
              onChange={(checked) => setFormData({ ...formData, isActive: checked })}
              label="دسته‌بندی فعال است"
            />
          </div>
        </div>
      </Modal>

      {/* Media Picker Modal */}
      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        onSelect={handleMediaSelect}
        multiple={false}
        title={mediaPickerImageType === "icon" ? "انتخاب آیکون" : "انتخاب تصویر دسته‌بندی"}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={deleteModalOpen}
        onClose={() => {
          setDeleteModalOpen(false);
          setDeletingId(null);
          setDeleteInfo(null);
        }}
        title="حذف دسته‌بندی"
        message={
          <>
            {deleteInfo ? (
              <>
                <p className="mb-2">این دسته‌بندی قابل حذف نیست چون:</p>
                <ul className="list-disc list-inside text-sm text-neutral-400 space-y-1">
                  {deleteInfo.children && <li>{toPersianDigits(deleteInfo.children)} زیرمجموعه فعال دارد</li>}
                  {deleteInfo.products && <li>{toPersianDigits(deleteInfo.products)} محصول فعال دارد</li>}
                </ul>
              </>
            ) : (
              <p>آیا از حذف این دسته‌بندی اطمینان دارید؟ این عمل قابل بازگشت است (سطل زباله).</p>
            )}
          </>
        }
        confirmLabel="حذف"
        cancelLabel="انصراف"
        danger={true}
        pending={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}