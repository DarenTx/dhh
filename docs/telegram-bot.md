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

## Setup (remaining steps)

1. Daren creates the bot with @BotFather (`/newbot`), disables privacy
   mode (`/setprivacy` → Disable, so it can read along silently), and
   provides the token through secure entry — never in chat.
2. Set Edge Function secrets: `TELEGRAM_BOT_TOKEN`,
   `TELEGRAM_WEBHOOK_SECRET` (any long random string we choose),
   optionally `TELEGRAM_BOT_USERNAME`.
3. Point Telegram at the function:
   `setWebhook` with url
   `https://vmzmwdqnnnojzrjpdlnj.supabase.co/functions/v1/telegram-bot`,
   `secret_token` = the webhook secret, `allowed_updates: ["message"]`.
4. Create the Telegram group with both sisters, add the bot, send
   `/chatid`, add the returned id to `TELEGRAM_ALLOWED_CHAT_IDS`.
5. Test: ordinary chat (silence), `@BotName which houses are vacant?`
   (answer), `/catchup` (summary), a house note (filed, no reply).

Everyone in the group should know the bot reads along — that is the
deliberate trade for silent filing and catch-ups.
