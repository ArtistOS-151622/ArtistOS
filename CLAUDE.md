# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md
@RULES.md
@MEMORY.md

## What this is

ArtistOS — a booking/CRM app for freelance artists (e.g. mehndi/makeup studios) to manage customers, services, bookings, a calendar, a client-facing portfolio/gallery (with cloud file storage and shareable links), and payments (Razorpay). Next.js App Router + Supabase (Postgres) as the database, with fully custom (non-Supabase-Auth) phone/password authentication.

## ⚠️ Non-standard Next.js: read before touching routing/auth

This repo pins a Next.js version where **`middleware.ts` has been renamed to `proxy.ts`**, exporting a `proxy()` function instead of `middleware()` (see `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`). Route protection and login/signup redirects live in [proxy.ts](proxy.ts) at the project root. Don't create a `middleware.ts` — it won't run. If other APIs behave unexpectedly, check `node_modules/next/dist/docs/` for the current-version docs before assuming training-data behavior.

## Commands

```bash
pnpm dev       # start dev server (Next.js, Turbopack default)
pnpm build     # production build
pnpm start     # run production build
pnpm lint      # eslint (flat config, eslint-config-next)
```

No test runner is configured in this repo. Package manager is pnpm (see `packageManager` in package.json); `pnpm-lock.yaml` is gitignored, `package-lock.json` is committed instead — be aware both may exist locally.

## Architecture

**Backend = the Express API in `server/`, not Next.js.** The Next.js app has no `app/api` routes: every browser call goes through `api` from `@/lib/api` (axios, base URL `NEXT_PUBLIC_API_URL` = `https://api.artistos.in`) to the plain-JS Express 5 server in `server/` (deployed on Render, see `render.yaml` and [server/README.md](server/README.md)). Endpoints live in `server/src/modules/<name>/` (`*.routes.js` → `*.controller.js` → `*.service.js`), mounted under `/api` in `server/src/routes/index.js` with the same paths the old Next routes had. Third-party clients (Supabase, R2, Razorpay, WhatsApp, web-push) are in `server/src/integrations/`; code shared by 2+ modules in `server/src/shared/`. Express has its own `package.json`, lockfile, tests (`server/tests`) and lint.

**Auth is fully custom, not Supabase Auth.** Users log in with phone + WhatsApp OTP; the Express auth module issues a self-signed HMAC-SHA256 JWT-like token (`{ id, phone, artist_name, studio_name, iat, exp }`, signed with `JWT_SECRET`, which must match between Vercel and Render) — no Supabase session, no external JWT library. It is set as an HTTP-only `artist_session` cookie on `COOKIE_DOMAIN` (`.artistos.in`) so both `www` and `api` see it. On the Next side, `lib/auth/session.ts` only *verifies* tokens: `proxy.ts` uses it to gate `/dashboard`, `/services`, `/customers`, `/bookings`, `/calendar`, `/portfolio`, `/profile`, `/billing` etc., to bounce logged-in users away from `/`, `/login`, `/signup`, and to guard `/admin` pages. `proxy.ts` does not match `/api/*`.

**Supabase is used purely as a Postgres database**, not for its Auth/RLS-driven patterns, and only from the Express server (`server/src/integrations/supabase.js`); the Next app never queries it, except `proxy.ts` reading the `maintenance_mode` flag. Schema lives in `supabase/migrations/*.sql` as plain, timestamp-prefixed SQL files applied **in filename order** via the **Supabase CLI** (`supabase db push` — see the Database migrations section of [README.md](README.md)). Earlier migrations were applied by hand in the SQL editor, so the remote history needs `supabase migration repair --status applied <version>` before the first push. Create new files with `supabase migration new <name>` rather than hand-naming them: the leading timestamp is the migration's identity and **must be unique** — duplicate versions break `db push`. Core tables: `users`, `customers`, `services`, `bookings`, `booking_services` (join table), booking add-ons (additional charges/discount, payments/expenses), plus a portfolio schema (folders, files, shares, storage plans/purchases — see the `..._create_portfolio_schema.sql` migration).

**Route structure**: `app/(dashboard)/` is a route group for authenticated pages (`bookings`, `calendar`, `customers`, `dashboard`, `portfolio`, `profile`, `services`, …), sharing `app/(dashboard)/layout.tsx` → `DashboardShell`. Public/unauthenticated pages (`/`, `/login`, `/signup`, `/portfolio/shared/[uuid]`, `/inquiry/...`, legal pages) live outside the `(dashboard)` route group; `/admin` is the admin panel. API endpoints (including public share/inquiry endpoints, `webhooks/razorpay` and `cron/**`) are all Express routes in `server/src/modules/`.

**Portfolio / file storage**: artists upload media into folders. Files are stored in Cloudflare R2 (S3-compatible SDK in `server/src/integrations/r2/`, presigned upload/download URLs), not Supabase Storage; quota, folder and file logic is in `server/src/shared/portfolio/` and the portfolio module. The browser uploads straight to R2 with `uploadClient` from `@/lib/api` (no cookies). Storage is quota-metered per artist (`STORAGE_FREE_TIER_BYTES` free tier, paid tiers via `storage_plans`). Folders can be shared via a UUID link with an expiry; the `expire-shares` cron (Express) sweeps expired shares. `components/portfolio/` (uploader, file/folder grids, lightbox, share modal) and `components/storage/` (storage meter, plans modal) are the UI; a booking can also be tagged to portfolio items (`components/portfolio/booking-portfolio-tab.tsx`).

**Payments (Razorpay)**: platform subscriptions and storage plan upgrades. The Razorpay SDK and signature checks are in `server/src/integrations/razorpay/`, payment logic in `server/src/modules/subscriptions/`; the frontend only opens Checkout with `NEXT_PUBLIC_RAZORPAY_KEY_ID`. The Razorpay webhook (`https://api.artistos.in/api/webhooks/razorpay`, HMAC-verified with `RAZORPAY_WEBHOOK_SECRET`) is the source of truth for payment state, not the client-side verify call.

**Feature module pattern** under `components/common/<feature>/`: each core resource (bookings, customers, services) follows the same trio — a `*-manager.tsx` (client component: fetch/search/paginate/create/edit/delete, owns state), a `*-form.tsx` (create/edit form, opened in `AppModal`), a `*-card.tsx` (list item display), and a `*-types.ts` (shared TS types + an `empty*Form` default). When adding a new CRM-style resource, follow this same shape rather than inventing a new pattern; the portfolio feature (higher interaction complexity — uploads, drag/drop, sharing) instead lives in its own top-level `components/portfolio/` and `components/storage/` folders. `dashboard-header-context.tsx` provides a `HeaderPortal` so feature pages can inject content (search bars, actions) into the shared `DashboardTopbar`.

**Shared building blocks** in `components/common/shared/`: `AppModal`, `ConfirmDialog`, `AppLoader`, `DatePicker`, `TimePicker`, `FormDropdown`, etc. — reach for these instead of building new modal/dialog/dropdown primitives. `components/ui/` is the shadcn/ui layer (style `base-nova`, base color `neutral`, icon library `lucide`, no tailwind prefix) — see `components.json` for the shadcn config; use its CLI to add new primitives rather than hand-writing them.

## Project UI rules (from AGENTS.md, expanded)

- Prefer shadcn/ui for forms, cards, badges, avatars, separators, menus; use the shadcn chart pattern (`components/ui/chart.tsx`) for graphs, not hand-built SVG/div charts.
- All dropdowns/selectors/multi-selects/status pickers use the project's `DropdownMenu` family (`DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuCheckboxItem`, `DropdownMenuRadioGroup`/`Item`).
- Form field icons go *inside* the input border: relative wrapper, absolutely positioned icon, `pl-10` on the input — never an icon floating outside the input box.
- Extract repeated markup into `components/common/shared/` rather than duplicating it across feature folders.

## Plan mode: where plans go

Whenever a plan is written in plan mode for this repo, save a copy into `plans/` at the repo root (filename `YYYY-MM-DD-short-description.md`), in addition to the default harness plan-file location. This keeps implementation plans reviewable/diffable alongside the code they describe.

## GSD Instant Execution Mode

This repo uses a **GSD (Get Shit Done)** / **Ralph Loop** agentic workflow:

- **MEMORY.md** — living project memory (gotchas, arch truths, lessons learned). Read before every session. Update whenever you learn something new.
- **RULES.md** — non-negotiable coding standards and forbidden actions. Read before every session.
- **ralph-loop.sh** — autonomous multi-task loop. Spawns a fresh agent per task from `TODO.md`.
- **.coderabbit.yaml** — AI code review config for PRs (CodeRabbit app on GitHub).

**GSD instant execution** (small tasks):
1. Read MEMORY.md → check for known patterns.
2. Execute directly without a formal plan.
3. `pnpm lint` → fix errors → commit atomically.
4. Update MEMORY.md if you learned something new.

**GSD full mode** (complex / multi-file tasks):
1. Read MEMORY.md + RULES.md.
2. Write plan to `plans/YYYY-MM-DD-<slug>.md`.
3. Get approval, then execute.
4. Update MEMORY.md on completion.
