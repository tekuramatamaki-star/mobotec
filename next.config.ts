import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: false,
  partialPrefetching: false,
  /* Do not advertise the framework in the `X-Powered-By` response header. */
  poweredByHeader: false,
  /**
   * Image optimization (mobile payload fix).
   *
   * The storefront renders Telegram-backed media through `/api/media/[fileId]`
   * (same-origin, so no `remotePatterns` entry is needed). Optimized variants
   * are served as AVIF/WebP and kept for a full year, matching the immutable
   * `Cache-Control` the media proxy already sets on the originals.
   */
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 31536000,
  },
  async redirects() {
    /**
     * Permanent (301) redirects from the legacy URL scheme to the live
     * storefront routes. Order matters: Next matches top-down, so the exact
     * `/content/*` mappings must precede any generic pattern.
     */
    return [
      // Static legacy pages
      { source: "/about", destination: "/pages/about-us", permanent: true },
      { source: "/content/about-us", destination: "/pages/about-us", permanent: true },
      { source: "/content/contact-us", destination: "/contact", permanent: true },
      { source: "/content/terms", destination: "/pages/terms", permanent: true },
      { source: "/content/privacy-policy", destination: "/pages/privacy", permanent: true },
      { source: "/content/shipping-returns", destination: "/pages/warranty", permanent: true },
      // Collection → canonical collection
      { source: "/categories/:slug", destination: "/category/:slug", permanent: true },
      { source: "/brands/:slug", destination: "/brand/:slug", permanent: true },
      // Article → blog post
      { source: "/articles/:slug", destination: "/blog/:slug", permanent: true },
      // Product slugs renamed for SEO (2026-12-22): old slug → clean slug
      { source: "/products/product-mxxfjmpb", destination: "/products/anker-k20i", permanent: true },
      { source: "/products/product-mxyf0zxn", destination: "/products/anker-r50i-nc", permanent: true },
      { source: "/products/r50i", destination: "/products/anker-r50i", permanent: true },
      { source: "/products/t13-anc", destination: "/products/qcy-t13-anc", permanent: true },
      { source: "/products/t13x", destination: "/products/qcy-t13x", permanent: true },
      { source: "/products/t13-anc2", destination: "/products/qcy-t13-anc2", permanent: true },
      { source: "/products/50000", destination: "/products/porodo-pb061-powerbank-50000mah", permanent: true },
      { source: "/products/30000", destination: "/products/porodo-piano-powerbank-30000mah", permanent: true },
      { source: "/products/20000", destination: "/products/green-lion-rome-powerbank-10000mah", permanent: true },
      { source: "/products/20000-2", destination: "/products/green-lion-boston-powerbank-20000mah", permanent: true },
      { source: "/products/20000-3", destination: "/products/green-lion-container-powerbank-20000mah", permanent: true },
      { source: "/products/10000", destination: "/products/green-lion-container-powerbank-10000mah", permanent: true },
      { source: "/products/product-mxyrt84z", destination: "/products/green-lion-thunder-3d-speaker", permanent: true },
      { source: "/products/product-mxys1ka0", destination: "/products/green-lion-palma-pro-speaker", permanent: true },
      { source: "/products/product-mxysq674", destination: "/products/green-lion-wave-20-speaker-powerbank", permanent: true },
      { source: "/products/product-mxyte5yh", destination: "/products/green-lion-parma-speaker", permanent: true },
      { source: "/products/product-mxyvfnt5", destination: "/products/north-plus-subwoofer-speaker", permanent: true },
      { source: "/products/product-mxyvo82l", destination: "/products/north-plus-fabric-portable-speaker", permanent: true },
      { source: "/products/product-mxywfls0", destination: "/products/north-plus-led-handle-speaker", permanent: true },
      { source: "/products/product-mxywm1cl", destination: "/products/porodo-vibe-bar-speaker", permanent: true },
      { source: "/products/product-mxywpyi7", destination: "/products/porodo-mini-vibe-box-speaker", permanent: true },
      { source: "/products/product-mxzub2l6", destination: "/products/green-lion-gt-fit-smartwatch-black", permanent: true },
      { source: "/products/product-mxzuhkot", destination: "/products/green-lion-gt-fit-smartwatch-purple", permanent: true },
      { source: "/products/product-mxzutpvi", destination: "/products/green-lion-ultra-lite-smartwatch", permanent: true },
      { source: "/products/product-mxzv24r5", destination: "/products/green-lion-ultra-curve-smartwatch", permanent: true },
      { source: "/products/product-mxzv8nn0", destination: "/products/green-lion-ultimate-41-smartwatch-pink", permanent: true },
      { source: "/products/product-mxzvezcl", destination: "/products/green-lion-ultimate-41-smartwatch-black", permanent: true },
      { source: "/products/product-mxzvn73t", destination: "/products/green-lion-ultimate-46-smartwatch", permanent: true },
      // Product slugs renamed for SEO (2026-12-24): old slug → clean slug
      { source: "/products/product-my195sbr", destination: "/products/ninja-blast-portable-blender", permanent: true },
      { source: "/products/product-my18vbwp", destination: "/products/green-lion-mens-grooming-kit", permanent: true },
      { source: "/products/product-my18nyfk", destination: "/products/green-lion-trim-master-gl-tm40", permanent: true },
      { source: "/products/product-my18h4mo", destination: "/products/green-lion-jumbo-fragrance-diffuser", permanent: true },
      { source: "/products/product-my1895fp", destination: "/products/green-lion-muscle-care-massage-gun", permanent: true },
      { source: "/products/product-my182h6s", destination: "/products/porodo-electric-air-inflator", permanent: true },
      { source: "/products/product-my17w0vv", destination: "/products/green-lion-storm-grip-jet-fan", permanent: true },
      { source: "/products/product-my17prds", destination: "/products/porodo-smart-sonic-electric-toothbrush", permanent: true },
      { source: "/products/product-my17jffu", destination: "/products/green-lion-sonic-plus-electric-toothbrush", permanent: true },
      // Product slugs renamed for SEO (2026-12-24, batch 2): old slug → clean slug
      { source: "/products/product-my19ckfo", destination: "/products/green-lion-air-mattress-gmt-190", permanent: true },
      { source: "/products/product-my19rjh0", destination: "/products/green-lion-tray-mate-2-in-1-cup-holder", permanent: true },
      { source: "/products/product-my1ab3zy", destination: "/products/green-lion-menstrual-heating-massager", permanent: true },
      { source: "/products/product-my1aftiw", destination: "/products/green-lion-trim-core-3-gl-tm38", permanent: true },
      { source: "/products/product-my1apmyw", destination: "/products/green-lion-juice-mate-portable-blender", permanent: true },
      { source: "/products/product-my1b38pl", destination: "/products/green-lion-superfast-charger-140w-pd", permanent: true },
      // Product slugs renamed for SEO (2026-12-27): old slug → clean slug
      { source: "/products/product-my5is6y5", destination: "/products/green-lion-gm-91x-wireless-microphone", permanent: true },
      { source: "/products/product-my5j01hy", destination: "/products/green-lion-gm-65x-wireless-microphone", permanent: true },
      { source: "/products/product-my5j6f17", destination: "/products/green-lion-duo-cast-lightning-wireless-microphone", permanent: true },
      { source: "/products/product-my5jaozg", destination: "/products/d-link-dwr-930m-4g-pocket-modem", permanent: true },
      { source: "/products/product-my5ji6rz", destination: "/products/apple-40w-dynamic-power-adapter-60w-max", permanent: true },
      { source: "/products/lightning-usb-a", destination: "/products/apple-lightning-to-usb-a-cable-1m", permanent: true },
      { source: "/products/product-my5u7rim", destination: "/products/samsung-60w-usb-c-super-fast-charging-2-wall-charger", permanent: true },
      { source: "/products/zolo-usb-c", destination: "/products/anker-zolo-20w-usb-c-wall-charger", permanent: true },
      { source: "/products/anker-nano", destination: "/products/anker-nano-a121d-45w-smart-display-usb-c-charger", permanent: true },
      { source: "/products/anker-nano-45w-usb-c", destination: "/products/anker-nano-45w-usb-c-wall-charger", permanent: true },
      { source: "/products/product-my5unh9b", destination: "/products/apple-usb-a-power-adapter", permanent: true },
      { source: "/products/product-my5v1914", destination: "/products/samsung-45w-usb-c-super-fast-charging-2-wall-charger", permanent: true },
      { source: "/products/usb-c", destination: "/products/apple-usb-c-to-lightning-cable-1m", permanent: true },
      { source: "/products/product-my5uwaks", destination: "/products/apple-20w-usb-c-power-adapter", permanent: true },
      { source: "/products/product-my5v7l0s", destination: "/products/samsung-25w-duo-usb-c-wall-charger", permanent: true },
      { source: "/products/s25", destination: "/products/samsung-usb-c-cable-s25", permanent: true },
      { source: "/products/anker-zolo-30w", destination: "/products/anker-zolo-30w-a2698-white", permanent: true },
      { source: "/products/voltme-revo", destination: "/products/voltme-revo-wall-charger-black", permanent: true },
      // Blog slug renamed for SEO (2026-12-27)
      { source: "/blog/article-mxk4lmvs", destination: "/blog/powerbank-buying-guide-7-tips", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains",
          },
          {
            // Report-only first: browsers log violations to the console
            // without blocking anything, so a wrong directive can never
            // break images/scripts. Promote to the enforcing
            // "Content-Security-Policy" header once a clean period passes.
            // 'unsafe-inline' is required by Next.js inline bootstrap
            // scripts/styles and the font warm-up script in app/layout.
            // img/media allow blob:/data: (admin upload previews, CSV/blob
            // downloads) and the Paasta S3 host (s3_ media ids); media also
            // allows https: because employer video URLs may be external.
            key: "Content-Security-Policy-Report-Only",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https://s3.neda1.paasta.app",
              "media-src 'self' blob: https:",
              "font-src 'self' data:",
              "connect-src 'self'",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "object-src 'none'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
