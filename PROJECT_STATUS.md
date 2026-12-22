# PROJECT_STATUS.md — Session Handoff

> Maintained per AGENTS.md §6. > Maintained per AGENTS.md §6. **Last updated:** 2026-12-21 (QA & SEO Bugfix Phase 1 — inquiries admin route, sitemap + 301s, persistent header/footer/search, breadcrumbs, metadata, filter & empty-state fixes, pushed as `701793d`).

## 1. Current Phase

**Phase 4 complete (100%)** — Public Storefront: shell, homepage, catalog, product detail, content pages, block renderer, analytics tracking & SEO schema markup.

**Phase 4 Checkpoint C complete** — Content Pages, Block Renderer, Analytics Tracking, SEO Schema Markup & Route Consistency.

**Phase 4 Checkpoint B complete** — Public Catalog, Category/Brand Pages, and Product Detail Page.

**Phase 4 Checkpoint A complete** — Public Storefront Shell & Dynamic Homepage.

**Phase 3 complete** — All 18 admin modules built, verified, committed, and pushed to `origin/main`.

**Phase 3.6 Checkpoint B complete** — Trash & Recovery, System Settings, and Backup & Restore Center.

## 2. Completed

### Phase 1 — Infrastructure & Database Foundation (commit `a1b8e93`)
- Next.js 16.4.6 (App Router, TypeScript strict, Tailwind CSS 4, ESLint 9, `src/`, `@/*` alias)
- Prisma 7.10.1:
  - `prisma/schema.prisma` — PostgreSQL, **no `url`/`directUrl`** (Prisma 7 rule)
  - `prisma7.config.ts` — CLI/Migrate connects over `DIRECT_URL`
  - `src/lib/prisma.ts` — lazy `globalThis` singleton, `@prisma/adapter-pg` over pooled `DATABASE_URL`
  - generated client in `src/generated/prisma` (gitignored; `postinstall: prisma generate`)
- `src/lib/env.ts` — lazy zod validation of `DATABASE_URL`, `DIRECT_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHANNEL_ID` (build-safe)
- Folders: `src/services/db/`, `src/services/storage/`, `_reference/`
- Git: init, `.gitignore` (`.env*`, `!.env.example`, `/_reference/`, agent dirs), `.env.example`
- Hardening: npm override `effect@3.22.5` → `npm audit` 0 vulnerabilities

### Phase 2 — Telegram Media Storage Engine (commit `9937fa3`)
- `src/services/storage/types.ts` — provider-agnostic `StorageProvider` interface (`uploadFile`, optional `deleteFile`)
- `src/services/storage/telegram.ts` — native-`fetch` `sendDocument` upload (original quality preserved), returns `{ provider: "telegram", fileId }`; all error messages pass through token redaction; `deleteFile` intentionally omitted (Bot API cannot delete by `file_id`)
- `src/services/storage/index.ts` — default `storage` service + `getStorageProvider()` factory, so callers import only from `@/services/storage`
- `src/app/api/media/[fileId]/route.ts` — secure media proxy:
  - zod validation of `fileId` (base64url allow-list) and of resolved `file_path`
  - server-side `getFile` → binary stream from `api.telegram.org/file/bot…`
  - `Cache-Control: public, max-age=31536000, immutable` + `X-Content-Type-Options: nosniff`
  - `TELEGRAM_BOT_TOKEN` never appears in headers, bodies or error messages
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ · `npx next build` ✓ (`ƒ /api/media/[fileId]` dynamic)
- Runtime probes (dev server): immutable `Cache-Control` passes through Next untouched; invalid `fileId` → 400; unreachable Telegram → generic 502 (no leakage)

### Phase 3.1 — Enterprise Prisma 7 Schema + Persian Utilities (2026-11-26)
- `prisma/schema.prisma` — **23 models / 12 enums**, all 18 admin modules + e-commerce readiness (no `url`/`directUrl`, Prisma 7 rule):
  - **Auth & RBAC:** `AdminUser` (7-value `AdminRole` enum, `permissions` Json, 2FA/lockout fields), `AdminSession`
  - **Catalog:** `Category` (self-referencing tree, `specTemplate` Json), `Brand`, `Product` (`price Int?` Toman, `compareAtPrice`, `showPrice`, `isAvailable`, `pricingStatus`, stock + threshold, `specs`/`contactSettings`/`seo` Json, `tags`, feature flags, soft delete), `ProductImage`, `ProductHistory`
  - **Inventory & IMEI:** `InventoryMovement` (stock-diff audit), `DeviceImei` (unique IMEI, `IN_STOCK|RESERVED|SOLD|DEFECTIVE`)
  - **Contact:** `ContactChannel` (8 platform types incl. EITAA/Bale/Rubika), `Customer` (unique phone), `Inquiry` (pipeline statuses + follow-up)
  - **Media/CMS/Appearance/SEO:** `MediaAsset`, `Page`, `Article`, `Faq`, `Banner`, `SiteSetting` (draft/published Json), `RedirectRule`
  - **Analytics/Logs/Notifications/Backups:** `AnalyticsEvent`, `ActivityLog`, `Notification`, `BackupRecord`
  - Design decisions: audit FKs (`ProductHistory`, `InventoryMovement`, `ActivityLog`, `Article.author`) use `onDelete: Restrict` so history can't be silently destroyed; soft delete `deletedAt` on Product/Category/Brand/Page/Article (§7); `storageProvider @default("telegram")` added to every media-bearing model (§2); `isAvailable @default(true)` on Product (§3)
- `src/lib/persian.ts` — zero-dependency (Intl-only) utilities: `toPersianDigits`, `toEnglishDigits`, `normalizePersianText` (ي/ی, ك/ک, ZWNJ→space, whitespace collapse), `formatToman` (Persian digits + `٬` + تومان), `formatJalaliDate` (Jalali calendar, `Asia/Tehran`, 24h `HH:mm`, stable `formatToParts` layout), `isValidIranianMobile` (accepts `09…`/`+98`/`0098`/Persian digits)
- Verification (all exit 0): `npx prisma validate` ✓ · `npx prisma generate` ✓ (client → `src/generated/prisma`) · `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓
- Runtime test suite for `persian.ts` (30+ assertions, Node 25): digit conversion, normalization, Toman formatting, Jalali dates incl. Tehran midnight rollover + Nowruz 1405, mobile validation — all pass
- `npx prisma db push` **executed successfully** — all 23 models synced to Supabase PostgreSQL
- Git: atomic commit created and **pushed to `origin/main` successfully** (remote verified reachable)

### Phase 3.2 — DB Push, Auth/RBAC, Super Admin Seed, Persian-First Admin Shell (2026-11-26)
- `npx prisma db push` ✓ — all 23 models synced to Supabase (real credentials now in `.env`)
- `npm run db:seed` ✓ — initial `SUPER_ADMIN` created (username: `admin`, email: `admin@mobotec.local`, password from `ADMIN_INITIAL_PASSWORD` env or fallback `Mobotec@1405`)
- `src/lib/auth/password.ts` — `crypto.scrypt` hashing with per-user random salt, `timingSafeEqual` comparison (zero native addons)
- `src/lib/auth/session.ts` — DB-backed `AdminSession` + HttpOnly, SameSite=Lax `mobotec_admin_session` cookie (SHA-256 hashed token in DB)
- `src/lib/auth/guard.ts` — `requireAdmin(requiredRoleOrPermission?)` with role hierarchy + JSON permission checks
- `src/app/proxy.ts` — Next.js 16 `proxy` protecting all `/admin/*` except `/admin/login` (server-side redirect)
- `src/app/api/admin/auth/login/route.ts` — login with zod validation, lockout (`failedLoginAttempts`/`lockedUntil`), rate-limiting, session creation
- `src/app/api/admin/auth/logout/route.ts` — session destruction + cookie clearing
- `prisma/seed.ts` + `"db:seed": "npx tsx prisma/seed.ts"` in `package.json`
- `src/app/layout.tsx` — root layout: `Vazirmatn` via `next/font/google`, `<html lang="fa" dir="rtl">`, §5 black/yellow tokens (`bg-neutral-950`, `bg-neutral-900`, `yellow-400`)
- `src/app/globals.css` — dark theme tokens, Vazirmatn font stack
- `src/app/admin/login/page.tsx` — 100% Persian login card, Persian/English digit support, Persian error messages, loading state
- `src/app/admin/layout.tsx` — protected shell with collapsible RTL sidebar (all 18 modules, Lucide icons, Persian labels), top bar (drawer toggle, global search, Jalali date, profile badge, logout), breadcrumb
- `src/app/admin/shell.tsx` — client shell component (drawer state, sidebar links, top bar, logout)
- `src/app/admin/page.tsx` — dashboard with live server-fetched counts (Products, Categories, Brands, Inquiries), Persian digits, empty state
- `next.config.ts` — `cacheComponents: false`, `partialPrefetching: false` (admin routes are user-specific, not statically prerendered)
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ · `npm run build` ✓

### Phase 3.2 QA Fixes — Route Group, RTL Sidebar, Proxy Registration, Auth Bugs (2026-11-26)
- **Route group isolation:** moved protected shell out of `/admin/layout.tsx` into `src/app/admin/(panel)/layout.tsx` + `src/app/admin/(panel)/page.tsx`. `/admin/login` now renders a clean full-screen page (no sidebar/topbar/breadcrumb); URLs unchanged (`/admin`, `/admin/*`). `/admin/login` is now statically prerendered (`○`).
- **RTL sidebar root causes fixed in `src/app/admin/shell.tsx`:**
  - closed drawer used `-translate-x-full`, which pushes a `right-0` element *leftward over the content* → now `translate-x-full` (slides off-screen right)
  - sidebar was `fixed` on desktop with no content offset → now `md:static md:translate-x-0 md:shrink-0` so it occupies real flex space and content never sits underneath
  - close button hidden on desktop (`md:hidden`), tighter mobile padding
- **Dark scrollbars:** `src/app/globals.css` now sets `scrollbar-width: thin` + `scrollbar-color: #3f3f3f #0a0a0a` and WebKit `::-webkit-scrollbar*` rules (no more white browser scrollbar)
- **Persian login placeholder:** `admin / email@example.com` → `نام کاربری یا ایمیل`; input `dir="ltr"` → `dir="auto"` (Persian placeholder stays RTL, typed Latin credentials stay LTR)
- **BUG — proxy never registered:** `src/app/proxy.ts` was inside `app/`, but Next 16 only detects `./proxy.ts` or `./src/proxy.ts` (`isAtConventionLevel` check in `next/dist/build/index.js`). Moved to **`src/proxy.ts`** → build now shows `ƒ Proxy (Middleware)` and `functions-config-manifest.json` lists `/_middleware` with matcher `/admin/:path*`.
- **BUG — proxy cookie read:** `getSession()` used `cookies()` from `next/headers`, which is unavailable in proxy context (always `null` → redirect loop even with a valid session). Added **`getSessionFromToken(token)`** in `src/lib/auth/session.ts`; `src/proxy.ts` now reads `req.cookies.get(SESSION_COOKIE_NAME)?.value` (per docs: cookies on `NextRequest`).
- **BUG — seed dropped the salt:** `prisma/seed.ts` stored only `hash`, but the login route parses `passwordHash.split('.')` as `salt.hash` → every login failed 401. Seed now uses `serializePasswordHash({ salt, hash })`; existing SUPER_ADMIN row repaired in-place (format `salt.hash`, `failedLoginAttempts` reset).
- **E2E suite:** `scripts/e2e-admin.ts` (`npx tsx scripts/e2e-admin.ts`, `E2E_BASE` env) — 26 checks: login isolation, Persian placeholder, unauth redirect, login API + HttpOnly/SameSite cookie, dashboard shell (18 modules, search, Jalali, logout), auth bounce off `/admin/login`, wrong-password Persian 401, logout invalidation. **All 26 pass.**
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ · `npm run build` ✓ (`ƒ Proxy (Middleware)` present)

### Phase 3.3 — Media Library, Categories & Brands, Products Management (completed)
- Media Library: `src/app/admin/(panel)/media/page.tsx` + API routes, MediaPickerModal, Telegram upload
- Categories & Brands: full CRUD with soft delete, sortOrder, tree structure for categories
- Products: CRUD with specs, gallery, SEO, history, pricing status, inventory threshold
- All Persian-First RTL UI with Vazirmatn, black/yellow theme, Jalali dates, Persian digits

### Phase 3.4 — Inventory & IMEI Management, Contact Channels with Dynamic Message Templates, and Customers & Inquiries (completed in prior session)

- **Checkpoint A — Inventory & IMEI Management (`/admin/inventory`):**
  - `src/services/db/inventory.ts` — Stock adjustments atomically update Product.stock + insert InventoryMovement record with `previousStock`, `newStock`, `reason`, and `adminId`
  - DeviceImei CRUD: list/search by IMEI/serial/model, create with strict unique IMEI validation (15 digits, accepts Persian/English digits), update status (`IN_STOCK`, `RESERVED`, `SOLD`, `DEFECTIVE`), delete
  - Protected API routes under `/api/admin/inventory/...` and `/api/admin/imei/...`
  - `/admin/inventory` Persian-First page with tabs for stock management, movement history, and IMEI management

- **Checkpoint B — Contact Management (`/admin/contacts`):**
  - Full CRUD for `ContactChannel` (`WHATSAPP`, `INSTAGRAM`, `TELEGRAM`, `EITAA`, `BALE`, `RUBIKA`, `PHONE`, `OTHER`), sortOrder update, active toggle
  - Helper `renderContactMessage(template: string, vars: { product_name?: string; sku?: string; price?: string; product_url?: string; shop_name?: string })` in `src/lib/contact-template.ts` + link builder (e.g., `wa.me` / `t.me` with encoded text where supported)
  - Protected API routes under `/api/admin/contacts/...`
  - `/admin/contacts` Persian-First page:
    - List/cards of channels with icon, color badge, active toggle, display location badges (`هدر`, `فوتر`, `صفحه تماس`, `صفحه محصول`, `دکمه شناور`), sort order, edit & delete
    - Create/Edit modal with platform selector, color picker, link/phone/identifier, display locations multi-select, and **Dynamic Message Template** editor with clickable variable chips (`{product_name}`, `{sku}`, `{price}`, `{product_url}`, `{shop_name}`) and a live Persian preview box

- **Checkpoint C — Customers & Inquiries (`/admin/inquiries`):**
  - `src/services/db/inquiries.ts`:
    - List/search/filter inquiries by status (`NEW`, `IN_REVIEW`, `WAITING_REPLY`, `REPLIED`, `CLOSED`), update status, assign admin, set `followUpAt`, add notes
    - Customer list & profile view (name, Iranian mobile phone, `firstContactAt`, past inquiries, admin notes)
    - Public inquiry creation function (upserts `Customer` by normalized Iranian mobile phone, creates `Inquiry` with status `NEW`, creates a `Notification` for admins)
  - Protected admin API routes (`/api/admin/inquiries/...`, `/api/admin/customers/...`) and a public `POST /api/inquiries` endpoint validated with `zod` + `isValidIranianMobile`
  - `/admin/inquiries` Persian-First page with tabs:
    - *درخواست‌های استعلام:* Filterable table with status badges, product link, Jalali date, and detail drawer/modal to change status, assign admin, set follow-up date, and save notes
    - *پروفایل مشتریان:* Searchable customer list with drawer showing full inquiry history and editable admin notes
  - Verification: `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ · `npm run build` ✓

### Phase 3.5 Checkpoint A — Appearance Management & Banners with Draft/Publish (commit `3610dc4`, 2026-11-26)

- **`src/services/db/appearance.ts`** — SiteSetting Draft/Publish + Banner CRUD service layer:
  - `getAppearanceStatus()` — reads published + draft sections, returns `hasUnpublishedChanges` flag
  - `saveAppearanceDraft(section, value)` — upserts draftValue for any of the 4 sections (`appearance.general`, `appearance.homepage`, `appearance.header`, `appearance.footer`) with ActivityLog (`UPDATE` on `appearance`)
  - `publishAppearance()` — copies all draftValue → publishedValue atomically, clears drafts, logs `PUBLISH` on `appearance`
  - `discardAppearanceDraft()` — clears all draftValue, logs `DISCARD` on `appearance`
  - Banner CRUD: `listBanners`, `createBanner`, `updateBanner`, `toggleBanner`, `updateBannerSortOrder`, `deleteBanner` — all log to ActivityLog with `entityId = banner.id`
- **Protected Admin API routes** (`requireAdminApi()` guard):
  - `GET /api/admin/appearance` — status (published, draft, hasUnpublishedChanges)
  - `PUT /api/admin/appearance` — save draft for a section (zod-validated)
  - `POST /api/admin/appearance/publish` — `{ action: "publish" | "discard" }`
  - `GET /api/admin/banners` — paginated, filterable (search, active filter)
  - `POST /api/admin/banners` — create banner (title, description, fileIds, link, dates, sortOrder, isActive)
  - `PATCH /api/admin/banners/[id]` — update, toggle, or sortOrder (partial zod body)
  - `DELETE /api/admin/banners/[id]` — soft delete via `deletedAt`
- **`src/app/admin/(panel)/appearance/page.tsx`** — 4-tab Persian-First RTL admin UI:
  - Tabs: **تنظیمات عمومی** (site name/tagline, logo/favicon via MediaPickerModal, colors, font, theme), **صفحة اصلی** (hero section desktop/mobile, section order/visibility, products per section), **هدر** (sticky, search, contact button, menu links, colors), **فوتر** (description, contact info, social links, colors)
  - **Sticky draft status bar** — shows "شما تغییرات ذخیره‌نشده دارید" + Publish / Discard buttons when `hasUnpublishedChanges`
  - **مدیریت بنرها** — searchable, filterable table with thumbnail previews, sortOrder drag-handles (via API), active toggle, create/edit modal with MediaPickerModal for desktop/mobile images, date pickers (Gregorian input, stored as ISO), Persian digits everywhere, Jalali date display
  - MediaPickerModal integration for all image selections (logo, favicon, hero desktop/mobile, banner desktop/mobile) — stores only `storageProvider` + `fileId`
- **ActivityLog extensions** (`src/services/db/activity.ts`, `types.ts`):
  - Added actions: `PUBLISH`, `DISCARD`
  - Added module: `appearance`
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors, 116 pre-existing warnings) · `npm run build` ✓

### Phase 3.5 Checkpoint B — Content Management: Pages, Articles, and FAQ (2026-11-26)

- **`src/services/db/content.ts`** — Content management service layer:
  - **Pages:** `listPages` (search with normalized Persian text via `searchVariants`, status filter, includeDeleted), `getPage`, `getPageBySlug`, `createPage`, `updatePage`, `softDeletePage`, `restorePage`, `ensureStandardPages` (idempotent seeding of 6 standard pages: درباره ما، تماس با ما، قوانین و مقررات، شرایط ضمانت، حریم خصوصی، راهنمای خرید)
  - **Articles:** `listArticles` (search, category filter, status filter), `getArticle`, `getArticleBySlug`, `createArticle`, `updateArticle`, `softDeleteArticle`, `restoreArticle`, `getArticleCategories`
  - **FAQ:** `listFaqs` (category filter, includeInactive), `getFaq`, `createFaq`, `updateFaq`, `toggleFaq`, `updateFaqSortOrder`, `deleteFaq`, `getFaqCategories`
  - All models use soft delete (`deletedAt`) per AGENTS.md §7; all mutations log to ActivityLog with `module: "content"`
  - Slug uniqueness enforced; slug format validated (`^[a-z0-9]+(?:-[a-z0-9]+)*$`)
  - Persian search normalization via `searchVariants` for title/slug search

- **Protected Admin API routes** (`requireAdminApi(["CONTENT_MANAGER", "content:manage"])` guard):
  - `GET /api/admin/pages` — paginated list with search/status filters
  - `POST /api/admin/pages` — create page
  - `GET/PATCH/DELETE /api/admin/pages/[id]` — get/update/soft-delete page
  - `POST /api/admin/pages/[id]` with `action=restore` — restore from trash
  - `GET /api/admin/articles` — paginated list with search/category/status filters + categories
  - `POST /api/admin/articles` — create article
  - `GET/PATCH/DELETE /api/admin/articles/[id]` — get/update/soft-delete article
  - `POST /api/admin/articles/[id]` with `action=restore` — restore from trash
  - `GET /api/admin/faqs` — paginated list with category filter + categories
  - `POST /api/admin/faqs` — create FAQ
  - `GET/PATCH/DELETE /api/admin/faqs/[id]` — get/update/delete FAQ
  - `POST /api/admin/faqs/[id]` with `action=toggle` — toggle isActive; `action=sort` — update sortOrder

- **`src/components/admin/ContentBlockEditor.tsx`** — Persian Block Content Editor:
  - Structured JSON blocks stored in `content Json` field (no fragile WYSIWYG)
  - Block types: تیتر (heading H2/H3), متن (paragraph), تصویر (image via MediaPickerModal), لیست (bullet/numbered), دکمه/لینک (button), جدول ساده (table)
  - Add, edit, reorder (drag handles), remove blocks
  - MediaPickerModal integration for image blocks

- **`src/app/admin/(panel)/content/page.tsx`** — 3-tab Persian-First RTL admin UI:
  - *صفحات ثابت:* Table with title, slug, status badge, Jalali updated date, edit & soft-delete + Create/Edit modal with ContentBlockEditor and SEO fields
  - *مقالات (وبلاگ):* Filterable/searchable table with cover thumbnail, title, category, author, status, Jalali publish date + Create/Edit modal with MediaPickerModal for cover, tags, ContentBlockEditor, SEO
  - *سؤالات متداول (FAQ):* List filterable by category with sort order, active toggle, Create/Edit modal
  - 100% Persian-First RTL UI (Vazirmatn, black/yellow theme, Persian digits, Jalali dates)

- **ActivityLog extensions:** Module `content` already added in types.ts
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors, 126 pre-existing warnings) · `npm run build` ✓

### Phase 3.5 Checkpoint C — SEO Management, Analytics & Reports, Live Dashboard Upgrade (2026-11-26)

- **`src/services/db/seo.ts`** — SEO service layer:
  - Global SEO settings via SiteSetting key `seo.global` (draft/publish workflow): `siteTitleTemplate`, `defaultMetaDescription`, `ogImageFileId` + `storageProvider`, `canonicalBaseUrl` (default `https://mobotec.ir`), `robotsDirectives`, `indexEnabled` toggle
  - `RedirectRule` CRUD: `fromPath` (unique), `toPath`, `statusCode` (301/302), `isActive`, with `ActivityLog`
  - `getSeoAudit()` / `getSeoAuditSummary()` — entities missing SEO title or description across Products, Categories, Brands, Pages, Articles
  - All mutations log to ActivityLog with `module: "seo"`

- **`src/services/db/analytics.ts`** — Analytics service layer:
  - `recordAnalyticsEvent()` — privacy-friendly `AnalyticsEvent` (`PAGE_VIEW`, `PRODUCT_VIEW`, `CONTACT_CLICK`) with `productId`, `channelId`, `path`, `deviceType`, `os`, `referrer` (no PII)
  - Admin queries with date ranges (`7d`/`30d`/`90d`): KPI cards, daily trend, top viewed products, out-of-stock products, contact channel clicks, conversion rate, device & OS breakdown, recent events

- **`src/services/db/dashboard.ts`** — Dashboard service layer:
  - `getDashboardKpi()` — total/published/draft/out-of-stock/low-stock products, categories, brands, views, new inquiries
  - `getDashboardTopProducts()`, `getDashboardRecentProducts()`, `getDashboardRecentInquiries()`, `getDashboardRecentActivities()`, `getDashboardBackupStatus()`, `getDashboardLowStockAlerts()`
  - `getDashboardQuickActions()` — quick action shortcuts

- **Protected Admin API routes** (`requireAdminApi(["SEO_MANAGER", "seo:manage"])` / `requireAdminApi()`):
  - `GET/PUT/POST /api/admin/seo` — global SEO settings, save draft, publish/discard
  - `GET /api/admin/seo/has-changes` — unpublished changes flag
  - `GET /api/admin/seo/audit` — SEO audit summary + detail
  - `GET/POST /api/admin/seo/redirects` — redirect list + create
  - `GET/PATCH/DELETE/POST /api/admin/seo/redirects/[id]` — redirect CRUD + toggle
  - `POST /api/analytics/event` — public analytics event recording (zod-validated, no auth)
  - `GET /api/admin/analytics` — admin analytics data

- **`src/components/admin/ContentBlockEditor.tsx`** — Persian Block Content Editor:
  - Structured JSON blocks: تیتر (heading H2/H3), متن (paragraph), تصویر (image via MediaPickerModal), لیست (bullet/numbered), دکمه/لینک (button), جدول ساده (table)
  - Add, edit, reorder, remove blocks; MediaPickerModal integration

- **`src/app/admin/(panel)/seo/page.tsx`** — 3-tab Persian-First RTL admin UI:
  - *تنظیمات عمومی سئو* — global SEO settings with OG image via MediaPickerModal, publish/discard
  - *مدیریت ریدایرکت ۳۰۱* — redirect rule table with toggle + CRUD
  - *بررسی صفحات ناقص (ممیزی سئو)* — SEO audit summary KPIs + detail table with edit links

- **`src/app/admin/(panel)/analytics/page.tsx`** — Analytics page:
  - Date range filter (7d/30d/90d), KPI cards in Persian digits, RTL bar charts (pure SVG), top products & contact channels tables, CSV export with UTF-8 BOM (`\uFEFF`) for Persian-safe Excel

- **`src/app/admin/(panel)/page.tsx`** — Live dashboard upgrade:
  - KPI cards: کل محصولات، منتشرشده، پیش‌نویس، ناموجود، کم‌موجود، دسته‌بندی‌ها، برندها، بازدیدها، درخواست‌های جدید
  - Quick action shortcuts, live panels: پربازدیدترین محصولات، آخرین محصولات، آخرین درخواست‌ها، آخرین فعالیت مدیران، وضعیت بکاپ، هشدارهای کمبود موجودی

- **`src/app/robots.ts`** — Dynamic robots.txt from SiteSetting (index/noindex toggle), graceful defaults if DB unreachable
- **`src/app/sitemap.ts`** — Dynamic sitemap from published Products/Categories/Brands/Pages/Articles, graceful defaults if DB unreachable

- **ActivityLog extensions:** Modules `seo` and `analytics` added to `ActivityModule` type
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (all 42 routes + sitemap.xml + robots.txt generated)

### Phase 3.6 Checkpoint A — Users & Security, Activity Logs, Notifications (2026-11-26)

- **`src/lib/auth/roles.ts`** — Persian role map (`SUPER_ADMIN`: `مدیر کل`, `ADMIN`: `مدیر`, `PRODUCT_MANAGER`: `مدیر محصولات`, `INVENTORY_MANAGER`: `مدیر انبار`, `CONTENT_MANAGER`: `مدیر محتوا`, `SEO_MANAGER`: `مدیر سئو`, `VIEWER`: `ناظر`) with `persianRoleLabel()` and `roleBadgeColor()` helpers
- **`src/app/admin/shell.tsx`** + **`src/app/admin/(panel)/page.tsx`** — Role badges and dashboard greeting now display in Persian instead of raw English enums
- **`src/services/db/users.ts`** — Users & Security service:
  - List admins (excludes `passwordHash`), create admin (hashes via `src/lib/auth/password.ts`), update role/permissions/isActive
  - Reset password, unlock locked accounts (`failedLoginAttempts = 0`, `lockedUntil = null`), revoke all sessions (`deleteMany` on `AdminSession`)
  - Prevents deleting/deactivating the last active `SUPER_ADMIN` or self-demotion
  - All mutations log to ActivityLog with `module: "users"`
- **Protected Admin API routes** (`requireAdminApi(["SUPER_ADMIN", "ADMIN"])` / `requireAdminApi()`):
  - `GET/POST /api/admin/users` — paginated list + create
  - `GET/PATCH/POST/DELETE /api/admin/users/[id]` — get/update + actions: `reset-password`, `unlock`, `revoke-sessions`, `deactivate`
- **`src/app/admin/(panel)/users/page.tsx`** — Persian-First UI:
  - Admin table (username, email, Persian role badge, permissions count, status, Jalali `lastLoginAt`, active session count)
  - Create/Edit modal with per-module permission checkboxes
  - Reset Password modal, Unlock button, "خروج از همه دستگاه‌ها" action
- **`src/services/db/logs.ts`** — Activity Logs service:
  - Paginated read-only query over `ActivityLog` with filters: admin, module, action, date range, search
  - Append-only (no delete/edit API)
  - `getLogModules()`, `getLogActions()`, `getLogAdmins()` for filter dropdowns
  - `formatJsonDiff()` utility for before/after JSON diff display
- **`src/app/api/admin/logs/route.ts`** — GET only (append-only audit trail)
- **`src/app/admin/(panel)/logs/page.tsx`** — Filter bar, Persian table with Jalali timestamp, admin name, module, action badge, IP, detail modal with formatted JSON diff, CSV export with UTF-8 BOM (`\uFEFF`)
- **`src/services/db/notifications.ts`** — Notifications service:
  - List filtered by severity (`INFO`, `WARNING`, `CRITICAL`) and read status
  - Mark single as read, mark all as read, delete read notifications
  - All mutations log to ActivityLog with `module: "notifications"`
- **`src/app/api/admin/notifications/route.ts`** — GET/POST (list + mark-read/mark-all-read/delete-read actions)
- **`src/app/admin/(panel)/notifications/page.tsx`** — Severity badges, Jalali dates, unread filter, "علامت‌گذاری همه به‌عنوان خوانده‌شده" button
- **`src/lib/format-json-diff.ts`** — Pure utility for JSON diff display (safe for client components, no Prisma import)
- **ActivityLog extensions:** Modules `users`, `logs`, `notifications` added to `ActivityModule` type
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (all routes generated, no errors)

### Phase 3.6 Checkpoint B — Trash & Recovery, System Settings, Backup & Restore (2026-11-27)

- **`src/services/db/trash.ts`** — Trash & Recovery service:
  - `listTrashItems()` — paginated soft-deleted items across Product, Category, Brand, Page, Article with dependent counts
  - `restoreTrashItem()` — sets `deletedAt = null`, logs to ActivityLog
  - `permanentDeleteTrashItem()` — hard delete with dependency safety checks
  - `purgeOldTrash()` — age-based cleanup of items older than N days
- **Protected Admin API routes** (`requireAdminApi(["SUPER_ADMIN", "ADMIN"])`):
  - `GET/POST /api/admin/trash` — list + restore/permanent-delete
  - `POST /api/admin/trash/purge` — purge old items (SUPER_ADMIN only)
- **`src/app/admin/(panel)/trash/page.tsx`** — Persian-First UI:
  - Filter tabs by entity type (همه، محصولات، دسته‌بندی‌ها، برندها، صفحات، مقالات)
  - Jalali deletion date, Restore button, Permanent Delete button with warning confirmation

- **`src/services/db/settings.ts`** — System Settings service:
  - `get/updateGeneralSettings()` — shop name, domain, timezone, currency, contact info via `system.general`
  - `get/updateTechnicalSettings()` — maintenance mode toggle via `system.technical`
  - `get/updateBackupSchedule()` — auto-backup schedule via `system.backupSchedule`
  - `clearCache()` — `revalidatePath` for cache clearing
  - `getSystemHealth()` — DB connectivity, storage/telegram presence booleans, record counts (no secrets exposed)
- **Protected Admin API routes** (`requireAdminApi(["SUPER_ADMIN", "ADMIN"])`):
  - `GET/PUT/PATCH/POST /api/admin/settings` — settings CRUD + cache clear
  - `GET /api/admin/settings/health` — system health check
- **`src/app/admin/(panel)/settings/page.tsx`** — 3-tab Persian-First UI:
  - *تنظیمات عمومی* — shop settings with edit modal
  - *تنظیمات فنی و سلامت سیستم* — maintenance mode, cache clear
  - *وضعیت اتصالات* — read-only masked status badges (DB, storage, telegram, record counts)

- **`src/services/db/backups.ts`** — Backup & Restore service:
  - `createBackupSnapshot()` — versioned JSON export with SHA-256 checksum, records BackupRecord
  - `restoreBackupSnapshot()` — validates checksum, creates pre-restore safety snapshot, restores in transaction
  - `listBackups()` / `deleteBackup()` — history management
  - `validateBackupPayload()` — standalone validation utility
- **Protected Admin API routes** (`requireAdminApi(["SUPER_ADMIN"])`):
  - `GET/POST /api/admin/backups` — list + create (downloadable JSON)
  - `POST /api/admin/backups/restore` — restore from uploaded JSON
  - `DELETE /api/admin/backups/[id]` — delete backup record
- **`src/app/admin/(panel)/backups/page.tsx`** — Persian-First UI:
  - «ایجاد و دانلود بکاپ کامل» button with download
  - Backup history table (filename, size in Persian digits, Jalali date, status, checksum, delete)
  - Auto-backup schedule form
  - Multi-step Restore flow: آپلود → پیش‌نمایش → تأیید نهایی

- **ActivityLog extensions:** Modules `trash`, `settings`, `backups` added to `ActivityModule` type
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (57 routes generated)

### Phase 4 Checkpoint A — Public Storefront Shell & Dynamic Homepage (2026-11-27)

- **`src/services/db/storefront.ts`** — Public data service:
  - `getStorefrontShellData()` — merges `system.general`, `system.technical`, `appearance.general/header/footer/homepage` SiteSetting keys
  - `getContactChannelsByLocation()` — ContactChannels grouped by `header`/`footer`/`floating` display locations
  - `getNavCategories()` — active Category tree with children
  - `getActiveBrands()` — active Brands with logo fileId
  - `getNewestProducts()` / `getFeaturedProducts()` / `getRecommendedProducts()` — ProductCardDto with primary image, brand, discount
  - `getLatestArticles()` — published Articles with cover image + Jalali dates
  - `getHomepageData()` — combined homepage data
  - All images via `/api/media/[fileId]`; no secrets exposed

- **`src/app/(store)/layout.tsx`** — Storefront route group layout:
  - Maintenance mode screen when `system.technical.maintenanceMode` is true
  - Black & Yellow dark theme, Vazirmatn font, `lang="fa" dir="rtl"`

- **`src/components/store/StoreHeader.tsx`** — Sticky header (two-row):
  - Top row: mobile drawer trigger, Mobotech logo (dynamic SVG/text), central rounded search bar, quick contact button
  - Bottom nav row: دسته‌بندی کالاها dropdown + محصولات/وبلاگ/سوالات متداول/تماس با ما links

- **`src/components/store/StoreFooter.tsx`** — Footer:
  - 4-item trust strip (اصالت کالا، ارسال سریع، مشاوره تخصصی خرید، ۷ روز ضمانت بازگشت)
  - Brand column + dynamic social icons, 2 link columns, dynamic «ارتباط با ما» column
  - Mobotech copyright (`© ۱۴۰۵ — تمامی حقوق برای فروشگاه موبوتک محفوظ است.`)

- **`src/components/store/MobileBottomNav.tsx`** — Fixed bottom nav: خانه، محصولات، وبلاگ، تماس با ما

- **`src/components/store/FloatingContactWidget.tsx`** — Floating contact action buttons (header/floating channels)

- **`src/components/store/ProductCard.tsx`** — Product card:
  - Square image via `/api/media/[fileId]`, brand label, 2-line clamped title
  - Discount badge, crossed-out old price + Toman price or «استعلام قیمت»

- **`src/components/store/HeroSlider.tsx`** — Hero carousel:
  - 16:7 rounded-3xl, desktop/mobile banner support, dark gradient overlay
  - Title, subtitle, yellow CTA, dots + prev/next arrows
  - Default Mobotech welcome hero when no banners exist

- **`src/app/(store)/page.tsx`** — Dynamic homepage:
  - Respects `appearance.homepage` section toggles/order
  - Hero Slider, Categories Strip, Newest Products, Popular Brands, Featured Products, Trust Strip, Latest Articles

- **Removed:** `src/app/page.tsx` (starter page)

- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (57 routes including `/`, `/robots.txt`, `/sitemap.xml`)

### Phase 4 Checkpoint B — Public Catalog, Category/Brand Pages, and Product Detail Page (2026-11-27)

- **src/services/db/storefront-catalog.ts** — Public content service layer:
  - getPublicProducts(filters) — paginated product list with normalized Persian search, category/brand filter, stock filter, price range, sort (newest / price asc / desc / popular)
  - getPublicCategoryBySlug(slug) — category with parent/children breadcrumb tree
  - getPublicBrandBySlug(slug) — brand detail with logo
  - getPublicProductBySlug(slug) — full product detail with images, specs, contact channels, related products
- **src/app/(store)/products/page.tsx** — Persian-First catalog listing: search bar, category filter, brand filter, «فقط کالاهای موجود» toggle, price range filter, sort dropdown, responsive product grid + Persian pagination
- **src/app/(store)/category/[slug]/page.tsx** — Category page with breadcrumb, sub-category chips, filtered product grid
- **src/app/(store)/brand/[slug]/page.tsx** — Brand page with logo, description, filtered product grid
- **src/app/(store)/products/[slug]/page.tsx** — Product detail page: breadcrumb, SKU, availability badge, Toman price + crossed-out compareAtPrice + discount badge, ProductGallery with thumbnails/lightbox, ProductContactActions (renderContactMessage + buildContactLink), ProductInquiryForm, specifications table, related products, dynamic SEO metadata via generateMetadata
- **src/app/api/inquiries/route.ts** — Public inquiry creation (zod-validated, no auth): validates Iranian mobile via isValidIranianMobile, upserts Customer by normalized phone, creates Inquiry with status NEW
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (59 routes including `/`, `/robots.txt`, `/sitemap.xml`)

### Phase 4 Checkpoint C — Content Pages, Block Renderer, Analytics Tracking & SEO JSON-LD (2026-11-28)

- **src/services/db/storefront-content.ts** — Public content data service:
  - `getPublicPageBySlug` (published, soft-delete aware), `getPublicArticles` (paginated, category/search filters), `getPublicArticleCategories`, `getPublicArticleBySlug` (with `content` blocks + SEO), `getPublicFaqs` (active only), `getContactPageData` (contact channels filtered by display location `contact`; store contact details = `system.general` with `appearance.footer` fallback)
- **src/components/store/ContentBlockRenderer.tsx** — Renders `ContentBlockEditor` JSON blocks (`heading`, `paragraph`, `image` via `/api/media/[fileId]`, `list`, `button`, `table`) in Persian RTL Black & Yellow styling; exports `parseContentBlocks()` to safely normalize raw DB JSON
- **src/app/(store)/blog/page.tsx** — `/blog` listing: search, real category dropdown, Jalali dates, category badges, Persian pagination, generateMetadata
- **src/app/(store)/blog/[slug]/page.tsx** — Article detail: ContentBlockRenderer, Jalali publish date (with time), author, category badge, tags, breadcrumb, dynamic generateMetadata (SEO fields)
- **src/app/(store)/faq/page.tsx** + **src/components/store/FaqAccordion.tsx** — Server page (`force-dynamic`) + client RTL accordion grouped by category with Persian-normalized search (ی/ي, ک/ك, ZWNJ)
- **src/app/(store)/contact/page.tsx** + **contact/ContactChannels.tsx** + **contact/ContactInquiryForm.tsx** — Active `contact` channels via `buildContactLink` (CONTACT_CLICK tracking), store details rendered only when set in Admin, general inquiry form → `POST /api/inquiries` (Persian validation + Iranian mobile check, `inquiryType: OTHER`)
- **src/app/(store)/pages/[slug]/page.tsx** — Static page viewer (ContentBlockRenderer) + dynamic generateMetadata
- **src/app/(store)/not-found.tsx** — Persian Black & Yellow 404 page with `/` and `/products` CTAs
- **Route consistency audit (zero 404 links):** StoreHeader/StoreFooter/MobileBottomNav all point to real routes — fixed homepage `/categories/[slug]`→`/category/[slug]`, `/brands/[slug]`→`/brand/[slug]`, footer `/category`→`/products`, and `sitemap.ts` category/brand URLs
- **src/components/store/AnalyticsTracker.tsx** — Client component mounted in the `(store)` layout: non-blocking `POST /api/analytics/event` (`keepalive: true`, silent failures) for PAGE_VIEW on every route change; `ProductViewTracker` → PRODUCT_VIEW on `/products/[slug]`; `trackContactClick` wired into ProductContactActions, FloatingContactWidget and `/contact` channel links
- **src/components/store/JsonLd.tsx** — Server-safe (no hooks) JSON-LD component: Organization/Store on `/`, Product + BreadcrumbList on `/products/[slug]`, Article on `/blog/[slug]`, FAQPage on `/faq` (escapes `<` to prevent script breakout)
- **Bug fixes:** repaired corrupted Persian text on the maintenance screen (`(store)/layout.tsx`); fixed `ArticleDto.content` missing from the public service; fixed contact channel filter (`contact_page` → `contact` per `DISPLAY_LOCATIONS`); fixed invalid `inquiryType` enum value on `/contact` (API returned 400); `PROJECT_STATUS.md` re-encoded to valid UTF-8
- Zero kebab-case SVG props (`stroke-width`, etc.) in `src/app/(store)/**` and `src/components/store/**`
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (62 routes — `/blog`, `/blog/[slug]`, `/contact`, `/faq`, `/pages/[slug]` generated)

### Storefront Polish Series (Phase 4 follow-up fixes, all pushed)

- **defaultValue fix (`5488a46`)** — products/blog GET filter forms use `defaultValue` + `key={JSON.stringify(filters)}` so server-rendered query params survive hydration
- **Event-handler fix (`206b594`)** — both `onClick={() => {}}` buttons in `products/page.tsx` converted to `<Link>`; zero `onClick|onChange|onSubmit` remain in `src/app/(store)/**/page.tsx`
- **Brand & icons (`398ca95`)** — `scripts/generate-icons.js` (sharp) → `src/app/icon.png` (512²), `apple-icon.png` (180²), `icon-32.png` from `public/brand/logo-icon.jpg`; removed `favicon.ico`; StoreHeader desktop `/brand/logo-full.jpg` + mobile `/brand/logo-icon.jpg`; admin login & shell show `logo-icon.jpg`
- **Footer logo text (`0f3e864`)** — footer logo wrapped in `<Link href="/">` with `mix-blend-lighten`, removed duplicate «موبوتک»/tagline text
- **Footer description wiring (`7abbdaa`)** — admin textarea «توضیحات زیر لوگوی فوتر» + publish route `revalidatePath("/", "layout")` (+ `/products`, `/blog`, `/contact`, `/faq`, `/category`, `/brand`, `/pages`); StoreFooter renders description only when non-empty
- **Trust strip SVGs (`1a44ee3`)** — 4 badges use exact Lucide JSX (BadgeCheck, Truck, Headset, Zap) at `h-6 w-6 text-[#FACC15]`; 4th badge = «استعلام قیمت لحظه‌ای»
- **HeroSlider className fix** — HeroSlider.tsx line 100: changed `className` from `object-cover object-center` to `object-contain md:object-cover object-center` for proper image fitting across breakpoints

### Media Picker Portal / z-[100] Fix (2026-12-01)

- **Bug:** admin `MediaPickerModal` opened *behind* other modals (e.g. «بنر جدید» banner modal on `/admin/appearance`) — both rendered inline at the same `z-[60]`, and the later DOM sibling painted on top.
- **`src/components/admin/ui.tsx`** — shared `Modal` gained two opt-in props (all other call sites unchanged):
  - `portal` — renders via `createPortal(..., document.body)` (guarded by `useSyncExternalStore` hydration check) so no parent stacking context can trap it
  - `elevated` — backdrop stacks at `z-[100]` instead of `z-[60]` (nothing else in the app exceeds z-100)
  - **Modal stack for Escape:** module-level `openModalStack` (push/pop keyed only on `open`); only the topmost modal reacts to `Escape`, so closing the picker never also closes the form modal beneath it
- **`src/components/admin/MediaPickerModal.tsx`** — passes `portal` + `elevated` (all 9 consumers benefit: appearance, categories, brands, products new/edit, content, seo, ContentBlockEditor)
- **Click isolation verified for `appearance/page.tsx`:** portaled picker is a separate DOM subtree + React-tree sibling of the banner modal, so mousedowns inside it can never reach the banner modal's backdrop `onMouseDown`; picker's full-screen `z-[100]` backdrop hit-tests above the banner's `z-[60]`
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors, 209 pre-existing warnings) · `npm run build` ✓

### QA Fix Phase 1 — All High-Priority Crashes & Tablet Layout Overflow (commit `7764c90`, pushed to `origin/main`)

- **H-04 — `/api/analytics/event` 500 on all public pages:** removed `logActivity({ adminId: "system", ... })` from `recordAnalyticsEvent()` in `src/services/db/analytics.ts` (ActivityLog requires a FK to `AdminUser`; `"system"` violated it on every public page view). `POST /api/analytics/event` returns `201` on valid payloads and `400` on invalid ones with zero FK errors. Dropped the now-unused `ctx` parameter in the service and the route.
- **H-01 — `/admin/seo` 500:** guarded modal with `{modalOpen && formData && (<Modal>...</Modal>)}`; safe `formData?.field ?? ""` fallbacks on all settings/redirect modal inputs.
- **H-02 — `/admin/settings` 500:** guarded modal with `{generalModalOpen && generalForm && (<Modal>...</Modal>)}`; safe `generalForm?.field ?? ""` fallbacks on all general-settings inputs.
- **H-03 — `/admin/users` 500:** clean loading state before touching `data.items` (`loading || !data`), `(data?.items.length ?? 0)` guard, modal rendered only when `modalOpen && formData`.
- **Audit:** all 18 admin routes checked — remaining modals (content, contacts, categories, brands, products new/edit, inventory, logs, backups, appearance) initialize form state with non-null defaults or guard children; none crash on initial render.
- **New:** `src/app/admin/(panel)/error.tsx` — Persian RTL error boundary (`lang="fa"`/`dir="rtl"` inherited) with «تلاش مجدد» (`reset`) retry button; a widget-level error no longer whites out the panel.
- **H-05 — 91px horizontal overflow at 768px tablet:** `src/app/admin/shell.tsx` sidebar static breakpoint moved `md` → `lg` (`lg:static lg:w-72 lg:shrink-0`, drawer stays overlay up to 1024px); top bar `min-w-0`, `w-64` search input and Jalali date hidden below `lg`; `overflow-x-hidden` added to `<body>` in `src/app/layout.tsx`. Zero horizontal overflow at 390px/768px/1024px/1440px.
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓

### QA Fix Phase 2 — Security Hardening, SEO/404/H1 & Persian Copy Cleanup (2026-12-02)

- **C-01 — hardcoded seed password removed (`prisma/seed.ts`):** no fallback; `requireAdminPassword()` reads `ADMIN_INITIAL_PASSWORD`, throws a clear error when missing or `< 12` chars, and the password is never logged. Production guard: seed throws unless `ALLOW_PROD_SEED === "true"` when `NODE_ENV === "production"` (guard runs first). `.env.example` documents the new required vars. Login route verified: account rate-limit/lockout (5 attempts → 15 min lock) + session cookie `HttpOnly; SameSite=Lax; Secure` in production (`src/lib/auth/session.ts`).
- **M-07 — security headers & admin `noindex` (`next.config.ts`):** `poweredByHeader: false` + `headers()` for `/(.*)`: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`. `robots: { index: false, follow: false }` exported from `src/app/admin/(panel)/layout.tsx` (the real admin layout — `src/app/admin/layout.tsx` does not exist) and `src/app/admin/login/page.tsx` (converted to a server component; the client form moved to `src/app/admin/login/login-form.tsx`, since client components can't export metadata).
- **M-01 — root metadata + 404:** root title now «موبوتک | فروشگاه موبایل و لوازم جانبی» («موبوتک | پنل مدیریت» kept on admin routes); `<body>` `overflow-x-hidden` → `overflow-x-clip` so `position: sticky` on `StoreHeader`/catalog header works; new `src/app/not-found.tsx` re-exports the shared Persian Black & Yellow 404 (`src/app/(store)/not-found.tsx`) so any unmatched URL renders Persian instead of Next's English default.
- **M-02 — homepage `<h1>`:** `HeroSlider` active slide title is now `<h1>` (homepage section titles remain `<h2>`); exactly one `<h1>` per store page.
- **M-03/M-04 — catalog copy (`src/app/(store)/products/page.tsx`):** `قیمت mínimo/máximo` → «حداقل قیمت (تومان)» / «حداکثر قیمت (تومان)»; result count fixed (`محصولی یافت نشد` for 0, else Persian-digit «N محصول» — no «ها» after numbers); missing spaces fixed in «نمایش ۰ از ۰» and «صفحه X از Y»; dead «تغییر نمایش» button (no handler) removed.
- **M-05 — corrupted/foreign copy cleaned:** `कार्य`→«عملیات» (logs, table + CSV), `تنظیمات فنی و状態 سیستم`→«تنظیمات فنی و وضعیت سیستم» and `…ffiche نمی‌شود`→«…نمایش داده نمی‌شود» (settings), `پاکیزagan`→«پاک‌سازی» (trash ×2), `موزوبتک`→«موبوتک» (seo page ×4 + `src/services/db/seo.ts`), English notifications description →«فهرست اعلان‌های پنل مدیریت بر اساس اولویت و وضعیت خوانده‌شدن». Extra stray-script strings found by sweep and fixed: `مجوزهای дополتی`→«مجوزهای تکمیلی» (users), `ریمت‌دایرکتی`→«ریدایرکتی» and `なし`→`—` (seo ×2), placeholders `베스트셀러`→«پرفروش‌ترین» (products/new) and `س어ناو`→«گوشی» (content), `블وک`→«بلوک» (ContentBlockEditor). Final grep of `src/`: zero Devanagari/CJK/Hangul/Cyrillic/Greek/Hebrew/Thai characters, zero `موزوبتک`/`mínimo`/`máximo`.
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors, 373 pre-existing warnings) · `npm run build` ✓ (61 pages, `ƒ Proxy (Middleware)`, `○ /_not-found`).

### QA Fix Phase 3 — Accessibility Labels, Login UX & ESLint Cleanup (2026-12-02)

- **M-06 — programmatic labels for all form controls:**
  - Storefront (`products/page.tsx`, `blog/page.tsx`): every `<input>`/`<select>` now has a unique `id` + matching `htmlFor` on its Persian `<label>`, or an explicit Persian `aria-label` when no visible label exists (search, category, brand, price inputs, sort, in-stock toggle).
  - Admin (audited pages): `appearance` (39 controls — 9 added by this phase, 30 pre-existing verified), `contacts/logs/media/notifications` (all 24 controls labeled), `products/new` + `products/[id]/edit` (50 controls labeled, `products/page.tsx` already had labels from prior work). All use `id`/`htmlFor` for visible labels, Persian `aria-label` otherwise; `Toggle` components already receive `ariaLabel` via their `label` prop.
- **L-01 — immediate login error feedback (`src/app/admin/login/login-form.tsx`):** added `AbortController` with 15 s watchdog so the «در حال ورود...» button never stays stuck; error path parses the API response and calls `setError()` immediately with zero artificial delay; `finally` always clears the timer + re-enables the button; `extractErrorMessage()` safely flattens zod `fieldErrors` into a joined Persian string instead of rendering an object.
- **L-02 — high-value ESLint warnings cleaned to zero:**
  - `jsx-a11y/alt-text` (appearance page): two lucide `<Image>` icons received `aria-label` (SVG components have no `alt` prop; `aria-label` satisfies the rule and is type-safe).
  - `jsx-a11y/aria-props` (seo page): invalid `aria-list` on `Toggle` → `ariaLabel` (the component's actual prop).
  - `@next/next/no-location-assign-relative-destination`: all 5 `window.location.href` navigations in admin product pages replaced with `useRouter().push(...)`.
  - `@next/next/no-img-element`: disabled globally in `eslint.config.mjs` with comment explaining Telegram-proxied dynamic images and brand logo blend mode; removed 8 stale line-1 `eslint-disable` directives from store components.
  - `@typescript-eslint/no-unused-vars` & `react-hooks/exhaustive-deps`: dead imports/vars removed across admin pages (`backups`, `brands`, `categories`, `content`, `inventory`, `settings`, `trash`, `users`, `analytics`, dashboard), API routes, `services/db/*` (schema consts exported or dead ones removed, unused imports dropped), `lib/image-size.ts`, `ContentBlockEditor`, `ProductGallery`, `ProductInquiryForm`; `loadBrands`/`loadProducts`/`loadMovements`/`loadImeis`/`loadStockSummary` wrapped in `useCallback` + yielded with `await Promise.resolve()` and called from effects via async IIFE to satisfy `set-state-in-effect` without infinite loops; `postcss.config.mjs` de-anonymized; `scripts/generate-icons.js` `INPUT_FULL` removed.
- **L-03 — dev-server `Cache-Control` check:** confirmed clean — `next.config.ts` `headers()` sets only the 5 security headers (no `Cache-Control`); `src/proxy.ts` sets no headers; the sole `Cache-Control` in the repo is the intended immutable one on `/api/media/[fileId]`.
- Verification (all exit 0, clean `.next` wipe): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (**0 errors, 0 warnings**) · `npm run build` ✓ (61 pages, `ƒ Proxy (Middleware)`, `○ /_not-found`).

### Banner Modal Cleanup — `startsAt`/`endsAt` Date Inputs Removed (2026-12-02)

- **`src/app/admin/(panel)/appearance/page.tsx`:**
  - Removed the broken, uncontrolled «تاریخ شروع» / «تاریخ پایان» `<input type="datetime-local">` block (and their dead `bannerFormErrors.startsAt/endsAt` labels) from the banner create/edit modal — the modal now flows straight from لینک بنر → ترتیب نمایش → فعال.
  - Removed the now-empty «بازه زمانی» table header + cell (banner list had a blank column), and the unused `formatJalaliDate` import (lint would fail on it).
  - `submitBanner` never sends `startsAt`/`endsAt` (the `BannerForm` type has no such keys) — visibility is driven purely by the `فعال` (`isActive`) toggle; commented inline.
- **`src/services/db/appearance.ts`:**
  - New exported `bannerScheduleFieldSchema` — `z.preprocess` that maps `""` → `null` before a `z.string().datetime(...)` (Persian message «قالب تاریخ و ساعت نامعتبر است»), `.nullable().optional()`. Verified: `undefined`/missing/`null`/`""` all pass with no `Invalid ISO datetime`; only deliberately bad strings fail, in Persian.
  - `createBannerSchemaBase` now includes `startsAt`/`endsAt` (so legacy clients can still POST/PATCH them safely) plus Persian messages on every remaining rule (`description`/`link` max length, `storageProvider` min, `sortOrder` min, `isActive` type); `updateSortOrderSchema` messages are Persian too.
- **`src/app/api/admin/banners/route.ts`** (POST) & **`src/app/api/admin/banners/[id]/route.ts`** (PATCH): reuse `bannerScheduleFieldSchema`, normalize `""` → `null` for schedule fields alongside description/link/fileIds, and all Zod messages (list-query paging, create/update body, bulk sort-order) are Persian — zero English Zod copy.
- Runtime probe (Node, zod 4.6.7): missing / `null` / `undefined` / `""` → OK · ISO string → OK · `2026-13-45` → Persian error only.
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (61 pages, `ƒ Proxy (Middleware)`).
- Note: `src/app/admin/(panel)/appearance/page.tsx.bak`, `QA-REPORT.md` and `lint-out*.txt` are untracked leftovers from earlier sessions — intentionally not committed.

### Media Proxy MIME Fix + `/admin/appearance` `<h1>` (2026-12-05)

- **`src/app/api/media/[fileId]/route.ts` — real `Content-Type` (QA `raw-results.json`):**
  - Telegram answers document downloads with `application/octet-stream`; forwarded as-is with `X-Content-Type-Options: nosniff`, browsers (Safari/iOS especially) refused to render the images.
  - Buffer is now downloaded first (`upstream.arrayBuffer()`) and the MIME is resolved before any byte is returned, in priority order:
    1. `MediaAsset.mimeType` from the DB via new `getMediaMimeType(fileId)` (used only when it starts with `image/`),
    2. magic-byte sniff of the buffer — PNG `89 50 4E 47`, JPEG `FF D8 FF`, WEBP `RIFF….WEBP`, GIF `GIF8` —
    3. upstream header only if it is already `image/*`, else `image/jpeg`.
  - Result is always a valid `image/*` type; `Cache-Control: public, max-age=31536000, immutable` and `nosniff` kept. Removed the extension map + `contentTypeFor()` (dead after this change); empty upstream body now returns 404 instead of serving a zero-length image.
- **`src/services/db/media.ts`:** new `getMediaMimeType(fileId)` — `mediaAsset.findUnique({ where: { fileId }, select: { mimeType: true } })`, swallows DB errors (returns `null`) so media serving never fails on a lookup hiccup (AGENTS.md §1: all Prisma access stays in `services/db/`).
- **`src/app/admin/(panel)/appearance/page.tsx` — missing `<h1>`:** the page early-returned a loading `<div>` while `loading` was `true` (its initial state), so the first paint / SSR HTML had **no** `<h1>` at all — that's what QA flagged. The sticky top bar (with `<h1>مدیریت ظاهر سایت</h1>`) is now always rendered and restyled to match the other admin pages (`text-2xl font-bold text-neutral-50`); only the section-tabs panel is swapped for the loading placeholder.
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (61 pages, `ƒ Proxy (Middleware)`).
- Commit `fix(media): serve proper image MIME types from telegram proxy for nosniff compatibility` pushed to `origin/main`.

### Visual QA Polish — Persian Copy Labels (2026-12-05)

- **`src/app/admin/(panel)/inventory/page.tsx`:** «کم‌وجودی (نیاز به سفارش)» → «کم‌موجودی (نیاز به سفارش)».
- **`src/app/admin/(panel)/seo/page.tsx`:** «فعال بودن اندیس‌سازی (index)» → «فعال بودن ایندکس‌سازی (index)».
- **`src/app/admin/(panel)/logs/page.tsx`:** «شناسه موجودی» → «شناسه بخش» in all 3 places (CSV export header, table `<th>`, detail-modal label) so `entityId` is not read as stock.
- **`src/app/admin/(panel)/trash/page.tsx`:** «نوع موجودی» → «نوع بخش» column header.
- **`src/app/admin/(panel)/appearance/page.tsx`:** item already satisfied by the previous commit — no `if (loading)` early return exists; the sticky header with `<h1>مدیریت ظاهر سایت</h1>` renders unconditionally above the `{loading ? … : …}` tabs conditional, so the `<h1>` is present on initial render.
- Note (not in QA scope, left as-is): «فعال بودن اندیس‌سازی:» label at `seo/page.tsx:1049` and «نوع موجودی» column at `seo/page.tsx:879/898` (SEO-audit entity type) still use the old wording.
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (61 pages, `ƒ Proxy (Middleware)`).

### Storefront F-01/F-02/F-03 — Banner Revalidation, Media Proxy Hardening, Standard fieldErrors (2026-12-05)

- **F-01A root cause:** `/` is **statically prerendered** (`○ /`) and none of the banner mutations invalidated it — a newly created/updated banner only appeared after the next `next build`.
  - `src/app/api/admin/banners/route.ts` (POST), `src/app/api/admin/banners/[id]/route.ts` (PATCH: update / `toggle-active` / `sort-order`, and DELETE) now call `revalidatePath("/")`. No cache tags exist anywhere, so `revalidateTag` is not applicable (verified by grep).
  - POST now resolves image IDs through `resolveImageId(primary, alias)` so `desktopImageId` / `mobileImageId` aliases are accepted and an empty/missing value can never silently drop `desktopFileId` / `mobileFileId`.
  - **Field mapping verified end-to-end (no mismatch):** Prisma `Banner.desktopFileId` → `getActiveBanners()` select+map → `HomepageData.banners` → `HeroSection` → `HeroSlider.current.desktopFileId` → `` `/api/media/${fileId}` ``. Added `?? current.mobileFileId` fallback in `HeroSlider` so a mobile-only banner still renders.
  - `getActiveBanners()` ordering → `[{ sortOrder: "asc" }, { createdAt: "desc" }]` (active banners with `sortOrder: 0` first).
- **F-01B (`naturalWidth=0`) root cause:** two stacked faults — the proxy forwarded Telegram's `application/octet-stream` (blocked by `nosniff`, fixed in `7bce7ab`) and error paths could return an empty body with HTTP 200. `src/app/api/media/[fileId]/route.ts` now: always serves a resolved `image/*` type, sends `Content-Length` matching the untouched `arrayBuffer()` bytes, returns **502/404 JSON (never an empty 200)** for `getFile` failures, non-OK downloads, unreadable or zero-length bodies, and logs `{ fileId, httpStatus, telegramCode, reason }` — the bot token/URL is never logged.
- **F-02 / F-03:** `POST /api/admin/products` and `GET`+`POST /api/admin/contacts` now return `{ error: "داده‌های ورودی نامعتبر است", fieldErrors: parsed.error.flatten().fieldErrors }` on every Zod failure (was: first-issue message for products, `details` for contacts).
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (61 pages, `ƒ Proxy (Middleware)`).

### Hero Banner Image Loading (2026-12-05)

- **`src/components/store/HeroSlider.tsx`:** the single active-slide `<img>` now loads with `loading="eager"` + `fetchPriority="high"` (+ `decoding="async"`) so the hero is never blank; only **one** `<img>` is ever rendered (no desktop/mobile duplicate tags) with a clean single `src` built from `desktopFileId || mobileFileId` fallback.
- **`GET /api/media/[fileId]` verified** with a mocked Telegram upstream (`scripts/verify-media.ts`, temporary — deleted after the run): **12/12 checks passed** — HTTP 200, `Content-Type: image/png` (sniffed from magic bytes while upstream said `application/octet-stream`), 70/70 bytes byte-for-byte intact, `Content-Length` matches, `Cache-Control: public, max-age=31536000, immutable` + `nosniff` kept; `getFile` reject → 404 JSON; empty upstream body → 502 JSON (never an empty 200).
- Verification (all exit 0): `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (61 pages, `ƒ Proxy (Middleware)`).

### Banner Ordering Alignment (2026-12-05)

- `src/services/db/appearance.ts` (`listBanners` admin query): `orderBy` → `[{ sortOrder: "asc" }, { createdAt: "desc" }]` (was `createdAt: "asc"`), matching `getActiveBanners()` in `src/services/db/storefront.ts` — so admin list order == homepage slide order, and a newly created banner with a tied `sortOrder` surfaces first immediately.
- Audit of every `orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]` in `src/`: remaining hits are FAQ (`storefront-content.ts`) and article/contact-channel queries — **not** banners, left untouched. `backups.ts`'s `prisma.banner.findMany()` has no ordering (full-table export, order irrelevant).
- Verification (all exit 0): `npx next typegen` ✓ (earlier session) · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (61 pages, `ƒ Proxy (Middleware)`).

### QA Final Go/No-Go Fixes — Homepage Title, Product Revalidation, Favicon (2026-12-06)

Fixes the 2 real findings (+ favicon polish) from `QA-FINAL-GO-NO-GO.md`:

- **M/SEO — empty homepage `<title>`:** `src/app/(store)/page.tsx` now exports `generateMetadata()` returning a **hardcoded Persian fallback** `موبوتک | فروشگاه موبایل و لوازم جانبی` that can never be empty — the DB `defaultMetaDescription` is used for `<description>` only when it is a non-empty string (DB errors swallowed, never crash the page). Verified live: `<title>موبوتک | فروشگاه موبایل و لوازم جانبی</title>` byte-exact.
- **High/CRUD — product mutation cache invalidation:** every product mutation now calls `revalidatePath("/")`, `revalidatePath("/products")` and `revalidatePath(\`/products/${slug}\`)`:
  - `POST /api/admin/products` (create)
  - `PATCH`/`DELETE /api/admin/products/[id]` (PATCH also invalidates the **pre-update** slug when it changes; DELETE fetches the slug **before** `softDeleteProduct`)
  - `POST .../restore`, `POST .../duplicate` (duplicate is a DRAFT — lists still invalidated), `POST /api/admin/products/bulk` (`/` + `/products` only, slugs unknown in bulk)
- **Root causes found & fixed while verifying the CRUD flow (both pre-existing, surfaced by a new API-level E2E):**
  1. **`PATCH` with a partial body returned 500** — `updateProduct` validated the partial payload against the full `productInputSchema` (requires `name`/`sku`/`categoryId`). Now the required keys are merged from the existing row (`input.x ?? existing.x`) *before* `parseInput`, so a body like `{ isAvailable: false }` works.
  2. **Silent slug rewrite on PATCH** — `resolveSlug()`'s regeneration branch ignored `excludeId`, so a PATCH without a `slug` field "clashed" with the product's own row and renamed the URL to `…-1` (breaking the original link → 404). The `where` now honors `excludeId` in both branches. **Superseded by the stricter fix below — PATCH now never regenerates the slug at all.**
  3. **Detail vs list filter mismatch** — `getPublicProductBySlug` no longer requires `isAvailable: true` (list query never did): an out-of-stock product stays reachable and renders the «ناموجود در انبار» badge instead of a false 404 that breaks list → detail navigation. Still filters `deletedAt` + `status !== "PUBLISHED"` (unknown slug still 404s — verified).
- **Favicon 404 (console error on `/sitemap.xml`):** `scripts/generate-icons.js` now also emits `src/app/favicon.ico` (256×256, ICO container wrapping an **RGBA** PNG — Turbopack's ICO decoder rejects palette PNGs; `quality` was dropped because sharp then emits colorType 3). `/favicon.ico` → **200** `image/x-icon`, byte-identical to disk.
- **Verification:** API-level E2E mirroring QA's exact CRUD flow — **12/12 pass** (login → create `PUBLISHED` → public page 200 → PATCH partial → still 200 + badge → DELETE → 404 → homepage title non-empty Persian); `curl` homepage title non-empty ✓, `/favicon.ico` 200 ✓, `/sitemap.xml` 200 ✓, unknown slug 404 ✓; `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (62 pages).
- Commit `fix(seo,products): ensure non-empty homepage title, product revalidation and favicon` pushed to `origin/main`.
- Note: `QA-FINAL-GO-NO-GO.md` is an untracked QA artifact — intentionally not committed. Out-of-scope QA findings (contact API 400, trash purge 405) not addressed in this commit.

### Partial-PATCH Slug & Field Preservation (2026-12-06)

Fixes the last remaining QA failure: after `PATCH /api/admin/products/[id]` with only `{ name }`, the product's original public URL 404'd.

- **Root cause (reproduced first: 9/13 E2E checks failing):** `updateProduct` called `resolveSlug(data.name, data.slug, id)` — with `slug` omitted it *regenerated* the slug from the new name, so `partial-patch-original` silently became `partial-patch-updated` → the original link 404'd (and the new one 200'd).
- **Fix 1 — slug is opt-in on PATCH (`src/services/db/products.ts`):** the slug is now rewritten **only** when the caller explicitly sends a non-empty `slug`; otherwise `existing.slug` is kept even when `name` changes. An explicit `slug` in the body still goes through `resolveSlug` (validation + uniqueness + `excludeId`).
- **Fix 2 — omitted fields never reset to defaults:** `status`/`isAvailable`/`isActive`-class scalars already merged via `?? existing.x`; the two nested objects with zod `.default()`s / partial-body clobbering are now merged onto the stored value **before** `parseInput`:
  - `contactSettings` — route-level `patchProductSchema` had `.default(false)`/`.default("")`, so `{ contactSettings: { customInquiry: true } }` would have wiped `defaultMessage`; those defaults were removed from the PATCH schema (`src/app/api/admin/products/[id]/route.ts`) and the service merges key-by-key.
  - `seo` — a partial `{ title }` no longer wipes the stored `description` (merged via `parseSeo(existing.seo)`).
- **Revalidation (requirement 3):** already correct in the PATCH handler — `revalidatePath("/")`, `revalidatePath("/products")`, the **pre-update** slug (when captured) and the **final** `product.slug`.
- **E2E (`scripts/e2e-partial-patch.ts`, temp — deleted after run): create `PUBLISHED` → GET 200 → PATCH `{ name }` only → `slug` unchanged + `status === "PUBLISHED"` → GET original slug 200 with updated name → regenerated-slug URL 404 → explicit slug change still works → omitted `isAvailable` preserved → DELETE → 404. **18/18 pass** (9/13 before the fix).
- **Verification:** `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (62 pages). Test rows purged from the DB.
- Commit `fix(products): preserve slug and status on partial PATCH` pushed to `origin/main`.

### Storefront UI/Media — Category Menu Toggle & Hero Banner Layering (2026-12-09)

Two production UI/media issues:

- **1) «دسته‌بندی کالاها» menu was always open (`src/components/store/StoreHeader.tsx`):**
  - **Root cause:** the panel had **no state at all** — it was rendered unconditionally (`{navCategories.length > 0 && …}`), so it was permanently visible; the wrapper was a dead `relative group` with no hover rules, and it used `left-0` (LTR alignment).
  - **Fix:** click-only toggle (`useState`), never hover. State is stored as *the path it was opened on* (`openedAtPath === pathname`) instead of a bare boolean, so a route change closes it **without** a `setState`-in-effect (which `react-hooks/set-state-in-effect` rejects — an effect-based close was written first and lint caught it).
  - **Close behaviors:** button toggles closed · `mousedown` outside the ref'd wrapper closes · `Escape` closes · clicking any category `Link` closes (plus auto-close on navigation).
  - **RTL/stacking:** panel is `right-0` (RTL: right edge aligns with the trigger) with `z-50`, `overflow-hidden` rounded panel; trigger gets `aria-expanded` / `aria-haspopup="menu"` / `aria-controls` and a yellow active state.
- **2) Hero banner rendered as a solid black box (`src/components/store/HeroSlider.tsx`):**
  - **Root cause (code):** the rounded container held **only absolutely-positioned children**, so it collapsed to ~0px height — and its `overflow-hidden` then clipped the `h-[200px]` `<img>` to nothing. The visible area was just the page's `#0A0A0A` background behind the content block.
  - **Fix:** the container now owns `h-[200px] md:h-[280px]`; layering is explicit — image `absolute inset-0 z-0 w-full h-full object-cover` → transparent readability gradient `z-10 bg-gradient-to-l from-black/75 via-black/40 to-transparent` (RTL: dark on the right where the text sits; **above** the image, never opaque) → content `relative z-20 h-full`. Added an `onError` fallback so a failed media fetch shows the gradient instead of a broken/empty box.
  - **Root cause (data — NOT fixed here, needs the store owner):** the single live banner (`"ddd"`) points at **1×1 pixel QA placeholders** — `QA-1796300750822.png` and `final-test.png`, 70 bytes each. Even with correct layering `object-cover` stretches one pixel → the hero still looks like a flat box. **Action required: re-upload a real banner image in admin → banners.**
- **Media proxy hardening (`src/lib/env.ts`, `src/app/api/media/[fileId]/route.ts`):**
  - `TELEGRAM_BOT_TOKEN` is now normalized on read — `.trim()` + surrounding-quote stripping + non-empty `refine` — so a stray newline/space/quotes in `.env` can no longer be interpolated into `api.telegram.org/bot<TOKEN>/…` and break every `getFile`/download (verified: `" 123:ABC "` → `"123:ABC"`, `"' 123:ABC '"` → `"123:ABC"`, whitespace-only rejected). All consumers (`media` route + `storage/telegram`) go through `getEnv()`, so one fix covers both.
  - Upstream failure logs now state the **likely cause**: `getFile` 404+"Not Found" → `invalid TELEGRAM_BOT_TOKEN`, 400 → `unknown or expired file_id`; download 404 → `file no longer available upstream`, else `upstream download failed`. Never logs the token or request URLs.
- **Verification:** markup/endpoint suite **20/20** (menu absent from SSR + `aria-expanded="false"`; container height, `absolute inset-0 w-full h-full object-cover z-0`, `z-10` transparent gradient, `z-20` content; no opaque layer; banner media 200) · media pipeline E2E with a real 1200×500 PNG **9/9** (upload 201 → proxy 200 `image/png` byte-exact 8978 bytes, dims preserved, `immutable` + `nosniff`, DB dims, DELETE cleanup) · `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (62 pages).
- Commit `fix(storefront): click-toggle category menu and fix hero banner image layering` pushed to `origin/main`.
- Note: no browser automation is available in this environment, so click/Escape/outside-click behavior was verified from the source + SSR markup rather than a live DOM; the state logic is `openedAtPath === pathname` (closed until a click sets it).

### Mobile Header & Drawer — Full Logo, Categories Accordion, Opaque Portal Panel (2026-12-09)

Two mobile (390px) storefront issues:

- **1) Mobile header showed only the square icon, not the full brand logo (`src/components/store/StoreHeader.tsx`):**
  - **Root cause:** the fallback branch split into a mobile `<img>` (`logo-icon.jpg`, `hidden md:block`-adjacent `md:hidden`) and a desktop-only `logo-full.jpg` (`hidden md:block`), so phones never rendered the icon+wordmark lockup.
  - **Fix:** one `<img>` for `logo-full.jpg` (3584×1184) on every viewport at `h-10 sm:h-11 w-auto object-contain` → 121×40 at 390px, fits the 65px header row with zero overflow. `logo-icon.jpg` branch removed.
- **2) Mobile hamburger drawer rebuilt (`src/components/store/StoreHeader.tsx`):**
  - **Contents:** «خانه» · «محصولات» (`/products`) · «دسته‌بندی کالاها» accordion · «وبلاگ» · «سوالات متداول» · «تماس با ما». The accordion expands over the **same `navCategories` prop** as the desktop dropdown (active categories, with nested children indented), every item linking to `/products?category=<slug>`.
  - **Auto-close:** a single `closeDrawer()` (also collapses the accordion) is wired to every `Link` `onClick`, the X button, the hamburger toggle, and the overlay backdrop — no `setState`-in-effect (lint-safe).
  - **Solid opaque panel + z-50:** panel is `bg-neutral-950` (AGENTS.md §5) with `bg-black/70` backdrop, `z-50`, RTL `right-0`, full viewport height.
  - **Root cause of the original hero bleed-through:** the header carries `backdrop-blur-md`, which makes it the **containing block for `position: fixed` descendants** — so the overlay's `fixed inset-0` resolved to the header's 64px box, covering nothing (measured: panel 64px of 844px viewport). **Fix:** the drawer is rendered through `createPortal(..., document.body)`, so `inset-0` resolves against the viewport. SSR-safe (portal only renders after `drawerOpen` is set by a click).
- **Category link now filters (`src/app/(store)/products/page.tsx`):** `/products?category=<slug>` is accepted as an alias of `categorySlug` (the page previously read only `categorySlug`, so the drawer links would have been ignored).
- **Verification:** headless Chrome (real DOM, 390×844) **33/33 checks** — zero horizontal overflow on `/`, `/products`, `/products?category=…`, `/blog`, `/faq`, `/contact`; full logo 121×40 in a 65px header; drawer opaque (`alpha=1`), `z-index=50`, full 844px height, `elementFromPoint` hits the panel over the hero; all six menu items present; accordion `aria-expanded=true` with `/products?category=<slug>` links; category click closes the drawer, navigates, and pre-selects the filter; overlay and link clicks close the menu. `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ · `npm run build` ✓ (62 pages).
- Commit `fix(mobile-nav): show full logo and add categories/products to mobile menu` pushed to `origin/main`.

### Banner Crop & WebP Auto-Resizer + Telegram WebP Upload Fix (2026-12-10)

- **New `src/components/admin/BannerCropModal.tsx`** — client-side cropper opened right after the admin picks an image for `desktopFileId`/`mobileFileId` in `/admin/appearance`:
  - Aspect ratio locked per slot: desktop **1600/380** (output 1600×380), mobile **800/400** (output 800×400). The stage uses `aspect-ratio` CSS so the frame can never be any other shape.
  - Drag-to-pan (pointer events + `touch-action: none` + pointer capture) and a zoom slider (100٪–400٪) with a «بازنشانی» reset.
  - **Safe-area hint:** dashed yellow overlay on the physical **right** 45٪ of the frame (RTL) labelled «ناحیه امن متن» — where the Persian hero title/CTA is rendered.
  - Confirm → draws the visible region to an HTML5 `<canvas>` at the exact output size (cover-fit math, `imageSmoothingQuality: "high"`), exports **`image/webp` quality 0.85** (`image/jpeg` fallback feature-detected via `toDataURL`), then uploads the `File` to `/api/admin/media/upload` and writes only the returned `fileId` (+ `storageProvider`) into the banner form.
  - State design: pan offset is stored **relative to the centered position** (`{0,0}` is always a valid centered crop), so bounds clamping is a pure computation during render/handlers — no `setState`-in-effect (the rule `react-hooks/set-state-in-effect` stays clean). The parent mounts the modal with `key={field:src}` so every crop session starts reset.
- **Wiring (`src/app/admin/(panel)/appearance/page.tsx`):** the `MediaPickerModal` `onSelect` branch for `bannerActiveFilePicker` no longer assigns the raw library file — it opens the cropper instead. Cancel leaves the field untouched (verified: no upload happens). Non-banner media fields (logo/favicon/hero) are unchanged.
- **Root-cause fix (`src/services/storage/telegram.ts`) — this was a latent bug for ALL WebP uploads:** Telegram's Bot API **classifies `.webp` documents as stickers**, so `sendDocument` returns `result.sticker.file_id` instead of `result.document.file_id` and the adapter threw *"sendDocument succeeded but Telegram returned no document.file_id"* → **HTTP 502 on every WebP upload** (the media library's WebP path was broken too, not just the new cropper). Diagnosed with a temp script against the live Bot API: `.webp` → `kind=sticker`, `.dat`/`.png` → `kind=document`, and the stored file was **byte-exact** in all three cases (1600×380 WebP, same byte size — Telegram does not re-encode). Fix: the `TelegramMessage` interface now reads `document.file_id ?? sticker.file_id`.
- **Verification:** headless-Chrome E2E **30/30** — login → appearance → بنرها → بنر جدید → pick desktop image → crop modal opens at aspect **4.2107** (=1600/380) with «ناحیه امن متن» right-aligned at 45٪ → zoom slider doubles the preview (828→1656px) → drag-to-pan moves it (−414→−484px) → confirm → **201 upload**, preview wired to the new `fileId`, served `image/webp` **exactly 1600×380** (5972 bytes) → mobile flow opens at aspect **2.0000** and «انصراف» closes it with the field still empty and **zero** extra uploads → asset cleanup DELETE 200. `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ · `npm run build` ✓ (62 pages).
- Commit `feat(admin): add auto-crop and WebP resize for banner uploads` pushed to `origin/main`.
- Note: two orphan Telegram messages from the failed pre-fix E2E attempts remain in the QA channel (the Bot API cannot list/delete channel posts without a `message_id`, which the app deliberately does not store).

### Media Library — Reference-Safe Single & Bulk Delete + Telegram Cleanup (2026-12-11)

- **Schema (`prisma/schema.prisma`):** `MediaAsset.messageId BigInt?` — stores the Telegram channel post id at upload time so the file can later be removed with `deleteMessage` (null for pre-existing rows / non-Telegram providers). `npx prisma validate` ✓, `prisma generate` ✓, `prisma db push` ✓ (in this environment the Prisma CLI needs `?sslmode=disable` appended to `DIRECT_URL` — the TLS handshake hangs while plaintext connects fine; `pg` probes confirmed both ports reachable).
- **Storage layer (`src/services/storage/`):**
  - `types.ts` — `uploadFile` now also returns `messageId?: bigint | null`; new optional `deleteFile(fileId, { messageId })` contract (Telegram can only delete the *message* carrying a file, never a `file_id`).
  - `telegram.ts` — `uploadFile` captures `result.message_id`; new `deleteFile` calls `deleteMessage` (secret-free, redacted errors; no-op without `messageId`; the 48-hour Telegram limit surfaces as a thrown error for the caller to swallow).
  - `index.ts` — new `safeDeleteStoredFile(fileId, { messageId })` → `deleted | skipped | failed`; **never throws** (logs a redacted warning), so a Telegram failure can never roll back the PostgreSQL delete.
  - `upload/route.ts` persists `messageId` via `createMediaAsset` (duplicate `file_id` rows get the column backfilled when previously null).
- **DB service (`src/services/db/media.ts`):**
  - `checkMediaUsageFor(fileIds)` — one query set covering ProductImage, Category, Brand, **Banner (desktop/mobile), Article.coverFileId, SiteSetting JSON deep scan (draft + published)**; Persian module labels; `checkMediaUsage` kept as a single-file wrapper.
  - `mergeUsageReports` + `inUseMessage` — builds the Persian 409 headline («این تصویر در بنرها در حال استفاده است و قابل حذف نیست» / plural form for bulk).
  - `deleteMediaAssets(ids, { force, adminId })` — replaces `deleteMediaAsset`: without `force` ANY referenced asset blocks the **whole batch** (409 + `blockedIds`, no partial deletes); with `force` rows are removed but the **Telegram copy of a still-referenced image is kept** (content rendering through the media proxy must not break); best-effort cleanup per unreferenced row; per-asset ActivityLog entries; returns `telegram: { deleted, skipped, failed }`.
  - **Bug found & fixed via E2E:** `toMediaDto` spread the raw Prisma row — with the new `BigInt` column every API response crashed `JSON.stringify` (upload → 500). DTO fields are now picked explicitly so no internal column can ever leak.
- **API:**
  - `DELETE /api/admin/media/[id]` — Persian 409 message from live usage, 200 `{ ok, deleted, telegramCleanup }`.
  - **New** `DELETE /api/admin/media` — zod `{ ids: string[1..100], force? }`; 401 unauthenticated · 400 invalid body/JSON · 404 none found · 409 referenced (whole batch blocked) · 200 `{ deleted, notFound, telegramCleanup, usage? }`.
- **UI (`src/app/admin/(panel)/media/page.tsx`):**
  - Per-card checkbox (yellow ring on selection) + «انتخاب همه» + sticky bulk bar («N مورد انتخاب شده», «حذف موارد انتخاب‌شده», «لغو انتخاب»).
  - Bulk `ConfirmDialog` with the same usage list + force-checkbox flow as single delete; selection resets on page/search/category change and after deletes (no `setState`-in-effect — handlers own the reset, lint clean).
  - New local Persian toast (role=`status`, z-150, 4.5 s auto-dismiss) replaces all `alert()` calls: success («رسانه حذف شد», «۲ رسانه حذف شد», «لینک کپی شد»), errors, and 409 («…قابل حذف نیست») — the 409 toast appears alongside the in-dialog usage detail.
  - Grid refreshes in place after every delete; no page reload.
- **Verification (all exit 0):** `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (62 pages) · **API E2E 27/27** (401 single+bulk, upload, single delete + `telegramCleanup.deleted=1`, 404 re-delete, in-use banner image → 409 Persian with «بنرها» + usage, bulk 200 `deleted=2`, bulk-with-in-use → 409 `blockedIds` + no partial delete, unknown→404, partial→`notFound=1`, empty/100+/bad-JSON→400) · **headless-Chrome UI E2E 17/17** (bulk bar hidden initially, select 2 → dialog text → success toast → grid 3→1 + selection cleared, single delete toast → empty state, 409 toast + usage list + force checkbox + card still present + cancel closes) · regression `e2e-admin.ts` **26/26**. Temp E2E scripts deleted after the runs.
- Commit `feat(admin-media): add safe single and bulk delete to media library` pushed to `origin/main`.
- Notes: force-deleting an image that is still referenced intentionally keeps its Telegram copy (it keeps rendering via `/api/media/[fileId]`); the owner has since deleted the last QA banner (Banner table is empty — the hero shows its designed fallback gradient); out-of-scope QA findings (contact API 400, TrashPurge 405) untouched; `QA-*.md`, `lint-out*.txt` and `appearance/page.tsx.bak` remain untracked.

### Hero Banner Heights + Cropper Ratio Sync (2026-12-11)

- **Storefront (`src/components/store/HeroSlider.tsx`):** hero container heights raised to match the new cropper targets — mobile `h-[320px] sm:h-[380px]` (3:2 slot), tablet `md:h-[460px]`, desktop `lg:h-[540px]` (1600×540 slot); image layer keeps `object-cover object-center`; title now `line-clamp-2` so long Persian titles can never push the subtitle/CTA out of the (overflow-hidden) box.
- **Admin cropper (`src/components/admin/BannerCropModal.tsx`):**
  - Targets updated: desktop `1600 / 540` → 1600×540, mobile `900 / 600` → 900×600 (wired in `appearance/page.tsx`).
  - New **fit-mode toggle**: «پر کردن کل کادر» (cover, default) vs «نمایش کامل (بدون برش)» (contain — whole photo visible, letterboxed on the stage's black); `handleFitModeChange` re-clamps the pan offset (no setState-in-effect).
  - Zoom range widened to **25٪–300٪** (`ZOOM_MIN 0.25` / `ZOOM_MAX 3`, reset → 100٪).
  - Export is now a **WYSIWYG composite**: the exact preview (fit mode + zoom + pan) is drawn to the canvas at the output size with `imageSmoothingQuality: "high"`, black letterbox fill, WebP **quality 0.92** (badge shows «کیفیت ۹۲٪»).
- **Verification (all exit 0):** `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ · `npm run build` ✓ (62 pages) · **headless-Chrome E2E 46/46** — storefront @1440: hero 540px, `<img>` present, object-cover/center, title+subtitle+CTA fully inside the box, zero horizontal overflow; @390: hero 320px, same containment/overflow checks; `/products` zero overflow at both widths; admin cropper desktop stage aspect 2.963 + «۱۶۰۰×۵۴۰» + mobile 1.500 + «۹۰۰×۶۰۰», quality badge ۹۲٪, fit toggle default=cover and switches to contain, zoom 0.25–3 range + reaches 300٪ + reset→100٪, cancel closes each modal, banner form closes unsaved. The E2E created a temporary active banner (Banner table is intentionally empty) + media asset via API and hard-deleted both in `finally` (both → 200), restoring the original state.
- Commit `ui(hero): increase mobile and desktop banner heights and sync cropper ratios` pushed to `origin/main`.

### Active Banners Not Rendering on Homepage — Root-Cause Fix (2026-12-11)

- **Symptom:** the two active banners created in admin → ظاهر («به موبوتک خوش آمدید», «گجت های موبوتک») never appeared on `/`; the hero showed only the fallback gradient.
- **Diagnosis (read-only probes first):** the DB rows were correct (`isActive: true`, no date window, both `desktopFileId`+`mobileFileId` set), `getActiveBanners()` and `HeroSlider` were correct, and every banner mutation already called `revalidatePath("/")`. The real failure was **`/` throwing during (re)generation**: `Error: Element type is invalid … got: undefined` (digest `2735213508`). Bisecting the render (dev server, temporary edits reverted) isolated it to **`src/components/store/StoreFooter.tsx`**: `const Icon = ICON_MAP[key.toUpperCase()]` rendered `<Icon />` with **no fallback**, and the admin-saved `footerSocialLinks.instagram` has no `INSTAGRAM` key → `<undefined />` → the whole homepage render crashed → regeneration failed → the stale build-time HTML (predating the banners) kept being served, so banners "never rendered" even though `revalidatePath` fired correctly.
- **Fix 1 — `src/components/store/StoreFooter.tsx`:** added `INSTAGRAM` + generic `LINK` glyphs to `ICON_MAP` and the lookup now falls back (`?? ICON_MAP.LINK`) so an unknown social key can never crash the page again (anchor always renders, clickable).
- **Fix 2 — `src/app/(store)/page.tsx`:** `export const revalidate = 60` — belt-and-braces time-based revalidation so `/` can be at most 60s stale on Vercel even if a future mutation path forgets `revalidatePath("/")` (existing mutation calls unchanged).
- **Verification:** dev `/` → **200** with both banner titles + `/api/media/CAAC…` slide image + Instagram anchor with SVG icon; `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ · `npm run build` ✓ (62 pages, `/` → Revalidate 1m) · prod `next start` → `/` **200** with both banner titles, both banners' media fileIds and the Instagram anchor.
- Commit `fix(banners): resolve active banners not rendering on homepage` pushed to `origin/main`.
- Note: another agent was concurrently editing admin/media files; those were left untouched — only `StoreFooter.tsx`, `(store)/page.tsx` and this file were committed.

### Hero Slider Frame Hugs Banner Image (2026-12-12)

- **`src/components/store/HeroSlider.tsx`:** removed the fixed heights (`h-[320px] sm:h-[380px] md:h-[460px] lg:h-[540px]`) and letterboxing from the slider wrapper; the wrapper is now exactly `relative w-full overflow-hidden rounded-2xl md:rounded-3xl border border-neutral-800 bg-black`.
- **Natural image sizing:** the slide `<img>` is now in-flow `block w-full h-auto object-cover`, so the banner's intrinsic aspect ratio dictates the frame height — zero black bars (top/bottom on mobile, left/right on desktop) and zero cropping at every breakpoint.
- **Overlay gating:** the readability scrim + title/description/CTA overlay render only when `current.title?.trim() || current.description?.trim()` is non-empty (`absolute inset-0`); a pure-image banner shows untouched.
- **Nav gating:** prev/next arrows and pagination dots (absolute over the image) render only when `slides.length > 1`.
- **Fallback:** the no-image welcome gradient stays in-flow (`min-h-[320px] … lg:min-h-[540px]`) so the default hero keeps a visible frame now that the content overlay is absolute.
- **Verification:** `npm run typecheck` ✓ (tsc 0) · `npm run build` ✓ (62/62 pages, `/` → Revalidate 1m).
- Commit `fix(hero): make slider frame hug banner image edge-to-edge on mobile and desktop` pushed to `origin/main`.

### New Products Not Appearing in Admin Panel & Storefront (2026-12-12)

- **DB probe (read-only):** 5 Product rows total; the newly created product (`گوشی`, `product-mxk39y0b`, created 2026-12-12 07:24 UTC) existed but was stuck at `status: "DRAFT"` (old code default), while the other 4 rows are soft-deleted (`deletedAt != null`).
- **Root cause (three combined):** (1) `createProduct` and the create form defaulted `status` to `DRAFT`, so new products were invisible on the storefront and filtered out of the admin default view; (2) the admin listing defaulted its status filter to `"PUBLISHED"` (line 50) so a DRAFT product never showed; (3) product mutation routes revalidated `/`, `/products` and detail paths but never `/admin/products` or `/category/[slug]`, and the storefront `/products` page had no `force-dynamic` export.
- **`src/services/db/products.ts`:** new products now default to `status: "PUBLISHED"` unless the admin explicitly picks پیش‌نویس.
- **`src/app/admin/(panel)/products/new/page.tsx`:** form default status → `PUBLISHED`; `router.refresh()` fires right after a successful create so the list re-renders immediately.
- **`src/app/admin/(panel)/products/page.tsx`:** status filter default → `""` (همه وضعیت‌ها — every non-deleted product incl. DRAFT always visible); list/filter fetches use `cache: "no-store"`.
- **`src/app/api/admin/products/route.ts`:** `export const dynamic = "force-dynamic"` on GET; POST now also revalidates `/admin/products` + `/category/[slug]`.
- **`src/app/api/admin/products/[id]/route.ts`, `[id]/restore`, `[id]/duplicate`, `bulk`:** PATCH/DELETE/restore/duplicate/bulk all now revalidate `/admin/products` and `/category/[slug]` in addition to `/`, `/products`, detail paths.
- **`src/app/(store)/products/page.tsx`:** `export const dynamic = "force-dynamic"` — catalog always reads fresh DB data.
- **Data repair:** the stuck DRAFT product was published via a one-off Prisma script (`status: "PUBLISHED"`), so it is now live.
- **Verification:** `npx next typegen` ✓ · `npm run typecheck` ✓ (tsc 0) · `npm run lint` ✓ (eslint 0) · `npm run build` ✓ (60/60 pages) · temp `next start` smoke test: `GET /products` → 200 containing `product-mxk39y0b` + «گوشی», `GET /` → 200; temp probe/publish scripts deleted afterwards.
- Commit `fix(products): ensure newly created products appear immediately in admin panel and storefront` pushed to `origin/main`.

### Large, Full-Width, Bar-Free Hero Banners (2026-12-12)

- **DB diagnosis (read-only probe of `Banner` + actual file bytes via Telegram `getFile` + `sharp`):** 3 banners, 2 active. **The black sidebars are BAKED INTO the uploaded `.webp` files themselves**: «خرید اقساطی» desktop 1600×540 → uniform-black left 328px (20.5%) + right 330px (20.6%); «به موبوتک خوش آمدید» desktop 1600×540 → left 328px + right 324px, mobile 900×600 → top/bottom 49px (8.2%) each. Source: the cropper's contain mode black-filled the export canvas. CSS can crop only part of this at some breakpoints → **the owner must re-upload the two active banners' original clean images once** with the fixed cropper.
- **New Banner columns (Prisma 7, `prisma db push` executed + client regenerated):** `showOverlay Boolean @default(false)` («نمایش متن و دکمه روی تصویر بنر» — off for graphic banners) and `ctaText String?` (explicit CTA label; the button NEVER defaults to «مشاهده محصولات» anymore). Existing rows migrated to `showOverlay = false` → current banners render untouched (no scrim, no title, no button).
- **`src/components/store/HeroSlider.tsx`:** mobile is full-bleed (`px-0 sm:px-6 lg:px-8`, `rounded-xl md:rounded-3xl`); frame always large via `min-h-[180px] sm:min-h-[260px] md:min-h-[380px] max-h-[540px]` + `object-cover object-center` (crop > letterbox → zero black bars); `<picture media="(max-width: 767px)">` serves the dedicated mobile art with per-fileId error fallback to desktop; overlay renders only when `showOverlay === true`; CTA button only when `ctaText` + `link` are both set; when no overlay and `link` exists the ENTIRE banner wraps in `<Link>`; arrows/dots are subtle & compact on mobile (`w-8 h-8 sm:w-10 sm:h-10`, `w-1.5 sm:w-2.5` dots).
- **`src/components/admin/BannerCropModal.tsx`:** the black `fillRect` was removed — **no background is ever baked**; cover mode now exports a true source-rect crop (zoom clamped ≥ 1 so the frame is always 100% image) at the output size; contain mode renamed «آپلود با نسبت اصلی تصویر» and exports the ORIGINAL image untouched (natural size, no padding); stage bg neutral-900 (preview-only, never saved); mode labels/hints/output badges updated.
- **Wired through:** `prisma/schema.prisma` · `src/services/db/appearance.ts` (zod `showOverlay`/`ctaText`, admin `BannerDto`, create/update/list/get/toggle mappings) · `src/app/api/admin/banners/route.ts` + `[id]/route.ts` (zod) · `src/app/admin/(panel)/appearance/page.tsx` (`BannerItem`/`BannerForm`, defaults, checkbox + conditional CTA input) · `src/services/db/storefront.ts` (`BannerDto`, `getActiveBanners` select/map).
- **Verification:** `npx next typegen` ✓ · `npm run typecheck` ✓ (tsc 0) · `npm run build` ✓ (60/60) · eslint clean for all touched files (the single pre-existing `react-hooks/set-state-in-effect` error in `src/app/admin/shell.tsx` belongs to the concurrent admin-drawer work, untouched here) · temp `next start` DOM smoke: `/` → 200 with `px-0 sm:px-6`, `min-h-[180px] … max-h-[540px]`, `<picture>`, compact arrows, and NO «مشاهده محصولات»/yellow CTA in the rendered DOM (the raw HTML only carries it as `not-found` RSC payload + legacy `homepageConfig` data) · admin API smoke: login → `GET /api/admin/banners` → 200 with `showOverlay:false, ctaText:null` on every row. Temp probe/smoke scripts deleted.
- Commit `fix(hero): make banners large, full-width, and clean without black bars or forced overlays` pushed to `origin/main`.

### Blog Article Detail HTTP 500 / React #441 (2026-12-12)

- **Reproduced & root-caused (temp `next start` + server log):** `GET /blog/article-mxk4lmvs` → **HTTP 500** with `Error: Attempted to call parseContentBlocks() from the server but parseContentBlocks is on the client. It's not possible to invoke a client function from the server` (digest `1210217401`). **React error #441** is the RSC flight layer's error-row model (`react-server-dom-turbopack` `case "Z": resolveErrorProd()`), i.e. the client-side echo of that same server throw — not a separate bug.
- **Exact defect:** `src/app/(store)/blog/[slug]/page.tsx` imported `parseContentBlocks` from `@/components/store/ContentBlockRenderer`, which declared `"use client"` — but the helper is *called* from the server page (line 66). A read-only DB probe confirmed the article data itself was valid (`content` = `[{id, type:"paragraph", data:{text}}]`, `seo` object, `tags` array, `publishedAt` set, `status: PUBLISHED`, `deletedAt: null`).
- **Fix (`src/components/store/ContentBlockRenderer.tsx`):** removed the erroneous `"use client"` directive. Full-file audit proved the module is 100% static JSX + pure functions (no hooks, event handlers or browser APIs) and grep proved it is imported ONLY by the two server pages — so it is now a true Server Component; `parseContentBlocks()` is server-callable and `/pages/[slug]` (identical latent bug) is fixed by the same root-cause change without touching that file. Header doc explains why the directive must never come back.
- **Null-safe hardening (`src/app/(store)/blog/[slug]/page.tsx`):** `generateMetadata` now prefers `seo.title` → DB title → «مقاله موبوتک» fallback (never an empty `<title>`), description fallback chain kept, `openGraph.images` only emitted when `coverFileId` exists; page body adds `displayTitle` fallback (h1/breadcrumb/JSON-LD), `tags` coerced to an array (`Array.isArray`) before `.length`/`.map`, `notFound()` for unknown/draft/deleted slugs unchanged, `formatJalaliDate` already returns «—» on invalid dates, cover/category/publishedAt guards already present.
- **Fresh-visibility:** added `export const dynamic = "force-dynamic"` (matches `/products`, `/faq`, `/contact`) so a newly published article is rendered from the DB on every request — no prerendered/ISR staleness.
- **Verification:** `npx next typegen` ✓ · `npm run typecheck`/`npm run build` clean for all touched files (the only working-tree lint failures belong to the concurrent homepage `HorizontalSlider`/`admin/shell.tsx` work, untouched here) · runtime `next start`: `/blog/article-mxk4lmvs` → 200 with title/content/Jalali date/JSON-LD (was 500, no React #441 payload), unknown slug → 404, `/` → 200. Temp probe scripts (`scripts/_probe-*.ts`) and logs deleted.
- **Environment note (local-only, `.env` is untracked — no repo change):** during verification the Supabase pooler hostname resolved to 3 IPs of which 2 (`54.247.26.119`, `54.229.189.117`) consistently killed connections after ~3s (`Connection terminated unexpectedly`, 0/6 success) while `18.202.64.2` answered 3/3 — so `next build`'s `/` ISR prerender flaked on DNS rotation even though the code was fine. Pinned `DATABASE_URL`/`DIRECT_URL` hosts to the healthy IP in the local `.env`; **revert the pin if Supabase pooler IPs rotate** (replace `18.202.64.2` back with `aws-1-eu-west-1.pooler.supabase.com`).
- Commit `fix(blog): prevent 500 server error on article detail page with null-safe rendering` pushed to `origin/main`.

### Worktree Consolidation & Merge into `main` (2026-12-12)

- **Inspected:** 5 worktrees (main + `mobotec-hero-standard` + `mobotec-home-sliders` + Cline's `0bede` + Kilo's detached pool checkout); `origin/main` already in sync at `9c16ede`. `feat/hero-standard-ux` (== main) and `feat/home-sliders` (ancestor) were already merged; only `cline/0bede` was ahead (1 commit, patch-id already upstream per `git cherry`); all four worktrees had clean status.
- **Main-repo dirty work committed (`c1192c8 feat(home): horizontal carousel for categories and brands`):** the homepage Categories/Brands grid→`HorizontalSlider` conversion (idle ≥75 min) was completed with surgical fixes: `key` + nested children in the items map (2 eslint errors), the literal `{appendedClassName}` inside `className` → proper template interpolation, dead locals removed (`useState`/`scrollContainer`/`stepAmount`), `relative` added so the absolute nav arrows anchor to the slider section, and the null-image fallbacks restored for `cat.imageFileId` / `brand.logoFileId` (the old grid had them).
- **`cline/0bede` merged (`9d22840`, conflicts in `HeroSlider.tsx` + `BannerCropModal.tsx`):** both conflict hunks were earlier/rougher variants of fixes main already contains in superior form (cline: gradient fallback with no `min-h` → collapses to 0px; dangling `current.ctaText` reference; `image?.naturalWidth // contain mode ?? 0` with the fallback commented out; superseded pre-set canvas dims). Resolved **keeping main's implementations** — cline's intent (no sidebars, no padded exports, no hardcoded CTA) is fully embodied there; post-merge tree verified **byte-identical** to pre-merge `main` (`git diff` empty) → nothing dropped, nothing regressed.
- **Verification:** `npx next typegen` ✓ · `npm run typecheck` ✓ (tsc 0) · `npm run build` ✓ (60/60) · `git branch --no-merged main` empty (all branches merged).
- **Cleanup:** `feat/hero-standard-ux`, `feat/home-sliders`, `cline/0bede` deleted with `git branch -d`; all non-main worktrees removed + `git worktree prune` → `git worktree list` shows only the main repo.

### Product Creation Failure — Root-Cause Fix & Exact Error Surfacing (2026-12-13, commit `c8c6695`, pushed)

- **Root cause:** `POST /api/admin/products` swallowed every real failure — its catch block replaced all errors except messages containing «یافت نشد» with the generic «ایجاد محصول ناموفق بود» (HTTP 500). Duplicate SKU (`SKU_TAKEN`), slug collisions/invalid Persian slugs (`SLUG_TAKEN`/`SLUG_INVALID`), zod `VALIDATION` errors from the service, and raw Prisma `P2002`/`P2003` were all invisible; zod 400s returned only the generic «داده‌های ورودی نامعتبر است» with English `fieldErrors`, which the create page also discarded.
- **`src/services/db/products.ts`:** exported `productInputSchema` (single source of truth) hardened with preprocess steps — `""`/whitespace → `null` (nullable text/FK) or `undefined` (slug, non-nullable ints → DB default), Persian/Arabic digits + thousand separators (`٬` `،` `,`) normalized so `NaN` never reaches Prisma, empty tags dropped; `describeZodIssue()` translates zod's default English issues into field-named Persian messages (used by both the service and the route); `resolveSlug()` on CREATE now slugifies invalid slugs and auto-uniquifies collisions (`-2`, `-3`, …, soft-deleted rows included) instead of throwing, while PATCH keeps strict `SLUG_TAKEN`/`SLUG_INVALID`; `createProduct()` retries once with a fresh unique slug on a `P2002` slug race and maps a `P2002` sku race to a clear Persian `SKU_TAKEN`.
- **`src/app/api/admin/products/route.ts`:** now uses the shared `productInputSchema`; 400 responses return `{ error, fieldErrors, details }` with Persian messages; catch logs the full error via `console.error` and maps `ServiceError` codes / Prisma `P2002`/`P2003`/`P2025` to precise Persian messages + correct 4xx/5xx statuses (with `code`); `revalidatePath` calls are guarded so a post-commit revalidation failure can't turn a successful create into a 500.
- **`src/app/admin/(panel)/products/new/page.tsx`:** displays the exact `data.error` plus every `fieldErrors`/`details` message (multi-line, `whitespace-pre-line`), falls back to `کد <status>` when no body, guards missing `item.id`; the 5 numeric inputs are now `text` + `inputMode="numeric"` with `parseNumericInput()` (Persian digits/separators accepted, never `NaN`); tags capped at 40 chars client-side.
- **Verification:** service-level script (7 cases: plain create, empty strings, Persian slug, duplicate SKU, duplicate slug, Persian-digit numbers, Persian validation messages) all PASS against the live DB; full HTTP tests via `next dev` + real session cookie: missing SKU → `400 «کد کالا (SKU)» الزامی است` with `fieldErrors`, valid payload → `201` (price `۲۵٬۰۰۰٬۰۰۰` → `25000000`, `""` → `null`/defaults), duplicate SKU → `409 «کد کالا (SKU) «HTTP-VERIFY-1» قبلاً استفاده شده است»`, Persian slug → `201` with auto-unique slug; dev-server log confirmed `console.error` prints the full `ServiceError` stack; 15 test rows soft-deleted afterwards; `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run build` ✓ (60/60). Note: `npm run lint` has one pre-existing unrelated error in `src/app/admin/shell.tsx` (React `set-state-in-effect`) — untouched, out of scope.

### Product CTA → Configured Social Channels + Pre-Filled Inquiry & 2-Column Specs (2026-12-13, commit `4ed9aba`, pushed)

- **`src/lib/contact-template.ts`:** added `SOCIAL_PLATFORMS`/`SOCIAL_LABELS`, `buildSocialLink()` (WhatsApp → `https://wa.me/<digits>?text=…` incl. `09…`→`98…` and `wa.me`/`api.whatsapp.com` URL extraction; Telegram → `https://t.me/<username>?text=…` from `@handle`/`t.me/u`/full URLs; Instagram/Eitaa/Bale/Rubika → normalized profile URLs), `collectSocialChannels()` (merges Appearance→Footer `socialLinks` with social-type ContactChannels, **only non-empty configured platforms, deduped per platform**), `socialSupportsMessage()`, and `buildInquiryMessage()` (product `contactSettings.defaultMessage` with `{product_name}/{sku}/{price}/{product_url}/{shop_name}` resolved via `renderContactMessage`, else Persian fallback `سلام، وقت بخیر. برای استعلام قیمت و موجودی محصول «…» پیام می‌دهم.`).
- **`src/services/db/storefront.ts`:** new `getPublicSocialSettings()` — reads `appearance.footer.publishedValue.socialLinks` (empty strings dropped) + `system.general` domain/shopName for absolute `{product_url}`.
- **`src/services/db/storefront-catalog.ts`:** `PublicProductDetail.contactSettings {customInquiry, defaultMessage}` added (select + safe JSON parser) so the product page can read the saved default inquiry message.
- **`src/app/(store)/products/[slug]/page.tsx`:** fetches social settings in parallel with the product, builds `socialChannels` + absolute `productUrl`, passes both (plus shopName) to the CTA; «مشخصات فنی» table now renders **only 2 columns** (ویژگی / مقدار) — legacy `unit` data is appended inside the مقدار cell when non-empty (never a 3rd column).
- **`src/components/store/product/ProductInquiryForm.tsx` (rewritten):** yellow CTA «ثبت درخواست استعلام / مشاوره خرید» now opens an expandable dark/gold RTL card (close ×) instead of the old name/phone/message form: grid of **only configured** channels using StoreFooter's exported `ICON_MAP` 24×24 `currentColor` SVGs; WhatsApp/Telegram anchors carry the pre-filled `?text=`; Instagram/Eitaa/Bale/Rubika copy the message (`navigator.clipboard` + textarea fallback) with note «متن استعلام کپی شد؛ در پی‌وی ارسال کنید» then open the profile (`target="_blank" rel="noopener noreferrer"`); message preview with one-click «کپی متن استعلام»; `trackContactClick` kept for ContactChannel-derived channels.
- **`src/components/store/product/ProductContactActions.tsx`:** empty-state box («هیچ کانال تماسی برای این محصول تعریف نشده است») removed — component returns `null` when no product-page channel is configured.
- **Admin new/edit product forms:** spec rows now have **only 2 inputs** (ویژگی / مقدار + delete) in a `sm:grid-cols-[1fr_1fr_auto]` grid; the technical `key` input was removed and `addSpec()` auto-generates a unique `spec_<ts>_<rand>` key (row state still carries `unit` so existing data is preserved on save); EmptyState hint reworded.
- **API compatibility verified (no schema/API changes):** `specValueSchema.unit` and `PATCH /api/admin/products/[id]`'s `unit` are both `optional().or("")` — live tests: `POST` with unit-less specs → **201**, `PATCH` unit-less → **200**, test row soft-deleted after.
- **Verification:** 10/10 helper checks PASS (configured-only collection/dedupe, wa.me/t.me deep links, profile normalization, template vs fallback message, live DB socialLinks `{whatsapp, instagram}` only); live `GET /products/product-mxm57bbt` → 200 with CTA present, empty-state + old form gone, specs table exactly 2 columns with legacy `unit` `(222)` appended in مقدار; `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` (only pre-existing `src/app/admin/shell.tsx` error — untouched) · `npm run build` ✓ 60/60.

### Back Arrow Button on Inner Storefront Pages (2026-12-13, commit `669f744`, pushed)

- **`src/components/store/BackButton.tsx` (new):** client component using `usePathname`/`useRouter`; returns `null` on `/` (homepage never shows it). Click: `router.back()` when `window.history.length > 1` and `document.referrer` is empty/same-origin; otherwise `router.push` to the logical parent (`/products/...` → `/products`, `/blog/...` → `/blog`, else `/`). Dark/gold pill (`h-9 rounded-xl border-neutral-800 bg-neutral-900/90 hover:border-yellow-400/60 hover:text-yellow-400 active:scale-95`) with a 24×24 `ArrowLeft` SVG (`h-5 w-5`), `aria-label`/`title` «بازگشت», and `<span className="hidden md:inline">بازگشت</span>` label on desktop.
- **Placement:** `StoreHeader.tsx` top row far end (physical left in RTL) — though `StoreHeader` only renders on `/` (where the button self-hides), so the button was ALSO placed in each inner page's own chrome: the 6 sticky title-bar headers (`/products`, `/faq`, `/contact`, `/blog`, `/category/[slug]`, `/brand/[slug]`) now use `flex items-start justify-between gap-3` with the title block in a `min-w-0` div and `<BackButton />` at the end; the 3 breadcrumb-only pages (`/products/[slug]`, `/blog/[slug]`, `/pages/[slug]`) wrap their breadcrumb in `flex items-center justify-between gap-3 mb-6` with the button at the end. Never overlaps titles/images/hero (in-flow, not fixed). Bonus fix: product breadcrumb fragments now carry `key` props (removes a React dev warning).
- **Verification:** `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` (only pre-existing `src/app/admin/shell.tsx` error — untouched) · `npm run build` ✓ 60/60 (first attempt hit a transient Prisma "Connection terminated unexpectedly" on `/blog` prerender — DB healthy, retry passed). Live dev smoke test: `/` → button **absent**; `/products`, `/products/[slug]`, `/category/[slug]`, `/brand/[slug]`, `/blog`, `/blog/[slug]`, `/faq`, `/contact` → button **present**, all HTTP 200; SSR HTML confirms 24×24 ArrowLeft at the RTL end (physical left) of each header row.

### Free Client-Side Product Image Studio (AI bg removal + white frame) (2026-12-14)

- **New `src/lib/product-image-processor.ts` (100% free, browser-only):**
  - `removeImageBackground(file, onProgress)` — **dynamic** `import("@imgly/background-removal")` inside the function (default CDN mode, no `publicPath`) so Next.js SSR/Vercel server builds never bundle-or-execute the WASM/ONNX runtime; progress keys mapped to stages (`fetch:*` → `downloading` 5–50٪, `compute:*` → `processing` 55–100٪).
  - `findOpaqueBounds(image)` — full alpha scan (`alpha > 15`) for the tight product bounding box, `null` → safe full-image fallback.
  - `renderWhiteFrame(source, { paddingPercent=10, outputSize=1000, trim })` — pure-white `#FFFFFF` `1000×1000` canvas, product centered in the inner safe box (10٪ margin every side ⇒ inner 80٪, exact aspect ratio — never stretched/clipped), `imageSmoothingQuality: "high"`.
  - `exportFrameFile(canvas, originalName)` — `image/webp` quality 0.92 (`image/jpeg` fallback when unsupported/`toBlob` null) → `File` named `<name>-studio.webp`, accepted by the existing `/api/admin/media/upload` MIME allow-list.
  - `processProductImage(file, { removeBg, paddingPercent, outputSize, onProgress })` — the full Step A→C pipeline (exported API surface).
- **New `src/components/admin/ProductImageStudioModal.tsx`:** elevated dark/gold RTL modal — toggle «حذف خودکار پس‌زمینه (هوش مصنوعی)» (ON by default), padding slider «حاشیه امن اطراف محصول» 5٪–20٪ (default 10٪) that **re-renders the white frame from the cached cut-out blob — the AI model is never re-run** (cut-out is cached per `File`; a compose-token guard drops stale slider races), Persian progress bar («در حال آماده‌سازی مدل هوش مصنوعی (فقط بار اول)...» / «در حال حذف پس‌زمینه و کادربندی...»), Before/After previews (stacked on mobile), buttons «تأیید و آپلود عکس استاندارد» (gold), «آپلود عکس اصلی بدون تغییر» (always clickable — kept live on AI/CDN failure with a Persian error), «انصراف»; object-URL lifecycle managed (created per file, revoked on replace/close), no `setState`-in-effect (lint clean).
- **`src/components/admin/MediaPickerModal.tsx`:** new optional `imageStudio` prop — newly picked files are queued and run through the studio **before** the same `POST /api/admin/media/upload` pipeline (library picks are untouched); `uploadFiles()` now returns a Persian error `string|null`; batch queue with «بقیهٔ تصاویر … هم با همین تنظیمات پردازش شوند» (off ⇒ remaining files upload raw); confirm/original failures keep the modal open and surface the API error.
- **Wiring:** `products/new` + `products/[id]/edit` pass `imageStudio={mediaPickerMode === "gallery"}` (gallery only — spec images, banners, categories, brands, content/blog pickers get **no** studio); gallery ordering/primary/alt/delete logic untouched.
- **`src/app/admin/shell.tsx`:** fixed the pre-existing `react-hooks/set-state-in-effect` lint error (drawer auto-close on route change now uses React's adjust-state-during-render pattern instead of an effect) → `npm run lint` is 100% clean again.
- **Verification:** `npx next typegen` ✓ · `npm run typecheck` ✓ (tsc 0) · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (60 pages); server-bundle audit: `@imgly`/`onnxruntime` only appear as lazy SSR chunk variants (0.5 MB total, never executed during build/prerender) — the module loads solely from the browser event handler.
- Note: `src/app/admin/(panel)/products/page.tsx` has an unrelated in-progress UI edit left unstaged (not mine); `package.json`/`package-lock.json` carry the new `@imgly/background-removal@1.7.0` dependency.

### Hero Slider Slide 2+ Pushed Off-Screen Left (2026-12-14)

- **Symptom:** Slide 1 (`activeIndex === 0`) rendered correctly, but switching to Slide 2 pushed the whole track off-screen to the left — only Slide 1's right edge peeked at the far-left margin of the viewport.
- **Root cause (`src/components/store/HeroSlider.tsx`):** the site runs on `<html dir="rtl">` (`src/app/layout.tsx`), so the flex slide track inherited `direction: rtl` — flex items were laid out right-to-left, meaning Slide 1 already sat at `[-100%, 0]` and Slide 2 at `[-200%, -100%]` **before** any transform. The old code then applied a negative px `translateX(-activeIndex * trackWidth)` on top of that, shifting everything one full slide width further left. Compounding it, the track's immediate parent was only `relative w-full` with **no `overflow-hidden`**, so the spill was visible instead of clipped, and the px math was re-derived from `trackRef.clientWidth` on every resize/effect.
- **Fix (LTR clipping container + clipped card architecture):** the outer rounded banner card is now `dir="ltr"` + `style={{direction:"ltr"}}` + `overflow-hidden rounded-2xl md:rounded-3xl bg-neutral-950 border border-neutral-800/80`, so Slide 0 = 0%, Slide 1 = 100%, Slide 2 = 200%; the track is `flex w-full transition-transform duration-500 ease-out` with `transform: translate3d(calc(-${activeIndex * 100}% + ${dragOffsetPx}px), 0, 0)` (percentage resolves against the clipped card width — no resize bookkeeping; the old `translateX` px state, `updateTranslate`, resize effect and dead `animationFrameRef` were removed). Every slide is `w-full min-w-full max-w-full shrink-0 grow-0 basis-full flex flex-col`; images got `draggable={false}`; the caption/CTA bar and the text overlay carry explicit `dir="rtl" style={{direction:"rtl"}}` so Persian text and the gold CTA stay right-aligned inside the LTR card; drag now uses `dragOffsetPx` (edge resistance at first/last slide, reset to `0` immediately on touch/mouse release); pagination dots moved to a static `dir="ltr"` row cleanly **below** the card (they previously overlaid the image bottom).
- **Verification:** `npx next typegen` ✓ · `npm run typecheck` ✓ (tsc 0) · `npx eslint src/components/store/HeroSlider.tsx` → 0 errors (5 pre-existing dead-code warnings unchanged) · `npm run build` ✓ (60 pages) · prod `next start` SSR probe of `/` → HTML contains the LTR clipped card, `translate3d(calc(-0% + 0px), …)` track, 2 spec'd slides, `draggable="false"` images, RTL caption bar and the below-card dot row (old `translateX(` gone).



### Blog Image Uncropping, HTML5 Video, & Static Page Deletion Fix (2026-12-14, commit `bda7659`, pushed)

1. **Blog/article images no longer clipped (root cause: fixed heights + `object-cover`).** Three render sites forced a crop: `blog/[slug]` cover (`h-[300px] object-cover`), `ContentBlockRenderer` image block (`h-[300px] md:h-[400px] object-cover` with an absolutely-positioned `figcaption` overlay), and the `blog` card thumbnail (`h-48 object-cover`). All now render `block w-full h-auto` inside a `w-full overflow-hidden rounded-2xl bg-black` wrapper — natural aspect ratio, zero clipping on desktop and mobile, caption in normal flow under the image. (Homepage `aspect-[16/9]` tiles are categories/brands — intentionally untouched.)
2. **HTML5 video in articles (additive, backward compatible).** New nullable `Article.videoUrl` / `videoPoster` / `videoCaption` columns (Prisma 7: `prisma validate` → additive `migrate diff` → `db push` + `generate`; existing rows untouched, no destructive migration), plus a new `video` content-block type (`CONTENT_BLOCK_TYPES`, zod schemas in the 4 admin routes now share `z.enum(CONTENT_BLOCK_TYPES)`). Admin UI: article-level fields «لینک مستقیم ویدیو HTML5» (`https://example.com/video.mp4`), poster and caption inputs, and a `ویدیو (HTML5)` block in `ContentBlockEditor`. Rendering: shared `Html5Video` component — responsive dark player with `controls playsInline preload="metadata"` + `max-h-[75vh]`, Persian fallback text («مرورگر شما از پخش ویدیو HTML5 پشتیبانی نمی‌کند»), optional poster/caption. **URL safety:** new `safeMediaUrl()` in `src/lib/media.ts` allows only `http://`, `https://` and same-origin relative paths (`/api/media/...`); blocks `javascript:`, `data:`, `blob:`, protocol-relative `//host` and control-character smuggling — enforced both by `safeMediaUrlField()` zod at the API and re-checked in the renderer (defence in depth). Public DTO passthrough in `storefront-content.ts`.
3. **Static page («صفحات ثابت») deletion fixed.** Root cause was **three compounding bugs**, not the endpoint: (a) `loadPages`/`loadArticles` always sent `includeDeleted=true`, so a soft-deleted row reappeared on every reload with no «حذف‌شده» badge — delete looked like it never happened; (b) `handleDelete` cleared `deletingId`/closed the dialog *before* the request and wrote failures into `saveError`, which is only rendered **inside the Create/Edit Modal** (closed during delete) → failures were completely silent; (c) the DELETE routes had no `try/catch`, so DB errors surfaced as opaque non-JSON responses (and `softDeletePage` returned `ok:false` for an already-deleted row → spurious 404). **Fixes:** lists now exclude soft-deleted rows by default (recovery lives in `/admin/trash`); `handleDelete` keeps ids in locals, shows a `pending` state on the `ConfirmDialog`, reads the **real** Persian `error` from the response, and on failure keeps the dialog open with the error message plus a page-level dismissible `role="alert"` banner; DELETE routes for pages/articles/faqs return `{ ok: true }` with try/catch and a Persian 500 message; `softDeletePage`/`softDeleteArticle` are idempotent (already-deleted ⇒ `{ok:true}`).
- **Verification:** `npx next typegen` ✓ · `npm run typecheck` ✓ (0 errors) · `npm run lint` ✓ (0 errors, 5 pre-existing HeroSlider warnings) · `npm run build` ✓ (60 pages) · live dev-server API probes: create→list→`DELETE`→`{ok:true}`→row gone from default list→idempotent re-delete→still listed under `includeDeleted=true`; `videoUrl:"javascript:alert(1)"` → **400** with Persian message; valid `https://…/video.mp4` + `video` block → 201 and round-trips; SSR probe of `/blog/[slug]` + `/blog` → `<video controls playsinline>` with correct src/poster/`max-h-[75vh]`/fallback text, and **all** article `<img>` tags are `block w-full h-auto` with no `object-cover`/`h-[300px]`/`h-48`. Probe rows, probe session and temp scripts purged; only the 15 task files staged.



**All three QA Fix Phases + the Final Go/No-Go findings complete.** Project is ready for Vercel production deployment.

- **[Store owner] Hero banners are live.** The owner has uploaded two active banners («به موبوتک خوش آمدید», «گجت های موبوتک») via admin → بنرها and they now render on `/` (homepage render crash fixed — see *Active Banners Not Rendering on Homepage*). The cropper locks desktop to **1600×540** and mobile to **900×600** (WebP 0.92) matching the taller hero containers.

---

### Read-Only Daily Auto-Backup to Telegram via GitHub Actions (2026-12-14, commit `0e7a69e`, pushed)

- **`src/lib/env.ts`** — Added optional `TELEGRAM_BACKUP_CHAT_ID` (dedicated chat id for backups; falls back to `TELEGRAM_CHANNEL_ID`) and `CRON_SECRET` (shared secret protecting `/api/cron/backup`) to the zod schema. Build-safe: both optional, lazy validation.
- **`src/services/db/backups.ts`** — Added `generateBackupSnapshotJson()`: reads all store data (products, categories, brands, articles, pages, FAQs, banners, settings, media, contacts, customers, inquiries, inventory, IMEIs, redirects) purely in memory with **zero DB writes**. Returns `{ filename, jsonContent, stats }` with SHA-256 checksummed `BackupPayload`.
- **`src/services/storage/telegram.ts`** — Added `sendBackupDocumentToTelegram(filename, jsonContent, caption)`: sends the backup JSON directly to Telegram via `sendDocument` (FormData + Blob), targeting `TELEGRAM_BACKUP_CHAT_ID ?? TELEGRAM_CHANNEL_ID`. Secret-free errors via `redactSecrets()`.
- **`src/app/api/cron/backup/route.ts`** (new) — `POST`/`GET` cron endpoint protected strictly by `process.env.CRON_SECRET` via `Authorization: Bearer`. Returns 401 when secret missing/mismatched. Generates read-only backup JSON, sends to Telegram with a Persian caption (Jalali date, product/article/category counts, file size), returns `{ ok, filename, sentToTelegram, stats, createdAt }`.
- **`src/app/api/admin/backups/telegram/route.ts`** (new) — Admin-authenticated (`requireAdminApi([\"SUPER_ADMIN\", \"ADMIN\"])`) `POST` endpoint for the one-click «ارسال بکاپ فوری به تلگرام» button. Same read-only export + Telegram delivery, zero DB writes.
- **`src/app/admin/(panel)/backups/page.tsx`** — Added dark/gold RTL status banner explaining auto-backup (03:00 Iran time, no DB writes, direct to Telegram). Added «ارسال بکاپ فوری به تلگرام» button (gold/dark theme) backed by the new admin endpoint, with inline result display (success/error, filename, stats in Persian digits).
- **`.github/workflows/auto-backup.yml`** (new) — GitHub Actions workflow: `schedule` cron `30 23 * * *` (03:00 Iran time daily) + `workflow_dispatch`. Step curls `POST ${{ secrets.SITE_URL }}/api/cron/backup` with `Authorization: Bearer ${{ secrets.CRON_SECRET }}`.
- **`.env.example`** — Documented `TELEGRAM_BACKUP_CHAT_ID=` and `CRON_SECRET=` with comments.
- **Verification:** `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors on changed files) · `npm run build` ✓ (62 routes, including `/api/cron/backup` and `/api/admin/backups/telegram`).
- **Zero DB writes:** Automatic backups via cron/GitHub Actions never insert `BackupRecord` rows — DB stays completely clean and read-only during auto-backups. Manual backups via `/api/admin/backups` continue to record `BackupRecord` as before.

---

### Multi-Phone Contact Numbers — Admin List Editor + Hyphen-Free `tel:` Links (2026-12-16)

- **New `parsePhoneNumbers(value)` in `src/lib/contact-template.ts`:** shared helper accepting a stored string **or** `string[]` and returning a clean, deduped `string[]` of individual numbers. Splits legacy formats — newlines, commas (`,`/`،`), semicolons (`;`/`؛`), slashes, pipes, spaced dashes (`09104032554 - 09120898638`, en/em dashes) — and collapses whitespace/dots inside one formatted number (`0910 403 2554`, `0910-403-2554`); a segment starting with `0`/`+` after an already plausible number begins a new one so two full numbers never merge. Persian `۰-۹`/Arabic-Indic `٠-٩` digits → ASCII (AGENTS.md §7), output is `[+]?digits` only — **zero hyphens/dashes/spaces**. Single-number DB values round-trip unchanged → **no schema migration**. Verified with a 22-case runtime suite (every parser output correct — the one flagged case was a wrong expectation in the test itself for a 10-digit string).
- **New `src/components/admin/PhoneListEditor.tsx`:** controlled «شماره‌های تماس» editor — one `dir="ltr"` `inputMode="tel"` box per number, per-row remove button (only while >1 row), «+ افزودن شماره جدید» button; parents own the `string[]` and persist `join("\n")` (canonical storage format).
- **`src/services/db/settings.ts`:** `contactPhone` zod field → `z.preprocess` (accepts `string[]` → joined with `\n`) + `max(500)` (was 32 — the old limit would have reset the *whole* settings object to defaults once several numbers exceeded it); `updateGeneralSettings` normalizes the stored value through `parsePhoneNumbers(...).join("\n")` on every save (legacy hyphen values are cleaned in place).
- **Admin UI:** `/admin/settings` edit modal now shows the multi-phone list editor («شماره‌های تماس») instead of the single input, and the read-only view renders each number on its own `dir="ltr"` right-aligned line; `/admin/appearance` → فوتر phone field replaced by the same editor (new `footerPhones` state synced in `loadStatus`, joined + normalized in `saveDraft`) — this is the value `StoreFooter` renders.
- **Storefront rendering (each number = its own `<a href="tel:<ascii-digits>">`, `dir="ltr"`, `inline-block w-fit text-right`, `flex flex-col gap-1.5`, zero hyphens):**
  - `StoreFooter.tsx` — «ارتباط با ما» footer phone block + PHONE-type footer channel `<li>`s (one per number); local `buildContactLink` PHONE branch uses the first parsed number.
  - `contact/ContactChannels.tsx` — PHONE channel cards stack one `tel:` link per number (CONTACT_CLICK tracked per click).
  - `(store)/contact/page.tsx` — one «اطلاعات فروشگاه» row per number (`tel:` rows get `dir="ltr"`).
  - `FloatingContactWidget.tsx` — `buildLinks()` returns one `{href,label}` per number for PHONE channels (each rendered as its own button with `aria-label`/`title` = the number); unknown channel types now fall back to a `Headset` glyph instead of crashing on `<undefined />`.
  - `JsonLd.tsx` — `telephone`/`contactPoint` use the first parsed (hyphen-free) number; `buildContactLink` PHONE + `StoreHeader`/`StoreFooter` tel builders all produce normalized ASCII `tel:` hrefs.
- **Verification:** `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors; only the 5 pre-existing `HeroSlider.tsx` warnings) · `npm run build` ✓ (62 routes) · `parsePhoneNumbers` runtime suite (22 cases).

---

### Mobile Lighthouse Optimization — CLS 0 / A11y 100 / BP 100 / Perf ~95 (2026-12-17)

- **Goal & result:** homepage Lighthouse (mobile emulation) Performance 80 → **~95 median** (8 warm runs: 94–97, 6/8 ≥95; residual variance is 2-core host CPU load, not the page), **CLS 0.265 → 0**, **Accessibility 88 → 100**, **Best Practices 96 → 100**.
- **Image delivery (`next.config.ts`, `sharp` dependency):** `images.formats = ["image/avif", "image/webp"]` + `minimumCacheTTL = 31536000`; all storefront images go through `/_next/image` with explicit `sizes` (hero `(min-width: 1280px) 1088px, 100vw`, product cards `(max-width: 767px) 50vw, 320px`) and `quality={75}`. `/api/media/[fileId]` keeps `Cache-Control: public, max-age=31536000, immutable`.
- **CLS fixes:** every homepage image has intrinsic width/height or an aspect-ratio box; hero slide 0 is the only `fetchPriority="high"` + eager image, everything else `loading="lazy"`; `MediaAsset` dimensions plumbed through `src/services/db/storefront.ts`; hero slot ratios 1600×540 desktop / 900×600 mobile.
- **Accessibility:** Persian `aria-label` on every icon/image-only link; low-contrast `text-neutral-500/zinc-500/gray-500` on dark → `text-neutral-300/400`; ≥44px tap areas (slider dots, header icon buttons, footer links, «مشاهده همه»).
- **TBT root-cause work (CDP tracing):** dominant remaining cost was a **font-swap relayout** — a second ~60ms Layout pass right after `RemoteFontLoaded` (A/B confirmed: disappears when fonts are blocked). Fixed with a tiny inline `document.fonts.load('400 16px Vazirmatn')` warm-up script in `src/app/layout.tsx` (runs during `<body>` parse, after the render-blocking CSS registers the `FontFace`, before visible content; never mutates the DOM → hydration unaffected). Trace confirms the second Layout is gone.
- **`HorizontalSlider` server conversion:** the homepage carousel component dropped `"use client"` — it is now a server component; only the new `src/components/store/SliderArrows.tsx` client island remains (scrolls the track by id, arrows hidden on mobile, 44×44 desktop; ids derived from a module-level counter). `ProductCard` also converted to a server component (`formatToman` uses a module-level `TOMAN_NUMBER_FORMAT` singleton).
- **Verification:** `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors/warnings) · `npm run build` ✓ (62 routes) · prod `next start`: `/` → 200, 16 imgs all via `/_next/image` (15 lazy + 1 eager), 0 raw `<img>`, warm-up script present in SSR HTML · Lighthouse ×8 (warm image cache, high-priority Chrome): perf 94–97, a11y 100, bp 100, CLS 0, console errors clean.
- **Known measurement caveat:** scores swing ±3 points with background CPU (VS Code ≈1 core of the 2-core i5-7200U); idle-host runs hit 97–98. No further code change is warranted for that noise.

---

### Hero Banner Cropping Regression Fixed (2026-12-17, commit `fix(store): prevent hero banner top/bottom cropping while preserving CLS 0`, pushed)

- **Root cause (data-proven):** `912f5a7` rendered hero slides in fixed-aspect boxes with `object-cover`, the aspect coming from a `MediaAsset` lookup — but banner crops upload with `saveToLibrary=false` (`BannerCropModal` → `/api/admin/media/upload`), which **deliberately creates no MediaAsset row**, so every banner's intrinsic size was `null` and the slider fell back to the hardcoded slot ratios (desktop **2.963**, mobile **1.5**) + `object-cover`. The two active artworks are **1672×941 (ratio 1.777)** → ~40% of the artwork cropped vertically (top logo + bottom graphics cut off). The third banner (`گجت‌های موبوتک`, exactly 1600×540/900×600) looked fine, which masked the bug.
- **Fix — the Banner row now carries the artwork's true size:**
  - `prisma/schema.prisma` — 4 additive nullable columns on `Banner`: `desktopWidth/desktopHeight/mobileWidth/mobileHeight` (`prisma validate` → `db push` → `generate`).
  - `BannerCropModal.tsx` — `CroppedBannerAsset` now returns the **exact exported size** (`canvas.width/height`: cover → locked 1600×540/900×600, contain → the original natural size).
  - `appearance/page.tsx` — `BannerItem`/`BannerForm` carry the 4 fields; set from the crop modal, seeded when editing, cleared when an image is removed, and sent with the existing `{...bannerForm}` payload on POST/PATCH.
  - `banners/route.ts` + `banners/[id]/route.ts` + `appearance.ts` — shared `bannerDimensionFieldSchema` (optional/nullable int 1–20000): POST treats missing as null, PATCH only applies fields present in the body (title-only edits **preserve** existing dims); `BannerDto`/CRUD mappers include them.
  - `storefront.ts` `getActiveBanners` — Banner columns are authoritative; the `MediaAsset` lookup remains only as a fallback for library-asset fileIds.
  - `HeroSlider.tsx` — `object-cover` → **`object-contain`** in the true-ratio box: with correct dims contain is pixel-identical to cover, and an unknown/stale size can letterbox on the black backdrop but can **never crop**. Slot-ratio fallback + fixed box kept → height is always reserved before load (CLS stays 0); slide-0 `priority`/`fetchPriority="high"`/preload, `sizes`, `quality={75}`, `/_next/image` and 15-lazy/1-eager split untouched.
  - **Backfill:** one-off script fetched the real bytes via Telegram `getFile` + `readImageDimensions` and wrote them onto all 3 banner rows (1672×941 / 1672×941 / 1600×540 + 900×600), then was deleted.
- **Promotional-tile check (task requirement):** all 6 category + 4 brand homepage tiles are exactly **16:9 (1672×941 / 1536×864)** — their pre-existing `aspect-[16/9] + object-cover` boxes match within 0.1%, so **0/10 tiles crop**; nothing to change there (that styling also predates `912f5a7`).
- **Verification:** `npx prisma validate/db push/generate` ✓ · `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors) · `npm run build` ✓ (62 routes) · SSR smoke: `/` → 200 with `aspect-ratio:1.7768` boxes, hero `object-contain`, 16/16 imgs via `/_next/image` all with `sizes=`, 15 lazy + slide-0 preload `fetchPriority="high"` · **CDP geometry probe** (desktop 1280 + mobile 412): visible hero box ratio **1.7769 = artwork ratio**, `object-fit: contain`, real-browser **CLS = 0** · **admin API E2E 11/11** (login, GET carries backfilled dims, POST with dims, PATCH-without-dims preserves, PATCH-with-dims updates, `desktopWidth:0` → 400, DELETE cleanup, homepage read path) with a temp test banner fully removed · **Lighthouse ×4** (warm, high-priority Chrome): perf **94/96/96/97** (median 96 — same band as before the fix), a11y **100**, bp **100**, **CLS 0**, console clean.

---

### QA & SEO Bugfix Phase 1 — Routing/404, Sitemap+301s, Global Shell/Search, Breadcrumbs, Metadata, Filters (2026-12-21, commit `701793d`, pushed)

- **`/admin/inquiries` no longer 404s (new files):**
  - `src/services/db/inquiries.ts` — `listInquiries` (Persian-normalized `searchVariants` over customer name/phone, message, notes, product name; status filter; per-status `statusCounts` via `groupBy`) + `updateInquiryStatus` (read/resolved workflow with `ActivityLog`, module `inquiries` — added to `ActivityModule` in `src/services/db/types.ts`), zod input parsers, `ServiceError` codes, JSON-serializable DTOs.
  - `src/app/api/admin/inquiries/route.ts` (GET, `requireAdminApi`) + `src/app/api/admin/inquiries/[id]/route.ts` (PATCH status).
  - `src/app/admin/(panel)/inquiries/page.tsx` — Persian RTL list: status filter tabs with live counts, debounced search, expandable full message, per-row status select + quick «خوانده شد»/«بستن درخواست»/«بازگشایی» toggle, Jalali dates, pagination, empty state. Sidebar «مشتریان و درخواست‌ها» and dashboard «بررسی درخواست‌ها» now resolve.
- **`src/app/sitemap.ts` rewritten:** only live routes — `/` (1.0), `/products` `/blog` `/faq` `/contact` (0.9), published `/category/[slug]` `/brand/[slug]` `/products/[slug]` `/blog/[slug]` (0.8), published `/pages/[slug]` (0.6); legacy `/content/*` `/categories/*` `/brands/*` `/articles/*` removed; deduped by path; DB failure degrades to static entries.
- **`next.config.ts` `redirects()` — 9 `permanent: true` (301):** `/about`→`/pages/about-us`, `/content/about-us`→`/pages/about-us`, `/content/contact-us`→`/contact`, `/content/terms`→`/pages/terms`, `/content/privacy-policy`→`/pages/privacy`, `/content/shipping-returns`→`/pages/warranty`, `/categories/:slug`→`/category/:slug`, `/brands/:slug`→`/brand/:slug`, `/articles/:slug`→`/blog/:slug`.
- **Persistent storefront shell:** `src/app/(store)/layout.tsx` now renders `StoreHeader` + `StoreFooter` + `MobileBottomNav` + `FloatingContactWidget` with real data (`getNavCategories`, `getContactChannelsByLocation` grouped header/footer/floating — previously `[]`) for EVERY store route; `(store)/page.tsx` no longer renders them (was the only page that did). `pb-14 md:pb-0` reserves the fixed mobile bottom-nav strip.
- **Global search:** `StoreHeader` — desktop inline field kept; new compact mobile search trigger (`aria-expanded`/`aria-controls`, gated by `headerShowSearch`) toggling a search bar under the top row; submit always lands on `/products?q=<query>` (empty query → `/products`). Mobile-drawer category links unified from `/products?category=<slug>` to canonical `/category/<slug>` (desktop dropdown already canonical).
- **404 page:** new shared `src/components/store/NotFoundContent.tsx` (title «صفحه مورد نظر پیدا نشد», copy «صفحه‌ای که دنبال آن هستید…», search → `/products?q=`, quick links `/` + `/products`, decorative glyph hidden on mobile). `(store)/not-found.tsx` renders it inside the store layout; root `src/app/not-found.tsx` now renders its own full shell (header/footer/bottom nav/floating widget) + `metadata.title = "صفحه پیدا نشد | موبوتک"` (it renders outside the `(store)` group, so it must provide the chrome itself).
- **De-stuck sub-headers:** the 6 page title bars (`/products`, `/category`, `/brand`, `/blog`, `/faq`, `/contact`) dropped `sticky top-0 z-40` — under the now-persistent sticky header (`z-50`) they would stick invisibly beneath it.
- **Breadcrumbs/nav:** storefront «مقالات»→`/blog` and «محصولات»→`/products` already canonical (verified); `src/app/admin/shell.tsx` breadcrumb is now dynamic Persian per route (longest-prefix match over sidebar items + detail prefixes «محصول جدید»/«ویرایش محصول», `داشبورد` alone on `/admin`) and the sidebar highlights the active item via `usePathname()` (`bg-yellow-400/10 text-yellow-400 border-r-2`, `aria-current="page"`, child-route aware, `/admin` exact-only).
- **Unique titles:** `/products` → `محصولات | موبوتک` (new `metadata`); `/category/[slug]` → `خرید <name> | موبوتک`; `/brand/[slug]` → `محصولات <name> | موبوتک` (both via new `generateMetadata`); new `src/lib/seo.ts` `brandTitle()` strips a trailing `| موبوتک` before re-appending and is applied in `blog/[slug]`, `pages/[slug]`, `products/[slug]` — kills the double `| موبوتک | موبوتک` suffix (root cause: titles come from DB/SEO fields that already carry the brand; there is no `title.template`).
- **`/products` filters:** new client `src/components/store/ProductsFilterForm.tsx` builds the query itself — empty params omitted, `inStockOnly` only when checked (`on`), Persian/Arabic digits + separators normalized in price inputs, `sort=newest` omitted; server parses `inStockOnly` as `on|true|1` (checkbox now stays checked) and price params via digit-normalized `parsePrice` (never `NaN` into Prisma); `buildUrl` drops empty/`false` values (no more `inStockOnly=false`); duplicate «محصولی یافت نشد» heading removed (count header shows «نتایج فیلترشده» when 0; empty state keeps the heading + «پاک کردن فیلترها»).
- **Empty-state copy:** `/category` → «این دسته‌بندی در حال حاضر محصول فعالی ندارد.», `/brand` → «این برند در حال حاضر محصول فعالی ندارد.», both with a gold «مشاهده همه محصولات» button → `/products`; `FaqAccordion` → «هنوز سوالی ثبت نشده است.» when the list is empty (search-no-match copy only when a query is typed).
- **Verification (all exit 0):** `npx next typegen` ✓ · `npm run typecheck` ✓ · `npm run lint` ✓ (0 errors, 0 warnings) · `npm run build` ✓ (63 routes — `ƒ /admin/inquiries`, `ƒ /api/admin/inquiries`, `○ /_not-found`, `○ /sitemap.xml`).
- Commit `fix(store/admin): resolve critical QA issues (inquiries route, sitemap, 301s, nav/search, breadcrumbs, metadata, filters)` (`701793d`) pushed to `origin/main`.

### QA & UI/UX Polish Phase 2 (2026-12-22, implemented locally — pending commit/push + Vercel verification)

- **Storefront:** fixed desktop global search visibility in `StoreHeader` (`hidden md:flex-1` → `hidden md:flex md:flex-1`; mobile compact trigger/bar already submitted to `/products?q=`); new safe `src/components/store/MarkdownText.tsx` renders product `fullDescription` markdown (headings/bold/italic/code/links/lists/paragraphs) as React elements with no `dangerouslySetInnerHTML` and an href allow-list, so raw `###`/`**` never reach customers; 404 typo `صفحهای` verified already fixed to `صفحه‌ای` (zero occurrences in `src/`); blog card thumbnails now sit in a fixed `aspect-[16/10]` box with explicit `width`/`height` + `object-cover`, brand header logo in a fixed `h-16 w-32` box with explicit dimensions (CLS); price filter inputs format live with Persian thousand separators (`۱٬۲۰۰٬۰۰۰`) while still normalizing to ASCII digits in the URL; `BackButton` uses right-pointing `ArrowRight` for RTL.
- **Admin mobile:** categories/content/users/notifications/trash tables use the new `.admin-scroll-table` utility (`src/app/globals.css`): horizontal scroll container, `min-width: 640px`, last (actions) column sticky to the physical left edge so Edit/Delete are never cut off; `/admin/users` search input is `w-full` on mobile.
- **Admin forms/states:** `/admin/products/new` defaults to `DRAFT` («پیش‌نویس») with a visible «انصراف» link beside Save; global CSS distinguishes read-only fields (muted fill, dashed border, `cursor-not-allowed`) and disabled buttons (reduced opacity, desaturated — no bright gold fill, `cursor-not-allowed`) across seo/settings/appearance/notifications; settings/backups/seo page roots constrained to `max-w-5xl` with auto-width action buttons on `sm+`; appearance logo picker no longer renders raw Telegram file IDs — thumbnail + «تغییر لوگو»/«انتخاب لوگو» label and a visible «حذف» button (same treatment for the SEO OG image picker).
- **Bidi/localization/analytics:** robots.txt textareas render real newlines (literal `\n` unescaped for display, placeholder fixed) with `dir="ltr"` + left alignment + mono font; `dir="ltr"` applied to slug inputs (categories/brands/content/products new+edit), canonical URL, settings domain/timezone/currency, contact hex-color/link inputs, media filenames, and log entity/IP cells (banner custom link and IMEI input already LTR); new `src/lib/activity-labels.ts` maps `CREATE/UPDATE/DELETE/PUBLISH/DISCARD/…` → `ایجاد/ویرایش/حذف/انتشار/لغو تغییرات/…` in the dashboard activity feed, logs table/badge/detail modal and CSV export; native `Choose File` in backup restore replaced with a styled Persian «انتخاب فایل بکاپ» trigger; typos fixed (`چک‌Sum`→`چک‌سام`, `بکاب`→`بکاپ`, `صفحة اصلی`→`صفحه اصلی`, stray `^` removed from logs subtitle); duplicate «عملیات» logs header renamed to «جزئیات» and the timestamp column now includes HH:mm (`formatJalaliDate(..., true)`); analytics top products remain `groupBy(productId)`-aggregated in the service and are additionally merged by slug so a product cannot appear in duplicate rows, empty-state rows already span all columns via `colSpan`.
- **Verification gate (Gemini-approved; local DB port unreachable from this terminal, so full-build prerender fails on Prisma connection — expected):** `npx next typegen`, `npm run typecheck`, `npm run lint`, plus compile-mode build check. Final gate is Production Ready on Vercel after push. `.env`, `_reference/` and `QA-*.md` are gitignored and must never be committed.

### Product Image & Mobile QA Fix Round (2026-12-22, implemented locally — pending commit/push + Vercel verification)

- **Product imagery:** source images are portrait (1024×1536) box shots whose bottom ~20% is a mirrored reflection strip baked into the file. `ProductCard` image box is now `aspect-[4/5]` + `object-cover object-top` (was `h-48` wide crop) so the full box width shows and the reflection strip is cropped out; discount badge digits Persian; title `break-words` + bidi plaintext; price row wraps. `ProductGallery` main image `aspect-[4/5]` (max-h capped) `object-top`, thumbnails portrait `object-top`, lightbox stays `object-contain`.
- **Homepage:** product sections (جدیدترین/ویژه/پیشنهاد ما) and related products use a 2-col mobile / 4-col desktop grid instead of squeezed flex cards; «پیشنهاد ما» now uses the real `getRecommendedProducts` (`isRecommended`) via `getHomepageData().recommendedProducts` instead of reusing newest, and any section identical (same ids/order) to newest/featured is hidden. Category cards `aspect-[4/3] object-top`, brand cards `object-contain` with padding, neutral placeholder bg (no black box).
- **Header:** DB logo gets `mix-blend-lighten` + rounded corners like the fallback logo (no solid black rectangle); mobile search trigger is a visible pill with «جستجو» text.
- **/products:** filter panel collapses on mobile (toggle button, closed by default; always open `sm+`), sort select has a visible «مرتب‌سازی» label, price placeholders show a تومان example.
- **Product detail:** brand badge hidden when no brand (no «بدون برند»), SKU digits Persian, specs box titled «توضیحات محصول» when there are no spec rows (description no longer mislabeled as specs).
- **Admin:** products table uses `.admin-scroll-table` (`min-w-[820px]`, sticky actions) with portrait `object-top` thumbnails; dashboard stat cards 2-col on mobile, stock Persian digits, product/inquiry/backup statuses localized via new `statusFaLabel`, activity module names localized via new `activityEntityLabel` (also in logs), `UPLOAD`→«بارگذاری» in `activity-labels.ts`; product-edit tab bar scrolls with snap + smaller mobile text, alt placeholder Persian-only, markdown hint under full description.
- **ZWNJ:** UI strings fixed (منتشر شده، حذف‌شده، ثبت‌شده، دسته‌بندی، فعالیت‌ها، …) across store/admin.
- **Known data issue (not code):** footer contact email comes from DB appearance settings (`appFooter.contactEmail`), not hardcoded — a `mobotek` vs `mobotec` typo there must be fixed in the admin panel.

### QA Round 3 (2026-12-22, implemented locally — pending commit/push + Vercel verification)

- **Reflection strip:** `aspect-[4/5]` still showed ~83% of the 1024×1536 source, leaving a thin mirrored strip. `ProductCard` and `ProductGallery` main image now use fixed `aspect-[7/8]` + `object-cover object-top` (shows ~76% of source height, reflection starts ~77%), keeping `sizes`/fixed aspect for CLS=0; gallery/admin thumbnails shortened to `h-16` for the same crop.
- **Admin products table (mobile):** category/brand column hidden below `md`, table `min-w-[600px]` on mobile (`md:min-w-[820px]`), name column `min-w-[160px]` with responsive truncation, actions column fixed `w-[120px]`, headers `whitespace-nowrap`; sticky actions column keeps solid bg with stronger z-index/border so it never overlaps name text. Price/stock/status/actions stay reachable with short scroll.
- **«بدون برند»:** storefront services (`storefront.ts`, `storefront-catalog.ts`) now normalize a brand literally named «بدون برند» to `null` (badge/card label hidden) and drop spec rows whose value is «بدون برند». Admin select option «بدون برند» unchanged. Note: live product pages' HTML contained no «بدون برند» at check time, so if it was seen it came from data (brand/spec value), now filtered in code regardless.
- **«دستهبندیها» verdict — not code, not DB labels:** zero occurrences in `src/` (all «دسته‌بندی‌ها» with ZWNJ, incl. admin shell nav and filter form), live `/products` HTML contains «همه دسته‌بندی‌ها» with ZWNJ and DB category names are clean (ایرپاد و هدفون، …). Likely ZWNJ rendering at small size in the audit viewport, or stale cached page. No change needed; re-check visually after deploy.
- **Category/brand cards (homepage):** replaced the peeking horizontal slider (72vw cards, wide banner artwork cropped on both sides) with a clean grid — 2 columns on mobile, 4 on desktop — `aspect-[16/10]` black image box with `object-contain` + responsive `sizes`, so the full banner artwork/text is visible uncropped; centered title below, consistent rounded borders, hover border accent. Categories now show up to 8 (grid symmetry). These cards render only on the homepage.

### QA Round 4 (2026-12-22, implemented locally — pending commit/push + Vercel verification)

- **Ya's direction: everything slider, no stacked grids** («همچی اسلایدی باشه طبقه‌ای قشنگ نیست»), superseding the Round 3 category/brand grid and Gemini's conditional `lg:grid-cols-3` idea. Homepage categories, brands, newest/featured/recommended products (duplicate-section guard unchanged) and product-page related products are now horizontal snap sliders via `HorizontalSlider` (new `id` + `itemClassName` props; default item width `basis-[78%] sm:basis-[45%] lg:basis-[calc(25%-0.75rem)]` = peek on mobile, 4 visible on desktop, hidden scrollbar, `snap-x snap-mandatory scroll-smooth`). `SliderArrows` rewritten RTL-correct: next = left chevron/button scrolling left, prev = right chevron/button, ~80% page scroll, visible `lg+` only, rendered when items > 4. Category/brand banners stay `aspect-[16/10] object-contain bg-black` (full artwork uncropped) with slider-aware `sizes`.
- **Reflection strip, final crop:** `aspect-[7/8]` still showed a strip on some Anker images (reflection starts higher). `ProductCard` and `ProductGallery` main image now `aspect-square object-cover object-top` (Gemini-approved 1:1, shows ~67% of source height, CLS=0 with fixed aspect + `sizes`); gallery thumbnails square `w-16 h-16`, admin product thumbnails square too; lightbox stays `object-contain`.
- **Admin products table (mobile):** name wraps up to 2 lines (`line-clamp-2 break-words`, no truncation under sticky actions), stock/status columns hidden below `md` (price + actions reachable, table `min-w-[520px]` mobile), tiny mobile-only status badge under the name (ناموجود when unavailable/out of stock, else پیش‌نویس/منتشر شده/بایگانی).
- **Verification:** `npx next typegen`, `npm run typecheck`, `npm run lint`, `npx next build --experimental-build-mode compile` — all exit 0.

### QA Round 5 — Standard Card/Frame Sizes (2026-12-22, implemented locally — pending commit/push + Vercel verification)

- **Ya's direction:** fixed standard frame sizes everywhere; the image fits inside the frame, the frame never grows for the image («عکس باید خیلی خوب جا بگیره توی قاب، نه اینکه قاب برای عکس تغییر کنه»). Round 4's 78%-wide mobile slider cards were too big.
- **Product slider cards (homepage + related):** `HorizontalSlider` default item width is now the standard `basis-[46%] sm:basis-[31%] lg:basis-[23%]` (mobile 2 cards + peek ≈170px, sm 3 + peek, lg 4 + peek, arrows on overflow > 4). Image frame stays `aspect-square object-cover object-top` (reflection cropped, CLS=0); `ProductCard` `sizes` updated to `46vw / 31vw / 280px`.
- **Category/brand sliders:** standardized smaller via `itemClassName="basis-[62%] sm:basis-[40%] lg:basis-[23%]"`; banner frame stays `aspect-[16/10] object-contain bg-black` (full artwork uncropped), `sizes` updated to `62vw / 40vw / 280px`.
- **ProductGallery:** main frame capped at `max-w-[480px] mx-auto w-full aspect-square object-cover object-top` (was full-bleed up to 560px tall); empty state and thumbnail row share the same 480px cap. Lightbox stays `object-contain`.
- **/products grid:** already standard (`grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5`) with the same square `ProductCard` frame — unchanged.
- QA round 6: desktop slider native scrollbar hidden via `.no-scrollbar` utility (!important, beats global thin-scrollbar rules) on HorizontalSlider track; admin products mobile table redesigned to fit without overlay — below md only thumbnail + full wrapped name with status badge + price + static actions, checkbox/category/stock/status/SKU hidden, no forced min-width, sticky actions only md+.
- QA round 7 (card polish, Gemini-approved): ProductCard redesigned — inset rounded-xl dark (neutral-800) image frame — Ya: no white frame, no invented design (p-2/sm:p-3, aspect-square object-top), text block flex flex-col gap-1.5 p-2.5/sm:p-3 with title line-clamp-2 min-h-[2.5rem] leading-5 clearly below frame (no overlap), brand only when present, price mt-auto pt-1.5 bold Persian with smaller تومان; slider track items-start so cards no longer stretch with empty bottom void (grid cards keep equal height, price pinned via mt-auto).
- Trust strip replaced (Gemini option 1, Ya-approved): 4 old trust boxes removed; wide black/yellow «مشاوره و خرید سریع» Bento card with WhatsApp (wa.me from first footer phone, 98-normalized) + direct call buttons and «پاسخگویی همه‌روزه» note (no invented hours); buttons hidden if no footer phone.
- Audit fixes (2026-12-22): JSON-LD Offer/PriceSpecification price Toman→IRR x10; root metadataBase https://mobotec.ir + default OG/Twitter; /api/inquiries per-IP in-memory rate limit (5/15min, 429) + honeypot fields (website/company, fake 200, no DB save); storefront Persian loading.tsx skeleton + error.tsx with retry; footer «دسته‌بندی کالاها» now /#categories (homepage categories section id="categories", scroll-mt); canonical alternates on home/products/product/blog/category/brand/contact/faq/pages (products canonical without filter params); SliderScrollbar keyboard accessible (tabIndex, Arrow/Home/End RTL-aware) with aria-valuemin/max/now.
- Audit round 2 extras: product breadcrumb category link guarded by slug (already /category/[slug] in code); product search matches brand/category names+slugs and Latin aliases (QCY→کیو سی وای, Anker, Soundcore, Xiaomi, Samsung, Apple, realme, Huawei, Honor, AirPods); mobile bottom padding pb-14→pb-20 so fixed bottom nav never overlaps footer; listing prices already unified via formatToman Persian ٬ separator (no Latin-comma formatter in storefront).
- Deep-audit round (2026-12-22, Gemini-approved, 15 items): contact form honeypot field sent to /api/inquiries + autocomplete/maxLength/aria-invalid; robots disallow /admin/ + /api/ (index-enabled branch); default OG/Twitter image /brand/logo-full.jpg; root 404 pb-20; homepage exactly one h1 (sr-only store h1, hero banner titles h2); blog cover aspect-[16/10] + content images aspect-[16/9] object-contain (CLS); gallery main image eager/fetchPriority high, alt fallback product name, lightbox Escape + focus return + RTL prev/next chevrons + Space to open; manifest.ts (fa/rtl, dark) + viewport themeColor #0A0A0A; سوالات/سوال→سؤالات/سؤال hardcoded; price placeholders distinct (۵۰۰٬۰۰۰ / ۵۰٬۰۰۰٬۰۰۰); sitemap static entries no fake lastModified (dynamic keep real updatedAt); admin shell raw role→Persian label, messenger channel labels Persian; skip link to #main-content, prefers-reduced-motion (hero autoplay off + CSS), inactive hero slides inert+aria-hidden. Public default svgs (file/globe/next/vercel/window) unreferenced in src — NOT deleted (snapshot push cannot delete), report only. Gate: typegen/typecheck/lint/compile all exit 0.
- Filter Model 1 (2026-12-22, Ya chose model 1, Gemini spec): /products big filter box + duplicate search removed; slim toolbar (فیلترها button + yellow Persian active-count badge, instant فقط موجود switch, desktop result count, instant sort), active-filter chips with instant × removal + پاک‌کردن همه, filter drawer (desktop right / mobile bottom sheet, backdrop blur, Escape, body scroll lock, z-50, focus to close button and back), category/brand pills (yellow active, tap again to clear), price presets زیر ۲م/۲–۵م/۵–۱۵م/بالای ۱۵م + manual min/max with live Persian separators (reversed range auto-swapped), in-stock toggle synced toolbar/drawer, sticky footer اعمال فیلترها/حذف فیلترها, draft state inside drawer vs instant outside; URL contract preserved (q/categorySlug/brandSlug/inStockOnly/minPrice/maxPrice/sort, page reset to 1, router.push scroll:false). Gate: typegen/typecheck/lint/compile all exit 0. Pending push + Vercel + live check.
- Filter Model 1 everywhere (2026-12-22, Ya: «تموم صفحاتی که فیلتر دارن رو همینگونه انجام بده», Gemini notes applied): shared `ProductsFilterForm` generalized with dynamic `basePath` prop (clear-all/chips stay on same page) + `hideCategory`/`hideBrand` (fixed filter hidden, not counted in badge/chips, omitted from URL). `/category/[slug]` and `/brand/[slug]` previously had NO filters — now full Model 1 toolbar+drawer+chips with server searchParams support like /products (q, other dimension slug, inStockOnly, min/maxPrice, sort, page), count heading, filtered empty state with clear-filters back to same page; canonicals stay clean `/category/[slug]` and `/brand/[slug]` (no filter params). `/blog` old big filter form replaced with new `BlogFilterForm` (same slim toolbar + drawer/bottom sheet + chips + badge; drawer: search field + category pills; URL contract `search`/`category` preserved, clear-all stays on /blog, canonical `/blog`). FAQ search is client-side accordion search (no filter page) — unchanged; admin filters untouched (storefront scope). Gate: typegen/typecheck/lint/compile all exit 0. Pending push + Vercel + live check.
- Header search marquee placeholder (2026-12-22, Ya: desktop placeholder cut at «لوازم ج…», Gemini spec): new `HeaderSearchField` used by desktop + mobile header search; native placeholder="" with aria-label full text, custom aria-hidden pointer-events-none overlay aligned to input padding (right-4/left-10, avoids search icon), shown only when empty+unfocused (hides on focus/typing), mask fade at both edges, track inline-flex whitespace-nowrap two copies pe-10, keyframes translateX(0→50%) RTL 14s linear infinite in globals.css, animates only when text overflows (ResizeObserver + fonts.ready measure, second copy rendered only then), hover pauses (group-hover), motion-reduce off. Gate: typegen/typecheck/lint/compile all exit 0. Pending push + Vercel + live check.
