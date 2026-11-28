"use client";

/**
 * ContactChannels — Active contact channel cards for the public `/contact`
 * page. Builds platform deep links via `buildContactLink()` and records a
 * non-blocking CONTACT_CLICK analytics event per click.
 */
import {
  MessageCircle,
  Send,
  Phone as PhoneIcon,
  Headset,
  Link as LinkIcon,
} from "lucide-react";

import { buildContactLink } from "@/lib/contact-template";
import { trackContactClick } from "@/components/store/AnalyticsTracker";
import type { ContactChannelDto } from "@/services/db/storefront-content";

interface ContactChannelsProps {
  channels: ContactChannelDto[];
}

const ICON_BY_TYPE: Record<string, React.ElementType> = {
  WHATSAPP: MessageCircle,
  TELEGRAM: Send,
  PHONE: PhoneIcon,
  EITAA: Headset,
  BALE: Headset,
  RUBIKA: Headset,
  INSTAGRAM: MessageCircle,
  OTHER: LinkIcon,
};

export default function ContactChannels({ channels }: ContactChannelsProps) {
  if (channels.length === 0) {
    return (
      <div className="text-center py-10 text-neutral-500 border border-neutral-800 rounded-xl bg-neutral-900">
        هیچ کانال تماسی در حال حاضر تعریف نشده است.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {channels.map((channel) => {
        const link = buildContactLink({
          type: channel.type,
          link: channel.link,
          phoneNumber: channel.phoneNumber,
          identifier: channel.identifier,
        });

        if (!link) return null;

        const Icon = ICON_BY_TYPE[channel.type] ?? Headset;
        const displayText =
          channel.phoneNumber ||
          channel.identifier ||
          (link.startsWith("http") ? null : link);

        return (
          <div
            key={channel.id}
            className="flex items-start gap-3 p-4 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-yellow-400/40 transition-colors"
          >
            <div
              className="shrink-0 p-2 rounded-lg bg-yellow-400/10 text-yellow-400 mt-0.5"
              style={channel.color ? { color: channel.color } : undefined}
            >
              <Icon size={20} />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-medium text-neutral-200 mb-1">
                {channel.name}
              </h4>
              <a
                href={link}
                target={link.startsWith("http") ? "_blank" : undefined}
                rel={link.startsWith("http") ? "noopener noreferrer" : undefined}
                onClick={() => trackContactClick(channel.id)}
                className="text-sm text-neutral-400 hover:text-yellow-400 transition-colors break-all dir-auto"
              >
                {displayText ?? link}
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
}
