-- Audit attribution for service-role inserts (Telegram bot, email capture,
-- bank sync, scripts). Those run without a user JWT, so auth.uid() is NULL
-- and the Audit Log showed "(system)" even for e.g. an expense Daren filed
-- via Telegram, where the row itself says created_by = Daren.
--
-- Fix: on INSERT with no auth.uid(), fall back to the row's created_by /
-- uploaded_by as the actor. INSERT only — on UPDATE/DELETE created_by is
-- the original creator, not the actor (e.g. bank sync marking an expense
-- reimbursed must not be attributed to whoever created it).
-- When the row text carries the channel ("... (via Telegram)"), say so.
--
-- Also stop auditing user_roles profile-sync updates (login refreshes
-- updated_at / avatar / name — 300+ noise rows, nothing meaningful changed).
-- Role changes, activation changes, invites and removals still audit.
--
-- Backfill: existing unattributed INSERTs whose row names a creator/uploader
-- get that actor. Notes filed before the bot stamped created_by stay
-- unattributed (shown as "Automatic") — no guessing.

CREATE OR REPLACE FUNCTION private.audit_trigger_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_record_id         text;
  v_old_data          jsonb;
  v_new_data          jsonb;
  v_pk_col            text := COALESCE(TG_ARGV[0], 'id');
  v_performed_by      uuid;
  v_performed_by_text text;
  v_via_telegram      boolean := false;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_old_data  := to_jsonb(OLD);
    v_new_data  := NULL;
    v_record_id := v_old_data ->> v_pk_col;
  ELSIF TG_OP = 'INSERT' THEN
    v_old_data  := NULL;
    v_new_data  := to_jsonb(NEW);
    v_record_id := v_new_data ->> v_pk_col;
  ELSE -- UPDATE
    v_old_data  := to_jsonb(OLD);
    v_new_data  := to_jsonb(NEW);
    v_record_id := v_new_data ->> v_pk_col;
  END IF;

  -- Profile-sync noise: a user_roles UPDATE that only touches sync fields
  -- (login refresh) is not an auditable event.
  IF TG_TABLE_NAME = 'user_roles' AND TG_OP = 'UPDATE'
     AND (v_old_data - 'updated_at' - 'avatar_url' - 'first_name' - 'last_name')
       = (v_new_data - 'updated_at' - 'avatar_url' - 'first_name' - 'last_name') THEN
    RETURN NEW;
  END IF;

  v_performed_by := auth.uid();

  -- Service-role INSERT: attribute to the creator/uploader named on the row.
  IF v_performed_by IS NULL AND TG_OP = 'INSERT' THEN
    BEGIN
      v_performed_by := COALESCE(
        v_new_data ->> 'created_by',
        v_new_data ->> 'uploaded_by'
      )::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      v_performed_by := NULL;
    END;
    v_via_telegram :=
      COALESCE(v_new_data ->> 'description', '') LIKE '%(via Telegram%'
      OR COALESCE(v_new_data ->> 'content', '') LIKE '%(via Telegram%';
  END IF;

  -- Resolve display name: "First Last" if available, else email, else NULL
  IF v_performed_by IS NOT NULL THEN
    SELECT
      CASE
        WHEN trim(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')) <> ''
          THEN trim(COALESCE(first_name, '') || ' ' || COALESCE(last_name, ''))
        ELSE email
      END
    INTO v_performed_by_text
    FROM public.user_roles
    WHERE user_id = v_performed_by;

    IF v_performed_by_text IS NOT NULL AND v_via_telegram THEN
      v_performed_by_text := v_performed_by_text || ' (via Telegram)';
    END IF;
  END IF;

  INSERT INTO public.audit_log (
    table_name,
    record_id,
    operation,
    old_data,
    new_data,
    performed_by,
    performed_by_text
  ) VALUES (
    TG_TABLE_NAME,
    v_record_id,
    TG_OP,
    v_old_data,
    v_new_data,
    v_performed_by,
    v_performed_by_text
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

-- Backfill unattributed INSERTs from the creator/uploader named on the row.
UPDATE public.audit_log al
SET
  performed_by = ur.user_id,
  performed_by_text =
    CASE
      WHEN trim(COALESCE(ur.first_name, '') || ' ' || COALESCE(ur.last_name, '')) <> ''
        THEN trim(COALESCE(ur.first_name, '') || ' ' || COALESCE(ur.last_name, ''))
      ELSE ur.email
    END
    || CASE
      WHEN COALESCE(al.new_data ->> 'description', '') LIKE '%(via Telegram%'
        OR COALESCE(al.new_data ->> 'content', '') LIKE '%(via Telegram%'
      THEN ' (via Telegram)'
      ELSE ''
    END
FROM public.user_roles ur
WHERE al.performed_by IS NULL
  AND al.operation = 'INSERT'
  AND ur.user_id::text = COALESCE(al.new_data ->> 'created_by', al.new_data ->> 'uploaded_by');

-- Found while testing the above: notes_exactly_one_parent forbids the
-- agreed tenant-note shape (tenant + lease + property together), so every
-- Telegram tenant-note insert has been failing the check constraint and
-- filing nothing (0 tenant notes exist). A note needs at least one parent;
-- combinations are intentional context, not ambiguity.
ALTER TABLE public.notes DROP CONSTRAINT IF EXISTS notes_exactly_one_parent;
ALTER TABLE public.notes ADD CONSTRAINT notes_has_parent
  CHECK (property_id IS NOT NULL OR tenant_id IS NOT NULL OR lease_id IS NOT NULL);
