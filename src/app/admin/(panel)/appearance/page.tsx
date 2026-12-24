"use client";

import { useEffect, useState, useCallback } from "react";
import {
  LayoutDashboard,
  Home,
  Menu,
  FileText,
  Image,
  Palette,
  Save,
  Send,
  RotateCcw,
  Plus,
  Edit,
  Trash2,
  GripVertical,
  Search,
  Link2,
  Type,
  Layers,
  Settings,
  ArrowUpDown,
} from "lucide-react";
import { MediaPickerModal } from "@/components/admin/MediaPickerModal";
import { BannerCropModal } from "@/components/admin/BannerCropModal";
import { EmptyState, Modal, Pagination, Badge } from "@/components/admin/ui";
import { toPersianDigits } from "@/lib/persian";
import { mediaUrl } from "@/lib/media";
import { parsePhoneNumbers } from "@/lib/contact-template";
import PhoneListEditor from "@/components/admin/PhoneListEditor";

const SECTIONS = [
  { key: "appearance.general", label: "تنظیمات عمومی", icon: Settings },
  { key: "appearance.homepage", label: "صفحه اصلی", icon: Home },
  { key: "appearance.header", label: "هدر", icon: Menu },
  { key: "appearance.footer", label: "فوتر", icon: FileText },
  { key: "appearance.banners", label: "مدیریت بنرها", icon: Image },
] as const;

type SectionKey = typeof SECTIONS[number]["key"];

const SECTION_ORDER_OPTIONS = [
  { value: "hero", label: "بخش بطل (Hero)" },
  { value: "mainBanner", label: "بنر اصلی" },
  { value: "specialCategories", label: "دسته‌بندی‌های ویژه" },
  { value: "selectedBrands", label: "برندهای منتخب" },
  { value: "newProducts", label: "محصولات جدید" },
  { value: "featuredProducts", label: "محصولات ویژه" },
  { value: "recommendedProducts", label: "محصولات پیشنهادی" },
  { value: "adBanners", label: "بنرهای تبلیغاتی" },
  { value: "contactSection", label: "بخش ارتباط با فروشگاه" },
] as const;

const SOCIAL_PLATFORMS = [
  { key: "whatsapp", label: "WhatsApp", icon: "MessageCircle" },
  { key: "instagram", label: "Instagram", icon: "Heart" },
  { key: "telegram", label: "Telegram", icon: "Send" },
  { key: "eitaa", label: "Eitaa", icon: "MessageSquare" },
  { key: "bale", label: "Bale", icon: "MessageSquare" },
  { key: "rubika", label: "Rubika", icon: "MessageSquare" },
] as const;

interface MenuLink {
  label: string;
  href: string;
}

interface GeneralData {
  siteName: string;
  siteTagline: string;
  logoFileId: string | null;
  logoStorageProvider: string;
  mobileLogoFileId: string | null;
  mobileLogoStorageProvider: string;
  faviconFileId: string | null;
  faviconStorageProvider: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  fontSize: string;
  defaultTheme: string;
  [key: string]: unknown;
}

interface HomepageData {
  isEnabled: boolean;
  heroTitle: string;
  heroDescription: string | null;
  heroCtaText: string;
  heroCtaLink: string;
  heroDesktopFileId: string | null;
  heroDesktopStorageProvider: string;
  heroMobileFileId: string | null;
  heroMobileStorageProvider: string;
  sectionOrder: string[];
  sectionVisibility: Record<string, boolean>;
  productsPerSection: number;
}

interface HeaderData {
  isSticky: boolean;
  showSearch: boolean;
  showContactButton: boolean;
  contactButtonText: string;
  contactButtonChannelId: string | null;
  menuLinks: MenuLink[];
  backgroundColor: string;
  textColor: string;
}

interface FooterData {
  description: string;
  contactPhone: string;
  contactEmail: string;
  contactAddress: string;
  socialLinks: Record<string, string>;
  copyrightText: string;
  backgroundColor: string;
  textColor: string;
}

const DEFAULT_GENERAL: GeneralData = {
  siteName: "موبوتک",
  siteTagline: "فروشگاه تخصصی موبایل و گجت",
  logoFileId: null,
  logoStorageProvider: "telegram",
  mobileLogoFileId: null,
  mobileLogoStorageProvider: "telegram",
  faviconFileId: null,
  faviconStorageProvider: "telegram",
  primaryColor: "#FACC15",
  secondaryColor: "#0A0A0A",
  backgroundColor: "#0A0A0A",
  fontSize: "base",
  defaultTheme: "dark",
};

const DEFAULT_HOMEPAGE: HomepageData = {
  isEnabled: true,
  heroTitle: "",
  heroDescription: null,
  heroCtaText: "",
  heroCtaLink: "/products",
  heroDesktopFileId: null,
  heroDesktopStorageProvider: "telegram",
  heroMobileFileId: null,
  heroMobileStorageProvider: "telegram",
  sectionOrder: [
    "hero",
    "mainBanner",
    "specialCategories",
    "selectedBrands",
    "newProducts",
    "featuredProducts",
    "recommendedProducts",
    "adBanners",
    "contactSection",
  ],
  sectionVisibility: {
    hero: true,
    mainBanner: true,
    specialCategories: true,
    selectedBrands: true,
    newProducts: true,
    featuredProducts: true,
    recommendedProducts: true,
    adBanners: true,
    contactSection: true,
  },
  productsPerSection: 8,
};

const DEFAULT_HEADER: HeaderData = {
  isSticky: true,
  showSearch: true,
  showContactButton: true,
  contactButtonText: "تماس با ما",
  contactButtonChannelId: null,
  menuLinks: [],
  backgroundColor: "#141414",
  textColor: "#FAFAFA",
};

const DEFAULT_FOOTER: FooterData = {
  description: "موبوتک، مرجع تخصصی خرید موبایل و گجت در ایران. محصولات اصلی، ضمانت اصالت، ارسال سریع.",
  contactPhone: "۰۹۰۰۰۰۰۰۰۰۰",
  contactEmail: "info@mobotec.ir",
  contactAddress: "تهران، خیابان ولیعصر، کوخه ۱۲، پلاک ۴۵",
  socialLinks: {
    whatsapp: "",
    instagram: "",
    telegram: "",
    eitaa: "",
    bale: "",
    rubika: "",
  },
  copyrightText: "© ۱۴۰۵ موبوتک. تمام حقوق محفوظ است.",
  backgroundColor: "#0A0A0A",
  textColor: "#A3A3A3",
};

function deepMerge<T extends Record<string, unknown>>(target: T, source: Partial<T>): T {
  const result = { ...target };
  for (const key of Object.keys(source) as (keyof T)[]) {
    if (
      source[key] !== null &&
      typeof source[key] === "object" &&
      !Array.isArray(source[key]) &&
      target[key] !== null &&
      typeof target[key] === "object" &&
      !Array.isArray(target[key])
    ) {
      result[key] = deepMerge(target[key] as Record<string, unknown>, source[key] as Record<string, unknown>) as T[keyof T];
    } else if (source[key] !== undefined) {
      result[key] = source[key];
    }
  }
  return result;
}

interface SiteSettingSection {
  draftValue: Record<string, unknown>;
  publishedValue: Record<string, unknown>;
  hasDraft: boolean;
  updatedAt: string;
}

interface AppearanceStatus {
  sections: Record<string, SiteSettingSection>;
  hasUnpublishedChanges: boolean;
}

interface BannerItem {
  id: string;
  title: string;
  description: string | null;
  storageProvider: string;
  desktopFileId: string | null;
  mobileFileId: string | null;
  /** Intrinsic size of the stored artworks (see Banner schema). */
  desktopWidth: number | null;
  desktopHeight: number | null;
  mobileWidth: number | null;
  mobileHeight: number | null;
  link: string | null;
  showOverlay: boolean;
  ctaText: string | null;
  caption: string | null;
  buttonText: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export default function AppearancePage() {
  const [activeSection, setActiveSection] = useState<SectionKey>("appearance.general");
  const [status, setStatus] = useState<AppearanceStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Form data for each section
  const [generalData, setGeneralData] = useState<GeneralData>({ ...DEFAULT_GENERAL });
  const [homepageData, setHomepageData] = useState<HomepageData>({ ...DEFAULT_HOMEPAGE });
  const [headerData, setHeaderData] = useState<HeaderData>({ ...DEFAULT_HEADER });
  const [footerData, setFooterData] = useState<FooterData>({ ...DEFAULT_FOOTER });
  /** Multi phone rows for the footer «شماره‌های تماس» list editor. */
  const [footerPhones, setFooterPhones] = useState<string[]>(() =>
    parsePhoneNumbers(DEFAULT_FOOTER.contactPhone),
  );
  /** JSON snapshot of each section as loaded/last saved, for dirty checks. */
  const [draftBaseline, setDraftBaseline] = useState<Record<string, string>>({});

  // Banners state
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [bannersLoading, setBannersLoading] = useState(false);
  const [bannerPage, setBannerPage] = useState(1);
  const [bannerTotalPages, setBannerTotalPages] = useState(1);
  const [bannerSearch, setBannerSearch] = useState("");
  const [bannerActiveFilter, setBannerActiveFilter] = useState("");
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<BannerItem | null>(null);
  interface BannerForm {
  title: string;
  description: string;
  storageProvider: string;
  desktopFileId: string | null;
  mobileFileId: string | null;
  /** Intrinsic size of the chosen artworks — sent with the fileId so the
   *  storefront can reserve the exact height and never crop the artwork. */
  desktopWidth: number | null;
  desktopHeight: number | null;
  mobileWidth: number | null;
  mobileHeight: number | null;
  link: string;
  linkMode: "preset" | "custom";
  presetLink: string;
  customLink: string;
  showOverlay: boolean;
  ctaText: string;
  caption: string;
  buttonText: string;
  sortOrder: number;
  isActive: boolean;
}

  const [bannerForm, setBannerForm] = useState<BannerForm>({
    title: "",
    description: "",
    storageProvider: "telegram",
    desktopFileId: null,
    mobileFileId: null,
    desktopWidth: null,
    desktopHeight: null,
    mobileWidth: null,
    mobileHeight: null,
    link: "",
    linkMode: "preset",
    presetLink: "/products",
    customLink: "",
    showOverlay: false,
    ctaText: "",
    caption: "",
    buttonText: "",
    sortOrder: 0,
    isActive: true,
  });
  const [bannerFormErrors, setBannerFormErrors] = useState<Record<string, string>>({});
  const [bannerSubmitting, setBannerSubmitting] = useState(false);
  const [bannerActiveFilePicker, setBannerActiveFilePicker] = useState<"desktop" | "mobile" | null>(null);
  /**
   * Banner image crop session: opened right after the admin picks an image
   * for `desktopFileId`/`mobileFileId` (see `BannerCropModal`). The modal
   * renders the cropped/resized result to a canvas, uploads it to
   * `/api/admin/media/upload` and only then writes the resulting fileId.
   */
  const [bannerCrop, setBannerCrop] = useState<{
    field: "desktop" | "mobile";
    src: string;
  } | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  // Media pickers
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [activeMediaField, setActiveMediaField] = useState<string | null>(null);

  // Load appearance status
  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/appearance");
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
        // Populate form data from draft values (defaults when a section has
        // no draft yet) and snapshot the baseline for the dirty check.
        const nextGeneral = deepMerge({ ...DEFAULT_GENERAL }, data.sections["appearance.general"]?.draftValue ?? {});
        const nextHomepage = deepMerge({ ...DEFAULT_HOMEPAGE }, data.sections["appearance.homepage"]?.draftValue ?? {});
        const nextHeader = deepMerge({ ...DEFAULT_HEADER }, data.sections["appearance.header"]?.draftValue ?? {});
        const nextFooter = deepMerge({ ...DEFAULT_FOOTER }, data.sections["appearance.footer"]?.draftValue ?? {});
        setGeneralData(nextGeneral);
        setHomepageData(nextHomepage);
        setHeaderData(nextHeader);
        setFooterData(nextFooter);
        setFooterPhones(parsePhoneNumbers(nextFooter.contactPhone));
        setDraftBaseline({
          "appearance.general": JSON.stringify(nextGeneral),
          "appearance.homepage": JSON.stringify(nextHomepage),
          "appearance.header": JSON.stringify(nextHeader),
          "appearance.footer": JSON.stringify({
            ...nextFooter,
            contactPhone: parsePhoneNumbers(nextFooter.contactPhone).join("\n"),
          }),
        });
      }
    } catch (err) {
      console.error("Failed to load appearance status:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadStatus();
  }, [loadStatus]);

  // Load banners
  const loadBanners = useCallback(async () => {
    setBannersLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(bannerPage),
        pageSize: "20",
      });
      if (bannerSearch) params.set("search", bannerSearch);
      if (bannerActiveFilter) params.set("isActive", bannerActiveFilter);

      const res = await fetch(`/api/admin/banners?${params}`);
      if (res.ok) {
        const data = await res.json();
        setBanners(data.items ?? []);
        setBannerTotalPages(data.totalPages ?? 1);
      }
    } catch (err) {
      console.error("Failed to load banners:", err);
    } finally {
      setBannersLoading(false);
    }
  }, [bannerPage, bannerSearch, bannerActiveFilter]);

  useEffect(() => {
    if (activeSection === "appearance.banners") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadBanners();
    }
  }, [loadBanners, activeSection]);

  const currentDraftSnapshot = (): string | null => {
    switch (activeSection) {
      case "appearance.general":
        return JSON.stringify(generalData);
      case "appearance.homepage":
        return JSON.stringify(homepageData);
      case "appearance.header":
        return JSON.stringify(headerData);
      case "appearance.footer":
        return JSON.stringify({
          ...footerData,
          contactPhone: parsePhoneNumbers(footerPhones.join("\n")).join("\n"),
        });
      default:
        return null;
    }
  };
  const draftSnapshot = currentDraftSnapshot();
  const isDraftDirty =
    draftSnapshot !== null &&
    draftBaseline[activeSection] !== undefined &&
    draftSnapshot !== draftBaseline[activeSection];

  // Save draft for current section
  const saveDraft = async () => {
    if (loading || !isDraftDirty) return;
    setSaving(true);
    try {
      const section = activeSection;
      let data: GeneralData | HomepageData | HeaderData | FooterData;

      switch (activeSection) {
        case "appearance.general":
          data = generalData;
          break;
        case "appearance.homepage":
          data = homepageData;
          break;
        case "appearance.header":
          data = headerData;
          break;
        case "appearance.footer":
          // Phone rows → canonical newline-separated, separator-free string.
          data = {
            ...footerData,
            contactPhone: parsePhoneNumbers(footerPhones.join("\n")).join("\n"),
          };
          break;
        default:
          return;
      }

      const res = await fetch("/api/admin/appearance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section, data }),
      });

      if (res.ok) {
        await loadStatus();
      } else {
        const error = await res.json();
        setPageError(error.error || "ذخیره پیش‌نویس ناموفق بود");
      }
    } catch (err) {
      console.error("Failed to save draft:", err);
      setPageError("خطا در ذخیره پیش‌نویس");
    } finally {
      setSaving(false);
    }
  };

  // Publish or discard
  const handlePublish = async (action: "publish" | "discard") => {
    setPublishing(true);
    try {
      const res = await fetch("/api/admin/appearance/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      if (res.ok) {
        await loadStatus();
      } else {
        const error = await res.json();
        setPageError(error.error || (action === "publish" ? "انتشار ناموفق بود" : "لغو پیش‌نویس ناموفق بود"));
      }
    } catch (err) {
      console.error("Failed to publish/discard:", err);
      setPageError("خطا در عملیات");
    } finally {
      setPublishing(false);
    }
  };

  // Banner CRUD
  const openBannerModal = (banner?: BannerItem) => {
    // Determine link mode and values from existing link
    const getLinkMode = (link: string | null) => {
      const presetLinks = ["/", "/products", "/blog", "/faq", "/contact"];
      if (link && presetLinks.includes(link)) {
        return { mode: "preset" as const, preset: link, custom: "" };
      }
      return { mode: "custom" as const, preset: "/products", custom: link ?? "" };
    };

    if (banner) {
      const linkMode = getLinkMode(banner.link);
      setEditingBanner(banner);
      setBannerForm({
        title: banner.title,
        description: banner.description ?? "",
        storageProvider: banner.storageProvider,
        desktopFileId: banner.desktopFileId,
        mobileFileId: banner.mobileFileId,
        desktopWidth: banner.desktopWidth ?? null,
        desktopHeight: banner.desktopHeight ?? null,
        mobileWidth: banner.mobileWidth ?? null,
        mobileHeight: banner.mobileHeight ?? null,
        link: banner.link ?? "",
        linkMode: linkMode.mode,
        presetLink: linkMode.preset,
        customLink: linkMode.custom,
        showOverlay: banner.showOverlay ?? false,
        ctaText: banner.ctaText ?? "",
        caption: banner.caption ?? "",
        buttonText: banner.buttonText ?? "",
        sortOrder: banner.sortOrder,
        isActive: banner.isActive,
      });
    } else {
      setEditingBanner(null);
      setBannerForm({
        title: "",
        description: "",
        storageProvider: "telegram",
        desktopFileId: null,
        mobileFileId: null,
        desktopWidth: null,
        desktopHeight: null,
        mobileWidth: null,
        mobileHeight: null,
        link: "",
        linkMode: "preset",
        presetLink: "/products",
        customLink: "",
        showOverlay: false,
        ctaText: "",
        caption: "",
        buttonText: "",
        sortOrder: 0,
        isActive: true,
      });
    }
    setBannerFormErrors({});
    setBannerModalOpen(true);
  };

  const submitBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerFormErrors({});

    // Sync link from dual-mode selector
    const linkValue = bannerForm.linkMode === "preset" ? bannerForm.presetLink : bannerForm.customLink;

    setBannerSubmitting(true);
    try {
      const url = editingBanner ? `/api/admin/banners/${editingBanner.id}` : "/api/admin/banners";
      const method = editingBanner ? "PATCH" : "POST";

      // startsAt/endsAt عمداً ارسال نمی‌شوند؛ نمایش بنر فقط با isActive کنترل می‌شود
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...bannerForm, link: linkValue }),
      });

      if (res.ok) {
        setBannerModalOpen(false);
        loadBanners();
      } else {
        const error = await res.json();
        if (error.fieldErrors) {
          setBannerFormErrors(error.fieldErrors);
        } else {
          setBannerFormErrors({ _form: error.error || "ذخیره بنر ناموفق بود" });
        }
      }
    } catch (err) {
      console.error("Failed to save banner:", err);
      setBannerFormErrors({ _form: "خطا در ذخیره بنر" });
    } finally {
      setBannerSubmitting(false);
    }
  };

  const deleteBanner = async (id: string) => {
    if (!window.confirm("آیا از حذف این بنر مطمئن هستید؟")) return;
    try {
      const res = await fetch(`/api/admin/banners/${id}`, { method: "DELETE" });
      if (res.ok) {
        loadBanners();
      } else {
        const error = await res.json();
        setPageError(error.error || "حذف بنر ناموفق بود");
      }
    } catch (err) {
      console.error("Failed to delete banner:", err);
      setPageError("خطا در حذف بنر");
    }
  };

  const toggleBanner = async (id: string, isActive: boolean) => {
    try {
      const res = await fetch(`/api/admin/banners/${id}?action=toggle-active`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      });
      if (res.ok) {
        loadBanners();
      }
    } catch (err) {
      console.error("Failed to toggle banner:", err);
    }
};

  // Render section content
  const renderSectionContent = () => {
    switch (activeSection) {
      case "appearance.general":
        return (
          <div className="space-y-6">
            {/* Logo & Favicon */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <h3 className="text-neutral-100 font-medium mb-4 flex items-center gap-2">
                <Image className="text-yellow-400" size={20} aria-label="لوگوها و آیکون‌ها" />
                لوگوها و آیکون‌ها
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[
                  { field: "logoFileId", label: "لوگو (دسکتاپ)", storageField: "logoStorageProvider" },
                  { field: "mobileLogoFileId", label: "لوگو (موبایل)", storageField: "mobileLogoStorageProvider" },
                  { field: "faviconFileId", label: "فاویکن", storageField: "faviconStorageProvider" },
                ].map(({ field, label }) => (
                  <div key={field} className="space-y-2">
                    <label className="block text-sm text-neutral-400">{label}</label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveMediaField(field);
                          setMediaPickerOpen(true);
                        }}
                        className="flex-1 p-4 bg-neutral-950 border border-neutral-700 rounded-lg flex items-center justify-center gap-3 hover:border-yellow-400 transition-colors"
                      >
                        {generalData[field] ? (
                          <>
                            <img src={mediaUrl(generalData[field] as string)} alt="" width={96} height={48} className="h-12 w-auto object-contain" />
                            <span className="text-sm text-neutral-300">تغییر {label}</span>
                          </>
                        ) : (
                          <span className="text-neutral-500">انتخاب {label}</span>
                        )}
                      </button>
                      {(generalData[field] as string | null) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (field === "logoFileId") setGeneralData((p) => ({ ...p, logoFileId: null }));
                            if (field === "mobileLogoFileId") setGeneralData((p) => ({ ...p, mobileLogoFileId: null }));
                            if (field === "faviconFileId") setGeneralData((p) => ({ ...p, faviconFileId: null }));
                          }}
                          className="flex items-center gap-1 rounded-lg border border-neutral-700 px-2.5 py-2 text-xs text-neutral-400 hover:border-red-500/60 hover:text-red-400 transition-colors"
                          aria-label="حذف"
                        >
                          <Trash2 size={16} />
                          حذف
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Colors */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <h3 className="text-neutral-100 font-medium mb-4 flex items-center gap-2">
                <Palette className="text-yellow-400" size={20} />
                رنگ‌بندی
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <label htmlFor="primary-color" className="block text-sm text-neutral-400 mb-2">رنگ اصلی (Primary)</label>
                  <input
                    type="color"
                    id="primary-color"
                    value={generalData.primaryColor}
                    onChange={(e) => setGeneralData((p) => ({ ...p, primaryColor: e.target.value }))}
                    className="w-full h-12 rounded-lg border border-neutral-700 bg-neutral-950 cursor-pointer"
                  />
                </div>
                <div>
                  <label htmlFor="secondary-color" className="block text-sm text-neutral-400 mb-2">رنگ ثانویه (Secondary)</label>
                  <input
                    type="color"
                    id="secondary-color"
                    value={generalData.secondaryColor}
                    onChange={(e) => setGeneralData((p) => ({ ...p, secondaryColor: e.target.value }))}
                    className="w-full h-12 rounded-lg border border-neutral-700 bg-neutral-950 cursor-pointer"
                  />
                </div>
                <div>
                  <label htmlFor="general-background-color" className="block text-sm text-neutral-400 mb-2">رنگ پس‌زمینه (Background)</label>
                  <input
                    type="color"
                    id="general-background-color"
                    value={generalData.backgroundColor}
                    onChange={(e) => setGeneralData((p) => ({ ...p, backgroundColor: e.target.value }))}
                    className="w-full h-12 rounded-lg border border-neutral-700 bg-neutral-950 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Typography & Theme */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <h3 className="text-neutral-100 font-medium mb-4 flex items-center gap-2">
                <Type className="text-yellow-400" size={20} />
                تایپوگرافی و تم پیش‌فرض
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label htmlFor="font-size" className="block text-sm text-neutral-400 mb-2">اندازه فونت</label>
                  <select
                    id="font-size"
                    value={generalData.fontSize}
                    onChange={(e) => setGeneralData((p) => ({ ...p, fontSize: e.target.value }))}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                  >
                    <option value="sm">کوچک (sm)</option>
                    <option value="base">پیش‌فرض (base)</option>
                    <option value="lg">بزرگ (lg)</option>
                    <option value="xl">بسیار بزرگ (xl)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="default-theme" className="block text-sm text-neutral-400 mb-2">تم پیش‌فرض</label>
                  <select
                    id="default-theme"
                    value={generalData.defaultTheme}
                    onChange={(e) => setGeneralData((p) => ({ ...p, defaultTheme: e.target.value }))}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                  >
                    <option value="dark">تیره (Dark)</option>
                    <option value="light">روشن (Light)</option>
                    <option value="system">سیستم (System)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Site Info */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <h3 className="text-neutral-100 font-medium mb-4 flex items-center gap-2">
                <LayoutDashboard className="text-yellow-400" size={20} />
                اطلاعات سایت
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label htmlFor="site-name" className="block text-sm text-neutral-400 mb-2">نام سایت</label>
                  <input
                    type="text"
                    id="site-name"
                    value={generalData.siteName}
                    onChange={(e) => setGeneralData((p) => ({ ...p, siteName: e.target.value }))}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                  />
                </div>
                <div>
                  <label htmlFor="site-tagline" className="block text-sm text-neutral-400 mb-2">شعار سایت</label>
                  <input
                    type="text"
                    id="site-tagline"
                    value={generalData.siteTagline}
                    onChange={(e) => setGeneralData((p) => ({ ...p, siteTagline: e.target.value }))}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                  />
                </div>
              </div>
            </div>
          </div>
        );

      case "appearance.homepage":
        return (
          <div className="space-y-6">
            {/* Hero Section */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <h3 className="text-neutral-100 font-medium mb-4 flex items-center gap-2">
                <Layers className="text-yellow-400" size={20} />
                بخش بطل (Hero)
              </h3>
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <input
                    type="checkbox"
                    id="heroEnabled"
                    checked={homepageData.isEnabled}
                    onChange={(e) => setHomepageData((p) => ({ ...p, isEnabled: e.target.checked }))}
                    className="w-5 h-5 rounded border-neutral-700 text-yellow-400 focus:ring-yellow-400 bg-neutral-950"
                  />
                  <label htmlFor="heroEnabled" className="text-neutral-100 cursor-pointer">
                    فعال‌سازی بخش بطل در صفحه اصلی
                  </label>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="hero-title" className="block text-sm text-neutral-400 mb-2">عنوان</label>
                    <input
                      type="text"
                      id="hero-title"
                      value={homepageData.heroTitle}
                      onChange={(e) => setHomepageData((p) => ({ ...p, heroTitle: e.target.value }))}
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />
                  </div>
                  <div>
                    <label htmlFor="hero-cta-text" className="block text-sm text-neutral-400 mb-2">متن دکمه اقدام</label>
                    <input
                      type="text"
                      id="hero-cta-text"
                      value={homepageData.heroCtaText}
                      onChange={(e) => setHomepageData((p) => ({ ...p, heroCtaText: e.target.value }))}
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />
                  </div>
                  <div>
                    <label htmlFor="hero-cta-link" className="block text-sm text-neutral-400 mb-2">لینک دکمه اقدام</label>
                    <input
                      type="text"
                      id="hero-cta-link"
                      value={homepageData.heroCtaLink}
                      onChange={(e) => setHomepageData((p) => ({ ...p, heroCtaLink: e.target.value }))}
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label htmlFor="hero-description" className="block text-sm text-neutral-400 mb-2">توضیحات</label>
                    <textarea
                      id="hero-description"
                      value={homepageData.heroDescription ?? ""}
                      onChange={(e) => setHomepageData((p) => ({ ...p, heroDescription: e.target.value }))}
                      rows={3}
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-neutral-800">
                  <div>
                    <label className="block text-sm text-neutral-400 mb-2">تصویر دسکتاپ</label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveMediaField("heroDesktopFileId");
                          setMediaPickerOpen(true);
                        }}
                        className="flex-1 p-4 bg-neutral-950 border border-neutral-700 rounded-lg flex items-center justify-center gap-3 hover:border-yellow-400 transition-colors"
                      >
                        {homepageData.heroDesktopFileId ? (
                          <>
                            <img src={mediaUrl(homepageData.heroDesktopFileId as string)} alt="بنر دسکتاپ" className="h-12 w-auto object-contain" />
                            <span className="text-sm text-neutral-300 truncate flex-1">{homepageData.heroDesktopFileId}</span>
                          </>
                        ) : (
                          <span className="text-neutral-500">انتخاب نشده</span>
                        )}
                      </button>
                      {homepageData.heroDesktopFileId && (
                        <button
                          type="button"
                          onClick={() => setHomepageData((p) => ({ ...p, heroDesktopFileId: null }))}
                          className="p-2 text-neutral-500 hover:text-red-400"
                          aria-label="حذف"
                        >
                          <Trash2 size={18} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm text-neutral-400 mb-2">تصویر موبایل</label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveMediaField("heroMobileFileId");
                          setMediaPickerOpen(true);
                        }}
                        className="flex-1 p-4 bg-neutral-950 border border-neutral-700 rounded-lg flex items-center justify-center gap-3 hover:border-yellow-400 transition-colors"
                      >
                        {homepageData.heroMobileFileId ? (
                          <>
                            <img src={mediaUrl(homepageData.heroMobileFileId as string)} alt="بنر موبایل" className="h-12 w-auto object-contain" />
                            <span className="text-sm text-neutral-300 truncate flex-1">{homepageData.heroMobileFileId}</span>
                          </>
                        ) : (
                          <span className="text-neutral-500">انتخاب نشده</span>
                        )}
                      </button>
                      {homepageData.heroMobileFileId && (
                        <button
                          type="button"
                          onClick={() => setHomepageData((p) => ({ ...p, heroMobileFileId: null }))}
                          className="p-2 text-neutral-500 hover:text-red-400"
                          aria-label="حذف"
                        >
                          <Trash2 size={18} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Section Order & Visibility */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <h3 className="text-neutral-100 font-medium mb-4 flex items-center gap-2">
                <ArrowUpDown className="text-yellow-400" size={20} />
                ترتیب و نمایش بخش‌های صفحه اصلی
              </h3>
              <div className="space-y-3">
                {SECTION_ORDER_OPTIONS.map((section) => (
                  <div
                    key={section.value}
                    className="flex items-center justify-between p-3 bg-neutral-950 rounded-lg border border-neutral-800"
                  >
                    <div className="flex items-center gap-3">
                      <GripVertical className="text-neutral-500 cursor-grab" size={18} />
                      <span className="text-neutral-100">{section.label}</span>
                    </div>
                    <label htmlFor={`section-${section.value}-visible`} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        id={`section-${section.value}-visible`}
                        checked={homepageData.sectionVisibility[section.value]}
                        onChange={(e) => setHomepageData((p) => ({ ...p, sectionVisibility: { ...p.sectionVisibility, [section.value]: e.target.checked } }))}
                        className="w-4 h-4 rounded border-neutral-700 text-yellow-400 focus:ring-yellow-400 bg-neutral-900"
                      />
                      <span className="text-sm text-neutral-400">نمایش</span>
                    </label>
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <label htmlFor="products-per-section" className="block text-sm text-neutral-400 mb-2">تعداد محصولات در هر بخش</label>
                <input
                  type="number"
                  id="products-per-section"
                  min="1"
                  max="20"
                  value={homepageData.productsPerSection}
                  onChange={(e) => setHomepageData((p) => ({ ...p, productsPerSection: parseInt(e.target.value) || 8 }))}
                  className="w-32 bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
              </div>
            </div>
          </div>
        );

      case "appearance.header":
        return (
          <div className="space-y-6">
            {/* Header Settings */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <h3 className="text-neutral-100 font-medium mb-4 flex items-center gap-2">
                <Settings className="text-yellow-400" size={20} />
                تنظیمات هدر
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="header-sticky" className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      id="header-sticky"
                      checked={headerData.isSticky}
                      onChange={(e) => setHeaderData((p) => ({ ...p, isSticky: e.target.checked }))}
                      className="w-4 h-4 rounded border-neutral-700 text-yellow-400 focus:ring-yellow-400 bg-neutral-900"
                    />
                    <span className="text-neutral-100">هدر چسبان (Sticky)</span>
                  </label>
                </div>
                <div>
                  <label htmlFor="header-show-search" className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      id="header-show-search"
                      checked={headerData.showSearch}
                      onChange={(e) => setHeaderData((p) => ({ ...p, showSearch: e.target.checked }))}
                      className="w-4 h-4 rounded border-neutral-700 text-yellow-400 focus:ring-yellow-400 bg-neutral-900"
                    />
                    <span className="text-neutral-100">نمایش جستجو</span>
                  </label>
                </div>
                <div>
                  <label htmlFor="header-show-contact-button" className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      id="header-show-contact-button"
                      checked={headerData.showContactButton}
                      onChange={(e) => setHeaderData((p) => ({ ...p, showContactButton: e.target.checked }))}
                      className="w-4 h-4 rounded border-neutral-700 text-yellow-400 focus:ring-yellow-400 bg-neutral-900"
                    />
                    <span className="text-neutral-100">نمایش دکمه تماس</span>
                  </label>
                </div>
                <div>
                  <label htmlFor="contact-button-text" className="block text-sm text-neutral-400 mb-2">متن دکمه تماس</label>
                  <input
                    type="text"
                    id="contact-button-text"
                    value={headerData.contactButtonText}
                    onChange={(e) => setHeaderData((p) => ({ ...p, contactButtonText: e.target.value }))}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                  />
                </div>
              </div>
            </div>

            {/* Header Colors */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <h3 className="text-neutral-100 font-medium mb-4 flex items-center gap-2">
                <Palette className="text-yellow-400" size={20} />
                رنگ‌های هدر
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label htmlFor="header-background-color" className="block text-sm text-neutral-400 mb-2">رنگ پس‌زمینه</label>
                  <input
                    type="color"
                    id="header-background-color"
                    value={headerData.backgroundColor}
                    onChange={(e) => setHeaderData((p) => ({ ...p, backgroundColor: e.target.value }))}
                    className="w-full h-12 rounded-lg border border-neutral-700 bg-neutral-950 cursor-pointer"
                  />
                </div>
                <div>
                  <label htmlFor="header-text-color" className="block text-sm text-neutral-400 mb-2">رنگ متن</label>
                  <input
                    type="color"
                    id="header-text-color"
                    value={headerData.textColor}
                    onChange={(e) => setHeaderData((p) => ({ ...p, textColor: e.target.value }))}
                    className="w-full h-12 rounded-lg border border-neutral-700 bg-neutral-950 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Menu Links */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <h3 className="text-neutral-100 font-medium mb-4 flex items-center gap-2">
                <Menu className="text-yellow-400" size={20} />
                لینک‌های منو
              </h3>
              <div className="space-y-3">
                {headerData.menuLinks.map((link: MenuLink, idx: number) => (
                  <div key={idx} className="flex items-center gap-2 p-3 bg-neutral-950 rounded-lg border border-neutral-800">
                    <input
                      type="text"
                      aria-label="برچسب"
                      placeholder="برچسب"
                      value={link.label}
                      onChange={(e) => setHeaderData((p) => ({ ...p, menuLinks: p.menuLinks.map((l: MenuLink, i: number) => i === idx ? { ...l, label: e.target.value } : l) }))}
                      className="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100"
                    />
                    <input
                      type="text"
                      aria-label="لینک (مثال: /products)"
                      placeholder="لینک (مثال: /products)"
                      value={link.href}
                      onChange={(e) => setHeaderData((p) => ({ ...p, menuLinks: p.menuLinks.map((l: MenuLink, i: number) => i === idx ? { ...l, href: e.target.value } : l) }))}
                      className="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100"
                    />
                    <button
                      type="button"
                      onClick={() => setHeaderData((p) => ({ ...p, menuLinks: p.menuLinks.filter((_: MenuLink, i: number) => i !== idx) }))}
                      className="p-2 text-neutral-500 hover:text-red-400"
                      aria-label="حذف"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setHeaderData((p) => ({ ...p, menuLinks: [...p.menuLinks, { label: "", href: "" } ] }))}
                  className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:border-yellow-400 hover:text-yellow-400 transition-colors text-sm"
                >
                  <Plus size={16} className="inline-block ml-1" /> افزودن لینک
                </button>
              </div>
            </div>
          </div>
        );

      case "appearance.footer":
        return (
          <div className="space-y-6">
            {/* Footer Description */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <h3 className="text-neutral-100 font-medium mb-4 flex items-center gap-2">
                <Type className="text-yellow-400" size={20} />
                توضیحات و اطلاعات تماس
              </h3>
              <div className="space-y-4">
                <div>
                  <label htmlFor="footer-description" className="block text-sm text-neutral-400 mb-2">توضیحات زیر لوگوی فوتر</label>
                  <textarea
                    id="footer-description"
                    value={footerData.description}
                    onChange={(e) => setFooterData((p) => ({ ...p, description: e.target.value }))}
                    rows={3}
                    placeholder="موبوتک با هدف عرضه‌ی گوشی موبایل و لوازم جانبی اصل، با ضمانت اصالت و ارسال سریع به سراسر ایران..."
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                  />
                </div>
                <div>
                  <span className="block text-sm text-neutral-400 mb-2">شماره‌های تماس</span>
                  <PhoneListEditor
                    ariaLabel="شماره تلفن فوتر"
                    phones={footerPhones}
                    onChange={setFooterPhones}
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="contact-email" className="block text-sm text-neutral-400 mb-2">ایمیل</label>
                    <input
                      type="email"
                      id="contact-email"
                      value={footerData.contactEmail}
                      onChange={(e) => setFooterData((p) => ({ ...p, contactEmail: e.target.value }))}
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label htmlFor="contact-address" className="block text-sm text-neutral-400 mb-2">آدرس</label>
                    <input
                      type="text"
                      id="contact-address"
                      value={footerData.contactAddress}
                      onChange={(e) => setFooterData((p) => ({ ...p, contactAddress: e.target.value }))}
                      className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Social Links */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <h3 className="text-neutral-100 font-medium mb-4 flex items-center gap-2">
                <Link2 className="text-yellow-400" size={20} />
                شبکه‌های اجتماعی
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {SOCIAL_PLATFORMS.map(({ key, label }) => (
                  <div key={key} className="flex items-center gap-3 p-3 bg-neutral-950 rounded-lg border border-neutral-800">
                    <span className="w-24 text-sm text-neutral-400">{label}</span>
                    <input
                      type="url"
                      aria-label={`لینک پروفایل ${label}`}
                      placeholder="لینک پروفایل"
                      value={footerData.socialLinks[key as keyof typeof footerData.socialLinks]}
                      onChange={(e) => setFooterData((p) => ({ ...p, socialLinks: { ...p.socialLinks, [key]: e.target.value } }))}
                      className="flex-1 bg-neutral-900 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Copyright & Colors */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <h3 className="text-neutral-100 font-medium mb-4 flex items-center gap-2">
                <Palette className="text-yellow-400" size={20} />
                کپی‌رایت و رنگ‌ها
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label htmlFor="copyright-text" className="block text-sm text-neutral-400 mb-2">متن کپی‌رایت</label>
                  <input
                    type="text"
                    id="copyright-text"
                    value={footerData.copyrightText}
                    onChange={(e) => setFooterData((p) => ({ ...p, copyrightText: e.target.value }))}
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="footer-background-color" className="block text-sm text-neutral-400 mb-2">رنگ پس‌زمینه</label>
                    <input
                      type="color"
                      id="footer-background-color"
                      value={footerData.backgroundColor}
                      onChange={(e) => setFooterData((p) => ({ ...p, backgroundColor: e.target.value }))}
                      className="w-full h-12 rounded-lg border border-neutral-700 bg-neutral-950 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label htmlFor="footer-text-color" className="block text-sm text-neutral-400 mb-2">رنگ متن</label>
                    <input
                      type="color"
                      id="footer-text-color"
                      value={footerData.textColor}
                      onChange={(e) => setFooterData((p) => ({ ...p, textColor: e.target.value }))}
                      className="w-full h-12 rounded-lg border border-neutral-700 bg-neutral-950 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      case "appearance.banners":
        return (
          <div className="space-y-6">
            {/* Banner List */}
            <div className="bg-neutral-900 rounded-xl border border-neutral-800 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                <h3 className="text-neutral-100 font-medium flex items-center gap-2">
                  <Image className="text-yellow-400" size={20} aria-label="مدیریت بنرها" />
                  مدیریت بنرها
                </h3>
                <button
                  type="button"
                  onClick={() => openBannerModal()}
                  className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm flex items-center gap-2"
                >
                  <Plus size={16} /> بنر جدید
                </button>
              </div>

              {/* Filters */}
              <div className="flex flex-col sm:flex-row gap-3 mb-4">
                <div className="relative flex-1">
                  <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500" />
                  <input
                    type="search"
                    aria-label="جستجو در عنوان و توضیحات بنرها"
                    value={bannerSearch}
                    onChange={(e) => setBannerSearch(e.target.value)}
                    placeholder="جستجو در عنوان، توضیحات..."
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-9 pl-3 py-2 text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-yellow-400"
                  />
                </div>
                <select
                  aria-label="فیلتر وضعیت بنر"
                  value={bannerActiveFilter}
                  onChange={(e) => setBannerActiveFilter(e.target.value)}
                  className="bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
                >
                  <option value="">همه وضعیت‌ها</option>
                  <option value="true">فعال</option>
                  <option value="false">غیرفعال</option>
                </select>
              </div>

              {bannersLoading && !banners.length ? (
                <div className="py-10 text-center text-neutral-500 text-sm">در حال بارگذاری...</div>
              ) : banners.length === 0 && !bannersLoading ? (
                <EmptyState title="بنری یافت نشد" hint="اولین بنر را با دکمه «بنر جدید» اضافه کنید" />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="admin-scroll-table w-full text-right">
                      <thead>
                        <tr className="border-b border-neutral-800 text-neutral-400 text-sm">
                          <th className="py-3 px-4">تصویر</th>
                          <th className="py-3 px-4">عنوان</th>
                          <th className="py-3 px-4">لینک</th>
                          <th className="py-3 px-4">ترتیب</th>
                          <th className="py-3 px-4">وضعیت</th>
                          <th className="py-3 px-4">عملیات</th>
                        </tr>
                      </thead>
                      <tbody>
                        {banners.map((banner) => (
                          <tr key={banner.id} className="border-b border-neutral-800/50 hover:bg-neutral-800/30">
                            <td className="py-3 px-4">
                              <div className="flex gap-2">
                                {banner.desktopFileId && (
                                  <img src={mediaUrl(banner.desktopFileId as string)} alt="بنر دسکتاپ" className="h-12 w-16 object-cover rounded" />
                                )}
                                {banner.mobileFileId && (
                                  <img src={mediaUrl(banner.mobileFileId as string)} alt="بنر موبایل" className="h-12 w-16 object-cover rounded" />
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-neutral-100 font-medium">{banner.title}</td>
                            <td className="py-3 px-4 text-neutral-500 text-sm truncate max-w-xs">
                              {banner.link || "—"}
                            </td>
                            <td className="py-3 px-4 text-neutral-500">{toPersianDigits(banner.sortOrder)}</td>
                            <td className="py-3 px-4">
                              <button
                                onClick={() => toggleBanner(banner.id, !banner.isActive)}
                                className={`px-2 py-1 rounded text-xs font-medium ${banner.isActive ? "bg-green-900/30 text-green-400" : "bg-red-900/30 text-red-400"}`}
                              >
                                {banner.isActive ? "فعال" : "غیرفعال"}
                              </button>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <button
                                  onClick={() => openBannerModal(banner)}
                                  className="p-2 text-neutral-400 hover:text-yellow-400 transition-colors"
                                  aria-label="ویرایش"
                                >
                                  <Edit size={16} />
                                </button>
                                <button
                                  onClick={() => deleteBanner(banner.id)}
                                  className="p-2 text-neutral-400 hover:text-red-400 transition-colors"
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

                  <Pagination
                    page={bannerPage}
                    totalPages={bannerTotalPages}
                    onChange={setBannerPage}
                  />
                </>
              )}
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Sticky Top Bar — the <h1> is always rendered (also during loading,
          so the page always exposes exactly one heading like the other 17
          admin pages). */}
      <div className="sticky top-0 z-10 bg-neutral-950/80 backdrop-blur-sm border-b border-neutral-800 py-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <h1 className="text-2xl font-bold text-neutral-50">مدیریت ظاهر سایت</h1>
            {status?.hasUnpublishedChanges ? (
              <Badge className="bg-yellow-900/30 text-yellow-400 border-yellow-700/50">
                تغییرات منتشرنشده دارد
              </Badge>
            ) : (
              <Badge className="bg-green-900/30 text-green-400 border-green-700/50">
                منتشر شده
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={saveDraft}
              disabled={saving || loading || !isDraftDirty}
              title={isDraftDirty ? undefined : "تغییری برای ذخیره وجود ندارد"}
              className="px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-100 font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <Save size={16} /> ذخیره پیش‌نویس
            </button>
            <button
              onClick={() => handlePublish("discard")}
              disabled={publishing || !status?.hasUnpublishedChanges}
              className="px-4 py-2 rounded-lg border border-neutral-700 hover:border-neutral-600 text-neutral-300 font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <RotateCcw size={16} /> لغو پیش‌نویس
            </button>
            <button
              onClick={() => handlePublish("publish")}
              disabled={publishing || !status?.hasUnpublishedChanges}
              className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              <Send size={16} /> انتشار تغییرات
            </button>
          </div>
        </div>
      </div>

      {pageError && (
        <div className="p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
          {pageError}
        </div>
      )}

      {/* Section Tabs */}
      {loading ? (
        <div className="py-10 text-center text-neutral-500">
          در حال بارگذاری تنظیمات ظاهر...
        </div>
      ) : (
        <div className="bg-neutral-900 rounded-xl border border-neutral-800 overflow-hidden">
          <div className="border-b border-neutral-800 overflow-x-auto">
            <nav className="flex gap-1 px-2" role="tablist">
              {SECTIONS.map((section) => (
                <button
                  key={section.key}
                  role="tab"
                  aria-selected={activeSection === section.key}
                  onClick={() => setActiveSection(section.key)}
                  className={`px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap flex items-center gap-2 ${
                    activeSection === section.key
                      ? "border-yellow-400 text-yellow-400"
                      : "border-transparent text-neutral-400 hover:text-neutral-200"
                  }`}
                >
                  <section.icon className="w-4 h-4" />
                  {section.label}
                </button>
              ))}
            </nav>
          </div>
          <div className="p-6">
            {renderSectionContent()}
          </div>
        </div>
      )}

      {/* Media Picker Modal */}
      <MediaPickerModal
        open={mediaPickerOpen}
        onClose={() => setMediaPickerOpen(false)}
        onSelect={(assets) => {
          if (assets.length > 0) {
            if (activeMediaField) {
              const field = activeMediaField;
              if (field.startsWith("hero")) {
                setHomepageData((p) => ({ ...p, [field]: assets[0].fileId, [`${field}StorageProvider`]: assets[0].storageProvider }));
              } else if (field.startsWith("logo") || field.startsWith("favicon") || field.startsWith("mobileLogo")) {
                setGeneralData((p) => ({ ...p, [field]: assets[0].fileId, [`${field}StorageProvider`]: assets[0].storageProvider }));
              }
              setActiveMediaField(null);
            } else if (bannerActiveFilePicker) {
              // Don't assign the raw library file — route it through the
              // client-side cropper so the stored banner is exactly
              // 1600×540 (desktop) / 900×600 (mobile), compressed WebP.
              const cropField = bannerActiveFilePicker;
              setBannerActiveFilePicker(null);
              setBannerCrop({ field: cropField, src: mediaUrl(assets[0].fileId) });
            }
          }
        }}
        title="انتخاب تصویر"
      />

      {/* Banner Modal */}
      <Modal
        open={bannerModalOpen}
        onClose={() => setBannerModalOpen(false)}
        title={editingBanner ? "ویرایش بنر" : "بنر جدید"}
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setBannerModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 text-sm"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={submitBanner}
              disabled={bannerSubmitting}
              className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {bannerSubmitting ? "در حال ذخیره..." : (editingBanner ? "ذخیره تغییرات" : "ایجاد بنر")}
            </button>
          </>
        }
      >
        <form onSubmit={submitBanner} className="space-y-4">
          {bannerFormErrors._form && (
            <div className="p-3 rounded-lg bg-red-900/20 border border-red-800 text-red-400 text-sm">
              {bannerFormErrors._form}
            </div>
          )}
          <div>
            <label htmlFor="banner-title" className="block text-sm text-neutral-400 mb-2">عنوان بنر <span className="text-red-400">*</span></label>
            <input
              type="text"
              id="banner-title"
              value={bannerForm.title}
              onChange={(e) => setBannerForm((p) => ({ ...p, title: e.target.value }))}
              className={`w-full bg-neutral-950 border rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 ${bannerFormErrors.title ? "border-red-500" : "border-neutral-700"}`}
            />
            {bannerFormErrors.title && <p className="mt-1 text-sm text-red-400">{bannerFormErrors.title}</p>}
          </div>

          <div>
            <label htmlFor="banner-description" className="block text-sm text-neutral-400 mb-2">توضیحات</label>
            <textarea
              id="banner-description"
              value={bannerForm.description}
              onChange={(e) => setBannerForm((p) => ({ ...p, description: e.target.value }))}
              rows={3}
              className={`w-full bg-neutral-950 border rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 ${bannerFormErrors.description ? "border-red-500" : "border-neutral-700"}`}
            />
            {bannerFormErrors.description && <p className="mt-1 text-sm text-red-400">{bannerFormErrors.description}</p>}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="min-w-0 overflow-hidden">
              <label className="block text-sm text-neutral-400 mb-2">تصویر دسکتاپ</label>
              {bannerForm.desktopFileId ? (
                <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-2.5 flex items-center gap-3 overflow-hidden">
                  <img src={mediaUrl(bannerForm.desktopFileId as string)} alt="بنر دسکتاپ" className="h-12 w-16 shrink-0 rounded-lg object-cover" />
                  <span className="text-xs text-neutral-300 truncate">تصویر انتخاب شد</span>
                  <button
                    type="button"
                    onClick={() => { setBannerActiveFilePicker("desktop"); setMediaPickerOpen(true); }}
                    className="shrink-0 px-2.5 py-1 text-xs bg-neutral-800 border border-neutral-700 rounded text-neutral-300 hover:text-yellow-400 hover:border-yellow-400 transition-colors"
                  >
                    تغییر
                  </button>
                  <button
                    type="button"
                    onClick={() => setBannerForm((p) => ({ ...p, desktopFileId: null, desktopWidth: null, desktopHeight: null }))}
                    className="shrink-0 px-2.5 py-1 text-xs bg-neutral-800 border border-neutral-700 rounded text-neutral-300 hover:text-red-400 hover:border-red-400 transition-colors"
                    aria-label="حذف"
                  >
                    حذف
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => { setBannerActiveFilePicker("desktop"); setMediaPickerOpen(true); }}
                  className="w-full min-w-0 p-2.5 bg-neutral-950 border border-neutral-700 rounded-xl flex items-center justify-center gap-3 hover:border-yellow-400 transition-colors overflow-hidden"
                >
                  <span className="text-neutral-500 text-xs">انتخاب نشده</span>
                </button>
              )}
              {bannerFormErrors.desktopFileId && <p className="mt-1 text-sm text-red-400">{bannerFormErrors.desktopFileId}</p>}
            </div>

            <div className="min-w-0 overflow-hidden">
              <label className="block text-sm text-neutral-400 mb-2">تصویر موبایل</label>
              {bannerForm.mobileFileId ? (
                <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-2.5 flex items-center gap-3 overflow-hidden">
                  <img src={mediaUrl(bannerForm.mobileFileId as string)} alt="بنر موبایل" className="h-12 w-16 shrink-0 rounded-lg object-cover" />
                  <span className="text-xs text-neutral-300 truncate">تصویر انتخاب شد</span>
                  <button
                    type="button"
                    onClick={() => { setBannerActiveFilePicker("mobile"); setMediaPickerOpen(true); }}
                    className="shrink-0 px-2.5 py-1 text-xs bg-neutral-800 border border-neutral-700 rounded text-neutral-300 hover:text-yellow-400 hover:border-yellow-400 transition-colors"
                  >
                    تغییر
                  </button>
                  <button
                    type="button"
                    onClick={() => setBannerForm((p) => ({ ...p, mobileFileId: null, mobileWidth: null, mobileHeight: null }))}
                    className="shrink-0 px-2.5 py-1 text-xs bg-neutral-800 border border-neutral-700 rounded text-neutral-300 hover:text-red-400 hover:border-red-400 transition-colors"
                    aria-label="حذف"
                  >
                    حذف
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => { setBannerActiveFilePicker("mobile"); setMediaPickerOpen(true); }}
                  className="w-full min-w-0 p-2.5 bg-neutral-950 border border-neutral-700 rounded-xl flex items-center justify-center gap-3 hover:border-yellow-400 transition-colors overflow-hidden"
                >
                  <span className="text-neutral-500 text-xs">انتخاب نشده</span>
                </button>
              )}
              {bannerFormErrors.mobileFileId && <p className="mt-1 text-sm text-red-400">{bannerFormErrors.mobileFileId}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="banner-link" className="block text-sm text-neutral-400 mb-2">مقصد دکمه (لینک بنر)</label>
            <div className="space-y-3">
              <select
                id="banner-link-mode"
                value={bannerForm.linkMode}
                onChange={(e) => setBannerForm((p) => ({ ...p, linkMode: e.target.value as "preset" | "custom" }))}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              >
                <option value="preset">انتخاب از لیست صفحات سایت</option>
                <option value="custom">لینک دلخواه (دستی)</option>
              </select>
              {bannerForm.linkMode === "preset" && (
                <select
                  id="banner-preset-link"
                  value={bannerForm.presetLink}
                  onChange={(e) => setBannerForm((p) => ({ ...p, presetLink: e.target.value }))}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                >
                  <option value="/">صفحه اصلی</option>
                  <option value="/products">صفحه محصولات</option>
                  <option value="/blog">صفحه مقالات</option>
                  <option value="/faq">سؤالات متداول</option>
                  <option value="/contact">تماس با ما</option>
                </select>
              )}
              {bannerForm.linkMode === "custom" && (
                <div className="space-y-1">
                  <input
                    type="text"
                    id="banner-custom-link"
                    dir="ltr"
                    value={bannerForm.customLink}
                    onChange={(e) => setBannerForm((p) => ({ ...p, customLink: e.target.value }))}
                    placeholder="مثال: /faq#faq-1 یا /products یا https://..."
                    className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                  />
                  <p className="text-xs text-neutral-500">لینک داخلی (مثال: /faq#faq-1)، مسیر (مثال: /products) یا URL کامل (https://...)</p>
                </div>
              )}
            </div>
            {bannerFormErrors.link && <p className="mt-1 text-sm text-red-400">{bannerFormErrors.link}</p>}
          </div>

          {/* نمایش متن و دکمه روی تصویر بنر (Overlay) — پیش‌فرض خاموش تا بنرهای
              گرافیکی (متن داخل تصویر) بدون اسکریم و دکمه نمایش داده شوند. */}
          <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-3 space-y-3">
            <label htmlFor="banner-show-overlay" className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                id="banner-show-overlay"
                checked={bannerForm.showOverlay}
                onChange={(e) => setBannerForm((p) => ({ ...p, showOverlay: e.target.checked }))}
                className="w-4 h-4 rounded border-neutral-700 text-yellow-400 focus:ring-yellow-400 bg-neutral-900"
              />
              <span className="text-sm text-neutral-100">نمایش متن و دکمه روی تصویر بنر (Overlay)</span>
            </label>
            <p className="text-xs text-neutral-500 leading-5">
              برای بنرهای گرافیکی که متن خودشان داخل تصویر است، این گزینه را
              خاموش بگذارید تا بنر تمیز و بدون هیچ لایهٔ اضافه نمایش داده شود.
            </p>
            {bannerForm.showOverlay && (
              <div>
                <label htmlFor="banner-cta-text" className="block text-sm text-neutral-400 mb-2">متن دکمه روی تصویر (CTA)</label>
                <input
                  type="text"
                  id="banner-cta-text"
                  value={bannerForm.ctaText}
                  onChange={(e) => setBannerForm((p) => ({ ...p, ctaText: e.target.value }))}
                  placeholder="مشاهده محصولات"
                  maxLength={120}
                  className={`w-full bg-neutral-950 border rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 ${bannerFormErrors.ctaText ? "border-red-500" : "border-neutral-700"}`}
                />
                <p className="mt-1 text-xs text-neutral-500">دکمه فقط وقتی نمایش داده می‌شود که این متن و «مقصد دکمه» هر دو پر شده باشند.</p>
                {bannerFormErrors.ctaText && <p className="mt-1 text-sm text-red-400">{bannerFormErrors.ctaText}</p>}
              </div>
            )}
          </div>

          {/* نوار زیر تصویر بنر (Below-image bar) — همیشه قابل مشاهده، روی تصویر سایه نمی‌افکند */}
          <div className="rounded-xl border border-neutral-800 bg-neutral-950/60 p-3 space-y-3">
            <h4 className="text-sm font-medium text-neutral-300 flex items-center gap-2">
              <span className="w-1.5 h-5 bg-yellow-400 rounded-full" />
              نوار زیر تصویر (Caption & CTA)
            </h4>
            <p className="text-xs text-neutral-500 leading-5">
              این بخش زیر بنر نمایش داده می‌شود و هرگز روی تصویر سایه نمی‌افکند.
              متن بنر (Caption) و متن دکمه (Button Text) اختیاری هستند.
            </p>
            <div>
              <label htmlFor="banner-caption" className="block text-sm text-neutral-400 mb-2">متن بنر (Caption) — اختیاری</label>
              <input
                type="text"
                id="banner-caption"
                value={bannerForm.caption}
                onChange={(e) => setBannerForm((p) => ({ ...p, caption: e.target.value }))}
                placeholder="مثال: خرید اقساطی تا ۲۴ ماهه"
                maxLength={300}
                className={`w-full bg-neutral-950 border rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 ${bannerFormErrors.caption ? "border-red-500" : "border-neutral-700"}`}
              />
              {bannerFormErrors.caption && <p className="mt-1 text-sm text-red-400">{bannerFormErrors.caption}</p>}
            </div>
            <div>
              <label htmlFor="banner-button-text" className="block text-sm text-neutral-400 mb-2">متن دکمه زیر بنر — اختیاری</label>
              <input
                type="text"
                id="banner-button-text"
                value={bannerForm.buttonText}
                onChange={(e) => setBannerForm((p) => ({ ...p, buttonText: e.target.value }))}
                placeholder="مثال: شرایط خرید اقساطی"
                maxLength={120}
                className={`w-full bg-neutral-950 border rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 ${bannerFormErrors.buttonText ? "border-red-500" : "border-neutral-700"}`}
              />
              <p className="mt-1 text-xs text-neutral-500">دکمه فقط وقتی نمایش داده می‌شود که این متن و «مقصد دکمه» هر دو پر شده باشند.</p>
              {bannerFormErrors.buttonText && <p className="mt-1 text-sm text-red-400">{bannerFormErrors.buttonText}</p>}
            </div>
          </div>

          {/* بازه زمانی (startsAt/endsAt) حذف شد: نمایش بنر فقط با کلید «فعال» (isActive) کنترل می‌شود */}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="banner-sort-order" className="block text-sm text-neutral-400 mb-2">ترتیب نمایش</label>
              <input
                type="number"
                id="banner-sort-order"
                min="0"
                value={bannerForm.sortOrder}
                onChange={(e) => setBannerForm((p) => ({ ...p, sortOrder: parseInt(e.target.value) || 0 }))}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div className="flex items-center pt-6">
              <label htmlFor="banner-is-active" className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  id="banner-is-active"
                  checked={bannerForm.isActive}
                  onChange={(e) => setBannerForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="w-4 h-4 rounded border-neutral-700 text-yellow-400 focus:ring-yellow-400 bg-neutral-900"
                />
                <span className="text-neutral-100">فعال</span>
              </label>
            </div>
          </div>
        </form>
      </Modal>

      {/* Banner image crop & auto-resizer — opens right after the admin picks
          an image for `desktopFileId` / `mobileFileId`. `key` mounts a fresh
          session per (field, image) so zoom/pan always start reset. */}
      {bannerCrop && (
        <BannerCropModal
          key={`${bannerCrop.field}:${bannerCrop.src}`}
          src={bannerCrop.src}
          fileKey={bannerCrop.field}
          aspect={bannerCrop.field === "desktop" ? 1600 / 540 : 900 / 600}
          outputWidth={bannerCrop.field === "desktop" ? 1600 : 900}
          outputHeight={bannerCrop.field === "desktop" ? 540 : 600}
          label={bannerCrop.field === "desktop" ? "بنر دسکتاپ" : "بنر موبایل"}
          onClose={() => setBannerCrop(null)}
          onCropped={(asset) => {
            const isDesktop = bannerCrop.field === "desktop";
            setBannerForm((prev) => ({
              ...prev,
              [isDesktop ? "desktopFileId" : "mobileFileId"]: asset.fileId,
              // Exact intrinsic size of the exported artwork — the storefront
              // reserves this height before load (CLS 0) and never crops it.
              [isDesktop ? "desktopWidth" : "mobileWidth"]: asset.width,
              [isDesktop ? "desktopHeight" : "mobileHeight"]: asset.height,
              storageProvider: asset.storageProvider,
            }));
            setBannerCrop(null);
          }}
        />
      )}
    </div>
  );
}