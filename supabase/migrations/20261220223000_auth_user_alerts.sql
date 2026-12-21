-- Alert the siblings' Telegram group when an auth user is created without an
-- invite, or when an account with no active role signs in.
--
-- Path: trigger on auth.users -> pg_net -> auth-alert Edge Function ->
-- Telegram. This does not depend on Muse being awake. The shared secret
-- lives in Vault (name AUTH_ALERT_SECRET) and as the Edge Function secret of
-- the same name; it is deliberately not in this migration. If the Vault
-- secret is missing the trigger no-ops (auth must never fail because an
-- alert could not be sent).

create extension if not exists pg_net;

create table if not exists private.auth_alert_log (
  user_id uuid not null,
  event text not null,
  alerted_on date not null default current_date,
  created_at timestamptz not null default now(),
  primary key (user_id, event, alerted_on)
);
revoke all on private.auth_alert_log from public, anon, authenticated;

create or replace function private.alert_auth_user_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event text;
  v_secret text;
  v_inserted int;
begin
  if tg_op = 'INSERT' then
    -- Invited users get their role from the invite flow immediately after
    -- creation; only uninvited creation is anomalous (public sign-up is
    -- disabled, so this means dashboard/service-role creation).
    if new.invited_at is not null then
      return new;
    end if;
    v_event := 'created';
  else
    -- Sign-in: only alert when the account has no active role. Allowlisted
    -- siblings signing in stay silent.
    if old.last_sign_in_at is not distinct from new.last_sign_in_at then
      return new;
    end if;
    if exists (
      select 1 from public.user_roles
      where user_id = new.id and is_active = true
        and role in ('admin', 'manager', 'view_only')
    ) then
      return new;
    end if;
    v_event := 'sign_in_without_role';
  end if;

  -- At most one alert per user/event/day.
  insert into private.auth_alert_log (user_id, event)
  values (new.id, v_event)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return new;
  end if;

  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'AUTH_ALERT_SECRET';
  if v_secret is null then
    raise warning 'AUTH_ALERT_SECRET vault secret missing; auth alert skipped';
    return new;
  end if;

  perform net.http_post(
    url := 'https://vmzmwdqnnnojzrjpdlnj.supabase.co/functions/v1/auth-alert',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-alert-secret', v_secret
    ),
    body := jsonb_build_object(
      'event', v_event,
      'email', new.email,
      'provider', new.raw_app_meta_data ->> 'provider',
      'invited_at', new.invited_at
    )
  );
  return new;
exception
  when others then
    -- Never block auth because alerting failed.
    raise warning 'auth alert failed: %', sqlerrm;
    return new;
end
$$;

revoke execute on function private.alert_auth_user_event()
  from public, anon, authenticated;

drop trigger if exists alert_auth_user_created on auth.users;
create trigger alert_auth_user_created
  after insert on auth.users
  for each row execute function private.alert_auth_user_event();

drop trigger if exists alert_auth_user_sign_in on auth.users;
create trigger alert_auth_user_sign_in
  after update of last_sign_in_at on auth.users
  for each row execute function private.alert_auth_user_event();
