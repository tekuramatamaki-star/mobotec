/**
 * Public Static Page — `/pages/[slug]`
 *
 * Dynamic static page viewer using ContentBlockRenderer + generateMetadata.
 * Fetches published Page by slug from src/services/db/storefront-content.ts.
 */
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import ContentBlockRenderer, {
  parseContentBlocks,
} from "@/components/store/ContentBlockRenderer";
import { getPublicPageBySlug } from "@/services/db/storefront-content";
import { brandTitle } from "@/lib/seo";
import BackButton from "@/components/store/BackButton";

interface StaticPageProps {
  params: Promise<{ slug: string }>;
}

/** SEO JSON values are `unknown` — coerce to a clean string for Metadata. */
function seoString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

export async function generateMetadata({
  params,
}: StaticPageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = await getPublicPageBySlug(slug);

  if (!page) {
    return {
      title: "صفحه یافت نشد | موبوتک",
      description: "صفحه مورد نظر یافت نشد.",
    };
  }

  const seoImage = seoString(page.seo.image);

  return {
    title: brandTitle(page.title),
    alternates: { canonical: `/pages/${slug}` },
    description: seoString(page.seo.description) ?? page.title,
    openGraph: {
      title: page.title,
      description: seoString(page.seo.description) ?? page.title,
      images: seoImage ? [{ url: `/api/media/${seoImage}` }] : undefined,
    },
  };
}

export default async function StaticPage({
  params,
}: StaticPageProps) {
  const { slug } = await params;
  const page = await getPublicPageBySlug(slug);

  if (!page) {
    return notFound();
  }

  const blocks = parseContentBlocks(page.content);

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] text-neutral-50">
      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
        {/* Breadcrumb + back arrow at the far physical left (end side in RTL) */}
        <div className="flex items-center justify-between gap-3 mb-6">
          <nav className="flex items-center gap-1 text-sm text-neutral-500 min-w-0">
            <Link
              href="/"
              className="text-neutral-400 hover:text-yellow-400 transition-colors"
            >
              خانه
            </Link>
            <span className="text-neutral-700">/</span>
            <span className="text-neutral-100 font-bold line-clamp-1">
              {page.title}
            </span>
          </nav>
          <BackButton />
        </div>

        <article>
          <h1 className="text-2xl md:text-3xl font-bold text-neutral-50 mb-6 leading-tight">
            {page.title}
          </h1>
          <ContentBlockRenderer blocks={blocks} />
        </article>
      </main>
    </div>
  );
}
