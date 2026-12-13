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
 * and src/services/db/storefront.ts.
 */
import {
  getPublicProducts,
  type PublicProductsFilters,
} from "@/services/db/storefront-catalog";
import {
  getActiveBrands,
  getNavCategories,
  type NavCategoryDto,
} from "@/services/db/storefront";
import { formatToman, toPersianDigits } from "@/lib/persian";
import ProductCard from "@/components/store/ProductCard";
import BackButton from "@/components/store/BackButton";
import Link from "next/link";

// Fresh data on every request: newly published products must appear on the
// storefront immediately (no static/prerendered staleness).
export const dynamic = "force-dynamic";

const SORTS: { value: PublicProductsFilters["sort"]; label: string }[] = [
  { value: "newest", label: "جدیدترین" },
  { value: "price_asc", label: "ارزان‌ترین" },
  { value: "price_desc", label: "گران‌ترین" },
  { value: "popular", label: "پربازدیدترین" },
] as const;

interface ProductsPageProps {
  searchParams: Promise<{
    q?: string;
    categorySlug?: string;
    /**
     * Alias for `categorySlug` — the mobile drawer links categories to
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

  const filters: PublicProductsFilters = {
    search: params.q ?? undefined,
    categorySlug: params.categorySlug ?? params.category ?? undefined,
    brandSlug: params.brandSlug ?? undefined,
    inStockOnly: params.inStockOnly === "true",
    minPrice: params.minPrice ? Number(params.minPrice) : undefined,
    maxPrice: params.maxPrice ? Number(params.maxPrice) : undefined,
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

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] text-neutral-50">
      <header className="sticky top-0 z-40 border-b border-neutral-800 bg-[#0A0A0A]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-neutral-50">کالاها و محصولات</h1>
            <p className="text-sm text-neutral-400 mt-1">
              جستجو و فیلتر‌سازی میان محصولات منتشرشده و موجود در انبار
            </p>
          </div>
          <BackButton />
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Filter bar */}
        <form
          action=""
          method="get"
          key={JSON.stringify(filters)}
          className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 sm:p-6 mb-8"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="col-span-2 lg:col-span-2">
              <label
                htmlFor="products-search"
                className="block text-sm text-neutral-400 mb-1.5"
              >
                جستجو در محصولات
              </label>
              <div className="relative">
                <input
                  id="products-search"
                  type="search"
                  name="q"
                  defaultValue={filters.search ?? ""}
                  placeholder="نام محصول، برند، کد کالا..."
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-10 pl-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
                />
                {filters.search && (
                  <Link
                    href={buildUrl({ ...filters, q: undefined })}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-300"
                    title="پاک کردن جستجو"
                  >
                    ×
                  </Link>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="products-category"
                className="block text-sm text-neutral-400 mb-1.5"
              >
                دسته‌بندی
              </label>
              <select
                id="products-category"
                name="categorySlug"
                defaultValue={filters.categorySlug ?? ""}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-3 pl-3 py-2.5 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
              >
                <option value="">همه دسته‌بندی‌ها</option>
                {flatCategories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="products-brand"
                className="block text-sm text-neutral-400 mb-1.5"
              >
                برند
              </label>
              <select
                id="products-brand"
                name="brandSlug"
                defaultValue={filters.brandSlug ?? ""}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-3 pl-3 py-2.5 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
              >
                <option value="">همه برندها</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <label
                className="flex items-center gap-2 cursor-pointer"
              >
                <input
                  id="products-in-stock-only"
                  type="checkbox"
                  name="inStockOnly"
                  defaultChecked={filters.inStockOnly === true}
                  className="w-4 h-4 rounded bg-neutral-900 border-neutral-600 text-yellow-400 focus:ring-yellow-500"
                />
                <span className="text-sm text-neutral-300">فقط کالاهای موجود</span>
              </label>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label
                htmlFor="products-min-price"
                className="block text-sm text-neutral-400 mb-1.5"
              >
                حداقل قیمت (تومان)
              </label>
              <input
                id="products-min-price"
                type="text"
                name="minPrice"
                defaultValue={
                  filters.minPrice != null
                    ? formatToman(filters.minPrice).replace(" تومان", "")
                    : ""
                }
                placeholder="۰"
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-3 pl-3 py-2.5 text-sm text-neutral-200 dir-ltr focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label
                htmlFor="products-max-price"
                className="block text-sm text-neutral-400 mb-1.5"
              >
                حداکثر قیمت (تومان)
              </label>
              <input
                id="products-max-price"
                type="text"
                name="maxPrice"
                defaultValue={
                  filters.maxPrice != null
                    ? formatToman(filters.maxPrice).replace(" تومان", "")
                    : ""
                }
                placeholder="۰"
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-3 pl-3 py-2.5 text-sm text-neutral-200 dir-ltr focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div className="flex items-end">
              <select
                id="products-sort"
                aria-label="مرتب‌سازی محصولات"
                name="sort"
                defaultValue={filters.sort}
                className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-3 pl-3 py-2.5 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full py-2.5 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
              >
                اعمال فیلترها
              </button>
            </div>
          </div>
        </form>

        {/* Results header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-bold text-neutral-100">
              {products.total === 0
                ? "محصولی یافت نشد"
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

function buildUrl(next: Record<string, string | number | boolean | null | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  return `/products?${params.toString()}`;
}
