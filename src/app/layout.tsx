import type { Metadata, Viewport } from "next";
import { Vazirmatn } from "next/font/google";
import "./globals.css";

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  variable: "--font-vazirmatn",
});

/**
 * Font warm-up (layout / TBT optimization).
 *
 * The Vazirmatn `@font-face` is only fetched lazily when text is first laid
 * out — by then the browser has already produced one layout pass with the
 * fallback font, and applying the web font afterwards triggers a SECOND full
 * layout + text re-shaping pass (~60ms of main-thread work on a mobile
 * device, which Lighthouse's simulated throttling multiplies ×4 into TBT).
 *
 * This tiny inline script runs synchronously while `<body>` parses — after
 * the render-blocking stylesheet (so the FontFace is registered) and before
 * any visible content — and kicks off the font load early (it is already in
 * the HTTP cache thanks to next/font's `<link rel="preload">`). The first
 * layout pass then shapes Persian text with the real font and the redundant
 * re-layout disappears. It never mutates the DOM, so hydration is unaffected.
 */
const FONT_WARMUP_SCRIPT =
  "try{document.fonts&&document.fonts.load('400 16px Vazirmatn').catch(function(){})}catch(e){}";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://mobotec.ir"),
  title: "موبوتک | فروشگاه موبایل و لوازم جانبی",
  description: "فروشگاه موبایل، تبلت و لوازم جانبی موبوتک",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "fa_IR",
    url: "https://mobotec.ir",
    siteName: "موبوتک",
    title: "موبوتک | فروشگاه موبایل و لوازم جانبی",
    description: "فروشگاه موبایل، تبلت و لوازم جانبی موبوتک",
    images: [
      {
        url: "/brand/logo-full.jpg",
        width: 3584,
        height: 1184,
        alt: "موبوتک",
      },
    ],
  },
  twitter: { card: "summary_large_image", images: ["/brand/logo-full.jpg"] },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0A",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`${vazirmatn.variable} bg-neutral-950 text-neutral-50 antialiased`}
    >
      {/* `overflow-x-clip` (not `hidden`) keeps `position: sticky` working on StoreHeader */}
      <body className="min-h-full flex flex-col font-sans overflow-x-clip">
        {/* Warm up the web font before the first layout pass (see above). */}
        <script dangerouslySetInnerHTML={{ __html: FONT_WARMUP_SCRIPT }} />
        {children}
      </body>
    </html>
  );
}
