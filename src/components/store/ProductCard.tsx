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
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900 transition-colors hover:border-yellow-400/60">
      <Link href={`/products/${product.slug}`} className="flex h-full flex-col">
        {/* Image frame — inset with margin, rounded, dark backdrop for box
            shots. Fixed square aspect + fill image = CLS-free; object-top
            crops the reflection strip in distant view (full image in zoom). */}
        <div className="shrink-0 p-2 pb-0 sm:p-3 sm:pb-0">
          <div className="relative aspect-[8/9] w-full overflow-hidden rounded-xl bg-neutral-800">
            {product.imageFileId ? (
              <Image
                src={`/api/media/${product.imageFileId}`}
                alt={product.name}
                fill
                sizes="(max-width: 639px) 46vw, (max-width: 1023px) 31vw, 280px"
                quality={75}
                loading="lazy"
                className="object-cover object-top scale-[0.90] origin-top [clip-path:inset(0_0_14%_0)] transition-transform duration-300 hover:scale-[1.0]"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-neutral-800 text-neutral-400">
                <svg className="h-8 w-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
            )}
            {/* Bottom mask: hides any reflection sliver under the box */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-neutral-800" />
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
        <div className="relative z-10 mt-1 flex flex-1 flex-col gap-1.5 bg-neutral-900 p-2.5 pt-2 sm:p-3 sm:pt-2.5">
          {product.brandName && (
            <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-500">
              {product.brandName}
            </span>
          )}
          <h3 className="line-clamp-2 min-h-[2.5rem] break-words text-sm font-medium leading-5 text-neutral-100 [unicode-bidi:plaintext]">
            {product.name}
          </h3>

          {/* Price pinned to card bottom in grids; auto height in sliders */}
          <div className="mt-auto flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 pt-1.5">
            {showPrice ? (
              <>
                <span className="text-[15px] font-bold text-neutral-50 sm:text-base">
                  {formatToman(product.price).replace(" تومان", "")}{" "}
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
          </div>
        </div>
      </Link>
    </article>
  );
}
