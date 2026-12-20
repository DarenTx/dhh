# Telegram group assistant

Agreed 2026-12-19: a bot in the siblings' Telegram group that reads along
silently and only speaks when called on (@mention, reply to it, `/ask`,
`/catchup`, `/help`). No 24/7 server — Telegram webhooks each message to
the `telegram-bot` Supabase Edge Function, same pattern as email capture.

## What it does

- Stores every message it can see in `telegram_messages` (raw kept), so
  `/catchup` and answers have context and nothing is lost on errors.
- Answers questions by querying the database itself (Gemini tool calling
  over houses, leases, statements, expenses, bank transactions, market
  values, documents, notes, inspections; totals precomputed server-side).
  Read-only; it never moves money or edits leases.
- Files clear house notes to that house's notes, silently. Filed notes,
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
  categorized the same way. Guardrails (deployed 2026-12-19):
  redelivered/edited messages never file twice; receipts with
  no readable date, a future date, a date over 90 days old, or a likely
  duplicate (same person/amount/date) queue in the Inbox with the reason
  instead of direct logging; a failed expense insert queues in the Inbox
  rather than vanishing silently.
- Security: webhook secret header checked on every update, and only chat
  ids in `TELEGRAM_ALLOWED_CHAT_IDS` get answers or filing. In any other
  chat it only answers `/chatid` (which reveals that chat's own id), so
  someone else adding the bot cannot query the database.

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
