"use client";

/**
 * ProductInquiryForm — Yellow CTA + dynamic social channels box.
 *
 * Clicking «ثبت درخواست استعلام / مشاوره خرید» opens an expandable dark/gold
 * card (RTL, close ×) showing ONLY the social channels the admin actually
 * configured (Appearance → footer social links + product-page ContactChannels):
 *   - WhatsApp / Telegram → deep link with the inquiry message pre-filled
 *     (`wa.me/<digits>?text=…`, `t.me/<username>?text=…`)
 *   - Instagram / Eitaa / Bale / Rubika → message copied to clipboard with a
 *     brief confirmation note («متن استعلام کپی شد؛ در پی‌وی ارسال کنید») and
 *     the profile opened in a new tab
 * The ready-to-send message is previewed with a one-click «کپی متن استعلام».
 *
 * Message precedence: product `contactSettings.defaultMessage` (placeholders
 * resolved via contact-template.ts) → clean Persian default with the name.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Send, X, Copy, Check } from "lucide-react";

import {
  buildInquiryMessage,
  buildSocialLink,
  socialSupportsMessage,
  type SocialChannel,
} from "@/lib/contact-template";
import { formatToman } from "@/lib/persian";
import { trackContactClick } from "@/components/store/AnalyticsTracker";
import { ICON_MAP } from "@/components/store/StoreFooter";

interface ProductInquiryFormProps {
  product: {
    id: string;
    name: string;
    slug: string;
    sku: string | null;
    price: number | null;
    showPrice: boolean;
    contactSettings?: { customInquiry: boolean; defaultMessage: string };
  };
  /** Only configured, non-empty social channels (see collectSocialChannels). */
  socialChannels: SocialChannel[];
  /** Absolute product URL used in {product_url} placeholders. */
  productUrl: string;
  shopName?: string;
}

export default function ProductInquiryForm({
  product,
  socialChannels,
  productUrl,
  shopName,
}: ProductInquiryFormProps) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const priceText =
    product.showPrice && product.price != null
      ? formatToman(product.price)
      : "استعلام قیمت";

  const message = useMemo(
    () =>
      buildInquiryMessage({
        template: product.contactSettings?.defaultMessage ?? null,
        productName: product.name,
        sku: product.sku,
        priceText,
        productUrl,
        shopName,
      }),
    [
      product.contactSettings?.defaultMessage,
      product.name,
      product.sku,
      priceText,
      productUrl,
      shopName,
    ],
  );

  function flashCopied() {
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 2600);
  }

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      // Clipboard API unavailable (insecure origin / older browser).
      const textarea = document.createElement("textarea");
      textarea.value = message;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand("copy");
      } catch {
        // Best effort — the message stays visible for manual copy.
      }
      document.body.removeChild(textarea);
    }
    flashCopied();
  }

  function handleChannelClick(channel: SocialChannel) {
    if (channel.channelId) trackContactClick(channel.channelId, product.id);
    // WhatsApp/Telegram carry the message inside the link itself; the other
    // platforms cannot — copy the message so it can be pasted in the PV.
    if (!socialSupportsMessage(channel.platform)) void copyMessage();
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
      >
        <Send size={18} />
        ثبت درخواست استعلام / مشاوره خرید
      </button>

      {open && (
        <div className="bg-neutral-900 border border-yellow-400/30 rounded-xl p-5 shadow-xl">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-neutral-100">تماس و مشاوره خرید</h3>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 text-neutral-500 hover:text-neutral-300"
              aria-label="بستن"
            >
              <X size={20} />
            </button>
          </div>

          {socialChannels.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-4">
              {socialChannels.map((channel) => {
                const Icon = ICON_MAP[channel.platform] ?? ICON_MAP.LINK;
                const href = buildSocialLink(channel.platform, channel.value, message);
                return (
                  <a
                    key={channel.platform}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleChannelClick(channel)}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-neutral-950 border border-neutral-700 text-neutral-100 text-sm font-medium hover:border-yellow-400 hover:text-yellow-400 transition-colors"
                    aria-label={`تماس از طریق ${channel.label}`}
                  >
                    <Icon />
                    <span>{channel.label}</span>
                  </a>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-neutral-500 mb-4">
              کانال تماسی تنظیم نشده است؛ متن استعلام را کپی کنید و در پیام‌رسان مورد نظر ارسال کنید.
            </p>
          )}

          {copied && (
            <div
              role="status"
              className="mb-3 flex items-center gap-2 rounded-lg border border-yellow-400/30 bg-yellow-400/10 px-3 py-2 text-xs text-yellow-300"
            >
              <Check size={14} className="shrink-0" />
              متن استعلام کپی شد؛ در پی‌وی ارسال کنید
            </div>
          )}

          <div className="bg-neutral-950 border border-neutral-800 rounded-lg p-3">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold text-yellow-400">پیام پیش‌فرض استعلام</span>
              <button
                type="button"
                onClick={() => void copyMessage()}
                className="flex items-center gap-1.5 rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-xs text-neutral-300 hover:border-yellow-400 hover:text-yellow-400 transition-colors"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? "کپی شد" : "کپی متن استعلام"}
              </button>
            </div>
            <p className="text-sm text-neutral-400 leading-relaxed whitespace-pre-line">
              {message}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
