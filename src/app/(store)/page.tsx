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
import { StoreHeader } from "@/components/store/StoreHeader";
import StoreFooter from "@/components/store/StoreFooter";
import MobileBottomNav from "@/components/store/MobileBottomNav";
import FloatingContactWidget from "@/components/store/FloatingContactWidget";
import HeroSlider from "@/components/store/HeroSlider";
import ProductCard from "@/components/store/ProductCard";
import JsonLd from "@/components/store/JsonLd";
import Link from "next/link";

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
    { key: "recommendedProducts", render: <ProductsSection title="پیشنهاد ما" href="/products?sort=recommended" products={homepage.newestProducts.slice(0, productsPerSection)} /> },
    { key: "contactSection", render: <TrustStripSection /> },
  ];

  const orderedSections = sections.filter((s) => sectionVisibility[s.key] !== false);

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
      <StoreHeader
        shell={shell}
        headerChannels={[]}
        navCategories={homepage.categories}
      />
      <main className="flex-1">
        {orderedSections.map((section) => (
          <section key={section.key} className="my-8 md:my-12">
            {section.render}
          </section>
        ))}
      </main>
      <StoreFooter
        shell={shell}
        footerChannels={[]}
      />
      <MobileBottomNav />
      <FloatingContactWidget channels={[]} />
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
  const visible = categories.slice(0, 7);
  if (visible.length === 0) {
    return (
      <div className="px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-neutral-100">دسته‌بندی‌ها</h2>
        </div>
        <div className="flex items-center justify-center py-16">
          <p className="text-neutral-500">دسته‌بندی ثبت نشده است.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-neutral-100">دسته‌بندی‌ها</h2>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-7 gap-3 md:gap-4">
        {visible.map((cat) => (
          <Link
            key={cat.id}
            href={`/category/${cat.slug}`}
            className="flex flex-col items-center gap-2 p-3 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-yellow-400/50 hover:bg-neutral-850 transition-colors"
          >
            {cat.imageFileId ? (
              <img
                src={`/api/media/${cat.imageFileId}`}
                alt={cat.name}
                className="w-12 h-12 object-contain rounded-lg"
              />
            ) : (
              <div className="w-12 h-12 rounded-lg bg-neutral-800 flex items-center justify-center text-neutral-600">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
            )}
            <span className="text-xs font-medium text-neutral-300 leading-tight text-center">
              {cat.name}
            </span>
          </Link>
        ))}
      </div>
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
          <p className="text-neutral-500">برند ثبت نشده است.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-neutral-100">محبوب‌ترین برندها</h2>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 md:gap-4">
        {visible.map((brand) => (
          <Link
            key={brand.id}
            href={`/brand/${brand.slug}`}
            className="flex flex-col items-center gap-2 p-3 rounded-2xl bg-neutral-900 border border-neutral-800 hover:border-yellow-400/50 hover:bg-neutral-850 transition-colors grayscale hover:grayscale-0"
          >
            {brand.logoFileId ? (
              <img
                src={`/api/media/${brand.logoFileId}`}
                alt={brand.name}
                className="w-24 h-12 object-contain"
              />
            ) : (
              <div className="w-24 h-12 rounded-lg bg-neutral-800 flex items-center justify-center text-neutral-600 text-xs">
                {brand.name}
              </div>
            )}
            <span className="text-xs font-medium text-neutral-300 leading-tight text-center">
              {brand.name}
            </span>
          </Link>
        ))}
      </div>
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
        <Link href={href} className="text-sm text-yellow-400 hover:text-yellow-300 font-medium">
          مشاهده همه
        </Link>
      </div>
      <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-hide sm:flex-nowrap md:flex-wrap">
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </div>
  );
}

function TrustStripSection() {
  const trustItems = [
    {
      icon: (
        <svg className="w-6 h-6 text-[#facc15]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path d="M20 6L9 17l-5-5" />
        </svg>
      ),
      title: "ضمانت اصالت کالا",
      desc: "همه‌ی محصولات اورجینال",
    },
    {
      icon: (
        <svg className="w-6 h-6 text-[#facc15]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path d="M17.817 13.547l1.815 4.537a.5.5 0 0 1-.635.56l-2.318-.58a.5.5 0 0 0-.5-.09L9 16l-3.571-.893a.5.5 0 0 1-.5-.893l3.428-3.714a.5.5 0 0 1 .714 0l2.321 2.143a.5.5 0 0 0 .699.09l3.857-.964a.5.5 0 0 1 .635.56M4 15v-2c0-.55.45-1 1-1h9c.55 0 1 .45 1 1v2m-8.5-1h9c.55 0 1-.45 1-1v-4c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v4c0 .55.45 1 1 1Z" />
        </svg>
      ),
      title: "ارسال سریع",
      desc: "ارسال به سراسر کشور",
    },
    {
      icon: (
        <svg className="w-6 h-6 text-[#facc15]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path d="M21 11.5a8.38 8.38 0 0 1-.993 8.3l-4.76 4.76a2 2 0 0 1-2.828 0l-4.244-4.244a8 8 0 1 1 11.314 0z" />
          <path d="M18.5 4.5a2.5 2.5 0 1 0 0 5" />
        </svg>
      ),
      title: "مشاوره تخصصی خرید",
      desc: "راهنمایی پیش از انتخاب",
    },
    {
      icon: (
        <svg className="w-6 h-6 text-[#facc15]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path d="M4 4v5h.582m15.356 2A8.001 8.001 0 0 0 4.582 9m0 0h.582m4.243 4.243L8.6 8.6m0 0L4 16m0 0h5.582m15.356 2A8.001 8.001 0 0 0 12 20.582m0 0h.582m4.243 4.243L13.4 13.4m0 0L10 16m0 0h5.582m15.356 2A8.001 8.001 0 0 0 20.582 13m0 0h.582m4.243 4.243L18.6 18.6m0 0L14 22m0 0h5.582m15.356 2A8.001 8.001 0 0 0 22 16" />
        </svg>
      ),
      title: "۷ روز ضمانت بازگشت",
      desc: "بازگشت آسان کالا",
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
              <p className="text-xs text-neutral-500">{item.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

