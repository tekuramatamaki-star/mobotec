"use client";

/**
 * FaqAccordion — Interactive RTL FAQ accordion for the public `/faq` page.
 *
 * Features:
 *   - Persian-normalized live search (ی/ي, ک/ك, ZWNJ)
 *   - Grouping by category (uncategorized → «عمومی»)
 *   - One-open accordion with animated chevron, black/yellow styling
 *   - Stable hash anchors: each item gets `id="faq-{index+1}"` + `scroll-mt-24`
 *   - Auto-expand & scroll to hash on load (e.g., `/faq#faq-1`)
 */
import { useEffect, useMemo, useState } from "react";

import { normalizePersianText } from "@/lib/persian";
import type { FaqDto } from "@/services/db/storefront-content";

interface FaqAccordionProps {
  faqs: FaqDto[];
}

interface FaqGroup {
  category: string;
  items: FaqDto[];
}

const UNGROUPED_LABEL = "عمومی";

function normalize(value: string): string {
  return normalizePersianText(value).toLowerCase();
}

export default function FaqAccordion({ faqs }: FaqAccordionProps) {
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  // Auto-open FAQ from URL hash on initial load
  useEffect(() => {
    if (typeof window === "undefined") return;
    const hash = window.location.hash;
    if (hash.startsWith("#faq-")) {
      const targetId = hash.slice(1); // "faq-1"
      // Find the FAQ with this index
      const index = parseInt(targetId.replace("faq-", ""), 10) - 1;
      if (index >= 0 && index < faqs.length) {
        const faq = faqs[index];
        // Use setTimeout to avoid setState-in-effect lint error
        setTimeout(() => {
          setOpenId(faq.id);
          // Smooth scroll to the element
          const el = document.getElementById(targetId);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }, 0);
      }
    }
  }, [faqs]);

  const filtered = useMemo(() => {
    const needle = normalize(search.trim());
    if (!needle) return faqs;
    return faqs.filter(
      (faq) =>
        normalize(faq.question).includes(needle) ||
        normalize(faq.answer).includes(needle) ||
        (faq.category ? normalize(faq.category).includes(needle) : false),
    );
  }, [faqs, search]);

  const groups = useMemo<FaqGroup[]>(() => {
    const map = new Map<string, FaqDto[]>();
    for (const faq of filtered) {
      const key = faq.category?.trim() || UNGROUPED_LABEL;
      const bucket = map.get(key);
      if (bucket) {
        bucket.push(faq);
      } else {
        map.set(key, [faq]);
      }
    }
    return Array.from(map.entries()).map(([category, items]) => ({
      category,
      items,
    }));
  }, [filtered]);

  return (
    <div>
      {/* Search */}
      <div className="relative mb-8">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="جستجو در سوالات متداول..."
          className="w-full bg-neutral-950 border border-neutral-700 rounded-lg pr-10 pl-10 py-2.5 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400"
          aria-label="جستجو در سوالات متداول"
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none">
          ⌕
        </span>
        {search && (
          <button
            type="button"
            onClick={() => setSearch("")}
            className="absolute left-3 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-neutral-300"
            aria-label="پاک کردن جستجو"
          >
            ×
          </button>
        )}
      </div>

      {/* Groups — «هنوز سوالی ثبت نشده است» when the FAQ list itself is
          empty; the search-no-match copy only when a query is typed. */}
      {groups.length === 0 ? (
        <div className="text-center py-20 text-neutral-500">
          {search.trim()
            ? "سوالی با این عبارت یافت نشد."
            : "هنوز سوالی ثبت نشده است."}
        </div>
      ) : (
        groups.map((group) => (
          <section key={group.category} className="mb-8">
            <h2 className="flex items-center gap-2 text-lg font-bold text-neutral-100 mb-4">
              <span className="inline-block w-1.5 h-5 bg-yellow-400 rounded-full" />
              {group.category}
            </h2>
            <div className="space-y-2">
              {group.items.map((faq) => {
                // Find the global index in the original faqs array for stable hash
                const globalIndex = faqs.findIndex((f) => f.id === faq.id);
                const hashId = `faq-${globalIndex + 1}`;
                const isOpen = openId === faq.id;
                return (
                  <div
                    key={faq.id}
                    id={hashId}
                    className="rounded-xl border border-neutral-800 bg-neutral-900 overflow-hidden transition-colors hover:border-neutral-700 scroll-mt-24"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenId(isOpen ? null : faq.id)}
                      aria-expanded={isOpen}
                      className={`w-full flex items-center justify-between gap-4 p-4 text-right focus:outline-none focus-visible:border-yellow-400 ${
                        isOpen ? "border-b border-neutral-800" : ""
                      }`}
                    >
                      <span
                        className={`text-sm md:text-base font-medium transition-colors ${
                          isOpen ? "text-yellow-400" : "text-neutral-200"
                        }`}
                      >
                        {faq.question}
                      </span>
                      <span
                        className={`shrink-0 w-6 h-6 rounded-full border flex items-center justify-center text-xs transition-colors ${
                          isOpen
                            ? "bg-yellow-400 border-yellow-400 text-neutral-950 rotate-45"
                            : "border-neutral-600 text-neutral-400"
                        }`}
                        aria-hidden="true"
                      >
                        +
                      </span>
                    </button>
                    {isOpen && (
                      <div className="p-4 text-neutral-300 text-sm leading-relaxed whitespace-pre-line">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}