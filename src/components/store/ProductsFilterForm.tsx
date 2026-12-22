"use client";

/**
 * ProductsFilterForm — the `/products` filter panel.
 *
 * Native GET forms submit EVERY named field (including empty ones), which
 * produced URLs like `/products?q=&categorySlug=&inStockOnly=false&…`.
 * This client component builds the query string itself so:
 *   - empty values are omitted entirely,
 *   - `inStockOnly` only appears when the checkbox is checked (`on`),
 *   - Persian/Arabic digits and thousands separators in the price inputs are
 *     normalized to plain ASCII digits before hitting the URL,
 *   - `sort` is omitted when it equals the server default (`newest`).
 *
 * The server page stays a pure server component (no event handlers) and
 * remounts this form via `key` whenever the URL filters change.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";

import { toEnglishDigits, toPersianDigits } from "@/lib/persian";

export interface ProductsFilterValues {
  q: string;
  categorySlug: string;
  brandSlug: string;
  inStockOnly: boolean;
  /** Raw min/max price strings exactly as they appear in the URL. */
  minPrice: string;
  maxPrice: string;
  sort: string;
}

interface ProductsFilterFormProps {
  categories: Array<{ id: string; name: string; slug: string }>;
  brands: Array<{ id: string; name: string; slug: string }>;
  values: ProductsFilterValues;
  /** Display-formatted price placeholders (Persian digits + separators). */
  minPriceDisplay: string;
  maxPriceDisplay: string;
}

const SORTS: { value: string; label: string }[] = [
  { value: "newest", label: "جدیدترین" },
  { value: "price_asc", label: "ارزان‌ترین" },
  { value: "price_desc", label: "گران‌ترین" },
  { value: "popular", label: "پربازدیدترین" },
];

/** `۱٬۲۰۰` / `1,200` / `۱۲۰۰` → `1200` (empty string when unparseable). */
function normalizePrice(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/[,\s٬]/g, "");
  return /^\d+$/.test(digits) ? digits : "";
}

/** Live display formatting while typing: `1200000` → `۱٬۲۰۰٬۰۰۰`. */
function formatPriceInput(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return "";
  return toPersianDigits(digits.replace(/\B(?=(\d{3})+(?!\d))/g, "٬"));
}

export default function ProductsFilterForm({
  categories,
  brands,
  values,
  minPriceDisplay,
  maxPriceDisplay,
}: ProductsFilterFormProps) {
  const router = useRouter();
  const [q, setQ] = useState(values.q);
  const [categorySlug, setCategorySlug] = useState(values.categorySlug);
  const [brandSlug, setBrandSlug] = useState(values.brandSlug);
  const [inStockOnly, setInStockOnly] = useState(values.inStockOnly);
  const [minPrice, setMinPrice] = useState(minPriceDisplay);
  const [maxPrice, setMaxPrice] = useState(maxPriceDisplay);
  const [sort, setSort] = useState(values.sort);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    const params = new URLSearchParams();
    const trimmedQ = q.trim();
    if (trimmedQ) params.set("q", trimmedQ);
    if (categorySlug) params.set("categorySlug", categorySlug);
    if (brandSlug) params.set("brandSlug", brandSlug);
    if (inStockOnly) params.set("inStockOnly", "on");
    const min = normalizePrice(minPrice);
    if (min) params.set("minPrice", min);
    const max = normalizePrice(maxPrice);
    if (max) params.set("maxPrice", max);
    if (sort && sort !== "newest") params.set("sort", sort);
    // Always start from page 1 when filters change.
    const query = params.toString();
    router.push(query ? `/products?${query}` : "/products");
  };

  const handleClearSearch = () => {
    setQ("");
    const params = new URLSearchParams();
    if (categorySlug) params.set("categorySlug", categorySlug);
    if (brandSlug) params.set("brandSlug", brandSlug);
    if (inStockOnly) params.set("inStockOnly", "on");
    const min = normalizePrice(minPrice);
    if (min) params.set("minPrice", min);
    const max = normalizePrice(maxPrice);
    if (max) params.set("maxPrice", max);
    if (sort && sort !== "newest") params.set("sort", sort);
    const query = params.toString();
    router.push(query ? `/products?${query}` : "/products");
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 sm:p-6 mb-8"
    >
      <button
        type="button"
        onClick={() => setMobileOpen((o) => !o)}
        aria-expanded={mobileOpen}
        className="sm:hidden flex w-full min-h-[44px] items-center justify-between text-sm font-semibold text-neutral-100"
      >
        جستجو و فیلترها
        <span aria-hidden="true">{mobileOpen ? "▴" : "▾"}</span>
      </button>
      <div className={`${mobileOpen ? "block" : "hidden"} sm:block`}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4 sm:mt-0">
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
              value={q}
              onChange={(event) => setQ(event.target.value)}
              placeholder="نام محصول، برند، کد کالا..."
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-10 pl-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
            />
            {q && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-300"
                title="پاک کردن جستجو"
                aria-label="پاک کردن جستجو"
              >
                ×
              </button>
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
            value={categorySlug}
            onChange={(event) => setCategorySlug(event.target.value)}
            className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-3 pl-3 py-2.5 text-sm text-neutral-200 focus:outline-none focus:border-yellow-400"
          >
            <option value="">همه دسته‌بندی‌ها</option>
            {categories.map((cat) => (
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
            value={brandSlug}
            onChange={(event) => setBrandSlug(event.target.value)}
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
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              id="products-in-stock-only"
              type="checkbox"
              checked={inStockOnly}
              onChange={(event) => setInStockOnly(event.target.checked)}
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
            inputMode="numeric"
            value={minPrice}
            onChange={(event) => setMinPrice(formatPriceInput(event.target.value))}
            placeholder="مثلاً ۱٬۰۰۰٬۰۰۰ تومان"
            className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-3 pl-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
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
            inputMode="numeric"
            value={maxPrice}
            onChange={(event) => setMaxPrice(formatPriceInput(event.target.value))}
            placeholder="مثلاً ۱٬۰۰۰٬۰۰۰ تومان"
            className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-3 pl-3 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
          />
        </div>
        <div>
          <label htmlFor="products-sort" className="block text-sm text-neutral-400 mb-1.5">
            مرتب‌سازی
          </label>
          <select
            id="products-sort"
            aria-label="مرتب‌سازی محصولات"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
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
      </div>
    </form>
  );
}
