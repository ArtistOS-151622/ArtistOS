# Plan: Landing page "Contact Us" section

## Context
The landing page ([app/page.tsx](app/page.tsx)) has no way for a visitor to reach the team except the footer's mailto link. We want a Contact Us section where a visitor leaves **name, phone, email (optional), message**. Each submission is saved to the DB and listed in a new admin page. (A WhatsApp alert to the admin was planned but dropped for now, 2026-12-19.)

Copy saved to `plans/2026-12-19-landing-contact-us.md` when execution starts (repo rule).

## 1. Database: migration
- `supabase migration new create_contact_messages` (don't hand-name the file).
- Table `contact_messages`:
  - `id bigserial pk`, `name text not null`, `phone text not null` (E.164), `email text null`, `message text not null`
  - `status text not null default 'new' check (status in ('new','contacted','closed'))`
  - `created_at timestamptz not null default now()`, index on `(status, created_at desc)`

## 2. Express: new `contact` module (`server/src/modules/contact/`)
Built the same way as `inquiries`:
- `contact.validation.js`: `validateContactMessage(input)` returns `{ data } | { error }`. Reuse `normalizeE164Phone` from `server/src/shared/phone.js` and the same email regex as `inquiries.validation.js`. Rules: name 1–100 chars, phone required and valid, email optional but must be valid if given, message 1–2000 chars. Add a hidden honeypot field (`website`): if it's filled, return 200 and store nothing.
- `contact.service.js`: `createContactMessage(data)` inserts through `server/src/integrations/supabase.js`, and returns success. Also add `listContactMessages({ status, page, search })` and `setContactStatus(id, status)`.
- `contact.controller.js` (thin) and `contact.public.routes.js`: `POST /` with `publicLimiter` plus a tighter per-IP limiter (new `RATE_LIMITS.contact`, e.g. 5 per 10 min, in `server/src/config/constants.js`). Errors are returned as `{ error }` with status 400.
- Mount in [server/src/routes/index.js](server/src/routes/index.js): `apiRouter.use("/public/contact", publicContactRouter)`.
- Admin endpoints in [server/src/modules/admin/admin.routes.js](server/src/modules/admin/admin.routes.js), after `requireAdmin`: `GET /contact-messages` and `PUT /contact-messages/:id` (body `{ status }`).
- Tests: `server/tests/contact.validation.test.js` covering the validation cases, following the existing `server/tests` style.

## 3. Frontend: landing section
- New `components/common/landing/contact-section.tsx` (client component):
  - Heading via `components/common/shared/section-heading.tsx`, with a short text column (email, Instagram) beside the form card, styled like the other sections (`px-6 py-16 sm:px-12 lg:px-20`, purple `#7c3aed` accent).
  - Fields: shadcn `Input` with lucide icons **inside** the border (`relative` wrapper, absolute icon, `pl-10`) for Name (User) and Email (Mail); `InternationalPhoneInput` from `components/common/shared/international-phone-input.tsx` for phone; shadcn `Textarea` for message. Hidden honeypot input.
  - Validation runs on the client (same rules as the server), then `api.post("/api/public/contact", body)` from `@/lib/api`. Errors are shown with `getErrorMessage(err, "Couldn't send your message")`. After success, a "Thanks, we'll get back to you" state with a CheckCircle2 icon, and the form resets.
  - Submit button uses `PrimaryButton` (or shadcn `Button`) with a loading state.
- [app/page.tsx](app/page.tsx): add `<ContactSection />` with `id="contact"` between `<FaqSection />` and `<KeywordSection />`; add `<NavLink href="#contact">Contact</NavLink>` to `Header`.
- [components/common/marketing/footer.tsx](components/common/marketing/footer.tsx): add a "Contact us" link to `/#contact`.

## 4. Admin page
- `app/admin/contacts/page.tsx`: a list like `app/admin/support/page.tsx` (search, status filter with `DropdownMenuRadioGroup`, paginated rows showing name / phone (tel: link) / email / message / date). Changing status uses the `DropdownMenu` radio items and `PUT /api/admin/contact-messages/:id`.
- [components/common/admin/admin-sidebar.tsx](components/common/admin/admin-sidebar.tsx): add `{ id: "contacts", icon: Inbox, href: "/admin/contacts", label: "Contacts" }`. In [components/common/admin/admin-shell.tsx](components/common/admin/admin-shell.tsx), add the `contacts` active-tab case.

## Commits (only after you approve)
1. migration, 2. Express contact module + admin endpoints + tests, 3. landing section + nav/footer links, 4. admin page, 5. MEMORY.md note.

## Verification
- `supabase db push` (or apply locally), then `cd server && npm test` (or its configured test command) and lint.
- Run `pnpm dev` and the server locally. Submit the form: an empty or invalid phone shows inline errors; a valid submit shows the success state, the row appears in `contact_messages`, and Submitting 6 times quickly returns 429.
- In `/admin/contacts` the message is listed and its status changes and stays changed after a reload.
- `pnpm lint` on the touched files compared with HEAD (repo-wide lint already fails), and `pnpm build`.
