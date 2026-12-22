/**
 * Public FAQ Page — `/faq`
 *
 * Server component: fetches active FAQs once, renders the interactive
 * RTL accordion (grouped by category + Persian-normalized search) and
 * injects `FAQPage` JSON-LD structured data.
 */
import Link from "next/link";

import FaqAccordion from "@/components/store/FaqAccordion";
import JsonLd from "@/components/store/JsonLd";
import BackButton from "@/components/store/BackButton";
import { getPublicFaqs } from "@/services/db/storefront-content";

// FAQ content is edited in Admin — always render fresh from the DB.
export const dynamic = "force-dynamic";

export const metadata = {
  title: "سوالات متداول | موبوتک",
  alternates: { canonical: "/faq" },
  description:
    "پاسخ سوالات متداول مشتریان موبوتک درباره خرید، ارسال، گارانتی، بازگشت کالا و پرداخت.",
};

export default async function FaqPage() {
  const faqs = await getPublicFaqs();

  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] text-neutral-50">
      <JsonLd
        type="FAQPage"
        data={{
          faqs: faqs.map((f) => ({ question: f.question, answer: f.answer })),
        }}
      />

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
              <span className="text-neutral-100 font-bold">سوالات متداول</span>
            </nav>
            <h1 className="text-2xl font-bold text-neutral-50">سوالات متداول</h1>
            <p className="text-sm text-neutral-400 mt-1">
              پاسخ به سوالات رایج مشتریان موبوتک
            </p>
          </div>
          <BackButton />
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
        <FaqAccordion faqs={faqs} />
      </main>
    </div>
  );
}
