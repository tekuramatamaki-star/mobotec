/**
 * src/app/sitemap.ts — Dynamic sitemap for Mobotech.
 *
 * Only LIVE, real routes are listed:
 *   - `/`                              priority 1.0
 *   - `/products`, `/blog`, `/faq`, `/contact`          priority 0.9
 *   - published `/category/[slug]`, `/brand/[slug]`,
 *     `/products/[slug]`, `/blog/[slug]`                priority 0.8
 *   - published `/pages/[slug]`                         priority 0.6
 *
 * Legacy/dead paths (`/content/*`, `/categories/*`, `/brands/*`,
 * `/articles/*`) are intentionally absent — they 301-redirect to their live
 * equivalents via `redirects()` in `next.config.ts`, and a redirect target
 * must never be listed twice. Every URL is deduplicated by path.
 *
 * Gracefully returns the static routes only if the DB is unreachable during
 * build (env-less builds).
 */
import { getPrisma } from "@/lib/prisma";

import type { MetadataRoute } from "next";

const BASE_URL = "https://mobotec.ir";

type Priority = 0.6 | 0.8 | 0.9 | 1;

interface Entry {
  path: string;
  priority: Priority;
  lastModified?: Date | null;
  changeFrequency: "weekly" | "monthly";
}

const formatUrl = (entry: Entry): MetadataRoute.Sitemap[number] => ({
  url: `${BASE_URL}${entry.path}`,
  lastModified: entry.lastModified ?? undefined,
  changeFrequency: entry.changeFrequency,
  priority: entry.priority,
});

/** Static, always-live storefront routes. */
const STATIC_ENTRIES: Entry[] = [
  { path: "/", priority: 1.0, lastModified: new Date(), changeFrequency: "weekly" },
  { path: "/products", priority: 0.9, lastModified: new Date(), changeFrequency: "weekly" },
  { path: "/blog", priority: 0.9, lastModified: new Date(), changeFrequency: "weekly" },
  { path: "/faq", priority: 0.9, lastModified: new Date(), changeFrequency: "weekly" },
  { path: "/contact", priority: 0.9, lastModified: new Date(), changeFrequency: "weekly" },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Deduplicated by path — a route can only ever appear once.
  const seen = new Set<string>();
  const entries: MetadataRoute.Sitemap = [];

  const push = (entry: Entry) => {
    if (seen.has(entry.path)) return;
    seen.add(entry.path);
    entries.push(formatUrl(entry));
  };

  for (const entry of STATIC_ENTRIES) push(entry);

  try {
    const [products, categories, brands, pages, articles] = await Promise.all([
      getPrisma().product.findMany({
        where: { deletedAt: null, status: "PUBLISHED" },
        select: { slug: true, updatedAt: true },
        take: 1000,
      }),
      getPrisma().category.findMany({
        where: { deletedAt: null, isActive: true },
        select: { slug: true, updatedAt: true },
        take: 500,
      }),
      getPrisma().brand.findMany({
        where: { deletedAt: null, isActive: true },
        select: { slug: true, updatedAt: true },
        take: 500,
      }),
      getPrisma().page.findMany({
        where: { deletedAt: null, status: "PUBLISHED" },
        select: { slug: true, updatedAt: true },
        take: 500,
      }),
      getPrisma().article.findMany({
        where: { deletedAt: null, status: "PUBLISHED" },
        select: { slug: true, updatedAt: true },
        take: 500,
      }),
    ]);

    for (const p of products) {
      push({
        path: `/products/${p.slug}`,
        priority: 0.8,
        lastModified: p.updatedAt,
        changeFrequency: "weekly",
      });
    }
    for (const c of categories) {
      push({
        path: `/category/${c.slug}`,
        priority: 0.8,
        lastModified: c.updatedAt,
        changeFrequency: "weekly",
      });
    }
    for (const b of brands) {
      push({
        path: `/brand/${b.slug}`,
        priority: 0.8,
        lastModified: b.updatedAt,
        changeFrequency: "weekly",
      });
    }
    for (const a of articles) {
      push({
        path: `/blog/${a.slug}`,
        priority: 0.8,
        lastModified: a.updatedAt,
        changeFrequency: "weekly",
      });
    }
    for (const pg of pages) {
      push({
        path: `/pages/${pg.slug}`,
        priority: 0.6,
        lastModified: pg.updatedAt,
        changeFrequency: "monthly",
      });
    }
  } catch {
    // DB unreachable during build — return the static routes only.
  }

  return entries;
}
