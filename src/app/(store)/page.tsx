import { mediaUrl } from "@/lib/media";
/**
 * Dynamic Homepage — `/` (storefront route group)
 *
 * Matches the reference homepage rhythm, respecting `appearance.homepage`
 * section toggles/order when configured:
 *   1. Hero Slider
 *   2. Categories Strip
 *   3. Newest Products Carousel
 *   4. Popular Brands Grid
 *   5. Featured / Recommended Products Grid
 *   6. Quick consultation / buy card (WhatsApp + call)
 *   7. Latest Blog Articles
 *
 * All data fetched server-side from src/services/db/storefront.ts.
 * Empty database handled gracefully — never crashes next build.
 */
import {
  getStorefrontShellData,
  getHomepageData,
  type BannerDto,
  type NavCategoryDto,
  type BrandDto,
  type ProductCardDto,
} from "@/services/db/storefront";
import HeroSlider from "@/components/store/HeroSlider";
import ProductCard from "@/components/store/ProductCard";
import HorizontalSlider from "@/components/store/HorizontalSlider";
import JsonLd from "@/components/store/JsonLd";
import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { getGlobalSeo } from "@/services/db/seo";
import { parsePhoneNumbers } from "@/lib/contact-template";

/**
 * Homepage `<title>` guarantee (QA-FINAL: `title=""`).
 *
 * No DB field maps to a homepage title — `siteTitleTemplate` needs a page-name
 * `{title}` token that the homepage doesn't have — so the title is a hardcoded
 * Persian constant that can never be empty, even when the global SEO settings
 * row is missing, empty or partially filled. The description honours the SEO
 * `defaultMetaDescription` when it is a non-empty string and otherwise falls
 * back to the same constant (DB errors are swallowed, never crash the page).
 */
const FALLBACK_TITLE = "موبوتک | فروشگاه موبایل و لوازم جانبی";
const FALLBACK_DESCRIPTION = "فروشگاه موبایل، تبلت و لوازم جانبی موبوتک";

/**
 * Homepage freshness strategy.
 *
 * `/` is a data-driven page (banners, categories, products…). It is
 * prerendered statically, so it MUST NOT be allowed to go stale:
 *   - every banner mutation already calls `revalidatePath("/")`
 *     (create / update / toggle / reorder / delete), and
 *   - this time-based revalidation is the safety net for any mutation path
 *     that ever forgets to revalidate — the homepage can be at most
 *     60 seconds behind the database.
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  let description = FALLBACK_DESCRIPTION;
  try {
    const seo = await getGlobalSeo();
    const dbDescription =
      typeof seo.defaultMetaDescription === "string"
        ? seo.defaultMetaDescription.trim()
        : "";
    if (dbDescription) description = dbDescription;
  } catch {
    // Keep the hardcoded Persian fallback — metadata must never fail or go empty.
  }
  return { title: FALLBACK_TITLE, description, alternates: { canonical: "/" } };
}

interface HomepageSectionConfig {
  sectionVisibility?: Record<string, boolean>;
  productsPerSection?: number;
}

export default async function HomePage() {
  const [shell, homepage] = await Promise.all([
    getStorefrontShellData(),
    getHomepageData(),
  ]);

  const config = (shell.homepageConfig as HomepageSectionConfig) ?? {};
  const sectionVisibility = (config.sectionVisibility as Record<string, boolean>) ?? {};
  const productsPerSection = (config.productsPerSection as number) ?? 8;

  const sections = [
    { key: "hero", render: <HeroSection banners={homepage.banners} /> },
    { key: "specialCategories", render: <CategoriesSection categories={homepage.categories} /> },
    { key: "selectedBrands", render: <BrandsSection brands={homepage.brands} /> },
    { key: "newProducts", render: <ProductsSection title="جدیدترین محصولات" href="/products?sort=newest" products={homepage.newestProducts} /> },
    { key: "featuredProducts", render: <ProductsSection title="محصولات ویژه" href="/products?sort=featured" products={homepage.featuredProducts.slice(0, productsPerSection)} /> },
    { key: "recommendedProducts", render: <ProductsSection title="پیشنهاد ما" href="/products?sort=recommended" products={homepage.recommendedProducts.slice(0, productsPerSection)} /> },
    { key: "contactSection", render: <TrustStripSection footerContactPhone={shell.footerContactPhone} /> },
  ];

  const sameIds = (a: ProductCardDto[], b: ProductCardDto[]) =>
    a.length > 0 && a.length === b.length && a.every((p, i) => p.id === b[i]?.id);
  const orderedSections = sections.filter((s) => {
    if (sectionVisibility[s.key] === false) return false;
    // Never show the same products twice under two headings.
    if (s.key === "recommendedProducts" &&
        (sameIds(homepage.recommendedProducts, homepage.newestProducts) ||
         sameIds(homepage.recommendedProducts, homepage.featuredProducts))) return false;
    if (s.key === "featuredProducts" &&
        sameIds(homepage.featuredProducts, homepage.newestProducts)) return false;
    return true;
  });

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] text-neutral-50">
      {/* Organization / Store structured data for search engines */}
      <JsonLd
        type="Organization"
        data={{
          name: shell.siteName,
          description: shell.siteTagline,
          logoFileId: shell.logoFileId,
        }}
      />
      {/* Header / footer / bottom nav are rendered by `(store)/layout.tsx`. */}
      <main className="flex-1">
        <h1 className="sr-only">{shell.siteName} | فروشگاه موبایل و لوازم جانبی</h1>
        {orderedSections.map((section) => (
          <section key={section.key} className="my-8 md:my-12">
            {section.render}
          </section>
        ))}
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section components
// ---------------------------------------------------------------------------

function HeroSection({ banners }: { banners: BannerDto[] }) {
  return (
    <div className="relative w-full">
      <HeroSlider banners={banners} />
    </div>
  );
}

function CategoriesSection({ categories }: { categories: NavCategoryDto[] }) {
  const visible = categories.slice(0, 8);
  if (visible.length === 0) {
    return (
      <div id="categories" className="scroll-mt-24 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-neutral-100">دسته‌بندی‌ها</h2>
        </div>
        <div className="flex items-center justify-center py-16">
          <p className="text-neutral-400">دسته‌بندی ثبت نشده است.</p>
        </div>
      </div>
    );
  }

  return (
    <div id="categories" className="scroll-mt-24 px-4 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-neutral-100">دسته‌بندی‌ها</h2>
      </div>
      <HorizontalSlider
        id="slider-categories"
        itemClassName="basis-[62%] sm:basis-[40%] lg:basis-[23%]"
        items={visible.map((cat) => (
          <Link
            key={cat.id}
            href={`/category/${cat.slug}`}
            className="group flex flex-col overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/90 transition-colors hover:border-yellow-400/50"
          >
            <div className="relative w-full aspect-[16/10] overflow-hidden bg-black">
              {cat.imageFileId ? (
                <Image
                  src={mediaUrl(cat.imageFileId)}
                  alt={cat.name}
                  fill
                  sizes="(max-width: 639px) 62vw, (max-width: 1023px) 40vw, 280px"
                  quality={75}
                  loading="lazy"
                  className="object-contain transition-opacity duration-300 group-hover:opacity-90"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-neutral-400">
                  بدون تصویر
                </div>
              )}
            </div>
            <div className="px-3 py-2.5 text-center text-sm font-bold text-white truncate">
              {cat.name}
            </div>
          </Link>
        ))}
      />
    </div>
  );
}

function BrandsSection({ brands }: { brands: BrandDto[] }) {
  const visible = brands.slice(0, 8);
  if (visible.length === 0) {
    return (
      <div className="px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-neutral-100">محبوب‌ترین برندها</h2>
        </div>
        <div className="flex items-center justify-center py-16">
          <p className="text-neutral-400">برند ثبت نشده است.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-neutral-100">محبوب‌ترین برندها</h2>
      </div>
      <HorizontalSlider
        id="slider-brands"
        itemClassName="basis-[62%] sm:basis-[40%] lg:basis-[23%]"
        items={visible.map((brand) => (
          <Link
            key={brand.id}
            href={`/brand/${brand.slug}`}
            className="group flex flex-col overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/90 transition-colors hover:border-yellow-400/50"
          >
            <div className="relative w-full aspect-[16/10] overflow-hidden bg-black">
              {brand.logoFileId ? (
                <Image
                  src={mediaUrl(brand.logoFileId)}
                  alt={brand.name}
                  fill
                  sizes="(max-width: 639px) 62vw, (max-width: 1023px) 40vw, 280px"
                  quality={75}
                  loading="lazy"
                  className="object-contain transition-opacity duration-300"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-neutral-400">
                  {brand.name}
                </div>
              )}
            </div>
            <div className="px-3 py-2.5 text-center text-sm font-bold text-white truncate">
              {brand.name}
            </div>
          </Link>
        ))}
      />
    </div>
  );
}

function ProductsSection({
  title,
  href,
  products,
}: {
  title: string;
  href: string;
  products: ProductCardDto[];
}) {
  if (products.length === 0) return null;

  return (
    <div className="px-4 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-neutral-100">{title}</h2>
        </div>
        <Link
          href={href}
          className="inline-flex min-h-[44px] items-center px-1 text-sm text-yellow-400 hover:text-yellow-300 font-medium"
        >
          مشاهده همه
        </Link>
      </div>
      <HorizontalSlider
        id={`slider-products-${href.split("sort=")[1] ?? "all"}`}
        items={products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      />
    </div>
  );
}

function TrustStripSection({ footerContactPhone }: { footerContactPhone: string | null }) {
  const phone = parsePhoneNumbers(footerContactPhone)[0] ?? null;
  const digits = phone?.replace(/\D/g, "") ?? "";
  const waNumber = digits.startsWith("98")
    ? digits
    : digits.startsWith("0")
      ? `98${digits.slice(1)}`
      : digits
        ? `98${digits}`
        : "";
  const waText = encodeURIComponent("سلام، برای استعلام قیمت و موجودی محصول راهنمایی می‌خواستم.");

  return (
    <div className="px-4 pb-2 sm:px-6 lg:px-8">
      <div className="relative overflow-hidden rounded-3xl border border-yellow-400/25 bg-neutral-900 px-5 py-7 sm:px-8 sm:py-9 lg:px-12">
        <div className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-yellow-400/10 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <p className="mb-2 text-xs font-bold tracking-wide text-yellow-400">مشاوره و خرید سریع</p>
            <h2 className="text-xl font-extrabold leading-8 text-neutral-50 sm:text-2xl sm:leading-9">
              مدل مورد نظرتان را پیدا نکردید یا قیمت لحظه‌ای می‌خواهید؟
            </h2>
            <p className="mt-2 text-sm leading-7 text-neutral-300">
              قیمت روز و موجودی رنگ را همان لحظه استعلام بگیرید؛ برای خرید نقد و اقساط هم
              کارشناسان ما راهنمایی‌تان می‌کنند.
            </p>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-neutral-800 bg-neutral-950/60 px-3 py-1 text-xs text-neutral-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
              پاسخگویی همه‌روزه
            </p>
          </div>
          {phone && (
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row lg:flex-col xl:flex-row">
              <a
                href={`https://wa.me/${waNumber}?text=${waText}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-yellow-400 px-6 py-3.5 text-sm font-extrabold text-neutral-950 transition hover:bg-yellow-300"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22c5.46 0 9.9-4.45 9.9-9.91C21.94 6.45 17.5 2 12.04 2Zm0 18.13a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.24-8.23 4.54 0 8.23 3.7 8.23 8.23 0 4.55-3.69 8.24-8.23 8.24Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.4-.12-.56.13-.17.25-.64.8-.78.97-.14.16-.29.18-.54.06-.25-.13-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.51.11-.11.25-.29.37-.43.12-.15.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.56-1.35-.77-1.85-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.13.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.6.19 1.13.16 1.56.1.47-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.16-.48-.28Z" />
                </svg>
                استعلام در واتساپ
              </a>
              <a
                href={`tel:${phone}`}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-neutral-700 bg-neutral-950/60 px-6 py-3.5 text-sm font-bold text-neutral-50 transition hover:border-yellow-400/60 hover:text-yellow-300"
              >
                <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
                تماس مستقیم
                <span dir="ltr" className="text-neutral-400">{phone}</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
