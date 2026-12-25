# Telegram group assistant

Agreed 2026-12-19: a bot in the siblings' Telegram group that reads along
silently and only speaks when called on (@mention, reply to it, `/ask`,
`/catchup`, `/help`). No 24/7 server — Telegram webhooks each message to
the `telegram-bot` Supabase Edge Function, same pattern as email capture.

## What it does

- Stores every message it can see in `telegram_messages` (raw kept), so
  `/catchup` and answers have context and nothing is lost on errors.
  `/catchup` (alias `/summary`) summarizes a time window: last 7 days by
  default, or `/catchup 24h` / `3d` / `2w` / plain number of days,
  clamped to 1 hour–30 days, newest 300 messages kept.
- Answers questions with house/lease/latest-statement context from the
  database (read-only; it never moves money or edits leases).
- Files clear house notes to that house's notes, silently. A message
  with several facts about several houses is split and files a note to
  each house. Past houses (sold/inactive, e.g. 1002 Elm) are included
  labelled as such, so mentions still accrue history there; they stay
  hidden in the app behind the Houses page "Past houses" filter.
  LLC-wide facts with no house ("Property taxes are paid") file as LLC
  notes (a note with no house/tenant/lease parent), shown on Home and
  the LLC Notes page, admin/manager only. Clear facts
  about a tenant/occupant file as tenant notes (`notes.tenant_id`, plus
  property/lease for context) even though the app UI does not display
  tenant notes yet; `/ask` can surface them. Occupants are usually
  referenced by house ("the lady in 512 S 3rd..."), so resolution goes
  through the house's active lease: identified tenant if named/described,
  else the sole tenant, else a lease-level note with `tenant_id` null
  (never guess a person), and a plain house note if the house is vacant.
  Opinions/gossip about tenants are never filed. Filed notes,
  expense descriptions, and Inbox cards use a professional rewrite (no
  profanity/slang/editorializing, specifics kept) and never fall back to
  the raw chat text; if no clean rewrite is produced, nothing is filed.
  Raw text stays only in the private `telegram_messages` log.
- Possible expenses from a mapped person (Telegram id -> app account in
  `telegram_people`; Daren mapped 2026-12-19) log straight to Owed to
  family. From an unmapped person they go to the app Inbox for one-tap
  review, because that list needs a known person.
- Receipt photos: the bot reads store/total/date/items, auto-picks an IRS
  category, logs the expense (mapped person) with the receipt image
  attached as evidence, and stays silent. A caption naming a house
  attaches it to that house; otherwise it is LLC-wide. Text expenses are
  categorized the same way. Guardrails (prepared 2026-12-19, deploy
  pending): redelivered/edited messages never file twice; receipts with
  no readable date, a future date, a date over 90 days old, or a likely
  duplicate (same person/amount/date) queue in the Inbox with the reason
  instead of direct logging; a failed expense insert queues in the Inbox
  rather than vanishing silently.
- Security: webhook secret header checked on every update, and only chat
  ids in `TELEGRAM_ALLOWED_CHAT_IDS` get answers or filing. In any other
  chat it only answers `/chatid` (which reveals that chat's own id), so
  someone else adding the bot cannot query the database.
- Shadow/staging mode (2026-12-24): chat ids in
  `TELEGRAM_STAGING_CHAT_IDS` (the "DHH Staging" group, -1006051051288)
  run classification, `/ask`, and `/catchup` for real, but filing is
  dry-run — would-be notes/expenses/mileage/receipt evidence/Inbox cards
  are recorded in `telegram_staging_events` and summarized back in the
  staging chat as "[STAGING] Would file: ...". Nothing is written to the
  real tables or storage. Never add a staging chat to
  `TELEGRAM_ALLOWED_CHAT_IDS` instead; that grants full production
  filing. If Telegram migrates a group to a supergroup its chat id
  changes — update the secret to the new id (the bot logs the migration
  and, in the new chat, says so when the new id is already listed).

## Setup status (2026-12-19)

Done: bot created as @Dahl_Heritage_Homes_Bot (Daren decided the name is
too long to type and will use `/ask` instead of renaming), token saved as
the `TELEGRAM_BOT_TOKEN` Edge Function secret, function deployed, webhook
registered with Telegram, and the siblings' group chat id (-5326052912)
allowlisted in `TELEGRAM_ALLOWED_CHAT_IDS`.

Confirmed 2026-12-19 evening: BotFather privacy mode is off (ordinary
messages appear in the stored log), so silent filing works. Vacancy
answers use "no active lease" (`leases.is_active`), after a bug where
512 S 3rd still answered as rented. Professional-rewrite filing was
added the same evening at Daren's request that database notes stay
professional even when group chat gets salty.

Everyone in the group should know the bot reads along — that is the
deliberate trade for silent filing and catch-ups.
