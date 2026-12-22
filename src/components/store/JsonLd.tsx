/**
 * JsonLd — SEO Schema Markup (JSON-LD) as a **server-safe** component.
 *
 * No hooks: renders a `<script type="application/ld+json">` tag directly so it
 * is present in the server HTML (no client JS needed for crawlers).
 *
 * Supported types:
 *   - Organization / Store  → `/`
 *   - Product               → `/products/[slug]` (emits Product + BreadcrumbList)
 *   - Article               → `/blog/[slug]`
 *   - FAQPage               → `/faq`
 *
 * Usage:
 *   <JsonLd type="Organization" data={{ name: "موبوتک" }} />
 *   <JsonLd type="Product" data={product} breadcrumbs={[{ name, url }]} />
 *   <JsonLd type="Article" data={article} />
 *   <JsonLd type="FAQPage" data={{ faqs }} />
 */
import { parsePhoneNumbers } from "@/lib/contact-template";

interface JsonLdBreadcrumb {
  name: string;
  url: string;
}

interface JsonLdProps {
  type: "Organization" | "Store" | "Product" | "Article" | "FAQPage";
  /** Any plain object DTO (interfaces are accepted — cast internally). */
  data: object;
  breadcrumbs?: JsonLdBreadcrumb[];
}

const SITE_URL = "https://mobotec.ir";

/** Strips a value down to something JSON.stringify-safe and useful. */
function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function safeJsonLd(payload: Record<string, unknown>): string {
  // Escape `<` so `</script>` inside content cannot break out of the tag.
  return JSON.stringify(payload).replace(/</g, "\\u003c");
}

function buildOrganization(
  data: Record<string, unknown>,
): Record<string, unknown> {
  const logoFileId = str(data.logoFileId);
  const rawPhone = str(data.phoneNumber ?? data.contactPhone);
  // schema.org `telephone` is a single value: use the first parsed number so
  // legacy multi-number values ("0910… - 0912…") never leak hyphens.
  const phone = rawPhone ? parsePhoneNumbers(rawPhone)[0] : undefined;
  const address = str(data.address ?? data.contactAddress);

  const organization: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": data.isStore === false ? "Organization" : "Store",
    "@id": `${SITE_URL}/#organization`,
    name: str(data.name) ?? "موبوتک",
    url: SITE_URL,
    logo: logoFileId ? `${SITE_URL}/api/media/${logoFileId}` : undefined,
    description: str(data.description),
    telephone: phone,
    address: address
      ? {
          "@type": "PostalAddress",
          streetAddress: address,
          addressLocality: str(data.city) ?? "تهران",
          addressCountry: "IR",
        }
      : undefined,
    sameAs: Array.isArray(data.sameAs) ? data.sameAs : undefined,
    contactPoint: phone
      ? {
          "@type": "ContactPoint",
          telephone: phone,
          contactType: "customer service",
          availableLanguage: ["fa", "en"],
        }
      : undefined,
  };

  // Drop undefined values so crawlers get clean JSON-LD.
  return JSON.parse(JSON.stringify(organization)) as Record<string, unknown>;
}

function buildBreadcrumb(breadcrumbs: JsonLdBreadcrumb[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbs.map((crumb, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: crumb.name,
      item: crumb.url.startsWith("http")
        ? crumb.url
        : `${SITE_URL}${crumb.url}`,
    })),
  };
}

function buildProduct(data: Record<string, unknown>): Record<string, unknown> {
  const price = num(data.price);
  const compareAtPrice = num(data.compareAtPrice);
  const images = Array.isArray(data.images)
    ? (data.images as Array<{ fileId?: string | null }>)
    : [];
  const brand = (data.brand ?? {}) as { name?: string };
  const category = (data.category ?? {}) as { name?: string };
  const slug = str(data.slug) ?? "";

  const offer: Record<string, unknown> = {
    "@type": "Offer",
    // Site prices are Toman; IRR (Rial) = Toman x10.
    price: price != null ? price * 10 : 0,
    priceCurrency: "IRR",
    itemCondition: "https://schema.org/NewCondition",
    availability: data.isAvailable
      ? "https://schema.org/InStock"
      : "https://schema.org/OutOfStock",
    seller: { "@type": "Organization", name: "موبوتک" },
  };

  if (compareAtPrice != null && price != null && compareAtPrice > price) {
    offer.priceSpecification = {
      "@type": "PriceSpecification",
      price: compareAtPrice * 10,
      priceCurrency: "IRR",
    };
  }

  return {
    "@type": "Product",
    "@id": `${SITE_URL}/products/${slug}#product`,
    name: str(data.name) ?? str(data.title),
    sku: str(data.sku),
    description:
      str(data.shortDescription) ?? str(data.fullDescription) ?? undefined,
    image: images
      .filter((img) => typeof img.fileId === "string" && img.fileId)
      .slice(0, 8)
      .map((img) => `${SITE_URL}/api/media/${img.fileId}`),
    brand: {
      "@type": "Brand",
      name: str(brand.name) ?? "موبوتک",
    },
    category: str(category.name),
    offers: price != null ? offer : undefined,
  };
}

function buildArticle(data: Record<string, unknown>): Record<string, unknown> {
  const seo = (data.seo ?? {}) as { description?: unknown };
  const coverFileId = str(data.coverFileId);

  return {
    "@type": "Article",
    "@id": `${SITE_URL}/blog/${str(data.slug) ?? ""}#article`,
    headline: str(data.title),
    description: str(seo.description) ?? str(data.title),
    image: coverFileId ? [`${SITE_URL}/api/media/${coverFileId}`] : undefined,
    datePublished: str(data.publishedAt) ?? undefined,
    dateModified: str(data.updatedAt) ?? undefined,
    author: {
      "@type": "Person",
      name: str(data.authorName) ?? "موبوتک",
    },
    publisher: {
      "@type": "Organization",
      name: "موبوتک",
      url: SITE_URL,
    },
    mainEntityOfPage: `${SITE_URL}/blog/${str(data.slug) ?? ""}`,
    keywords: Array.isArray(data.tags)
      ? (data.tags as string[]).join(", ")
      : undefined,
  };
}

function buildFaqPage(data: Record<string, unknown>): Record<string, unknown> {
  const faqs = Array.isArray(data.faqs)
    ? (data.faqs as Array<{ question: string; answer: string }>)
    : [];

  return {
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

export default function JsonLd({ type, data, breadcrumbs }: JsonLdProps) {
  const source = data as Record<string, unknown>;
  const nodes: Array<Record<string, unknown>> = [];

  if (type === "Organization" || type === "Store") {
    nodes.push(buildOrganization(source));
  } else if (type === "Product") {
    nodes.push(buildProduct(source));
    if (breadcrumbs && breadcrumbs.length > 0) {
      nodes.push(buildBreadcrumb(breadcrumbs));
    }
  } else if (type === "Article") {
    nodes.push(buildArticle(source));
  } else if (type === "FAQPage") {
    nodes.push(buildFaqPage(source));
  }

  if (nodes.length === 0) return null;

  const payload =
    nodes.length === 1 && !nodes[0]["@graph"]
      ? { "@context": "https://schema.org", ...nodes[0] }
      : { "@context": "https://schema.org", "@graph": nodes };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLd(payload) }}
    />
  );
}
