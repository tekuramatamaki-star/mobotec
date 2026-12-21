/**
 * Public Storefront 404 body — rendered inside the `(store)` layout.
 *
 * The layout already provides `StoreHeader` + `StoreFooter`, so this file only
 * carries the content itself (see `src/components/store/NotFoundContent.tsx`
 * for the shared markup used by the root 404 as well).
 */
import NotFoundContent from "@/components/store/NotFoundContent";

export default function NotFound() {
  return <NotFoundContent />;
}
