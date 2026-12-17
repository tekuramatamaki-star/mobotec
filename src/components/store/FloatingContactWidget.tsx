"use client";

/**
 * FloatingContactWidget — Floating contact action buttons:
 *   WhatsApp / Telegram / Phone based on ContactChannels with `floating` display location.
 *   RTL-anchored at bottom-left.
 */
import { useState } from "react";
import { MessageCircle, Send, Phone as PhoneIcon, Menu, Headset } from "lucide-react";

import { trackContactClick } from "@/components/store/AnalyticsTracker";
import { parsePhoneNumbers } from "@/lib/contact-template";

interface FloatingContactWidgetProps {
  channels: {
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

const ICON_BY_TYPE: Record<string, React.ElementType> = {
  WHATSAPP: MessageCircle,
  TELEGRAM: Send,
  PHONE: PhoneIcon,
};

export default function FloatingContactWidget({ channels }: FloatingContactWidgetProps) {
  const floatingChannels = channels.filter((c) =>
    c.displayLocations.includes("floating"),
  );
  const [open, setOpen] = useState(false);

  /**
   * Every actionable link a channel contributes. A PHONE channel with
   * several stored numbers yields one `tel:` link per number — each renders
   * as its own button with a clean, hyphen-free, ASCII-digit href.
   */
  const buildLinks = (channel: {
    name: string;
    type: string;
    link: string | null;
    phoneNumber: string | null;
    identifier: string | null;
  }): { href: string; label: string }[] => {
    if (channel.link) return [{ href: channel.link, label: channel.name }];
    if (channel.type === "WHATSAPP" && channel.phoneNumber) {
      return [{ href: `https://wa.me/${channel.phoneNumber}`, label: channel.name }];
    }
    if (channel.type === "TELEGRAM" && channel.identifier) {
      return [{ href: `https://t.me/${channel.identifier}`, label: channel.name }];
    }
    if (channel.type === "PHONE" && channel.phoneNumber) {
      return parsePhoneNumbers(channel.phoneNumber).map((phone) => ({
        href: `tel:${phone}`,
        label: phone,
      }));
    }
    return [];
  };

  if (floatingChannels.length === 0) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-12 h-12 rounded-full bg-yellow-400 text-neutral-950 flex items-center justify-center shadow-lg hover:bg-yellow-500 transition-colors"
        aria-label="تماس با ما"
      >
        <Menu size={20} />
      </button>

      {open && (
        <div className="absolute bottom-[60px] left-0 flex flex-col gap-2">
          {floatingChannels.map((channel) => {
            const links = buildLinks(channel);
            // Never render an undefined component: unknown channel types
            // fall back to the generic headset glyph (the anchor still works).
            const Icon = ICON_BY_TYPE[channel.type] ?? Headset;
            return links.map(({ href, label }) => (
              <a
                key={`${channel.id}:${href}`}
                href={href}
                aria-label={label}
                title={label}
                className="w-11 h-11 rounded-lg bg-neutral-800 border border-neutral-700 flex items-center justify-center text-neutral-100 shadow-md hover:bg-yellow-400 hover:text-neutral-950 transition-colors"
                onClick={() => trackContactClick(channel.id)}
              >
                <Icon size={18} />
              </a>
            ));
          })}
        </div>
      )}
    </div>
  );
}
