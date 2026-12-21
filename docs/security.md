# Security posture

## Sign-up is invite-only

Supabase Auth config for the hosted project has `disable_signup = true`
(set 2026-12-20 via the Management API). Existing users can still sign in
with Google or a magic link, and admins can still invite new users
(`invite-user` Edge Function, service role). A Google account that has never
been invited cannot create an auth user. The app also sends magic links with
`shouldCreateUser: false` as defense in depth.

If sign-up is ever re-enabled, RLS still fails closed: every policy requires
an active `user_roles` row (`private.has_app_role(...)`), so an account with
no role or `is_active = false` can read and write nothing.

## Roles

Database values are `admin | manager | view_only`; the UI labels `manager`
as **Owner**.

- **Admin** — everything an Owner can do, plus invite users, change roles,
  and deactivate accounts.
- **Owner** (`manager`) — full day-to-day access: houses, tenants, leases,
  Money, hours, documents, audit, and settings. Can't manage users.
- **View only** — houses, tenants (contact-free via `tenants_public`),
  leases, inspections, notes, and Ask. No Money, hours, documents, inbox,
  audit, or settings, and no editing (including notes).

## New-account alerts

A trigger on `auth.users` (migration `20261220223000_auth_user_alerts.sql`)
posts via pg_net to the `auth-alert` Edge Function, which messages the
siblings' Telegram group when:

- an auth user is created without an invite, or
- an account with no active role signs in (at most once per user per day).

Invited users and allowlisted sign-ins stay silent. The shared secret is the
Edge Function secret `AUTH_ALERT_SECRET` and the Vault secret of the same
name; both must match. To rotate: set a new Edge Function secret, then
`vault.update_secret` the Vault entry to the same value.

## Logs

The organization is on the Free plan: API/Auth log retention is 1 day
(queryable via `GET /v1/projects/{ref}/analytics/endpoints/logs`). Anything
older is not retrievable. The in-app audit log (`public.audit_log`) is the
durable record of data changes.
