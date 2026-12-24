import { mediaUrl } from "@/lib/media";
/**
 * Public Blog Article — `/blog/[slug]`
 *
 * Full article view with ContentBlockRenderer for structured content,
 * Jalali publish date, author, tags, Article JSON-LD structured data and
 * dynamic generateMetadata using the article's SEO fields.
 */
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import ContentBlockRenderer, {
  parseContentBlocks,
  Html5Video,
} from "@/components/store/ContentBlockRenderer";
import JsonLd from "@/components/store/JsonLd";
import BackButton from "@/components/store/BackButton";
import { formatJalaliDate } from "@/lib/persian";
import { brandTitle } from "@/lib/seo";
import { getPublicArticleBySlug } from "@/services/db/storefront-content";

interface BlogArticlePageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Articles are read from the DB on every request so a freshly published
 * article is reachable immediately (no stale prerendered HTML / ISR window).
 */
export const dynamic = "force-dynamic";

/** SEO JSON values are `unknown` — coerce to a clean string for Metadata. */
function seoString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

export async function generateMetadata({
  params,
}: BlogArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublicArticleBySlug(slug);

  if (!article) {
    return {
      title: "مقاله یافت نشد | موبوتک",
      description: "مقاله مورد نظر یافت نشد.",
    };
  }

  // Never emit an empty/`undefined` title: SEO title → DB title → fallback.
  const title =
    seoString(article.seo.title) ??
    (article.title.trim() ? article.title : "مقاله موبوتک");

  return {
    title: brandTitle(title),
    alternates: { canonical: `/blog/${slug}` },
    description:
      seoString(article.seo.description) ??
      `${title} — مقاله از فروشگاه موبوتک.`,
    openGraph: {
      type: "article",
      title,
      ...(article.coverFileId
        ? { images: [{ url: mediaUrl(article.coverFileId) }] }
        : {}),
    },
  };
}

export default async function BlogArticlePage({
  params,
}: BlogArticlePageProps) {
  const { slug } = await params;
  const article = await getPublicArticleBySlug(slug);

  if (!article) {
    return notFound();
  }

  const blocks = parseContentBlocks(article.content);

  // Null-safe display values: an empty title or a missing/null tag list must
  // never break rendering (the DTO types say `string[]`, but Prisma JSON or
  // restored backups can hand us anything).
  const displayTitle = article.title.trim() || "مقاله موبوتک";
  const tags = Array.isArray(article.tags) ? article.tags : [];

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] text-neutral-50">
      <JsonLd
        type="Article"
        data={{
          slug: article.slug,
          title: displayTitle,
          seo: article.seo,
          coverFileId: article.coverFileId,
          publishedAt: article.publishedAt ?? article.createdAt,
          updatedAt: article.updatedAt,
          authorName: article.authorName,
          tags,
        }}
      />

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
        {/* Breadcrumb + back arrow at the far physical left (end side in RTL) */}
        <div className="flex items-center justify-between gap-3 mb-6">
          <nav aria-label="مسیر صفحه" className="flex items-center gap-1 text-sm text-neutral-500 min-w-0">
            <Link
              href="/"
              className="text-neutral-400 hover:text-yellow-400 transition-colors"
            >
              خانه
            </Link>
            <span className="text-neutral-700">/</span>
            <Link
              href="/blog"
              className="text-neutral-400 hover:text-yellow-400 transition-colors"
            >
              مقالات وبلاگ
            </Link>
            <span className="text-neutral-700">/</span>
            <span className="text-neutral-100 font-bold line-clamp-1">
              {displayTitle}
            </span>
          </nav>
          <BackButton />
        </div>

        <article>
          {/* Cover image — uncropped: natural aspect ratio, zero clipping */}
          {article.coverFileId && (
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-black mb-6">
              <img
                src={mediaUrl(article.coverFileId)}
                alt={article.title}
                width={1200}
                height={750}
                className="block h-full w-full select-none object-cover"
                loading="eager"
                fetchPriority="high"
                draggable={false}
              />
            </div>
          )}

          {/* Title & Meta */}
          <div className="mb-6">
            <h1 className="text-2xl md:text-3xl font-bold text-neutral-50 mb-3 leading-tight">
              {displayTitle}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-neutral-500">
              <span>{article.authorName}</span>
              <span aria-hidden="true">•</span>
              <time
                dateTime={article.publishedAt ?? undefined}
                dir="ltr"
                className="[unicode-bidi:isolate]"
              >
                {article.publishedAt
                  ? formatJalaliDate(article.publishedAt, true)
                  : "—"}
              </time>
              {article.category && (
                <span className="px-2 py-0.5 rounded bg-yellow-400/10 border border-yellow-400/20 text-yellow-400 text-xs">
                  {article.category}
                </span>
              )}
            </div>
          </div>

          {/* Article-level HTML5 video (optional) */}
          {article.videoUrl && (
            <Html5Video
              src={article.videoUrl}
              poster={article.videoPoster}
              caption={article.videoCaption}
            />
          )}

          {/* Content */}
          <ContentBlockRenderer blocks={blocks} />

          {/* Tags */}
          {tags.length > 0 && (
            <div className="mt-8 flex flex-wrap gap-2">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-xs text-yellow-400"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {/* Back to blog */}
          <div className="mt-10 pt-6 border-t border-neutral-800">
            <Link
              href="/blog"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-neutral-700 text-neutral-300 hover:border-yellow-400 hover:text-yellow-400 text-sm font-medium transition-colors"
            >
              بازگشت به همه مقالات
            </Link>
          </div>
        </article>
      </main>
    </div>
  );
}
