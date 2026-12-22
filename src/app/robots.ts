/**
 * src/app/robots.ts — Dynamic robots.txt for Mobotech.
 *
 * Reads global SEO settings from SiteSetting (key: seo.global) to determine
 * index/noindex. Gracefully returns minimal defaults if the DB is unreachable
 * during build (env-less builds).
 */
import { getPrisma } from "@/lib/prisma";

import type { MetadataRoute } from "next";

const DEFAULT_BASE_URL = "https://mobotec.ir";

export default async function robots(): Promise<MetadataRoute.Robots> {
  let indexEnabled = true;
  let baseUrl = DEFAULT_BASE_URL;

  try {
    const row = await getPrisma().siteSetting.findUnique({
      where: { key: "seo.global" },
      select: { publishedValue: true },
    });

    if (row?.publishedValue) {
      const value = row.publishedValue as
        | { indexEnabled?: boolean; canonicalBaseUrl?: string | null }
        | undefined;

      baseUrl = value?.canonicalBaseUrl ?? DEFAULT_BASE_URL;
      indexEnabled = value?.indexEnabled ?? true;
    }
  } catch {
    // DB unreachable during build — use minimal defaults
  }

  return {
    rules: [
      {
        userAgent: "*",
        ...(indexEnabled
          ? { allow: "/", disallow: ["/admin/", "/api/"] }
          : { disallow: "/" }),
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}