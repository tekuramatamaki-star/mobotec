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
        ],
      },
    ];
  },
};

export default nextConfig;
