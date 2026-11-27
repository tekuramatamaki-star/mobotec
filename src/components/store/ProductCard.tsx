/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

/**
 * ProductCard — Matches the reference card layout in Black & Yellow dark styling:
 *   - Square image container via /api/media/[fileId]
 *   - Brand label
 *   - 2-line clamped Persian title
 *   - Discount percentage badge (when compareAtPrice > price)
 *   - Crossed-out old price + bold Toman price or «استعلام قیمت»
 *   - Links to /products/[slug]
 */
import Link from "next/link";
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
    <article className="flex flex-col h-full rounded-xl border border-neutral-800 bg-neutral-900 overflow-hidden transition-all hover:border-yellow-400/50">
      <Link href={`/products/${product.slug}`} className="block">
        {/* Image container */}
        <div className="relative h-48 w-full overflow-hidden bg-neutral-800">
          {product.imageFileId ? (
            <img
              src={`/api/media/${product.imageFileId}`}
              alt={product.name}
              className="w-full h-full object-cover transition-transform hover:scale-105"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-neutral-600">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
          )}
          {hasDiscount && (
            <span className="absolute top-2 right-2 px-2 py-1 bg-red-500 text-red-50 text-xs font-bold rounded">
              −{product.discountPercent}%
            </span>
          )}
          {!product.isAvailable && (
            <span className="absolute top-2 left-2 px-2 py-1 bg-neutral-700 text-neutral-300 text-xs font-bold rounded">
              ناموجود
            </span>
          )}
        </div>

        {/* Brand label */}
        {product.brandName && (
          <div className="px-4 py-2">
            <span className="text-[10px] font-medium text-neutral-500 uppercase tracking-wider">
              {product.brandName}
            </span>
          </div>
        )}

        {/* Title */}
        <div className="px-4 py-1">
          <h3 className="text-sm font-medium text-neutral-200 line-clamp-2 leading-tight">
            {product.name}
          </h3>
        </div>

        {/* Price / CTA */}
        <div className="px-4 pb-3 flex items-end justify-between gap-2">
          {showPrice ? (
            <>
              <span className="text-base font-bold text-neutral-100">
                {formatToman(product.price)}
              </span>
              {oldPrice && oldPrice > (product.price ?? 0) && (
                <span className="text-xs text-neutral-500 line-through">
                  {formatToman(oldPrice)}
                </span>
              )}
            </>
          ) : (
            <span className="text-xs text-yellow-400 font-medium">
              استعلام قیمت
            </span>
          )}
        </div>
      </Link>
    </article>
  );
}
