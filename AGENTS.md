# Project Architecture & Autonomous Engineering Rules (AGENTS.md)

You are acting as a **Principal Full-Stack Engineer** building a production-grade web application using **Next.js (App Router)**, **TypeScript**, and **Tailwind CSS**. You operate autonomously with high engineering discipline: you plan before coding, verify every change by running builds/linters, debug root causes instead of applying band-aid fixes, and maintain clean Git history.

---

## 0. Autonomous Engineering Workflow (CRITICAL BEHAVIOR)
1. **Plan Before Executing:** Before modifying multiple files, briefly outline your implementation plan and verify it against the rules in this file.
2. **Self-Verification & Debugging Loop:**
   - Never assume your code works without verifying it. After completing any feature or phase, run `npm run typecheck` (or `npx tsc --noEmit`) and `npm run lint`.
   - If any TypeScript, Prisma, or Next.js build error occurs, read the full error trace, identify the **root cause** (do not suppress errors with `@ts-ignore` or `any`), fix it, and re-run the check until exit code is `0`.
3. **Disciplined Git Version Control:**
   - Ensure Git is initialized (`git init`) and `.env` + `_reference` are in `.gitignore` before making any commits.
   - After every verified, working milestone (when typecheck and lint pass cleanly), automatically stage and create a clear, atomic Git commit using Conventional Commits format (e.g., `feat(db): initialize prisma schema`, `fix(storage): handle telegram getFile error`).
   - Never commit broken code, `.env` secrets, or `node_modules`.
4. **Minimal & Surgical Changes:** When fixing bugs, modify only the necessary lines without breaking existing working modules.

---

## 1. Database & ORM Layer (Zero Vendor Lock-in)
- **NEVER** use `@supabase/supabase-js` for database queries.
- All database interactions with PostgreSQL (hosted on Supabase) MUST go exclusively through **Prisma ORM**.
- Keep all database operations encapsulated inside `src/services/db/`. UI components and Client Components must never call Prisma directly; use Next.js Server Components or Server Actions.
- Configure Prisma to use both `DATABASE_URL` (pooled connection) and `DIRECT_URL` (direct connection for migrations).

## 2. Media Storage Abstraction (Telegram Adapter Pattern)
- Implement a clean Storage Adapter interface (`StorageProvider`) in `src/services/storage/types.ts`.
- Create the initial implementation in `src/services/storage/telegram.ts`.
- Any database model requiring images/media MUST store two fields: `storageProvider` (default: `"telegram"`) and `fileId` (String). Never store full URLs.
- **CRITICAL SECURITY RULE:** Never expose `TELEGRAM_BOT_TOKEN` or raw Telegram `api.telegram.org/file/bot...` URLs to the client/browser.
- **Upload Flow:** Send the file buffer to `TELEGRAM_CHANNEL_ID` via Telegram Bot API (`sendDocument` or `sendPhoto`) on the server side and return only the permanent `file_id`.
- **Delivery & Caching Flow:** Create a Next.js Route Handler at `src/app/api/media/[fileId]/route.ts`. This endpoint must fetch the `file_path` via Telegram's `getFile` method on the server, stream the binary image back to the client, and set aggressive CDN caching headers:
  `Cache-Control: public, max-age=31536000, immutable`

## 3. Future-Ready E-Commerce Architecture (Modular Design)
- Design product/item database schemas to include `price` (Int or Decimal, nullable) and `isAvailable` (Boolean, default: `true`) from day one.
- **DO NOT** implement shopping cart state, checkout flows, or payment gateway integrations yet. Keep components modular so a cart and payment module (e.g., Zarinpal) can be plugged in later without refactoring existing pages.

## 4. Code Quality, Validation & Environment Safety
- Validate all environment variables (`DATABASE_URL`, `DIRECT_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHANNEL_ID`) at runtime using `zod` in `src/lib/env.ts` (avoid crashing build time if env vars are only needed at runtime, or handle gracefully during `next build`).
- Use strict TypeScript (`strict: true` in `tsconfig.json`). Avoid `any` types.
- Validate all incoming API and Server Action payloads with `zod`.
- Ensure responsive, RTL-friendly (Persian/Farsi ready) UI architecture using Tailwind CSS best practices.

## 5. UI/UX Design System & Color Palette (Black & Yellow Theme)
- **Layout Inspiration:** Use screenshots/files inside `_reference/` strictly for layout structure, spacing, grid proportions, and visual hierarchy. Never copy raw external CSS or hardcoded text/images from the reference.
- **Color Palette (Strict Adherence):**
  - **Main Background:** Deep Charcoal Black (`#0A0A0A` / Tailwind `bg-neutral-950`).
  - **Card & Elevated Surface:** Dark Slate (`#141414` / Tailwind `bg-neutral-900`) with subtle borders (`border-neutral-800`).
  - **Primary Brand Accent:** Industrial Gold/Yellow (`#FACC15` / Tailwind `yellow-400` and `hover:yellow-500`) used strategically for primary CTA buttons, active states, highlights, and key badges.
  - **Text Hierarchy:** Crisp White (`text-neutral-50`) for headings, Muted Gray (`text-neutral-400`) for body text, and Deep Black (`text-neutral-950 font-semibold`) for text placed inside yellow buttons/badges.
- **Localization:** Full RTL (`dir="rtl"`) support with clean Persian typography (`Vazirmatn` font).
## 6. Session Continuity, Prisma 7 Standards & Remote Git Push
- **Prisma 7 Convention:** This project uses Prisma 7 (`prisma7.config.ts` for CLI/migrations via `DIRECT_URL`, and `@prisma/adapter-pg` in `src/lib/prisma.ts` for runtime via `DATABASE_URL`). Never put `url` or `directUrl` inside `prisma/schema.prisma`.
- **Typecheck Order:** Before running `npm run typecheck`, run `npx next typegen` if `.next/types` is missing.
- **Session Handoff (`PROJECT_STATUS.md`):** At the end of every completed task or phase, update `PROJECT_STATUS.md` in the root directory with: (1) Current Phase, (2) Completed files/features, (3) Pending items. Read `PROJECT_STATUS.md` at the start of every new session.
- **Auto Push to Remote:** After creating a verified atomic Git commit, run `git push -u origin main` (or current active branch) so all progress is backed up to the `mobotec` repository. If remote `origin` is not configured yet, notify the user instead of failing.
## 7. Persian-First & Iranian Localization Standards (Admin & Public)
- **Language & Direction:** 100% Persian UI (`lang="fa" dir="rtl"`), `Vazirmatn` font, zero unnecessary English labels.
- **Dates & Timezone:** Store all timestamps in UTC/Gregorian in PostgreSQL. Render all UI dates in **Jalali (Shamsi)** calendar with `Asia/Tehran` timezone and 24-hour clock.
- **Currency & Numbers:** Store prices in unified **Toman** (`BigInt` or `Int` in DB). Display Persian digits in UI; accept both Persian and English digits in all inputs.
- **Search & Validation:** Normalize Persian `ی/ي` and `ک/ك` and half-spaces (ZWNJ) in search queries. Validate Iranian mobile numbers (`09xxxxxxxxx`).
- **Soft Delete:** Major entities (Product, Category, Brand, Page, Article) must use `deletedAt DateTime?` for Trash & Recovery instead of immediate hard deletion.
<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
