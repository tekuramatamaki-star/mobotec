/**
 * Storefront Layout — `(store)` route group
 *
 * Wraps all public storefront routes. Supports maintenance mode:
 * if system.technical.maintenanceMode is true, renders a clean Persian
 * Black & Yellow maintenance screen with active contact channels.
 */
import { getStorefrontShellData } from "@/services/db/storefront";
import Link from "next/link";

interface StoreLayoutProps {
  children: React.ReactNode;
}

export default async function StoreLayout({
  children,
}: StoreLayoutProps) {
  const shell = await getStorefrontShellData();

  // Maintenance mode overlay
  if (shell.maintenanceMode) {
    return (
      <html lang="fa" dir="rtl" className="bg-neutral-950 text-neutral-50">
        <body className="min-h-full flex flex-col font-sans">
          <div className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8">
            <div className="max-w-xl text-center">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-yellow-400/10 text-yellow-400 border border-yellow-400/20 text-sm font-semibold mb-6">
                حالت تعمیر و نگهداری
              </div>
              <h1 className="text-3xl font-bold text-neutral-50 mb-4">
                سایت موبوتک در حال به‌روزرسانی است
              </h1>
              <p className="text-neutral-400 mb-8">
                سایت ما به‌ أجل بهبود خدمات و به‌روزرسانی محصولات موقتا غیرفعال است.
                لطفاً در kurze زمانی بازدید فرمایید.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center">
                <Link
                  href="/"
                  className="px-6 py-3 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
                >
                  صفحه اصلی
                </Link>
                <Link
                  href="/contact"
                  className="px-6 py-3 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 transition-colors"
                >
                  تماس با ما
                </Link>
              </div>
            </div>
          </div>
        </body>
      </html>
    );
  }

  return (
    <html lang="fa" dir="rtl" className="bg-neutral-950 text-neutral-50 antialiased">
      <body className="min-h-full flex flex-col font-sans">
        {children}
      </body>
    </html>
  );
}
