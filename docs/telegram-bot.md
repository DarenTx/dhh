# Telegram group assistant

Agreed 2026-12-19: a bot in the siblings' Telegram group that reads along
silently and only speaks when called on (@mention, reply to it, `/ask`,
`/catchup`, `/help`). No 24/7 server — Telegram webhooks each message to
the `telegram-bot` Supabase Edge Function, same pattern as email capture.

## What it does

- Stores every message it can see in `telegram_messages` (raw kept), so
  `/catchup` and answers have context and nothing is lost on errors.
- Answers questions with house/lease/latest-statement context from the
  database (read-only; it never moves money or edits leases).
- Files clear house notes to that house's notes, silently.
- Possible expenses go to the app Inbox for one-tap review instead of
  straight to Owed to family, because that list needs a known person and
  a Telegram display name is not one.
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

Still to confirm: BotFather privacy mode disabled (`/setprivacy` →
Disable) — without it the bot only sees mentions/commands and silent
note-filing from ordinary discussion will not happen. Quick test: send an
ordinary (non-command, non-mention) message in the group, then `/catchup`;
if the ordinary message is reflected, privacy mode is off. If he disables it only after the bot already joined, the bot must be removed from the group and re-added for the change to take effect. Also test
`/ask which houses are vacant?` (expect 512 S 3rd) and a house note
(filed silently, no reply).

Everyone in the group should know the bot reads along — that is the
deliberate trade for silent filing and catch-ups.
