# Telegram Mini App (Phase 1, read-only)

Pocket version of the app inside Telegram: Home, Houses, house detail,
Money, Owed to family. Static page at `public/tg/index.html`, served at
`/tg/` on staging (and production once merged).

## Auth

`telegram-auth` Edge Function (verify_jwt=false; it does its own auth):
verifies Telegram `initData` HMAC with the bot token, checks `auth_date`
freshness (1h), looks up `telegram_identities` (service-role only, RLS
with no policies), and mints a normal Supabase session for the mapped
existing auth user via magic-link token exchange. All existing RLS and
roles apply unchanged. Unknown/inactive Telegram ids get a friendly
owners-only refusal. Seed/manage identities by SQL, e.g.:

```sql
insert into public.telegram_identities (telegram_user_id, user_id, display_name)
values (<telegram id>, '<auth user uuid>', 'Name')
on conflict (telegram_user_id) do update set is_active = true;
-- revoke: update public.telegram_identities set is_active=false where telegram_user_id=<id>;
```

Telegram ids come from `telegram_messages.sender_id`.

## Entry points

- `/app` is environment-aware. Family group: inline URL button to the
  direct link (production; pin that message). DHH Staging group: same
  direct link with `?startapp=staging` — `web_app` buttons are
  private-chat-only in Telegram, and the direct link always resolves
  to the BotFather-registered production URL, so the production page
  sees `startapp=staging` and immediately redirects to
  staging.dahlheritagehomes.com/tg/, preserving the tgWebAppData hash
  (signed initData survives; the open logs the staging host).
- `/app` in a private chat with the bot: native `web_app` button to
  production (staging host if the chat is in staging mode).
- Direct link deep links: `https://t.me/Dahl_Heritage_Homes_Bot/app?startapp=owed`,
  `?startapp=money-2026-12`, `?startapp=house-512-s-3rd`.
- Monthly statement announcement (posted by `inbound-email` when a
  statement parses and passes its math checks) carries a
  **📊 See the numbers** button deep-linking to
  `?startapp=money-YYYY-MM` for the statement month. Because the
  client may drop `startapp` on the inline-button path (2026-12-24
  live test) and a URL-button tap is invisible to the bot, the
  announcement also seeds a per-owner `money-YYYY-MM` intent in
  `telegram_mini_app_intents` (72h): `telegram-auth` routes that
  owner's first production open in the window to Money at the
  statement month and consumes the intent. An explicit different
  deep link wins; staging-host opens neither route nor consume.
- Menu button in private chats (BotFather `/setmenubutton`).

## BotFather setup (Daren, one-time)

1. `/newapp` → @Dahl_Heritage_Homes_Bot → title `Dahl Heritage Homes`,
   description `Houses, money, and owed to family for the Dahl owners.`,
   icon 640×640 (use the site logo), Web App URL
   `https://dahlheritagehomes.com/tg/`, short name `app`.
   (Originally registered against staging; frontend merged to production
   2026-12-24, PR #56.)
2. `/setmenubutton` → same bot → button text `Open app`, URL as above.
3. To repoint either URL later: BotFather `/myapps` → Edit URL, and
   `/setmenubutton` again.

## Deploy

```bash
python3 scripts/bundle-telegram-auth.py /tmp/telegram-auth.ts
python3 ~/workspace/custom-connectors/custom.supabase/bin/supabase_api.py \
  deploy-function vmzmwdqnnnojzrjpdlnj telegram-auth /tmp/telegram-auth.ts --no-verify-jwt
```

## Usage tracking

Every successful `telegram-auth` inserts one row into
`telegram_mini_app_opens` (telegram id, mapped user, display name,
start_param, host, opened_at) — best-effort, never blocks sign-in. Admin-read
only via RLS; service-role write. Ask Milo "who's used the mini app?"
for a per-person summary, or query:

```sql
select display_name, host, count(*) as opens, max(opened_at) as last_open
from public.telegram_mini_app_opens group by display_name, host;
```

Host (`dahlheritagehomes.com` vs `staging.dahlheritagehomes.com`, sent by
the page and sanitized server-side) distinguishes production opens from
staging ones; opens before host tracking (2026-12-24 late evening) have
null host. A weekly cron (`telegram-mini-app-usage-weekly`) reports new sister
usage to Daren and stays silent when there is nothing new. Opens before
2026-12-24 20:30 CST were not logged (Daren's own end-to-end test that
evening is the only pre-logging open, visible as a Deno-user-agent row
in `auth.sessions`).

Website usage is tracked the same way: the web app inserts one
`app_visits` row per signed-in owner per day per host (best-effort,
silent on failure; admin-read, insert-own RLS). Host separates
production from staging so Daren's testing is not mistaken for sisters'
real use. Before 2026-12-24 the only website evidence was
`auth.users.last_sign_in_at` (Dedra 2026-06-14, Kindra 2026-11-09) —
and Mini App magic-link sign-ins move that timestamp too, so it is not
a clean website signal. The weekly cron reports Mini App opens and
website visits together, per person, silent when nothing is new.
Website logging reaches production only when the frontend merges;
until then it logs staging visits only.
