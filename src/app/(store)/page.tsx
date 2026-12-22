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
 *   6. 4-Item Trust/Benefits Strip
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
  return { title: FALLBACK_TITLE, description };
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
    { key: "contactSection", render: <TrustStripSection /> },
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
      <div className="px-4 sm:px-6 lg:px-8">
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
    <div className="px-4 sm:px-6 lg:px-8">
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
                  src={`/api/media/${cat.imageFileId}`}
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
                  src={`/api/media/${brand.logoFileId}`}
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

function TrustStripSection() {
  const trustItems = [
    {
      icon: (
        <svg className="h-6 w-6 text-[#FACC15]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      ),
      title: "ضمانت اصالت کالا",
      desc: "همه‌ی محصولات اورجینال",
    },
    {
      icon: (
        <svg className="h-6 w-6 text-[#FACC15]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
          <path d="M15 18H9" />
          <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
          <circle cx="17" cy="18" r="2" />
          <circle cx="7" cy="18" r="2" />
        </svg>
      ),
      title: "ارسال سریع",
      desc: "ارسال به سراسر کشور",
    },
    {
      icon: (
        <svg className="h-6 w-6 text-[#FACC15]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Zm0 0a9 9 0 1 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z" />
          <path d="M21 16v2a4 4 0 0 1-4 4h-5" />
        </svg>
      ),
      title: "مشاوره تخصصی خرید",
      desc: "راهنمایی پیش از انتخاب",
    },
    {
      icon: (
        <svg className="h-6 w-6 text-[#FACC15]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />
        </svg>
      ),
      title: "استعلام قیمت لحظه‌ای",
      desc: "به‌روزترین قیمت و موجودی بازار",
    },
  ];

  return (
    <div className="px-4 sm:px-6 lg:px-8">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 md:gap-6">
        {trustItems.map((item, idx) => (
          <div key={idx} className="flex items-center gap-3 p-4 rounded-xl bg-neutral-900 border border-neutral-800">
            <div className="p-2 rounded-lg bg-[#facc15]/10 text-[#facc15]">
              {item.icon}
            </div>
            <div>
              <p className="text-sm font-medium text-neutral-200">{item.title}</p>
              <p className="text-xs text-neutral-400">{item.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

