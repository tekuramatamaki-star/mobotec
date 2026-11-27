/**
 * StoreFooter — Matches the reference footer layout:
 *   - 4-item trust strip (اصالت کالا، ارسال سریع، مشاوره تخصصی خرید، ۷ روز ضمانت بازگشت)
 *   - Brand column + dynamic social/contact icons
 *   - 2 link columns (راهنمای خرید، موبوتک)
 *   - Dynamic «ارتباط با ما» column (only rendering fields populated in Admin)
 *   - Mobotech copyright (© ۱۴۰۵ — تمامی حقوق برای فروشگاه موبوتک محفوظ است.)
 *
 * All store info read dynamically from SiteSetting + ContactChannel props.
 */
import Link from "next/link";

interface StoreFooterProps {
  shell: {
    footerDescription: string;
    footerContactPhone: string | null;
    footerContactEmail: string | null;
    footerContactAddress: string | null;
    footerCopyrightText: string;
    footerSocialLinks: Record<string, string>;
    shopName: string;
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

const ICON_MAP: Record<string, React.ElementType> = {
  WHATSAPP: () => <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M22 6c0-4.4-3.6-8-8-8-1.4 0-2.7.2-4 .7C13 4.5 12.6 5 12.4 5.4c-.4-.4-.9-1-1.7-1.1-2.1-.2-4.3.3-5.7 1.4-1.2.9-2.3 2.4-2.3 4 .1.6.4 1.4 1.1 2.7 1 1.8 2.4 2.8 4.1 3.4v.6c-.3.1-.5.2-.8.2h-.1c-.2 0-.3-.1-.5-.1C3.8 15 1 12.4 1 8.4 1 4.5 4.5 1 8.4 1c1 0 1.9.3 2.7.8l1 1c1.5 1.1 3.3 2 5.4 2 2.5 0 4.8-1.2 6.1-3.2 1-1.6 1.3-3.7.9-5.4zM8.7 16.1c-.9.7-2 .9-2.9.7s-2-.3-2.7-1c-1.1-1.3-1-3 .4-4.4 1.2-1.2 2.9-1.4 4.3-.7 1.1.4 1.8 1.4 1.8 2.3 0 .5-.3 1.4-1 2.9z"/></svg>,
  TELEGRAM: () => <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M7.4 23.4c-1.2 0-2.2-.6-2.7-1.6-1.2-2.8-.4-6.3 2.2-8.5l6.8-3.6c3.4-1.8 7.1-1 9.6 2.1 2.3 2.8 1 7.6-2.7 10.9L8.2 22c-.4.3-.9.4-1.3.3z"/></svg>,
  EITAA: () => <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2c5.5 0 10 4.5 10 10s-4.5 10-10 10S2 17.5 2 12 6.5 2 12 2zm0-2a12 12 0 0 0-1 24 1 1 0 0 0 1.1-1c.1-4.2 3.4-7.9 7.9-8.3 2.1-.2 4.3 0 6 1.4v-.2c0-1.6-.8-3-2-3.9-.6-.4-1.3-.7-2-1-2.2-1-4.8-1-6.6-.1-.9.4-1.4 1-1.4 1.8 0 2.8 0 3.9.4.4.2.8.3 1.3.4v-.3c-.2-.8-.2-1.7-.1-2.5.2-1 1.2-1.8 2.1-1.9.5-.1 1-.1 1.5-.1 1.3 0 2.3.3 3.1.9.5.3.9.7 1.2 1.2.2.3.3.7.3 1.1 0 .5-.1 1-.2 1.5-.2 1-.4 2-.7 3-.2.7-.4 1.3-.7 1.9-.4.7-.9 1.3-1.5 1.8-.3.2-.7.4-1 .6-.5.3-.9.6-1.4 1-.3.2-.5.5-.8.7-.4.2-.8.5-1.1.7-.4.2-.7.5-1 .7-.4.1-.8.3-1.2.4-.5.2-1 .3-1.4.5-.4.1-.8.2-1.2.4l-.4.2c-.1.1-.1.2-.2.3s-.1.2-.1.3-.1.3-.2.4l-.1.3c-.1.2-.1.3-.2.4-.1.1-.2.3-.2.4z"/></svg>,
  BALE: () => <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2c5.5 0 10 4.5 10 10s-4.5 10-10 10S2 17.5 2 12 6.5 2 12 2zm0-2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 14c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2z"/></svg>,
  RUBIKA: () => <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2c5.5 0 10 4.5 10 10s-4.5 10-10 10S2 17.5 2 12 6.5 2 12 2zm0-2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm7 7h-3v3h-2v-3H9v2H7V9h2V7h3v2h2V9h2v3z"/></svg>,
  PHONE: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 011.171.01l1.458 1.458c.093.093.14.219.14.361v6.26a1 1 0 01-.36.747l-1.458 1.458a1 1 0 01-.747.36H5a2 2 0 01-2-2V5zM15 15a2 2 0 01-2-2h-3.28a1 1 0 01-1.171-.01l-1.458-1.458a1 1 0 01-.14-.361V6.26a1 1 0 01.36-.747l1.458-1.458c.646-.646 1.69-.646 2.332 0l1.458 1.458c.093.093.14.219.14.361v6.26a1 1 0 01-.747.36L15 13a2 2 0 01-2 2z"/></svg>,
};

export default function StoreFooter({ shell, footerChannels }: StoreFooterProps) {
  const currentYear = "۱۴۰۵";

  const socialLinks = Object.entries(shell.footerSocialLinks).filter(
    ([, url]) => url && url.trim().length > 0,
  );

  const contactChannels = footerChannels.filter((c) =>
    c.displayLocations.includes("footer"),
  );

  return (
    <footer className="bg-neutral-950 border-t border-neutral-800 mt-auto">
      {/* Trust strip */}
      <div className="bg-neutral-900 border border-neutral-800 px-6 py-6 md:px-8 md:py-4">
        <div className="max-w-7xl mx-auto grid grid-cols-2 sm:grid-cols-4 gap-6 md:gap-8">
          <div className="flex items-center gap-3">
            <svg className="w-6 h-6 text-yellow-400" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L15 8h2l-5 5-5-5h2z"/></svg>
            <div>
              <p className="text-sm font-semibold text-neutral-200">ضمانت اصالت کالا</p>
              <p className="text-xs text-neutral-400">همه‌ی محصولات اورجینال</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <svg className="w-6 h-6 text-yellow-400" fill="currentColor" viewBox="0 0 24 24"><path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/><path d="M12 3v1m0 16v-1m-9-9h.01M12 12a1 1 0 100-2 1 1 0 000 2z"/></svg>
            <div>
              <p className="text-sm font-semibold text-neutral-200">ارسال سریع</p>
              <p className="text-xs text-neutral-400">ارسال به سراسر کشور</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <svg className="w-6 h-6 text-yellow-400" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L15 8h2l-5 5-5-5h2z"/><path d="M12 3v1m0 16v-1m-9-9h.01"/></svg>
            <div>
              <p className="text-sm font-semibold text-neutral-200">مشاوره تخصصی خرید</p>
              <p className="text-xs text-neutral-400">راهنمایی پیش از انتخاب</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <svg className="w-6 h-6 text-yellow-400" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C8 2 4 4 4 8c0 4 8 16 8 16s8-12 8-16c0-4-4-6-8-6z"/><path d="M9 14l2-2 4 4"/></svg>
            <div>
              <p className="text-sm font-semibold text-neutral-200">۷ روز ضمانت بازگشت</p>
              <p className="text-xs text-neutral-400">بازگشت آسان کالا</p>
            </div>
          </div>
        </div>
      </div>

      {/* Columns */}
      <div className="max-w-7xl mx-auto px-6 py-8 md:px-8">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-8 md:gap-12">

          {/* Brand column */}
          <div className="col-span-2 md:col-span-2">
            <div className="flex items-center gap-2 mb-4">
              <svg className="w-5 h-5 text-yellow-400" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2L15 8h2l-5 5-5-5h2z"/></svg>
              <div>
                <p className="text-sm font-semibold text-neutral-200">{shell.shopName}</p>
                <p className="text-xs font-medium text-yellow-400">فروشگاه موبایل و لوازم جانبی</p>
              </div>
            </div>
            <p className="text-sm text-neutral-400 max-w-xs md:max-w-lg leading-relaxed">
              {shell.footerDescription}
            </p>
            <div className="mt-4 flex gap-3">
              {socialLinks.map(([key, url]) => {
                const Icon = ICON_MAP[key.toUpperCase()];
                return (
                  <a
                    key={key}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-8 h-8 rounded-lg bg-neutral-800 border border-neutral-700 flex items-center justify-center text-neutral-300 hover:text-yellow-400 hover:border-yellow-400 transition-colors"
                  >
                    <Icon />
                  </a>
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
                return (
                  <a
                    key={channel.id}
                    href={link}
                    className="w-8 h-8 rounded-lg bg-neutral-800 border border-neutral-700 flex items-center justify-center text-neutral-300 hover:text-yellow-400 hover:border-yellow-400 transition-colors"
                  >
                    <Icon />
                  </a>
                );
              })}
            </div>
          </div>

          {/* Link columns */}
          <div>
            <h3 className="text-sm font-semibold text-neutral-200 mb-4">راهنمای خرید</h3>
            <ul className="space-y-3">
              <li><Link href="/products" className="text-sm text-neutral-400 hover:text-yellow-400 transition-colors">جستجو و خرید محصول</Link></li>
              <li><Link href="/categories" className="text-sm text-neutral-400 hover:text-yellow-400 transition-colors">دسته‌بندی کالاها</Link></li>
              <li><Link href="/blog" className="text-sm text-neutral-400 hover:text-yellow-400 transition-colors">مقالات و راهنما</Link></li>
              <li><Link href="/faq" className="text-sm text-neutral-400 hover:text-yellow-400 transition-colors">سوالات متداول</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-neutral-200 mb-4">موبوتک</h3>
            <ul className="space-y-3">
              <li><Link href="/about-us" className="text-sm text-neutral-400 hover:text-yellow-400 transition-colors">درباره ما</Link></li>
              <li><Link href="/terms" className="text-sm text-neutral-400 hover:text-yellow-400 transition-colors">قوانین و مقررات</Link></li>
              <li><Link href="/privacy" className="text-sm text-neutral-400 hover:text-yellow-400 transition-colors">حریم خصوصی</Link></li>
              <li><Link href="/warranty" className="text-sm text-neutral-400 hover:text-yellow-400 transition-colors">شرایط ضمانت</Link></li>
            </ul>
          </div>

          {/* Contact column */}
          <div>
            <h3 className="text-sm font-semibold text-neutral-200 mb-4">ارتباط با ما</h3>
            {contactChannels.length > 0 ? (
              <ul className="space-y-3">
                {contactChannels.map((channel) => {
                  const link = buildContactLink(channel);
                  if (!link) return null;
                  const displayText = channel.name || channel.phoneNumber || channel.identifier || channel.type;
                  return (
                    <li key={channel.id} className="flex items-start gap-2">
                      <a href={link} className="text-sm text-neutral-400 hover:text-yellow-400 transition-colors">
                        {displayText}
                      </a>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-neutral-500">نحوه تماس در تنظیمات سایت تعریف نشده است.</p>
            )}
            {shell.footerContactPhone && (
              <div className="mt-3 flex items-start gap-2">
                <a href={`tel:${shell.footerContactPhone}`} className="text-sm text-neutral-400 hover:text-yellow-400 transition-colors dir-ltr">
                  {shell.footerContactPhone}
                </a>
              </div>
            )}
            {shell.footerContactEmail && (
              <div className="mt-2 flex items-start gap-2">
                <a href={`mailto:${shell.footerContactEmail}`} className="text-sm text-neutral-400 hover:text-yellow-400 transition-colors dir-ltr">
                  {shell.footerContactEmail}
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Copyright */}
      <div className="border-t border-neutral-800 bg-neutral-900 px-6 py-4 md:px-8">
        <div className="max-w-7xl mx-auto text-center text-xs text-neutral-500">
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
    return `tel:${channel.phoneNumber}`;
  }
  return null;
}
