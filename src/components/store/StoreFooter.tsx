import { mediaUrl } from "@/lib/media";
/**
 * StoreFooter — Matches the reference footer layout:
 *   - 4-item trust strip (اصالت کالا، ارسال سریع، مشاوره تخصصی خرید، استعلام قیمت لحظه‌ای)
 *   - Brand column + dynamic social/contact icons
 *   - 2 link columns (راهنمای خرید، موبوتک)
 *   - Dynamic «ارتباط با ما» column (only rendering fields populated in Admin)
 *   - Mobotech copyright (© ۱۴۰۵ — تمامی حقوق برای فروشگاه موبوتک محفوظ است.)
 *
 * All store info read dynamically from SiteSetting + ContactChannel props.
 */
import Link from "next/link";
import Image from "next/image";

import { parsePhoneNumbers } from "@/lib/contact-template";
import { toPersianDigits } from "@/lib/persian";

/** Persian grouped display for a phone number (tel: href stays ASCII). */
function formatPhoneForDisplay(phone: string): string {
  return toPersianDigits(phone.replace(/^(\d{4})(\d{3})(\d{4})$/, "$1 $2 $3"));
}

/** Intrinsic size of the bundled fallback logo (`public/brand/logo-full.jpg`). */
const LOGO_WIDTH = 3584;
const LOGO_HEIGHT = 1184;

/** Persian names for the admin-configurable social link keys. */
const SOCIAL_LABELS: Record<string, string> = {
  whatsapp: "واتس‌اپ",
  telegram: "تلگرام",
  instagram: "اینستاگرام",
  eitaa: "ایتا",
  bale: "بله",
  rubika: "روبیکا",
  aparat: "آپارات",
  youtube: "یوتیوب",
  linkedin: "لینکدین",
  twitter: "ایکس (توییتر)",
  facebook: "فیسبوک",
  website: "وب‌سایت",
};

/** Persian fallback names for the contact-channel types. */
const CHANNEL_LABELS: Record<string, string> = {
  WHATSAPP: "واتس‌اپ",
  TELEGRAM: "تلگرام",
  INSTAGRAM: "اینستاگرام",
  EITAA: "ایتا",
  BALE: "بله",
  RUBIKA: "روبیکا",
  PHONE: "تماس تلفنی",
  OTHER: "شبکه اجتماعی",
};

/**
 * 44×44px tap target around the sleek 32px icon box — the visual stays
 * compact while the hit area meets WCAG 2.5.8 / mobile tap-size rules.
 * Icon-only links always carry a Persian `aria-label` (discernible name).
 */
function IconLink({
  href,
  label,
  external = false,
  children,
}: {
  href: string;
  label: string;
  external?: boolean;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      aria-label={label}
      title={label}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className="group flex h-11 w-11 items-center justify-center rounded-lg text-neutral-300 hover:text-yellow-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-400"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-800 transition-colors group-hover:border-yellow-400">
        {children}
      </span>
    </a>
  );
}

interface StoreFooterProps {
  shell: {
    footerDescription: string;
    footerContactPhone: string | null;
    footerContactEmail: string | null;
    footerContactAddress: string | null;
    footerCopyrightText: string;
    footerSocialLinks: Record<string, string>;
    shopName: string;
    logoFileId: string | null;
    logoStorageProvider: string;
    /** Intrinsic pixel size of the logo (explicit width/height → no CLS). */
    logoWidth: number | null;
    logoHeight: number | null;
  };
  footerChannels: {
    id: string;
    name: string;
    type: string;
    icon: string | null;
    link: string | null;
    phoneNumber: string | null;
    identifier: string | null;
    displayLocations: string[];
  }[];
}

/** 24×24 `currentColor` glyphs shared with the product page contact box. */
export const ICON_MAP: Record<string, React.ElementType> = {
  // Fallback for any social key the admin can save but this map has no glyph
  // for (e.g. a future network). Rendering `<undefined />` crashes the whole
  // homepage with "Element type is invalid", so a generic link icon is used
  // instead — the anchor itself always renders.
  LINK: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
    </svg>
  ),
  INSTAGRAM: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5Zm9.55 1.65a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 1.8A3.2 3.2 0 1 0 12 15.2 3.2 3.2 0 0 0 12 8.8Z" />
    </svg>
  ),
  WHATSAPP: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path d="M12.03 2C6.5 2 2 6.48 2 12c0 1.97.57 3.81 1.56 5.36L2.2 22l4.78-1.33A9.96 9.96 0 0 0 12.03 22C17.55 22 22 17.52 22 12S17.55 2 12.03 2Zm0 18.18c-1.66 0-3.22-.48-4.53-1.32l-.32-.2-2.84.79.76-2.77-.21-.34A8.14 8.14 0 0 1 3.82 12c0-4.52 3.68-8.18 8.21-8.18 4.52 0 8.19 3.66 8.19 8.18 0 4.52-3.67 8.18-8.19 8.18Zm4.49-6.13c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.56.12-.16.25-.64.8-.78.97-.14.16-.29.18-.53.06-.25-.12-1.04-.38-1.98-1.22-.73-.65-1.23-1.46-1.37-1.71-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.16.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.47c-.16 0-.43.06-.66.31-.23.25-.86.84-.86 2.05s.88 2.38 1.01 2.54c.12.16 1.74 2.66 4.21 3.73.59.25 1.05.41 1.4.52.59.19 1.13.16 1.55.1.47-.07 1.46-.6 1.67-1.17.21-.58.21-1.07.14-1.17-.06-.1-.23-.16-.47-.29Z" />
    </svg>
  ),
  TELEGRAM: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path d="M21.93 4.62a1.15 1.15 0 0 0-1.56-.96L2.88 10.45a1.1 1.1 0 0 0 .06 2.07l4.38 1.43 1.7 5.38c.19.6.94.79 1.38.34l2.47-2.5 4.46 3.28c.58.43 1.41.12 1.56-.58l3.04-15.25ZM9.65 13.5l8.36-5.26c.19-.12.38.13.21.28l-6.89 6.32-.28 3.16-1.4-4.5Z" />
    </svg>
  ),
  EITAA: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path d="M6.2 2h11.6A4.2 4.2 0 0 1 22 6.2v11.6a4.2 4.2 0 0 1-4.2 4.2H6.2A4.2 4.2 0 0 1 2 17.8V6.2A4.2 4.2 0 0 1 6.2 2Zm5.95 3.6c-2.95 0-5.45 2.15-5.75 5.1-.25 2.45 1.05 4.75 3.2 5.75.4.18.85-.14.78-.58-.14-.92.18-1.92.95-2.55.82-.68 1.95-.78 2.88-.32.42.21.92-.12.88-.59-.1-1.15.48-2.28 1.5-2.85.92-.52 2.02-.48 2.9-.05.45.22.95-.18.83-.66-.78-3.02-3.48-3.25-8.17-3.25Zm.35 9.1c-1.55 0-2.8 1.18-2.8 2.65 0 .45.36.8.8.8h5.35c.44 0 .8-.35.8-.8 0-1.47-1.6-2.65-4.15-2.65Z" />
    </svg>
  ),
  BALE: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path d="M12 2C6.48 2 2 6.26 2 11.5c0 2.52 1.04 4.81 2.74 6.51L3.6 21.3a.65.65 0 0 0 .84.82l3.6-1.36A10.4 10.4 0 0 0 12 21c5.52 0 10-4.26 10-9.5S17.52 2 12 2Zm4.78 7.56-5.34 5.42a1.1 1.1 0 0 1-1.57 0l-2.65-2.7a1.1 1.1 0 1 1 1.57-1.54l1.86 1.9 4.56-4.63a1.1 1.1 0 1 1 1.57 1.55Z" />
    </svg>
  ),
  RUBIKA: () => (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path d="M12 2.2 4.2 6.7v10.6L12 21.8l7.8-4.5V6.7L12 2.2Zm0 2.4 5.6 3.24-5.6 3.24-5.6-3.24L12 4.6Zm-6 4.78 5.2 3v6.44l-5.2-3V9.38Zm12 0v6.44l-5.2 3v-6.44l5.2-3Z" />
    </svg>
  ),
  PHONE: () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 011.171.01l1.458 1.458c.093.093.14.219.14.361v6.26a1 1 0 01-.36.747l-1.458 1.458a1 1 0 01-.747.36H5a2 2 0 01-2-2V5zM15 15a2 2 0 01-2-2h-3.28a1 1 0 01-1.171-.01l-1.458-1.458a1 1 0 01-.14-.361V6.26a1 1 0 01.36-.747l1.458-1.458c.646-.646 1.69-.646 2.332 0l1.458 1.458c.093.093.14.219.14.361v6.26a1 1 0 01-.747.36L15 13a2 2 0 01-2 2z" />
    </svg>
  ),
};

export default function StoreFooter({ shell, footerChannels }: StoreFooterProps) {
  const currentYear = "۱۴۰۵";

  // Each stored phone (legacy single value or newline-separated list) is
  // rendered as its own hyphen-free `tel:` link on its own line.
  const footerPhones = parsePhoneNumbers(shell.footerContactPhone);

  const socialLinks = Object.entries(shell.footerSocialLinks).filter(
    ([, url]) => url && url.trim().length > 0,
  );

  const contactChannels = footerChannels.filter((c) =>
    c.displayLocations.includes("footer"),
  );

  return (
    <footer className="bg-neutral-950 border-t border-neutral-800 mt-auto">
      {/* Columns */}
      <div className="max-w-7xl mx-auto px-5 py-6 md:px-8 md:py-8">
        <div className="grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3 md:grid-cols-5 md:gap-8 lg:gap-12">

          {/* Brand column */}
          <div className="col-span-2 md:col-span-2">
            <Link
              href="/"
              className="mb-4 inline-block"
              aria-label="موبوتک - فروشگاه موبایل و لوازم جانبی"
            >
              {shell.logoFileId ? (
                <Image
                  src={mediaUrl(shell.logoFileId)}
                  alt="موبوتک - فروشگاه موبایل و لوازم جانبی"
                  width={shell.logoWidth ?? LOGO_WIDTH}
                  height={shell.logoHeight ?? LOGO_HEIGHT}
                  quality={75}
                  loading="lazy"
                  sizes="(max-width: 640px) 140px, 160px"
                  className="h-11 sm:h-12 w-auto object-contain"
                  style={{ mixBlendMode: "lighten", filter: "contrast(1.1)" }}
                />
              ) : (
                <Image
                  src="/brand/logo-full.jpg"
                  alt="موبوتک - فروشگاه موبایل و لوازم جانبی"
                  width={LOGO_WIDTH}
                  height={LOGO_HEIGHT}
                  quality={75}
                  loading="lazy"
                  sizes="(max-width: 640px) 140px, 160px"
                  className="h-11 sm:h-12 w-auto object-contain"
                  style={{ mixBlendMode: "lighten", filter: "contrast(1.1)" }}
                />
              )}
            </Link>
            {shell.footerDescription && (
              <p className="mt-4 max-w-sm text-sm leading-7 text-neutral-400">
                {shell.footerDescription}
              </p>
            )}
            <div className="mt-4 flex gap-3">
              {socialLinks.map(([key, url]) => {
                // Never render an undefined component: unknown keys fall back
                // to the generic link glyph (the URL is still clickable).
                const Icon = ICON_MAP[key.toUpperCase()] ?? ICON_MAP.LINK;
                const label =
                  SOCIAL_LABELS[key.toLowerCase()] ?? `شبکه اجتماعی ${key}`;
                return (
                  <IconLink key={key} href={url} label={label} external>
                    <Icon />
                  </IconLink>
                );
              })}
              {contactChannels.map((channel) => {
                const link = buildContactLink(channel);
                if (!link) return null;
                const Icon = channel.type === "WHATSAPP" ? ICON_MAP.WHATSAPP :
                  channel.type === "TELEGRAM" ? ICON_MAP.TELEGRAM :
                  channel.type === "BALE" ? ICON_MAP.BALE :
                  channel.type === "RUBIKA" ? ICON_MAP.RUBIKA :
                  channel.type === "PHONE" ? ICON_MAP.PHONE : ICON_MAP.TELEGRAM;
                const label =
                  channel.name ||
                  CHANNEL_LABELS[channel.type] ||
                  "کانال ارتباطی";
                return (
                  <IconLink
                    key={channel.id}
                    href={link}
                    label={label}
                    external={!link.startsWith("tel:") && !link.startsWith("mailto:")}
                  >
                    <Icon />
                  </IconLink>
                );
              })}
            </div>
          </div>

          {/* Link columns */}
          <div>
            <h3 className="text-sm font-semibold text-neutral-200 mb-2">راهنمای خرید</h3>
            <ul className="space-y-0.5">
              <li><Link href="/products" className="inline-flex min-h-[44px] items-center text-sm text-neutral-400 hover:text-yellow-400 transition-colors">جستجو و خرید محصول</Link></li>
              <li><Link href="/#categories" className="inline-flex min-h-[44px] items-center text-sm text-neutral-400 hover:text-yellow-400 transition-colors">دسته‌بندی کالاها</Link></li>
              <li><Link href="/blog" className="inline-flex min-h-[44px] items-center text-sm text-neutral-400 hover:text-yellow-400 transition-colors">مقالات و راهنما</Link></li>
              <li><Link href="/faq" className="inline-flex min-h-[44px] items-center text-sm text-neutral-400 hover:text-yellow-400 transition-colors">سؤالات متداول</Link></li>
              <li><Link href="/contact" className="inline-flex min-h-[44px] items-center text-sm text-neutral-400 hover:text-yellow-400 transition-colors">تماس با ما</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-neutral-200 mb-2">موبوتک</h3>
            <ul className="space-y-0.5">
              <li><Link href="/pages/about-us" className="inline-flex min-h-[44px] items-center text-sm text-neutral-400 hover:text-yellow-400 transition-colors">درباره ما</Link></li>
              <li><Link href="/pages/terms" className="inline-flex min-h-[44px] items-center text-sm text-neutral-400 hover:text-yellow-400 transition-colors">قوانین و مقررات</Link></li>
              <li><Link href="/pages/privacy" className="inline-flex min-h-[44px] items-center text-sm text-neutral-400 hover:text-yellow-400 transition-colors">حریم خصوصی</Link></li>
              <li><Link href="/pages/warranty" className="inline-flex min-h-[44px] items-center text-sm text-neutral-400 hover:text-yellow-400 transition-colors">شرایط ضمانت</Link></li>
              <li><Link href="/blog" className="inline-flex min-h-[44px] items-center text-sm text-neutral-400 hover:text-yellow-400 transition-colors">وبلاگ موبوتک</Link></li>
            </ul>
          </div>

          {/* Contact column */}
          <div className="col-span-2 sm:col-span-1">
            <h3 className="text-sm font-semibold text-neutral-200 mb-2">ارتباط با ما</h3>
            {contactChannels.length > 0 && (
              <ul className="space-y-0.5">
                {contactChannels.map((channel) => {
                  const link = buildContactLink(channel);
                  if (!link) return null;
                  // A PHONE channel may hold several numbers — each becomes
                  // its own hyphen-free `tel:` list item on its own line.
                  const phoneNumbers =
                    channel.type === "PHONE" && !channel.link
                      ? parsePhoneNumbers(channel.phoneNumber)
                      : [];
                  if (phoneNumbers.length > 0) {
                    return phoneNumbers.map((phone) => (
                      <li key={`${channel.id}:${phone}`} className="flex items-start gap-2">
                        <a
                          href={`tel:${phone}`}
                          dir="ltr"
                          className="inline-flex min-h-[44px] items-center w-fit text-right text-sm text-neutral-400 hover:text-yellow-400 transition-colors"
                        >
                          {formatPhoneForDisplay(phone)}
                        </a>
                      </li>
                    ));
                  }
                  const displayText = channel.name || channel.phoneNumber || channel.identifier || channel.type;
                  return (
                    <li key={channel.id} className="flex items-start gap-2">
                      <a href={link} className="inline-flex min-h-[44px] items-center text-sm text-neutral-400 hover:text-yellow-400 transition-colors">
                        {displayText}
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
            {footerPhones.length > 0 && (
              <div className="mt-3 flex flex-col gap-1.5">
                {footerPhones.map((phone) => (
                  <a
                    key={phone}
                    href={`tel:${phone}`}
                    dir="ltr"
                    className="inline-flex min-h-[44px] items-center w-fit text-right text-sm text-neutral-400 hover:text-yellow-400 transition-colors"
                  >
                    {formatPhoneForDisplay(phone)}
                  </a>
                ))}
              </div>
            )}
            {shell.footerContactEmail && (
              <div className="mt-1 flex items-start justify-start gap-2">
                <a href={`mailto:${shell.footerContactEmail}`} className="inline-flex min-h-[44px] w-fit max-w-full items-center break-all text-left text-sm text-neutral-400 transition-colors hover:text-yellow-400" dir="ltr">
                  {shell.footerContactEmail}
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Copyright */}
      <div className="border-t border-neutral-800 bg-neutral-900 px-6 py-4 md:px-8">
        <div className="max-w-7xl mx-auto text-center text-xs text-neutral-400">
          {shell.footerCopyrightText.replace("۱۴۰۵", currentYear)}
        </div>
      </div>
    </footer>
  );
}

function buildContactLink(channel: {
  type: string;
  link: string | null;
  phoneNumber: string | null;
  identifier: string | null;
}): string | null {
  if (channel.link) return channel.link;
  if (channel.type === "WHATSAPP" && channel.phoneNumber) {
    return `https://wa.me/${channel.phoneNumber}`;
  }
  if (channel.type === "TELEGRAM" && channel.identifier) {
    return `https://t.me/${channel.identifier}`;
  }
  if (channel.type === "PHONE" && channel.phoneNumber) {
    // First parsed number — hyphen-free ASCII digits even when the channel
    // stores several newline/hyphen-separated numbers.
    const phone = parsePhoneNumbers(channel.phoneNumber)[0];
    return phone ? `tel:${phone}` : null;
  }
  return null;
}
