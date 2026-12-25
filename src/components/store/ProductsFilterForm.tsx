"use client";

/**
 * ProductsFilterForm — Model 1 filter UI for `/products`,
 * `/category/[slug]` (hideCategory) and `/brand/[slug]` (hideBrand)
 * (slim toolbar + filter drawer, Gemini-approved).
 *
 * The old big filter box (with its duplicate search field — global search
 * already lives in the header) is replaced by:
 *   - a slim toolbar: «فیلترها» button with a yellow active-count badge,
 *     an instant «فقط موجود» toggle, the result count (desktop) and an
 *     instant sort select;
 *   - active-filter chips with instant × removal + «پاک‌کردن همه»;
 *   - a filter drawer (right side on desktop, bottom sheet on mobile)
 *     holding category/brand pills, price presets + manual min/max and
 *     the in-stock toggle, edited as draft state and applied from the
 *     sticky footer.
 *
 * URL contract is unchanged: `q`, `categorySlug`, `brandSlug`,
 * `inStockOnly=on`, `minPrice`, `maxPrice`, `sort` (omitted when default);
 * empty values are omitted, prices are normalized to ASCII digits, and
 * every change resets pagination to page 1 via `router.push(..., {
 * scroll: false })`. The server page remounts this component via `key`
 * whenever the URL filters change, so props are always the source of truth.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, SlidersHorizontal, X } from "lucide-react";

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
  /** Display-formatted price values (Persian digits + separators). */
  minPriceDisplay: string;
  maxPriceDisplay: string;
  /** Total matching products / currently shown count (toolbar, desktop). */
  total: number;
  shown: number;
  /** Page the filters navigate within (default `/products`). */
  basePath?: string;
  /** Category page: category is fixed by the URL, hide its filter. */
  hideCategory?: boolean;
  /** Brand page: brand is fixed by the URL, hide its filter. */
  hideBrand?: boolean;
}

const SORTS: { value: string; label: string }[] = [
  { value: "newest", label: "جدیدترین" },
  { value: "price_asc", label: "ارزان‌ترین" },
  { value: "price_desc", label: "گران‌ترین" },
  { value: "popular", label: "پربازدیدترین" },
];

const PRICE_PRESETS: { label: string; min: string; max: string }[] = [
  { label: "زیر ۲ میلیون", min: "", max: "2000000" },
  { label: "۲ تا ۵ میلیون", min: "2000000", max: "5000000" },
  { label: "۵ تا ۱۵ میلیون", min: "5000000", max: "15000000" },
  { label: "بالای ۱۵ میلیون", min: "15000000", max: "" },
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

/** `2000000` → `۲٬۰۰۰٬۰۰۰` for chip labels. */
function formatPriceLabel(raw: string): string {
  return formatPriceInput(raw);
}

interface DraftFilters {
  categorySlug: string;
  brandSlug: string;
  inStockOnly: boolean;
  /** Display-formatted (Persian digits + separators) while editing. */
  minPrice: string;
  maxPrice: string;
}

function InStockToggle({
  checked,
  onChange,
  label = "فقط موجود",
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-200 transition-colors hover:border-neutral-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
    >
      <span
        aria-hidden="true"
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
          checked ? "bg-yellow-400" : "bg-neutral-700"
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-neutral-50 shadow transition-all ${
            checked ? "right-[18px] bg-neutral-950" : "right-0.5"
          }`}
        />
      </span>
      {label}
    </button>
  );
}

function Pill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400 ${
        active
          ? "border-yellow-400 bg-yellow-400 font-semibold text-neutral-950"
          : "border-neutral-700 bg-neutral-950 text-neutral-300 hover:border-neutral-500 hover:text-neutral-50"
      }`}
    >
      {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
      {children}
    </button>
  );
}

export default function ProductsFilterForm({
  categories,
  brands,
  values,
  minPriceDisplay,
  maxPriceDisplay,
  total,
  shown,
  basePath = "/products",
  hideCategory = false,
  hideBrand = false,
}: ProductsFilterFormProps) {
  const router = useRouter();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [entered, setEntered] = useState(false);
  const [draft, setDraft] = useState<DraftFilters>({
    categorySlug: values.categorySlug,
    brandSlug: values.brandSlug,
    inStockOnly: values.inStockOnly,
    minPrice: minPriceDisplay,
    maxPrice: maxPriceDisplay,
  });

  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Build the clean `/products` URL and navigate without scrolling. */
  const pushFilters = useCallback(
    (next: {
      q: string;
      categorySlug: string;
      brandSlug: string;
      inStockOnly: boolean;
      minPrice: string;
      maxPrice: string;
      sort: string;
    }) => {
      const params = new URLSearchParams();
      const trimmedQ = next.q.trim();
      if (trimmedQ) params.set("q", trimmedQ);
      if (!hideCategory && next.categorySlug)
        params.set("categorySlug", next.categorySlug);
      if (!hideBrand && next.brandSlug) params.set("brandSlug", next.brandSlug);
      if (next.inStockOnly) params.set("inStockOnly", "on");
      let min = normalizePrice(next.minPrice);
      let max = normalizePrice(next.maxPrice);
      // A reversed manual range is a typo, not an empty result set.
      if (min && max && Number(min) > Number(max)) [min, max] = [max, min];
      if (min) params.set("minPrice", min);
      if (max) params.set("maxPrice", max);
      if (next.sort && next.sort !== "newest") params.set("sort", next.sort);
      // No `page` param: every filter change resets to page 1.
      const query = params.toString();
      router.push(query ? `${basePath}?${query}` : basePath, {
        scroll: false,
      });
    },
    [router, basePath, hideCategory, hideBrand],
  );

  const current = {
    q: values.q,
    categorySlug: values.categorySlug,
    brandSlug: values.brandSlug,
    inStockOnly: values.inStockOnly,
    minPrice: values.minPrice,
    maxPrice: values.maxPrice,
    sort: values.sort,
  };

  const openDrawer = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    // Draft always starts from the applied URL state.
    setDraft({
      categorySlug: values.categorySlug,
      brandSlug: values.brandSlug,
      inStockOnly: values.inStockOnly,
      minPrice: minPriceDisplay,
      maxPrice: maxPriceDisplay,
    });
    setDrawerOpen(true);
  };

  const closeDrawer = useCallback(() => {
    setEntered(false);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setDrawerOpen(false), 250);
    filterButtonRef.current?.focus();
  }, []);

  // Enter animation + body scroll lock + Escape + initial focus.
  useEffect(() => {
    if (!drawerOpen) return;
    const raf = requestAnimationFrame(() => setEntered(true));
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeDrawer();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen, closeDrawer]);

  useEffect(
    () => () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    },
    [],
  );

  const applyDraft = () => {
    pushFilters({ ...current, ...draft });
    closeDrawer();
  };

  const clearDraft = () =>
    setDraft({
      categorySlug: hideCategory ? values.categorySlug : "",
      brandSlug: hideBrand ? values.brandSlug : "",
      inStockOnly: false,
      minPrice: "",
      maxPrice: "",
    });

  const draftHasFilters = Boolean(
    (!hideCategory && draft.categorySlug) ||
      (!hideBrand && draft.brandSlug) ||
      draft.inStockOnly ||
      normalizePrice(draft.minPrice) ||
      normalizePrice(draft.maxPrice),
  );

  // Active filter groups (search lives in the header, sort is not a filter).
  const activeCount =
    (!hideCategory && values.categorySlug ? 1 : 0) +
    (!hideBrand && values.brandSlug ? 1 : 0) +
    (values.minPrice || values.maxPrice ? 1 : 0) +
    (values.inStockOnly ? 1 : 0);

  const categoryName = categories.find(
    (c) => c.slug === values.categorySlug,
  )?.name;
  const brandName = brands.find((b) => b.slug === values.brandSlug)?.name;

  const priceChipLabel = (() => {
    const min = normalizePrice(values.minPrice);
    const max = normalizePrice(values.maxPrice);
    if (min && max)
      return `قیمت: ${formatPriceLabel(min)} تا ${formatPriceLabel(max)} تومان`;
    if (min) return `قیمت: از ${formatPriceLabel(min)} تومان`;
    if (max) return `قیمت: تا ${formatPriceLabel(max)} تومان`;
    return "";
  })();

  const chips: { key: string; label: string; remove: () => void }[] = [];
  if (values.q.trim())
    chips.push({
      key: "q",
      label: `جستجو: ${values.q.trim()}`,
      remove: () => pushFilters({ ...current, q: "" }),
    });
  if (!hideCategory && values.categorySlug)
    chips.push({
      key: "category",
      label: categoryName ?? values.categorySlug,
      remove: () => pushFilters({ ...current, categorySlug: "" }),
    });
  if (!hideBrand && values.brandSlug)
    chips.push({
      key: "brand",
      label: brandName ?? values.brandSlug,
      remove: () => pushFilters({ ...current, brandSlug: "" }),
    });
  if (priceChipLabel)
    chips.push({
      key: "price",
      label: priceChipLabel,
      remove: () => pushFilters({ ...current, minPrice: "", maxPrice: "" }),
    });
  if (values.inStockOnly)
    chips.push({
      key: "inStock",
      label: "فقط موجود",
      remove: () => pushFilters({ ...current, inStockOnly: false }),
    });

  const clearAll = () =>
    pushFilters({
      ...current,
      q: "",
      categorySlug: "",
      brandSlug: "",
      inStockOnly: false,
      minPrice: "",
      maxPrice: "",
    });

  const draftMin = normalizePrice(draft.minPrice);
  const draftMax = normalizePrice(draft.maxPrice);

  return (
    <div className="mb-6">
      {/* Slim toolbar */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <button
          ref={filterButtonRef}
          type="button"
          onClick={openDrawer}
          aria-haspopup="dialog"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-50 transition-colors hover:border-yellow-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
        >
          <SlidersHorizontal className="h-4 w-4 text-yellow-400" aria-hidden="true" />
          فیلترها
          {activeCount > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-yellow-400 px-1 text-xs font-bold text-neutral-950">
              {toPersianDigits(activeCount)}
            </span>
          )}
        </button>

        <InStockToggle
          checked={values.inStockOnly}
          onChange={(next) => pushFilters({ ...current, inStockOnly: next })}
        />

        <span className="hidden text-sm text-neutral-500 lg:inline">
          نمایش {toPersianDigits(shown)} از {toPersianDigits(total)} محصول
        </span>

        <div className="ms-auto flex items-center gap-2">
          <label
            htmlFor="products-sort"
            className="hidden text-sm text-neutral-400 sm:inline"
          >
            مرتب‌سازی
          </label>
          <select
            id="products-sort"
            aria-label="مرتب‌سازی محصولات"
            value={values.sort}
            onChange={(event) =>
              pushFilters({ ...current, sort: event.target.value })
            }
            className="min-h-[44px] rounded-full border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-200 transition-colors hover:border-neutral-600 focus:border-yellow-400 focus:outline-none"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Active filter chips */}
      {chips.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full border border-yellow-400/50 bg-yellow-400/10 py-1 ps-3 pe-1 text-sm text-yellow-200"
            >
              {chip.label}
              <button
                type="button"
                onClick={chip.remove}
                aria-label={`حذف فیلتر ${chip.label}`}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-yellow-200 transition-colors hover:bg-yellow-400 hover:text-neutral-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={clearAll}
            className="min-h-[32px] px-2 text-sm text-neutral-400 underline-offset-4 transition-colors hover:text-yellow-400 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
          >
            پاک‌کردن همه
          </button>
        </div>
      )}

      {/* Filter drawer / bottom sheet */}
      {drawerOpen && (
        <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="فیلترهای محصولات">
          <button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            onClick={closeDrawer}
            className={`absolute inset-0 h-full w-full cursor-default bg-black/70 backdrop-blur-sm transition-opacity duration-250 ${
              entered ? "opacity-100" : "opacity-0"
            }`}
          />
          <div
            className={`absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-3xl border-t border-neutral-800 bg-neutral-900 shadow-2xl transition-transform duration-250 ease-out sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:max-h-none sm:w-[400px] sm:rounded-none sm:border-s sm:border-t-0 ${
              entered
                ? "translate-y-0 sm:translate-x-0"
                : "translate-y-full sm:translate-x-full sm:translate-y-0"
            }`}
          >
            {/* Drawer header */}
            <div className="flex items-center justify-between border-b border-neutral-800 px-5 py-4">
              <h2 className="text-base font-bold text-neutral-50">فیلترها</h2>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeDrawer}
                aria-label="بستن فیلترها"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Drawer body (draft state) */}
            <div className="flex-1 overflow-y-auto px-5 py-5">
              {!hideCategory && (
              <section aria-labelledby="filter-category-title">
                <h3
                  id="filter-category-title"
                  className="mb-3 text-sm font-semibold text-neutral-200"
                >
                  دسته‌بندی
                </h3>
                <div className="flex flex-wrap gap-2">
                  <Pill
                    active={!draft.categorySlug}
                    onClick={() => setDraft((d) => ({ ...d, categorySlug: "" }))}
                  >
                    همه
                  </Pill>
                  {categories.map((cat) => (
                    <Pill
                      key={cat.id}
                      active={draft.categorySlug === cat.slug}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          categorySlug:
                            d.categorySlug === cat.slug ? "" : cat.slug,
                        }))
                      }
                    >
                      {cat.name}
                    </Pill>
                  ))}
                </div>
              </section>
              )}

              {!hideBrand && (
              <section aria-labelledby="filter-brand-title" className={hideCategory ? "" : "mt-7"}>
                <h3
                  id="filter-brand-title"
                  className="mb-3 text-sm font-semibold text-neutral-200"
                >
                  برند
                </h3>
                <div className="flex flex-wrap gap-2">
                  <Pill
                    active={!draft.brandSlug}
                    onClick={() => setDraft((d) => ({ ...d, brandSlug: "" }))}
                  >
                    همه
                  </Pill>
                  {brands.map((brand) => (
                    <Pill
                      key={brand.id}
                      active={draft.brandSlug === brand.slug}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          brandSlug: d.brandSlug === brand.slug ? "" : brand.slug,
                        }))
                      }
                    >
                      {brand.name}
                    </Pill>
                  ))}
                </div>
              </section>
              )}

              <section aria-labelledby="filter-price-title" className="mt-7">
                <h3
                  id="filter-price-title"
                  className="mb-3 text-sm font-semibold text-neutral-200"
                >
                  بازه قیمت (تومان)
                </h3>
                <div className="flex flex-wrap gap-2">
                  {PRICE_PRESETS.map((preset) => {
                    const active =
                      draftMin === preset.min && draftMax === preset.max;
                    return (
                      <Pill
                        key={preset.label}
                        active={active}
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            minPrice: active
                              ? ""
                              : formatPriceInput(preset.min),
                            maxPrice: active
                              ? ""
                              : formatPriceInput(preset.max),
                          }))
                        }
                      >
                        {preset.label}
                      </Pill>
                    );
                  })}
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="filter-min-price"
                      className="mb-1.5 block text-sm text-neutral-400"
                    >
                      حداقل قیمت
                    </label>
                    <input
                      id="filter-min-price"
                      type="text"
                      inputMode="numeric"
                      value={draft.minPrice}
                      onChange={(event) =>
                        setDraft((d) => ({
                          ...d,
                          minPrice: formatPriceInput(event.target.value),
                        }))
                      }
                      placeholder="مثلاً ۵۰۰٬۰۰۰"
                      className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-sm text-neutral-100 placeholder:text-neutral-600 focus:border-yellow-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="filter-max-price"
                      className="mb-1.5 block text-sm text-neutral-400"
                    >
                      حداکثر قیمت
                    </label>
                    <input
                      id="filter-max-price"
                      type="text"
                      inputMode="numeric"
                      value={draft.maxPrice}
                      onChange={(event) =>
                        setDraft((d) => ({
                          ...d,
                          maxPrice: formatPriceInput(event.target.value),
                        }))
                      }
                      placeholder="مثلاً ۵۰٬۰۰۰٬۰۰۰"
                      className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-sm text-neutral-100 placeholder:text-neutral-600 focus:border-yellow-400 focus:outline-none"
                    />
                  </div>
                </div>
                {draftMin && draftMax && Number(draftMin) > Number(draftMax) && (
                  <p className="mt-3 text-sm text-yellow-300" role="status">
                    حداقل قیمت از حداکثر بیشتر است؛ هنگام اعمال، بازه به‌صورت خودکار مرتب می‌شود.
                  </p>
                )}
              </section>

              <section aria-labelledby="filter-stock-title" className="mt-7">
                <h3
                  id="filter-stock-title"
                  className="mb-3 text-sm font-semibold text-neutral-200"
                >
                  موجودی
                </h3>
                <InStockToggle
                  label="فقط کالاهای موجود"
                  checked={draft.inStockOnly}
                  onChange={(next) =>
                    setDraft((d) => ({ ...d, inStockOnly: next }))
                  }
                />
              </section>
            </div>

            {/* Sticky drawer footer */}
            <div className="flex gap-3 border-t border-neutral-800 bg-neutral-900 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={applyDraft}
                className="min-h-[48px] flex-1 rounded-xl bg-yellow-400 px-4 py-3 font-semibold text-neutral-950 transition-colors hover:bg-yellow-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
              >
                اعمال فیلترها
              </button>
              <button
                type="button"
                onClick={clearDraft}
                disabled={!draftHasFilters}
                className="min-h-[48px] rounded-xl border border-neutral-700 px-4 py-3 text-sm font-semibold text-neutral-200 transition-colors hover:border-neutral-500 hover:text-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                حذف فیلترها
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
