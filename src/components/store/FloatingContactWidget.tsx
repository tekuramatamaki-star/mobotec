/* eslint-disable react-hooks/set-state-in-effect */
"use client";

/**
 * FloatingContactWidget — Floating contact action buttons:
 *   WhatsApp / Telegram / Phone based on ContactChannels with `floating` display location.
 *   RTL-anchored at bottom-left.
 */
import { useState } from "react";
import { MessageCircle, Send, Phone as PhoneIcon, Menu } from "lucide-react";

import { trackContactClick } from "@/components/store/AnalyticsTracker";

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

  const buildLink = (channel: {
    type: string;
    link: string | null;
    phoneNumber: string | null;
    identifier: string | null;
  }): string | null => {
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
            const link = buildLink(channel);
            if (!link) return null;
            const Icon = ICON_BY_TYPE[channel.type];
            return (
              <a
                key={channel.id}
                href={link}
                className="w-10 h-10 rounded-lg bg-neutral-800 border border-neutral-700 flex items-center justify-center text-neutral-100 shadow-md hover:bg-yellow-400 hover:text-neutral-950 transition-colors"
                onClick={() => trackContactClick(channel.id)}
              >
                <Icon size={18} />
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
