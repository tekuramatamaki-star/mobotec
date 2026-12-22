export default function StoreLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8" aria-busy="true">
      <div className="animate-pulse space-y-6">
        <div className="h-8 w-48 rounded-lg bg-neutral-800" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-3 rounded-2xl border border-neutral-800 bg-neutral-900 p-3">
              <div className="aspect-[4/5] rounded-xl bg-neutral-800" />
              <div className="h-4 rounded bg-neutral-800" />
              <div className="h-4 w-2/3 rounded bg-neutral-800" />
            </div>
          ))}
        </div>
        <p className="text-center text-sm text-neutral-400">در حال بارگذاری…</p>
      </div>
    </div>
  );
}
