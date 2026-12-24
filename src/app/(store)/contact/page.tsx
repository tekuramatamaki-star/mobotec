/**
 * Public Contact Page — `/contact`
 *
 * Server component that renders:
 *   - Active `contact` ContactChannels via `buildContactLink` (client component,
 *     records CONTACT_CLICK analytics)
 *   - Dynamic store details — rendered ONLY when actually configured in Admin
 *   - General inquiry form → `POST /api/inquiries` (client component)
 *
 * All data fetched through src/services/db/storefront-content.ts (AGENTS.md §1).
 */
import Link from "next/link";
import { MapPin, Phone, Mail, Store, } from "lucide-react";

import ContactChannels from "@/components/store/contact/ContactChannels";
import ContactInquiryForm from "@/components/store/contact/ContactInquiryForm";
import BackButton from "@/components/store/BackButton";
import { parsePhoneNumbers } from "@/lib/contact-template";
import { toPersianDigits } from "@/lib/persian";
import { getContactPageData } from "@/services/db/storefront-content";

// Channels & store details are configured in Admin — render fresh from the DB.
export const dynamic = "force-dynamic";

export const metadata = {
  title: "تماس با ما | موبوتک",
  alternates: { canonical: "/contact" },
  description:
    "راه‌های تماس با فروشگاه موبوتک: واتس‌اپ، تلگرام، اینستاگرام، تلفن و ثبت درخواست استعلام آنلاین.",
};

/** Display-only cleanup for the admin-entered address (stored value untouched):
 * Persian digits, tidy punctuation spacing, and known compound words. */
function formatAddressForDisplay(address: string): string {
  return toPersianDigits(
    address
      .replace(/ي/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/موبایل\s+فروش\s*ها/g, "موبایل‌فروش‌ها")
      .replace(/(پلاک)\s*(\d+)/g, "$1 $2")
      .replace(/\s*([،,])\s*/g, "$1 ")
      .replace(/\s*\|\s*/g, " | ")
      .replace(/\s{2,}/g, " ")
      .trim(),
  );
}

interface StoreDetailRow {
  key: string;
  icon: React.ReactNode;
  label: string;
  value: string;
  href?: string;
}

export default async function ContactPage() {
  const { shell, contactChannels } = await getContactPageData();

  const details: StoreDetailRow[] = [];

  // Each stored phone (single value or newline-separated list) becomes its
  // own row with a hyphen-free `tel:` link — digits normalized to ASCII.
  const contactPhones = parsePhoneNumbers(shell.contactPhone);
  contactPhones.forEach((phone, index) => {
    details.push({
      key: `phone-${index}`,
      icon: <Phone size={18} />,
      label:
        contactPhones.length > 1
          ? `تلفن ${toPersianDigits(index + 1)}`
          : "تلفن",
      value: toPersianDigits(phone.replace(/^(\d{4})(\d{3})(\d{4})$/, "$1 $2 $3")),
      href: `tel:${phone}`,
    });
  });
  if (shell.contactEmail) {
    details.push({
      key: "email",
      icon: <Mail size={18} />,
      label: "ایمیل",
      value: shell.contactEmail,
      href: `mailto:${shell.contactEmail}`,
    });
  }
  if (shell.contactAddress) {
    details.push({
      key: "address",
      icon: <MapPin size={18} />,
      label: "آدرس",
      value: formatAddressForDisplay(shell.contactAddress),
    });
  }

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] text-neutral-50">
      <header className="border-b border-neutral-800 bg-[#0A0A0A]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <nav className="flex items-center gap-1 mb-4 text-sm text-neutral-500">
              <Link
                href="/"
                className="text-neutral-400 hover:text-yellow-400 transition-colors"
              >
                خانه
              </Link>
              <span className="text-neutral-700">/</span>
              <span className="text-neutral-100 font-bold">تماس با ما</span>
            </nav>
            <h1 className="text-2xl font-bold text-neutral-50">تماس با ما</h1><p className="mt-2 text-sm text-neutral-400">برای استعلام قیمت و موجودی، سریع‌ترین راه واتس‌اپ است؛ حضوری هم در دو شعبه بومهن در خدمت شما هستیم.</p>
          </div>
          <BackButton />
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Sidebar: channels + store details */}
          <div className="lg:col-span-4 space-y-6">
            <section>
              <h2 className="flex items-center gap-2 text-lg font-bold text-neutral-100 mb-4">
                <span className="inline-block w-1.5 h-5 bg-yellow-400 rounded-full" />
                راه‌های تماس
              </h2>
              <ContactChannels channels={contactChannels} />
            </section>

            {/* Store details — only rendered when set in Admin */}
            {details.length > 0 && (
              <section className="rounded-xl border border-neutral-800 bg-neutral-900 p-5">
                <h2 className="flex items-center gap-2 text-lg font-bold text-neutral-100 mb-4">
                  <span className="inline-block w-1.5 h-5 bg-yellow-400 rounded-full" />
                  اطلاعات فروشگاه
                </h2>
                <div className="flex items-start gap-3 py-2.5 border-b border-neutral-800 last:border-b-0">
                  <span className="shrink-0 p-2 rounded-lg bg-yellow-400/10 text-yellow-400">
                    <Store size={18} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs text-neutral-500">نام فروشگاه</p>
                    <p className="text-sm text-neutral-200">{shell.shopName}</p>
                  </div>
                </div>
                {details.map((row) => (
                  <div
                    key={row.key}
                    className="flex items-start gap-3 py-2.5 border-b border-neutral-800 last:border-b-0"
                  >
                    <span className="shrink-0 p-2 rounded-lg bg-yellow-400/10 text-yellow-400">
                      {row.icon}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs text-neutral-500">{row.label}</p>
                      {row.href ? (
                        <a
                          href={row.href}
                          dir={row.href.startsWith("tel:") ? "ltr" : "auto"}
                          className="inline-block w-fit break-all text-right text-sm tracking-wide text-neutral-200 transition-colors [unicode-bidi:isolate] hover:text-yellow-400"
                        >
                          {row.value}
                        </a>
                      ) : (
                        <p className="text-sm text-neutral-200 break-words">
                          {row.value}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </section>
            )}
          </div>

          {/* Inquiry form */}
          <div className="lg:col-span-8">
            <ContactInquiryForm shopName={shell.shopName} />
          </div>
          <section className="lg:col-span-12 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-5"><h3 className="font-bold">شعبه اول</h3><p className="mt-2 text-sm text-neutral-300">بومهن، پاساژ مرکزی خسروتاش، لاین موبایل‌فروش‌ها، پلاک ۲۸۸</p></div>
            <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-5"><h3 className="font-bold">شعبه دوم</h3><p className="mt-2 text-sm text-neutral-300">بومهن، پاساژ مرکزی خسروتاش، لاین موبایل‌فروش‌ها، پلاک ۲۳۴</p></div>
            <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-5"><h3 className="font-bold">ساعت کاری</h3><p className="mt-2 text-sm text-neutral-300">همه‌روزه، ساعت ۹ صبح تا ۷ شب</p></div>
          </section>
        </div>
      </main>
    </div>
  );
}
