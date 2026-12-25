import { mediaUrl } from "@/lib/media";
/**
 * Product Detail Page — `/products/[slug]`
 *
 * Server component that fetches full product data and renders:
 *   - Breadcrumb: خانه / دسته‌بندی / نام محصول
 *   - Interactive Image Gallery (ProductGallery)
 *   - Product Info & Pricing Box (brand badge, title, SKU, availability,
 *     Toman price + crossed-out compareAtPrice + discount badge,
 *     «تماس برای استعلام قیمت» when showPrice is false / price is null)
 *   - Smart Contact Buttons (ProductContactActions) — WhatsApp, Telegram,
 *     Phone, Eitaa, etc. using renderContactMessage + buildContactLink
 *     (hidden entirely when no product-page channel is configured)
 *   - Yellow CTA (ProductInquiryForm) opening the dynamic social channels
 *     box with a pre-filled inquiry message (wa.me / t.me deep links,
 *     clipboard copy for Instagram/Eitaa/Bale/Rubika)
 *   - Dynamic Technical Specifications Table + description + related products
 *   - Dynamic SEO Metadata via generateMetadata
 *
 * All DB queries via src/services/db/storefront-catalog.ts.
 */
import { getPublicProductBySlug } from "@/services/db/storefront-catalog";
import { getPublicSocialSettings } from "@/services/db/storefront";
import { collectSocialChannels, buildSocialLink, buildInquiryMessage } from "@/lib/contact-template";
import { notFound } from "next/navigation";
import { formatToman, toPersianDigits } from "@/lib/persian";
import { brandTitle } from "@/lib/seo";
import Link from "next/link";

import ProductCard from "@/components/store/ProductCard";
import HorizontalSlider from "@/components/store/HorizontalSlider";
import ProductGallery from "@/components/store/product/ProductGallery";
import ProductContactActions from "@/components/store/product/ProductContactActions";
import ProductInquiryForm from "@/components/store/product/ProductInquiryForm";
import JsonLd from "@/components/store/JsonLd";
import BackButton from "@/components/store/BackButton";
import MarkdownText from "@/components/store/MarkdownText";
import { ProductViewTracker } from "@/components/store/AnalyticsTracker";

interface ProductDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: ProductDetailPageProps) {
  const { slug } = await params;
  const product = await getPublicProductBySlug(slug);

  if (!product) {
    return {
      title: "محصول یافت نشد | موبوتک",
      description: "محصول مورد نظر یافت نشد.",
    };
  }

  const priceText = product.showPrice && product.price != null
    ? formatToman(product.price)
    : "استعلام قیمت";

  const seo = (product.seo ?? {}) as { title?: string; description?: string };
  return {
    title: seo.title || brandTitle(product.name),
    alternates: { canonical: `/products/${product.slug}` },
    description:
      seo.description ||
      product.shortDescription ||
      `خرید ${product.name} با قیمت ${priceText} از فروشگاه موبوتک.`,
    openGraph: {
      images: product.images[0]?.fileId
        ? [{ url: mediaUrl(product.images[0].fileId) }]
        : undefined,
    },
  };
}

export default async function ProductDetailPage({
  params,
}: ProductDetailPageProps) {
  const { slug } = await params;
  const [product, socialSettings] = await Promise.all([
    getPublicProductBySlug(slug),
    getPublicSocialSettings(),
  ]);

  if (!product) {
    return notFound();
  }

  // Only admin-configured (non-empty) social channels are passed to the CTA;
  // unconfigured platforms are never rendered. `origin` feeds {product_url}.
  const socialChannels = collectSocialChannels(
    socialSettings.socialLinks,
    product.contactChannels,
  );
  const origin = /^https?:\/\//i.test(socialSettings.domain)
    ? socialSettings.domain.replace(/\/+$/, "")
    : `https://${socialSettings.domain.replace(/^\/+|\/+$/g, "")}`;
  const productUrl = `${origin}/products/${product.slug}`;

  const whatsappChannel = socialChannels.find((c) => c.platform === "WHATSAPP");
  const phoneChannel = product.contactChannels.find((c) => c.type === "PHONE" && c.phoneNumber);
  const stickyMessage = buildInquiryMessage({ productName: product.name, sku: product.sku, priceText: product.showPrice && product.price != null ? formatToman(product.price) : "استعلام قیمت", productUrl, shopName: socialSettings.shopName }) + (product.sku ? `\nکد کالا: ${product.sku}` : "") + `\n${productUrl}`;
  const whatsappHref = whatsappChannel ? buildSocialLink("WHATSAPP", whatsappChannel.value, stickyMessage) : null;
  const phoneHref = phoneChannel?.phoneNumber ? `tel:${phoneChannel.phoneNumber.replace(/[^+\d]/g, "")}` : whatsappChannel ? `tel:+${whatsappChannel.value.replace(/\D/g, "").replace(/^0/, "98")}` : "/contact";
  const showPrice = product.showPrice && product.price != null && product.isAvailable;
  const productPrice = product.price;
  const productCompareAtPrice = product.compareAtPrice;
  const discountPercent =
    productPrice && productCompareAtPrice && productCompareAtPrice > productPrice
      ? Math.round(((productCompareAtPrice - productPrice) / productCompareAtPrice) * 100)
      : null;
  const breadcrumbPath = product.category
    ? [
        { name: "خانه", href: "/" },
        { name: "محصولات", href: "/products" },
        { name: product.category.name, href: `/category/${product.category.slug}` },
        { name: product.name, href: `/products/${product.slug}` },
      ]
    : [
        { name: "خانه", href: "/" },
        { name: "محصولات", href: "/products" },
        { name: product.name, href: `/products/${product.slug}` },
      ];

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] text-neutral-50">
      {/* Product + Breadcrumb structured data */}
      <JsonLd
        type="Product"
        data={product}
        breadcrumbs={breadcrumbPath.map((item) => ({
          name: item.name,
          url: item.href,
        }))}
      />
      {/* Non-blocking PRODUCT_VIEW analytics event */}
      <ProductViewTracker productId={product.id} />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 pb-36 lg:pb-6">
        {/* Breadcrumb + back arrow at the far physical left (end side in RTL) */}
        <div className="flex items-center justify-between gap-3 mb-3 lg:mb-6">
          <nav className="flex items-center gap-1 text-sm text-neutral-500 min-w-0">
            {breadcrumbPath.map((item, idx) => (
              <span key={item.href} className="flex items-center gap-1">
                {idx > 0 && <span className="text-neutral-700">/</span>}
                <Link
                  href={item.href}
                  className="text-neutral-400 hover:text-yellow-400 transition-colors"
                >
                  {item.name}
                </Link>
              </span>
            ))}
          </nav>
          <BackButton />
        </div>

        <div className="flex flex-col lg:grid lg:grid-cols-12 gap-5 lg:gap-8">
          {/* Left: Image Gallery */}
          <div className="order-1 lg:col-span-5">
            <ProductGallery images={product.images} productName={product.name} />
          </div>

          {/* Right: Info & Actions */}
          <div className="order-2 lg:col-span-7 space-y-4 lg:space-y-8">
            {/* Product header */}
            <div className="flex flex-col lg:flex-row lg:items-start gap-6">
              <div className="flex-1">
                {product.brand?.name && (
                  <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-yellow-400/10 text-yellow-400 text-xs font-semibold border border-yellow-400/20 mb-3">
                    {product.brand.name}
                  </span>
                )}
                <h1 className="text-2xl md:text-3xl font-bold text-neutral-50 mb-2 leading-tight">
                  {product.name}
                </h1>
                {product.sku && (
                  <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-neutral-500">
                    <span>کد کالا:</span>
                    {/^\d+$/.test(product.sku.trim()) ? (
                      <span className="[unicode-bidi:isolate]">{toPersianDigits(product.sku.trim())}</span>
                    ) : (
                      <span dir="ltr" className="inline-block [unicode-bidi:isolate]">{product.sku}</span>
                    )}
                  </p>
                )}
              </div>
              <div className="flex flex-col items-end">
                <span
                  className={`mb-3 inline-flex items-center gap-1.5 rounded border px-3 py-1 text-xs font-bold ${
                    product.isAvailable
                      ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                      : "border-red-500/20 bg-red-500/10 text-red-400"
                  }`}
                >
                  <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${product.isAvailable ? "bg-emerald-400" : "bg-red-400"}`} />
                  {product.isAvailable ? "موجود در انبار" : "ناموجود در انبار"}
                </span>
                {showPrice ? (
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold text-neutral-50">
                      {formatToman(product.price)}
                    </span>
                    {product.compareAtPrice &&
                      product.compareAtPrice > (product.price ?? 0) && (
                      <span className="text-lg text-neutral-500 line-through">
                        {formatToman(product.compareAtPrice)}
                      </span>
                    )}
                    {product.customBadge && (
                      <span className="ms-2 px-2 py-0.5 rounded bg-yellow-400 text-neutral-950 text-xs font-bold">
                        {product.customBadge}
                      </span>
                    )}
                    {discountPercent != null &&
                      discountPercent > 0 && (
                      <span className="ms-2 px-2 py-0.5 rounded bg-red-500 text-red-50 text-xs font-bold">
                        −{toPersianDigits(discountPercent)}٪
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-2 px-3 py-1 rounded bg-yellow-400/10 text-yellow-400 text-xs font-bold border border-yellow-400/20">
                    تماس برای استعلام قیمت
                  </span>
                )}
              </div>
            </div>

            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-y border-neutral-800/80 py-3 text-xs leading-6 text-neutral-400" aria-label="اطلاعات خرید">
              <span className={product.isAvailable ? "text-emerald-400" : "text-red-400"}>{product.isAvailable ? "موجود در انبار" : "ناموجود"}</span>
              <span aria-hidden="true" className="text-neutral-700">•</span>
              <span>{product.brand?.name ?? product.category?.name ?? "موبوتک"}</span>
              <span aria-hidden="true" className="text-neutral-700">•</span>
              <span>پاسخ‌گویی با تماس و پیام</span>
            </p>
            {/* Inline CTAs duplicate the liked sticky call/WhatsApp bar on mobile */}
            <div className="hidden space-y-5 lg:block lg:space-y-8">
            {/* Contact actions */}
            <ProductContactActions
              product={product}
              contactChannels={product.contactChannels}
            />

            {/* Inquiry CTA → configured social channels + pre-filled message */}
            <ProductInquiryForm
              product={product}
              socialChannels={socialChannels}
              productUrl={productUrl}
              shopName={socialSettings.shopName}
            />
            </div>

            {/* Specifications table */}
            {(product.specs.length > 0 ||
              (product.fullDescription &&
                product.fullDescription.length > 0)) && (
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
                <h3 className="text-lg font-bold text-neutral-300 mb-4">
                  {product.specs.length > 0 ? "مشخصات فنی" : "توضیحات محصول"}
                </h3>
                {product.specs.length > 0 && (
                  <table className="w-full text-sm">
                    <thead className="bg-neutral-800/50">
                      <tr>
                        <th className="text-right p-3 text-neutral-300">
                          ویژگی
                        </th>
                        <th className="text-right p-3 text-neutral-300">
                          مقدار
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-800/50">
                      {product.specs.map((spec) => (
                        <tr
                          key={spec.key}
                          className="hover:bg-neutral-800/30"
                        >
                          <td className="p-3 text-neutral-400">
                            {spec.label}
                          </td>
                          <td className="p-3 text-neutral-100">
                            <span className="dir-ltr inline-block">
                              {spec.value}
                            </span>
                            {spec.unit && spec.unit.trim() && (
                              <span className="text-neutral-500 text-xs">
                                {" "}
                                ({spec.unit})
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {product.fullDescription && (
                  <div className={product.specs.length > 0 ? "mt-6 pt-6 border-t border-neutral-800" : ""}>
                    {product.specs.length > 0 && (
                      <h4 className="text-sm font-bold text-neutral-300 mb-3">
                        توضیحات محصول
                      </h4>
                    )}
                    <div className="text-neutral-400 text-sm leading-relaxed">
                      <MarkdownText text={product.fullDescription} />
                    </div>
                  </div>
                )}
              </div>
            )}

            <section aria-labelledby="ordering-steps-title" className="py-2">
              <h3 id="ordering-steps-title" className="mb-4 text-base font-bold text-neutral-200">مراحل سفارش</h3>
              <ol className="space-y-4 text-sm leading-7 text-neutral-400">
                <li className="flex items-baseline gap-3">
                  <span dir="ltr" className="shrink-0 text-xs font-bold tracking-widest text-yellow-400">01</span>
                  <p><strong className="font-semibold text-neutral-200">تماس یا پیام</strong><span aria-hidden="true" className="mx-2 text-neutral-700">—</span>محصول را انتخاب کنید</p>
                </li>
                <li className="flex items-baseline gap-3">
                  <span dir="ltr" className="shrink-0 text-xs font-bold tracking-widest text-yellow-400">02</span>
                  <p><strong className="font-semibold text-neutral-200">تأیید موجودی و قیمت</strong><span aria-hidden="true" className="mx-2 text-neutral-700">—</span>با فروشگاه هماهنگ کنید</p>
                </li>
                <li className="flex items-baseline gap-3">
                  <span dir="ltr" className="shrink-0 text-xs font-bold tracking-widest text-yellow-400">03</span>
                  <p><strong className="font-semibold text-neutral-200">هماهنگی تحویل</strong><span aria-hidden="true" className="mx-2 text-neutral-700">—</span>جزئیات را از فروشگاه بپرسید</p>
                </li>
              </ol>
            </section>

            {/* Related products */}
            {product.relatedProducts.length > 0 && (
              <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-neutral-300">
                    محصولات مرتبط
                  </h3>
                  <Link
                    href={`/category/${product.category?.slug}`}
                    className="text-sm text-yellow-400 hover:text-yellow-300 font-medium"
                  >
                    مشاهده همه
                  </Link>
                </div>
                <HorizontalSlider
                  id="slider-related-products"
                  items={product.relatedProducts.map((rp) => (
                    <ProductCard key={rp.id} product={rp} />
                  ))}
                />
              </div>
            )}
          </div>
        </div>
      </main>
      <div className="fixed inset-x-0 bottom-12 z-40 border-t border-neutral-800 bg-neutral-950/95 px-3 py-2 backdrop-blur lg:hidden" style={{paddingBottom:"max(0.5rem, env(safe-area-inset-bottom))"}}>
        <div className="mx-auto flex max-w-xl items-center gap-2">
          <div className="min-w-0 flex-1"><p title={product.name} className="line-clamp-2 break-words text-right text-xs leading-5 text-neutral-400 [unicode-bidi:plaintext]">{product.name}</p><p className="text-sm font-bold text-neutral-50">{showPrice ? formatToman(product.price) : "استعلام قیمت"}</p></div>
          <a href={phoneHref} className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border border-neutral-700 px-4 py-2.5 text-sm font-semibold text-neutral-50">تماس</a>
          {whatsappHref && <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl bg-yellow-400 px-4 py-2.5 text-sm font-bold text-neutral-950">واتس‌اپ</a>}
        </div>
      </div>
    </div>
  );
}
