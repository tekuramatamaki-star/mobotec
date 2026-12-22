/**
 * Public Catalog Listing — `/products`
 *
 * Full Persian filterable catalog:
 *   - Search bar (normalized Persian search across name / slug / SKU / tags)
 *   - Category filter (dropdown of active categories)
 *   - Brand filter (dropdown of active brands)
 *   - «فقط کالاهای موجود» toggle
 *   - Price range filter (Toman, min / max)
 *   - Sort dropdown (جدیدترین، ارزان‌ترین،گران‌ترین،پربازدیدترین)
 *   - Responsive product grid using ProductCard
 *   - Persian pagination + clean empty state
 *
 * All data fetched server-side from src/services/db/storefront-catalog.ts
 * and src/services/db/storefront.ts. The filter panel itself lives in the
 * client component `ProductsFilterForm` so submitted URLs never carry empty
 * query parameters (AGENTS.md: pages stay handler-free server components).
 */
import type { Metadata } from "next";
import Link from "next/link";

import {
  getPublicProducts,
  type PublicProductsFilters,
} from "@/services/db/storefront-catalog";
import {
  getActiveBrands,
  getNavCategories,
  type NavCategoryDto,
} from "@/services/db/storefront";
import { formatToman, toEnglishDigits, toPersianDigits } from "@/lib/persian";
import ProductCard from "@/components/store/ProductCard";
import BackButton from "@/components/store/BackButton";
import ProductsFilterForm from "@/components/store/ProductsFilterForm";

// Fresh data on every request: newly published products must appear on the
// storefront immediately (no static/prerendered staleness).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "محصولات | موبوتک",
  alternates: { canonical: "/products" },
  description:
    "خرید موبایل، تبلت و لوازم جانبی با بهترین قیمت در فروشگاه موبوتک؛ جستجو و فیلتر میان محصولات موجود.",
};

/** `inStockOnly` may arrive as `on` (native checkbox), `true` or `1`. */
function parseInStockOnly(value: string | undefined): boolean {
  if (!value) return false;
  return ["on", "true", "1"].includes(value.trim().toLowerCase());
}

/** Price URL params may contain Persian digits / separators — normalize first. */
function parsePrice(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const digits = toEnglishDigits(value).replace(/[,\s٬]/g, "");
  return /^\d+$/.test(digits) ? Number(digits) : undefined;
}

interface ProductsPageProps {
  searchParams: Promise<{
    q?: string;
    categorySlug?: string;
    /**
     * Alias for `categorySlug` — legacy drawer links use
     * `/products?category=<slug>`, which must filter exactly like the
     * `categorySlug` form used by the filter `<select>`.
     */
    category?: string;
    brandSlug?: string;
    inStockOnly?: string;
    minPrice?: string;
    maxPrice?: string;
    sort?: string;
    page?: string;
    pageSize?: string;
  }>;
}

export default async function ProductsPage({
  searchParams,
}: ProductsPageProps) {
  const params = await searchParams;

  const inStockOnly = parseInStockOnly(params.inStockOnly);

  const filters: PublicProductsFilters = {
    search: params.q ?? undefined,
    categorySlug: params.categorySlug ?? params.category ?? undefined,
    brandSlug: params.brandSlug ?? undefined,
    inStockOnly,
    minPrice: parsePrice(params.minPrice),
    maxPrice: parsePrice(params.maxPrice),
    sort: (params.sort ?? "newest") as PublicProductsFilters["sort"],
    page: params.page ?? "1",
    pageSize: params.pageSize ?? "24",
  };

  const [products, categories, brands] = await Promise.all([
    getPublicProducts(filters),
    getNavCategories(),
    getActiveBrands(),
  ]);

  const flatCategories: NavCategoryDto[] = [];
  function collectCats(cats: NavCategoryDto[]) {
    for (const c of cats) {
      flatCategories.push(c);
      collectCats(c.children);
    }
  }
  collectCats(categories);

  // Raw URL strings for the filter form (normalized digits on submit).
  const minPriceRaw = params.minPrice ?? "";
  const maxPriceRaw = params.maxPrice ?? "";
  const minPriceValue = parsePrice(minPriceRaw);
  const maxPriceValue = parsePrice(maxPriceRaw);
  const minPriceDisplay =
    minPriceValue != null ? formatToman(minPriceValue).replace(" تومان", "") : "";
  const maxPriceDisplay =
    maxPriceValue != null ? formatToman(maxPriceValue).replace(" تومان", "") : "";

  // Remount the client form whenever the URL filters change so its internal
  // state re-syncs with the server-rendered results.
  const filterKey = JSON.stringify({
    q: params.q ?? "",
    categorySlug: filters.categorySlug ?? "",
    brandSlug: filters.brandSlug ?? "",
    inStockOnly,
    minPrice: minPriceRaw,
    maxPrice: maxPriceRaw,
    sort: filters.sort,
  });

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] text-neutral-50">
      <header className="border-b border-neutral-800 bg-[#0A0A0A]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-neutral-50">کالاها و محصولات</h1>
            <p className="text-sm text-neutral-400 mt-1">
              جستجو و فیلتر‌سازی میان محصولات منتشر شده و موجود در انبار
            </p>
          </div>
          <BackButton />
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Filter bar (client component — builds a clean query string) */}
        <ProductsFilterForm
          key={filterKey}
          categories={flatCategories}
          brands={brands.map((b) => ({ id: b.id, name: b.name, slug: b.slug }))}
          values={{
            q: params.q ?? "",
            categorySlug: filters.categorySlug ?? "",
            brandSlug: filters.brandSlug ?? "",
            inStockOnly,
            minPrice: minPriceRaw,
            maxPrice: maxPriceRaw,
            sort: filters.sort ?? "newest",
          }}
          minPriceDisplay={minPriceDisplay}
          maxPriceDisplay={maxPriceDisplay}
        />

        {/* Results header — the count/heading only; the empty state below
            owns its own «محصولی یافت نشد» heading (no duplicate). */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-bold text-neutral-100">
              {products.total === 0
                ? "نتایج فیلترشده"
                : `${toPersianDigits(products.total)} محصول`}
            </h2>
            {filters.search && (
              <p className="text-sm text-neutral-400 mt-1">
                نتایج برای «{filters.search}»
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-neutral-500">
              نمایش {toPersianDigits(products.items.length)} از{" "}
              {toPersianDigits(products.total)}
            </span>
          </div>
        </div>

        {/* Product grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
          {products.items.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center py-20">
              <div className="w-16 h-16 rounded-full bg-neutral-800 flex items-center justify-center text-neutral-600 mb-4">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-neutral-100 mb-2">
                محصولی یافت نشد
              </h3>
              <p className="text-neutral-500 text-center max-w-md">
                محصولی با معیارهای انتخاب شده یافت نشد. لطفاً فیلترها را
                تغییر دهید.
              </p>
              <Link
                href="/products"
                className="mt-4 inline-flex px-5 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
              >
                پاک کردن فیلترها
              </Link>
            </div>
          ) : products.items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>

        {/* Pagination */}
        {products.totalPages > 1 && (
          <div className="mt-8 flex items-center justify-between gap-3">
            <div className="text-sm text-neutral-400">
              صفحه {toPersianDigits(products.page)} از{" "}
              {toPersianDigits(products.totalPages)}
            </div>
            <div className="flex gap-1">
              {products.page > 1 && (
                <Link
                  href={buildUrl({ ...filters, page: products.page - 1 })}
                  className="px-3 py-1.5 rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:bg-neutral-800 transition-colors"
                >
                  قبلی
                </Link>
              )}
              {Array.from(
                { length: products.totalPages },
                (_, i) => i + 1,
              ).map((p) => (
                <Link
                  key={p}
                  href={buildUrl({ ...filters, page: p })}
                  className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    p === products.page
                      ? "bg-yellow-400 text-neutral-950 font-bold"
                      : "text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800"
                  }`}
                >
                  {toPersianDigits(p)}
                </Link>
              ))}
              {products.page < products.totalPages && (
                <Link
                  href={buildUrl({ ...filters, page: products.page + 1 })}
                  className="px-3 py-1.5 rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:bg-neutral-800 transition-colors"
                >
                  بعدی
                </Link>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

/**
 * Pagination/clear links: drop empty values, `false` booleans (the old
 * `inStockOnly=false` bug) and default `sort`, so URLs stay clean.
 */
function buildUrl(next: Record<string, string | number | boolean | null | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined || value === null || value === "" || value === false) {
      continue;
    }
    if (key === "sort" && value === "newest") continue;
    if (typeof value === "number" && !Number.isFinite(value)) continue;
    params.set(key, String(value));
  }
  const query = params.toString();
  return query ? `/products?${query}` : "/products";
}
