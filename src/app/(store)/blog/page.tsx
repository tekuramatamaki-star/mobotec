import { mediaUrl } from "@/lib/media";
/**
 * Public Blog Listing — `/blog`
 *
 * Article listing with category filter and search. Renders articles using
 * ArticleSummaryDto with cover image, title, author, tags, and Jalali date.
 * Links to /blog/[slug] for full article view.
 */
import {
  getPublicArticles,
  getPublicArticleCategories,
  type ArticlesQueryOptions,
} from "@/services/db/storefront-content";
import { formatJalaliDate, toPersianDigits } from "@/lib/persian";
import Link from "next/link";
import BackButton from "@/components/store/BackButton";
import BlogFilterForm from "@/components/store/BlogFilterForm";

export const metadata = {
  title: "مقالات وبلاگ | موبوتک",
  alternates: { canonical: "/blog" },
  description:
    "آخرین مقالات و راهنماهای خرید گوشی موبایل، لوازم جانبی و تکنولوژی از فروشگاه موبوتک.",
};

interface BlogPageProps {
  searchParams: Promise<{
    category?: string;
    search?: string;
    page?: string;
    pageSize?: string;
  }>;
}

export default async function BlogPage({
  searchParams,
}: BlogPageProps) {
  const params = await searchParams;

  const filters: ArticlesQueryOptions = {
    category: params.category ?? undefined,
    search: params.search ?? undefined,
    page: params.page ?? "1",
    pageSize: params.pageSize ?? "12",
  };

  const [articlesResult, categories] = await Promise.all([
    getPublicArticles(filters),
    getPublicArticleCategories(),
  ]);

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] text-neutral-50">
      <header className="border-b border-neutral-800 bg-[#0A0A0A]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <nav className="flex items-center gap-1 mb-4 text-sm text-neutral-500">
              <Link
                href="/"
                className="text-neutral-400 hover:text-yellow-400 transition-colors"
              >
                خانه
              </Link>
              <span className="text-neutral-700">/</span>
              <span className="text-neutral-100 font-bold">مقالات وبلاگ</span>
            </nav>
            <h1 className="text-2xl font-bold text-neutral-50">مقالات وبلاگ</h1>
          </div>
          <BackButton />
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Model 1 slim toolbar + drawer */}
        <BlogFilterForm
          key={JSON.stringify(filters)}
          categories={categories}
          search={filters.search ?? ""}
          category={filters.category ?? ""}
          total={articlesResult.total}
          shown={articlesResult.items.length}
        />

        {/* Results header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-bold text-neutral-100">
              {toPersianDigits(articlesResult.total)} مقاله
            </h2>
          </div>
        </div>

        {/* Articles grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {articlesResult.items.length === 0 ? (
            <div className="col-span-3 flex flex-col items-center justify-center py-20">
              <div className="w-16 h-16 rounded-full bg-neutral-800 flex items-center justify-center text-neutral-600 mb-4">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2-2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-neutral-100 mb-2">
                مقاله‌ای یافت نشد
              </h3>
              <p className="text-neutral-500 text-center max-w-md">
                مقاله‌ای با معیارهای انتخاب شده یافت نشد.
              </p>
            </div>
          ) : (
            articlesResult.items.map((article) => (
              <Link
                key={article.id}
                href={`/blog/${article.slug}`}
                className="flex flex-col h-full rounded-2xl border border-neutral-800 bg-neutral-900 overflow-hidden hover:border-yellow-400/50 transition-colors"
              >
                {/* Cover thumbnail — uncropped (natural aspect ratio, zero clipping) */}
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-black">
                  {article.coverFileId ? (
                    <img
                      src={mediaUrl(article.coverFileId)}
                      alt={article.title}
                      width={800}
                      height={500}
                      className="block h-full w-full select-none object-cover"
                      loading="lazy"
                      draggable={false}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-neutral-600">
                      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2-2v12a2 2 0 002 2z" />
                      </svg>
                    </div>
                  )}
                  <span className="absolute top-3 left-3 bg-black/50 backdrop-blur-sm px-2 py-1 rounded text-xs text-yellow-400 font-medium">
                    {article.category ?? "مبحث عمومی"}
                  </span>
                </div>
                <div className="p-4">
                  <h3 className="text-sm font-medium text-neutral-200 line-clamp-2 mb-2 leading-tight">
                    {article.title}
                  </h3>
                  <div className="flex items-center gap-2">
                    <time
                      dateTime={article.publishedAt ?? undefined}
                      dir="ltr"
                      className="text-xs text-neutral-500 [unicode-bidi:isolate]"
                    >
                      {article.publishedAt
                        ? formatJalaliDate(article.publishedAt)
                        : "—"}
                    </time>
                    {article.authorName && (
                      <span className="text-xs text-neutral-500">
                        • {article.authorName}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>

        {/* Pagination */}
        {articlesResult.totalPages > 1 && (
          <div className="mt-8 flex items-center justify-between gap-3">
            <div className="text-sm text-neutral-400">
              صفحه {toPersianDigits(articlesResult.page)} از{" "}
              {toPersianDigits(articlesResult.totalPages)}
            </div>
            <div className="flex gap-1">
              {articlesResult.page > 1 && (
                <Link
                  href={buildUrl({ ...filters, page: articlesResult.page - 1 })}
                  className="px-3 py-1.5 rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:bg-neutral-800 transition-colors"
                >
                  قبلی
                </Link>
              )}
              {Array.from(
                { length: articlesResult.totalPages },
                (_, i) => i + 1,
              ).map((p) => (
                <Link
                  key={p}
                  href={buildUrl({ ...filters, page: p })}
                  className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    p === articlesResult.page
                      ? "bg-yellow-400 text-neutral-950 font-bold"
                      : "text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800"
                  }`}
                >
                  {toPersianDigits(p)}
                </Link>
              ))}
              {articlesResult.page < articlesResult.totalPages && (
                <Link
                  href={buildUrl({ ...filters, page: articlesResult.page + 1 })}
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

function buildUrl(next: Record<string, string | number | null | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(next)) {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  }
  return `/blog?${params.toString()}`;
}
