# Fix the /dashboard ⇄ /login loop after the Express cutover

## Problem

After setting `NEXT_PUBLIC_API_URL=https://api.artistos.in`, artists who logged in before
the cutover loop forever between `/dashboard` and `/login`, with `?next=` nesting on every hop.

1. The old Next login set `artist_session` **host-only** on `www.artistos.in`.
2. `proxy.ts` (on www) verifies it and serves `/dashboard`.
3. The browser never sends a host-only `www` cookie to `api.artistos.in` → Express returns 401.
4. axios sends the user to `/login?next=…`.
5. `proxy.ts` sees a valid cookie on `/login` → redirects to `/dashboard`, keeping the query string → step 2.

## Fix

1. **Migrate host-only cookies to the shared domain (`proxy.ts`).** When `COOKIE_DOMAIN` is set and an
   artist page or auth page carries a verifying `artist_session`, expire the host-only cookie and set the
   same token with `Domain=$COOKIE_DOMAIN` (Max-Age from the token's `exp`, `HttpOnly; SameSite=Lax; Secure`
   in production). With duplicates, the last verifying value wins (browsers list older cookies first, so
   that's the newer Express one). Users stay logged in through the cutover.
2. **Break any API-401 loop (`lib/api/client.ts` + `proxy.ts`).** The 401 redirect goes to
   `/login?expired=1&next=…`. On `/login?expired=1`, `proxy.ts` expires both cookie variants and shows
   the login page instead of bouncing to `/dashboard`. Covers every cause (e.g. a `JWT_SECRET` mismatch).
3. **Stop `next=` nesting (`proxy.ts`).** The "already logged in" redirect to `/dashboard` drops the query.
4. **Next logout clears the shared-domain cookie too (`app/api/auth/logout/route.ts`)**, so logout still
   works when requests are same-origin (before cutover, or after a rollback by unsetting the env var).

## Rollout

1. Deploy this with `COOKIE_DOMAIN=.artistos.in` set and `NEXT_PUBLIC_API_URL` **unset** (same-origin).
   Active users' cookies migrate to `.artistos.in` as they browse. This deployment is the new
   Instant Rollback target.
2. Set `NEXT_PUBLIC_API_URL` and redeploy (cutover).

Rolling back to a deployment from **before** this fix after cookies have migrated would leave the old
host-only-only logout unable to clear the domain cookie, so roll back to the step-1 deployment instead.

## Tests

`tests/proxy-session-guard.test.ts`: migration with `COOKIE_DOMAIN`, last-valid-wins with duplicates,
`/login?expired=1` clears and stays, logged-in `/login?next=…` → bare `/dashboard`.
