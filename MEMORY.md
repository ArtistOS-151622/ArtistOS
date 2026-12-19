# MEMORY.md — ArtistOS Persistent Agent Memory

> **Update this file whenever you learn something non-obvious about this codebase.**
> Every new agent session should read this before starting work.

---

## Non-Standard Next.js (Critical)

- `middleware.ts` is **renamed to `proxy.ts`** in this repo's pinned Next.js version. It exports `proxy()`, not `middleware()`. Route protection lives in `proxy.ts` at the project root.
- Before assuming any Next.js API behaves like training data, check `node_modules/next/dist/docs/`.

---

## Auth System

- **Fully custom** — phone + SHA-256 password → HMAC-SHA256 JWT stored as `artist_session` HTTP-only cookie (7 days).
- Token shape: `{ id, phone, artist_name, studio_name, iat, exp }` — signed with `JWT_SECRET`/`AUTH_SECRET`.
- `getArtistSession(request)` accepts both cookie and `Bearer` header.
- **No Supabase Auth** — never call `supabase.auth.*` anything.

---

## Database & Migrations

- Supabase = Postgres only (no RLS, no Supabase Auth). Use anon key + plain SQL.
- Migrations in `supabase/migrations/` applied via `supabase db push` **in filename order**.
- **Always** use `supabase migration new <name>` — never hand-name files (timestamp must be unique).
- First-time push on a new env needs: `supabase migration repair --status applied <version>` for historically-applied migrations.

---

## Razorpay / Subscriptions

- Subscription dates are synced with Razorpay's `next_billing_at` as **source of truth** — not local date arithmetic.
- Webhook (`/api/webhooks/razorpay`) = source of truth for payment state (HMAC-verified via `RAZORPAY_WEBHOOK_SECRET`).
- Auto-pay renewal webhook fetches subscription data from Razorpay API to get precise billing dates.
- Admin panel has a **Test User** toggle to exempt accounts from all subscription/expiration checks.

---

## File Storage

- Cloudflare R2 via S3-compatible SDK — `server/src/integrations/r2/` (Express).
- **Never** Supabase Storage.
- Free tier = `STORAGE_FREE_TIER_BYTES`. Paid tiers in `storage_plans` table.
- Shares expire via cron: `/api/cron/portfolio/expire-shares` on the Express API (called daily by cron-job.org).

---

## Package Manager

- **pnpm** always. `pnpm-lock.yaml` is gitignored locally but `package-lock.json` is committed — both may exist.
- Never run `npm install` or `yarn add`.

---

## UI Patterns

- shadcn/ui style `base-nova`, base color `neutral`, icon library `lucide`, no Tailwind prefix.
- New shadcn primitives → `pnpm dlx shadcn@latest add <component>` (do not hand-write).
- Charts → `components/ui/chart.tsx` shadcn pattern.
- All dropdowns → `DropdownMenu` family from `components/ui/dropdown-menu.tsx`.
- Form icon → inside the border: `relative` wrapper + `absolute` icon + `pl-10` on input.
- CRM resource pattern: `manager` / `form` / `card` / `types` under `components/common/<feature>/`.
- Shared primitives: `AppModal`, `ConfirmDialog`, `AppLoader`, `DatePicker`, `TimePicker`, `FormDropdown`.
- Topbar injection: `HeaderPortal` from `dashboard-header-context.tsx`.

---

## Route Structure

- `app/(dashboard)/` → authenticated route group with shared `DashboardShell`.
- **No `app/api`** — all endpoints are Express routes in `server/src/modules/` on `https://api.artistos.in` (same `/api/...` paths as the old Next routes).
- `/api/webhooks/razorpay` (Express) → server-to-server, no user session.
- `/api/cron/**` (Express) → cron endpoints (Authorization Bearer `CRON_SECRET`).
- Public pages (`/`, `/login`, `/signup`) → outside `(dashboard)` group.

---

## SEO (added 2026-08-17)

- Target keywords: "ArtistOS", "mehndi booking app", "makeup artist CRM", "beauty artist software".
- Competitors: `artistos.app`, `artistos.ai`.
- JSON-LD schemas implemented: Organization, WebSite, SoftwareApplication, FAQ.
- OG share image lives in `public/og-image.png`.
- Dynamic sitemap at `/sitemap.xml`, robots at `/robots.txt`.
- Google Search Console setup required post-deploy for indexing requests.

---

## Known Gotchas / Lessons Learned

| Date | Lesson |
|---|---|
| 2026-12-19 | Landing "Contact us": form in `components/common/landing/contact-form.tsx` → public `POST /api/public/contact` (Express `server/src/modules/contact/`, honeypot field `website`, `contactLimiter` 5/10 min, read-only gate exempt) → `contact_messages` table → `/admin/contacts` (admin routes `GET/PUT /api/admin/contact-messages`). No WhatsApp alert yet (deliberately dropped). The Supabase CLI isn't installed locally: `pnpm dlx supabase migration new <name>` works. |
| 2026-12-17 | Removed the old Next.js backend: all of `app/api/**`, the 41 `lib/` files only it used (supabase, r2, razorpay, push, whatsapp, notifications, billing…), their root tests, and backend-only npm deps. `proxy.ts` no longer matches `/api/*` (Express does admin + read-only checks). Vercel needs `NEXT_PUBLIC_API_URL`; the Razorpay webhook points at Express. Backend work = `server/`. |
| 2026-12-17 | Frontend caching is OFF: SWR `dedupingInterval: 0`, and `PageSWRCache` (`lib/swr/page-cache.tsx`) gives each dashboard page a fresh cache per pathname. Never `import { mutate } from "swr"` — it only reaches the layout cache; use `revalidate()` / `updateCached()` from `lib/swr/cache.ts`. `public/sw.js` has no fetch handler/offline cache (push only). Details: `docs/optimization/frontend-caching.txt` [8]. |
| 2026-11-19 | Crons are scheduled **externally by cron-job.org** (GitHub Actions `cron.yml` removed). It calls `https://api.artistos.in/api/cron/**` (Express, not Vercel) with `Bearer CRON_SECRET`: `scan-bookings` every 5 min (it also sends the queue, so no separate `dispatch` job), `daily-agenda` at 05:00 IST, `expire-shares` daily. Express has no in-process scheduler. Jobs are safe to re-run (unique index on `notification_events`). |
| 2026-11-18 | Browser → API calls go through `api` from `@/lib/api` (axios; `NEXT_PUBLIC_API_URL` base, cookies, `ApiError`, 401 → /login). Never `fetch("/api…")` or `import axios` directly (lint rule). Show errors with `getErrorMessage(err, "fallback")`. `request.cookies` in Next collapses duplicate cookie names (Map) — use `getAllCookieValues()` from `lib/auth/session.ts`. `pnpm-lock.yaml` IS tracked now. Test alias hook resolves `@/dir` → `dir/index.ts`. |
| 2026-11-17 | Artist session lifetime is **1 year** (`SESSION_MAX_AGE_SECONDS` in `lib/auth/session.ts`), not 7 days as older docs say; admin cookie is 7 days. Admin API (`app/api/admin/**`) had NO auth checks and `admin_session` was the literal `"authenticated"` — fix planned in `plans/2026-11-16-admin-auth-fix.md`. `proxy.ts` page guard only checks JWT `exp`, not the signature. |
| 2026-11-21 | Express cutover: pre-cutover `artist_session` cookies are host-only on `www`, so they never reach `api.artistos.in` → page guard OK, every API call 401 → `/dashboard` ⇄ `/login` loop. Fix: `proxy.ts` re-sets valid sessions on `Domain=$COOKIE_DOMAIN` (needs `COOKIE_DOMAIN` on Vercel) and `/login?expired=1` (axios 401 target) always clears the cookie. Deploy with `COOKIE_DOMAIN` set and `NEXT_PUBLIC_API_URL` unset first; roll back to that deployment, not an older one. Plan: `plans/2026-11-21-session-cookie-cutover-loop.md`. |
| 2026-11-06 | Dashboard SWR: `<SWRConfig>` in `DashboardShell` uses `lib/swr/config.ts` (fetcher throws `FetchError` on non-2xx, focus revalidation OFF by default, no 4xx retries). Call `useSWR(key)` with no fetcher; opt in to `revalidateOnFocus` per hook only if needed. Pages outside the shell (landing, admin) need their own fetcher. Frontend audit: `docs/optimization/frontend-optimization-issues.txt`. `pnpm lint` already fails repo-wide (~226 errors, mostly tests/`any`); compare lint on touched files vs HEAD instead. |
| 2026-11-06 | `shadcn add` (base-nova) can emit `import { cn } from "cn"` and add the unrelated npm `cn` package. Fix the import to `@/lib/utils` and `pnpm remove cn`. Dashboard pages are all prerendered (static), so `loading.tsx` adds nothing in prod; slow-feeling nav is usually `pnpm dev` compile time. |
| 2026-11-05 | Testing lib code that uses the `@/` alias or `next/*`: register `tests/helpers/alias-hooks.mjs` via `node:module` `register()` and load modules with dynamic `import()` (see `tests/portfolio-upload-helpers.test.ts`). Node strip-types can't parse TS parameter properties (`constructor(private x)`); use plain fields. |
| 2026-11-04 | There IS a test runner despite older docs: `pnpm test` = `node --test tests/*.test.ts` (node:test + node:assert, Supabase mocked by hand). Run it after changing lib code; update the matching test when a signature changes. |
| 2026-11-04 | Booking create/edit share validation + response shaping in `lib/bookings/booking-input.ts`. `booking_services` PK is `(booking_id, service_id)` and all booking child tables `ON DELETE CASCADE`. Edit syncs services via upsert + delete-removed, never delete-all-then-insert. |
| 2026-08-17 | `proxy.ts` not `middleware.ts` — tripped up every new agent session before this file existed. |
| 2026-08-16 | `next_billing_at` from Razorpay API must be fetched fresh on renewal webhooks — local DB value lags behind. |
| 2026-08-15 | `supabase migration repair` required before first `db push` on production env for historical migrations. |
| 2026-08-15 | Test User toggle in Admin must bypass ALL subscription checks in proxy + all API guards, not just one. |
| 2026-08-12 | Reports module: date filters should live in the top-level sub-header, not prop-drilled into each tab. |

---

## Environment Variables Reference

| Variable | Where Used |
|---|---|
| `JWT_SECRET` / `AUTH_SECRET` | `lib/auth/session.ts` — token signing |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase client |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase client |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Razorpay SDK |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Client-side checkout |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook HMAC verification |
| `CRON_SECRET` | Bearer token cron-job.org sends to `/api/cron/**` (must match Render) |
| `SESSION_MAX_AGE_SECONDS` | Cookie max-age (default 7 days) |
| `STORAGE_FREE_TIER_BYTES` | Portfolio quota free tier |
| `STORAGE_DEFAULT_SHARE_EXPIRY_DAYS` | Share link TTL |
