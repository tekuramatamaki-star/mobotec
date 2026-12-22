"use client";

import Link from "next/link";

export default function StoreError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center px-4 py-24 text-center">
      <h1 className="text-xl font-bold text-neutral-100">مشکلی پیش آمد</h1>
      <p className="mt-3 text-sm leading-7 text-neutral-400">
        بارگذاری این صفحه با خطا مواجه شد. لطفاً دوباره تلاش کنید؛ اگر مشکل
        ادامه داشت، با پشتیبانی موبوتک در تماس باشید.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-full bg-yellow-400 px-6 py-3 text-sm font-bold text-neutral-950 transition-colors hover:bg-yellow-300"
      >
        تلاش دوباره
      </button>
      <Link
        href="/"
        className="mt-3 rounded-full border border-neutral-700 px-6 py-3 text-sm font-bold text-neutral-200 transition-colors hover:border-yellow-400 hover:text-yellow-400"
      >
        بازگشت به خانه
      </Link>
    </div>
  );
}
