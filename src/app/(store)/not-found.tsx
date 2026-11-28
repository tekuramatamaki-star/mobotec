/**
 * Public Storefront 404 Page — `/404`
 *
 * Sleek Persian Black & Yellow not-found page with buttons to /
 * and /products.
 */
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-col h-full bg-[#0A0A0A] text-neutral-50 items-center justify-center">
      <div className="max-w-2xl text-center px-4 sm:px-6 lg:px-8">
        <div className="w-20 h-20 rounded-full bg-neutral-800 flex items-center justify-center text-yellow-400 mb-6 mx-auto">
          <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.682l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            <line strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 13v4" />
          </svg>
        </div>
        <h1 className="text-4xl font-bold text-neutral-50 mb-2">صفحه مورد نظر پیدا نشد</h1>
        <p className="text-neutral-400 mb-8">
          صفحه‌ای که دنبال آن هستید موجود نیست یا حذف شده است.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            href="/"
            className="px-6 py-3 bg-yellow-400 hover:bg-yellow-500 text-neutral-950 font-semibold rounded-lg transition-colors"
          >
            بازگشت به صفحه اصلی
          </Link>
          <Link
            href="/products"
            className="px-6 py-3 rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100 transition-colors"
          >
            مشاهده محصولات
          </Link>
        </div>
      </div>
    </div>
  );
}
