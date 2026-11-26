# PROJECT_STATUS.md — Session Handoff

> Maintained per AGENTS.md §6. **Last updated:** 2026-11-26 (after Phase 3.2 + admin QA fixes).

## 1. Current Phase

**Phase 3.2 complete + admin QA fixes (login/shell isolation, RTL sidebar, proxy registration, auth bugs).**
Next up: **Phase 3.3 — database access layer (`src/services/db/`) for remaining modules**, then feature pages for products, categories, etc.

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

## 3. Pending Items

- **Phase 3.3 (next):** DB access layer inside `src/services/db/` (all Prisma usage behind service functions — products, categories, brands, inventory, contacts, inquiries, media, CMS, appearance, SEO, analytics, logs, notifications, backups; auth/session services already live in `src/lib/auth/`).
- Feature pages for the remaining 17 admin modules (`/admin/products`, `/admin/categories`, …) — sidebar links already exist in `src/app/admin/shell.tsx`.
- Wire the top-bar global search input (currently a static placeholder) once a search service exists.
- **E2E Telegram test with a real bot token:** `api.telegram.org` is unreachable from the current dev network (connection blocked). Upload/delivery must be verified from a network/deployment that can reach Telegram.
- Later phases: modular cart/payment readiness (§3).
- Note: `prisma/seed.ts` is idempotent (skips when a `SUPER_ADMIN` exists) — if `ADMIN_INITIAL_PASSWORD` is ever rotated, update the existing row rather than re-running the seed.
