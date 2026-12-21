"use client";

/**
 * NotFoundContent — the shared Persian 404 body.
 *
 * Rendered:
 *   - inside the `(store)` layout for `notFound()` calls from storefront
 *     pages (header/footer already provided by the layout), and
 *   - by the ROOT `src/app/not-found.tsx`, which wraps it in the full
 *     storefront shell (header + footer) so unmatched URLs never lose site
 *     navigation either.
 *
 * The search submits straight to `/products?q=<query>`; quick links point at
 * `/` and `/products`.
 */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

export default function NotFoundContent() {
  const router = useRouter();
  const [query, setQuery] = useState("");

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = query.trim();
    router.push(
      value ? `/products?q=${encodeURIComponent(value)}` : "/products",
    );
  };

  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-[#0A0A0A] text-neutral-50 py-16">
      <div className="max-w-2xl w-full text-center px-4 sm:px-6 lg:px-8">
        {/* Decorative glyph — hidden on mobile, where it only pushed the
            message below the fold (QA: unrelated heart icon on 404). */}
        <div className="hidden sm:flex w-20 h-20 rounded-full bg-neutral-800 items-center justify-center text-yellow-400 mb-6 mx-auto">
          <svg
            className="w-10 h-10"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.682l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
            />
            <line
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M12 13v4"
            />
          </svg>
        </div>

        <h1 className="text-3xl sm:text-4xl font-bold text-neutral-50 mb-2">
          صفحه مورد نظر پیدا نشد
        </h1>
        <p className="text-neutral-400 mb-8">
          صفحه‌ای که دنبال آن هستید موجود نیست یا حذف شده است.
        </p>

        {/* Global search → /products?q=<query> */}
        <form
          onSubmit={handleSubmit}
          className="relative mx-auto mb-6 max-w-md"
          role="search"
        >
          <Search
            size={18}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="جستجوی گوشی، برند، لوازم جانبی..."
            aria-label="جستجوی محصولات"
            className="w-full bg-neutral-900 border border-neutral-700 rounded-full pl-11 pr-4 py-3 text-sm text-neutral-100 focus:outline-none focus:border-yellow-400 placeholder-neutral-400"
          />
        </form>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            href="/"
            className="px-6 py-3 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
          >
            بازگشت به صفحه اصلی
          </Link>
          <Link
            href="/products"
            className="px-6 py-3 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100 transition-colors"
          >
            مشاهده محصولات
          </Link>
        </div>
      </div>
    </div>
  );
}
