import { mediaUrl } from "@/lib/media";
/**
 * ProductCard — Matches the reference card layout in Black & Yellow dark styling:
 *   - Square image container via /api/media/[fileId]
 *   - Brand label
 *   - 2-line clamped Persian title
 *   - Discount percentage badge (when compareAtPrice > price)
 *   - Crossed-out old price + bold Toman price or «استعلام قیمت»
 *   - Links to /products/[slug]
 *
 * Server component: it has no state/effects, so keeping it out of the client
 * bundle removes ~12 cards worth of hydration work from every product grid
 * (measurable TBT win on mobile).
 */
import Link from "next/link";
import Image from "next/image";
import { formatToman } from "@/lib/persian";

interface ProductCardProps {
  product: {
    id: string;
    name: string;
    slug: string;
    brandName: string | null;
    price: number | null;
    compareAtPrice: number | null;
    showPrice: boolean;
    isAvailable: boolean;
    imageFileId: string | null;
    imageStorageProvider: string;
    discountPercent: number | null;
  };
}

export default function ProductCard({ product }: ProductCardProps) {
  const showPrice = product.showPrice && product.price != null && product.isAvailable;
  const oldPrice = product.compareAtPrice ?? null;
  const hasDiscount = product.discountPercent != null && product.discountPercent > 0;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.06] bg-zinc-900/55 hover:bg-zinc-900/80 transition-all duration-200 hover:-translate-y-0.5 hover:border-yellow-400/60 hover:shadow-[0_10px_28px_-12px_rgba(250,204,21,0.18)]">
      <Link href={`/products/${product.slug}`} className="flex h-full flex-col">
        {/* Image frame — inset with margin, rounded, dark backdrop for box
            shots. Fixed square aspect + fill image = CLS-free; object-top
            crops the reflection strip in distant view (full image in zoom). */}
        <div className="relative aspect-square w-full shrink-0 overflow-hidden bg-zinc-950 bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.06),transparent_70%)]">
          <div className="relative h-full w-full overflow-hidden">
            {product.imageFileId ? (
              <Image
                src={mediaUrl(product.imageFileId)}
                alt={product.name}
                fill
                sizes="(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 25vw"
                quality={75}
                loading="lazy"
                className="object-contain object-center p-2.5 transition-transform duration-500 ease-out group-hover:scale-[1.04]"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-neutral-800 text-neutral-400">
                <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
            )}
            {hasDiscount && (
              <span className="absolute right-2 top-2 rounded-md bg-red-500 px-2 py-0.5 text-xs font-bold text-red-50">
                −{(product.discountPercent ?? 0).toLocaleString("fa-IR")}٪
              </span>
            )}
            {!product.isAvailable && (
              <span className="absolute left-2 top-2 rounded-md bg-neutral-900/80 px-2 py-0.5 text-xs font-bold text-neutral-200">
                ناموجود
              </span>
            )}
          </div>
        </div>

        {/* Text block — clearly below the frame, no overlap */}
        <div className="relative z-10 flex flex-1 flex-col gap-2 p-3 sm:p-3.5">
          <span className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-400/90">
            <span className={`h-1.5 w-1.5 rounded-full ${product.isAvailable ? "bg-emerald-400" : "bg-zinc-500"}`} />
            <span className={product.isAvailable ? "" : "text-zinc-500"}>{product.isAvailable ? "موجود" : "ناموجود"}</span>
          </span>
          {product.brandName && (
            <span className="-mb-1 text-[11px] font-medium leading-4 text-zinc-300">
              {product.brandName}
            </span>
          )}
          <h3 title={product.name} className="line-clamp-3 min-h-[3.75rem] break-words text-right text-[13px] font-medium leading-5 text-zinc-100 [unicode-bidi:plaintext] sm:text-sm">
            {product.name}
          </h3>

          {/* Price pinned to card bottom in grids; auto height in sliders */}
          <div className="mt-auto flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-2.5">
            {showPrice ? (
              <>
                <span className="inline-flex items-baseline gap-1 whitespace-nowrap text-[15px] font-bold text-neutral-50 sm:text-base">
                  {formatToman(product.price).replace(" تومان", "")}
                  <span className="text-[11px] font-medium text-neutral-400">تومان</span>
                </span>
                {oldPrice && oldPrice > (product.price ?? 0) && (
                  <span className="text-xs text-neutral-500 line-through">
                    {formatToman(oldPrice)}
                  </span>
                )}
              </>
            ) : (
              <span className="text-xs font-medium text-yellow-400">
                استعلام قیمت
              </span>
            )}
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-800/90 text-zinc-300 transition-colors group-hover:bg-yellow-400 group-hover:text-zinc-950 sm:hidden" aria-hidden="true">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            </span>
          </div>
          <span className="mt-2 hidden w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-800/80 py-2 text-xs font-medium text-zinc-200 transition-colors group-hover:bg-yellow-400 group-hover:text-zinc-950 sm:flex">
            مشاهده و استعلام
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          </span>
        </div>
      </Link>
    </article>
  );
}
