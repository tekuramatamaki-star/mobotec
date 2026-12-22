/**
 * Category Page — `/category/[slug]`
 *
 * Category header with breadcrumb, sub-category chips (if any), and a
 * filtered product grid using ProductCard.
 *
 * All data fetched server-side from src/services/db/storefront-catalog.ts.
 */
import {
  getPublicCategoryBySlug,
  getPublicProducts,
  type PublicProductsFilters,
} from "@/services/db/storefront-catalog";
import { getActiveBrands } from "@/services/db/storefront";
import { formatToman, toEnglishDigits, toPersianDigits } from "@/lib/persian";
import ProductsFilterForm from "@/components/store/ProductsFilterForm";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import ProductCard from "@/components/store/ProductCard";
import BackButton from "@/components/store/BackButton";
import { brandTitle } from "@/lib/seo";
import Link from "next/link";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    q?: string;
    brandSlug?: string;
    inStockOnly?: string;
    minPrice?: string;
    maxPrice?: string;
    sort?: string;
    page?: string;
  }>;
}

function parseInStockOnly(value: string | undefined): boolean {
  if (!value) return false;
  return ["on", "true", "1"].includes(value.trim().toLowerCase());
}

function parsePrice(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const digits = toEnglishDigits(value).replace(/[,\s٬]/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : undefined;
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = await getPublicCategoryBySlug(slug);

  if (!category) {
    return {
      title: "دسته‌بندی یافت نشد | موبوتک",
      description: "دسته‌بندی مورد نظر یافت نشد.",
    };
  }

  return {
    title: brandTitle(`خرید ${category.name}`),
    alternates: { canonical: `/category/${slug}` },
    description:
      category.description ||
      `خرید ${category.name} با بهترین قیمت و ارسال سریع از فروشگاه موبوتک.`,
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: CategoryPageProps) {
  const { slug } = await params;
  const sp = await searchParams;
  const inStockOnly = parseInStockOnly(sp.inStockOnly);
  const sort = (sp.sort ?? "newest") as PublicProductsFilters["sort"];
  const minPriceValue = parsePrice(sp.minPrice);
  const maxPriceValue = parsePrice(sp.maxPrice);

  const [category, products, brands] = await Promise.all([
    getPublicCategoryBySlug(slug),
    getPublicProducts({
      search: sp.q ?? undefined,
      categorySlug: slug,
      brandSlug: sp.brandSlug ?? undefined,
      inStockOnly,
      minPrice: minPriceValue,
      maxPrice: maxPriceValue,
      page: sp.page ?? "1",
      pageSize: "48",
      sort,
    }),
    getActiveBrands(),
  ]);

  if (!category) notFound();

  const hasFilters = Boolean(
    sp.q || sp.brandSlug || inStockOnly || sp.minPrice || sp.maxPrice,
  );
  const filterKey = JSON.stringify({ slug, ...sp });

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] text-neutral-50">
      <header className="border-b border-neutral-800 bg-[#0A0A0A]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <nav className="flex items-center gap-1 mb-4 text-sm text-neutral-500" aria-label="مسیر جاری">
              <Link
                href="/"
                className="text-neutral-400 hover:text-yellow-400 transition-colors"
              >
                خانه
              </Link>
              <span className="text-neutral-700">/</span>
              <Link
                href="/products"
                className="text-neutral-400 hover:text-yellow-400 transition-colors"
              >
                محصولات
              </Link>
              <span className="text-neutral-700">/</span>
              <span className="text-neutral-100 font-medium">{category.name}</span>
            </nav>
            <h1 className="text-2xl font-bold text-neutral-50">{category.name}</h1>
            {category.description && (
              <p className="text-sm text-neutral-400 mt-1">
                {category.description}
              </p>
            )}
          </div>
          <BackButton />
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Sub-category chips */}
        {category.children.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-6">
            {category.children.map((child) => (
              <Link
                key={child.id}
                href={`/category/${child.slug}`}
                className="px-3 py-1.5 rounded-lg border border-neutral-700 bg-neutral-900 text-sm text-neutral-300 hover:border-yellow-400 hover:text-yellow-400 hover:bg-yellow-400/10 transition-colors"
              >
                {child.name}
              </Link>
            ))}
          </div>
        )}

        {/* Model 1 slim toolbar + drawer (category fixed by URL) */}
        <ProductsFilterForm
          key={filterKey}
          basePath={`/category/${slug}`}
          hideCategory
          categories={[]}
          brands={brands.map((b) => ({ id: b.id, name: b.name, slug: b.slug }))}
          values={{
            q: sp.q ?? "",
            categorySlug: slug,
            brandSlug: sp.brandSlug ?? "",
            inStockOnly,
            minPrice: sp.minPrice ?? "",
            maxPrice: sp.maxPrice ?? "",
            sort: sort ?? "newest",
          }}
          minPriceDisplay={
            minPriceValue != null
              ? formatToman(minPriceValue).replace(" تومان", "")
              : ""
          }
          maxPriceDisplay={
            maxPriceValue != null
              ? formatToman(maxPriceValue).replace(" تومان", "")
              : ""
          }
          total={products.total}
          shown={products.items.length}
        />

        <h2 className="text-lg font-bold text-neutral-100 mb-6">
          {products.total === 0
            ? "نتایج فیلترشده"
            : `${toPersianDigits(products.total)} محصول`}
        </h2>

        {/* Product grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4 lg:gap-5">
          {products.items.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center py-20">
              <div className="w-16 h-16 rounded-full bg-neutral-800 flex items-center justify-center text-neutral-600 mb-4">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2-2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-neutral-100 mb-2">
                محصولی یافت نشد
              </h3>
              <p className="text-neutral-500 text-center max-w-md">
                {hasFilters
                  ? "محصولی با معیارهای انتخاب شده یافت نشد. لطفاً فیلترها را تغییر دهید."
                  : "این دسته‌بندی در حال حاضر محصول فعالی ندارد."}
              </p>
              <Link
                href={hasFilters ? `/category/${slug}` : "/products"}
                className="mt-4 inline-flex px-5 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
              >
                {hasFilters ? "پاک کردن فیلترها" : "مشاهده همه محصولات"}
              </Link>
            </div>
          ) : products.items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </main>
    </div>
  );
}
