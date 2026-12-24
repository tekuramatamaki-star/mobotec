/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

/**
 * Content Management Page — `/admin/content`
 *
 * 100% Persian-First RTL tabbed UI for Pages, Articles, and FAQ.
 * Uses ContentBlockEditor for structured content blocks.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Plus,
  Search,
  Trash2,
  Image as ImageIcon,
  Edit3,
  ChevronDown,
  Copy,
  Check,
} from "lucide-react";

import { formatJalaliDate } from "@/lib/persian";
import { mediaUrl } from "@/lib/media";
import { MediaPickerModal } from "@/components/admin/MediaPickerModal";
import { ContentBlockEditor } from "@/components/admin/ContentBlockEditor";
import type { ContentBlock } from "@/services/db/content";
import {
  ConfirmDialog,
  Modal,
  Toggle,
  Badge,
  EmptyState,
  Pagination,
} from "@/components/admin/ui";

type PageTab = "pages" | "articles" | "faqs";

const TABS: { key: PageTab; label: string }[] = [
  { key: "pages", label: "صفحات ثابت" },
  { key: "articles", label: "مقالات (وبلاگ)" },
  { key: "faqs", label: "سؤالات متداول" },
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface PageDto {
  id: string;
  title: string;
  slug: string;
  content: ContentBlock[];
  seo: { title: string; description: string };
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ArticleDto {
  id: string;
  title: string;
  slug: string;
  content: ContentBlock[];
  coverFileId: string | null;
  storageProvider: string;
  videoUrl: string | null;
  videoPoster: string | null;
  videoCaption: string | null;
  authorId: string;
  authorName: string;
  category: string | null;
  tags: string[];
  seo: { title: string; description: string };
  publishedAt: string | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface FaqDto {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ListResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  categories?: string[];
}

const PAGE_SIZE = 24;

// ---------------------------------------------------------------------------
// AdminContent Page
// ---------------------------------------------------------------------------

export default function ContentPage() {
  const [activeTab, setActiveTab] = useState<PageTab>("pages");

  // ---- Pages state ----
  const [pagesData, setPagesData] = useState<ListResponse<PageDto> | null>(null);
  const [pagesSearchInput, setPagesSearchInput] = useState("");
  const [pagesSearch, setPagesSearch] = useState("");
  const [pagesPage, setPagesPage] = useState(1);
  const [pagesLoading, setPagesLoading] = useState(false);

  // ---- Articles state ----
  const [articlesData, setArticlesData] = useState<ListResponse<ArticleDto> | null>(null);
  const [articlesSearchInput, setArticlesSearchInput] = useState("");
  const [articlesSearch, setArticlesSearch] = useState("");
  const [articlesCategory, setArticlesCategory] = useState("");
  const [articlesPage, setArticlesPage] = useState(1);
  const [articlesLoading, setArticlesLoading] = useState(false);

  // ---- FAQs state ----
  const [faqsData, setFaqsData] = useState<ListResponse<FaqDto> | null>(null);
  const [faqsCategory, setFaqsCategory] = useState("");
  const [faqsPage, setFaqsPage] = useState(1);
  const [faqsLoading, setFaqsLoading] = useState(false);

  // ---- Media Picker ----
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [activeImageField, setActiveImageField] = useState<
    | { type: "page"; blockId: string }
    | { type: "article"; field: "cover" }
    | null
  >(null);

  // ---- Modals ----
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PageDto | ArticleDto | FaqDto | null>(null);
  const [formData, setFormData] = useState<any>({
    title: "",
    slug: "",
    content: [],
    seo: { title: "", description: "" },
    status: "DRAFT",
    coverFileId: null,
    storageProvider: "telegram",
    videoUrl: null,
    videoPoster: null,
    videoCaption: null,
    category: null,
    tags: [],
    publishedAt: null,
    question: "",
    answer: "",
    sortOrder: 0,
    isActive: true,
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // ---- Page modal extras: collapsible SEO + live URL copy ----
  const [seoOpen, setSeoOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    },
    [],
  );

  // ---- Delete dialog ----
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingType, setDeletingType] = useState<PageTab | null>(null);
  const [deleting, setDeleting] = useState(false);
  /** Page-level (always visible) delete error — NOT the modal-only `saveError`. */
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // ========================================================================
  // LOADERS
  // ========================================================================

  const loadPages = useCallback(async () => {
    setPagesLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(pagesPage),
        pageSize: String(PAGE_SIZE),
      });
      if (pagesSearch) params.set("search", pagesSearch);
      params.set("status", "all");
      // Soft-deleted pages are hidden here on purpose — they live in
      // «سطل زباله» (/admin/trash) where they can be restored. Sending
      // `includeDeleted=true` made a just-deleted row reappear on every
      // reload, which looked like "delete doesn't work".

      const res = await fetch(`/api/admin/pages?${params.toString()}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بارگذاری صفحات ناموفق بود");
      setPagesData(payload as ListResponse<PageDto>);
    } catch {
    } finally {
      setPagesLoading(false);
    }
  }, [pagesPage, pagesSearch]);

  const loadArticles = useCallback(async () => {
    setArticlesLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(articlesPage),
        pageSize: String(PAGE_SIZE),
      });
      if (articlesSearch) params.set("search", articlesSearch);
      if (articlesCategory) params.set("category", articlesCategory);
      params.set("status", "all");
      // Same as pages: soft-deleted articles are restored from the Trash.

      const res = await fetch(`/api/admin/articles?${params.toString()}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بارگذاری مقالات ناموفق بود");
      setArticlesData(payload as ListResponse<ArticleDto>);
    } catch {
    } finally {
      setArticlesLoading(false);
    }
  }, [articlesPage, articlesSearch, articlesCategory]);

  const loadFaqs = useCallback(async () => {
    setFaqsLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(faqsPage),
        pageSize: String(PAGE_SIZE),
      });
      if (faqsCategory) params.set("category", faqsCategory);
      params.set("includeInactive", "true");

      const res = await fetch(`/api/admin/faqs?${params.toString()}`);
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(payload.error ?? "بارگذاری سؤالات متداول ناموفق بود");
      setFaqsData(payload as ListResponse<FaqDto>);
    } catch {
    } finally {
      setFaqsLoading(false);
    }
  }, [faqsPage, faqsCategory]);

  useEffect(() => {
    const loadActive = async () => {
      if (activeTab === "pages") await loadPages();
      else if (activeTab === "articles") await loadArticles();
      else await loadFaqs();
    };
    loadActive();
  }, [activeTab, loadPages, loadArticles, loadFaqs]);

  // Debounced searches
  const pagesSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const articlesSearchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (pagesSearchTimer.current) clearTimeout(pagesSearchTimer.current);
    pagesSearchTimer.current = setTimeout(() => {
      setPagesSearch(pagesSearchInput.trim());
      setPagesPage(1);
    }, 300);
    return () => {
      if (pagesSearchTimer.current) clearTimeout(pagesSearchTimer.current);
    };
  }, [pagesSearchInput]);

  useEffect(() => {
    if (articlesSearchTimer.current) clearTimeout(articlesSearchTimer.current);
    articlesSearchTimer.current = setTimeout(() => {
      setArticlesSearch(articlesSearchInput.trim());
      setArticlesPage(1);
    }, 300);
    return () => {
      if (articlesSearchTimer.current) clearTimeout(articlesSearchTimer.current);
    };
  }, [articlesSearchInput]);

  // ========================================================================
  // MEDIA PICKER
  // ========================================================================

  const handleMediaSelect = useCallback(
    (assets: { fileId: string; storageProvider: string }[]) => {
      if (assets.length === 0 || !activeImageField) {
        setMediaPickerOpen(false);
        return;
      }

      const { fileId, storageProvider } = assets[0];

      if (activeImageField.type === "page" && editingItem) {
        // Update content blocks for page
        const newContent = formData.content.map((b: any) =>
          b.id === activeImageField.blockId
            ? { ...b, data: { ...b.data, fileId, storageProvider } }
            : b
        );
        setFormData((prev: any) => ({ ...prev, content: newContent }));
      } else if (activeImageField.type === "article") {
        setFormData((prev: any) => ({ ...prev, coverFileId: fileId, storageProvider }));
      }

      setMediaPickerOpen(false);
      setActiveImageField(null);
    },
    [activeImageField, editingItem, formData]
  );

  // ========================================================================
  // MODAL OPEN/CLOSE
  // ========================================================================

  const openCreateModal = useCallback(() => {
    if (activeTab === "pages") {
      setFormData({
        title: "",
        slug: "",
        content: [],
        seo: { title: "", description: "" },
        status: "DRAFT",
      });
    } else if (activeTab === "articles") {
      setFormData({
        title: "",
        slug: "",
        content: [],
        coverFileId: null,
        storageProvider: "telegram",
        videoUrl: null,
        videoPoster: null,
        videoCaption: null,
        category: null,
        tags: [],
        seo: { title: "", description: "" },
        publishedAt: null,
        status: "DRAFT",
      });
    } else {
      setFormData({
        question: "",
        answer: "",
        category: null,
        sortOrder: 0,
        isActive: true,
      });
    }
    setEditingItem(null);
    setSaveError(null);
    setModalOpen(true);
  }, [activeTab]);

  const openEditModal = useCallback((item: PageDto | ArticleDto | FaqDto) => {
    setEditingItem(item);
    setSaveError(null);

    if (activeTab === "pages") {
      const page = item as PageDto;
      setFormData({
        title: page.title,
        slug: page.slug,
        content: page.content ?? [],
        seo: { title: page.seo?.title ?? "", description: page.seo?.description ?? "" },
        status: page.status,
      });
    } else if (activeTab === "articles") {
      const article = item as ArticleDto;
      setFormData({
        title: article.title,
        slug: article.slug,
        content: article.content ?? [],
        coverFileId: article.coverFileId,
        storageProvider: article.storageProvider,
        videoUrl: article.videoUrl ?? null,
        videoPoster: article.videoPoster ?? null,
        videoCaption: article.videoCaption ?? null,
        category: article.category,
        tags: article.tags ?? [],
        seo: { title: article.seo?.title ?? "", description: article.seo?.description ?? "" },
        publishedAt: article.publishedAt,
        status: article.status,
      });
    } else {
      const faq = item as FaqDto;
      setFormData({
        question: faq.question,
        answer: faq.answer,
        category: faq.category,
        sortOrder: faq.sortOrder,
        isActive: faq.isActive,
      });
    }
    setModalOpen(true);
  }, [activeTab]);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setEditingItem(null);
    setFormData(null);
    setSaveError(null);
    setSeoOpen(false);
    setCopied(false);
  }, []);

  // Live public path of the page being edited (e.g. `/pages/privacy-policy`).
  const pagePath =
    formData && typeof formData.slug === "string" && formData.slug.trim()
      ? `/pages/${formData.slug.trim()}`
      : "";

  /** One-click copy of the public path — paste it into footer links / banner CTAs. */
  const copyPageLink = useCallback(async () => {
    if (!pagePath) return;
    try {
      await navigator.clipboard.writeText(pagePath);
    } catch {
      // Fallback for non-secure contexts where the async clipboard API is blocked.
      const ta = document.createElement("textarea");
      ta.value = pagePath;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        // Clipboard unavailable — the path stays visible for manual copying.
      }
      document.body.removeChild(ta);
    }
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1600);
  }, [pagePath]);

  // ========================================================================
  // SAVE
  // ========================================================================

  const saveItem = useCallback(async () => {
    if (!formData) return;
    setSaving(true);
    setSaveError(null);

    try {
      if (activeTab === "pages") {
        const payload: Record<string, unknown> = {
          title: formData.title,
          slug: formData.slug,
          content: formData.content,
          seo: formData.seo,
          status: formData.status,
        };
        const res = editingItem
          ? await fetch(`/api/admin/pages/${editingItem.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            })
          : await fetch("/api/admin/pages", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });

        const payloadJson = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payloadJson.error ?? "ذخیره صفحه ناموفق بود");
        setPagesData((d) => {
          if (!d) return d;
          return {
            ...d,
            items: d.items.map((i) =>
              i.id === payloadJson.item?.id ? payloadJson.item : i
            ),
          };
        });
      } else if (activeTab === "articles") {
        const payload: Record<string, unknown> = {
          title: formData.title,
          slug: formData.slug,
          content: formData.content,
          coverFileId: formData.coverFileId,
          storageProvider: formData.storageProvider,
          videoUrl: formData.videoUrl,
          videoPoster: formData.videoPoster,
          videoCaption: formData.videoCaption,
          category: formData.category,
          tags: formData.tags,
          seo: formData.seo,
          publishedAt: formData.publishedAt,
          status: formData.status,
        };
        const res = editingItem
          ? await fetch(`/api/admin/articles/${editingItem.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            })
          : await fetch("/api/admin/articles", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });

        const payloadJson = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payloadJson.error ?? "ذخیره مقاله ناموفق بود");
        setArticlesData((d) => {
          if (!d) return d;
          return {
            ...d,
            items: d.items.map((i) =>
              i.id === payloadJson.item?.id ? payloadJson.item : i
            ),
          };
        });
      } else {
        const payload: Record<string, unknown> = {
          question: formData.question,
          answer: formData.answer,
          category: formData.category,
          sortOrder: formData.sortOrder,
          isActive: formData.isActive,
        };
        const res = editingItem
          ? await fetch(`/api/admin/faqs/${editingItem.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            })
          : await fetch("/api/admin/faqs", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });

        const payloadJson = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(payloadJson.error ?? "ذخیره سؤال ناموفق بود");
        setFaqsData((d) => {
          if (!d) return d;
          return {
            ...d,
            items: d.items.map((i) =>
              i.id === payloadJson.item?.id ? payloadJson.item : i
            ),
          };
        });
      }

      closeModal();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "خطا در ذخیره‌سازی");
    } finally {
      setSaving(false);
    }
  }, [activeTab, editingItem, formData, closeModal]);

  // ========================================================================
  // DELETE / TOGGLE
  // ========================================================================

  const handleDelete = useCallback(async () => {
    if (!deletingId || !deletingType) return;

    const id = deletingId;
    const type = deletingType;
    const label =
      type === "pages" ? "صفحه" : type === "articles" ? "مقاله" : "سؤال";

    setDeleting(true);
    setDeleteError(null);

    try {
      const endpoint =
        type === "pages"
          ? `/api/admin/pages/${id}`
          : type === "articles"
            ? `/api/admin/articles/${id}`
            : `/api/admin/faqs/${id}`;

      const res = await fetch(endpoint, { method: "DELETE" });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Surface the REAL Persian error from the API, not a generic one.
        throw new Error(
          typeof payload.error === "string" && payload.error
            ? payload.error
            : `حذف ${label} ناموفق بود`,
        );
      }

      // Success → close the dialog and drop the row from the list.
      setDeleteModalOpen(false);
      setDeletingId(null);
      setDeletingType(null);

      if (type === "pages") {
        setPagesData((d) => {
          if (!d) return d;
          return {
            ...d,
            items: d.items.filter((i) => i.id !== id),
            total: Math.max(0, d.total - 1),
          };
        });
      } else if (type === "articles") {
        setArticlesData((d) => {
          if (!d) return d;
          return {
            ...d,
            items: d.items.filter((i) => i.id !== id),
            total: Math.max(0, d.total - 1),
          };
        });
      } else {
        setFaqsData((d) => {
          if (!d) return d;
          return {
            ...d,
            items: d.items.filter((i) => i.id !== id),
            total: Math.max(0, d.total - 1),
          };
        });
      }
    } catch (err) {
      // Keep the dialog open so the user sees WHY the delete failed.
      setDeleteError(
        err instanceof Error ? err.message : "خطا در حذف؛ لطفاً دوباره تلاش کنید",
      );
    } finally {
      setDeleting(false);
    }
  }, [deletingId, deletingType]);

  const toggleFaqStatus = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/admin/faqs/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle" }),
      });
      if (!res.ok) throw new Error("تغییر وضعیت ناموفق بود");
      const payload = await res.json().catch(() => ({}));
      setFaqsData((d) => {
        if (!d) return d;
        return {
          ...d,
          items: d.items.map((i) =>
            i.id === id ? payload.item : i
          ),
        };
      });
    } catch {
    }
  }, []);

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

  const formatJalali = (iso: string | null) => {
    if (!iso) return "—";
    try {
      return formatJalaliDate(new Date(iso));
    } catch {
      return "—";
    }
  };

  const renderPageRow = (p: PageDto) => (
    <tr key={p.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30">
      <td className="py-3 px-4">{p.title}</td>
      <td className="py-3 px-4 text-neutral-500 text-sm truncate max-w-xs">{p.slug}</td>
      <td className="py-3 px-4">{statusBadge(p.status)}</td>
      <td className="py-3 px-4 text-neutral-400 text-sm">{formatJalali(p.updatedAt)}</td>
      <td className="py-3 px-4 text-right">
        <button
          type="button"
          onClick={() => openEditModal(p)}
          className="text-neutral-400 hover:text-yellow-400 mr-3"
          aria-label="ویرایش"
        >
          <Edit3 size={16} />
        </button>
        <button
          type="button"
          onClick={() => {
            setDeletingId(p.id);
            setDeletingType("pages");
            setDeleteError(null);
            setDeleteModalOpen(true);
          }}
          className="text-neutral-500 hover:text-red-400"
          aria-label="حذف"
        >
          <Trash2 size={16} />
        </button>
      </td>
    </tr>
  );

  const renderArticleRow = (a: ArticleDto) => (
    <tr key={a.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30">
      <td className="py-3 px-4 text-right">
        {a.coverFileId ? (
          <img src={mediaUrl(a.coverFileId)} alt="تصویر مقاله" className="h-8 w-8 object-contain mr-2" />
        ) : null}
        {a.title}
      </td>
      <td className="py-3 px-4 text-neutral-500 text-sm truncate max-w-xs">{a.slug}</td>
      <td className="py-3 px-4">{a.category || "—"}</td>
      <td className="py-3 px-4 text-neutral-400 text-sm">{a.authorName}</td>
      <td className="py-3 px-4">{statusBadge(a.status)}</td>
      <td className="py-3 px-4 text-neutral-400 text-sm">{formatJalali(a.publishedAt)}</td>
      <td className="py-3 px-4 text-right">
        <button
          type="button"
          onClick={() => openEditModal(a)}
          className="text-neutral-400 hover:text-yellow-400 mr-3"
          aria-label="ویرایش"
        >
          <Edit3 size={16} />
        </button>
        <button
          type="button"
          onClick={() => {
            setDeletingId(a.id);
            setDeletingType("articles");
            setDeleteError(null);
            setDeleteModalOpen(true);
          }}
          className="text-neutral-500 hover:text-red-400"
          aria-label="حذف"
        >
          <Trash2 size={16} />
        </button>
      </td>
    </tr>
  );

  const renderFaqRow = (f: FaqDto) => (
    <tr key={f.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30">
      <td className="py-3 px-4">{f.question}</td>
      <td className="py-3 px-4 text-neutral-500 text-sm truncate max-w-xs">{f.category || "—"}</td>
      <td className="py-3 px-4">{f.sortOrder}</td>
      <td className="py-3 px-4">
        <Toggle
          checked={f.isActive}
          onChange={() => toggleFaqStatus(f.id)}
          aria-label="فعال/غیرفعال"
        />
      </td>
      <td className="py-3 px-4 text-right">
        <button
          type="button"
          onClick={() => openEditModal(f)}
          className="text-neutral-400 hover:text-yellow-400 mr-3"
          aria-label="ویرایش"
        >
          <Edit3 size={16} />
        </button>
        <button
          type="button"
          onClick={() => {
            setDeletingId(f.id);
            setDeletingType("faqs");
            setDeleteError(null);
            setDeleteModalOpen(true);
          }}
          className="text-neutral-500 hover:text-red-400"
          aria-label="حذف"
        >
          <Trash2 size={16} />
        </button>
      </td>
    </tr>
  );

  // ========================================================================
  // RENDER
  // ========================================================================

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-neutral-50">مدیریت محتوا</h1>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={openCreateModal}
            className="flex items-center gap-2 px-4 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
          >
            <Plus size={18} />
            {activeTab === "pages" ? "افزودن صفحه" : activeTab === "articles" ? "افزودن مقاله" : "افزودن سؤال"}
          </button>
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

      {/* Delete error — always visible at page level (never hidden in a modal) */}
      {deleteError && !deleteModalOpen && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm flex items-center justify-between gap-4"
        >
          <span>{deleteError}</span>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            className="text-red-300 hover:text-red-200 shrink-0"
            aria-label="بستن"
          >
            ✕
          </button>
        </div>
      )}

      {/* Active tab content */}
      {formData && activeTab === "pages" && (
        <section>
          {/* Search bar */}
          <div className="flex gap-3 mb-4">
            <div className="relative flex-1">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="search"
                value={pagesSearchInput}
                onChange={(e) => setPagesSearchInput(e.target.value)}
                placeholder="جستجو در عنوان یا اسلاگ..."
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              />
            </div>
            <button
              type="button"
              onClick={() => setPagesPage(1)}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800"
              disabled={pagesLoading}
            >
              بازخوانی
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="admin-scroll-table w-full text-sm">
              <thead className="bg-neutral-900">
                <tr>
                  <th className="text-right p-3">عنوان</th>
                  <th className="text-right p-3">اسلاگ</th>
                  <th className="text-right p-3">وضعیت</th>
                  <th className="text-right p-3">آخرین به‌روزرسانی</th>
                  <th className="text-right p-3">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {pagesLoading || pagesData === null ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-neutral-500">
                      در حال بارگذاری...
                    </td>
                  </tr>
                ) : pagesData.items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-neutral-500">
                      <EmptyState title="صفحه‌ای یافت نشد" hint="ابتدا یک صفحه ثابت بسازید" />
                    </td>
                  </tr>
                ) : (
                  pagesData.items.map(renderPageRow)
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={pagesData?.page ?? 1}
            totalPages={pagesData?.totalPages ?? 1}
            onChange={setPagesPage}
            total={pagesData?.total ?? 0}
          />
        </section>
      )}

      {formData && activeTab === "articles" && (
        <section>
          {/* Search + category filter */}
          <div className="flex gap-3 mb-4">
            <div className="relative flex-1">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="search"
                value={articlesSearchInput}
                onChange={(e) => setArticlesSearchInput(e.target.value)}
                placeholder="جستجو در عنوان یا اسلاگ..."
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              />
            </div>
            <select
              value={articlesCategory}
              onChange={(e) => {
                setArticlesCategory(e.target.value);
                setArticlesPage(1);
              }}
              className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
            >
              <option value="">همه دسته‌ها</option>
              {articlesData?.categories?.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setArticlesPage(1)}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800"
              disabled={articlesLoading}
            >
              بازخوانی
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="admin-scroll-table w-full text-sm">
              <thead className="bg-neutral-900">
                <tr>
                  <th className="text-right p-3">عنوان</th>
                  <th className="text-right p-3">اسلاگ</th>
                  <th className="text-right p-3">دسته‌بندی</th>
                  <th className="text-right p-3">نویسنده</th>
                  <th className="text-right p-3">وضعیت</th>
                  <th className="text-right p-3">تاریخ انتشار</th>
                  <th className="text-right p-3">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {articlesLoading || articlesData === null ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-neutral-500">
                      در حال بارگذاری...
                    </td>
                  </tr>
                ) : articlesData.items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-neutral-500">
                      <EmptyState title="مقاله‌ای یافت نشد" hint="ابتدا یک مقاله بسازید" />
                    </td>
                  </tr>
                ) : (
                  articlesData.items.map(renderArticleRow)
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={articlesData?.page ?? 1}
            totalPages={articlesData?.totalPages ?? 1}
            onChange={setArticlesPage}
            total={articlesData?.total ?? 0}
          />
        </section>
      )}

      {formData && activeTab === "faqs" && (
        <section>
          <div className="flex gap-3 mb-4">
            <select
              value={faqsCategory}
              onChange={(e) => {
                setFaqsCategory(e.target.value);
                setFaqsPage(1);
              }}
              className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
            >
              <option value="">همه دسته‌ها</option>
              {faqsData?.categories?.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setFaqsPage(1)}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800"
              disabled={faqsLoading}
            >
              بازخوانی
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="admin-scroll-table w-full text-sm">
              <thead className="bg-neutral-900">
                <tr>
                  <th className="text-right p-3">سؤال</th>
                  <th className="text-right p-3">دسته‌بندی</th>
                  <th className="text-right p-3">ترتیب</th>
                  <th className="text-right p-3">فعال</th>
                  <th className="text-right p-3">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {faqsLoading || faqsData === null ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-neutral-500">
                      در حال بارگذاری...
                    </td>
                  </tr>
                ) : faqsData.items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-neutral-500">
                      <EmptyState title="سؤالی یافت نشد" hint="ابتدا یک سؤال متداول بسازید" />
                    </td>
                  </tr>
                ) : (
                  faqsData.items.map(renderFaqRow)
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={faqsData?.page ?? 1}
            totalPages={faqsData?.totalPages ?? 1}
            onChange={setFaqsPage}
            total={faqsData?.total ?? 0}
          />
        </section>
      )}

      {/* ========== Create/Edit Modal ========== */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={
          editingItem ? "ویرایش" : activeTab === "pages" ? "افزودن صفحه ثابت" : activeTab === "articles" ? "افزودن مقاله" : "افزودن سؤال متداول"
        }
        size="2xl"
        tall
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
          <div className="p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
            {saveError}
          </div>
        )}

        {formData && activeTab === "pages" && (
          <div className="space-y-6">
            {/* Top row: title / slug (+ live URL copy) / status */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm text-neutral-400 mb-1">عنوان صفحه</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData((p: any) => ({ ...p, title: e.target.value }))}
                  placeholder="مثال: حریم خصوصی"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
              </div>

              <div>
                <label className="block text-sm text-neutral-400 mb-1">اسلاگ</label>
                <input
                  type="text"
                  value={formData.slug}
                  onChange={(e) => setFormData((p: any) => ({ ...p, slug: e.target.value }))}
                  placeholder="privacy-policy"
                  dir="ltr"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 text-left focus:outline-none focus:border-yellow-400"
                />

                {/* Live URL preview + one-click copy (footer links / banner CTAs) */}
                <div className="mt-2 flex items-center gap-2">
                  <code
                    dir="ltr"
                    title={pagePath || "/pages/your-slug"}
                    className="flex-1 min-w-0 truncate rounded-md border border-neutral-800 bg-neutral-950 px-2 py-1.5 text-left text-xs text-yellow-400/90"
                  >
                    {pagePath || "/pages/your-slug"}
                  </code>
                  <button
                    type="button"
                    onClick={copyPageLink}
                    disabled={!pagePath}
                    className="shrink-0 flex items-center gap-1 rounded-md border border-neutral-700 px-2.5 py-1.5 text-xs text-neutral-300 transition-colors hover:border-yellow-400 hover:text-yellow-400 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {copied ? <Check size={13} className="text-green-400" /> : <Copy size={13} />}
                    {copied ? "کپی شد" : "کپی لینک"}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm text-neutral-400 mb-1">وضعیت</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData((p: any) => ({ ...p, status: e.target.value }))}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                >
                  <option value="DRAFT">پیش‌نویس</option>
                  <option value="PUBLISHED">منتشر شده</option>
                  <option value="ARCHIVED">آرشیو شده</option>
                </select>
              </div>
            </div>

            {/* SEO — collapsed by default so it stays out of the way while writing */}
            <section className="overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950">
              <button
                type="button"
                onClick={() => setSeoOpen((v) => !v)}
                aria-expanded={seoOpen}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-sm text-neutral-300 transition-colors hover:bg-neutral-900"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Search size={16} className="text-yellow-400" />
                  تنظیمات سئو (SEO)
                </span>
                <ChevronDown
                  size={16}
                  className={`text-neutral-500 transition-transform ${seoOpen ? "rotate-180" : ""}`}
                />
              </button>

              {seoOpen && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-neutral-800 p-4">
                  <div className="space-y-1">
                    <label className="block text-xs text-neutral-500">عنوان سئو</label>
                    <input
                      type="text"
                      value={formData.seo?.title ?? ""}
                      onChange={(e) =>
                        setFormData((p: any) => ({ ...p, seo: { ...p.seo, title: e.target.value } }))
                      }
                      placeholder="عنوان سئو"
                      className="w-full bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />
                    <p className="text-[11px] text-neutral-600">حدود ۶۰ کاراکتر برای نتایج گوگل</p>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs text-neutral-500">توضیحات سئو</label>
                    <textarea
                      value={formData.seo.description}
                      onChange={(e) =>
                        setFormData((p: any) => ({
                          ...p,
                          seo: { ...p.seo, description: e.target.value },
                        }))
                      }
                      placeholder="توضیحات سئو"
                      className="min-h-[80px] w-full resize-y bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                      dir="rtl"
                    />
                    <p className="text-[11px] text-neutral-600">حدود ۱۶۰ کاراکتر</p>
                  </div>
                </div>
              )}
            </section>

            {/* Content — 100% full width of the modal */}
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label className="block text-sm text-neutral-400">محتوا</label>
                <span className="text-xs text-neutral-500">
                  با دکمه‌های بالای هر بلوک می‌توانید ترتیب را تغییر دهید یا بلوک را حذف کنید
                </span>
              </div>
              <ContentBlockEditor
                value={formData.content}
                onChange={(blocks) =>
                  setFormData((p: any) => ({ ...p, content: blocks }))
                }
                placeholder="محتوای صفحه را بسازید..."
              />
            </div>
          </div>
        )}

        {formData && activeTab === "articles" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <div className="mb-4">
                <label className="block text-sm text-neutral-400 mb-1">عنوان مقاله</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData((p: any) => ({ ...p, title: e.target.value }))}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div className="mb-4">
                <label className="block text-sm text-neutral-400 mb-1">اسلاگ</label>
                <input
                  type="text"
                  dir="ltr"
                  value={formData.slug}
                  onChange={(e) => setFormData((p: any) => ({ ...p, slug: e.target.value }))}
                  placeholder="blog-post-title"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div className="mb-4">
                <label className="block text-sm text-neutral-400 mb-1">دسته‌بندی</label>
                <input
                  type="text"
                  value={formData.category ?? ""}
                  onChange={(e) => setFormData((p: any) => ({ ...p, category: e.target.value || null }))}
                  placeholder="تکنولوژی، گوشی..."
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div className="mb-4">
                <label className="block text-sm text-neutral-400 mb-1">برچسب‌ها (با کاما جدا کنید)</label>
                <input
                  type="text"
                  value={formData.tags.join(", ")}
                  onChange={(e) =>
                    setFormData((p: any) => ({
                      ...p,
                      tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean),
                    }))
                  }
                  placeholder="موبایل، تبلت، گجت..."
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
              </div>

              <div className="mb-4">
                <label className="block text-sm text-neutral-400 mb-1">محتوا</label>
                <ContentBlockEditor
                  value={formData.content}
                  onChange={(blocks) =>
                    setFormData((p: any) => ({ ...p, content: blocks }))
                  }
                  placeholder="محتوای مقاله را بسازید..."
                />
              </div>
            </div>

            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <ImageIcon size={20} className="text-neutral-400" />
                <button
                  type="button"
                  onClick={() => {
                    setActiveImageField({ type: "article", field: "cover" });
                    setMediaPickerOpen(true);
                  }}
                  className="flex-1 p-4 bg-neutral-950 border border-neutral-700 rounded-lg flex items-center justify-center gap-3 hover:border-yellow-400 transition-colors"
                >
                  {formData.coverFileId ? (
                    <>
                      <img src={mediaUrl(formData.coverFileId)} alt="کاور" className="h-12 w-auto object-contain mr-2" />
                      <span className="text-sm text-neutral-300 truncate">{formData.coverFileId}</span>
                    </>
                  ) : (
                    <span className="text-sm text-neutral-400">انتخاب تصویر کاور</span>
                  )}
                </button>
              </div>

              <div className="space-y-2">
                <label className="block text-sm text-neutral-400">ویدیو (HTML5) — اختیاری</label>
                <input
                  type="url"
                  value={formData.videoUrl ?? ""}
                  onChange={(e) =>
                    setFormData((p: any) => ({ ...p, videoUrl: e.target.value }))
                  }
                  placeholder="https://example.com/video.mp4"
                  dir="ltr"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
                <input
                  type="url"
                  value={formData.videoPoster ?? ""}
                  onChange={(e) =>
                    setFormData((p: any) => ({ ...p, videoPoster: e.target.value }))
                  }
                  placeholder="لینک تصویر پوستر (اختیاری)"
                  dir="ltr"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
                <input
                  type="text"
                  value={formData.videoCaption ?? ""}
                  onChange={(e) =>
                    setFormData((p: any) => ({ ...p, videoCaption: e.target.value }))
                  }
                  placeholder="زیرنویس ویدیو (اختیاری)"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
                <p className="text-xs text-neutral-500">
                  فقط پیوند مستقیم فایل ویدیو (mp4/webm) مجاز است — فرمت‌های جاسازی‌شده (iframe) پشتیبانی نمی‌شوند.
                </p>
              </div>

              <div>
                <label className="block text-sm text-neutral-400 mb-1">تاریخ انتشار (اختیاری)</label>
                <input
                  type="datetime-local"
                  value={formData.publishedAt ?? ""}
                  onChange={(e) =>
                    setFormData((p: any) => ({ ...p, publishedAt: e.target.value || null }))
                  }
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
              </div>

              <div>
                <label className="block text-sm text-neutral-400 mb-1">وضعیت</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData((p: any) => ({ ...p, status: e.target.value }))}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                >
                  <option value="DRAFT">پیش‌نویس</option>
                  <option value="PUBLISHED">منتشر شده</option>
                  <option value="ARCHIVED">آرشیو شده</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="block text-sm text-neutral-400 mb-1">سئو (SEO)</label>
                <input
                  type="text"
                  value={formData.seo?.title ?? ""}
                  onChange={(e) => setFormData((p: any) => ({ ...p, seo: { ...p.seo, title: e.target.value } }))}
                  placeholder="عنوان سئو"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
                <input
                  type="text"
                  value={formData.seo.description}
                  onChange={(e) => setFormData((p: any) => ({ ...p, seo: { ...p.seo, description: e.target.value } }))}
                  placeholder="توضیحات سئو"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
              </div>
            </div>
          </div>
        )}

        {formData && activeTab === "faqs" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="lg:col-span-2">
              <div className="mb-4">
                <label className="block text-sm text-neutral-400 mb-1">سؤال</label>
                <input
                  type="text"
                  value={formData.question}
                  onChange={(e) => setFormData((p: any) => ({ ...p, question: e.target.value }))}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div className="mb-4">
                <label className="block text-sm text-neutral-400 mb-1">پاسخ</label>
                <textarea
                  value={formData.answer}
                  onChange={(e) => setFormData((p: any) => ({ ...p, answer: e.target.value }))}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 min-h-[120px]"
                />
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm text-neutral-400 mb-1">دسته‌بندی</label>
                <input
                  type="text"
                  value={formData.category ?? ""}
                  onChange={(e) => setFormData((p: any) => ({ ...p, category: e.target.value || null }))}
                  placeholder="تعمیمی"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="block text-sm text-neutral-400 mb-1">ترتیب</label>
                <input
                  type="number"
                  value={formData.sortOrder}
                  onChange={(e) => setFormData((p: any) => ({ ...p, sortOrder: parseInt(e.target.value) || 0 }))}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  onChange={(e) => setFormData((p: any) => ({ ...p, isActive: e.target.checked }))}
                  className="w-4 h-4 rounded bg-neutral-900 border-neutral-600 text-yellow-400 focus:ring-yellow-500"
                />
                <label className="text-sm text-neutral-300">فعال</label>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ========== Media Picker ========== */}
      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => {
          setMediaPickerOpen(false);
          setActiveImageField(null);
        }}
        onSelect={handleMediaSelect}
        title="انتخاب تصویر"
        multiple={false}
      />

      {/* ========== Delete Dialog ========== */}
      <ConfirmDialog
        open={deleteModalOpen}
        onClose={() => {
          if (deleting) return;
          setDeleteModalOpen(false);
          setDeleteError(null);
        }}
        onConfirm={handleDelete}
        pending={deleting}
        title="تایید حذف"
        message={
          deleteError
            ? `حذف انجام نشد:\n${deleteError}`
            : "آیا مطمئن هستید که می‌خواهید این مورد را حذف کنید؟ این عملیات قابل بازگشت نیست."
        }
        confirmLabel={deleting ? "در حال حذف..." : "حذف"}
        cancelLabel="انصراف"
        danger
      />
    </div>
  );
}