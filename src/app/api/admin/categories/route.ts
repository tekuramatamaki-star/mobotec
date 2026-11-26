/**
 * GET /api/admin/categories
 *
 * Paginated categories listing with search, filtering, and tree option.
 * Response: `{ items, total, page, pageSize, totalPages }` or tree structure.
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/auth/guard";
import { getCategoryTree, listCategoriesFlat } from "@/services/db/categories";
import type { CategoryNode } from "@/services/db/categories";
import { normalizePersianText } from "@/lib/persian";

export async function GET(request: NextRequest) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const params = request.nextUrl.searchParams;
  const asTree = params.get("tree") === "true";
  const search = params.get("search") ?? undefined;
  const includeInactive = params.get("includeInactive") === "true";
  const page = params.get("page") ? parseInt(params.get("page")!, 10) : undefined;
  const pageSize = params.get("pageSize")
    ? parseInt(params.get("pageSize")!, 10)
    : undefined;

  function matchesNormalized(haystack: string, term: string): boolean {
    const needle = normalizePersianText(term);
    if (!needle) return true;
    return normalizePersianText(haystack).includes(needle);
  }

  function filterTreeBySearch(tree: CategoryNode[], term: string): CategoryNode[] {
    if (!term.trim()) return tree;
    const keep = (node: CategoryNode): CategoryNode | null => {
      const children = node.children
        ?.map(keep)
        .filter((child): child is CategoryNode => child !== null) ?? [];
      const matches =
        matchesNormalized(node.name, term) ||
        matchesNormalized(node.slug, term) ||
        children.length > 0;
      return matches ? { ...node, children } : null;
    };
    return tree.map(keep).filter((node): node is CategoryNode => node !== null);
  }

  if (asTree) {
    const tree = await getCategoryTree({ includeInactive });
    const filtered = search ? filterTreeBySearch(tree, search) : tree;
    return NextResponse.json({ items: filtered });
  }

  const flat = await listCategoriesFlat({ includeInactive });
  const filtered = search
    ? flat.filter((f) => matchesNormalized(f.name, search) || matchesNormalized(f.slug, search))
    : flat;

  // Simple pagination for flat list
  const p = Math.max(1, page ?? 1);
  const ps = Math.min(100, Math.max(1, pageSize ?? 50));
  const start = (p - 1) * ps;
  const paginated = filtered.slice(start, start + ps);

  return NextResponse.json({
    items: paginated,
    total: filtered.length,
    page: p,
    pageSize: ps,
    totalPages: Math.ceil(filtered.length / ps),
  });
}

/**
 * POST /api/admin/categories
 *
 * Creates a new category with slug uniqueness, parent validation,
 * specTemplate validation, and ActivityLog entry.
 */
import { z } from "zod";
import { createCategory } from "@/services/db/categories";

const createCategorySchema = z.object({
  name: z.string().trim().min(1, "نام دسته‌بندی الزامی است").max(120),
  slug: z.string().trim().max(200).optional(),
  parentId: z.string().trim().min(1).nullable().optional(),
  icon: z.string().trim().max(16).nullable().optional(),
  image: z
    .object({
      fileId: z.string().trim().min(1).max(256),
      storageProvider: z.string().trim().max(32),
    })
    .nullable()
    .optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  specTemplate: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/),
        label: z.string().trim().min(1).max(120),
        unit: z.string().trim().max(32).optional().or(z.literal("")),
        type: z.enum(["string", "number", "boolean", "select"]).optional(),
      })
    )
    .max(60)
    .optional(),
  seo: z
    .object({
      title: z.string().trim().max(200).optional().or(z.literal("")),
      description: z.string().trim().max(320).optional().or(z.literal("")),
    })
    .optional(),
  sortOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  const auth = await requireAdminApi(["CONTENT_MANAGER", "categories:manage"]);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
  }

  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "اطلاعات واردشده نامعتبر است" },
      { status: 400 },
    );
  }

  // Ensure storageProvider is not undefined
  const payload = {
    ...parsed.data,
    image: parsed.data.image
      ? { ...parsed.data.image, storageProvider: parsed.data.image.storageProvider ?? "telegram" }
      : undefined,
  };

  try {
    const category = await createCategory(payload, {
      adminId: auth.session.id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
    });
    return NextResponse.json({ ok: true, item: category }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error && error.message.includes("یافت نشد")
        ? error.message
        : "ایجاد دسته‌بندی ناموفق بود";
    const status = message.includes("یافت نشد") ? 404 : message.includes("اسلاگ") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}