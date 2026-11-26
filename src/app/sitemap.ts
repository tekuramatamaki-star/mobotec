/**
 * src/app/sitemap.ts — Dynamic sitemap for Mobotech.
 *
 * Reads published Products, Categories, Brands, Pages, and Articles from DB.
 * Gracefully returns minimal defaults (just homepage) if DB is unreachable
 * during build (env-less builds).
 */
import { getPrisma } from "@/lib/prisma";

import type { MetadataRoute } from "next";

const BASE_URL = "https://mobotec.ir";

const formatUrl = (path: string, lastMod?: Date | null): MetadataRoute.Sitemap[number] => ({
  url: `${BASE_URL}${path}`,
  lastModified: lastMod ?? undefined,
  changeFrequency: "weekly",
  priority: 0.7,
});

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    formatUrl("/", new Date()),
    formatUrl("/content/about-us", new Date()),
    formatUrl("/content/contact-us", new Date()),
  ];

  try {
    const [products, categories, brands, pages, articles] =
      await Promise.all([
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
      entries.push(formatUrl(`/products/${p.slug}`, p.updatedAt));
    }
    for (const c of categories) {
      entries.push(formatUrl(`/categories/${c.slug}`, c.updatedAt));
    }
    for (const b of brands) {
      entries.push(formatUrl(`/brands/${b.slug}`, b.updatedAt));
    }
    for (const pg of pages) {
      entries.push(formatUrl(`/content/${pg.slug}`, pg.updatedAt));
    }
    for (const a of articles) {
      entries.push(formatUrl(`/articles/${a.slug}`, a.updatedAt));
    }
  } catch {
    // DB unreachable during build — return minimal defaults above
  }

  return entries;
}