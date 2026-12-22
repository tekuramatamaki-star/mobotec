/**
 * Brand Page — `/brand/[slug]`
 *
 * Brand header (logo + description) and a filtered product grid using
 * ProductCard.
 *
 * All data fetched server-side from src/services/db/storefront-catalog.ts.
 */
import {
  getPublicBrandBySlug,
  getPublicProducts,
} from "@/services/db/storefront-catalog";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import ProductCard from "@/components/store/ProductCard";
import BackButton from "@/components/store/BackButton";
import { brandTitle } from "@/lib/seo";
import Link from "next/link";

interface BrandPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: BrandPageProps): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getPublicBrandBySlug(slug);

  if (!brand) {
    return {
      title: "برند یافت نشد | موبوتک",
      description: "برند مورد نظر یافت نشد.",
    };
  }

  return {
    title: brandTitle(`محصولات ${brand.name}`),
    alternates: { canonical: `/brand/${slug}` },
    description:
      brand.description ||
      `محصولات ${brand.name} با بهترین قیمت و ارسال سریع از فروشگاه موبوتک.`,
  };
}

export default async function BrandPage({
  params,
}: BrandPageProps) {
  const { slug } = await params;

  const [brand, products] = await Promise.all([
    getPublicBrandBySlug(slug),
    getPublicProducts({
      brandSlug: slug,
      page: "1",
      pageSize: "48",
      sort: "newest",
    }),
  ]);

  if (!brand) notFound();

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] text-neutral-50">
      <header className="border-b border-neutral-800 bg-[#0A0A0A]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <nav className="flex items-center gap-1 mb-4 text-sm text-neutral-500" aria-label="مسیر جاری">
              <Link
                href="/"
                className="text-neutral-400 hover:text-yellow-400 transition-colors"
              >
                خانه
              </Link>
              <span className="text-neutral-700">/</span>
              <Link
                href="/products"
                className="text-neutral-400 hover:text-yellow-400 transition-colors"
              >
                محصولات
              </Link>
              <span className="text-neutral-700">/</span>
              <span className="text-neutral-100 font-medium">{brand.name}</span>
            </nav>
            <div className="flex items-center gap-4">
              {brand.logoFileId ? (
                <span className="flex h-16 w-32 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-neutral-700 bg-neutral-800">
                  <img
                    src={`/api/media/${brand.logoFileId}`}
                    alt={brand.name}
                    width={256}
                    height={128}
                    className="h-full w-full object-contain"
                  />
                </span>
              ) : (
                <div className="h-16 w-32 rounded-xl bg-neutral-800 border border-neutral-700 flex items-center justify-center text-neutral-600 text-sm font-medium">
                  {brand.name}
                </div>
              )}
              <div>
                <h1 className="text-2xl font-bold text-neutral-50">{brand.name}</h1>
                {brand.description && (
                  <p className="text-sm text-neutral-400 mt-1">
                    {brand.description}
                  </p>
                )}
              </div>
            </div>
          </div>
          <BackButton />
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
          {products.items.length === 0 ? (
            <div className="col-span-full flex flex-col items-center justify-center py-20">
              <div className="w-16 h-16 rounded-full bg-neutral-800 flex items-center justify-center text-neutral-600 mb-4">
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2-2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <h3 className="text-lg font-bold text-neutral-100 mb-2">
                محصولی یافت نشد
              </h3>
              <p className="text-neutral-500 text-center max-w-md">
                این برند در حال حاضر محصول فعالی ندارد.
              </p>
              <Link
                href="/products"
                className="mt-4 inline-flex px-5 py-2 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
              >
                مشاهده همه محصولات
              </Link>
            </div>
          ) : products.items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </main>
    </div>
  );
}
