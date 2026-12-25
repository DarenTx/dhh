-- Telegram Mini App identity mapping (Phase 1, 2026-12-24).
-- Maps a verified Telegram user id to an existing auth user. Seeded by
-- hand for the three owners only; no self-registration. RLS enabled with
-- NO policies: only the service role (telegram-auth Edge Function) can
-- read it. Fail-closed like the rest of the app.
CREATE TABLE public.telegram_identities (
  telegram_user_id BIGINT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.telegram_identities ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.telegram_identities FROM anon, authenticated;
COMMENT ON TABLE public.telegram_identities IS
  'Telegram Mini App: verified Telegram user id -> existing auth user. Service-role only.';
