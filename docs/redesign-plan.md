# Friendlier UI Redesign — Plan

Approved direction (2026-12-19): keep the Supabase backend and existing records;
rebuild the front-end experience around questions and decisions instead of
database tables. Prototype: `prototype/index.html`.

## Principles

- Sisters should never see the database: no nav items named after tables,
  no forms as the primary interaction.
- Home answers "what needs attention?" — approvals, expiring leases,
  vacancies, open repairs, newly filed items.
- Each house is a story: renters, rent, lease end, open items, then a
  timeline (emails, texts, photos, expenses, notes) with sources.
- Automatic capture files messages to houses; uncertain matches go to an
  Inbox review queue resolved with one tap.
- Mobile-first; bottom navigation on phones.
- Preserve role-based visibility (view_only must not see financial data).

## Navigation

Home · Houses · Inbox · Money. Existing admin/settings/audit/documents/
tenants/inspections remain reachable (More menu / contextual links), not
primary nav.

## Phases

1. Shell + design tokens: warm palette, cards, pills, bottom nav.
2. Home: attention cards from existing data (pending approvals, lease
   expirations, vacancy/lease mismatches), houses at a glance, recent
   activity, Ask box (search across records; AI answer later).
3. Houses: plain cards with filters; house story page replacing tabbed
   detail as the default view (existing tabs become sections/links).
4. Inbox: review-queue UI. Initially backed by gmail_processed_messages
   skipped/error states; later by the robust capture pipeline.
5. Money: approvals first with one-tap approve/reject, plain-language
   totals; expense/guaranteed-payment detail pages remain for depth.
6. Capture pipeline (separate phase): replace fragile Gmail OAuth/Pub/Sub
   flow with forwarding-to-inbound-service or Workspace service account,
   raw-message storage, queued processing with retries and visibility;
   Android companion forwards the management-company group text thread.

## Data cleanup noted

- 1002 Elm: no longer owned, still listed — deactivate.
- 1818 Mark Alan: marked vacant with a lease expiring 2026-12-31 —
  reconcile.
- Connected Gmail in settings is dahlheritagehomes@gmail.com while business
  mail goes to admin@dahlheritagehomes.com — verify intended mailbox.
