/**
 * Persian role labels for the Mobotech admin panel RBAC.
 *
 * Shared between shell.tsx (badge rendering), dashboard greeting, and any
 * UI that displays an admin role. Keeps English enum values in the DB/API
 * and Persian only in the UI layer.
 */
export const PERSIAN_ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "مدیر کل",
  ADMIN: "مدیر",
  PRODUCT_MANAGER: "مدیر محصولات",
  INVENTORY_MANAGER: "مدیر انبار",
  CONTENT_MANAGER: "مدیر محتوا",
  SEO_MANAGER: "مدیر سئو",
  VIEWER: "ناظر",
};

/** Returns the Persian label for a role, falling back to the raw value. */
export function persianRoleLabel(role: string | null | undefined): string {
  if (!role) return "ناشناخته";
  return PERSIAN_ROLE_LABELS[role] ?? role;
}

/** Returns a short badge color class for a role (higher rank = warmer). */
export function roleBadgeColor(role: string | null | undefined): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "bg-yellow-400/15 text-yellow-300 border border-yellow-400/40";
    case "ADMIN":
      return "bg-orange-500 text-orange-50 border border-orange-600";
    case "PRODUCT_MANAGER":
      return "bg-blue-500 text-blue-50 border border-blue-600";
    case "INVENTORY_MANAGER":
      return "bg-indigo-500 text-indigo-50 border border-indigo-600";
    case "CONTENT_MANAGER":
      return "bg-yellow-500 text-yellow-50 border border-yellow-600";
    case "SEO_MANAGER":
      return "bg-purple-500 text-purple-50 border border-purple-600";
    case "VIEWER":
      return "bg-neutral-500 text-neutral-50 border border-neutral-600";
    default:
      return "bg-neutral-700 text-neutral-200 border border-neutral-600";
  }
}
