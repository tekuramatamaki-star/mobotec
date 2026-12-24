"use client";

/**
 * BlogFilterForm — Model 1 filter UI for `/blog`
 * (same slim toolbar + drawer + chips pattern as /products).
 * URL contract unchanged: `search`, `category`; empty values omitted,
 * every change resets pagination via `router.push(..., {scroll:false})`
 * staying on `/blog` (clear-all included).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, SlidersHorizontal, X } from "lucide-react";

import { toPersianDigits } from "@/lib/persian";

interface BlogFilterFormProps {
  categories: string[];
  search: string;
  category: string;
  total: number;
  shown: number;
}

export default function BlogFilterForm({
  categories,
  search,
  category,
  total,
  shown,
}: BlogFilterFormProps) {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [entered, setEntered] = useState(false);
  const [draftSearch, setDraftSearch] = useState(search);
  const [draftCategory, setDraftCategory] = useState(category);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushFilters = useCallback(
    (next: { search: string; category: string }) => {
      const params = new URLSearchParams();
      if (next.search.trim()) params.set("search", next.search.trim());
      if (next.category) params.set("category", next.category);
      const query = params.toString();
      router.push(query ? `/blog?${query}` : "/blog", { scroll: false });
    },
    [router],
  );

  const openDrawer = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setDraftSearch(search);
    setDraftCategory(category);
    setDrawerOpen(true);
  };

  const closeDrawer = useCallback(() => {
    setEntered(false);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setDrawerOpen(false), 250);
    filterButtonRef.current?.focus();
  }, []);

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

  const activeCount = (search.trim() ? 1 : 0) + (category ? 1 : 0);
  const chips: { key: string; label: string; remove: () => void }[] = [];
  if (search.trim())
    chips.push({
      key: "search",
      label: `جستجو: ${search.trim()}`,
      remove: () => pushFilters({ search: "", category }),
    });
  if (category)
    chips.push({
      key: "category",
      label: category,
      remove: () => pushFilters({ search, category: "" }),
    });

  return (
    <div className="mb-6">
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
        <span className="hidden text-sm text-neutral-500 lg:inline">
          نمایش {toPersianDigits(shown)} از {toPersianDigits(total)} مقاله
        </span>
      </div>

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
            onClick={() => pushFilters({ search: "", category: "" })}
            className="min-h-[32px] px-2 text-sm text-neutral-400 underline-offset-4 transition-colors hover:text-yellow-400 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
          >
            پاک‌کردن همه
          </button>
        </div>
      )}

      {drawerOpen && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="فیلترهای مقالات">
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

            <div className="flex-1 overflow-y-auto px-5 py-5">
              <section aria-labelledby="blog-filter-search-title">
                <h3 id="blog-filter-search-title" className="mb-3 text-sm font-semibold text-neutral-200">
                  جستجوی مقالات
                </h3>
                <input
                  type="search"
                  aria-label="جستجوی مقالات"
                  value={draftSearch}
                  onChange={(e) => setDraftSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      pushFilters({ search: draftSearch, category: draftCategory });
                      closeDrawer();
                    }
                  }}
                  placeholder="جستجوی مقالات..."
                  className="w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2.5 text-sm text-neutral-100 placeholder:text-neutral-600 focus:border-yellow-400 focus:outline-none"
                />
              </section>

              <section aria-labelledby="blog-filter-category-title" className="mt-7">
                <h3 id="blog-filter-category-title" className="mb-3 text-sm font-semibold text-neutral-200">
                  دسته‌بندی
                </h3>
                <div className="flex flex-wrap gap-2">
                  {["", ...categories].map((cat) => {
                    const active = draftCategory === cat;
                    return (
                      <button
                        key={cat || "all"}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDraftCategory(active && cat ? "" : cat)}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400 ${
                          active
                            ? "border-yellow-400 bg-yellow-400 font-semibold text-neutral-950"
                            : "border-neutral-700 bg-neutral-950 text-neutral-300 hover:border-neutral-500 hover:text-neutral-50"
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        {cat || "همه"}
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            <div className="flex gap-3 border-t border-neutral-800 bg-neutral-900 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => {
                  pushFilters({ search: draftSearch, category: draftCategory });
                  closeDrawer();
                }}
                className="min-h-[48px] flex-1 rounded-xl bg-yellow-400 px-4 py-3 font-semibold text-neutral-950 transition-colors hover:bg-yellow-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400"
              >
                اعمال فیلترها
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftSearch("");
                  setDraftCategory("");
                }}
                disabled={!draftSearch && !draftCategory}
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
