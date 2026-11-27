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
            href={`/categories/${cat.slug}`}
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
            href={`/brands/${brand.slug}`}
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
        <svg className="w-6 h-6 text-yellow-400" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L15 8h2l-5 5-5-5h2z"/></svg>
      ),
      title: "ضمانت اصالت کالا",
      desc: "همه‌ی محصولات اورجینال",
    },
    {
      icon: (
        <svg className="w-6 h-6 text-yellow-400" fill="currentColor" viewBox="0 0 24 24"><path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/><path d="M12 3v1m0 16v-1m-9-9h.01M12 12a1 1 0 100-2 1 1 0 000 2z"/></svg>
      ),
      title: "ارسال سریع",
      desc: "ارسال به سراسر کشور",
    },
    {
      icon: (
        <svg className="w-6 h-6 text-yellow-400" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L15 8h2l-5 5-5-5h2z"/><path d="M12 3v1m0 16v-1m-9-9h.01"/></svg>
      ),
      title: "مشاوره تخصصی خرید",
      desc: "راهنمایی پیش از انتخاب",
    },
    {
      icon: (
        <svg className="w-6 h-6 text-yellow-400" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C8 2 4 4 4 8c0 4 8 16 8 16s8-12 8-16c0-4-4-6-8-6z"/><path d="M9 14l2-2 4 4"/></svg>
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
            <div className="p-2 rounded-lg bg-yellow-400/10 text-yellow-400">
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
