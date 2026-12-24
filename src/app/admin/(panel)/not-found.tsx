import Link from "next/link";

export default function AdminNotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-xl font-bold text-neutral-100">این صفحه در پنل مدیریت پیدا نشد</h1>
      <p className="mt-2 text-sm text-neutral-400">ممکن است آدرس را اشتباه وارد کرده باشید.</p>
      <Link href="/admin" className="mt-6 inline-block rounded-lg bg-yellow-400 px-4 py-2 text-sm font-semibold text-neutral-950">
        بازگشت به داشبورد
      </Link>
    </div>
  );
}
