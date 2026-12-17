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
