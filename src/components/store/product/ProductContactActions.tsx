/* eslint-disable react-hooks/set-state-in-effect */
"use client";

/**
 * ProductContactActions — Smart contact buttons for product detail page.
 *
 * Renders active ContactChannels enabled for `product_page` (WhatsApp,
 * Telegram, Phone, Eitaa, Bale, Rubika, etc.) using:
 *   - renderContactMessage() to inject {product_name}, {sku}, {price},
 *     {product_url}, {shop_name} into the channel's messageTemplate
 *   - buildContactLink() to build the platform-specific deep link
 *
 * Buttons open in the same tab (wa.me, t.me, tel:, etc.).
 */
import Link from "next/link";
import {
  MessageCircle,
  Send,
  Phone as PhoneIcon,
  Headset,
} from "lucide-react";

import {
  renderContactMessage,
  buildContactLink,
  DEFAULT_PRODUCT_INQUIRY_TEMPLATE,
} from "@/lib/contact-template";
import { formatToman } from "@/lib/persian";
import { trackContactClick } from "@/components/store/AnalyticsTracker";

interface ProductContactActionsProps {
  product: {
    id: string;
    name: string;
    slug: string;
    sku: string | null;
    price: number | null;
    showPrice: boolean;
  };
  contactChannels: Array<{
    id: string;
    name: string;
    type: string;
    icon: string | null;
    link: string | null;
    phoneNumber: string | null;
    identifier: string | null;
    messageTemplate: string | null;
    sortOrder: number;
  }>;
}

const ICON_BY_TYPE: Record<string, React.ElementType> = {
  WHATSAPP: MessageCircle,
  TELEGRAM: Send,
  PHONE: PhoneIcon,
  EITAA: Headset,
  BALE: Headset,
  RUBIKA: Headset,
  INSTAGRAM: MessageCircle,
  OTHER: Link,
};

export default function ProductContactActions({
  product,
  contactChannels,
}: ProductContactActionsProps) {
  const productUrl = `https://mobotec.ir/products/${product.slug}`;
  const priceText = product.showPrice && product.price != null ? formatToman(product.price) : "استعلام قیمت";

  const messageVars = {
    product_name: product.name,
    sku: product.sku ?? "",
    price: priceText,
    product_url: productUrl,
    shop_name: "موبوتک",
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5">
      <h3 className="text-sm font-bold text-neutral-300 mb-4">تماس و مشاوره خرید</h3>
      <div className="flex flex-wrap gap-3">
        {contactChannels.length > 0 ? (
          contactChannels.map((channel) => {
            const link = buildContactLink(
              {
                type: channel.type,
                link: channel.link,
                phoneNumber: channel.phoneNumber,
                identifier: channel.identifier,
              },
              renderContactMessage(
                channel.messageTemplate ?? DEFAULT_PRODUCT_INQUIRY_TEMPLATE,
                messageVars,
              ),
            );

            const Icon = ICON_BY_TYPE[channel.type] ?? Headset;
            const displayText =
              channel.name ||
              channel.phoneNumber ||
              channel.identifier ||
              channel.type;

            return (
              <a
                key={channel.id}
                href={link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-neutral-800 border border-neutral-700 text-neutral-100 hover:bg-yellow-400 hover:border-yellow-400 hover:text-neutral-950 text-sm font-medium transition-colors"
                aria-label={`تماس از طریق ${channel.name}`}
                onClick={() => trackContactClick(channel.id, product.id)}
              >
                <Icon size={18} />
                {displayText}
              </a>
            );
          })
        ) : (
          <p className="text-sm text-neutral-500">
            هیچ کانال تماسی برای این محصول تعریف نشده است.
          </p>
        )}
      </div>
    </div>
  );
}
