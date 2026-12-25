"use client";

/**
 * MobileBottomNav — Fixed bottom navigation for mobile:
 *   خانه (`/`), محصولات (`/products`), وبلاگ (`/blog`), تماس با ما (`/contact`)
 */
import { usePathname } from "next/navigation";
import { Home, ShoppingBag, Newspaper, Phone } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "خانه", icon: Home },
  { href: "/products", label: "محصولات", icon: ShoppingBag },
  { href: "/blog", label: "وبلاگ", icon: Newspaper },
  { href: "/contact", label: "تماس با ما", icon: Phone },
] as const;

export default function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="ناوبری پایین صفحه"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-neutral-800 bg-neutral-950 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="flex justify-around items-center h-12 px-4 md:px-6">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <a
              key={item.href}
              href={item.href}
              className="flex min-w-[48px] min-h-[48px] flex-col items-center justify-center gap-1 px-2 py-1.5 text-xs transition-colors"
              aria-current={isActive ? "page" : undefined}
            >
              <Icon size={20} className={`text-neutral-400 ${isActive ? "text-yellow-400" : ""}`} />
              <span className={`leading-tight ${isActive ? "text-yellow-400 font-semibold" : "text-neutral-400"}`}>
                {item.label}
              </span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
