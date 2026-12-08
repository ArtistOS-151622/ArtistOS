# HRMS Basic + Inventory modules

> Status: **draft, awaiting approval** · Written 2026-12-08 · **Revised 2026-12-09 for the Express backend** (`server/`, commits up to `ce359a4`)
> Scope decisions confirmed with the product owner on 2026-12-08 (see "Decisions" below).

## Context

A client asked for two new modules: **HRMS Basic** (staff, attendance, payroll) and **Inventory** (consumables, sales, rentals). Studios get them by subscribing to a **Studio plan: ₹2,000/month or ₹21,000/year, no GST, Razorpay autopay**. The plan covers ArtistOS **and** both modules and replaces the base plan. It is shown only to the studios the admin picks (Phase 5). The admin can also switch modules on by hand for trials or special clients.

Nothing for either module exists today (checked 2026-12-09 on `ce359a4`). There are no staff, employee, inventory or product tables, routes or components.

### Where the code goes (architecture as of 2026-12-09)

| Layer | Where | Conventions to follow |
|---|---|---|
| **API** | **Express 5** in `server/` (plain JavaScript ESM, no build step), deployed on Render at `api.artistos.in` | `server/src/modules/<name>/` with `<name>.routes.js` → `.controller.js` → `.service.js`, plus `.validation.js` (zod via `validate()`, read `req.validated`). Services throw `ApiError` (`#src/utils/api-error.js`). `#src/...` imports. Log with `req.log` / `logger`, never `console`. `runInBackground()` for work after the response. Mount routers in `server/src/routes/index.js`. See `server/README.md` |
| **Frontend** | Next.js app (`app/`, `components/`) on Vercel at `www.artistos.in` | Call the API only through `api` from `@/lib/api` (axios). Never `fetch("/api…")`. Errors through `getErrorMessage()`. Dashboard SWR via `useSWR(key)` |
| **Database** | Supabase Postgres, `supabase/migrations/` | `supabase migration new <name>`. Never hand-named files |
| **Crons** | cron-job.org calls `https://api.artistos.in/api/cron/**` with `Bearer CRON_SECRET` | Add routes to `server/src/modules/cron/cron.routes.js`, add the job to the README tables |
| **Tests** | `node:test`: `server/tests/` (mirrors `src/`, `cd server && pnpm test`) and root `tests/` (`pnpm test`) | Every pure function and every auth change gets tests (see Verification) |

**Do not add Next.js route handlers under `app/api/`.** They remain only as the rollback path from the Express cutover. Every endpoint in this plan is an Express route.

### Decisions (confirmed)

| # | Question | Decision |
|---|---|---|
| 1 | Do staff log in? | **Yes.** Staff have their own login and a mobile-first staff portal. |
| 1b | How is check-in verified? | **GPS + selfie** at check-in and check-out. |
| 2 | How are staff paid? | **Mix, set per staff member**: monthly salary, per booking, per day, commission %, in any combination. |
| 3 | Inventory deduction | **Automatic when a booking is completed**, from per-service defaults, **editable per booking**. |
| 4 | Selling | **Use plus occasional sale**: an item can be sold on a booking and added to its total. No POS or GST billing. |
| 5 | Rentals | **Yes**: issue and return tracking with damage, missing items, rental charge and deposit. |
| 6 | Availability | **All users, switched on per account by Admin.** |
| 7 | Pricing | **₹2,000/month or ₹21,000/year, Razorpay autopay.** The plan covers **ArtistOS + HRMS + Inventory**, so no separate base plan is needed. The admin creates the 2 plans and picks which studios can see them (Phase 5). |
| 8 | GST | **Not charged.** The amount charged is the plan price. |

### Found while planning

1. ~~Admin area unauthenticated~~ **Fixed before this revision.** `admin_session` is now a signed `role: "admin"` token, and every `/api/admin/*` route except login sits behind `requireAdmin` (`server/src/modules/admin/admin.routes.js`). No work needed here.
2. **Staff tokens would be accepted as owner sessions.** `verifyArtistToken` in **both** `server/src/utils/session-token.js` and `lib/auth/session.ts` rejects only `role === "admin"`. A token with `role: "staff"` and an `id` would pass as an artist session. §1.3 changes both functions to reject **any** token that carries a `role`.
3. **Switching plans double-charges (live bug, also in the Express port).** `createPlatformPurchase()` never cancels the studio's previous Razorpay subscription. `findSubscriptionRow()` in `server/src/modules/subscriptions/platform/platform.service.js` falls back to "the latest open row" when the Razorpay subscription id doesn't match, so renewals of the old subscription overwrite the new plan's dates. Phase 0 fixes this first, because it already affects Monthly → Yearly switches.
4. **`is_test_user` now only skips the OTP step** (`shared/otp.js`). The "full access, never read-only" flag is `is_free_user` (lifetime-free accounts, `plan-features.js`). This plan uses `is_free_user` where it means "bypass billing" (see Q9).

---

## Phase 0: Fix the plan-switch double charge (~1–2 days, ship on its own)

All in `server/src/modules/subscriptions/`:

1. `platform/platform.service.js` → `completePlatformPayment()`: before updating the studio's subscription row, remember its current `rp_subscription_id`. If it differs from the new one, call `getRazorpayClient().subscriptions.cancel(previousId, false)` **after** the row update succeeds, in `runInBackground("cancel-previous-subscription", …)`. Log on failure and keep going; step 2 catches anything missed.
2. `findSubscriptionRow()`: when an `rpSubscriptionId` is given and matches no row, **return null instead of falling back** for the renewal path (`extendPlatformSubscriptionToDate`, `processPlatformRenewal`). Keep the fallback only for a first payment with no subscription id (order-based payments).
3. `webhook.service.js`: when `subscription.charged` arrives for a Razorpay subscription that matches no `user_subscriptions` row, cancel that subscription and log it at `warn` with the payment id for manual refund review. Don't touch any row.
4. **Unused days on the old plan are not refunded or credited** in v1. The new plan starts at once. The billing page states this before the studio confirms an upgrade. *(Q8.)*

Tests (`server/tests/modules/subscriptions/`): plan switch cancels the previous subscription (Razorpay client mocked), renewal for an unknown subscription id leaves rows unchanged, first payment still creates or updates the row.

---

## Phase 1: Foundations (~1 week)

### 1.1 Module access

Migration `add_user_modules` (admin grants only; paid access comes from the plan in Phase 5):

```sql
create table public.user_modules (
  user_id       bigint not null references public.users(id) on delete cascade,
  module_key    varchar(30) not null check (module_key in ('hrms', 'inventory')),
  enabled       boolean not null default false,
  enabled_until timestamptz,             -- null = no expiry; set for time-limited trials
  updated_at    timestamptz not null default timezone('utc', now()),
  primary key (user_id, module_key)
);
```

Server:

- `server/src/config/constants.js`: `MODULE_KEYS = Object.freeze({ HRMS: "hrms", INVENTORY: "inventory" })`, plus `MODULE_ACCESS_CACHE_TTL_MS = 60_000`.
- `server/src/shared/modules/access.js`:
  - `getEnabledModules(supabase, userId)` returns the set of enabled keys. A module is on when the studio has an admin grant (`enabled` and `enabled_until` null or in the future) **or** (Phase 5) its paid plan includes it and the account is not read-only.
  - It's cached per user for 60 s, the same way as `shared/subscription/read-only.js`.
  - `invalidateModuleAccessCache(userId)` is called wherever `invalidateReadOnlyCache(userId)` is called today (payment completion, renewal, webhook), and on admin changes.
- `server/src/middlewares/require-module.js`: `requireModule(key)`. It reads the studio id from `req.artist.id` or `req.staff.user_id` and fails with `ApiError(403, "This module is not enabled for your account.", { code: "MODULE_DISABLED" })`.
- Every HRMS and Inventory router: `router.use(requireArtist, requireModule(MODULE_KEYS.HRMS))` (staff routers: `requireStaff` instead of `requireArtist`).
- `GET /api/subscription-status` (`modules/subscriptions/billing/billing.controller.js#status`) adds `modules: ["hrms", …]` to its response. The frontend already fetches this endpoint, so no new endpoint is needed. `dashboard-sidebar.tsx` hides Team and Inventory when they're off. A page opened directly shows a "Module not enabled" empty state.
- Admin: `PATCH /api/admin/users/:id/modules` (`admin.routes.js` → `admin.controller.js` → `users.service.js`, zod body `{ hrms?: { enabled, enabled_until? }, inventory?: … }`). It calls `invalidateModuleAccessCache`. Add HRMS and Inventory switches to the user row in `app/admin/users`.

### 1.2 Studio location (for geofencing)

`users.google_maps_url` already exists (Profile), but short links (`maps.app.goo.gl`) carry no coordinates, so add real ones.

- Migration: add `studio_lat numeric(9,6)`, `studio_lng numeric(9,6)` and `attendance_radius_m int not null default 150` to `users`.
- `modules/profile/profile.validation.js` and `profile.service.js`: accept and return the three fields (lat between −90 and 90, lng between −180 and 180, radius from 50 to 2000).
- Profile page: a **"Set studio location"** button uses `navigator.geolocation` while the owner is at the studio.

### 1.3 Staff authentication (WhatsApp OTP, like owners)

Owners log in with a **WhatsApp OTP** (`modules/auth/auth.service.js`, `shared/otp.js`), and staff do the same. That means **no staff passwords**: nothing to reset, store or leak.

**Token and cookie**

- `server/src/utils/session-token.js` **and** `lib/auth/session.ts`:
  - `verifyArtistToken` returns null for **any** token with a `role` claim, not just `"admin"` (finding 2). Owner tokens never carry a role, so existing sessions keep working.
  - Add `createStaffToken({ staff_id, user_id, sv })`, which encodes `{ role: "staff", staff_id, user_id, sv, iat, exp }` with `STAFF_SESSION_MAX_AGE_SECONDS = 30 days`. Add `verifyStaffToken(token)`. Implement both in the two files, kept byte-compatible. Extend `server/tests/utils/session-token.test.js` and `server/tests/shared/parity.test.js`.
- **Separate cookie `staff_session`** (`STAFF_SESSION_COOKIE` in `constants.js` and `lib/auth/session.ts`). It's set by Express with `Domain=COOKIE_DOMAIN` from the start, so the pre-cutover host-only cookie problem (MEMORY 2026-11-21) never applies. A phone used by both an owner and a staff member keeps both sessions apart.
- `server/src/middlewares/require-staff.js`: `requireStaff` verifies the token, then **loads the `staff_members` row** and requires `is_active` and `session_version = sv`. It sets `req.staff = { staff_id, user_id, name }`. Deactivating a staff member or using "log out everywhere" increments `session_version`, so they're logged out on their next request.

**Login endpoints** (`modules/auth/`, under `authLimiter`; `/api/auth/` is already exempt from the read-only gate):

- `POST /api/auth/staff/otp/send` with `{ phone }`. It sends the OTP only when the phone belongs to an **active** staff member whose studio has HRMS enabled. Otherwise it returns the same generic success message (no phone enumeration) and sends nothing. It reuses `persistOtpInDatabase` and `sendOtpToWhatsApp` from `shared/otp.js` (the same `whatsapp_otps` table and `artistos_welcome` template).
- `POST /api/auth/staff/otp/verify` with `{ phone, otp }`. It runs `verifyOtpInDatabase`, then sets the `staff_session` cookie and returns `{ token, staff }`.
- `POST /api/auth/staff/logout` clears the cookie.
- **A staff phone may not be an owner's phone** (checked on staff create and edit against `users.phone`), because `whatsapp_otps` holds one row per phone.

**Read-only gate:** `server/src/middlewares/read-only-guard.js` resolves the studio from `req.artist?.id ?? getArtistSession(req)?.id ?? verifyStaffToken(<staff_session cookie>)?.user_id`. When the owner's subscription has lapsed, staff writes (check-in, leave requests) are blocked too.

**Frontend:**

- `proxy.ts`:
  - `/staff/*` (except `/staff/login`) requires a valid `staff_session` (`verifyStaffToken`, signature + expiry). Otherwise redirect to `/staff/login`.
  - Owner pages keep checking `artist_session` only, so a staff cookie never opens them.
  - Add `/staff` handling next to the existing admin branch.
- `lib/api/client.ts` interceptor: a 401 from `/api/staff/*` or `/api/auth/staff/*` redirects to `/staff/login`, not `/login`. The admin branch already uses this pattern.
- The owner login page gets a "Studio staff? Log in here" link to `/staff/login`.

---

## Phase 2: HRMS (~3–4 weeks)

### 2.1 Schema

Migration `create_staff_tables`:

```sql
create table public.staff_members (
  id                    bigint generated by default as identity primary key,
  user_id               bigint not null references public.users(id) on delete cascade,  -- the studio/owner
  name                  varchar(100) not null,
  phone                 varchar(15) not null unique,     -- login id (10 digits, like users.phone); unique across all studios
  session_version       int not null default 1,
  role_title            varchar(60),                     -- "Senior artist", "Assistant", "Helper"
  -- Pay: any combination may be set (decision #2). Payroll sums all non-zero parts.
  monthly_salary        numeric(12,2) not null default 0,
  per_booking_rate      numeric(12,2) not null default 0,
  per_day_rate          numeric(12,2) not null default 0,
  commission_pct        numeric(5,2)  not null default 0 check (commission_pct between 0 and 100),
  annual_paid_leaves    int not null default 0,
  weekly_off_days       smallint[] not null default '{}', -- 0=Sun … 6=Sat
  joining_date          date,
  emergency_contact_name  varchar(100),
  emergency_contact_phone varchar(15),
  id_proof_key          text,                            -- R2 key, private
  attendance_consent_at timestamptz,                     -- set when staff accept the GPS/selfie notice
  is_active             boolean not null default true,
  created_at / updated_at (+ set_updated_at trigger, as in existing migrations)
);

create table public.booking_staff (
  booking_id  bigint not null references public.bookings(id) on delete cascade,
  staff_id    bigint not null references public.staff_members(id) on delete cascade,
  user_id     bigint not null references public.users(id) on delete cascade,
  pay_amount  numeric(12,2) not null default 0,  -- snapshot of per_booking_rate, editable per booking
  primary key (booking_id, staff_id)
);
```

Migration `create_staff_attendance_and_leaves`:

```sql
create table public.staff_attendance (
  id               bigint generated by default as identity primary key,
  user_id          bigint not null references public.users(id) on delete cascade,
  staff_id         bigint not null references public.staff_members(id) on delete cascade,
  work_date        date not null,                 -- studio-local date (Asia/Kolkata)
  booking_id       bigint references public.bookings(id) on delete set null,  -- event-day check-in
  check_in_at      timestamptz not null,          -- SERVER time, never client time
  check_in_lat     numeric(9,6), check_in_lng numeric(9,6), check_in_accuracy_m int,
  check_in_distance_m int,                         -- from studio, when studio location is set
  check_in_selfie_key text,                        -- null after the retention purge
  check_out_at     timestamptz,
  check_out_lat    numeric(9,6), check_out_lng numeric(9,6), check_out_accuracy_m int,
  check_out_distance_m int,
  check_out_selfie_key text,
  flagged          boolean not null default false, -- outside radius / poor accuracy / no checkout
  flag_reason      varchar(200),
  owner_status     varchar(12) check (owner_status in ('present','half_day','absent')), -- owner override
  owner_note       text,
  created_at / updated_at
);
-- One open session per staff at a time:
-- create unique index staff_attendance_one_open on staff_attendance(staff_id) where check_out_at is null;

create table public.staff_leaves (
  id, user_id, staff_id,
  from_date date not null, to_date date not null, half_day boolean not null default false,
  leave_type varchar(10) not null check (leave_type in ('paid','sick','unpaid')),
  reason text,
  status varchar(10) not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_at timestamptz, created_at / updated_at
);
```

Migration `create_staff_payroll` (create `staff_payouts` **before** `staff_advances`, which references it):

```sql
create table public.staff_payouts (
  id, user_id, staff_id,
  period_month       date not null,              -- first day of the month
  base_salary        numeric(12,2) not null default 0,
  booking_earnings   numeric(12,2) not null default 0,
  day_earnings       numeric(12,2) not null default 0,
  commission         numeric(12,2) not null default 0,
  absence_deduction  numeric(12,2) not null default 0,
  advance_deduction  numeric(12,2) not null default 0,
  adjustment         numeric(12,2) not null default 0,  -- manual +/- with note
  net_amount         numeric(12,2) not null,
  status             varchar(10) not null default 'draft' check (status in ('draft','paid')),
  paid_on date, payment_mode varchar(20), note text,
  created_at / updated_at,
  unique (staff_id, period_month)
);

create table public.staff_advances (
  id, user_id, staff_id, amount numeric(12,2) not null check (amount > 0),
  given_on date not null, note text,
  recovered_payout_id bigint references public.staff_payouts(id) on delete set null,
  created_at
);
```

All tables get `user_id` indexes. Every query is scoped by `user_id`, as everywhere else in the codebase.

### 2.2 Server modules

```
server/src/modules/team/                     owner-facing HRMS, mounted at /api/team
  team.routes.js                             router.use(requireArtist, requireModule(HRMS)); mounts the sub-routers
  team.controller.js · team.service.js · team.validation.js     staff CRUD, availability
  attendance/  attendance.{routes,controller,service,validation}.js
  leaves/      leaves.{routes,controller,service,validation}.js
  payroll/     payroll.{routes,controller,service,validation}.js (+ advances)
server/src/modules/staff-portal/             staff-facing, mounted at /api/staff
  staff-portal.{routes,controller,service,validation}.js     router.use(requireStaff, requireModule(HRMS))
server/src/modules/bookings/staff/           booking sub-resource, same shape as bookings/charges/
server/src/shared/hrms/
  geo.js          haversineMeters(a, b), pure
  payroll.js      computePayout({ staff, month, attendance, leaves, bookings, advances }), pure
  attendance.js   dayStatus(...), work_date in Asia/Kolkata, pure
  selfies.js      R2 key builder + upload/delete helpers (getR2Client / getR2BucketName)
```

Mount in `server/src/routes/index.js`: `apiRouter.use("/team", teamRouter)` and `apiRouter.use("/staff", staffPortalRouter)`.

### 2.3 Check-in flow (GPS + selfie)

Staff portal → **Today** → **Check in**:

1. The first time, the app shows a consent screen explaining that location and a photo are captured at check-in and check-out, why, and how long they're kept. `POST /api/staff/consent` stores `attendance_consent_at`. This is needed under India's DPDP Act 2023.
2. `navigator.geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000 })`. If permission is denied, check-in is blocked with an explanation.
3. The selfie is taken with **`getUserMedia` (front camera, live preview)**, so staff can't upload a gallery photo. If the camera API isn't available, the app falls back to `<input type="file" accept="image/*" capture="user">`.
4. **One multipart request**: `POST /api/staff/attendance/check-in`, with the `selfie` file and the fields `lat, lng, accuracy_m, booking_id?`. It's sent through `api` with `FormData`.
   - Use a multer memory-storage middleware with a **5 MB** limit, modelled on `modules/portfolio/files/upload-middleware.js`. Generalise that file into `shared/uploads/single-file-upload.js` (with the error format as a parameter) rather than copying it.
   - The server re-encodes the photo with **sharp** (already a dependency): at most 1024 px wide, JPEG quality 75, **EXIF stripped**. It uploads to R2 at `attendance/{user_id}/{staff_id}/{yyyy-mm-dd}/{uuid}.jpg`. The upload goes through the server, so there's no presigned URL to check afterwards.
   - The server stamps **server time**, computes the distance to the studio, and sets `flagged` when distance > `attendance_radius_m` **and** no `booking_id` is given, or when accuracy > 200 m. A second open session gets a 409.
   - Selfies **do not count** toward the portfolio storage quota.
5. Check-out works the same way, through `POST /api/staff/attendance/check-out`.

**Event days:** staff pick today's assigned booking at check-in. Bookings store a text address only, so venue check-ins are **not distance-checked**. The owner sees the map link next to the booking address.

**Be honest with the client:** GPS can be faked with mock-location apps on Android. The selfie and the owner's review are the real deterrents, the same as typical SMB attendance apps.

**Selfie viewing:** `GET /api/team/attendance/:id/selfie?which=in|out` returns a short-lived presigned GET (reuse `createPresignedDownloadUrl` from `shared/portfolio/files.js`, or a sibling helper in `shared/hrms/selfies.js`).

**Retention:** add `GET|POST /api/cron/hrms/purge-attendance-selfies` to `modules/cron/cron.routes.js` (behind `requireCron`). It deletes selfie objects older than `ATTENDANCE_SELFIE_RETENTION_DAYS` (constant, default 90) and sets the keys to null. It's safe to run twice. Add a **daily cron-job.org job** and list it in the README and `server/README.md` cron tables.

### 2.4 Owner screens (`app/(dashboard)/team/…`, components in `components/common/team/`)

Following the manager/form/card/types pattern, with data through `useSWR` and writes through `api`:

| Screen | Contents |
|---|---|
| `/team` | `staff-manager` / `staff-form` / `staff-card` / `staff-types`: add or edit staff, pay fields, deactivate, "log out everywhere" |
| `/team/attendance` | Month grid (staff × days) with present, half-day, absent, leave and weekly-off cells. Clicking a cell shows times, selfies, a map link and flags, plus an owner override with a note. Filter: flagged only |
| `/team/leaves` | Pending requests to approve or reject, the owner adds leave on someone's behalf, and the balance per staff member |
| `/team/payroll` | Pick a month, then **Generate drafts**, review per staff member (adjustment with a note), **Mark paid**. Advances are listed and recorded here |
| Booking detail | New **Team** tab: assign staff with a per-booking pay amount. Warns when someone is on leave or double-booked |
| Calendar | Optional filter by staff member |

Owner API (Express, `requireArtist` + `requireModule(HRMS)`):

| Method + path | Purpose |
|---|---|
| `GET/POST /api/team` · `GET/PUT/DELETE /api/team/:id` | Staff CRUD (DELETE = deactivate + increment `session_version`) |
| `POST /api/team/:id/logout-all` | Increment `session_version` |
| `GET /api/team/availability?date=` | Who is on leave or already booked |
| `GET /api/team/attendance?month=` · `PATCH /api/team/attendance/:id` · `GET /api/team/attendance/:id/selfie` | Grid, owner override, selfie link |
| `GET/POST /api/team/leaves` · `PATCH /api/team/leaves/:id` | Leaves, approve or reject |
| `GET/POST /api/team/advances` | Advances |
| `GET /api/team/payroll?month=` · `POST /api/team/payroll/generate` · `PATCH /api/team/payroll/:id` | Drafts, adjust, mark paid |
| `GET/PUT /api/bookings/:id/staff` | Booking Team tab (`modules/bookings/staff/`, with `requireModule(HRMS)`) |

### 2.5 Staff portal (`app/staff/…`, components in `components/staff-portal/`)

A mobile-first layout outside `DashboardShell`, with its own `SWRConfig` (it is outside the shell, see MEMORY 2026-11-06).

| Screen | Contents |
|---|---|
| `/staff/login` | Phone, then WhatsApp OTP |
| `/staff` (Today) | Check in / out, today's assigned bookings, status |
| `/staff/bookings` | Upcoming and past assigned bookings: date, time, customer name, address, services. **No amounts or payments** |
| `/staff/attendance` | Own monthly history |
| `/staff/leaves` | Request leave, see status and balance |
| `/staff/earnings` | Own payouts (shown once marked paid) |

Staff API (Express, `requireStaff` + `requireModule(HRMS)` checked against `req.staff.user_id`):
`GET /api/staff/me` · `POST /api/staff/consent` · `GET /api/staff/bookings` · `GET /api/staff/attendance` · `POST /api/staff/attendance/check-in` · `POST /api/staff/attendance/check-out` · `GET/POST /api/staff/leaves` · `GET /api/staff/earnings`.

### 2.6 Payroll rules (`server/src/shared/hrms/payroll.js`, pure and unit-tested)

For staff member S in month M:

- **base_salary** = `monthly_salary`
- **absence_deduction** = `monthly_salary / days_in_M × (absent days + unpaid leave days + paid leave beyond balance)`. A half-day counts as 0.5.
- **day_earnings** = `per_day_rate × days present`
- **booking_earnings** = sum of `booking_staff.pay_amount` for **completed** bookings dated in M
- **commission** = `commission_pct ×` booking net amount (services + additional charges − discount) for completed bookings in M where S is assigned. *Q1.*
- **advance_deduction** = advances not yet recovered. Recovery is linked when the payout is marked paid.
- **Day status** comes from `owner_status` if set. Otherwise: a check-in means present; an approved leave means leave; a weekly off means off; anything else is **absent only after the owner confirms the month**. The app never auto-marks someone absent from missing GPS data alone.

Drafts can be regenerated until they are marked paid. Paid rows are frozen.

### 2.7 Notifications

- **Leave requested:** a push to the owner through `notification_events` (`shared/notifications/events.js`). The `scan-bookings` cron already sends the queue every 5 minutes.
- **Staff assigned to a booking** *(optional)*: a WhatsApp message through `integrations/whatsapp.js`. It needs a new approved template, so check template approval lead time.

---

## Phase 3: Inventory (~3 weeks)

### 3.1 Schema

Migration `create_inventory_tables`:

```sql
create table public.inventory_suppliers (id, user_id, name varchar(100) not null, phone varchar(15), notes text, created_at / updated_at);

create table public.inventory_items (
  id              bigint generated by default as identity primary key,
  user_id         bigint not null references public.users(id) on delete cascade,
  name            varchar(150) not null,
  category        varchar(60),
  brand           varchar(60),
  sku             varchar(60),
  unit            varchar(10) not null check (unit in ('piece','cone','ml','g','pack','set','pair')),
  item_type       varchar(12) not null default 'consumable' check (item_type in ('consumable','rental')),
  current_qty     numeric(12,3) not null default 0,   -- cached; the ledger is the truth
  avg_cost        numeric(12,2) not null default 0,   -- weighted average, updated on purchase
  selling_price   numeric(12,2),                      -- null = not sellable
  rental_price    numeric(12,2),                      -- rental items only
  reorder_level   numeric(12,3) not null default 0,
  photo_key       text,
  is_active       boolean not null default true,
  created_at / updated_at
);

create table public.inventory_movements (           -- append-only ledger
  id              bigint generated by default as identity primary key,
  user_id         bigint not null references public.users(id) on delete cascade,
  item_id         bigint not null references public.inventory_items(id) on delete cascade,
  movement_type   varchar(15) not null check (movement_type in
                  ('purchase','usage','sale','adjustment','damaged','expired','rental_out','rental_return','reversal')),
  qty             numeric(12,3) not null,             -- signed: + in, − out
  unit_cost       numeric(12,2) not null,             -- snapshot (avg_cost at the time, or purchase price)
  booking_id      bigint references public.bookings(id) on delete set null,
  supplier_id     bigint references public.inventory_suppliers(id) on delete set null,
  expiry_date     date,                               -- purchases only
  note            text,
  created_at      timestamptz not null default timezone('utc', now())
);

create table public.service_item_usage (            -- per-service default materials ("recipe")
  service_id bigint not null references public.services(id) on delete cascade,
  item_id    bigint not null references public.inventory_items(id) on delete cascade,
  user_id    bigint not null references public.users(id) on delete cascade,
  qty        numeric(12,3) not null check (qty > 0),
  primary key (service_id, item_id)
);

create table public.booking_item_usage (            -- per-booking actual materials, editable
  booking_id bigint not null references public.bookings(id) on delete cascade,
  item_id    bigint not null references public.inventory_items(id) on delete cascade,
  user_id    bigint not null references public.users(id) on delete cascade,
  qty        numeric(12,3) not null check (qty >= 0),
  source     varchar(8) not null default 'default' check (source in ('default','manual')),
  primary key (booking_id, item_id)
);

create table public.inventory_rentals (
  id, user_id, booking_id (not null), item_id (not null),
  qty int not null check (qty > 0),
  issued_at timestamptz not null, due_on date,
  returned_at timestamptz, returned_qty int not null default 0, damaged_qty int not null default 0,
  condition_note text,
  deposit_amount numeric(12,2) not null default 0,
  deposit_status varchar(10) not null default 'none' check (deposit_status in ('none','held','refunded','forfeited')),
  additional_charge_id bigint references public.booking_additional_charges(id) on delete set null,
  created_at / updated_at
);

alter table public.bookings add column inventory_applied_at timestamptz;            -- idempotency
alter table public.booking_additional_charges add column inventory_item_id bigint
  references public.inventory_items(id) on delete set null;                          -- sales
```

### 3.2 Stock changes are atomic Postgres functions

Migration `create_inventory_functions`, following `20260831120000_atomic_storage_purchase_completion.sql`. Called from services with `supabase.rpc(...)`:

- `inventory_record_movement(p_user_id, p_item_id, p_type, p_qty, p_unit_cost, p_booking_id, p_supplier_id, p_expiry, p_note)`: locks the item row (`for update`), inserts the movement and updates `current_qty`. For a purchase it recalculates `avg_cost` as a weighted average. Returns the new quantity and the old one (for the low-stock check).
- `inventory_apply_booking(p_user_id, p_booking_id)`: does nothing if `inventory_applied_at` is already set. If the booking has no `booking_item_usage` rows, it fills them from `service_item_usage × booking_services.quantity`. It then writes one `usage` movement per row and sets `inventory_applied_at`.
- `inventory_reverse_booking(p_user_id, p_booking_id)`: writes `reversal` movements and clears `inventory_applied_at`.

Server wrappers in `server/src/shared/inventory/ledger.js` (`recordMovement`, `applyBooking`, `reverseBooking`). They're shared because the bookings, charges and inventory modules all call them.

**Hook point:** `server/src/modules/bookings/bookings.service.js` → `updateBooking()` already reads `previousStatus` and runs the "newly confirmed" side effect near its end. Add the same kind of check after the update succeeds:

- status changes **to** `completed`: `applyBooking`
- status changes **from** `completed` to anything else: `reverseBooking`
- only when the studio has Inventory enabled (`getEnabledModules`)
- run it in-request, not in the background, so the response reflects the stock change. If the RPC fails, log it and leave `inventory_applied_at` null. The booking update still succeeds, and the Materials tab shows "Stock not deducted. Retry", which calls `POST /api/bookings/:id/materials/apply`.

**Editing after completion:** `PUT /api/bookings/:id/materials` with new quantities. If the booking is already applied, write an `adjustment` movement for each change.

**Negative stock is allowed, with a warning** (*Q3*).

**Low stock:** when a movement takes `current_qty` from above `reorder_level` to at or below it, the service inserts a `notification_events` row. The `scan-bookings` cron sends it within 5 minutes, so no new cron is needed.

### 3.3 Sales and rentals on a booking

- **Sale:** extend `server/src/modules/bookings/charges/charges.service.js` to accept an optional `inventory_item_id`.
  - It creates the `booking_additional_charges` row (`charge_name` = item name, `rate` = `selling_price`) **and** a `sale` movement.
  - Deleting the charge reverses the movement.
  - Booking totals, the PDF (`bookings/pdf/`), payments and reports already include additional charges, so nothing else changes.
- **Rental:**
  - `POST /api/bookings/:id/rentals` checks availability, creates `inventory_rentals` and a `rental_out` movement, optionally a rental charge, and records a deposit.
  - `PATCH /api/inventory/rentals/:id` records returned and damaged quantities, writing `rental_return` for good units and `damaged` for the rest. It also records the deposit as refunded or forfeited.
  - The **deposit is not a booking payment**, so revenue isn't inflated (*Q4*).

### 3.4 Server modules and screens

```
server/src/modules/inventory/                mounted at /api/inventory; router.use(requireArtist, requireModule(INVENTORY))
  inventory.routes.js
  items/      items.{routes,controller,service,validation}.js      catalogue + movement history
  stock/      stock.{routes,controller,service,validation}.js      purchases (stock in), adjustments, alerts
  suppliers/  suppliers.{routes,controller,service,validation}.js
  rentals/    rentals.{routes,controller,service,validation}.js    list, return
server/src/modules/bookings/materials/       GET/PUT /api/bookings/:id/materials, POST …/apply
server/src/modules/bookings/rentals/         GET/POST /api/bookings/:id/rentals
server/src/modules/services/                 + GET/PUT /api/services/:id/materials
```

| Screen | Contents |
|---|---|
| `/inventory` | `inventory-manager` / `-form` / `-card` / `-types` (`components/common/inventory/`): stock, value and low-stock badges. Filters by category, type, low stock and expiring. Item detail shows the movement history |
| Stock in | `purchase-form`: supplier, items, qty, unit cost, optional expiry |
| Adjust stock | Used, damaged, expired or count correction, with a reason |
| `/inventory/rentals` | Out, overdue, returned |
| `/inventory/suppliers` | Simple CRUD |
| Service form | New **Materials used** section |
| Booking detail | New **Materials** tab: usage list (editable), sold items, rentals, material cost |
| Dashboard | Low-stock and expiring-in-30-days card |

API list: `GET/POST /api/inventory/items` · `GET/PUT/DELETE /api/inventory/items/:id` (DELETE = archive) · `GET /api/inventory/items/:id/movements` · `POST /api/inventory/purchases` · `POST /api/inventory/adjustments` · `GET /api/inventory/alerts` · `GET/POST /api/inventory/suppliers` · `PUT/DELETE /api/inventory/suppliers/:id` · `GET /api/inventory/rentals` · `PATCH /api/inventory/rentals/:id` · `GET/PUT /api/services/:id/materials` · `GET/PUT /api/bookings/:id/materials` · `POST /api/bookings/:id/materials/apply` · `GET/POST /api/bookings/:id/rentals` · extended `POST/DELETE` on booking additional charges.

**Expiry:** v1 tracks expiry on each purchase and lists "expiring within 30 days" for purchases whose item still has stock. Per-batch FIFO consumption is out of scope.

---

## Phase 4: Reports (~3–4 days)

New tabs in the existing reports page (`components/common/reports/`), using `components/ui/chart.tsx`, sharing the top-level date filter (MEMORY 2026-08-12). The data comes from new endpoints in `server/src/modules/reports/` (`reports.service.js`), gated per module:

- **Team:** bookings handled, attendance %, earnings and payouts per staff member.
- **Inventory:** stock value, consumption by month, top items, material cost per service.
- **Profitability:** per booking and per service: revenue − booking expenses − **material cost** − **staff cost**. Material cost is shown on its own line, **not** copied into `booking_expenses`, to avoid double counting.

---

## Phase 5: "Studio" plans (ArtistOS + HRMS + Inventory) with Razorpay autopay (~1 week)

### Pricing (decided 2026-12-08)

| Plan | Price | Billing | Includes |
|---|---|---|---|
| Studio: Monthly | **₹2,000 / month** | Razorpay subscription (autopay) | Everything in ArtistOS **+ HRMS + Inventory** |
| Studio: Yearly | **₹21,000 / year** | Razorpay subscription (autopay) | Everything in ArtistOS **+ HRMS + Inventory** |

- **No GST is charged.** The amount charged is the plan price, as the existing purchase flow already does.
- **A base plan is not required.** These plans **replace** the base ArtistOS plan. A studio has exactly one ArtistOS subscription.
- Yearly is 12.5% cheaper than 12 × ₹2,000 = ₹24,000.
- The admin creates the 2 plans and **chooses which studios can see them**.

### Approach: extend the existing platform plans

The existing flow already assumes **one subscription per studio**, which is exactly this model: `platform_subscriptions` → `createPlatformPurchase` → Razorpay subscription → `webhook.service.js` → `completePlatformPayment` / `processPlatformRenewal` → `user_subscriptions`. Studio plans are ordinary rows in `platform_subscriptions` with **the modules they include** and **who can see them**. Checkout, verify, cancel, renewals, invoices, billing history and read-only mode keep working unchanged.

Migration `add_plan_modules_and_visibility`:

```sql
alter table public.platform_subscriptions
  add column if not exists included_modules varchar(30)[] not null default '{}',  -- {'hrms','inventory'}
  add column if not exists visible_to_all   boolean not null default true;        -- existing plans stay public

create table public.platform_subscription_visibility (   -- "which companies see this plan"
  plan_id  bigint not null references public.platform_subscriptions(id) on delete cascade,
  user_id  bigint not null references public.users(id) on delete cascade,
  primary key (plan_id, user_id)
);
```

**Storage:** the admin sets `storage_quota_mb` on the Studio plans. `completePlatformPayment()` syncs storage from it via `syncUserStorageQuota()`, so **set it at least as high as the base plans** or upgrading shrinks a studio's storage.

### Server changes

- `server/src/shared/subscription/plan-features.js` → `getUserPlanFeatures()`: add `included_modules` to the `platform_subscriptions (...)` select and return `includedModules` (empty when read-only, halted or expired, following the existing status branches).
- `server/src/shared/modules/access.js` → `getEnabledModules()`: admin grants **plus** `includedModules` from `getUserPlanFeatures()`. Because of this, **the webhook needs no module-specific code.** Paid, renewed, halted, cancelled and downgraded subscriptions update `user_subscriptions` as today, and access follows. Add `invalidateModuleAccessCache()` next to every existing `invalidateReadOnlyCache()` call in `platform.service.js` and `webhook.service.js`.
- `server/src/modules/subscriptions/platform/platform.service.js`:
  - `listPlans(supabase, session)` (used by **both** `/billing` and the public landing page, `app/page.tsx`): return plans where `is_active` **and** (`visible_to_all` **or** the logged-in studio is in `platform_subscription_visibility`). Without a session, only `visible_to_all` plans. Keep the existing "free users get `[]`" rule.
  - `createPlatformPurchase()`: apply the same visibility rule and throw `ApiError(403, …)` for a hidden plan, so a plan id can't be bought by guessing it.
- Admin (`server/src/modules/admin/`): the plan create and update endpoints (`POST /api/admin/platform-subscriptions`, `PUT /…/:id`) accept `included_modules` and `visible_to_all` (zod). Add `GET/PUT /api/admin/platform-subscriptions/:id/visibility` (list of studio ids).

### Frontend changes

- `app/admin/settings/platform-subscriptions.tsx`:
  - **Included modules**: HRMS and Inventory checkboxes (`DropdownMenuCheckboxItem`).
  - **Visibility**: an "All studios" switch. When it's off, a searchable **studio multi-select** (studio name and phone).
- `app/admin/users`: the studio's current plan and its modules, next to the manual module switches.
- `/billing`: Studio plan cards say "Includes Team (HRMS) & Inventory". The upgrade dialog states that unused days on the current plan aren't refunded (Q8).
- When access ends, data is kept. Team and Inventory become read-only with an "Upgrade" banner, staff logins are refused, and auto stock deduction stops.

---

## Build order and estimates (one developer)

| Phase | Work | Est. |
|---|---|---|
| 0 | Plan-switch double-charge fix (ship on its own) | 1–2 d |
| 1 | Module access, studio location, staff OTP auth, token role fix, proxy and axios changes | 1 w |
| 5 | Studio plans: modules and visibility on platform plans | ~1 w |
| 2a | Staff CRUD, booking Team tab, availability | 1 w |
| 2b | Staff portal, GPS + selfie check-in, attendance grid, selfie purge cron | 1.5 w |
| 2c | Leaves, advances, payroll | 1 w |
| | **Milestone 1 (HRMS) ≈ 6 weeks**. The client subscribes to the Studio plan before Milestone 2 starts (see the client proposal) | |
| 3a | Items, suppliers, purchases, adjustments, ledger functions, low-stock alerts | 1 w |
| 3b | Service materials, booking Materials tab, auto apply and reverse, sales | 1 w |
| 3c | Rentals | 4–5 d |
| 4 | Reports | 3–4 d |
| | **Total ≈ 9–10 weeks** | |

Phase 5 is built inside Milestone 1, so the client can pay through the Studio plan at the milestone gate. Commit after each sub-phase. Each one must pass `cd server && pnpm lint && pnpm test` and the root `pnpm test`. Root `pnpm lint` already fails repo-wide (MEMORY 2026-11-06), so compare lint on the files you touched against `HEAD`.

## Verification

**Automated (`node:test`, added with each phase):**

- `server/tests/utils/session-token.test.js` and `server/tests/shared/parity.test.js`: staff token round-trip; `verifyArtistToken` rejects staff and admin tokens; byte-compatibility with `lib/auth/session.ts`. Mirror this in root `tests/proxy-session-guard.test.ts` for the `/staff` page guard.
- `server/tests/middlewares/`: `requireStaff` (inactive staff, wrong `sv`), `requireModule` (off, admin grant, plan-included, expired grant), and the read-only guard with a staff token.
- `server/tests/shared/hrms/`: `payroll.js` (a mixed-pay staff member: salary + per booking + commission + one advance + one absent day + a half-day), `geo.js`, `attendance.js` (IST day boundary).
- `server/tests/modules/subscriptions/`: the Phase 0 cases, plan visibility in `listPlans` and `createPlatformPurchase`, and `includedModules` per subscription status.

**Manual checklist:**

- **Staff isolation:** with a `staff_session` cookie only, owner pages redirect to `/staff/login` and owner APIs (`/api/customers`, `/api/bookings`, `/api/reports/*`, `/api/billing`) return 401. Staff from studio A can't read studio B's data (change ids by hand).
- **Revocation:** after deactivating a staff member or using "log out everywhere", their next request returns 401.
- **Read-only:** when the owner's subscription has lapsed, staff check-in returns 403 `READ_ONLY`.
- **Check-in:** on a real Android and iPhone, as an installed PWA and in the browser:
  - Denying location blocks check-in.
  - Checking in outside the radius is flagged.
  - A second check-in returns 409.
  - The stored selfie has no EXIF data and the owner can view it.
- **Purge:** run the purge cron by hand with `curl`, using `Bearer $CRON_SECRET`.
- **Inventory:**
  - Completing a booking deducts the service defaults.
  - Editing a quantity posts an adjustment.
  - Moving the booking back to confirmed restores the stock.
  - Completing it twice deducts nothing the second time.
  - A purchase at a new price updates the weighted average.
  - Crossing the reorder level sends a push within 5 minutes.
- **Sales and rentals:**
  - A sale adds to the booking total and the PDF.
  - A rental reduces available stock until it's returned.
  - Damaged units don't come back into stock.
- **Studio plan:** in Razorpay test mode, with the webhook pointed at the API through a tunnel:
  - A plan visible only to studio A is hidden for studio B and on the logged-out landing page, and buying it as studio B returns 403.
  - Studio A upgrading from base Monthly is charged ₹2,000 with no GST, and the modules turn on.
  - **The old Razorpay subscription is cancelled**, and storage doesn't shrink.
  - Halted turns the modules off. Cancelled keeps them until the period ends.
  - An admin grant keeps the modules on for a base-plan studio.

## Open questions (don't block Phases 0–1)

- **Q1:** Commission base: booking net amount (services + charges − discount), or services only? If two staff work on one booking, does each get the full %, or is it split?
- **Q2:** Can staff see the customer's phone number on their bookings? (Proposed: yes, with an owner setting to hide it.)
- **Q3:** Allow negative stock with a warning (proposed), or block completion?
- **Q4:** Should rental deposits only be tracked (proposed), or also recorded as money received?
- **Q5:** Selfie retention period: 90 days (proposed)?
- ~~Q6: GST~~ Decided: no GST is charged.
- ~~Q7: Base plan required?~~ Decided: no. The Studio plan includes ArtistOS and replaces the base plan.
- **Q8:** When a studio upgrades mid-period, are unused days on the old plan forfeited (proposed for v1, stated on the billing page), or prorated or credited?
- **Q9:** Do lifetime-free studios (`is_free_user`) get HRMS and Inventory automatically? (Proposed: no. The admin grants them per studio, because the modules are the paid part of the Studio plan.)

## Out of scope / follow-ups

Statutory payroll (PF, ESI, TDS) and payslips · biometric attendance · appraisals · roles and permissions beyond owner/staff · POS and GST invoicing · multi-warehouse · barcode scanning · FIFO batch costing · geocoding booking addresses for venue geofencing · moving owner password hashes off unsalted SHA-256 (owners log in by OTP now, so this mostly matters for the legacy column) · bringing RULES.md and CLAUDE.md in line with the Express backend and the test runner.
