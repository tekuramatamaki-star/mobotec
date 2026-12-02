import type { Metadata } from "next";
import { Vazirmatn } from "next/font/google";
import "./globals.css";

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  variable: "--font-vazirmatn",
});

export const metadata: Metadata = {
  title: "موبوتک | فروشگاه موبایل و لوازم جانبی",
  description: "فروشگاه موبایل، تبلت و لوازم جانبی موبوتک",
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
      <body className="min-h-full flex flex-col font-sans overflow-x-clip">{children}</body>
    </html>
  );
}
